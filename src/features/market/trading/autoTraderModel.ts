/**
 * Modèle du gestionnaire d'annonces Warframe Market.
 *
 * Calcule les meilleures cibles d'achat et de vente à partir des offres concurrentes
 * (les propres ordres sont exclus pour ne jamais se sous-coter soi-même), puis prépare
 * les créations et modifications d'annonces. Aucun appel réseau : les écritures sont
 * exécutées séparément, uniquement après confirmation de l'utilisateur.
 */

import type { MarketOrder, MarketStats, MarketTopOrders } from '@/lib/types';
import { summarizeMarketStats } from '../marketApi';
import { evaluateFlip, type TradeVerdict } from './traderModel';

export type AutoSide = 'buy' | 'sell';
export type AutoSideScope = 'both' | 'buy' | 'sell';
export type AutoActionKind = 'create' | 'update' | 'unchanged' | 'blocked';
export type AutoBlockedReason = 'limit' | 'hidden';
export type AutoSortMode = 'margin' | 'profit' | 'score';

export interface AutoTraderItemInput {
  itemId: string;
  slug: string;
  name: string;
  /** Rang maximal du mod ou de l'arcane ; absent pour les objets sans rang. */
  rank?: number;
  bulkTradable?: boolean;
}

export interface AutoOfferInput {
  item: AutoTraderItemInput;
  top: MarketTopOrders | null | undefined;
  stats?: MarketStats | null;
  ownOrders?: MarketOrder[];
  ownName?: string;
}

export interface AutoPlanAction {
  /** `${itemId}:${side}`. */
  key: string;
  itemId: string;
  slug: string;
  name: string;
  side: AutoSide;
  kind: AutoActionKind;
  /** Prix cible en platine. */
  price: number;
  /** Prix actuel de l'annonce du joueur (visible ou masquée), sinon null. */
  currentPrice: number | null;
  orderId: string | null;
  rank?: number;
  bulkTradable?: boolean;
  quantity: number;
  blockedReason?: AutoBlockedReason;
}

export interface AutoOfferCandidate {
  /** `${itemId}#${rank ?? 'any'}`. */
  key: string;
  itemId: string;
  slug: string;
  name: string;
  rank?: number;
  bulkTradable?: boolean;
  buyPrice: number;
  sellPrice: number;
  marginPlatinum: number;
  roiPercent: number | null;
  median48h: number | null;
  volume48h: number | null;
  bestAsk: number | null;
  bestBid: number | null;
  score: number;
  verdict: TradeVerdict;
  actions: { buy: AutoPlanAction; sell: AutoPlanAction };
  actionable: boolean;
}

export const AUTO_MAX_VISIBLE_ORDERS = 3;

const MIN_PRICE = 1;
const MAX_PRICE = 900_000;

