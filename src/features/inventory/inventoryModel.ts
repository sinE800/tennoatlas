import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http';
import { marketItemIcon, marketItemName, normalizeText } from '@/lib/utils';
import type { Language } from '@/lib/types';
import type { MarketCatalogItem } from '@/features/market/marketApi';
import { PRIME_SET_PARTS } from './primeSetParts';

/**
 * Modèle de l'inventaire local complet.
 *
 * Warframe n'expose aucune API publique d'inventaire : toutes les quantités sont
 * stockées localement (clé `uniqueName` WFCD, clé `relic:<slug>:<raffinement>`,
 * clé `wfm:<slug>` ou `currency:<id>`). Le catalogue (reliques, Prime, mods,
 * arcanes) vient de Warframe Market et des données de drop WFCD.
 */

export const RELIC_DROPS_URL =
  'https://cdn.jsdelivr.net/gh/WFCD/warframe-drop-data@gh-pages/data/relics.json';

/* ------------------------------------------------------------------ */
/* Reliques : types et constantes                                      */
/* ------------------------------------------------------------------ */

export type RelicRefinement = 'intact' | 'exceptional' | 'flawless' | 'radiant';

export const RELIC_REFINEMENTS: readonly RelicRefinement[] = [
  'intact',
  'exceptional',
  'flawless',
  'radiant',
];

export const RELIC_REFINEMENT_LABELS: Record<RelicRefinement, string> = {
  intact: 'Intacte',
  exceptional: 'Exceptionnelle',
  flawless: 'Sans défaut',
  radiant: 'Radieuse',
};

/** Libellés anglais (alias d’import et noms Warframe Market). */
export const RELIC_REFINEMENT_LABELS_EN: Record<RelicRefinement, string> = {
  intact: 'Intact',
  exceptional: 'Exceptional',
  flawless: 'Flawless',
  radiant: 'Radiant',
};

/** Coût cumulé en traces du Néant pour atteindre chaque raffinement. */
export const RELIC_REFINEMENT_COSTS: Record<RelicRefinement, number> = {
  intact: 0,
  exceptional: 25,
  flawless: 50,
  radiant: 100,
};

export interface RelicReward {
  /** Nom localisé quand l'objet est reconnu dans le catalogue Warframe Market. */
  name: string;
  englishName: string;
  slug?: string;
  /** Clé d'inventaire de la pièce Prime correspondante (gameRef ou wfm:slug). */
  key?: string;
  rarity: string;
  /** Chance d'obtention en pourcentage (0 à 100). */
  chance: number;
  ducats: number | null;
}

export interface RelicEntry {
  slug: string;
  tier: string;
  code: string;
  /** Nom court d'affichage, par exemple « Axi A1 » ou « Requiem Eterna ». */
  displayName: string;
  name: string;
  englishName: string;
  vaulted: boolean;
  icon?: string;
  refinements: RelicRefinement[];
  rewards: Partial<Record<RelicRefinement, RelicReward[]>>;
}

export interface RelicStockSummary {
  total: number;
  vaulted: number;
  distinct: number;
  ducats: number;
  byTier: Array<{ tier: string; count: number }>;
  byRefinement: Record<RelicRefinement, number>;
}

export function relicInventoryKey(slug: string, refinement: RelicRefinement): string {
  return `relic:${slug}:${refinement}`;
}

export function parseRelicInventoryKey(
  key: string,
): { slug: string; refinement: RelicRefinement } | null {
  const match = /^relic:([a-z0-9_]+):(intact|exceptional|flawless|radiant)$/.exec(key);
  if (!match) return null;
  return { slug: match[1], refinement: match[2] as RelicRefinement };
}

export function isRelicInventoryKey(key: string): boolean {
  return parseRelicInventoryKey(key) !== null;
}

/* ------------------------------------------------------------------ */
/* Devises                                                             */
/* ------------------------------------------------------------------ */

export type CurrencyId =
  | 'platinum'
  | 'credits'
  | 'ducats'
  | 'aya'
  | 'regal-aya'
  | 'void-traces'
  | 'endo'
  | 'kuva';

export const CURRENCY_ORDER: readonly CurrencyId[] = [
  'platinum',
  'credits',
  'ducats',
  'aya',
  'regal-aya',
  'void-traces',
  'endo',
  'kuva',
];

