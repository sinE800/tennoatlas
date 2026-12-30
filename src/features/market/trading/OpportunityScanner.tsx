import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Gem, Info, RefreshCw, TrendingUp } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ImageWithFallback, Skeleton, type BadgeTone } from '@/components/ui';
import { cn, formatNumber, marketItemIcon, marketItemName } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  FEATURED_SLUGS,
  fetchMarketStats,
  fetchTopOrders,
  getMaxRank,
  marketKeys,
  summarizeMarketStats,
  summarizeSpread,
  type MarketCatalogItem,
} from '../marketApi';
import { evaluateFlip, type FlipEvaluation, type TradeVerdict } from './traderModel';

export interface OpportunityScannerProps {
  catalog: MarketCatalogItem[];
  trackedSlugs?: string[];
  onSelect: (slug: string) => void;
  className?: string;
}

const MAX_SCAN_ITEMS = 8;
/** Une requête toutes les 500 ms (ordres puis statistiques) : 2 req/s maximum, sous la limite de 3 req/s. */
const REQUEST_STAGGER_MS = 500;
/** Ensembles Prime généralement liquides, essayés avant le repli alphabétique. */
const POPULAR_PRIME_SLUGS = [
  'kullervo_prime_set',
  'citrine_prime_set',
  'styanax_prime_set',
  'voruna_prime_set',
  'revenant_prime_set',
  'saryn_prime_set',
  'mesa_prime_set',
  'octavia_prime_set',
] as const;

const VERDICT_LABELS: Record<TradeVerdict, string> = {
  excellent: 'Excellent',
  bon: 'Bon',
  moyen: 'Moyen',
  faible: 'Faible',
  perte: 'Perte',
  incomplet: 'Incomplet',
};

const VERDICT_TONES: Record<TradeVerdict, BadgeTone> = {
  excellent: 'gold',
  bon: 'mint',
  moyen: 'ice',
  faible: 'neutral',
  perte: 'coral',
  incomplet: 'neutral',
};

type ScanStrategy = 'direct' | 'buy-order';

interface ScanRow {
  slug: string;
  item: MarketCatalogItem;
  name: string;
  icon: string;
  evaluation: FlipEvaluation;
  volume: number;
  /** Rang max du mod ou de l'arcane analysé (absent pour les objets sans rang). */
  rank?: number;
  strategy: ScanStrategy;
}

const STRATEGY_LABELS: Record<ScanStrategy, string> = {
  direct: 'Achat direct',
  'buy-order': 'Ordre d’achat',
};

interface ScanTarget {
  slug: string;
  item: MarketCatalogItem;
}

/**
 * Scanner d'opportunités d'achat-revente.
 * Compare le vendeur le plus bas à la médiane des échanges 48 h sur une sélection limitée,
 * avec un lancement échelonné des requêtes pour respecter la limite Warframe Market (3 req/s).
 */
