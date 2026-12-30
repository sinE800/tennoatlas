import type { Language, MarketOrder } from '@/lib/types';
import type { MarketCatalogItem } from '@/features/market/marketApi';
import { marketItemName } from '@/lib/utils';
import { normalizeForSearch } from '@/features/arsenal/arsenalModel';
import { MAX_INVENTORY_COUNT, MAX_INVENTORY_ENTRIES } from '@/features/foundry/foundryModel';
import { PRIME_LEGACY_KEY_MAP } from './primeKeyMigration';
import {
  CURRENCY_LABELS,
  RELIC_REFINEMENTS,
  RELIC_REFINEMENT_LABELS,
  compareNames,
  currencyIdOfKey,
  marketInventoryKey,
  parseRelicInventoryKey,
  relicInventoryKey,
  resolvePrimeSetPartSlugs,
  type RelicRefinement,
} from './inventoryModel';

/**
 * Import local de l'inventaire (fichier JSON/CSV et annonces de vente Warframe Market).
 * Aucun accès réseau, aucun secret : les fonctions sont pures et testables.
 */

export const MAX_IMPORT_ENTRIES = MAX_INVENTORY_ENTRIES;
export const MAX_IMPORT_QUANTITY = MAX_INVENTORY_COUNT;
export const MAX_IMPORT_TEXT_LENGTH = 1_000_000;

export interface ImportLookupEntry {
  key: string;
  name: string;
  aliases?: string[];
}

export interface ImportRow {
  key: string;
  name: string;
  quantity: number;
}

export type ImportMode = 'merge' | 'replace';

export interface ImportParseResult {
  entries: ImportRow[];
  skipped: number;
  errors: string[];
}

export interface MarketImportResult {
  entries: ImportRow[];
  skippedBuy: number;
  skippedUnknown: number;
  /** Annonces de vente hors périmètre (rivens, objets divers non suivis). */
  skippedOutOfScope: number;
}

/** Neutralise les débuts de formule CSV (Excel, LibreOffice) sans casser l’aller-retour. */
const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

function guardCsvFormula(value: string): string {
  return CSV_FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

function unguardCsvFormula(value: string): string {
  return value.length > 1 && value[0] === "'" && CSV_FORMULA_PREFIX.test(value.slice(1))
    ? value.slice(1)
    : value;
}

function normalizeName(value: string): string {
  return normalizeForSearch(value).replace(/\s+/g, ' ').trim();
}

function cleanQuantity(value: unknown): number | null {
  let numeric: number;
  if (typeof value === 'number') {
    numeric = value;
  } else if (typeof value === 'string') {
    const clean = value.trim().replace(/\s/g, '').replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(clean)) return null;
    numeric = Number(clean);
  } else {
    return null;
  }
  if (!Number.isFinite(numeric)) return null;
  const quantity = Math.floor(numeric);
  if (quantity <= 0) return null;
  return Math.min(MAX_IMPORT_QUANTITY, quantity);
}

interface LookupIndex {
  byKey: Map<string, ImportLookupEntry>;
  byName: Map<string, string>;
}

function buildLookupIndex(lookup: ImportLookupEntry[]): LookupIndex {
  const byKey = new Map<string, ImportLookupEntry>();
  const byName = new Map<string, string>();
  // Les anciennes clés de composants Prime (…Blueprint) restent reconnues.
  const legacyKeysByCanonical = new Map<string, string[]>();
  for (const [legacy, canonical] of Object.entries(PRIME_LEGACY_KEY_MAP)) {
    const list = legacyKeysByCanonical.get(canonical);
    if (list) list.push(legacy);
    else legacyKeysByCanonical.set(canonical, [legacy]);
  }
  for (const entry of lookup) {
    const key = entry.key.trim();
    if (!key) continue;
    const normalized = { ...entry, key };
    byKey.set(key, normalized);
    for (const legacy of legacyKeysByCanonical.get(key) ?? []) {
      if (!byKey.has(legacy)) byKey.set(legacy, normalized);
    }
    const addName = (value: string | undefined) => {
      if (!value) return;
      const normalized = normalizeName(value);
      if (normalized && !byName.has(normalized)) byName.set(normalized, key);
    };
    addName(entry.name);
    addName(entry.key);
    for (const alias of entry.aliases ?? []) addName(alias);
  }
  return { byKey, byName };
}

function resolveEntry(
  index: LookupIndex,
  rawKey: unknown,
  rawName: unknown,
): ImportLookupEntry | null {
  if (typeof rawKey === 'string') {
    const key = unguardCsvFormula(rawKey.trim());
    if (key) {
      const direct = index.byKey.get(key);
      if (direct) return direct;
    }
  }
  if (typeof rawName === 'string') {
    const normalized = normalizeName(unguardCsvFormula(rawName.trim()));
    if (normalized) {
      const key = index.byName.get(normalized);
      if (key) return index.byKey.get(key) ?? null;
    }
  }
  return null;
}

