import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http';
import type { Language, WarframeItem, WeaponDamage, WeaponItem } from '@/lib/types';

/* ------------------------------------------------------------------ */
/* Sources                                                             */
/* ------------------------------------------------------------------ */

const WARFRAME_FIELDS = [
  'uniqueName',
  'name',
  'description',
  'health',
  'shield',
  'armor',
  'power',
  'sprintSpeed',
  'masteryReq',
  'passiveDescription',
  'abilities',
  'imageName',
  'category',
  'type',
  'tradable',
  'isPrime',
  'masterable',
  'releaseDate',
  'introduced',
  'buildPrice',
  'buildTime',
  'skipBuildTimePrice',
  'maxLevelCap',
  'components',
  'aura',
  'polarities',
].join(',');

const WEAPON_FIELDS = [
  'name',
  'uniqueName',
  'type',
  'category',
  'masteryReq',
  'damage',
  'criticalChance',
  'criticalMultiplier',
  'procChance',
  'fireRate',
  'magazineSize',
  'reloadTime',
  'accuracy',
  'trigger',
  'description',
  'imageName',
  'tradable',
  'disposition',
  'isPrime',
  'vaulted',
  'masterable',
  'buildPrice',
  'buildTime',
  'skipBuildTimePrice',
  'maxLevelCap',
  'components',
  'polarities',
  'introduced',
  'releaseDate',
].join(',');

export function warframesUrl(language: Language): string {
  return `https://api.warframestat.us/warframes/?language=${encodeURIComponent(language)}&only=${WARFRAME_FIELDS}`;
}