function positivePrice(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function clampPrice(value: number): number {
  return Math.min(MAX_PRICE, Math.max(MIN_PRICE, value));
}

function normalizeName(value: string | undefined): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeRank(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function isOwnOrder(order: MarketOrder, ownIds: ReadonlySet<string>, ownName: string): boolean {
  if (ownIds.has(order.id)) return true;
  if (!ownName) return false;
  const seller = typeof order.user?.ingameName === 'string' ? order.user.ingameName.trim().toLowerCase() : '';
  return seller === ownName;
}

function matchesRank(order: MarketOrder, rank: number | undefined): boolean {
  if (rank !== undefined) return order.rank === rank;
  // Un objet sans rang ne doit jamais être associé à une annonce portant un rang numérique.
  return typeof order.rank !== 'number';
}

function orderQuantity(order: MarketOrder): number {
  return typeof order.quantity === 'number' && Number.isFinite(order.quantity) && order.quantity > 0
    ? order.quantity
    : 1;
}

/**
 * Prépare une opportunité d'achat-revente et les actions d'annonce associées.
 * Retourne null sans acheteur concurrent, sans cible de vente ou sans marge positive.
 */
export function buildAutoOffer(input: AutoOfferInput): AutoOfferCandidate | null {
  const item = input.item;
  const rank = normalizeRank(item.rank);
  const ownOrders = Array.isArray(input.ownOrders) ? input.ownOrders.filter(Boolean) : [];
  const ownIds = new Set(ownOrders.map((order) => order.id));
  const ownName = normalizeName(input.ownName);

  const sellPrices = (input.top?.sell ?? [])
    .filter((order) => order && !isOwnOrder(order, ownIds, ownName))
    .map((order) => positivePrice(order.platinum))
    .filter((price): price is number => price !== null);
  const buyPrices = (input.top?.buy ?? [])
    .filter((order) => order && !isOwnOrder(order, ownIds, ownName))
    .map((order) => positivePrice(order.platinum))
    .filter((price): price is number => price !== null);

  const concurrentAsk = sellPrices.length > 0 ? Math.min(...sellPrices) : null;
  const concurrentBid = buyPrices.length > 0 ? Math.max(...buyPrices) : null;
  if (concurrentBid === null) return null;

  const statsSummary = summarizeMarketStats(input.stats, rank ?? null);
  const median = statsSummary.median;
  const volume = statsSummary.volume;

  const sellCandidates: number[] = [];
  if (concurrentAsk !== null) sellCandidates.push(Math.max(1, Math.floor(concurrentAsk) - 1));
  if (median !== null && Number.isFinite(median) && median > 0) {
    sellCandidates.push(Math.max(1, Math.round(median)));
  }
  if (sellCandidates.length === 0) return null;

  const buyPrice = clampPrice(Math.floor(concurrentBid) + 1);
  const sellPrice = clampPrice(Math.min(...sellCandidates));
  if (buyPrice >= sellPrice) return null;

  const evaluation = evaluateFlip({
    buyPrice,
    resalePrice: sellPrice,
    bestAsk: concurrentAsk,
    bestBid: concurrentBid,
    median48h: median,
    volume48h: volume,
  });
  if (
    !evaluation.valid ||
    evaluation.profit <= 0 ||
    evaluation.verdict === 'perte' ||
    evaluation.verdict === 'incomplet'
  ) {
    return null;
  }

  const itemOrders = ownOrders.filter((order) => order.itemId === item.itemId);
  // Règle Warframe Market : au plus 3 annonces visibles par objet, tous types et rangs confondus.
  const visibleCount = itemOrders.filter((order) => order.visible !== false).length;
  let slots = Math.max(0, AUTO_MAX_VISIBLE_ORDERS - visibleCount);

  const buildAction = (side: AutoSide, price: number): AutoPlanAction => {
    const base = {
      key: `${item.itemId}:${side}`,
      itemId: item.itemId,
      slug: item.slug,
      name: item.name,
      side,
      price,
      ...(rank !== undefined ? { rank } : {}),
      ...(item.bulkTradable ? { bulkTradable: true } : {}),
    };
    const matches = itemOrders.filter((order) => order.type === side && matchesRank(order, rank));
    const visible = matches.find((order) => order.visible !== false);
    if (visible) {
      return {
        ...base,
        kind: visible.platinum === price ? 'unchanged' : 'update',
        currentPrice: visible.platinum,
        orderId: visible.id,
        quantity: orderQuantity(visible),
      };
    }

    const hidden = matches.find((order) => order.visible === false);
    if (hidden) {
      // Une annonce masquée n'est ni réactivée ni modifiée automatiquement.
      return {
        ...base,
        kind: 'blocked',
        blockedReason: 'hidden',
        currentPrice: hidden.platinum,
        orderId: hidden.id,
        quantity: orderQuantity(hidden),
      };
    }

    if (slots > 0) {
      slots -= 1;
      return { ...base, kind: 'create', currentPrice: null, orderId: null, quantity: 1 };
    }
    return {
      ...base,
      kind: 'blocked',
      blockedReason: 'limit',
      currentPrice: null,
      orderId: null,
      quantity: 1,
    };
  };

  const buyAction = buildAction('buy', buyPrice);
  const sellAction = buildAction('sell', sellPrice);
  const actionable = [buyAction, sellAction].some(
    (action) => action.kind === 'create' || action.kind === 'update',
  );

  return {
    key: `${item.itemId}#${rank ?? 'any'}`,
    itemId: item.itemId,
    slug: item.slug,
    name: item.name,
    ...(rank !== undefined ? { rank } : {}),
    ...(item.bulkTradable ? { bulkTradable: true } : {}),
    buyPrice,
    sellPrice,
    marginPlatinum: sellPrice - buyPrice,
    roiPercent: evaluation.roiPercent,
    median48h: median,
    volume48h: volume,
    bestAsk: concurrentAsk,
    bestBid: concurrentBid,
    score: evaluation.score,
    verdict: evaluation.verdict,
    actions: { buy: buyAction, sell: sellAction },
    actionable,
  };
}

function compareNumbersDesc(a: number, b: number): number {
  if (a === b) return 0;
  return b - a;
}

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

/** Classe les opportunités sans modifier le tableau d'origine ; les égalités gardent l'ordre reçu. */
export function rankAutoOffers(
  rows: AutoOfferCandidate[],
  sortBy: AutoSortMode = 'margin',
): AutoOfferCandidate[] {
  const sorted = [...rows];
  sorted.sort((a, b) => {
    const roi = compareNullableDesc(a.roiPercent, b.roiPercent);
    const profit = compareNumbersDesc(a.marginPlatinum, b.marginPlatinum);
    const score = compareNumbersDesc(a.score, b.score);
    if (sortBy === 'profit') return profit || roi || score;
    if (sortBy === 'score') return score || roi || profit;
    return roi || profit || score;
  });
  return sorted;
}

/** Actions réellement à envoyer (création ou modification) pour les lignes choisies. */
export function collectAutoActions(
  rows: AutoOfferCandidate[],
  selectedKeys: ReadonlySet<string>,
  scope: AutoSideScope,
): AutoPlanAction[] {
  const sides: AutoSide[] = scope === 'buy' ? ['buy'] : scope === 'sell' ? ['sell'] : ['buy', 'sell'];
  const actions: AutoPlanAction[] = [];
  for (const row of rows) {
    if (!selectedKeys.has(row.key)) continue;
    for (const side of sides) {
      const action = row.actions[side];
      if (action.kind === 'create' || action.kind === 'update') actions.push(action);
    }
  }
  return actions;
}

export function summarizeAutoActions(actions: AutoPlanAction[]): {
  creates: number;
  updates: number;
  total: number;
} {
  let creates = 0;
  let updates = 0;
  for (const action of actions) {
    if (action.kind === 'create') creates += 1;
    else if (action.kind === 'update') updates += 1;
  }
  return { creates, updates, total: creates + updates };
}