class RowCollector {
  private rows = new Map<string, ImportRow>();
  skipped = 0;
  errors: string[] = [];

  add(entry: ImportLookupEntry, quantity: number): void {
    const previous = this.rows.get(entry.key);
    if (previous) {
      previous.quantity = Math.min(MAX_IMPORT_QUANTITY, previous.quantity + quantity);
      return;
    }
    if (this.rows.size >= MAX_IMPORT_ENTRIES) {
      this.skipped += 1;
      return;
    }
    this.rows.set(entry.key, { key: entry.key, name: entry.name, quantity });
  }

  result(): ImportParseResult {
    return { entries: [...this.rows.values()], skipped: this.skipped, errors: this.errors };
  }
}

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

/** Découpe un texte CSV en lignes de cellules (guillemets doublés, retours à la ligne dans les guillemets). */
export function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => value.trim().length > 0));
}

function detectDelimiter(text: string): string {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  for (const char of firstLine) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && char === ',') commas += 1;
    else if (!inQuotes && char === ';') semicolons += 1;
  }
  return semicolons > commas ? ';' : ',';
}

function headerField(value: string): string {
  return normalizeName(value).replace(/[^a-z0-9_]/g, '');
}

function parseCsvInventory(text: string, index: LookupIndex): ImportParseResult {
  const collector = new RowCollector();
  const delimiter = detectDelimiter(text);
  const rows = parseCsvRows(text, delimiter);
  if (rows.length === 0) {
    collector.errors.push('Le fichier CSV est vide.');
    return collector.result();
  }
  const header = rows[0].map(headerField);
  const keyColumn = header.findIndex((value) => ['key', 'cle', 'unique_name', 'uniquename', 'id'].includes(value));
  const nameColumn = header.findIndex((value) => ['name', 'nom', 'objet', 'item'].includes(value));
  const quantityColumn = header.findIndex((value) => ['quantity', 'quantite', 'qty', 'count', 'nombre'].includes(value));
  if (quantityColumn === -1 || (keyColumn === -1 && nameColumn === -1)) {
    collector.errors.push(
      'En-tête CSV invalide. Utilisez les colonnes key (ou name) et quantity (ex. key,name,quantity).',
    );
    return collector.result();
  }
  const dataRows = rows.slice(1);
  for (let rowIndex = 0; rowIndex < dataRows.length; rowIndex += 1) {
    if (rowIndex >= MAX_IMPORT_ENTRIES) {
      collector.skipped += 1;
      continue;
    }
    const cells = dataRows[rowIndex];
    const quantity = cleanQuantity(cells[quantityColumn]);
    const rawKey = keyColumn >= 0 ? cells[keyColumn] : '';
    const rawName = nameColumn >= 0 ? cells[nameColumn] : '';
    const entry = resolveEntry(index, rawKey, rawName);
    if (!entry || quantity === null) {
      collector.skipped += 1;
      continue;
    }
    collector.add(entry, quantity);
  }
  return collector.result();
}

/* ------------------------------------------------------------------ */
/* JSON                                                                */
/* ------------------------------------------------------------------ */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function addRecordMap(collector: RowCollector, index: LookupIndex, map: Record<string, unknown>): void {
  const keys = Object.keys(map);
  for (let position = 0; position < keys.length; position += 1) {
    if (position >= MAX_IMPORT_ENTRIES) {
      collector.skipped += 1;
      continue;
    }
    const rawKey = keys[position];
    const quantity = cleanQuantity(map[rawKey]);
    const entry = resolveEntry(index, rawKey, null);
    if (!entry || quantity === null) {
      collector.skipped += 1;
      continue;
    }
    collector.add(entry, quantity);
  }
}

function addItemList(collector: RowCollector, index: LookupIndex, list: unknown[]): void {
  for (let position = 0; position < list.length; position += 1) {
    if (position >= MAX_IMPORT_ENTRIES) {
      collector.skipped += 1;
      continue;
    }
    const raw = list[position];
    if (!isPlainObject(raw)) {
      collector.skipped += 1;
      continue;
    }
    const rawKey =
      typeof raw.key === 'string'
        ? raw.key
        : typeof raw.uniqueName === 'string'
          ? raw.uniqueName
          : typeof raw.unique_name === 'string'
            ? raw.unique_name
            : undefined;
    const rawName =
      typeof raw.name === 'string'
        ? raw.name
        : typeof raw.nom === 'string'
          ? raw.nom
          : undefined;
    const rawQuantity =
      raw.quantity ?? raw.quantite ?? raw.qty ?? raw.count ?? raw.nombre;
    const quantity = cleanQuantity(rawQuantity);
    const entry = resolveEntry(index, rawKey, rawName);
    if (!entry || quantity === null) {
      collector.skipped += 1;
      continue;
    }
    collector.add(entry, quantity);
  }
}

