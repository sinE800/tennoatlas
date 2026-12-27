/**
 * Modèle de données des reliques : butins WFCD, valeurs en ducats, estimations.
 * Fonctions pures — faciles à tester et à réutiliser.
 */

import type {
  Language,
  MarketItem,
  RawRelicItem,
  RelicInventoryEntry,
  RelicRefinement,
  RelicTier,
} from '@/lib/types';
import { marketItemName } from '@/lib/utils';

export const RELIC_RAW_URL = 'https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Relics.json';
export const MARKET_ITEMS_URL = 'https://api.warframe.market/v2/items';

export const RELIC_TIERS: RelicTier[] = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
export const RELIC_REFINEMENTS: RelicRefinement[] = ['Intact', 'Exceptional', 'Flawless', 'Radiant'];

export interface TierMeta {
  /** Classe de badge (bordure + fond + texte). */
  badge: string;
  text: string;
  dot: string;
  /** Dégradé de fond pour les en-têtes. */
  gradient: string;
  /** Anneau autour des visuels. */
  ring: string;
}

export const TIER_META: Record<RelicTier, TierMeta> = {
  Lith: {
    badge: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
    text: 'text-gold-300',
    dot: 'bg-gold-400',
    gradient: 'from-gold-500/20 via-gold-500/5 to-transparent',
    ring: 'border-gold-400/25 bg-gold-400/10',
  },
  Meso: {
    badge: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
    text: 'text-ice-300',
    dot: 'bg-ice-400',
    gradient: 'from-ice-500/20 via-ice-500/5 to-transparent',
    ring: 'border-ice-400/25 bg-ice-400/10',
  },
  Neo: {
    badge: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
    text: 'text-violet-300',
    dot: 'bg-violet-400',
    gradient: 'from-violet-500/20 via-violet-500/5 to-transparent',
    ring: 'border-violet-400/25 bg-violet-400/10',
  },
  Axi: {
    badge: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
    text: 'text-coral-400',
    dot: 'bg-coral-400',
    gradient: 'from-coral-500/20 via-coral-500/5 to-transparent',
    ring: 'border-coral-400/25 bg-coral-400/10',
  },
  Requiem: {
    badge: 'border-rose-400/25 bg-rose-400/10 text-rose-300',
    text: 'text-rose-300',
    dot: 'bg-rose-400',
    gradient: 'from-rose-500/20 via-rose-500/5 to-transparent',
    ring: 'border-rose-400/25 bg-rose-400/10',
  },
};

export interface RefinementMeta {
  label: string;
  badge: string;
  text: string;
  dot: string;
}

export const REFINEMENT_META: Record<RelicRefinement, RefinementMeta> = {
  Intact: {
    label: 'Intacte',
    badge: 'border-white/10 bg-white/[0.05] text-slate-300',
    text: 'text-slate-300',
    dot: 'bg-slate-400',
  },
  Exceptional: {
    label: 'Exceptionnelle',
    badge: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
    text: 'text-ice-300',
    dot: 'bg-ice-400',
  },
  Flawless: {
    label: 'Impeccable',
    badge: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
    text: 'text-violet-300',
    dot: 'bg-violet-400',
  },
  Radiant: {
    label: 'Radieuse',
    badge: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
    text: 'text-gold-300',
    dot: 'bg-gold-400',
  },
};

export function isRelicTier(value: string): value is RelicTier {
  return (RELIC_TIERS as string[]).includes(value);
}

export function isRelicRefinement(value: string): value is RelicRefinement {
  return (RELIC_REFINEMENTS as string[]).includes(value);
}

/* ------------------------------------------------------------------ */
/* Catalogue des reliques (WFCD)                                       */
/* ------------------------------------------------------------------ */

export interface RelicReward {
  key: string;
  /** Nom anglais fourni par WFCD (repli). */
  name: string;
  /** Slug Warframe Market permettant de retrouver le nom localisé et les ducats. */
  slug?: string;
  rarity: string;
  chances: Partial<Record<RelicRefinement, number>>;
}

export interface RelicDetails {
  /** « Axi A1 » — clé unique sans raffinement. */
  key: string;
  tier: RelicTier;
  code: string;
  name: string;
  imageName?: string;
  vaulted: boolean;
  rewards: RelicReward[];
}

export type RelicCatalog = Map<string, RelicDetails>;

interface MutableRelic {
  key: string;
  tier: RelicTier;
  code: string;
  name: string;
  imageName?: string;
  vaulted: boolean;
  rewards: Map<string, RelicReward>;
}

const VARIANT_PATTERN = /^(Lith|Meso|Neo|Axi|Requiem)\s+(\S+)\s+(Intact|Exceptional|Flawless|Radiant)$/;

