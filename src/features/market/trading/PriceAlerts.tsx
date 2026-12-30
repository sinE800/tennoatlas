import { useEffect, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Bell,
  BellRing,
  CheckCircle2,
  Gem,
  Info,
  RefreshCw,
  ShoppingCart,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ImageWithFallback,
  Skeleton,
} from '@/components/ui';
import type { MarketTopOrders } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';
import { useAppStore, type PriceAlert } from '@/store/useAppStore';
import { fetchTopOrders, marketKeys } from '../marketApi';

export interface PriceAlertsProps {
  onSelect?: (slug: string) => void;
  className?: string;
}

/** Prix courant surveillé : vendeur le moins cher (achat) ou meilleur acheteur (vente). */
function currentPrice(alert: PriceAlert, top: MarketTopOrders | null | undefined): number | null {
  if (!top) return null;
  const order = alert.direction === 'buy' ? top.sell?.[0] : top.buy?.[0];
  const platinum = order?.platinum;
  return typeof platinum === 'number' && Number.isFinite(platinum) && platinum > 0 ? platinum : null;
}

function isTriggered(alert: PriceAlert, current: number | null): boolean {
  if (current === null) return false;
  return alert.direction === 'buy' ? current <= alert.target : current >= alert.target;
}

/** Écart restant vers la cible, en % de la cible (« encore -8 % », « encore +12 % »). */
function gapLabel(alert: PriceAlert, current: number | null): string | null {
  if (current === null || alert.target <= 0) return null;
  if (alert.direction === 'buy') {
    if (current <= alert.target) return null;
    const percent = Math.round(((current - alert.target) / alert.target) * 100);
    return percent >= 1 ? `encore -${percent} %` : null;
  }
  if (current >= alert.target) return null;
  const percent = Math.round(((alert.target - current) / alert.target) * 100);
  return percent >= 1 ? `encore +${percent} %` : null;
}

/**
 * Alertes de prix locales : chaque alerte surveille le meilleur ordre en ligne
 * (5 offres de vente et 5 offres d'achat) via `/v2/orders/item/{slug}/top`.
 */
/** Une alerte activée toutes les 700 ms : moins de 2 req/s, sous la limite de 3 req/s. */
const ALERT_STAGGER_MS = 700;
/** Vérification automatique espacée : un appel par alerte, décalé par l'activation échelonnée. */
const ALERT_REFRESH_MS = 120_000;