export const CURRENCY_KEYS: Record<CurrencyId, string> = {
  platinum: 'currency:platinum',
  credits: 'currency:credits',
  ducats: 'currency:ducats',
  aya: 'currency:aya',
  'regal-aya': 'currency:regal-aya',
  'void-traces': 'currency:void-traces',
  endo: 'currency:endo',
  kuva: 'currency:kuva',
};

export const CURRENCY_LABELS: Record<CurrencyId, string> = {
  platinum: 'Platine',
  credits: 'Crédits',
  ducats: 'Ducats',
  aya: 'Aya',
  'regal-aya': 'Aya Royal',
  'void-traces': 'Traces du Néant',
  endo: 'Endo',
  kuva: 'Kuva',
};

export function currencyIdOfKey(key: string): CurrencyId | null {
  if (!key.startsWith('currency:')) return null;
  const id = key.slice('currency:'.length);
  return (CURRENCY_ORDER as readonly string[]).includes(id) ? (id as CurrencyId) : null;
}

export function isCurrencyKey(key: string): boolean {
  return currencyIdOfKey(key) !== null;
}

/* ------------------------------------------------------------------ */
/* Catalogue : clés et objets                                          */
/* ------------------------------------------------------------------ */

/** Clé d'inventaire stable d'un objet Warframe Market. */
export function marketInventoryKey(item: {
  slug: string;
  gameRef?: string;
  tags?: string[];
}): string {
  const ref = typeof item.gameRef === 'string' ? item.gameRef.trim() : '';
  if (!ref) return `wfm:${item.slug}`;
  // Les composants Prime Warframe sont vendus par Warframe Market sous le nom
  // `…ChassisBlueprint`, alors que les recettes WFCD (Forge) attendent
  // `…ChassisComponent`. On aligne la clé sur WFCD pour que le stock Prime soit
  // reconnu par la Forge. Le blueprint principal (sans tag `component`) reste tel quel.
  const tags = Array.isArray(item.tags) ? item.tags : [];
  if (ref.endsWith('Blueprint') && tags.includes('component') && tags.includes('prime')) {
    return `${ref.slice(0, -'Blueprint'.length)}Component`;
  }
  return ref;
}

export interface PrimePartEntry {
  key: string;
  slug: string;
  name: string;
  englishName: string;
  icon?: string;
  ducats: number | null;
  isBlueprint: boolean;
  tags: string[];
  /** Noms localisés FR/EN utilisés comme alias d’import. */
  aliases: string[];
}

export interface PrimeSetPart {
  key: string;
  slug: string;
  name: string;
  icon?: string;
  required: number;
  owned: number;
  missing: number;
  ducats: number | null;
}

export interface PrimeSetProgress {
  slug: string;
  name: string;
  icon?: string;
  ducats: number | null;
  parts: PrimeSetPart[];
  ownedParts: number;
  totalParts: number;
  missingParts: PrimeSetPart[];
  missingDucats: number;
  totalDucats: number;
  percent: number;
  complete: boolean;
}

export interface ModArcaneEntry {
  key: string;
  slug: string;
  name: string;
  englishName: string;
  kind: 'mod' | 'arcane';
  icon?: string;
  maxRank?: number;
  rarity?: string;
  tags: string[];
  /** Noms localisés FR/EN utilisés comme alias d’import. */
  aliases: string[];
}

export interface FullInventorySummary {
  relicTypes: number;
  relicUnits: number;
  relicDucats: number;
  primeTypes: number;
  primeUnits: number;
  primeDucats: number;
  modTypes: number;
  modCopies: number;
  arcaneTypes: number;
  arcaneCopies: number;
}

/* ------------------------------------------------------------------ */
/* Helpers internes                                                    */
/* ------------------------------------------------------------------ */

const RELIC_TIER_ORDER = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Vanguard'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function lookupKey(value: string): string {
  return normalizeText(value).replace(/\s+/g, ' ').trim();
}

