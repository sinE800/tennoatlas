/**
 * Modèle « ducats » : ratio platine/ducats, conversion, objectif, bonnes affaires en direct
 * et radar du marché. Aucun accès réseau ni DOM : calculs purs à partir des ordres Warframe Market.
 */
import type { MarketOrder } from '@/lib/types';

/** Repère historique : 10 ducats ≈ 1 platine. */
export const DEFAULT_DUCATS_PER_PLATINUM = 10;

/** Objets exclus des bonnes affaires ducats : ce ne sont pas des pièces Prime convertibles. */
export const DUCAT_EXCLUDED_TAGS: readonly string[] = [
  'set',
  'relic',
  'mod',
  'arcane_enhancement',
  'arcane_helmet',
  'skin',
];

const EXCLUDED_TAG_SET = new Set(DUCAT_EXCLUDED_TAGS.map((tag) => tag.toLowerCase()));

export type DucatVerdict = 'excellent' | 'bon' | 'correct' | 'faible' | 'incomplet';

const VERDICT_LABELS: Record<DucatVerdict, string> = {
  excellent: 'Excellente affaire',
  bon: 'Bonne affaire',
  correct: 'Correct',
  faible: 'Faible',
  incomplet: 'Incomplet',
};

const VERDICT_ADVICE: Record<DucatVerdict, string> = {
  excellent: 'Très bon ratio : convertissez ces pièces en ducats pour Baro Ki’Teer.',
  bon: 'Bon ratio : intéressant si vous avez besoin de ducats.',
  correct: 'Ratio proche de votre repère : comparez avec d’autres pièces avant d’acheter.',
  faible: 'Ratio faible : vendez plutôt la pièce à un joueur contre du platine.',
  incomplet: 'Renseignez des ducats et un prix en platine positifs.',
};

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function round2(value: number): number {
  return roundTo(value, 2);
}

