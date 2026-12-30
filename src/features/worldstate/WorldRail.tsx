import { ChevronRight, Gem, MapPin, RefreshCw, Swords, Ticket } from 'lucide-react';
import { Badge, Card, ErrorState, Skeleton } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { useAppStore } from '@/store/useAppStore';
import { cn, formatClock, formatNumber, pluralize } from '@/lib/utils';
import { getCycleVisual, TONE_STYLES } from './cycleVisuals';
import {
  buildCycles,
  fissureTierLabel,
  fissureTierTone,
  formatAgo,
  getActiveFissures,
  getResetTimers,
  getTraderSnapshots,
  traderStatusLabel,
  type ActiveFissure,
  type CycleSnapshot,
  type ResetTimer,
  type TraderSnapshot,
} from './worldHelpers';
import { useWorldstate } from './useWorldstate';
import { enemyLabel, missionTypeLabel } from '@/features/fissures/fissureModel';

const PLATFORM_LABELS: Record<string, string> = {
  pc: 'PC',
  ps4: 'PlayStation',
  xb1: 'Xbox',
  swi: 'Switch',
};

function MiniCycleCard({ cycle }: { cycle: CycleSnapshot }) {
  const { Icon, style } = getCycleVisual(cycle.kind, cycle.stateKey);
  const countdown = cycle.endsAt === null ? '—' : cycle.isComplete ? '…' : formatClock(cycle.remainingMs);
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border bg-white/[0.022] p-2.5 transition-colors hover:bg-white/[0.04]',
        style.border,
      )}
      title={`${cycle.label} — ${cycle.place} : ${cycle.stateLabel}. ${cycle.hint}.`}
    >
      <div
        className={cn('pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent opacity-80', style.halo)}
        aria-hidden="true"
      />
      <div className="relative flex items-center gap-1.5">
        <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border', style.iconWrap)}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="truncate text-[11px] font-medium text-slate-300">{cycle.label}</span>
      </div>
      <div className="relative mt-2.5 flex items-baseline justify-between gap-1.5">
        <span className={cn('font-display text-[15px] font-semibold leading-none', style.text)}>{cycle.stateLabel}</span>
        <span className="font-mono text-[10px] leading-none text-slate-400 tabular-nums">{countdown}</span>
      </div>
      <div className="relative mt-2 h-1 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={cn('h-full rounded-full transition-[width] duration-700', style.bar)}
          style={{ width: `${cycle.progress}%` }}
        />
      </div>
    </div>
  );
}

function ResetRow({ timer }: { timer: ResetTimer }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg px-1.5 py-1.5 odd:bg-white/[0.018]">
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-slate-200">{timer.label}</p>
        <p className="truncate text-[10px] text-slate-400">{timer.description}</p>
      </div>
      <span className="shrink-0 font-mono text-[11px] text-slate-300 tabular-nums" title="Temps restant avant la réinitialisation">
        {formatClock(timer.remainingMs)}
      </span>
    </div>
  );
}

function TraderRow({ trader }: { trader: TraderSnapshot }) {
  const active = trader.state === 'active';
  const upcoming = trader.state === 'upcoming';
  const isVarzia = trader.key === 'varzia';
  const Icon = isVarzia ? Ticket : Gem;
  const accent = isVarzia ? TONE_STYLES.violet : TONE_STYLES.gold;
  const status = traderStatusLabel(trader);

  return (
    <a
      href="#/world"
      className={cn(
        'group block rounded-xl border p-3 transition-colors',
        active
          ? cn(accent.border, 'bg-white/[0.03] hover:bg-white/[0.055]')
          : 'border-white/[0.06] bg-white/[0.018] hover:bg-white/[0.04]',
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
            active ? accent.iconWrap : 'border-white/10 bg-white/[0.04] text-slate-400',
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate pt-0.5 text-xs font-semibold text-slate-100">{trader.name}</p>
            <Badge tone={active ? accent.badge : upcoming ? 'ice' : 'neutral'}>{status}</Badge>
          </div>
          <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{trader.location}</span>
          </p>
          {(active || upcoming) && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">{active ? 'Repart dans' : 'Arrive dans'}</span>
              <span className="font-mono text-[11px] text-slate-200 tabular-nums">{formatClock(trader.remainingMs)}</span>
            </div>
          )}
          {active && trader.inventory.length > 0 && (
            <p className="mt-1.5 text-[10px] text-slate-400">
              {pluralize(trader.inventory.length, 'objet')} · {trader.currencyLabel}
            </p>
          )}
        </div>
      </div>
    </a>
  );
}

function FissurePreviewRow({ entry }: { entry: ActiveFissure }) {
  const { fissure, remainingMs } = entry;
  const tone = fissureTierTone(fissure.tier);
  return (
    <a
      href="#/fissures"
      className="group flex items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 transition-colors hover:border-white/[0.06] hover:bg-white/[0.035]"
    >
      <Badge tone={tone} className="w-[62px] shrink-0 justify-center">
        {fissureTierLabel(fissure.tier)}
      </Badge>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-xs font-medium text-slate-200">{missionTypeLabel(fissure.missionType || 'Mission')}</span>
          {fissure.isHard && (
            <Swords className="h-3 w-3 shrink-0 text-gold-400" aria-label="Voie de l’Acier" />
          )}
          {fissure.isStorm && (
            <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wider text-coral-400">Tempête</span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[10px] text-slate-400">
          {fissure.node || 'Nœud inconnu'}
          {fissure.enemy ? ` · ${enemyLabel(fissure.enemy)}` : ''}
        </span>
      </span>
      <span className="shrink-0 font-mono text-[11px] text-slate-300 tabular-nums">
        {remainingMs > 0 ? formatClock(remainingMs) : '0:00'}
      </span>
    </a>
  );
}

function RailSkeleton() {
  return (
    <div className="space-y-3.5" aria-busy="true" aria-label="Chargement de la tactique en direct">
      <Card padded={false} className="p-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-7 w-7 rounded-lg" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-[78px] rounded-xl" />
          ))}
        </div>
        <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-3.5">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-center justify-between gap-4">
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-2 w-32" />
              </div>
              <Skeleton className="h-3 w-12" />
            </div>
          ))}
        </div>
      </Card>
      <Card padded={false} className="p-4">
        <Skeleton className="h-3 w-20" />
        <div className="mt-3 space-y-2">
          <Skeleton className="h-[78px] rounded-xl" />
          <Skeleton className="h-[78px] rounded-xl" />
        </div>
        <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-3.5">
          <Skeleton className="h-3 w-24" />
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-10 rounded-xl" />
          ))}
        </div>
      </Card>
    </div>
  );
}