function parseJsonInventory(text: string, index: LookupIndex): ImportParseResult {
  const collector = new RowCollector();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    collector.errors.push('Le fichier n’est pas un JSON valide.');
    return collector.result();
  }
  if (Array.isArray(parsed)) {
    addItemList(collector, index, parsed);
    return collector.result();
  }
  if (!isPlainObject(parsed)) {
    collector.errors.push('Format JSON non reconnu. Utilisez { "inventory": { … } } ou { "items": [ … ] }.');
    return collector.result();
  }
  if (Array.isArray(parsed.items)) {
    addItemList(collector, index, parsed.items);
    return collector.result();
  }
  if (isPlainObject(parsed.inventory)) {
    addRecordMap(collector, index, parsed.inventory);
    return collector.result();
  }
  // Objet simple clé → quantité.
  addRecordMap(collector, index, parsed);
  return collector.result();
}

/**
 * Lit un inventaire JSON ou CSV et le résout contre le catalogue local.
 * Les clés inconnues, lignes invalides et quantités hors bornes sont ignorées et comptées.
 */
export function parseInventoryFile(text: string, lookup: ImportLookupEntry[]): ImportParseResult {
  const source = text.replace(/^\uFEFF/, '').trim();
  if (!source) {
    return { entries: [], skipped: 0, errors: ['Le contenu est vide.'] };
  }
  if (source.length > MAX_IMPORT_TEXT_LENGTH) {
    return { entries: [], skipped: 0, errors: ['Contenu trop volumineux (1 Mo maximum).'] };
  }
  const index = buildLookupIndex(lookup);
  if (source.startsWith('{') || source.startsWith('[')) return parseJsonInventory(source, index);
  return parseCsvInventory(source, index);
}

/* ------------------------------------------------------------------ */
/* Export CSV                                                          */
/* ------------------------------------------------------------------ */