export function weaponsUrl(language: Language): string {
  return `https://api.warframestat.us/weapons/?language=${encodeURIComponent(language)}&only=${WEAPON_FIELDS}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toWarframeList(payload: unknown): WarframeItem[] {
  if (!Array.isArray(payload)) throw new Error('Le codex Warframes a renvoyé une réponse inattendue.');
  return payload
    .filter((entry): entry is WarframeItem => isRecord(entry) && typeof entry.uniqueName === 'string' && typeof entry.name === 'string')
    .map((entry) => ({ ...entry, abilities: Array.isArray(entry.abilities) ? entry.abilities : [] }));
}

/** Priorité d’une entrée en cas de doublon de nom : données de fabrication puis dégâts. */
function weaponDuplicateScore(item: WeaponItem): number {
  const hasBuildData =
    (typeof item.buildPrice === 'number' && item.buildPrice > 0) ||
    (Array.isArray(item.components) && item.components.length > 0);
  const total = typeof item.damage?.total === 'number' && Number.isFinite(item.damage.total) ? item.damage.total : 0;
  return (hasBuildData ? 1_000_000 : 0) + total;
}

export function toWeaponList(payload: unknown): WeaponItem[] {
  if (!Array.isArray(payload)) throw new Error('Le codex Armes a renvoyé une réponse inattendue.');
  const valid = payload.filter(
    (entry): entry is WeaponItem => isRecord(entry) && typeof entry.uniqueName === 'string' && typeof entry.name === 'string',
  );
  // Le codex contient des doublons (deux « Grimoire », variantes PvP de frappes Zaw) :
  // on garde une seule entrée par nom, celle qui porte les données de fabrication.
  const byName = new Map<string, WeaponItem>();
  for (const item of valid) {
    const key = normalizeForSearch(item.name);
    const previous = byName.get(key);
    if (!previous || weaponDuplicateScore(item) > weaponDuplicateScore(previous)) byName.set(key, item);
  }
  return [...byName.values()];
}

const ARSENAL_TTL_SECONDS = 24 * 60 * 60;

/** Codex complet des Warframes et Archwings (128 entrées au 26/12/2026). */
export function useWarframes(language: Language): UseQueryResult<WarframeItem[], Error> {
  return useQuery<WarframeItem[], Error>({
    queryKey: ['arsenal', 'warframes', language],
    queryFn: async () => toWarframeList(await apiFetch<unknown>(warframesUrl(language), { ttlSeconds: ARSENAL_TTL_SECONDS })),
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
}

/** Codex complet des armes (644 entrées au 26/12/2026, composants Zaw inclus). */
export function useWeapons(language: Language): UseQueryResult<WeaponItem[], Error> {
  return useQuery<WeaponItem[], Error>({
    queryKey: ['arsenal', 'weapons', language],
    queryFn: async () => toWeaponList(await apiFetch<unknown>(weaponsUrl(language), { ttlSeconds: ARSENAL_TTL_SECONDS })),
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
}

/* ------------------------------------------------------------------ */
/* Types d'interface                                                   */
/* ------------------------------------------------------------------ */

export type ContentTab = 'warframes' | 'weapons';
export type PrimeFilter = 'all' | 'prime' | 'standard';
export type ProgressFilter = 'all' | 'mastered' | 'owned' | 'toMaster';
export type SortKey = 'name-asc' | 'name-desc' | 'mr-asc' | 'mr-desc';
export type FrameCategoryFilter = 'all' | 'Warframes' | 'Archwing';
export type WeaponCategoryFilter = 'all' | WeaponCategory;
export type WeaponCategory = 'Primary' | 'Secondary' | 'Melee' | 'Arch-Gun' | 'Arch-Melee';

export type ArsenalEntry =
  | { kind: 'warframe'; item: WarframeItem }
  | { kind: 'weapon'; item: WeaponItem };

export const WEAPON_CATEGORIES: WeaponCategory[] = ['Primary', 'Secondary', 'Melee', 'Arch-Gun', 'Arch-Melee'];

/* ------------------------------------------------------------------ */
/* Libellés français                                                   */
/* ------------------------------------------------------------------ */

export const WEAPON_CATEGORY_LABELS: Record<string, string> = {
  Primary: 'Primaires',
  Secondary: 'Secondaires',
  Melee: 'Mêlée',
  'Arch-Gun': 'Archi-fusils',
  'Arch-Melee': 'Archi-mêlées',
};

export const WEAPON_CATEGORY_BADGES: Record<string, string> = {
  Primary: 'Primaire',
  Secondary: 'Secondaire',
  Melee: 'Mêlée',
  'Arch-Gun': 'Archi-fusil',
  'Arch-Melee': 'Archi-mêlée',
};

export const WEAPON_TYPE_LABELS: Record<string, string> = {
  Rifle: 'Fusil',
  Shotgun: 'Fusil à pompe',
  Pistol: 'Pistolet',
  'Dual Pistols': 'Doubles pistolets',
  Melee: 'Mêlée',
  Bow: 'Arc',
  Sniper: 'Sniper',
  Launcher: 'Lanceur',
  Throwing: 'Arme de lancer',
  'Arch-Gun': 'Archi-fusil',
  'Arch-Melee': 'Archi-mêlée',
  'Zaw Component': 'Composant Zaw',
  Kitgun: 'Kitgun',
  Operator: 'Opérateur',
  Amp: 'Ampli',
};

export const TRIGGER_LABELS: Record<string, string> = {
  AUTO: 'Automatique',
  SEMI: 'Semi-automatique',
  BURST: 'Rafale',
  CHARGE: 'Chargement',
  HELD: 'Maintenu',
  DUPLEX: 'Duplex',
  MELEE: 'Mêlée',
  ACTIVE: 'Actif',
  UNKNOWN: 'Inconnu',
};

/** L’API renvoie le déclencheur déjà localisé (FR ou EN, parfois composé). */
const TRIGGER_ALIASES: Record<string, string> = {
  auto: 'AUTO',
  active: 'ACTIVE',
  activee: 'ACTIVE',
  semi: 'SEMI',
  burst: 'BURST',
  rafale: 'BURST',
  'auto burst': 'BURST',
  'rafale auto': 'BURST',
  charge: 'CHARGE',
  chargee: 'CHARGE',
  held: 'HELD',
  maintenue: 'HELD',
  duplex: 'DUPLEX',
  melee: 'MELEE',
  unknown: 'UNKNOWN',
};

export function frameCategoryOf(item: WarframeItem): 'Warframes' | 'Archwing' {
  return item.category === 'Archwing' ? 'Archwing' : 'Warframes';
}

export function frameKindLabel(item: WarframeItem): string {
  return item.category === 'Archwing' ? 'Archwing' : 'Warframe';
}

export function weaponCategoryBadge(category?: string): string {
  if (!category) return 'Arme';
  return WEAPON_CATEGORY_BADGES[category] ?? category;
}

export function weaponTypeLabel(type?: string): string {
  if (!type) return 'Type inconnu';
  return WEAPON_TYPE_LABELS[type] ?? type;
}

export function triggerLabel(trigger?: string): string {
  const raw = trigger?.trim();
  if (!raw) return 'Inconnu';
  const key = TRIGGER_ALIASES[normalizeForSearch(raw)];
  if (key) return TRIGGER_LABELS[key];
  return capitalize(raw);
}

export function entrySubtitle(entry: ArsenalEntry): string {
  if (entry.kind === 'warframe') {
    return `${frameKindLabel(entry.item)} · MR ${entry.item.masteryReq ?? 0}`;
  }
  const kind = weaponCategoryBadge(entry.item.category);
  const type = weaponTypeLabel(entry.item.type);
  const typePart = type && type !== kind ? ` · ${type}` : '';
  return `${kind}${typePart} · MR ${entry.item.masteryReq ?? 0}`;
}

/* ------------------------------------------------------------------ */
/* Mise en forme des nombres et durées                                 */
/* ------------------------------------------------------------------ */

const decimalFormatters = new Map<number, Intl.NumberFormat>();

export function formatDecimal(value?: number | null, digits = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  let formatter = decimalFormatters.get(digits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
    decimalFormatters.set(digits, formatter);
  }
  return formatter.format(value);
}

export function formatStatPercent(value?: number | null, digits = 1): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${formatDecimal(value * 100, digits)} %`;
}