export function OpportunityScanner({
  catalog,
  trackedSlugs = [],
  onSelect,
  className,
}: OpportunityScannerProps) {
  const language = useAppStore((state) => state.language);
  const queryClient = useQueryClient();
  const [readySteps, setReadySteps] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const refreshAbortRef = useRef<AbortController | null>(null);

  const trackedKey = trackedSlugs.join(',');

  const pool = useMemo<ScanTarget[]>(() => {
    const bySlug = new Map(catalog.map((item) => [item.slug, item]));
    const picked: ScanTarget[] = [];
    const seen = new Set<string>();
    const add = (slug: string) => {
      if (picked.length >= MAX_SCAN_ITEMS || seen.has(slug)) return;
      const item = bySlug.get(slug);
      if (!item) return;
      seen.add(slug);
      picked.push({ slug: item.slug, item });
    };

    for (const slug of FEATURED_SLUGS) add(slug);
    for (const slug of trackedKey.split(',').filter(Boolean)) add(slug);
    for (const slug of POPULAR_PRIME_SLUGS) add(slug);

    if (picked.length < MAX_SCAN_ITEMS) {
      const tracked = new Set(trackedKey.split(',').filter(Boolean));
      const liquidSets = catalog
        .filter(
          (item) =>
            item.tags?.includes('set') &&
            item.tags?.includes('prime') &&
            !seen.has(item.slug) &&
            !tracked.has(item.slug),
        )
        .sort((a, b) => marketItemName(a, language).localeCompare(marketItemName(b, language), 'fr'));
      for (const item of liquidSets) add(item.slug);
    }

    return picked;
  }, [catalog, language, trackedKey]);

  // File d'attente stricte : une seule requête toutes les 500 ms (top de l'objet i, puis ses stats).
  useEffect(() => {
    setReadySteps(0);
    if (pool.length === 0) return;
    const totalSteps = pool.length * 2;
    let step = 1;
    setReadySteps(1);
    if (totalSteps <= 1) return;
    const timer = window.setInterval(() => {
      step += 1;
      setReadySteps(Math.min(totalSteps, step));
      if (step >= totalSteps) window.clearInterval(timer);
    }, REQUEST_STAGGER_MS);
    return () => window.clearInterval(timer);
  }, [pool]);

  // Un nouveau pool annule le rafraîchissement en cours.
  useEffect(() => {
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    refreshingRef.current = false;
    setRefreshing(false);
    return () => {
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      refreshingRef.current = false;
    };
  }, [pool]);

  const topQueries = useQueries({
    queries: pool.map((target, index) => {
      const rank = getMaxRank(target.item);
      return {
        queryKey: marketKeys.top(target.slug, rank),
        queryFn: () => fetchTopOrders(target.slug, { language, rank }),
        enabled: index * 2 < readySteps,
        staleTime: 60_000,
        retry: 0,
      };
    }),
  });

  const statsQueries = useQueries({
    queries: pool.map((target, index) => ({
      queryKey: marketKeys.stats(target.slug),
      queryFn: () => fetchMarketStats(target.slug, language),
      enabled: index * 2 + 1 < readySteps,
      staleTime: 10 * 60_000,
      retry: 0,
    })),
  });

  const rows = useMemo<ScanRow[]>(() => {
    const result: ScanRow[] = [];
    pool.forEach((target, index) => {
      const top = topQueries[index]?.data;
      const stats = statsQueries[index]?.data;
      const rank = getMaxRank(target.item);
      const spread = summarizeSpread(top);
      // Mods et arcanes : la médiane 48 h est filtrée sur le rang max (l'API mélange les rangs).
      const summary = summarizeMarketStats(stats, rank ?? null);
      if (spread.bestSell === null || summary.median === null) return;
      const common = {
        bestAsk: spread.bestSell,
        bestBid: spread.bestBuy,
        median48h: summary.median,
        volume48h: summary.volume,
      };

      const medianRounded = Math.round(summary.median);

      // Stratégie 1 : acheter tout de suite au vendeur le moins cher, revendre à la médiane.
      // Si la médiane n'est pas au-dessus du vendeur, l'offre est rejetée (aucun profit forcé).
      const direct = evaluateFlip({
        ...common,
        buyPrice: spread.bestSell,
        resalePrice: medianRounded,
      });

      // Stratégie 2 : poser un ordre d'achat (meilleur acheteur + 1) puis revendre sous le vendeur
      // le plus bas ou à la médiane, uniquement si la cible dépasse le prix d'achat.
      let best = direct;
      let strategy: ScanStrategy = 'direct';
      if (spread.bestBuy !== null && spread.bestBuy >= 1) {
        const buyPrice = spread.bestBuy + 1;
        const floor = buyPrice + 1;
        const targets = [medianRounded, spread.bestSell - 1].filter((price) => price >= floor);
        const resalePrice = Math.min(...targets);
        if (targets.length > 0 && Number.isFinite(resalePrice)) {
          const buyOrder = evaluateFlip({ ...common, buyPrice, resalePrice });
          if (
            buyOrder.valid &&
            buyOrder.profit > 0 &&
            (buyOrder.score > best.score || (buyOrder.score === best.score && buyOrder.profit > best.profit))
          ) {
            best = buyOrder;
            strategy = 'buy-order';
          }
        }
      }

      if (!best.valid || best.profit <= 0) return;
      result.push({
        slug: target.slug,
        item: target.item,
        name: marketItemName(target.item, language),
        icon: marketItemIcon(target.item, language),
        evaluation: best,
        volume: summary.volume,
        rank,
        strategy,
      });
    });
    return result.sort((a, b) => b.evaluation.score - a.evaluation.score || b.evaluation.profit - a.evaluation.profit);
    // topQueries/statsQueries sont recréés à chaque rendu : on dépend de leurs données.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    language,
    pool,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    topQueries.map((query) => query.dataUpdatedAt).join(','),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    statsQueries.map((query) => query.dataUpdatedAt).join(','),
  ]);

  const initialLoading =
    pool.length > 0 &&
    rows.length === 0 &&
    (topQueries.some((query) => query.isPending) || statsQueries.some((query) => query.isPending));
  const fetching =
    refreshing ||
    topQueries.some((query) => query.isFetching) ||
    statsQueries.some((query) => query.isFetching);
  const allFailed =
    pool.length > 0 &&
    topQueries.every((query) => query.isError) &&
    statsQueries.every((query) => query.isError);
  const allLaunched = pool.length === 0 || readySteps >= pool.length * 2;
  const readyCount = Math.min(pool.length, Math.floor(readySteps / 2));

  const refresh = useCallback(async () => {
    if (refreshingRef.current || pool.length === 0) return;
    refreshingRef.current = true;
    setRefreshing(true);
    const controller = new AbortController();
    refreshAbortRef.current = controller;

    const waitNext = () =>
      new Promise<boolean>((resolve) => {
        if (controller.signal.aborted) {
          resolve(false);
          return;
        }
        const timer = window.setTimeout(() => {
          controller.signal.removeEventListener('abort', onAbort);
          resolve(true);
        }, REQUEST_STAGGER_MS);
        const onAbort = () => {
          window.clearTimeout(timer);
          resolve(false);
        };
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });

    try {
      for (let index = 0; index < pool.length; index += 1) {
        if (controller.signal.aborted) break;
        const target = pool[index];
        const rank = getMaxRank(target.item);
        await queryClient.refetchQueries({ queryKey: marketKeys.top(target.slug, rank), exact: true });
        if (!(await waitNext())) break;
        await queryClient.refetchQueries({ queryKey: marketKeys.stats(target.slug), exact: true });
        if (index < pool.length - 1 && !(await waitNext())) break;
      }
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
        refreshingRef.current = false;
        setRefreshing(false);
      }
    }
  }, [pool, queryClient]);

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Scanner d’opportunités">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-slate-100">Scanner d’opportunités</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Achat direct sous la médiane ou ordre d’achat entre le meilleur acheteur et le meilleur vendeur,
              sur 8 objets maximum pour respecter la limite de 3 requêtes/s. Mods et arcanes : prix et médiane
              48 h au rang max.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={refreshing}
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void refresh()}
          disabled={pool.length === 0 || !allLaunched || refreshing}
        >
          Actualiser
        </Button>
      </header>

      {pool.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Gem className="h-5 w-5" aria-hidden="true" />}
            title="Catalogue en cours de chargement"
            description="Le scanner a besoin du catalogue Warframe Market pour choisir les objets à analyser."
          />
        </div>
      ) : initialLoading ? (
        <div className="space-y-2 p-5" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-xl bg-white/[0.02] px-3 py-2.5">
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
              <Skeleton className="h-3.5 flex-1" style={{ width: `${45 + ((index * 11) % 25)}%` }} />
              <Skeleton className="hidden h-3.5 w-16 sm:block" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="hidden h-6 w-16 rounded-full md:block" />
            </div>
          ))}
          <p className="pt-1 text-center text-[11px] text-slate-400">
            Analyse progressive des objets ({readyCount} / {pool.length})…
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Info className="h-5 w-5" aria-hidden="true" />}
            title={allFailed ? 'Scanner indisponible' : 'Aucune opportunité chiffrable'}
            description={
              allFailed
                ? 'Warframe Market n’a pas répondu. Vérifiez votre connexion puis actualisez le scanner.'
                : 'Aucun des objets analysés n’a à la fois une offre de vente en ligne, une médiane 48 h exploitable et un profit positif. Ajoutez des objets à votre veille pour élargir le scan.'
            }
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void refresh()}
                disabled={!allLaunched || refreshing}
              >
                Relancer le scan
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-400">
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    Objet
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-right font-medium"
                    title="Achat direct : vendeur le moins cher · Ordre d’achat : meilleur acheteur + 1 p"
                  >
                    Achat
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium" title="Médiane des échanges clôturés sur 48 h">
                    Revente visée
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Profit
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    ROI
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-right font-medium"
                    title="Échanges clôturés sur 48 h (au rang max pour les mods et arcanes)"
                  >
                    Volume 48 h
                  </th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">
                    Score
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { evaluation } = row;
                  const verdict = evaluation.verdict;
                  return (
                    <tr
                      key={row.slug}
                      className="border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelect(row.slug)}
                          className="group flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-offset-4"
                          title={`Voir ${row.name} dans le marché`}
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                            <ImageWithFallback
                              src={row.icon}
                              alt=""
                              className="h-full w-full object-contain p-1"
                              fallback={<Gem className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-medium text-slate-100 group-hover:text-gold-200">
                              {row.name}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[10px] text-slate-400">
                              <span>
                                {formatNumber(row.volume)} échanges
                                {row.rank !== undefined ? ` · rang ${row.rank}` : ''}
                              </span>
                              <span
                                className={cn(
                                  row.strategy === 'buy-order' ? 'text-ice-300' : 'text-slate-400',
                                )}
                                title={
                                  row.strategy === 'buy-order'
                                    ? 'Posez un ordre d’achat à ce prix, puis revendez sous le vendeur le plus bas.'
                                    : 'Achetez au vendeur le moins cher, puis revendez près de la médiane 48 h.'
                                }
                              >
                                · {STRATEGY_LABELS[row.strategy]}
                              </span>
                              {evaluation.discountVsMedianPercent !== null &&
                                evaluation.discountVsMedianPercent > 0 && (
                                  <span className="text-mint-300">
                                    · {Math.round(evaluation.discountVsMedianPercent)} % sous la médiane
                                  </span>
                                )}
                            </span>
                          </span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-gold-300"
                            aria-hidden="true"
                          />
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-200">
                        {formatNumber(evaluation.buyPrice)} p
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-ice-300">
                        {formatNumber(evaluation.resalePrice)} p
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold',
                          evaluation.profit > 0 ? 'text-mint-300' : 'text-coral-400',
                        )}
                      >
                        {evaluation.profit > 0 ? '+' : ''}
                        {formatNumber(evaluation.profit)} p
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">
                        {evaluation.roiPercent !== null
                          ? `${evaluation.roiPercent.toFixed(0)} %`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-400">
                        {formatNumber(row.volume)}
                      </td>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center justify-end gap-2">
                          <div className="hidden w-14 sm:block" aria-hidden="true">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  verdict === 'excellent'
                                    ? 'bg-gradient-to-r from-gold-400 to-gold-200'
                                    : verdict === 'bon'
                                      ? 'bg-mint-400'
                                      : verdict === 'moyen'
                                        ? 'bg-ice-400'
                                        : verdict === 'perte'
                                          ? 'bg-coral-400'
                                          : 'bg-slate-500',
                                )}
                                style={{ width: `${evaluation.score}%` }}
                              />
                            </div>
                          </div>
                          <Badge
                            tone={VERDICT_TONES[verdict]}
                            title={evaluation.warnings.length > 0 ? evaluation.warnings.join(' ') : undefined}
                          >
                            {VERDICT_LABELS[verdict]} · {evaluation.score}/100
                          </Badge>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <footer className="flex items-start gap-1.5 border-t border-white/[0.06] px-5 py-3 text-[11px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <p>
              Les spreads ne s’exécutent pas seuls : vérifiez le vendeur en ligne avant d’acheter. « Achat
              direct » paie le vendeur le moins cher ; « Ordre d’achat » propose 1 p de plus que le meilleur
              acheteur puis revend 1 p sous le vendeur le plus bas. Profit estimé par unité, hors taxe en crédits
              (500 crédits par platine reçu). Mods et arcanes : prix, médiane et volume au rang max.
            </p>
          </footer>
        </>
      )}
    </Card>
  );
}

export default OpportunityScanner;
