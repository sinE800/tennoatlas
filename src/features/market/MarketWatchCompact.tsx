import { useQueries } from '@tanstack/react-query';
import { ArrowUpRight, Star } from 'lucide-react';
import { Card, ImageWithFallback, Skeleton } from '@/components/ui';
import { cn, formatNumber, marketItemIcon, marketItemName } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { fetchTopOrders, getMaxRank, marketKeys, useMarketCatalog } from './marketApi';

export interface MarketWatchCompactProps {
  className?: string;
  limit?: number;
  /** Optionnel : appelé au clic sur un objet suivi (sinon renvoie vers #/market). */
  onSelect?: (slug: string) => void;
}

/**
 * Veille marché compacte : prix d'achat / vente en direct des objets suivis.
 * Utilisée sur le tableau de bord et en tête de la page Marché.
 */
export function MarketWatchCompact({ className, limit = 4, onSelect }: MarketWatchCompactProps) {
  const language = useAppStore((state) => state.language);
  const tracked = useAppStore((state) => state.tracked);
  const removeTracked = useAppStore((state) => state.removeTracked);

  const safeLimit = Math.max(1, Math.min(24, Math.floor(limit)));
  const visible = tracked.slice(0, safeLimit);
  const catalogQuery = useMarketCatalog(visible.length > 0);
  const catalog = catalogQuery.data ?? [];
  const bySlug = new Map(catalog.map((item) => [item.slug, item]));
  const catalogSettled = visible.length === 0 || catalogQuery.isSuccess || catalogQuery.isError;

  const priceQueries = useQueries({
    queries: visible.map((entry) => {
      const catalogItem = bySlug.get(entry.slug);
      const rank = getMaxRank(catalogItem);
      return {
        queryKey: marketKeys.top(entry.slug, rank),
        queryFn: () => fetchTopOrders(entry.slug, { language, rank }),
        enabled: catalogSettled,
        staleTime: 20_000,
        refetchInterval: 60_000 as const,
        retry: 1,
      };
    }),
  });

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Veille marché">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Star className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">Veille marché</h3>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {tracked.length > 0
                ? `${tracked.length} objet${tracked.length > 1 ? 's' : ''} suivi${tracked.length > 1 ? 's' : ''} · prix en direct`
                : 'Votre liste de surveillance'}
            </p>
          </div>
        </div>
        <a
          href="#/market"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-gold-200"
        >
          Ouvrir le marché
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </header>

      {visible.length === 0 ? (
        <div className="flex flex-col items-start gap-3 px-5 py-5 sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400">
            <Star className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-200">Aucun objet suivi pour l’instant</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Ouvrez le marché et cliquez sur l’étoile d’un objet pour suivre ici son prix d’achat et de
              vente.
            </p>
          </div>
          <a
            href="#/market"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-gold-400/30 bg-gold-400/[0.08] px-3 text-xs font-medium text-gold-200 transition-colors hover:bg-gold-400/[0.14]"
          >
            Parcourir le marché
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : (
        <>
          <ul className="grid gap-2 p-4 sm:grid-cols-2">
            {visible.map((entry, index) => {
              const catalogItem = bySlug.get(entry.slug);
              const query = priceQueries[index];
              const top = query?.data;
              const loading =
                (!catalogSettled && tracked.length > 0) || (query?.isPending && !top) || false;
              const failed = Boolean(query?.isError) && !top;
              const maxRank = getMaxRank(catalogItem);
              const bestSell = top?.sell?.[0]?.platinum;
              const bestBuy = top?.buy?.[0]?.platinum;
              const hasPrices = bestSell !== undefined || bestBuy !== undefined;
              const name = catalogItem ? marketItemName(catalogItem, language) : entry.name;
              const icon = marketItemIcon(catalogItem, language) || entry.icon;

              const content = (
                <>
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-br from-white/[0.07] to-black/25">
                    <ImageWithFallback
                      src={icon}
                      alt={name}
                      className="h-full w-full object-contain p-1"
                      fallback={<Star className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-slate-100" title={name}>
                      {name}
                    </span>
                    {loading ? (
                      <span className="mt-2 flex items-center gap-2">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-3 w-16" />
                      </span>
                    ) : hasPrices ? (
                      <span
                        className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10.5px] leading-none"
                        title={`Achat : offre de vente la moins chère · Vente : offre d’achat la plus élevée${maxRank !== undefined ? ` · rang ${maxRank}` : ''}`}
                      >
                        <span className="text-gold-300">
                          Achat {bestSell !== undefined ? `${formatNumber(bestSell)} p` : '—'}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-ice-300">
                          Vente {bestBuy !== undefined ? `${formatNumber(bestBuy)} p` : '—'}
                        </span>
                        {maxRank !== undefined && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-400">rang {maxRank}</span>
                          </>
                        )}
                      </span>
                    ) : (
                      <span
                        className="mt-1.5 block truncate text-[10.5px] text-slate-400"
                        title={failed && query?.error ? query.error.message : undefined}
                      >
                        {failed ? 'Prix momentanément indisponibles' : 'Aucun ordre en ligne'}
                      </span>
                    )}
                  </span>
                </>
              );

              return (
                <li
                  key={entry.slug}
                  className="panel-soft group flex items-center gap-1 rounded-xl p-2.5 pr-1.5 transition-colors hover:border-white/[0.14] hover:bg-white/[0.045]"
                >
                  {onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(entry.slug)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-offset-4"
                      title={`Voir ${name} sur le marché`}
                    >
                      {content}
                    </button>
                  ) : (
                    <a
                      href="#/market"
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg"
                      title={`Voir ${name} sur le marché`}
                    >
                      {content}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => removeTracked(entry.slug)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gold-300 transition-colors hover:bg-white/[0.07] hover:text-gold-200"
                    aria-label={`Retirer ${name} de la veille`}
                    title="Retirer de la veille"
                  >
                    <Star className="h-3.5 w-3.5 fill-gold-300" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {tracked.length > visible.length && (
            <p className="px-5 pb-4 text-[11px] text-slate-400">
              + {tracked.length - visible.length} autre{tracked.length - visible.length > 1 ? 's' : ''} objet
              {tracked.length - visible.length > 1 ? 's' : ''} suivi{tracked.length - visible.length > 1 ? 's' : ''} sur la page Marché.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
