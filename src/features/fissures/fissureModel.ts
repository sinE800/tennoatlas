import type { Fissure } from '@/lib/types';
import { formatClock, normalizeText } from '@/lib/utils';

/** Filtre « toutes les paliers » (valeur sentinelle). */
export const ALL_TIERS = 'all';

export interface FissureFilters {
  tier: string;
  steelPath: boolean;
  storm: boolean;
  query: string;
}

export const DEFAULT_FILTERS: FissureFilters = {
  tier: ALL_TIERS,
  steelPath: false,
  storm: false,
  query: '',
};

const STANDARD_TIER_ORDER = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'] as const;

export type FissureUrgency = 'critical' | 'soon' | 'calm';

/* ------------------------------------------------------------------ */
/* Traductions d'affichage                                             */
/* ------------------------------------------------------------------ */

const MISSION_LABELS: Record<string, string> = {
  Extermination: 'Extermination',
  Defense: 'Défense',
  'Mobile Defense': 'Défense mobile',
  Survival: 'Survie',
  Capture: 'Capture',
  Rescue: 'Sauvetage',
  Sabotage: 'Sabotage',
  Spy: 'Espionnage',
  Interception: 'Interception',
  Excavation: 'Fouille',
  Assault: 'Assaut',
  Skirmish: 'Escarmouche',
  Volatile: 'Volatile',
  'Void Cascade': 'Cascade du Néant',
  'Void Flood': 'Déluge du Néant',
  Disruption: 'Perturbation',
  Hijack: 'Détournement',
  Defection: 'Défection',
  Pursuit: 'Poursuite',
  Arena: 'Arène',
  'Infested Salvage': 'Récupération infestée',
  Salvage: 'Récupération',
  Alchemy: 'Alchimie',
  'Mirror Defense': 'Défense miroir',
  Ascension: 'Ascension',
  'Hell-Scrub': 'Décapage infernal',
  FreeRoam: 'Libre exploration',
  Conclave: 'Conclave',
  Convoy_defense: 'Défense de convoi',
};

const ENEMY_LABELS: Record<string, string> = {
  Corpus: 'Corpus',
  Grineer: 'Grineer',
  Infested: 'Infestés',
  Orokin: 'Orokin',
  Sentient: 'Sentient',
  Corrupted: 'Corrompus',
  Murmur: 'Murmure',
  'The Murmur': 'Murmure',
  Scaldra: 'Scaldra',
  Techrot: 'Techrot',
  Narmer: 'Narmer',
  Tenno: 'Tenno',
  Crossfire: 'Tir croisé',
  'Kuva Grineer': 'Grineer Kuva',
  'Kuva Lich': 'Liche Kuva',
  'Sisters of Parvos': 'Sœurs de Parvos',
  Stalker: 'Stalker',
};

/** Libellé français d'un type de mission ; conserve la valeur brute si inconnue. */
export function missionTypeLabel(missionType?: string | null): string {
  const raw = missionType?.trim();
  if (!raw) return 'Mission';
  return Object.prototype.hasOwnProperty.call(MISSION_LABELS, raw) ? MISSION_LABELS[raw] : raw;
}

/** Libellé français d'une faction ennemie ; conserve la valeur brute si inconnue. */
export function enemyLabel(enemy?: string | null): string {
  const raw = enemy?.trim();
  if (!raw) return '';
  return Object.prototype.hasOwnProperty.call(ENEMY_LABELS, raw) ? ENEMY_LABELS[raw] : raw;
}

/* ------------------------------------------------------------------ */
/* Apparence par palier (classes Tailwind littérales)                  */
/* ------------------------------------------------------------------ */

export interface TierMeta {
  /** Nom affiché du palier. */
  label: string;
  /** Pastille colorée. */
  dot: string;
  /** Pastille complète (bordure + fond + texte). */
  badge: string;
  /** Filtre actif. */
  chipActive: string;
  /** Dégradé de la barre de progression (« from-… to-… »). */
  bar: string;
  /** Liseré supérieur (« from-… via-… »). */
  line: string;
  /** Halo d'ambiance. */
  wash: string;
  /** Filigrane géant. */
  watermark: string;
}

const FALLBACK_TIER_META: TierMeta = {
  label: 'Fissure',
  dot: 'bg-gold-400',
  badge: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
  chipActive: 'border-gold-400/35 bg-gold-400/[0.13] text-gold-300',
  bar: 'from-gold-500 to-gold-300',
  line: 'from-gold-400/80 via-gold-400/15',
  wash: 'bg-gold-400/[0.08]',
  watermark: 'text-gold-300/[0.06]',
};

