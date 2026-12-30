import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Gem,
  Hourglass,
  Layers,
  Megaphone,
  Newspaper,
  Orbit,
  Radio,
  Sparkles,
  Store,
  Swords,
} from 'lucide-react';
import {
  Badge,
  Card,
  ErrorState,
  ProgressBar,
  SectionHeading,
  Skeleton,
  StatTile,
  type BadgeTone,
} from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { useAppStore } from '@/store/useAppStore';
import { openExternal } from '@/lib/desktop';
import { cn, formatClock, formatDateTime, formatNumber, formatTime, safeErrorMessage } from '@/lib/utils';
import { missionTypeLabel } from '@/features/fissures/fissureModel';
import {
  ArchimedeaPanel,
  ArbitrationPanel,
  ArchonPanel,
  AlertsPanel,
  DealsPanel,
  EventsPanel,
  InvasionsPanel,
  NightwavePanel,
  SimarisPanel,
  SortiePanel,
  SteelPathPanel,
  TraderPanel,
} from './WorldActivityPanels';
import { getCycleVisual } from './cycleVisuals';
import { EmptyHint } from './WorldParts';
import {
  buildActiveAlerts,
  buildActiveChallenges,
  buildActiveDeals,
  buildActiveEvents,
  buildActiveInvasions,
  buildArchimedeas,
  buildCycles,
  formatAgo,
  formatLongDuration,
  getActiveFissures,
  getNewsItems,
  getResetTimers,
  getTraderSnapshots,
  isStillActive,
  type CycleSnapshot,
  type NewsCategory,
  type NewsView,
} from './worldHelpers';
import { useWorldstate } from './useWorldstate';

/* ------------------------------------------------------------------ */
/* Cartes locales                                                      */
/* ------------------------------------------------------------------ */

