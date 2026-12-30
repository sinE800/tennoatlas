import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch, unwrapV2 } from '@/lib/http';
import type {
  Language,
  MarketItem,
  MarketOrder,
  MarketStatPoint,
  MarketStats,
  MarketTopOrders,
} from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';

export const MARKET_BASE = 'https://api.warframe.market';

/** Le catalogue v2 expose aussi `maxRank`, `rarity` et `bulkTradable` pour certains objets. */
export interface MarketCatalogItem extends MarketItem {
  maxRank?: number;
  rarity?: string;
  bulkTradable?: boolean;
}

export interface MarketItemDetail extends MarketCatalogItem {
  setParts?: string[];
}

export interface MarketEnvelope<T> {
  apiVersion?: string;
  data: T;
  error?: unknown;
}

export interface TopOrdersOptions {
  language?: Language;
  enabled?: boolean;
  refetchInterval?: number | false;
}

export const FEATURED_SLUGS = [
  'ash_prime_set',
  'wisp_prime_set',
  'arcane_energize',
  'primed_continuity',
  'nikana_prime_set',
] as const;

export const marketKeys = {
  all: ['market'] as const,
  items: (language: Language) => ['market', 'items', language] as const,
  item: (slug: string, language: Language) => ['market', 'item', slug, language] as const,
  top: (slug: string, rank?: number | null) =>
    ['market', 'top', slug, rank === undefined || rank === null ? 'any' : rank] as const,
  stats: (slug: string) => ['market', 'stats', slug] as const,
  recent: (language: Language) => ['market', 'recent', language] as const,
};

export function marketHeaders(language: Language): Record<string, string> {
  return { Language: language, Accept: 'application/json' };
}