const TIER_META: Record<string, TierMeta> = {
  Lith: {
    label: 'Lith',
    dot: 'bg-ice-400',
    badge: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
    chipActive: 'border-ice-400/35 bg-ice-400/[0.13] text-ice-300',
    bar: 'from-ice-500 to-ice-300',
    line: 'from-ice-400/80 via-ice-400/15',
    wash: 'bg-ice-400/[0.08]',
    watermark: 'text-ice-300/[0.06]',
  },
  Meso: {
    label: 'Meso',
    dot: 'bg-violet-400',
    badge: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
    chipActive: 'border-violet-400/35 bg-violet-400/[0.13] text-violet-300',
    bar: 'from-violet-500 to-violet-300',
    line: 'from-violet-400/80 via-violet-400/15',
    wash: 'bg-violet-400/[0.08]',
    watermark: 'text-violet-300/[0.06]',
  },
  Neo: {
    label: 'Neo',
    dot: 'bg-gold-400',
    badge: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
    chipActive: 'border-gold-400/35 bg-gold-400/[0.13] text-gold-300',
    bar: 'from-gold-500 to-gold-300',
    line: 'from-gold-400/80 via-gold-400/15',
    wash: 'bg-gold-400/[0.08]',
    watermark: 'text-gold-300/[0.07]',
  },
  Axi: {
    label: 'Axi',
    dot: 'bg-coral-400',
    badge: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
    chipActive: 'border-coral-400/35 bg-coral-400/[0.13] text-coral-400',
    bar: 'from-coral-500 to-coral-400',
    line: 'from-coral-400/80 via-coral-400/15',
    wash: 'bg-coral-400/[0.08]',
    watermark: 'text-coral-400/[0.06]',
  },
  Requiem: {
    label: 'Requiem',
    dot: 'bg-mint-400',
    badge: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
    chipActive: 'border-mint-400/35 bg-mint-400/[0.13] text-mint-300',
    bar: 'from-mint-500 to-mint-300',
    line: 'from-mint-400/80 via-mint-400/15',
    wash: 'bg-mint-400/[0.08]',
    watermark: 'text-mint-300/[0.06]',
  },
  Omnia: {
    label: 'Omnia',
    dot: 'bg-fuchsia-400',
    badge: 'border-fuchsia-400/25 bg-fuchsia-400/10 text-fuchsia-300',
    chipActive: 'border-fuchsia-400/35 bg-fuchsia-400/[0.13] text-fuchsia-300',
    bar: 'from-fuchsia-500 to-fuchsia-300',
    line: 'from-fuchsia-400/80 via-fuchsia-400/15',
    wash: 'bg-fuchsia-400/[0.08]',
    watermark: 'text-fuchsia-300/[0.06]',
  },
};

/** Métadonnées visuelles d'un palier ; retombe sur un style doré neutre si inconnu. */
export function getTierMeta(tier: string): TierMeta {
  const known = Object.prototype.hasOwnProperty.call(TIER_META, tier) ? TIER_META[tier] : undefined;
  if (known) return known;
  const label = tier?.trim();
  return label ? { ...FALLBACK_TIER_META, label } : FALLBACK_TIER_META;
}

/* ------------------------------------------------------------------ */
/* Calculs purs sur les fissures                                       */
/* ------------------------------------------------------------------ */

function expiryMs(fissure: Fissure): number {
  const value = new Date(fissure?.expiry ?? '').getTime();
  if (!Number.isFinite(value)) return Number.NaN;
  const year = new Date(value).getUTCFullYear();
  // Rejette les dates sentinelles aberrantes (1970, +275760…) : une fissure
  // sans expiration valide ne doit jamais rester « active pour toujours ».
  if (year < 2000 || year > 9000) return Number.NaN;
  return value;
}

function activationMs(fissure: Fissure): number {
  const value = new Date(fissure?.activation ?? '').getTime();
  if (!Number.isFinite(value)) return Number.NaN;
  const year = new Date(value).getUTCFullYear();
  return year >= 2000 && year <= 9000 ? value : Number.NaN;
}

function tierRank(tier: string): number {
  const index = (STANDARD_TIER_ORDER as readonly string[]).indexOf(tier);
  return index === -1 ? STANDARD_TIER_ORDER.length : index;
}

function compareFissures(a: Fissure, b: Fissure): number {
  const expiryA = expiryMs(a);
  const expiryB = expiryMs(b);
  const aValid = Number.isFinite(expiryA);
  const bValid = Number.isFinite(expiryB);
  if (aValid && bValid && expiryA !== expiryB) return expiryA - expiryB;
  if (aValid !== bValid) return aValid ? -1 : 1;
  const rank = tierRank(a.tier ?? '') - tierRank(b.tier ?? '');
  if (rank !== 0) return rank;
  return String(a.node ?? '').localeCompare(String(b.node ?? ''), 'fr');
}

/** Une fissure sans date d’expiration valide n’est jamais considérée comme active. */
export function isFissureActive(fissure: Fissure, now: number): boolean {
  const expiry = expiryMs(fissure);
  return Number.isFinite(expiry) && expiry > now;
}