/** Transforme les 3 368 variantes WFCD en catalogue de 839 reliques (4 raffinements chacune). */
export function buildRelicCatalog(raw: RawRelicItem[]): RelicCatalog {
  const grouped = new Map<string, MutableRelic>();

  for (const item of raw) {
    if (!item || typeof item.name !== 'string') continue;
    const match = VARIANT_PATTERN.exec(item.name.trim());
    if (!match) continue;
    const tier = match[1] as RelicTier;
    const code = match[2];
    const refinement = match[3] as RelicRefinement;
    const name = `${tier} ${code}`;

    let entry = grouped.get(name);
    if (!entry) {
      entry = {
        key: name,
        tier,
        code,
        name,
        imageName: item.imageName,
        vaulted: false,
        rewards: new Map(),
      };
      grouped.set(name, entry);
    }
    if (item.imageName && !entry.imageName) entry.imageName = item.imageName;
    if (item.vaulted) entry.vaulted = true;

    for (const reward of item.rewards ?? []) {
      if (!reward || !reward.item || typeof reward.item.name !== 'string') continue;
      const chance = Number(reward.chance);
      if (!Number.isFinite(chance) || chance <= 0) continue;
      const slug = reward.item.warframeMarket?.urlName;
      const key = slug || reward.item.uniqueName || reward.item.name;
      let target = entry.rewards.get(key);
      if (!target) {
        target = {
          key,
          name: reward.item.name,
          slug,
          rarity: reward.rarity || 'Common',
          chances: {},
        };
        entry.rewards.set(key, target);
      }
      // Si un même butin apparaît deux fois pour un raffinement, les chances s'additionnent.
      target.chances[refinement] = (target.chances[refinement] ?? 0) + chance;
    }
  }

  const catalog: RelicCatalog = new Map();
  for (const [key, entry] of grouped) {
    catalog.set(key, {
      key,
      tier: entry.tier,
      code: entry.code,
      name: entry.name,
      imageName: entry.imageName,
      vaulted: entry.vaulted,
      rewards: [...entry.rewards.values()],
    });
  }
  return catalog;
}

/* ------------------------------------------------------------------ */
/* Marché : noms localisés + ducats                                    */
/* ------------------------------------------------------------------ */

export interface MarketMaps {
  bySlug: Map<string, MarketItem>;
}

export function buildMarketMaps(items: MarketItem[]): MarketMaps {
  const bySlug = new Map<string, MarketItem>();
  for (const item of items) {
    if (item && typeof item.slug === 'string') bySlug.set(item.slug, item);
  }
  return { bySlug };
}

export function rewardDucats(reward: Pick<RelicReward, 'slug'>, market: MarketMaps | null): number | undefined {
  if (!market || !reward.slug) return undefined;
  const item = market.bySlug.get(reward.slug);
  return typeof item?.ducats === 'number' && item.ducats > 0 ? item.ducats : undefined;
}

export function rewardName(reward: Pick<RelicReward, 'slug' | 'name'>, market: MarketMaps | null, language: Language): string {
  const item = market && reward.slug ? market.bySlug.get(reward.slug) : undefined;
  return item ? marketItemName(item, language) : reward.name;
}

/* ------------------------------------------------------------------ */
/* Valorisation en ducats                                              */
/* ------------------------------------------------------------------ */

export interface RelicRewardValue {
  reward: RelicReward;
  chance: number;
  ducats?: number;
  /** Espérance en ducats pour ce butin (0 si le butin n'a pas de valeur en ducats). */
  expectedDucats: number;
}

export interface RelicValuation {
  /** Somme chance × ducats, ou null si les données de marché ne sont pas disponibles. */
  evDucats: number | null;
  /** Part des chances (0–100) couverte par un butin valorisable en ducats. */
  knownChance: number;
  totalChance: number;
  rows: RelicRewardValue[];
}

function rarityRank(rarity: string): number {
  switch (rarity.toLowerCase()) {
    case 'legendary':
      return 4;
    case 'rare':
      return 3;
    case 'uncommon':
      return 2;
    default:
      return 1;
  }
}

export function rarityLabel(rarity: string): string {
  switch (rarity.toLowerCase()) {
    case 'legendary':
      return 'Légendaire';
    case 'rare':
      return 'Rare';
    case 'uncommon':
      return 'Peu commun';
    case 'common':
      return 'Commun';
    default:
      return rarity;
  }
}

export function rarityBadgeClass(rarity: string): string {
  switch (rarity.toLowerCase()) {
    case 'legendary':
      return 'border-gold-300/30 bg-gold-400/[0.12] text-gold-200';
    case 'rare':
      return 'border-gold-400/25 bg-gold-400/[0.08] text-gold-300';
    case 'uncommon':
      return 'border-ice-400/20 bg-ice-400/[0.07] text-ice-300';
    default:
      return 'border-white/10 bg-white/[0.04] text-slate-400';
  }
}

/**
 * Estime la valeur en ducats d'une relique pour un raffinement donné.
 * `market === null` (catalogue en cours de chargement ou en erreur) → evDucats null.
 */