/**
 * Rail tactique du compagnon : cycles, voyageurs, fissures et réinitialisations.
 * Complètement autonome : la coque peut le rendre tel quel dans sa colonne de droite.
 */
export function WorldRail() {
  const { data, isLoading, isFetching, error, refetch, lastUpdated } = useWorldstate();
  const platform = useAppStore((state) => state.platform);
  const now = useNow(1000);

  if (isLoading && !data) return <RailSkeleton />;

  if (!data) {
    return (
      <Card padded={false} className="p-4" role="status" aria-label="Tactique en direct indisponible">
        <ErrorState
          compact
          title="Tactique indisponible"
          message={error?.message || 'Le monde en direct n’a pas pu être chargé pour le moment.'}
          onRetry={refetch}
        />
      </Card>
    );
  }

  const cycles = buildCycles(data, now);
  const resets = getResetTimers(now);
  const traders = getTraderSnapshots(data, now);
  const fissures = getActiveFissures(data, now);
  const nextFissures = fissures.slice(0, 3);

  const syncLabel = error
    ? 'Synchronisation partielle'
    : isFetching
      ? 'Synchronisation…'
      : `Synchronisé ${formatAgo(lastUpdated, now)}`;

  return (
    <div className="space-y-3.5" role="region" aria-label="Tactique en direct">
      <Card padded={false} className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span
                className={cn(
                  'absolute inline-flex h-full w-full rounded-full opacity-60',
                  error ? 'bg-amber-400' : 'animate-ping bg-mint-400',
                )}
              />
              <span
                className={cn(
                  'relative inline-flex h-2 w-2 rounded-full',
                  error ? 'bg-amber-400' : 'bg-mint-400',
                )}
              />
            </span>
            <h2 className="truncate font-display text-sm font-semibold tracking-tight text-slate-100">
              Tactique en direct
            </h2>
          </div>
          <button
            type="button"
            onClick={refetch}
            aria-label="Actualiser les données en direct"
            title="Actualiser"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.035] text-slate-400 transition-colors hover:border-white/15 hover:bg-white/[0.07] hover:text-slate-100"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 pb-4">
          <div className="grid grid-cols-2 gap-2">
            {cycles.map((cycle) => (
              <MiniCycleCard key={cycle.kind} cycle={cycle} />
            ))}
          </div>

          <div className="mt-4 border-t border-white/[0.06] pt-3">
            <p className="label-caps mb-1.5 px-1.5">Réinitialisations</p>
            <div className="-mx-1.5 space-y-0.5">
              {resets.map((timer) => (
                <ResetRow key={timer.id} timer={timer} />
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card padded={false} className="overflow-hidden">
        <div className="px-4 pb-4 pt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="label-caps">Voyageurs</h2>
            <a
              href="#/world"
              className="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-medium text-slate-400 transition-colors hover:text-gold-300"
            >
              Tout voir
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
          <div className="space-y-2">
            {traders.map((trader) => (
              <TraderRow key={trader.key} trader={trader} />
            ))}
          </div>
        </div>

        <div className="border-t border-white/[0.06] px-4 pb-4 pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="label-caps">Fissures</h2>
              <span className="rounded-md border border-ice-400/20 bg-ice-400/[0.08] px-1.5 py-0.5 font-mono text-[10px] leading-none text-ice-300">
                {fissures.length}
              </span>
            </div>
            <a
              href="#/fissures"
              className="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-medium text-slate-400 transition-colors hover:text-ice-300"
            >
              Toutes
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>

          {nextFissures.length > 0 ? (
            <div className="-mx-2 space-y-0.5">
              {nextFissures.map((entry) => (
                <FissurePreviewRow key={entry.fissure.id} entry={entry} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-white/[0.08] bg-white/[0.015] px-3 py-4 text-center text-[11px] text-slate-400">
              Aucune fissure active pour le moment.
            </p>
          )}
          {fissures.length > nextFissures.length && (
            <p className="mt-1.5 px-2 text-[10px] text-slate-400">
              + {fissures.length - nextFissures.length}{' '}
              {fissures.length - nextFissures.length > 1 ? 'autres fissures actives' : 'autre fissure active'}
            </p>
          )}
        </div>
      </Card>

      <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-slate-400">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              error ? 'bg-amber-400' : isFetching ? 'animate-pulse bg-ice-400' : 'bg-mint-400',
            )}
            aria-hidden="true"
          />
          <span className="truncate">{syncLabel}</span>
          {error && (
            <button
              type="button"
              onClick={refetch}
              className="shrink-0 text-[10px] font-medium text-amber-300 underline-offset-2 hover:underline"
            >
              Réessayer
            </button>
          )}
        </span>
        <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">
          {PLATFORM_LABELS[platform] ?? platform}
        </span>
      </div>
    </div>
  );
}

export default WorldRail;