function CycleCard({ cycle }: { cycle: CycleSnapshot }) {
  const { Icon, style } = getCycleVisual(cycle.kind, cycle.stateKey);
  const countdown =
    cycle.endsAt === null ? '—' : cycle.isComplete ? '…' : formatLongDuration(cycle.remainingMs);
  const endingSoon = cycle.endsAt !== null && cycle.remainingMs > 0 && cycle.remainingMs < 5 * 60_000;
  const countdownTitle =
    cycle.endsAt === null
      ? 'Durée du cycle indisponible'
      : cycle.isComplete
        ? 'Rotation en cours de mise à jour'
        : `Fin du cycle dans ${formatLongDuration(cycle.remainingMs)}`;

  return (
    <Card className={cn('relative overflow-hidden border p-4', style.border)}>
      <div
        className={cn('pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-br to-transparent', style.halo)}
        aria-hidden="true"
      />
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', style.iconWrap)}
              aria-hidden="true"
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate font-display text-sm font-semibold leading-tight text-slate-100">
                {cycle.label}
              </h3>
              <p className="mt-0.5 truncate text-[10px] text-slate-400">{cycle.place}</p>
            </div>
          </div>
          <Badge tone={style.badge} dot className="shrink-0">
            {cycle.stateLabel}
          </Badge>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="label-caps !tracking-[0.12em] !text-slate-400">
              {cycle.endsAt === null ? 'Cycle' : cycle.isComplete ? 'Rotation' : 'Fin dans'}
            </p>
            <p
              className={cn('mt-1 font-mono text-[22px] font-medium leading-none tracking-tight', style.text)}
              title={countdownTitle}
            >
              {countdown}
            </p>
          </div>
          {endingSoon && (
            <Badge tone="coral" dot>
              Bientôt
            </Badge>
          )}
        </div>

        <ProgressBar
          value={cycle.progress}
          className="mt-3"
          barClassName={style.bar}
          label={`Progression du cycle ${cycle.label}`}
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] text-slate-400">
          <span className="min-w-0 truncate">{cycle.hint}</span>
          {cycle.startsAt !== null && cycle.endsAt !== null && (
            <span className="shrink-0 font-mono tabular-nums">
              {formatTime(new Date(cycle.startsAt).toISOString())} → {formatTime(new Date(cycle.endsAt).toISOString())}
            </span>
          )}
        </div>

        {cycle.choices.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-2.5">
            {cycle.choices.map((group) => (
              <div key={group.category} className="flex items-start gap-2 text-[10px]">
                <span className="w-[52px] shrink-0 pt-0.5 font-medium uppercase tracking-wider text-slate-400">
                  {group.label}
                </span>
                <span className="flex min-w-0 flex-wrap gap-1">
                  {group.choices.slice(0, 5).map((choice) => (
                    <span
                      key={choice}
                      className="rounded-md border border-white/[0.07] bg-white/[0.035] px-1.5 py-0.5 text-slate-300"
                    >
                      {choice}
                    </span>
                  ))}
                  {group.choices.length > 5 && (
                    <span className="px-1 py-0.5 text-slate-400">+{group.choices.length - 5}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

const NEWS_VISUALS: Record<NewsCategory, { tone: BadgeTone; Icon: LucideIcon; iconClass: string }> = {
  'Mise à jour': {
    tone: 'ice',
    Icon: Layers,
    iconClass: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
  },
  'Prime Access': {
    tone: 'gold',
    Icon: Gem,
    iconClass: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
  },
  Stream: {
    tone: 'violet',
    Icon: Radio,
    iconClass: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
  },
  Annonce: {
    tone: 'neutral',
    Icon: Megaphone,
    iconClass: 'border-white/10 bg-white/[0.04] text-slate-300',
  },
};

function NewsCard({ item }: { item: NewsView }) {
  const visual = NEWS_VISUALS[item.category];
  const Icon = visual.Icon;

  const body = (
    <>
      <span
        className={cn(
          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
          visual.iconClass,
        )}
        aria-hidden="true"
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge tone={visual.tone}>{item.category}</Badge>
          {item.dateMs !== null && (
            <span className="text-[10px] text-slate-400">
              {formatDateTime(new Date(item.dateMs).toISOString())}
            </span>
          )}
        </span>
        <span className="mt-1.5 line-clamp-2 block text-sm font-medium leading-snug text-slate-200 transition-colors group-hover:text-white">
          {item.title}
        </span>
      </span>
      {item.link && (
        <ArrowUpRight
          className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-gold-300"
          aria-hidden="true"
        />
      )}
    </>
  );

  if (!item.link) {
    return <div className="panel-soft flex items-start gap-3 p-3.5">{body}</div>;
  }

  const link = item.link;
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        event.preventDefault();
        void openExternal(link);
      }}
      className="panel-soft group flex items-start gap-3 p-3.5 text-left transition-colors hover:border-gold-400/20 hover:bg-white/[0.045]"
    >
      {body}
    </a>
  );
}

function WorldPageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Chargement du monde en direct">
      <Card padded={false} className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-3 w-36" />
        </div>
        <Skeleton className="mt-4 h-8 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
        <Skeleton className="mt-2 h-4 w-2/3 max-w-md" />
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-[72px] rounded-2xl" />
          ))}
        </div>
      </Card>

      <div className="space-y-3.5">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-5 w-52" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-[168px] rounded-2xl" />
          ))}
        </div>
      </div>

      <div className="space-y-3.5">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-5 w-60" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Skeleton className="h-[280px] rounded-2xl" />
          <Skeleton className="h-[280px] rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page Monde                                                          */
/* ------------------------------------------------------------------ */