export function valuateRelic(
  relic: RelicDetails,
  refinement: RelicRefinement,
  market: MarketMaps | null,
): RelicValuation {
  const rows: RelicRewardValue[] = [];
  for (const reward of relic.rewards) {
    const chance = reward.chances[refinement] ?? 0;
    if (!Number.isFinite(chance) || chance <= 0) continue;
    const ducats = rewardDucats(reward, market);
    rows.push({
      reward,
      chance,
      ducats,
      expectedDucats: ducats !== undefined ? (chance / 100) * ducats : 0,
    });
  }

  rows.sort(
    (a, b) =>
      b.expectedDucats - a.expectedDucats ||
      rarityRank(b.reward.rarity) - rarityRank(a.reward.rarity) ||
      b.chance - a.chance,
  );

  const totalChance = rows.reduce((sum, row) => sum + row.chance, 0);
  const priced = rows.filter((row) => row.ducats !== undefined);
  const knownChance = priced.reduce((sum, row) => sum + row.chance, 0);
  const evDucats =
    market && priced.length > 0
      ? priced.reduce((sum, row) => sum + row.expectedDucats, 0)
      : null;

  return { evDucats, knownChance, totalChance, rows };
}

/* ------------------------------------------------------------------ */
/* Inventaire possédé                                                  */
/* ------------------------------------------------------------------ */

export interface OwnedRelicView {
  entry: RelicInventoryEntry;
  relic?: RelicDetails;
  valuation?: RelicValuation;
}

export interface RelicTierCounts {
  Lith: number;
  Meso: number;
  Neo: number;
  Axi: number;
  Requiem: number;
}

export interface InventorySummary {
  totalRelics: number;
  /** Nombre de reliques distinctes (hors raffinement), ex. Axi A1 et Axi A1 Radieuse = 1. */
  distinctRelics: number;
  radiantCount: number;
  tierCounts: RelicTierCounts;
  refinementCounts: Record<RelicRefinement, number>;
  /** Somme (EV × quantité), ou null si les tables ne sont pas disponibles. */
  totalExpectedDucats: number | null;
  views: OwnedRelicView[];
}

export function summarizeInventory(
  entries: RelicInventoryEntry[],
  catalog: RelicCatalog | null,
  market: MarketMaps | null,
): InventorySummary {
  const tierCounts: RelicTierCounts = { Lith: 0, Meso: 0, Neo: 0, Axi: 0, Requiem: 0 };
  const refinementCounts: Record<RelicRefinement, number> = {
    Intact: 0,
    Exceptional: 0,
    Flawless: 0,
    Radiant: 0,
  };
  const distinct = new Set<string>();

  let totalRelics = 0;
  let radiantCount = 0;
  let totalExpectedDucats: number | null = catalog && market ? 0 : null;

  const views: OwnedRelicView[] = entries.map((entry) => {
    totalRelics += entry.count;
    tierCounts[entry.tier] += entry.count;
    refinementCounts[entry.refinement] += entry.count;
    if (entry.refinement === 'Radiant') radiantCount += entry.count;
    distinct.add(entry.name);

    const relic = catalog?.get(entry.name);
    const valuation = relic && market ? valuateRelic(relic, entry.refinement, market) : undefined;
    if (valuation && valuation.evDucats !== null && totalExpectedDucats !== null) {
      totalExpectedDucats += valuation.evDucats * entry.count;
    }
    return { entry, relic, valuation };
  });

  return {
    totalRelics,
    distinctRelics: distinct.size,
    radiantCount,
    tierCounts,
    refinementCounts,
    totalExpectedDucats,
    views,
  };
}

export function ownedCountFor(
  entries: RelicInventoryEntry[],
  key: string,
  refinement: RelicRefinement,
): number {
  return entries
    .filter((entry) => entry.name === key && entry.refinement === refinement)
    .reduce((sum, entry) => sum + entry.count, 0);
}

export function sortViewsByName(views: OwnedRelicView[]): OwnedRelicView[] {
  return [...views].sort((a, b) => {
    const tierDiff = RELIC_TIERS.indexOf(a.entry.tier) - RELIC_TIERS.indexOf(b.entry.tier);
    if (tierDiff !== 0) return tierDiff;
    const codeDiff = a.entry.code.localeCompare(b.entry.code, 'fr', { numeric: true, sensitivity: 'base' });
    if (codeDiff !== 0) return codeDiff;
    return RELIC_REFINEMENTS.indexOf(a.entry.refinement) - RELIC_REFINEMENTS.indexOf(b.entry.refinement);
  });
}

/** Formate une probabilité WFCD (ex. 25.33 → « 25,33 % »). */
export function formatChance(chance: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(chance)} %`;
}

/** Arrondit une espérance pour l'affichage (entier si ≥ 10, sinon 1 décimale). */
export function formatExpectedDucats(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value >= 10) return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value);
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value);
}