function slugify(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function canonicalTier(value: string): string {
  const cleaned = value.trim();
  const known = RELIC_TIER_ORDER.find((tier) => tier.toLowerCase() === cleaned.toLowerCase());
  return known ?? cleaned;
}

function tierRank(tier: string): number {
  const index = RELIC_TIER_ORDER.indexOf(canonicalTier(tier));
  return index === -1 ? RELIC_TIER_ORDER.length : index;
}

function compareTiers(a: string, b: string): number {
  const diff = tierRank(a) - tierRank(b);
  if (diff !== 0) return diff;
  return compareNames(a, b);
}

function formatRelicCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[ivx]+$/i.test(trimmed)) return trimmed.toUpperCase();
  if (/^[a-z]+$/i.test(trimmed) && trimmed.length > 1) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  }
  return trimmed.toUpperCase();
}

function positiveInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function finiteDucats(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isKnownRefinement(value: string): value is RelicRefinement {
  return (RELIC_REFINEMENTS as readonly string[]).includes(value);
}

const NAME_COLLATOR = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Comparateur de noms français partagé (bien plus rapide que localeCompare recréé). */
export function compareNames(a: string, b: string): number {
  return NAME_COLLATOR.compare(a, b);
}

/** Noms FR et EN d’un objet Warframe Market (alias d’import et de recherche). */
function localizedAliases(item: MarketCatalogItem): string[] {
  const candidates = [
    item.i18n?.fr?.name,
    item.i18n?.en?.name,
    marketItemName(item, 'fr'),
    marketItemName(item, 'en'),
  ];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const name = typeof candidate === 'string' ? candidate.trim() : '';
    if (name) seen.add(name);
  }
  return [...seen];
}

const REWARD_RARITY_BY_STATE: Record<RelicRefinement, { common: number; uncommon: number; rareMax: number }> = {
  intact: { common: 25.33, uncommon: 11, rareMax: 5 },
  exceptional: { common: 23.33, uncommon: 13, rareMax: 8 },
  flawless: { common: 20, uncommon: 17, rareMax: 9 },
  radiant: { common: 16.67, uncommon: 20, rareMax: 12 },
};

/**
 * WFCD marque « Uncommon » aussi bien les communes (25,33 %) que les peu
 * communes (11 %), et passe la rare à « Uncommon » une fois raffinée. On
 * retrouve la rareté réelle à partir des tables de chance par raffinement.
 */
function classifyRewardRarity(rawRarity: string, chance: number, refinement: RelicRefinement): string {
  const raw = rawRarity.trim().toLowerCase();
  const table = REWARD_RARITY_BY_STATE[refinement];
  if (chance <= table.rareMax || (raw === 'rare' && refinement !== 'radiant' && chance <= 12)) {
    return 'Rare';
  }
  if (raw === 'common') return 'Common';
  return Math.abs(chance - table.common) <= Math.abs(chance - table.uncommon) ? 'Common' : 'Uncommon';
}

function rewardRarityRank(rarity: string): number {
  switch (rarity.trim().toLowerCase()) {
    case 'common':
      return 0;
    case 'uncommon':
      return 1;
    case 'rare':
      return 2;
    default:
      return 0;
  }
}

/* ------------------------------------------------------------------ */
/* Reliques : catalogue et calculs                                     */
/* ------------------------------------------------------------------ */

interface RawRelicReward {
  itemName: string;
  rarity: string;
  chance: number;
  source: MarketCatalogItem | null;
}

function parseReward(raw: unknown, marketByEnglishName: Map<string, MarketCatalogItem>): RawRelicReward | null {
  if (!isRecord(raw)) return null;
  const itemName = asTrimmedString(raw.itemName);
  if (!itemName) return null;
  const rarity = asTrimmedString(raw.rarity) || 'Inconnue';
  const chanceRaw = typeof raw.chance === 'number' && Number.isFinite(raw.chance) ? raw.chance : 0;
  const chance = Math.min(100, Math.max(0, chanceRaw));
  const source = marketByEnglishName.get(lookupKey(itemName)) ?? null;
  return { itemName, rarity, chance, source };
}