export function getMaxRank(item: { maxRank?: number } | null | undefined): number | undefined {
  return typeof item?.maxRank === 'number' && item.maxRank > 0 ? item.maxRank : undefined;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

export async function fetchMarketCatalog(language: Language): Promise<MarketCatalogItem[]> {
  const payload = await apiFetch<MarketEnvelope<MarketCatalogItem[]>>(`${MARKET_BASE}/v2/items`, {
    headers: marketHeaders(language),
    ttlSeconds: 3600,
  });
  const data = unwrapV2(payload);
  if (!Array.isArray(data)) throw new Error('Le catalogue Warframe Market est invalide.');
  const items = data.filter((item): item is MarketCatalogItem => Boolean(item && typeof item.slug === 'string'));
  // Un catalogue vide est une erreur : sinon les écrans attendraient un catalogue qui n’arrivera jamais.
  if (items.length === 0) throw new Error('Le catalogue Warframe Market est vide.');
  return items;
}

export async function fetchMarketItem(slug: string, language: Language): Promise<MarketItemDetail> {
  const payload = await apiFetch<MarketEnvelope<MarketItemDetail>>(
    `${MARKET_BASE}/v2/item/${encodeURIComponent(slug)}`,
    { headers: marketHeaders(language), ttlSeconds: 1800 },
  );
  const data = unwrapV2(payload);
  if (!data || typeof data.slug !== 'string') throw new Error('Fiche objet invalide.');
  return data;
}

function cleanOrders(orders: unknown): MarketOrder[] {
  if (!Array.isArray(orders)) return [];
  return orders.filter(
    (order): order is MarketOrder =>
      Boolean(order) &&
      typeof (order as MarketOrder).id === 'string' &&
      typeof (order as MarketOrder).platinum === 'number' &&
      Number.isFinite((order as MarketOrder).platinum),
  );
}

/**
 * Meilleurs ordres en ligne pour un objet (et un rang donné).
 * L'API trie déjà les offres, mais on retrie par sécurité.
 */
export async function fetchTopOrders(
  slug: string,
  options: { language?: Language; rank?: number | null } = {},
): Promise<MarketTopOrders> {
  const language = options.language ?? 'fr';
  const rank = typeof options.rank === 'number' ? options.rank : undefined;
  const query = rank !== undefined ? `?rank=${encodeURIComponent(String(rank))}` : '';
  const payload = await apiFetch<MarketEnvelope<Partial<MarketTopOrders>>>(
    `${MARKET_BASE}/v2/orders/item/${encodeURIComponent(slug)}/top${query}`,
    { headers: marketHeaders(language), ttlSeconds: 30 },
  );
  const data = unwrapV2(payload) ?? {};
  const sell = cleanOrders(data.sell).sort(
    (a, b) => a.platinum - b.platinum || (b.quantity ?? 0) - (a.quantity ?? 0),
  );
  const buy = cleanOrders(data.buy).sort(
    (a, b) => b.platinum - a.platinum || (b.quantity ?? 0) - (a.quantity ?? 0),
  );
  return { sell, buy };
}

/**
 * Dernières annonces visibles (4 h, 500 max, joueurs en ligne uniquement).
 * Une seule requête alimente le scanner ducats et le radar du marché.
 */
export async function fetchRecentOrders(language: Language): Promise<MarketOrder[]> {
  const payload = await apiFetch<MarketEnvelope<MarketOrder[]>>(`${MARKET_BASE}/v2/orders/recent`, {
    headers: marketHeaders(language),
    ttlSeconds: 60,
  });
  return cleanOrders(unwrapV2(payload));
}

export async function fetchMarketStats(slug: string, language: Language): Promise<MarketStats> {
  const payload = await apiFetch<{ payload?: MarketStats }>(
    `${MARKET_BASE}/v1/items/${encodeURIComponent(slug)}/statistics`,
    { headers: marketHeaders(language), ttlSeconds: 300 },
  );
  if (!payload?.payload || typeof payload.payload !== 'object') {
    throw new Error('Statistiques de marché indisponibles.');
  }
  return payload.payload;
}

/* ------------------------------------------------------------------ */
/* Hooks TanStack Query                                                */
/* ------------------------------------------------------------------ */

export function useMarketCatalog(enabled = true) {
  const language = useAppStore((state) => state.language);
  return useQuery<MarketCatalogItem[], Error>({
    queryKey: marketKeys.items(language),
    queryFn: () => fetchMarketCatalog(language),
    enabled,
    staleTime: 10 * 60_000,
    gcTime: 45 * 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useMarketItemDetail(slug: string | null, language: Language) {
  return useQuery<MarketItemDetail, Error>({
    queryKey: marketKeys.item(slug ?? '', language),
    queryFn: () => fetchMarketItem(slug ?? '', language),
    enabled: Boolean(slug),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useTopOrders(
  slug: string | null | undefined,
  rank?: number | null,
  options: TopOrdersOptions = {},
) {
  const storeLanguage = useAppStore((state) => state.language);
  const language = options.language ?? storeLanguage;
  const normalizedRank = typeof rank === 'number' ? rank : undefined;
  return useQuery<MarketTopOrders, Error>({
    queryKey: marketKeys.top(slug ?? '', normalizedRank),
    queryFn: () => fetchTopOrders(slug ?? '', { language, rank: normalizedRank }),
    enabled: Boolean(slug) && (options.enabled ?? true),
    staleTime: 20_000,
    refetchInterval: options.refetchInterval ?? 60_000,
    retry: 1,
  });
}

export function useRecentOrders(options: { enabled?: boolean; refetchInterval?: number | false } = {}) {
  const language = useAppStore((state) => state.language);
  return useQuery<MarketOrder[], Error>({
    queryKey: marketKeys.recent(language),
    queryFn: () => fetchRecentOrders(language),
    enabled: options.enabled ?? true,
    staleTime: 60_000,
    refetchInterval: options.refetchInterval ?? 120_000,
    retry: 1,
  });
}

export function useMarketStats(slug: string | null) {
  const language = useAppStore((state) => state.language);
  return useQuery<MarketStats, Error>({
    queryKey: marketKeys.stats(slug ?? ''),
    queryFn: () => fetchMarketStats(slug ?? '', language),
    enabled: Boolean(slug),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/* ------------------------------------------------------------------ */
/* Calculs et libellés                                                 */
/* ------------------------------------------------------------------ */

export interface MarketStatsSummary {
  points: Array<{ ts: number; price: number }>;
  median: number | null;
  average: number | null;
  volume: number;
  min: number | null;
  max: number | null;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function statPrice(point: MarketStatPoint): number | undefined {
  return (
    finiteNumber(point.median) ??
    finiteNumber(point.wa_price) ??
    finiteNumber(point.avg_price) ??
    finiteNumber(point.closed_price) ??
    finiteNumber(point.open_price)
  );
}

/**
 * Résume les statistiques clôturées des dernières 48 heures.
 * Pour un mod ou un arcane, passez `rank` : l'API mélange tous les rangs dans la même réponse
 * (champ `mod_rank` par point) et seuls les points de ce rang sont retenus.
 */
export function summarizeMarketStats(
  stats: MarketStats | null | undefined,
  rank?: number | null,
): MarketStatsSummary {
  const rawPoints = stats?.statistics_closed?.['48hours'] ?? [];
  const rankFilter =
    typeof rank === 'number' && Number.isFinite(rank) ? Math.max(0, Math.floor(rank)) : null;
  const points: Array<{ ts: number; price: number }> = [];
  let volume = 0;
  let min: number | null = null;
  let max: number | null = null;
  let average: number | null = null;

  for (const point of rawPoints) {
    if (!point) continue;
    if (rankFilter !== null) {
      const pointRank = finiteNumber(point.mod_rank);
      if (pointRank === undefined || Math.floor(pointRank) !== rankFilter) continue;
    }
    const price = statPrice(point);
    if (price !== undefined && price > 0 && point.datetime) {
      const ts = Date.parse(point.datetime);
      if (Number.isFinite(ts)) points.push({ ts, price });
    }
    volume += finiteNumber(point.volume) ?? 0;
    const low = finiteNumber(point.min_price);
    const high = finiteNumber(point.max_price);
    if (low !== undefined && (min === null || low < min)) min = low;
    if (high !== undefined && (max === null || high > max)) max = high;
    const avg = finiteNumber(point.avg_price);
    if (avg !== undefined) average = avg;
  }

  if (points.length > 0) {
    points.sort((a, b) => a.ts - b.ts);
    if (min === null) min = Math.min(...points.map((point) => point.price));
    if (max === null) max = Math.max(...points.map((point) => point.price));
  }

  return {
    points,
    median: points.length > 0 ? points[points.length - 1].price : null,
    average,
    volume,
    min,
    max,
  };
}

export interface SpreadSummary {
  bestSell: number | null;
  bestBuy: number | null;
  spread: number | null;
  spreadPercent: number | null;
}

export function summarizeSpread(top: MarketTopOrders | null | undefined): SpreadSummary {
  const bestSell = top?.sell?.[0]?.platinum ?? null;
  const bestBuy = top?.buy?.[0]?.platinum ?? null;
  if (bestSell === null || bestBuy === null) {
    return { bestSell, bestBuy, spread: null, spreadPercent: null };
  }
  const spread = bestSell - bestBuy;
  const spreadPercent = bestSell > 0 ? (spread / bestSell) * 100 : null;
  return { bestSell, bestBuy, spread, spreadPercent };
}

export function sanitizeItemName(name: string): string {
  return name.replace(/["\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Message /w pour acheter l'objet à un vendeur (offre de vente). */
export function buildBuyWhisper(seller: string, itemName: string, platinum: number): string {
  return `/w ${seller} Hi! I want to buy: "${sanitizeItemName(itemName)}" for ${platinum} platinum. (warframe.market)`;
}

/** Message /w pour vendre l'objet à un acheteur (offre d'achat). */
export function buildSellWhisper(buyer: string, itemName: string, platinum: number): string {
  return `/w ${buyer} Hi! I want to sell: "${sanitizeItemName(itemName)}" for ${platinum} platinum. (warframe.market)`;
}

export function marketItemUrl(slug: string): string {
  return `https://warframe.market/items/${encodeURIComponent(slug)}`;
}

const RARITY_LABELS: Record<string, string> = {
  common: 'Commun',
  uncommon: 'Peu commun',
  rare: 'Rare',
  legendary: 'Légendaire',
  peculiar: 'Particulier',
};

export function rarityLabel(rarity?: string | null): string | null {
  if (!rarity) return null;
  return RARITY_LABELS[rarity.toLowerCase()] ?? rarity.charAt(0).toUpperCase() + rarity.slice(1);
}

/** Catégorie principale lisible d'un objet du catalogue. */
export function marketItemKind(item: MarketItem | null | undefined): string {
  const tags = item?.tags ?? [];
  if (tags.includes('set')) return 'Ensemble';
  if (tags.includes('relic')) return 'Relique';
  if (tags.includes('mod')) return 'Mod';
  if (tags.includes('arcane_enhancement')) return 'Arcane';
  if (tags.includes('warframe')) return 'Warframe';
  if (tags.includes('weapon')) return 'Arme';
  if (tags.includes('ayatan_sculpture')) return 'Sculpture';
  if (tags.includes('scene')) return 'Scène';
  if (tags.includes('prime')) return 'Prime';
  return 'Objet';
}