/** Fissures encore ouvertes, triées par fermeture imminente puis par palier. */
export function getActiveFissures(fissures: readonly Fissure[] | null | undefined, now: number): Fissure[] {
  return (fissures ?? []).filter((fissure) => isFissureActive(fissure, now)).sort(compareFissures);
}

/** Paliers présents dans la liste, dans l'ordre Lith → Meso → Neo → Axi → Requiem → Omnia. */
export function collectTiers(fissures: readonly Fissure[] | null | undefined): string[] {
  const present = new Set<string>();
  for (const fissure of fissures ?? []) {
    if (fissure.tier) present.add(fissure.tier);
  }
  const known = STANDARD_TIER_ORDER.filter((tier) => present.has(tier));
  const extras = [...present].filter((tier) => !(STANDARD_TIER_ORDER as readonly string[]).includes(tier)).sort((a, b) => a.localeCompare(b, 'fr'));
  return [...known, ...extras];
}

function matchesQuery(fissure: Fissure, query: string): boolean {
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeText(
    [
      fissure.node,
      fissure.missionType,
      fissure.missionTypeKey ?? '',
      missionTypeLabel(fissure.missionType),
      fissure.enemy ?? '',
      enemyLabel(fissure.enemy),
      fissure.tier,
    ].join(' '),
  );
  return tokens.every((token) => haystack.includes(token));
}

/** Filtres hors palier (Tranchant d'Acier, Tempête, recherche). */
function matchesBaseFilters(fissure: Fissure, filters: FissureFilters): boolean {
  if (filters.steelPath && !fissure.isHard) return false;
  if (filters.storm && !fissure.isStorm) return false;
  return matchesQuery(fissure, filters.query);
}

/**
 * Applique tous les filtres aux fissures actives.
 * Le résultat reste trié par fermeture imminente.
 */
export function filterFissures(
  fissures: readonly Fissure[] | null | undefined,
  filters: FissureFilters,
  now: number,
): Fissure[] {
  return getActiveFissures(fissures, now).filter((fissure) => {
    if (filters.tier !== ALL_TIERS && fissure.tier !== filters.tier) return false;
    return matchesBaseFilters(fissure, filters);
  });
}

/**
 * Compte les fissures actives par palier en appliquant les filtres hors palier.
 * Permet d'afficher des compteurs cohérents à côté des puces de palier.
 */
export function computeTierCounts(
  fissures: readonly Fissure[] | null | undefined,
  filters: FissureFilters,
  now: number,
): Record<string, number> {
  const counts: Record<string, number> = Object.create(null);
  for (const fissure of getActiveFissures(fissures, now)) {
    if (!matchesBaseFilters(fissure, filters)) continue;
    counts[fissure.tier] = (counts[fissure.tier] ?? 0) + 1;
  }
  return counts;
}

export interface FissureSummary {
  active: number;
  hard: number;
  storm: number;
  next: Fissure | null;
}

/** Indicateurs globaux indépendants des filtres. */
export function computeSummary(
  fissures: readonly Fissure[] | null | undefined,
  now: number,
): FissureSummary {
  const active = getActiveFissures(fissures, now);
  return {
    active: active.length,
    hard: active.filter((fissure) => Boolean(fissure.isHard)).length,
    storm: active.filter((fissure) => Boolean(fissure.isStorm)).length,
    next: active[0] ?? null,
  };
}

/**
 * Part du temps total restante (0–100), ou null si les dates sont inexploitables.
 * La jauge se vide au fil du temps.
 */
export function getFissureProgress(fissure: Fissure, now: number): number | null {
  const expiry = expiryMs(fissure);
  const activation = activationMs(fissure);
  if (!Number.isFinite(expiry) || !Number.isFinite(activation)) return null;
  const total = expiry - activation;
  if (total <= 0) return null;
  const remaining = Math.max(0, Math.min(total, expiry - now));
  return Math.round((remaining / total) * 100);
}

/** Niveau d'urgence selon le temps restant (seuils : 5 min et 15 min). */
export function getUrgency(remainingMs: number): FissureUrgency {
  if (remainingMs < 5 * 60_000) return 'critical';
  if (remainingMs < 15 * 60_000) return 'soon';
  return 'calm';
}

/** Message prêt à coller dans le chat de recrutement du jeu. */
export function buildRecruitmentMessage(fissure: Fissure, now: number): string {
  const expiry = expiryMs(fissure);
  const remaining = Number.isFinite(expiry) ? Math.max(0, expiry - now) : 0;
  const tags = [
    fissure.isHard ? 'Tranchant d’Acier' : null,
    fissure.isStorm ? 'Tempête' : null,
  ].filter((tag): tag is string => Boolean(tag));
  const suffix = tags.length > 0 ? ` (${tags.join(', ')})` : '';
  return `Fissure ${fissure.tier}${suffix} — ${fissure.node} · ${missionTypeLabel(fissure.missionType)} · ${formatClock(remaining)} restantes. Cherche escouade !`;
}