function csvCell(value: string | number): string {
  const raw = guardCsvFormula(String(value));
  if (/[",\r\n]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

/** Export CSV (BOM UTF-8 pour Excel), relisible par parseInventoryFile. */
export function buildCsvExport(rows: ImportRow[]): string {
  const lines = ['key,name,quantity'];
  for (const row of rows) {
    const quantity = cleanQuantity(row.quantity);
    if (quantity === null) continue;
    lines.push(`${csvCell(row.key)},${csvCell(row.name)},${quantity}`);
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function fallbackNameForKey(
  key: string,
  marketItems?: MarketCatalogItem[],
  language: Language = 'fr',
): string {
  if (key.startsWith('relic:')) {
    const parsed = parseRelicInventoryKey(key);
    if (parsed) {
      return `${parsed.slug.replace(/_relic$/, '').replace(/_/g, ' ')} — ${RELIC_REFINEMENT_LABELS[parsed.refinement]}`;
    }
  }
  if (key.startsWith('currency:')) {
    const currency = currencyIdOfKey(key);
    if (currency) return CURRENCY_LABELS[currency];
  }
  if (marketItems) {
    const item = marketItems.find((candidate) => marketInventoryKey(candidate) === key);
    if (item) return marketItemName(item, language);
  }
  return key;
}

/** Transforme l'inventaire stocké en lignes prêtes pour l'export CSV. */
export function buildInventoryCsvRows(
  inventory: Record<string, number>,
  lookup: ImportLookupEntry[],
  marketItems?: MarketCatalogItem[],
  language: Language = 'fr',
): ImportRow[] {
  const names = new Map<string, string>();
  for (const entry of lookup) {
    if (entry.key && entry.name) names.set(entry.key, entry.name);
  }
  const rows: ImportRow[] = [];
  for (const [key, value] of Object.entries(inventory)) {
    const quantity = cleanQuantity(value);
    if (quantity === null) continue;
    rows.push({
      key,
      name: names.get(key) ?? fallbackNameForKey(key, marketItems, language),
      quantity,
    });
  }
  rows.sort((a, b) => compareNames(a.name, b.name));
  return rows;
}

/* ------------------------------------------------------------------ */
/* Annonces de vente Warframe Market                                   */
/* ------------------------------------------------------------------ */

/**
 * Convertit les annonces de vente du compte Warframe Market en lignes d'inventaire.
 *
 * - Seules les annonces `sell` sont retenues : elles indiquent au moins la quantité
 *   listée (possession minimale estimée, jamais une preuve de possession).
 * - Les annonces `buy` sont ignorées.
 * - Une relique utilise son champ `subtype` (raffinement) ; les ensembles Prime sont
 *   éclatés en pièces (quantités requises comprises) ; les rangs des mods ne sont
 *   pas suivis (quantité de copies).
 * - Les objets hors périmètre (rivens, objets divers) ne créent pas de clé parasite.
 */
export function buildMarketOrderImport(
  orders: MarketOrder[],
  marketItems: MarketCatalogItem[],
  lookup: ImportLookupEntry[],
  language: Language = 'fr',
): MarketImportResult {
  const lookupIndex = buildLookupIndex(lookup);
  const byId = new Map<string, MarketCatalogItem>();
  const bySlug = new Map<string, MarketCatalogItem>();
  for (const item of marketItems) {
    if (item.id) byId.set(item.id, item);
    if (item.slug) bySlug.set(item.slug, item);
  }

  const collected = new Map<string, ImportRow>();
  let skippedBuy = 0;
  let skippedUnknown = 0;
  let skippedOutOfScope = 0;

  const push = (key: string, fallbackName: string, quantity: number, forceFallbackName = false): boolean => {
    if (!key) return false;
    const existing = collected.get(key);
    if (existing) {
      existing.quantity = Math.min(MAX_IMPORT_QUANTITY, existing.quantity + quantity);
      return true;
    }
    if (collected.size >= MAX_IMPORT_ENTRIES) {
      skippedUnknown += 1;
      return false;
    }
    const name = forceFallbackName ? fallbackName : (lookupIndex.byKey.get(key)?.name ?? fallbackName);
    collected.set(key, { key, name, quantity });
    return true;
  };

  const isRiven = (item: MarketCatalogItem, tags: string[]): boolean =>
    tags.includes('riven') ||
    tags.includes('riven_mod') ||
    tags.includes('veiled_riven') ||
    item.slug === 'riven' ||
    item.slug.startsWith('riven_');

  const isSupportedItem = (item: MarketCatalogItem, tags: string[]): boolean => {
    if (tags.includes('relic')) return true;
    if (tags.includes('set')) return tags.includes('prime');
    if (isRiven(item, tags)) return false;
    if (tags.includes('mod') || tags.includes('arcane_enhancement')) {
      return !item.slug.endsWith('_augment_mod') && item.slug !== 'equilibrium_steam_pinnacle_pack';
    }
    if (tags.includes('prime') && !tags.includes('mod')) {
      return (
        tags.includes('component') ||
        tags.includes('blueprint') ||
        (typeof item.ducats === 'number' && Number.isFinite(item.ducats) && item.ducats > 0)
      );
    }
    return false;
  };

  for (const order of orders) {
    if (order.type !== 'sell') {
      skippedBuy += 1;
      continue;
    }
    const item = order.itemId ? byId.get(order.itemId) : undefined;
    if (!item) {
      skippedUnknown += 1;
      continue;
    }
    const tags = item.tags ?? [];
    if (!isSupportedItem(item, tags)) {
      skippedOutOfScope += 1;
      continue;
    }
    const quantity = cleanQuantity(order.quantity);
    if (quantity === null) {
      skippedUnknown += 1;
      continue;
    }
    const itemName = marketItemName(item, language) || item.slug;

    if (tags.includes('relic')) {
      const subtype = typeof order.subtype === 'string' ? order.subtype.trim().toLowerCase() : '';
      if (!(RELIC_REFINEMENTS as readonly string[]).includes(subtype)) {
        skippedUnknown += 1;
        continue;
      }
      const refinement = subtype as RelicRefinement;
      const key = relicInventoryKey(item.slug, refinement);
      if (!lookupIndex.byKey.has(key)) {
        skippedUnknown += 1;
        continue;
      }
      push(key, `${itemName} (${RELIC_REFINEMENT_LABELS[refinement]})`, quantity);
      continue;
    }

    if (tags.includes('set')) {
      // Même résolveur que l’onglet Prime : slugs répétés = quantité requise.
      const partSlugs = resolvePrimeSetPartSlugs(item, marketItems);
      const partItems = partSlugs
        .map((slug) => bySlug.get(slug))
        .filter((part): part is MarketCatalogItem => Boolean(part));
      let foundParts = 0;
      for (const part of partItems) {
        const partKey = marketInventoryKey(part);
        if (!lookupIndex.byKey.has(partKey)) continue;
        foundParts += 1;
        const partName = marketItemName(part, language) || part.slug;
        push(partKey, `${itemName} → ${partName}`, quantity, true);
      }
      // Si le plafond de 5 000 entrées a bloqué les pièces, push() les a déjà
      // comptées : on ne recompte l’annonce que si aucune pièce n’est reconnue.
      if (foundParts === 0) skippedUnknown += 1;
      continue;
    }

    const key = marketInventoryKey(item);
    if (!lookupIndex.byKey.has(key)) {
      skippedUnknown += 1;
      continue;
    }
    push(key, itemName, quantity);
  }

  return {
    entries: [...collected.values()],
    skippedBuy,
    skippedUnknown,
    skippedOutOfScope,
  };
}