export default function WorldPage() {
  const { data: world, isLoading, isFetching, error, refetch, lastUpdated } = useWorldstate();
  const language = useAppStore((state) => state.language);
  const platform = useAppStore((state) => state.platform);
  const now = useNow(1000);

  if (isLoading && !world) return <WorldPageSkeleton />;

  if (!world) {
    return (
      <Card padded={false} className="p-1">
        <ErrorState
          title="Le monde en direct est indisponible"
          message={
            error
              ? safeErrorMessage(error)
              : 'WarframeStatus n’a pas répondu. Vérifiez votre connexion puis réessayez.'
          }
          onRetry={refetch}
        />
      </Card>
    );
  }

  const cycles = buildCycles(world, now);
  const fissures = getActiveFissures(world, now);
  const resets = getResetTimers(now);
  const traders = getTraderSnapshots(world, now);
  const activeSortie = world.sortie && isStillActive(world.sortie.expiry, now) ? world.sortie : null;
  const activeArchon = world.archonHunt && isStillActive(world.archonHunt.expiry, now) ? world.archonHunt : null;
  const archimedeas = buildArchimedeas(world).filter((item) => item.endsAt === null || item.endsAt > now);
  const invasions = buildActiveInvasions(world);
  const alerts = buildActiveAlerts(world, now);
  const challenges = buildActiveChallenges(world, now);
  const deals = buildActiveDeals(world, now);
  const events = buildActiveEvents(world, now);
  const news = getNewsItems(world, language, 6);

  const nextFissure = fissures[0] ?? null;
  const hardFissuresCount = fissures.filter((entry) => entry.fissure.isHard).length;
  const activeTraders = traders.filter((trader) => trader.state === 'active');
  const weeklyReset = resets.find((timer) => timer.id === 'weekly') ?? null;
  const activeSignals = invasions.length + alerts.length + challenges.length + deals.length;

  return (
    <div className="space-y-7">
      {error && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-2.5 text-xs text-amber-200"
          role="status"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Actualisation impossible : affichage des dernières données connues ({formatAgo(lastUpdated, now)}).
            </span>
          </span>
          <button
            type="button"
            onClick={refetch}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/25 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-400/10"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Vue d'ensemble */}
      <Card padded={false} className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-grid-faint opacity-50 [mask-image:linear-gradient(to_right,black,transparent_78%)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-gold-400/[0.10] blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-[8%] top-1/2 hidden h-56 w-56 -translate-y-1/2 lg:block"
          aria-hidden="true"
        >
          <div className="absolute inset-0 rounded-full border border-gold-400/15" />
          <div className="absolute inset-5 rounded-full border border-ice-400/10" />
          <div className="absolute inset-10 rounded-full border border-dashed border-white/10 [animation:spin_40s_linear_infinite]" />
          <div className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-gold-400/25 bg-abyss-900/80 shadow-[0_0_50px_-8px_rgba(229,183,108,0.5)]">
            <Orbit className="h-7 w-7 text-gold-300" />
          </div>
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-300 shadow-[0_0_12px_rgba(229,183,108,0.9)]" />
          <span className="absolute bottom-[14%] right-[8%] h-1.5 w-1.5 rounded-full bg-ice-300 shadow-[0_0_10px_rgba(103,214,255,0.9)]" />
          <span className="absolute left-[10%] top-[30%] h-1 w-1 rounded-full bg-violet-300" />
        </div>

        <div className="relative p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-mint-400/20 bg-mint-400/[0.07] px-2.5 py-1 text-[10px] font-medium text-mint-300">
              <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
              </span>
              Système en direct
            </span>
            <span className="text-[11px] text-slate-400">Synchronisé {formatAgo(lastUpdated, now)}</span>
            {isFetching && <span className="text-[11px] text-ice-300">Actualisation…</span>}
            {error && (
              <Badge tone="amber" dot>
                Données possiblement obsolètes
              </Badge>
            )}
          </div>

          <div className="mt-4 max-w-2xl lg:max-w-[66%]">
            <h2 className="font-display text-2xl font-semibold leading-[1.12] tracking-tight text-slate-50 sm:text-[30px]">
              Le Système en un <span className="text-gradient-gold">regard</span>.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
              Cycles planétaires, missions à haut risque et voyageurs : tout ce qui compte dans le Système Origine,
              mis à jour en continu.
            </p>
          </div>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label="Fissures actives"
              value={fissures.length}
              hint={
                fissures.length > 0
                  ? `${hardFissuresCount} en Voie de l’Acier`
                  : 'Aucune fissure en cours'
              }
              tone="ice"
              icon={<Sparkles className="h-4 w-4" />}
            />
            <StatTile
              label="Prochaine fin"
              value={nextFissure ? formatClock(nextFissure.remainingMs) : '—'}
              hint={
                nextFissure
                  ? `${nextFissure.fissure.tier} · ${missionTypeLabel(nextFissure.fissure.missionType)}`
                  : 'Aucune échéance'
              }
              tone="gold"
              icon={<Hourglass className="h-4 w-4" />}
            />
            <StatTile
              label="Voyageurs"
              value={`${activeTraders.length}/2`}
              hint={
                activeTraders.length > 0
                  ? activeTraders.map((trader) => trader.name).join(' · ')
                  : 'Aucun en visite'
              }
              tone={activeTraders.length > 0 ? 'violet' : 'neutral'}
              icon={<Store className="h-4 w-4" />}
            />
            <StatTile
              label="Reset hebdo"
              value={weeklyReset ? formatClock(weeklyReset.remainingMs) : '—'}
              hint="Lundi 00:00 UTC"
              tone="mint"
              icon={<CalendarClock className="h-4 w-4" />}
            />
          </div>
        </div>
      </Card>

      {/* Cycles */}
      <section className="space-y-3.5" aria-label="Cycles planétaires">
        <SectionHeading
          eyebrow="En direct"
          title="Cycles planétaires"
          subtitle="Les rotations jour/nuit, chaud/froid et les humeurs de Duviri évoluent en temps réel."
          icon={<Orbit className="h-5 w-5" />}
          action={
            <Badge tone="ice" dot>
              6 cycles suivis
            </Badge>
          }
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cycles.map((cycle) => (
            <CycleCard key={cycle.kind} cycle={cycle} />
          ))}
        </div>
      </section>

      {/* Missions à haut risque */}
      <section className="space-y-3.5" aria-label="Missions à haut risque">
        <SectionHeading
          eyebrow="Objectifs"
          title="Missions à haut risque"
          subtitle="Sortie, Archonte, Voie de l’Acier, Arbitrage et Archimédéas — avec leurs fenêtres de disponibilité."
          icon={<Swords className="h-5 w-5" />}
          action={
            <Badge tone="gold" dot>
              Rotation en cours
            </Badge>
          }
        />
        <div className="grid gap-3 lg:grid-cols-2">
          <SortiePanel sortie={activeSortie} now={now} />
          <ArchonPanel archon={activeArchon} now={now} />
        </div>
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <SteelPathPanel steelPath={world.steelPath} now={now} />
          <ArbitrationPanel arbitration={world.arbitration} now={now} />
        </div>
        <ArchimedeaPanel items={archimedeas} now={now} />
      </section>

      {/* Voyageurs */}
      <section className="space-y-3.5" aria-label="Voyageurs du Système">
        <SectionHeading
          eyebrow="Marchands itinérants"
          title="Voyageurs du Système"
          subtitle="Baro Ki’Teer et Varzia : lieu, compte à rebours et inventaire complet de la visite en cours."
          icon={<Store className="h-5 w-5" />}
          action={
            <Badge tone="violet" dot>
              {activeTraders.length > 0
                ? activeTraders.map((trader) => trader.name.split(' ')[0]).join(' & ')
                : 'Aucun en visite'}
            </Badge>
          }
        />
        <div className="grid gap-3 lg:grid-cols-2">
          {traders.map((trader) => (
            <TraderPanel key={trader.key} trader={trader} now={now} />
          ))}
        </div>
      </section>

      {/* Événements */}
      {events.length > 0 && (
        <section aria-label="Événements en cours">
          <EventsPanel events={events} now={now} />
        </section>
      )}

      {/* Activités */}
      <section className="space-y-3.5" aria-label="Invasions, alertes et Nightwave">
        <SectionHeading
          eyebrow="Le pouls du Système"
          title="Activités en cours"
          subtitle="Invasions, alertes, offres flash et Nightwave : les occasions à ne pas laisser expirer."
          icon={<Activity className="h-5 w-5" />}
          action={
            <Badge tone="violet" dot>
              {formatNumber(activeSignals)} signaux actifs
            </Badge>
          }
        />
        <div className="grid items-start gap-3 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <InvasionsPanel invasions={invasions} />
          </div>
          <div className="space-y-3 lg:col-span-5">
            <AlertsPanel alerts={alerts} now={now} />
            <DealsPanel deals={deals} now={now} />
            <SimarisPanel simaris={world.simaris} />
          </div>
        </div>
        <NightwavePanel nightwave={world.nightwave} challenges={challenges} now={now} />
      </section>

      {/* Actualités */}
      <section className="space-y-3.5" aria-label="Actualités">
        <SectionHeading
          eyebrow="Actualités & mises à jour"
          title="Transmissions récentes"
          subtitle="Les dernières annonces officielles relayées par WarframeStatus."
          icon={<Newspaper className="h-5 w-5" />}
          action={<Badge tone="neutral">{news.length} {news.length > 1 ? 'articles' : 'article'}</Badge>}
        />
        {news.length === 0 ? (
          <Card padded={false} className="p-4">
            <EmptyHint>Aucune actualité disponible pour le moment.</EmptyHint>
          </Card>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {news.map((item) => (
              <NewsCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Pied de section */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-white/[0.05] pt-4 text-[10px] text-slate-400">
        <span>Source : WarframeStatus (WFCD) · horaires affichés dans votre fuseau local.</span>
        <span className="font-mono uppercase tracking-[0.12em]">
          {platform} · {world.buildLabel ? `build ${world.buildLabel}` : 'monde en direct'}
        </span>
      </div>
    </div>
  );
}