export function formatCrit(chance?: number | null, multiplier?: number | null): string {
  const c = formatStatPercent(chance, 1);
  const m = formatDecimal(multiplier, 1);
  if (c === '—' && m === '—') return '—';
  if (m === '—') return c;
  if (c === '—') return `× ${m}`;
  return `${c} × ${m}`;
}

export function formatSpeedLabel(category?: string): string {
  return category === 'Melee' || category === 'Arch-Melee' ? "Vitesse d'attaque" : 'Cadence de tir';
}

export function formatSpeed(value?: number | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${formatDecimal(value, 2)} /s`;
}

export function formatSeconds(value?: number | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${formatDecimal(value, 2)} s`;
}

export function formatBuildTime(seconds?: number | null): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} j`);
  if (hours > 0) parts.push(`${hours} h`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (days === 0 && hours === 0 && secs > 0) parts.push(`${secs} s`);
  return parts.length > 0 ? parts.join(' ') : null;
}

export function introducedInfo(item: {
  introduced?: { name?: string; date?: string } | string;
  releaseDate?: string;
}): string | null {
  const name = typeof item.introduced === 'string' ? item.introduced : item.introduced?.name;
  const date = (typeof item.introduced === 'object' ? item.introduced?.date : undefined) ?? item.releaseDate;
  const year = date && /^\d{4}/.test(date) ? date.slice(0, 4) : null;
  if (name && year) return `${name} · ${year}`;
  return name || year || null;
}

export function capitalize(value?: string | null): string {
  if (typeof value !== 'string' || !value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Certaines fiches renvoient une aura sous forme de chaîne (« madurai ») et
 * d'autres sous forme de tableau (« ["aura", "vazarin"] » pour Jade).
 */
export function toLabelList(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      .map((entry) => entry.trim());
  }
  return [];
}

/* ------------------------------------------------------------------ */
/* Dégâts des armes                                                    */
/* ------------------------------------------------------------------ */

const DAMAGE_TYPES: Array<{ key: string; label: string; color: string }> = [
  { key: 'impact', label: 'Impact', color: '#9fb0c7' },
  { key: 'puncture', label: 'Perforation', color: '#e5b76c' },
  { key: 'slash', label: 'Tranchant', color: '#ff7b86' },
  { key: 'heat', label: 'Feu', color: '#ff8a4c' },
  { key: 'cold', label: 'Glace', color: '#7dd3fc' },
  { key: 'electricity', label: 'Électricité', color: '#a78bfa' },
  { key: 'toxin', label: 'Toxine', color: '#6fe3a1' },
  { key: 'blast', label: 'Explosion', color: '#fb923c' },
  { key: 'radiation', label: 'Radiation', color: '#facc15' },
  { key: 'gas', label: 'Gaz', color: '#86efac' },
  { key: 'magnetic', label: 'Magnétique', color: '#60a5fa' },
  { key: 'viral', label: 'Viral', color: '#f472b6' },
  { key: 'corrosive', label: 'Corrosif', color: '#a3e635' },
  { key: 'void', label: 'Vide', color: '#c4b5fd' },
  { key: 'tau', label: 'Tau', color: '#f0abfc' },
  { key: 'true', label: 'Véritable', color: '#f1f5f9' },
];

export interface DamagePart {
  key: string;
  label: string;
  value: number;
  color: string;
  share: number;
}

export function damageBreakdown(damage?: WeaponDamage): DamagePart[] {
  if (!damage) return [];
  // Un total explicitement nul (composants Zaw) ne doit pas produire de fausse répartition.
  if (typeof damage.total === 'number' && Number.isFinite(damage.total) && damage.total <= 0) return [];
  const raw = damage as Record<string, number | undefined>;
  const parts = DAMAGE_TYPES.map((type) => {
    const value = raw[type.key];
    return typeof value === 'number' && Number.isFinite(value) && value > 0
      ? { key: type.key, label: type.label, value, color: type.color, share: 0 }
      : null;
  }).filter((part): part is DamagePart => part !== null);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return parts.map((part) => ({ ...part, share: total > 0 ? part.value / total : 0 }));
}

export function weaponDamageTotal(item: WeaponItem): number | null {
  // Quand l’API fournit un total, c’est la seule référence : un total nul
  // (composants Zaw) reste « — », même si une composante parasite vaut 0,5.
  if (typeof item.damage?.total === 'number' && Number.isFinite(item.damage.total)) {
    return item.damage.total > 0 ? item.damage.total : null;
  }
  if (typeof item.totalDamage === 'number' && Number.isFinite(item.totalDamage)) {
    return item.totalDamage > 0 ? item.totalDamage : null;
  }
  const total = damageBreakdown(item.damage).reduce((sum, part) => sum + part.value, 0);
  return total > 0 ? total : null;
}

export function weaponDamageLabel(item: WeaponItem): string {
  const total = weaponDamageTotal(item);
  return total === null ? '—' : formatDecimal(total, 1);
}

/* ------------------------------------------------------------------ */
/* Nettoyage des textes du jeu                                         */
/* ------------------------------------------------------------------ */

/**
 * Retire les balises de mise en forme (`<DT_SLASH_COLOR>`) et remplace les
 * variables de jeu (`|DAMAGE|`) par une ellipse lisible.
 */
export function cleanMarkup(text?: string | null): string {
  if (!text) return '';
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\|[A-Z0-9_]+\|/g, '…')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/* ------------------------------------------------------------------ */
/* Filtres et tri                                                      */
/* ------------------------------------------------------------------ */

export interface EntryFilterState {
  query: string;
  prime: PrimeFilter;
  progress: ProgressFilter;
  frameCategory: FrameCategoryFilter;
  weaponCategory: WeaponCategoryFilter;
  sort: SortKey;
}

export function haystackFor(entry: ArsenalEntry): string {
  const item = entry.item;
  const base = [item.name, item.description ?? '', item.type ?? '', item.category ?? ''];
  if (entry.kind === 'warframe') {
    base.push(entry.item.passiveDescription ?? '');
    for (const ability of entry.item.abilities ?? []) {
      base.push(ability.name, ability.description ?? '');
    }
  }
  return normalizeForSearch(base.join(' '));
}

export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true });
}

export function filterAndSortEntries(
  entries: ArsenalEntry[],
  filters: EntryFilterState,
  mastered: Set<string>,
  owned: Set<string>,
): ArsenalEntry[] {
  const tokens = normalizeForSearch(filters.query).split(/\s+/).filter(Boolean);

  const filtered = entries.filter((entry) => {
    const item = entry.item;

    if (entry.kind === 'warframe') {
      if (filters.frameCategory !== 'all' && frameCategoryOf(entry.item) !== filters.frameCategory) return false;
    } else if (filters.weaponCategory !== 'all' && entry.item.category !== filters.weaponCategory) {
      return false;
    }

    const isPrime = item.isPrime === true;
    if (filters.prime === 'prime' && !isPrime) return false;
    if (filters.prime === 'standard' && isPrime) return false;

    const masteredItem = mastered.has(item.uniqueName);
    if (filters.progress === 'mastered' && (!masteredItem || item.masterable === false)) return false;
    if (filters.progress === 'owned' && !owned.has(item.uniqueName)) return false;
    if (filters.progress === 'toMaster' && (item.masterable === false || masteredItem)) return false;

    if (tokens.length > 0) {
      const haystack = haystackFor(entry);
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }

    return true;
  });

  const direction = filters.sort === 'name-desc' || filters.sort === 'mr-desc' ? -1 : 1;
  return filtered.sort((a, b) => {
    if (filters.sort === 'mr-asc' || filters.sort === 'mr-desc') {
      const diff = (a.item.masteryReq ?? 0) - (b.item.masteryReq ?? 0);
      if (diff !== 0) return diff * direction;
      return compareNames(a.item.name, b.item.name);
    }
    return compareNames(a.item.name, b.item.name) * direction;
  });
}

export function hasActiveFilters(tab: ContentTab, filters: EntryFilterState): boolean {
  const categoryActive = tab === 'warframes' ? filters.frameCategory !== 'all' : filters.weaponCategory !== 'all';
  return (
    filters.query.trim().length > 0 ||
    filters.prime !== 'all' ||
    filters.progress !== 'all' ||
    categoryActive
  );
}