function toRelicReward(raw: RawRelicReward, language: Language, refinement: RelicRefinement): RelicReward {
  const rarity = classifyRewardRarity(raw.rarity, raw.chance, refinement);
  if (!raw.source) {
    return {
      name: raw.itemName,
      englishName: raw.itemName,
      rarity,
      chance: raw.chance,
      ducats: null,
    };
  }
  const source = raw.source;
  return {
    name: marketItemName(source, language) || raw.itemName,
    englishName: raw.itemName,
    slug: source.slug,
    key: marketInventoryKey(source),
    rarity,
    chance: raw.chance,
    ducats: finiteDucats(source.ducats),
  };
}

/**
 * Construit le catalogue des reliques à partir des données de drop WFCD et du
 * catalogue Warframe Market (noms localisés, icônes, voûtées, pièces liées).
 */
export function buildRelicCatalog(
  raw: unknown,
  marketItems: MarketCatalogItem[],
  language: Language,
): RelicEntry[] {
  if (!isRecord(raw) || !Array.isArray(raw.relics)) {
    throw new Error('Données de reliques WFCD invalides.');
  }

  const marketBySlug = new Map<string, MarketCatalogItem>();
  const relicMarketBySlug = new Map<string, MarketCatalogItem>();
  const marketByEnglishName = new Map<string, MarketCatalogItem>();
  for (const item of marketItems) {
    if (!item || typeof item.slug !== 'string') continue;
    if (!marketBySlug.has(item.slug)) marketBySlug.set(item.slug, item);
    const tags = Array.isArray(item.tags) ? item.tags : [];
    if (tags.includes('relic') && !relicMarketBySlug.has(item.slug)) {
      relicMarketBySlug.set(item.slug, item);
    }
    const englishName = asTrimmedString(item.i18n?.en?.name);
    if (englishName) {
      const key = lookupKey(englishName);
      if (!marketByEnglishName.has(key)) marketByEnglishName.set(key, item);
    }
  }

  interface RelicGroup {
    tier: string;
    code: string;
    states: Map<RelicRefinement, RelicReward[]>;
  }
  const groups = new Map<string, RelicGroup>();

  for (const entry of raw.relics) {
    if (!isRecord(entry)) continue;
    const rawTier = asTrimmedString(entry.tier);
    const rawName = asTrimmedString(entry.relicName);
    const rawState = asTrimmedString(entry.state).toLowerCase();
    if (!rawTier || !rawName || !isKnownRefinement(rawState)) continue;

    const tier = canonicalTier(rawTier);
    const code = formatRelicCode(rawName);
    const groupKey = `${tier.toLowerCase()}|${rawName.toUpperCase()}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = { tier, code, states: new Map() };
      groups.set(groupKey, group);
    }

    const rawRewards = Array.isArray(entry.rewards) ? entry.rewards : [];
    const rewards: RelicReward[] = [];
    for (const reward of rawRewards) {
      const parsed = parseReward(reward, marketByEnglishName);
      if (parsed) rewards.push(toRelicReward(parsed, language, rawState));
    }
    rewards.sort(
      (a, b) =>
        rewardRarityRank(a.rarity) - rewardRarityRank(b.rarity) ||
        b.chance - a.chance ||
        compareNames(a.name, b.name),
    );
    group.states.set(rawState, rewards);
  }

  const entries: RelicEntry[] = [];
  for (const group of groups.values()) {
    const refinements = RELIC_REFINEMENTS.filter((refinement) => group.states.has(refinement));
    if (refinements.length === 0) continue;

    const slug = `${slugify(group.tier)}_${slugify(group.code)}_relic`;
    const displayName = `${group.tier} ${group.code}`;
    const marketItem = relicMarketBySlug.get(slug) ?? marketBySlug.get(slug) ?? null;
    const localized = marketItem ? marketItemName(marketItem, language) : '';
    const englishName =
      asTrimmedString(marketItem?.i18n?.en?.name) || `${displayName} Relic`;
    const vaulted = Boolean(
      marketItem && (marketItem as MarketCatalogItem & { vaulted?: unknown }).vaulted === true,
    );
    const icon = marketItem ? marketItemIcon(marketItem, language) || undefined : undefined;
    const rewards: Partial<Record<RelicRefinement, RelicReward[]>> = {};
    for (const refinement of refinements) {
      rewards[refinement] = group.states.get(refinement) ?? [];
    }

    entries.push({
      slug,
      tier: group.tier,
      code: group.code,
      displayName,
      name: localized || displayName,
      englishName,
      vaulted,
      icon,
      refinements,
      rewards,
    });
  }

  return entries.sort((a, b) => {
    const byTier = compareTiers(a.tier, b.tier);
    if (byTier !== 0) return byTier;
    return compareNames(a.code, b.code);
  });
}

export async function fetchRelicDrops(): Promise<unknown> {
  return apiFetch<unknown>(RELIC_DROPS_URL, { ttlSeconds: 24 * 60 * 60 });
}

export function useRelicCatalog(
  marketItems: MarketCatalogItem[] | undefined,
  language: Language,
  enabled = true,
  /** Horodatage du catalogue Market : invalide les reliques si le catalogue change. */
  marketUpdatedAt = 0,
): UseQueryResult<RelicEntry[], Error> {
  return useQuery<RelicEntry[], Error>({
    queryKey: ['inventory', 'relic-catalog', language, marketItems?.length ?? 0, marketUpdatedAt],
    queryFn: async () => buildRelicCatalog(await fetchRelicDrops(), marketItems ?? [], language),
    enabled: enabled && Boolean(marketItems && marketItems.length > 0),
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}

/** Espérance de ducats d'une liste de récompenses (chances en %). */
export function expectedDucats(rewards: RelicReward[] | undefined): number | null {
  if (!rewards || rewards.length === 0) return null;
  let total = 0;
  let hasKnownValue = false;
  for (const reward of rewards) {
    if (typeof reward.ducats !== 'number' || !Number.isFinite(reward.ducats)) continue;
    const chance = Number.isFinite(reward.chance) ? Math.min(100, Math.max(0, reward.chance)) : 0;
    total += (chance / 100) * reward.ducats;
    hasKnownValue = true;
  }
  return hasKnownValue ? round2(total) : null;
}

export function refineCost(from: RelicRefinement, to: RelicRefinement): number {
  return Math.max(0, RELIC_REFINEMENT_COSTS[to] - RELIC_REFINEMENT_COSTS[from]);
}

/** Plafond de traces du Néant : 100 + 50 × rang de maîtrise. */
export function voidTracesCap(masteryRank: number): number {
  const rank = typeof masteryRank === 'number' && Number.isFinite(masteryRank)
    ? Math.max(0, Math.floor(masteryRank))
    : 0;
  return 100 + 50 * rank;
}

/** Chance cumulée en pourcentage pour une escouade de 1 à 4 joueurs. */
export function chanceWithSquad(chancePercent: number, players: number): number {
  const single = Number.isFinite(chancePercent) ? Math.min(100, Math.max(0, chancePercent)) : 0;
  const count = Number.isFinite(players) ? Math.min(4, Math.max(1, Math.floor(players))) : 1;
  if (single <= 0) return 0;
  if (single >= 100) return 100;
  return 100 * (1 - Math.pow(1 - single / 100, count));
}

/** Nombre d'ouvertures pour atteindre au moins `targetPercent` de chance. */
export function runsForAtLeastChance(chancePercent: number, targetPercent = 90): number | null {
  if (!Number.isFinite(chancePercent) || chancePercent <= 0) return null;
  if (chancePercent >= 100) return 1;
  if (!Number.isFinite(targetPercent) || targetPercent <= 0) return 0;
  if (targetPercent >= 100) return null;
  const chance = chancePercent / 100;
  const target = targetPercent / 100;
  return Math.ceil(Math.log(1 - target) / Math.log(1 - chance));
}

/** Synthèse des reliques possédées (toutes variantes de raffinement). */
export function summarizeRelics(
  relics: RelicEntry[],
  inventory: Record<string, number>,
): RelicStockSummary {
  const byTierMap = new Map<string, number>();
  const byRefinement: Record<RelicRefinement, number> = {
    intact: 0,
    exceptional: 0,
    flawless: 0,
    radiant: 0,
  };
  let total = 0;
  let vaulted = 0;
  let distinct = 0;
  let ducats = 0;

  for (const relic of relics) {
    let hasAny = false;
    for (const refinement of RELIC_REFINEMENTS) {
      const quantity = positiveInt(inventory[relicInventoryKey(relic.slug, refinement)]);
      if (quantity <= 0) continue;
      hasAny = true;
      total += quantity;
      byRefinement[refinement] += quantity;
      byTierMap.set(relic.tier, (byTierMap.get(relic.tier) ?? 0) + quantity);
      if (relic.vaulted) vaulted += quantity;
      const value = expectedDucats(relic.rewards[refinement]);
      if (value !== null) ducats += value * quantity;
    }
    if (hasAny) distinct += 1;
  }

  const byTier = [...byTierMap.entries()]
    .map(([tier, count]) => ({ tier, count }))
    .sort((a, b) => compareTiers(a.tier, b.tier));

  return {
    total,
    vaulted,
    distinct,
    ducats: round2(ducats),
    byTier,
    byRefinement,
  };
}

/* ------------------------------------------------------------------ */
/* Objets Prime                                                        */
/* ------------------------------------------------------------------ */

function isPrimePartItem(item: MarketCatalogItem): boolean {
  const tags = Array.isArray(item.tags) ? item.tags : [];
  if (tags.includes('set') || tags.includes('mod') || tags.includes('relic')) return false;
  if (!tags.includes('prime')) return false;
  if (tags.includes('component') || tags.includes('blueprint')) return true;
  // Deux pièces Prime (Kavasa Prime Band/Buckle) ne portent que le tag `prime`,
  // mais restent des composants d'ensemble avec une valeur en ducats.
  return typeof item.ducats === 'number' && Number.isFinite(item.ducats) && item.ducats > 0;
}

export function buildPrimePartCatalog(
  marketItems: MarketCatalogItem[],
  language: Language,
): PrimePartEntry[] {
  const byKey = new Map<string, PrimePartEntry>();
  for (const item of marketItems) {
    if (!item || typeof item.slug !== 'string' || !isPrimePartItem(item)) continue;
    const key = marketInventoryKey(item);
    if (byKey.has(key)) continue;
    const tags = Array.isArray(item.tags) ? [...item.tags] : [];
    const name = marketItemName(item, language) || item.slug;
    const englishName = asTrimmedString(item.i18n?.en?.name) || name;
    const icon = marketItemIcon(item, language) || undefined;
    byKey.set(key, {
      key,
      slug: item.slug,
      name,
      englishName,
      icon,
      ducats: finiteDucats(item.ducats),
      isBlueprint: tags.includes('blueprint') || /blueprint/i.test(englishName),
      tags,
      aliases: localizedAliases(item),
    });
  }
  return [...byKey.values()].sort((a, b) => compareNames(a.name, b.name));
}

function fallbackSetPartSlugs(
  setItem: MarketCatalogItem,
  marketItems: MarketCatalogItem[],
): string[] {
  const englishName = asTrimmedString(setItem.i18n?.en?.name);
  const base = englishName.replace(/\s+set$/i, '').trim();
  if (!base) return [];
  const prefix = `${lookupKey(base)} `;
  const slugs: string[] = [];
  for (const candidate of marketItems) {
    if (!candidate || candidate.slug === setItem.slug || !isPrimePartItem(candidate)) continue;
    const candidateName = asTrimmedString(candidate.i18n?.en?.name);
    if (!candidateName) continue;
    if (lookupKey(candidateName).startsWith(prefix)) slugs.push(candidate.slug);
  }
  return slugs;
}

/**
 * Composition d’un ensemble Prime : mapping exact `PRIME_SET_PARTS` (slugs
 * répétés = quantité requise), avec repli par préfixe de nom pour les
 * ensembles plus récents. Partagé par l’onglet Prime et l’import Warframe Market.
 */
export function resolvePrimeSetPartSlugs(
  setItem: MarketCatalogItem,
  marketItems: MarketCatalogItem[],
): string[] {
  const mapped = Object.prototype.hasOwnProperty.call(PRIME_SET_PARTS, setItem.slug)
    ? PRIME_SET_PARTS[setItem.slug]
    : undefined;
  return mapped && mapped.length > 0 ? mapped : fallbackSetPartSlugs(setItem, marketItems);
}

/**
 * Progression des ensembles Prime : composition exacte issue de
 * `PRIME_SET_PARTS` (relevée depuis Warframe Market), avec repli par préfixe
 * de nom pour les ensembles plus récents.
 */
export function buildPrimeSets(
  marketItems: MarketCatalogItem[],
  inventory: Record<string, number>,
  language: Language,
): PrimeSetProgress[] {
  const bySlug = new Map<string, MarketCatalogItem>();
  for (const item of marketItems) {
    if (item && typeof item.slug === 'string' && !bySlug.has(item.slug)) bySlug.set(item.slug, item);
  }

  const sets: PrimeSetProgress[] = [];
  for (const setItem of marketItems) {
    if (!setItem || typeof setItem.slug !== 'string') continue;
    const tags = Array.isArray(setItem.tags) ? setItem.tags : [];
    if (!tags.includes('prime') || !tags.includes('set')) continue;

    const partSlugs = resolvePrimeSetPartSlugs(setItem, marketItems);

    const requiredBySlug = new Map<string, number>();
    for (const slug of partSlugs) {
      if (!slug || slug === setItem.slug) continue;
      const partItem = bySlug.get(slug);
      if (!partItem || !isPrimePartItem(partItem)) continue;
      requiredBySlug.set(slug, (requiredBySlug.get(slug) ?? 0) + 1);
    }
    if (requiredBySlug.size === 0) continue;

    const parts: PrimeSetPart[] = [];
    for (const [slug, required] of requiredBySlug.entries()) {
      const partItem = bySlug.get(slug);
      if (!partItem) continue;
      const key = marketInventoryKey(partItem);
      const owned = positiveInt(inventory[key]);
      const name = marketItemName(partItem, language) || partItem.slug;
      parts.push({
        key,
        slug,
        name,
        icon: marketItemIcon(partItem, language) || undefined,
        required,
        owned,
        missing: Math.max(0, required - owned),
        ducats: finiteDucats(partItem.ducats),
      });
    }
    if (parts.length === 0) continue;
    parts.sort((a, b) => compareNames(a.name, b.name));

    const totalParts = parts.reduce((sum, part) => sum + part.required, 0);
    const ownedParts = parts.reduce((sum, part) => sum + Math.min(part.owned, part.required), 0);
    const missingParts = parts.filter((part) => part.missing > 0);
    const missingDucats = parts.reduce(
      (sum, part) => sum + (part.ducats !== null ? part.missing * part.ducats : 0),
      0,
    );
    const totalDucats = parts.reduce(
      (sum, part) => sum + (part.ducats !== null ? part.required * part.ducats : 0),
      0,
    );
    const percent = totalParts > 0 ? Math.round((ownedParts / totalParts) * 100) : 0;
    const name = marketItemName(setItem, language) || setItem.slug;

    sets.push({
      slug: setItem.slug,
      name,
      icon: marketItemIcon(setItem, language) || undefined,
      ducats: finiteDucats(setItem.ducats),
      parts,
      ownedParts,
      totalParts,
      missingParts,
      missingDucats,
      totalDucats,
      percent,
      complete: missingParts.length === 0,
    });
  }

  return sets.sort((a, b) => compareNames(a.name, b.name));
}

/* ------------------------------------------------------------------ */
/* Mods et arcanes                                                     */
/* ------------------------------------------------------------------ */

const RARITY_TAGS = ['legendary', 'rare', 'uncommon', 'common', 'peculiar'] as const;

function resolveRarity(item: MarketCatalogItem, tags: string[]): string | undefined {
  const explicit = typeof item.rarity === 'string' ? item.rarity.trim().toLowerCase() : '';
  if (explicit) return explicit;
  for (const rarity of RARITY_TAGS) {
    if (tags.includes(rarity)) return rarity;
  }
  return undefined;
}

export function buildModArcaneCatalog(
  marketItems: MarketCatalogItem[],
  language: Language,
): ModArcaneEntry[] {
  const byKey = new Map<string, ModArcaneEntry>();
  for (const item of marketItems) {
    if (!item || typeof item.slug !== 'string') continue;
    const tags = Array.isArray(item.tags) ? [...item.tags] : [];
    const isArcane = tags.includes('arcane_enhancement');
    const isMod = tags.includes('mod');
    if (!isArcane && !isMod) continue;
    if (
      tags.includes('riven') ||
      tags.includes('riven_mod') ||
      tags.includes('veiled_riven') ||
      item.slug === 'riven' ||
      item.slug.startsWith('riven_')
    ) {
      continue;
    }
    // Faux objets du catalogue Market (pools d’augments, pack Steam) sans objet réel.
    if (item.slug.endsWith('_augment_mod') || item.slug === 'equilibrium_steam_pinnacle_pack') {
      continue;
    }
    const key = marketInventoryKey(item);
    if (byKey.has(key)) continue;
    const name = marketItemName(item, language) || item.slug;
    const englishName = asTrimmedString(item.i18n?.en?.name) || name;
    const maxRank =
      typeof item.maxRank === 'number' && Number.isFinite(item.maxRank) && item.maxRank > 0
        ? Math.floor(item.maxRank)
        : undefined;
    byKey.set(key, {
      key,
      slug: item.slug,
      name,
      englishName,
      // Les 4 mods Peculiar portent aussi le tag arcane_enhancement : le tag mod prime.
      kind: isArcane && !isMod ? 'arcane' : 'mod',
      icon: marketItemIcon(item, language) || undefined,
      maxRank,
      rarity: resolveRarity(item, tags),
      tags,
      aliases: localizedAliases(item),
    });
  }
  return [...byKey.values()].sort((a, b) => compareNames(a.name, b.name));
}

/** Reliques réellement présentes dans l’inventaire (références de base + copies). */
export function directRelicStock(inventory: Record<string, number>): { types: number; units: number } {
  const slugs = new Set<string>();
  let units = 0;
  for (const [key, count] of Object.entries(inventory)) {
    const parsed = parseRelicInventoryKey(key);
    if (!parsed || !Number.isFinite(count) || count <= 0) continue;
    slugs.add(parsed.slug);
    units += Math.floor(count);
  }
  return { types: slugs.size, units };
}

/* ------------------------------------------------------------------ */
/* Synthèse globale                                                    */
/* ------------------------------------------------------------------ */

export function summarizeInventory(params: {
  inventory: Record<string, number>;
  relics: RelicEntry[];
  primeParts: PrimePartEntry[];
  modArcanes: ModArcaneEntry[];
}): FullInventorySummary {
  const { inventory, relics, primeParts, modArcanes } = params;
  let relicTypes = 0;
  let relicUnits = 0;
  let relicDucats = 0;
  const seenRelicVariants = new Set<string>();
  for (const relic of relics) {
    for (const refinement of RELIC_REFINEMENTS) {
      const key = relicInventoryKey(relic.slug, refinement);
      if (seenRelicVariants.has(key)) continue;
      const quantity = positiveInt(inventory[key]);
      if (quantity <= 0) continue;
      seenRelicVariants.add(key);
      relicTypes += 1;
      relicUnits += quantity;
      const value = expectedDucats(relic.rewards[refinement]);
      if (value !== null) relicDucats += value * quantity;
    }
  }

  const seenPrimeKeys = new Set<string>();
  let primeTypes = 0;
  let primeUnits = 0;
  let primeDucats = 0;
  for (const part of primeParts) {
    if (seenPrimeKeys.has(part.key)) continue;
    const quantity = positiveInt(inventory[part.key]);
    if (quantity <= 0) continue;
    seenPrimeKeys.add(part.key);
    primeTypes += 1;
    primeUnits += quantity;
    if (part.ducats !== null) primeDucats += quantity * part.ducats;
  }

  const seenModKeys = new Set<string>();
  let modTypes = 0;
  let modCopies = 0;
  let arcaneTypes = 0;
  let arcaneCopies = 0;
  for (const entry of modArcanes) {
    if (seenModKeys.has(entry.key)) continue;
    const quantity = positiveInt(inventory[entry.key]);
    if (quantity <= 0) continue;
    seenModKeys.add(entry.key);
    if (entry.kind === 'arcane') {
      arcaneTypes += 1;
      arcaneCopies += quantity;
    } else {
      modTypes += 1;
      modCopies += quantity;
    }
  }

  return {
    relicTypes,
    relicUnits,
    relicDucats: round2(relicDucats),
    primeTypes,
    primeUnits,
    primeDucats,
    modTypes,
    modCopies,
    arcaneTypes,
    arcaneCopies,
  };
}