function round3(value: number): number {
  return roundTo(value, 3);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/* ------------------------------------------------------------------ */
/* Ratio et conversion                                                 */
/* ------------------------------------------------------------------ */

export interface DucatRatioInput {
  ducats?: number | null;
  price?: number | null;
  /** Seuil de référence en ducats par platine (défaut 10, borné entre 1 et 100). */
  threshold?: number;
}

export interface DucatRatioEvaluation {
  valid: boolean;
  /** Ducats par platine (arrondi 2 décimales). */
  ducatsPerPlatinum: number | null;
  /** Platine par ducat (arrondi 3 décimales). */
  platinumPerDucat: number | null;
  /** Seuil de référence appliqué. */
  threshold: number;
  verdict: DucatVerdict;
  label: string;
  advice: string;
}

/** Évalue un prix en platine face à une valeur en ducats, avec un seuil réglable. */
export function evaluateDucatRatio(input: DucatRatioInput): DucatRatioEvaluation {
  const rawThreshold =
    typeof input.threshold === 'number' && Number.isFinite(input.threshold)
      ? input.threshold
      : DEFAULT_DUCATS_PER_PLATINUM;
  const threshold = clamp(rawThreshold, 1, 100);

  if (!isPositiveFinite(input.ducats) || !isPositiveFinite(input.price)) {
    return {
      valid: false,
      ducatsPerPlatinum: null,
      platinumPerDucat: null,
      threshold,
      verdict: 'incomplet',
      label: VERDICT_LABELS.incomplet,
      advice: VERDICT_ADVICE.incomplet,
    };
  }

  const rawRatio = input.ducats / input.price;
  const ducatsPerPlatinum = round2(rawRatio);
  const platinumPerDucat = round3(input.price / input.ducats);

  let verdict: DucatVerdict;
  if (rawRatio >= threshold * 1.5) verdict = 'excellent';
  else if (rawRatio >= threshold * 1.15) verdict = 'bon';
  else if (rawRatio >= threshold * 0.8) verdict = 'correct';
  else verdict = 'faible';

  return {
    valid: true,
    ducatsPerPlatinum,
    platinumPerDucat,
    threshold,
    verdict,
    label: VERDICT_LABELS[verdict],
    advice: VERDICT_ADVICE[verdict],
  };
}

export interface DucatConversionInput {
  mode: 'ducats-to-platinum' | 'platinum-to-ducats';
  amount: number;
  /** Taux de référence : ducats par platine. */
  rate: number;
}

/**
 * Convertit des ducats en platine (arrondi 2 décimales) ou l'inverse (arrondi à l'entier).
 * Retourne null si le montant ou le taux est invalide.
 */
export function convertDucats(input: DucatConversionInput): number | null {
  const amount = input.amount;
  const rate = input.rate;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  if (!isPositiveFinite(rate)) return null;
  if (input.mode === 'ducats-to-platinum') return round2(amount / rate);
  if (input.mode === 'platinum-to-ducats') return Math.round(amount * rate);
  return null;
}

/* ------------------------------------------------------------------ */
/* Objectif de ducats                                                  */
/* ------------------------------------------------------------------ */

export interface DucatGoalInput {
  targetDucats: number;
  /** Prix d'une pièce en platine. */
  pricePerPart: number;
  /** Ducats rapportés par une pièce. */
  ducatsPerPart: number;
}

export interface DucatGoalPlan {
  valid: boolean;
  targetDucats: number;
  partsNeeded: number;
  totalCost: number;
  effectiveDucats: number;
  leftoverDucats: number;
  ducatsPerPlatinum: number | null;
  advice: string;
}

/** Chiffre le coût en platine pour atteindre un objectif de ducats (ex. un mod Primé de Baro). */
export function planDucatGoal(input: DucatGoalInput): DucatGoalPlan {
  const { targetDucats, pricePerPart, ducatsPerPart } = input;
  if (!isPositiveFinite(targetDucats) || !isPositiveFinite(pricePerPart) || !isPositiveFinite(ducatsPerPart)) {
    return {
      valid: false,
      targetDucats: isPositiveFinite(targetDucats) ? targetDucats : 0,
      partsNeeded: 0,
      totalCost: 0,
      effectiveDucats: 0,
      leftoverDucats: 0,
      ducatsPerPlatinum: null,
      advice: 'Renseignez un objectif, un prix et une valeur en ducats positifs.',
    };
  }

  const partsNeeded = Math.ceil(targetDucats / ducatsPerPart);
  const totalCost = round2(partsNeeded * pricePerPart);
  const effectiveDucats = round2(partsNeeded * ducatsPerPart);
  const leftoverDucats = round2(effectiveDucats - targetDucats);
  const ducatsPerPlatinum = round2(ducatsPerPart / pricePerPart);
  const advice = `${partsNeeded} pièce${partsNeeded > 1 ? 's' : ''} à ${pricePerPart} p : ${effectiveDucats} ducats pour ${totalCost} p (${leftoverDucats} ducats en surplus).`;

  return {
    valid: true,
    targetDucats,
    partsNeeded,
    totalCost,
    effectiveDucats,
    leftoverDucats,
    ducatsPerPlatinum,
    advice,
  };
}

/* ------------------------------------------------------------------ */
/* Bonnes affaires ducats (annonces récentes)                         */
/* ------------------------------------------------------------------ */

export interface DucatCatalogLike {
  id: string;
  slug: string;
  ducats?: number | null;
  tags?: string[];
}

export interface DucatDeal {
  orderId: string;
  itemId: string;
  slug: string;
  /** Ducats rapportés par une pièce. */
  ducats: number;
  /** Platine demandé par échange (ordre brut). */
  platinum: number;
  /** Platine par unité : platinum / perTrade. */
  price: number;
  /** Nombre de pièces par échange (lot). */
  perTrade: number;
  /** Ducats par platine : ducats × perTrade / platinum. */
  ratio: number;
  /** Platine par ducat : 1 / ratio. */
  platinumPerDucat: number;
  /** Unités disponibles. */
  quantity: number;
  seller?: string;
  updatedAt?: string;
}

export interface DucatDealsOptions {
  /** Nombre de lignes (défaut 12, borné entre 1 et 50). */
  limit?: number;
  /** Ratio minimal en ducats par platine (défaut 0). */
  minRatio?: number;
}

function indexCatalog(catalog: DucatCatalogLike[] | null | undefined): Map<string, DucatCatalogLike> {
  const byId = new Map<string, DucatCatalogLike>();
  if (!Array.isArray(catalog)) return byId;
  for (const item of catalog) {
    if (!item || typeof item.id !== 'string' || !item.id) continue;
    if (typeof item.slug !== 'string' || !item.slug.trim()) continue;
    byId.set(item.id, item);
  }
  return byId;
}

function isBetterDeal(candidate: DucatDeal, current: DucatDeal): boolean {
  if (candidate.ratio !== current.ratio) return candidate.ratio > current.ratio;
  if (candidate.price !== current.price) return candidate.price < current.price;
  if (candidate.quantity !== current.quantity) return candidate.quantity > current.quantity;
  return candidate.orderId.localeCompare(current.orderId) < 0;
}

/**
 * Classe les meilleures ventes en ligne de pièces Prime par ratio ducats/platine.
 * Exclut ensembles, reliques, mods, arcanes et tout objet sans ducats.
 */
export function rankDucatDeals(
  orders: MarketOrder[] | null | undefined,
  catalog: DucatCatalogLike[] | null | undefined,
  options: DucatDealsOptions = {},
): DucatDeal[] {
  const rawLimit = finiteOrNull(options.limit) ?? 12;
  const limit = clamp(Math.floor(rawLimit), 1, 50);
  const minRatio = finiteOrNull(options.minRatio) ?? 0;
  const catalogById = indexCatalog(catalog);
  const best = new Map<string, DucatDeal>();
  if (!Array.isArray(orders)) return [];

  for (const order of orders) {
    if (!order || order.type !== 'sell' || order.visible === false) continue;
    if (typeof order.itemId !== 'string' || !order.itemId) continue;
    const item = catalogById.get(order.itemId);
    if (!item) continue;
    if (!isPositiveFinite(item.ducats)) continue;
    const tags = Array.isArray(item.tags) ? item.tags : [];
    if (tags.some((tag) => typeof tag === 'string' && EXCLUDED_TAG_SET.has(tag.toLowerCase()))) continue;
    if (!isPositiveFinite(order.platinum)) continue;

    const rawQuantity = finiteOrNull(order.quantity);
    const quantity = rawQuantity === null ? 0 : Math.floor(rawQuantity);
    if (quantity < 1) continue;

    const rawPerTrade = finiteOrNull(order.perTrade);
    const perTrade = clamp(rawPerTrade === null ? 1 : Math.floor(rawPerTrade), 1, 100);
    const rawRatio = (item.ducats * perTrade) / order.platinum;
    const ratio = round2(rawRatio);
    if (ratio < minRatio) continue;

    const price = round2(order.platinum / perTrade);
    const platinumPerDucat = round3(1 / rawRatio);
    const sellerName = order.user?.ingameName;
    const seller = typeof sellerName === 'string' && sellerName.trim() ? sellerName.trim() : undefined;
    const rawUpdatedAt = order.updatedAt ?? order.createdAt;

    const deal: DucatDeal = {
      orderId: typeof order.id === 'string' ? order.id : '',
      itemId: item.id,
      slug: item.slug,
      ducats: item.ducats,
      platinum: order.platinum,
      price,
      perTrade,
      ratio,
      platinumPerDucat,
      quantity,
      seller,
      updatedAt: typeof rawUpdatedAt === 'string' && rawUpdatedAt ? rawUpdatedAt : undefined,
    };

    const current = best.get(item.id);
    if (!current || isBetterDeal(deal, current)) best.set(item.id, deal);
  }

  return [...best.values()]
    .sort(
      (a, b) =>
        b.ratio - a.ratio ||
        b.ducats - a.ducats ||
        a.price - b.price ||
        a.slug.localeCompare(b.slug) ||
        a.orderId.localeCompare(b.orderId),
    )
    .slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Radar du marché (pression d'achat)                                  */
/* ------------------------------------------------------------------ */

export type MarketPulseSignal = 'demande' | 'equilibre' | 'offre';

export interface MarketPulseEntry {
  itemId: string;
  slug: string;
  /** Rang du mod ou de l'arcane ; null pour un objet sans rang. Chaque rang est compté séparément. */
  rank: number | null;
  buyOrders: number;
  sellOrders: number;
  buyQuantity: number;
  sellQuantity: number;
  /** Meilleur prix d'achat par unité (platine). */
  bestBuy: number | null;
  /** Meilleur prix de vente par unité (platine). */
  bestSell: number | null;
  totalOrders: number;
  /** Part des quantités demandées : buyQuantity / (buyQuantity + sellQuantity), entre 0 et 1. */
  pressure: number;
  signal: MarketPulseSignal;
}

export interface MarketPulseOptions {
  /** Nombre de lignes (défaut 10, borné entre 1 et 200). */
  limit?: number;
  /** Nombre minimal d'ordres pour retenir un objet (défaut 2). */
  minOrders?: number;
}

interface PulseAccumulator {
  itemId: string;
  slug: string;
  rank: number | null;
  buyOrders: number;
  sellOrders: number;
  buyQuantity: number;
  sellQuantity: number;
  bestBuy: number | null;
  bestSell: number | null;
}

/**
 * Mesure la pression d'achat par objet et par rang à partir des ordres récents :
 * une pression haute (beaucoup de demandes, peu d'offres) signale un marché vendeur.
 * Un mod ou un arcane se négocie à un rang précis : chaque rang forme sa propre ligne.
 */
export function buildMarketPulse(
  orders: MarketOrder[] | null | undefined,
  catalog: DucatCatalogLike[] | null | undefined,
  options: MarketPulseOptions = {},
): MarketPulseEntry[] {
  if (!Array.isArray(orders)) return [];
  const rawLimit = finiteOrNull(options.limit) ?? 10;
  const limit = clamp(Math.floor(rawLimit), 1, 200);
  const rawMinOrders = finiteOrNull(options.minOrders) ?? 2;
  const minOrders = Math.max(0, Math.floor(rawMinOrders));
  const catalogById = indexCatalog(catalog);
  const accumulator = new Map<string, PulseAccumulator>();

  for (const order of orders) {
    if (!order || (order.type !== 'buy' && order.type !== 'sell') || order.visible === false) continue;
    if (typeof order.itemId !== 'string' || !order.itemId) continue;
    const item = catalogById.get(order.itemId);
    if (!item) continue;
    if (!isPositiveFinite(order.platinum)) continue;

    const rawQuantity = finiteOrNull(order.quantity);
    const quantity = rawQuantity === null ? 0 : Math.floor(rawQuantity);
    if (quantity < 1) continue;

    const rawPerTrade = finiteOrNull(order.perTrade);
    const perTrade = clamp(rawPerTrade === null ? 1 : Math.floor(rawPerTrade), 1, 100);
    const unitPrice = round2(order.platinum / perTrade);
    const rawRank = finiteOrNull(order.rank);
    const rank = rawRank !== null && rawRank >= 0 ? Math.floor(rawRank) : null;
    // Regroupement par objet ET par rang : les prix d'un mod rang 0 et rang max ne se mélangent pas.
    const key = `${item.id}#${rank === null ? 'any' : rank}`;

    let entry = accumulator.get(key);
    if (!entry) {
      entry = {
        itemId: item.id,
        slug: item.slug,
        rank,
        buyOrders: 0,
        sellOrders: 0,
        buyQuantity: 0,
        sellQuantity: 0,
        bestBuy: null,
        bestSell: null,
      };
      accumulator.set(key, entry);
    }

    if (order.type === 'buy') {
      entry.buyOrders += 1;
      entry.buyQuantity += quantity;
      if (entry.bestBuy === null || unitPrice > entry.bestBuy) entry.bestBuy = unitPrice;
    } else {
      entry.sellOrders += 1;
      entry.sellQuantity += quantity;
      if (entry.bestSell === null || unitPrice < entry.bestSell) entry.bestSell = unitPrice;
    }
  }

  const entries: MarketPulseEntry[] = [];
  for (const entry of accumulator.values()) {
    const totalOrders = entry.buyOrders + entry.sellOrders;
    if (totalOrders < minOrders) continue;
    const totalQuantity = entry.buyQuantity + entry.sellQuantity;
    const pressure = totalQuantity > 0 ? round3(entry.buyQuantity / totalQuantity) : 0;
    const signal: MarketPulseSignal = pressure >= 0.65 ? 'demande' : pressure <= 0.35 ? 'offre' : 'equilibre';
    entries.push({
      itemId: entry.itemId,
      slug: entry.slug,
      rank: entry.rank,
      buyOrders: entry.buyOrders,
      sellOrders: entry.sellOrders,
      buyQuantity: entry.buyQuantity,
      sellQuantity: entry.sellQuantity,
      bestBuy: entry.bestBuy,
      bestSell: entry.bestSell,
      totalOrders,
      pressure,
      signal,
    });
  }

  return entries
    .sort(
      (a, b) =>
        b.pressure - a.pressure ||
        b.totalOrders - a.totalOrders ||
        b.buyQuantity + b.sellQuantity - (a.buyQuantity + a.sellQuantity) ||
        (a.rank ?? -1) - (b.rank ?? -1) ||
        a.slug.localeCompare(b.slug),
    )
    .slice(0, limit);
}
