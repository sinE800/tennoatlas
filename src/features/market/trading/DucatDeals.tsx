import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Gem, Info, RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Skeleton,
  type BadgeTone,
} from '@/components/ui';
import {
  cn,
  copyToClipboard,
  formatNumber,
  humanizeSlug,
  marketItemIcon,
  marketItemName,
  safeErrorMessage,
} from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  buildBuyWhisper,
  marketKeys,
  useMarketCatalog,
  useRecentOrders,
} from '../marketApi';
import { rankDucatDeals, type DucatDeal } from './ducatModel';

export interface DucatDealsProps {
  onSelect: (slug: string) => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
  className?: string;
}

const MAX_DEALS = 12;

interface DealRow {
  deal: DucatDeal;
  name: string;
  icon: string;
  key: string;
}

function ratioTone(ratio: number): BadgeTone {
  if (ratio >= 15) return 'gold';
  if (ratio >= 11.5) return 'mint';
  if (ratio >= 8) return 'ice';
  return 'neutral';
}

/**
 * Bonnes affaires ducats : meilleures ventes en ligne des 4 dernières heures,
 * classées par ducats par platine (source unique : /v2/orders/recent + catalogue).
 */
export function DucatDeals({ onSelect, onNotify, className }: DucatDealsProps) {
  const language = useAppStore((state) => state.language);
  const queryClient = useQueryClient();
  const recentQuery = useRecentOrders();
  const catalogQuery = useMarketCatalog();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);
  const byId = useMemo(() => new Map(catalog.map((item) => [item.id, item])), [catalog]);

  const deals = useMemo(
    () => rankDucatDeals(recentQuery.data ?? [], catalog, { limit: MAX_DEALS }),
    [catalog, recentQuery.data],
  );

  const rows = useMemo<DealRow[]>(
    () =>
      deals.map((deal) => {
        const item = byId.get(deal.itemId);
        return {
          deal,
          name: marketItemName(item, language) || humanizeSlug(deal.slug),
          icon: marketItemIcon(item, language),
          key: `${deal.orderId}:${deal.itemId}`,
        };
      }),
    [byId, deals, language],
  );

  const initialLoading =
    (recentQuery.isPending && !recentQuery.data) || (catalogQuery.isPending && catalog.length === 0);
  const failed =
    (recentQuery.isError && !recentQuery.data) || (catalogQuery.isError && catalog.length === 0);
  const refreshing = recentQuery.isFetching || catalogQuery.isFetching;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: marketKeys.recent(language) });
    if (catalogQuery.isError) void catalogQuery.refetch();
  };

  const handleCopy = async (row: DealRow) => {
    const { deal, name } = row;
    if (!deal.seller) return;
    const ok = await copyToClipboard(buildBuyWhisper(deal.seller, name, deal.platinum));
    if (!ok) {
      onNotify?.('Copie impossible. Sélectionnez le message manuellement.', 'error');
      return;
    }
    setCopiedId(deal.orderId);
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopiedId(null), 1600);
    onNotify?.(`Message d’achat copié pour ${deal.seller}.`, 'success');
  };

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Bonnes affaires ducats">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Gem className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-slate-100">
              Bonnes affaires ducats
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Meilleures ventes en ligne des 4 dernières heures, classées par ducats par platine.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={refreshing && !initialLoading}
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={refresh}
        >
          Actualiser
        </Button>
      </header>

      {initialLoading ? (
        <div className="space-y-2 p-5" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-xl bg-white/[0.02] px-3 py-2.5"
            >
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
              <Skeleton className="h-3.5 flex-1" style={{ width: `${45 + ((index * 11) % 25)}%` }} />
              <Skeleton className="hidden h-3.5 w-16 sm:block" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="hidden h-6 w-16 rounded-full md:block" />
            </div>
          ))}
          <p className="pt-1 text-center text-[11px] text-slate-400">Lecture des annonces récentes…</p>
        </div>
      ) : failed ? (
        <div className="p-5">
          <ErrorState
            compact
            title="Bonnes affaires indisponibles"
            message={`${safeErrorMessage(recentQuery.error ?? catalogQuery.error)} Vérifiez votre connexion puis réessayez.`}
            onRetry={refresh}
          />
        </div>
      ) : rows.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Gem className="h-5 w-5" aria-hidden="true" />}
            title="Aucune pièce Prime en vente en ce moment"
            description="Les annonces en ligne des 4 dernières heures ne contiennent aucune pièce échangeable contre des ducats. Réessayez dans quelques minutes."
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={refresh}
              >
                Actualiser
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-400">
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    Objet
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-right font-medium"
                    title="Platine par unité"
                  >
                    Prix
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-right font-medium"
                    title="Ducats par platine"
                  >
                    Ratio
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-right font-medium"
                    title="Unités disponibles"
                  >
                    Quantité
                  </th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { deal, name, icon } = row;
                  const copied = copiedId === deal.orderId;
                  return (
                    <tr
                      key={row.key}
                      className="border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelect(deal.slug)}
                          className="group flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-offset-4"
                          title={`Voir ${name} dans le marché`}
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                            <ImageWithFallback
                              src={icon}
                              alt=""
                              className="h-full w-full object-contain p-1"
                              fallback={
                                <Gem className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                              }
                            />
                          </span>
                          <span className="min-w-0">
                            <span
                              className="block max-w-[260px] truncate text-xs font-medium text-slate-100 group-hover:text-gold-200"
                              title={name}
                            >
                              {name}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] text-slate-400">
                              <span className="inline-flex items-center gap-0.5 text-gold-400/90">
                                <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                                {formatNumber(deal.ducats)} ducats
                              </span>
                              {deal.perTrade > 1 && (
                                <span>· lot de {formatNumber(deal.perTrade)}</span>
                              )}
                              {deal.seller && <span className="truncate">· {deal.seller}</span>}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-200"
                        title={
                          deal.perTrade > 1
                            ? `Lot de ${deal.perTrade} pour ${formatNumber(deal.platinum)} p`
                            : 'Platine par unité'
                        }
                      >
                        {formatNumber(deal.price)} p
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="flex flex-col items-end gap-1">
                          <Badge
                            tone={ratioTone(deal.ratio)}
                            title={`${formatNumber(deal.ratio)} ducats par platine`}
                          >
                            {formatNumber(deal.ratio)} d/p
                          </Badge>
                          <span
                            className="font-mono text-[10px] text-slate-400"
                            title="Platine par ducat"
                          >
                            {formatNumber(deal.platinumPerDucat)} p/d
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">
                        {formatNumber(deal.quantity)}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <Button
                          size="iconSm"
                          variant="secondary"
                          disabled={!deal.seller}
                          onClick={() => {
                            void handleCopy(row);
                          }}
                          aria-label={
                            deal.seller
                              ? `Copier le message /w pour ${name}`
                              : `Aucun vendeur joignable pour ${name}`
                          }
                          title={
                            deal.seller
                              ? `Copier le message /w pour ${deal.seller}`
                              : 'Vendeur inconnu'
                          }
                          icon={
                            copied ? (
                              <Check className="h-3.5 w-3.5 text-mint-300" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          }
                        >
                          <span className="sr-only">
                            {copied ? 'Message d’achat copié' : 'Copier le message d’achat'}
                          </span>
                        </Button>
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
              Annonces en ligne des 4 dernières heures (API Warframe Market, 500 max). Ratio = ducats ×
              lot / platine. Ensembles, reliques, mods, arcanes et skins exclus. Les échanges se font
              dans le jeu : contactez un vendeur à la fois.
            </p>
          </footer>
        </>
      )}
    </Card>
  );
}

export default DucatDeals;
