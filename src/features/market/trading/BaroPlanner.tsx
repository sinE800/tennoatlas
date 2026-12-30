import { useMemo } from 'react';
import { CalendarClock, Clock, Coins, Gem, Info, Lightbulb, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { cn, formatNumber, safeErrorMessage } from '@/lib/utils';
import { useWorldstate } from '@/features/worldstate/useWorldstate';

export interface BaroPlannerProps {
  className?: string;
}

type TraderStatus = 'before' | 'active' | 'after';

/** Repère indicatif : 10 ducats ≈ 1 platine. */
const DUCATS_PER_PLATINUM = 10;

const visitDateFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

function formatVisitDate(timestamp: number): string {
  return visitDateFormatter.format(new Date(timestamp));
}

/** Compte à rebours : « 2j 03:04:05 » au-delà d'un jour, sinon « 04:05:06 ». */
function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const clock = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return days > 0 ? `${days}j ${clock}` : clock;
}

/**
 * Planificateur Baro Ki’Teer : lit le passage et le stock dans le worldstate Warframe.
 * Aucun calendrier local n'est recodé : les dates viennent de l'API.
 */
export function BaroPlanner({ className }: BaroPlannerProps) {
  const { data, isLoading, isFetching, error, refetch } = useWorldstate();
  const now = useNow(1000);
  const trader = data?.voidTrader ?? null;

  const activation = trader?.activation ? Date.parse(trader.activation) : Number.NaN;
  const expiry = trader?.expiry ? Date.parse(trader.expiry) : Number.NaN;
  const hasDates =
    Number.isFinite(activation) && Number.isFinite(expiry) && expiry > activation;

  const status: TraderStatus | null = !hasDates
    ? null
    : now < activation
      ? 'before'
      : now < expiry
        ? 'active'
        : 'after';

  const inventory = useMemo(() => {
    const list = trader?.inventory;
    if (!Array.isArray(list)) return [];
    return list.filter((item) => Boolean(item) && typeof item.item === 'string' && item.item.trim().length > 0);
  }, [trader]);

  const totals = useMemo(() => {
    let ducats = 0;
    let credits = 0;
    for (const item of inventory) {
      if (typeof item.ducats === 'number' && Number.isFinite(item.ducats) && item.ducats > 0) {
        ducats += item.ducats;
      }
      if (typeof item.credits === 'number' && Number.isFinite(item.credits) && item.credits > 0) {
        credits += item.credits;
      }
    }
    return {
      ducats,
      credits,
      platinum: Math.round(ducats / DUCATS_PER_PLATINUM),
    };
  }, [inventory]);

  const location =
    typeof trader?.location === 'string' && trader.location.trim() ? trader.location.trim() : null;

  const initialLoading = isLoading && !data;
  const initialError = Boolean(error) && !data;

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Baro Ki’Teer">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-slate-100">Baro Ki’Teer</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Prochaine visite, compte à rebours et stock en direct.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={isFetching && !initialLoading}
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={refetch}
        >
          Actualiser
        </Button>
      </header>

      <div className="space-y-4 p-5">
        {initialError ? (
          <ErrorState
            compact
            title="Passage de Baro indisponible"
            message={`${safeErrorMessage(error)} Vérifiez votre connexion puis réessayez.`}
            onRetry={refetch}
          />
        ) : initialLoading ? (
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-[108px] w-full rounded-xl" />
            <Skeleton className="h-[72px] w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : !trader || !hasDates || status === null ? (
          <EmptyState
            compact
            icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
            title="Prochaine visite inconnue"
            description="Le worldstate ne publie pas de passage de Baro pour le moment. Réessayez dans quelques minutes."
          />
        ) : (
          <>
            {/* Statut et compte à rebours */}
            <div className="panel-soft p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
                      status === 'active'
                        ? 'border-mint-400/25 bg-mint-400/[0.08] text-mint-300'
                        : status === 'before'
                          ? 'border-ice-400/25 bg-ice-400/[0.08] text-ice-300'
                          : 'border-white/10 bg-white/[0.04] text-slate-400',
                    )}
                  >
                    {status === 'active' ? (
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <CalendarClock className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="label-caps !tracking-[0.1em] !text-slate-400">
                      {status === 'before'
                        ? 'Prochaine visite'
                        : status === 'active'
                          ? 'Visite en cours'
                          : 'Visite terminée'}
                    </p>

                    {status === 'before' && (
                      <>
                        <p className="mt-2 text-[11px] text-slate-400">Arrive dans</p>
                        <p className="mt-1 font-mono text-2xl font-semibold leading-none text-slate-50">
                          {formatCountdown(activation - now)}
                        </p>
                        <p className="mt-2 max-w-md text-[11px] leading-relaxed text-slate-400">
                          Arrivée le {formatVisitDate(activation)} · départ le {formatVisitDate(expiry)}.
                        </p>
                      </>
                    )}

                    {status === 'active' && (
                      <>
                        <p className="mt-2 text-[11px] text-slate-400">Repart dans</p>
                        <p className="mt-1 font-mono text-2xl font-semibold leading-none text-slate-50">
                          {formatCountdown(expiry - now)}
                        </p>
                        <p className="mt-2 max-w-md text-[11px] leading-relaxed text-slate-400">
                          Fin de visite le {formatVisitDate(expiry)} · arrivée le{' '}
                          {formatVisitDate(activation)}.
                        </p>
                      </>
                    )}

                    {status === 'after' && (
                      <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                        Aucun passage suivant annoncé pour le moment. Le worldstate n’a pas encore publié de
                        nouvelle date ; dernières dates connues : {formatVisitDate(activation)} →{' '}
                        {formatVisitDate(expiry)}.
                      </p>
                    )}
                  </div>
                </div>
                <Badge
                  tone={status === 'active' ? 'mint' : status === 'before' ? 'ice' : 'neutral'}
                  dot
                >
                  {status === 'active'
                    ? 'En visite'
                    : status === 'before'
                      ? 'Arrive dans'
                      : 'Visite terminée'}
                </Badge>
              </div>

              {location && (
                <p className="mt-3 flex items-center gap-1.5 border-t border-white/[0.05] pt-3 text-[11px] text-slate-400">
                  <Info className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                  Relais : <span className="font-medium text-slate-200">{location}</span>
                </p>
              )}
            </div>

            {/* Stock de la visite */}
            {status === 'active' && inventory.length > 0 ? (
              <div className="panel-soft overflow-hidden p-0">
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                  <h4 className="font-display text-sm font-semibold text-slate-100">Stock de la visite</h4>
                  <Badge tone="gold">
                    {formatNumber(inventory.length)} objet{inventory.length > 1 ? 's' : ''}
                  </Badge>
                </div>

                <div className="scroll-thin max-h-[340px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-400">
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Objet
                        </th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">
                          Ducats
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">
                          Crédits
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventory.map((item, index) => {
                        const ducats =
                          typeof item.ducats === 'number' && Number.isFinite(item.ducats)
                            ? item.ducats
                            : null;
                        const credits =
                          typeof item.credits === 'number' && Number.isFinite(item.credits)
                            ? item.credits
                            : null;
                        return (
                          <tr
                            key={`${item.item}-${index}`}
                            className="border-b border-white/[0.04] last:border-0"
                          >
                            <td className="px-4 py-2.5 text-slate-100">{item.item}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-gold-300">
                              {ducats !== null && ducats > 0 ? formatNumber(ducats) : '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-300">
                              {credits !== null && credits > 0 ? formatNumber(credits) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-2.5 border-t border-white/[0.06] bg-black/20 p-4 sm:grid-cols-3">
                  <div className="panel-soft p-3">
                    <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                      <Gem className="h-3 w-3 text-gold-300" aria-hidden="true" />
                      Total ducats
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-semibold text-gold-300">
                      {formatNumber(totals.ducats)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">tout le stock affiché</p>
                  </div>
                  <div className="panel-soft p-3">
                    <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                      <Coins className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      Total crédits
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-semibold text-slate-100">
                      {formatNumber(totals.credits)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">hors taxe d’échange</p>
                  </div>
                  <div className="panel-soft p-3">
                    <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                      <Gem className="h-3 w-3 text-ice-300" aria-hidden="true" />
                      Équivalent platine
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-semibold text-ice-300">
                      ≈ {formatNumber(totals.platinum)} p
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      à {DUCATS_PER_PLATINUM} ducats par platine
                    </p>
                  </div>
                </div>
              </div>
            ) : status === 'active' ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-4">
                <p className="font-display text-sm font-semibold text-slate-100">
                  Stock en cours de publication
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Le worldstate n’a pas encore publié les objets de cette visite. Actualisez dans
                  quelques minutes.
                </p>
              </div>
            ) : status === 'before' ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-4">
                <p className="font-display text-sm font-semibold text-slate-100">Stock à venir</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Le stock de Baro sera publié à son arrivée. Préparez vos ducats : ses mods Primés
                  coûtent 280 à 400 ducats.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-4">
                <p className="font-display text-sm font-semibold text-slate-100">Stock indisponible</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  La visite est terminée : le stock n’est plus publié. Il réapparaîtra à l’arrivée de
                  Baro.
                </p>
              </div>
            )}
          </>
        )}

        {/* Conseil, toujours visible */}
        <div className="flex items-start gap-2.5 rounded-xl border border-gold-400/20 bg-gold-400/[0.04] px-3.5 py-3">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
          <p className="text-[11px] leading-relaxed text-slate-300">
            <span className="font-medium text-gold-200">Conseil : </span>
            Pendant la visite, les objets de Baro sont abondants et moins chers : achetez pour vous ou
            pour revendre après son départ, quand les prix remontent. N’achetez pas un mod Primé juste
            avant l’arrivée de Baro s’il risque d’être dans son stock.
          </p>
        </div>

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
          <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Source : worldstate Warframe (api.warframestat.us). Heures affichées dans votre fuseau local.
        </p>
      </div>
    </Card>
  );
}

export default BaroPlanner;