export function PriceAlerts({ onSelect, className }: PriceAlertsProps) {
  const alerts = useAppStore((state) => state.priceAlerts);
  const removePriceAlert = useAppStore((state) => state.removePriceAlert);
  const language = useAppStore((state) => state.language);
  const queryClient = useQueryClient();
  const [readyCount, setReadyCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const alertKey = alerts.map((alert) => `${alert.id}:${alert.slug}:${alert.rank ?? ''}`).join('|');

  // Activation échelonnée : une alerte toutes les 700 ms pour éviter une rafale de requêtes.
  useEffect(() => {
    setReadyCount(0);
    if (alerts.length === 0) return;
    let launched = 1;
    setReadyCount(1);
    if (alerts.length === 1) return;
    const timer = window.setInterval(() => {
      launched += 1;
      setReadyCount(Math.min(alerts.length, launched));
      if (launched >= alerts.length) window.clearInterval(timer);
    }, ALERT_STAGGER_MS);
    return () => window.clearInterval(timer);
    // alertKey résume les alertes (ajout, retrait, changement de cible ou de rang).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertKey]);

  const queries = useQueries({
    queries: alerts.map((alert, index) => ({
      queryKey: marketKeys.top(alert.slug, alert.rank),
      queryFn: () => fetchTopOrders(alert.slug, { language, rank: alert.rank }),
      enabled: Boolean(alert.slug) && index < readyCount,
      staleTime: 30_000,
      refetchInterval: ALERT_REFRESH_MS,
      retry: 0,
    })),
  });

  const allReady = alerts.length === 0 || readyCount >= alerts.length;

  let triggeredCount = 0;
  for (let index = 0; index < alerts.length; index += 1) {
    const alert = alerts[index];
    const top = queries[index]?.data;
    if (isTriggered(alert, currentPrice(alert, top))) triggeredCount += 1;
  }

  // Une actualisation en cours est annulée si le composant est démonté.
  useEffect(
    () => () => {
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      refreshingRef.current = false;
    },
    [],
  );

  const refresh = async () => {
    if (refreshingRef.current || !allReady || alerts.length === 0) return;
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
        }, ALERT_STAGGER_MS);
        const onAbort = () => {
          window.clearTimeout(timer);
          resolve(false);
        };
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });
    try {
      for (let index = 0; index < alerts.length; index += 1) {
        if (controller.signal.aborted) break;
        const alert = alerts[index];
        await queryClient.refetchQueries({ queryKey: marketKeys.top(alert.slug, alert.rank), exact: true });
        if (index < alerts.length - 1 && !(await waitNext())) break;
      }
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
        refreshingRef.current = false;
        setRefreshing(false);
      }
    }
  };

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Alertes de prix">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <BellRing className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-slate-100">Alertes de prix</h3>
              {alerts.length > 0 && <Badge tone="gold">{alerts.length} / 24</Badge>}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Vous êtes prévenu ici quand une offre en ligne atteint votre cible (vérifié application
              ouverte).
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={refreshing}
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void refresh()}
          disabled={alerts.length === 0 || !allReady || refreshing}
        >
          Actualiser
        </Button>
      </header>

      {alerts.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Bell className="h-5 w-5" aria-hidden="true" />}
            title="Aucune alerte de prix"
            description="Ouvrez la fiche d’un objet dans le catalogue puis cliquez sur « Créer une alerte » pour surveiller un prix d’achat ou de vente."
          />
        </div>
      ) : (
        <>
          {triggeredCount > 0 && (
            <div className="mx-3 mt-3 flex items-start gap-2 rounded-xl border border-mint-400/25 bg-mint-400/[0.07] px-3.5 py-2.5 text-[11px] leading-snug text-mint-200">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" aria-hidden="true" />
              <p>
                {triggeredCount === 1
                  ? 'Une cible est atteinte : vérifiez le carnet d’ordres avant d’acheter ou de vendre.'
                  : `${triggeredCount} cibles sont atteintes : vérifiez le carnet d’ordres avant d’acheter ou de vendre.`}
              </p>
            </div>
          )}

          <ul className="space-y-2 p-3" aria-label="Liste des alertes de prix">
            {alerts.map((alert, index) => {
              const query = queries[index];
              const top = query?.data;
              const current = currentPrice(alert, top);
              const triggered = isTriggered(alert, current);
              const pending = current === null && (query?.isPending ?? true);
              const gap = gapLabel(alert, current);
              const isBuy = alert.direction === 'buy';
              const directionLabel = isBuy
                ? `Acheter sous ${formatNumber(alert.target)} p`
                : `Vendre au-dessus de ${formatNumber(alert.target)} p`;
              const priceLabel = isBuy ? 'Vendeur le moins cher' : 'Meilleur acheteur';

              return (
                <li
                  key={alert.id}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors',
                    triggered
                      ? 'border-mint-400/30 bg-mint-400/[0.06]'
                      : 'border-white/[0.06] bg-white/[0.02]',
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                      <ImageWithFallback
                        src={alert.icon}
                        alt=""
                        className="h-full w-full object-contain p-1"
                        fallback={<Gem className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                      />
                    </span>
                    <div className="min-w-0">
                      {onSelect ? (
                        <button
                          type="button"
                          onClick={() => onSelect(alert.slug)}
                          className="group inline-flex max-w-full items-center gap-1 text-left focus-visible:outline-offset-4"
                          title={`Voir ${alert.name} dans le marché`}
                        >
                          <span className="truncate text-xs font-medium text-slate-100 group-hover:text-gold-200">
                            {alert.name}
                          </span>
                          <ArrowUpRight
                            className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-gold-300"
                            aria-hidden="true"
                          />
                        </button>
                      ) : (
                        <span className="block truncate text-xs font-medium text-slate-100">
                          {alert.name}
                        </span>
                      )}
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-400">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1',
                            isBuy ? 'text-ice-300' : 'text-gold-300',
                          )}
                        >
                          {isBuy ? (
                            <ShoppingCart className="h-2.5 w-2.5" aria-hidden="true" />
                          ) : (
                            <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                          )}
                          {directionLabel}
                        </span>
                        {typeof alert.rank === 'number' && <span>· rang {alert.rank}</span>}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <div className="text-right">
                      <p className="label-caps !tracking-[0.08em] !text-slate-400">{priceLabel}</p>
                      {pending ? (
                        <Skeleton className="ml-auto mt-1 h-4 w-14" />
                      ) : (
                        <p
                          className={cn(
                            'mt-0.5 font-mono text-sm font-semibold leading-tight',
                            triggered
                              ? 'text-mint-300'
                              : current !== null
                                ? 'text-slate-100'
                                : 'text-slate-400',
                          )}
                        >
                          {current !== null ? `${formatNumber(current)} p` : '—'}
                        </p>
                      )}
                      {gap && <p className="mt-0.5 text-[10px] text-slate-400">{gap}</p>}
                    </div>

                    {pending ? (
                      <Badge tone="neutral">Vérification…</Badge>
                    ) : triggered ? (
                      <Badge tone="mint" dot>
                        Cible atteinte
                      </Badge>
                    ) : current !== null ? (
                      <Badge tone="ice">En attente</Badge>
                    ) : (
                      <Badge
                        tone="neutral"
                        title={
                          query?.isError
                            ? 'Warframe Market n’a pas répondu pour cet objet.'
                            : 'Aucune offre en ligne pour le moment.'
                        }
                      >
                        Offre indisponible
                      </Badge>
                    )}

                    <button
                      type="button"
                      onClick={() => removePriceAlert(alert.id)}
                      aria-label={`Supprimer l’alerte ${alert.name}`}
                      title="Supprimer l’alerte"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-coral-400/10 hover:text-coral-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <footer className="flex items-start gap-1.5 border-t border-white/[0.06] px-5 py-3 text-[11px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <p>
              Les alertes sont locales et vérifiées quand l’application est ouverte, à partir des 5
              meilleures offres en ligne de chaque côté.
            </p>
          </footer>
        </>
      )}
    </Card>
  );
}

export default PriceAlerts;
