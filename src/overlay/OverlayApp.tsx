import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Biohazard,
  CircleDot,
  CloudRain,
  Eye,
  Flame,
  Gem,
  Ghost,
  Layers,
  Lock,
  LockOpen,
  Moon,
  Orbit,
  PartyPopper,
  Pin,
  RefreshCw,
  Snowflake,
  Sun,
  Swords,
  ThermometerSun,
  Ticket,
  WifiOff,
  Worm,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, Skeleton, type BadgeTone } from '@/components/ui';
import { useWorldstate } from '@/features/worldstate/useWorldstate';
import { useNow } from '@/hooks/useNow';
import { hideOverlay, isDesktop, setOverlayClickThrough } from '@/lib/desktop';
import { cn, clamp, safeErrorMessage } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  buildOverlayCycles,
  countdownLabel,
  getOverlayFissures,
  getOverlayTraders,
  overlaySyncLabel,
  OVERLAY_PLATFORM_LABELS,
  type OverlayCycle,
  type OverlayCycleIcon,
  type OverlayFissure,
  type OverlayTrader,
} from './overlayModel';

interface ToneStyle {
  text: string;
  border: string;
  halo: string;
  icon: string;
  bar: string;
  pill: string;
}

/** Classes Tailwind statiques : chaque tonalité est écrite en entier pour le compilateur. */
const TONE_STYLES: Record<BadgeTone, ToneStyle> = {
  neutral: {
    text: 'text-slate-200',
    border: 'border-white/[0.08]',
    halo: 'from-slate-400/[0.08] via-transparent',
    icon: 'border-white/10 bg-white/[0.05] text-slate-300',
    bar: 'bg-slate-400',
    pill: 'border-white/10 bg-white/[0.06] text-slate-300',
  },
  gold: {
    text: 'text-gold-300',
    border: 'border-gold-400/[0.16]',
    halo: 'from-gold-400/[0.14] via-gold-400/[0.03]',
    icon: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
    bar: 'bg-gold-400',
    pill: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
  },
  ice: {
    text: 'text-ice-300',
    border: 'border-ice-400/[0.16]',
    halo: 'from-ice-400/[0.14] via-ice-400/[0.03]',
    icon: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
    bar: 'bg-ice-400',
    pill: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
  },
  violet: {
    text: 'text-violet-300',
    border: 'border-violet-400/[0.16]',
    halo: 'from-violet-400/[0.15] via-violet-400/[0.03]',
    icon: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
    bar: 'bg-violet-400',
    pill: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  },
  mint: {
    text: 'text-mint-300',
    border: 'border-mint-400/[0.16]',
    halo: 'from-mint-400/[0.13] via-mint-400/[0.03]',
    icon: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
    bar: 'bg-mint-400',
    pill: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  },
  coral: {
    text: 'text-coral-400',
    border: 'border-coral-400/[0.16]',
    halo: 'from-coral-400/[0.13] via-coral-400/[0.03]',
    icon: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
    bar: 'bg-coral-400',
    pill: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
  },
  amber: {
    text: 'text-amber-300',
    border: 'border-amber-400/[0.16]',
    halo: 'from-amber-400/[0.13] via-amber-400/[0.03]',
    icon: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
    bar: 'bg-amber-400',
    pill: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  },
};

const CYCLE_ICONS: Record<OverlayCycleIcon, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  warm: ThermometerSun,
  cold: Snowflake,
  fass: Biohazard,
  vome: Worm,
  corpus: Orbit,
  grineer: Orbit,
  joy: PartyPopper,
  anger: Flame,
  envy: Eye,
  sorrow: CloudRain,
  fear: Ghost,
  unknown: CircleDot,
};

const CONTROL_BUTTON =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.045] text-slate-300 transition-colors hover:border-white/15 hover:bg-white/[0.09] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/[0.08] disabled:hover:bg-white/[0.045] disabled:hover:text-slate-300';

function Emblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="ov-emblem-gold" x1="8" y1="4" x2="32" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f7e3bd" />
          <stop offset="1" stopColor="#d19b4a" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="rgba(8,14,26,0.55)" stroke="rgba(255,255,255,0.14)" />
      <path
        d="M20 5.5c6.2 5.5 9.8 11.3 9.8 17.8 0 6.1-4.1 11.1-9.8 13.7-5.7-2.6-9.8-7.6-9.8-13.7 0-6.5 3.6-12.3 9.8-17.8Z"
        stroke="url(#ov-emblem-gold)"
        strokeWidth="1.7"
      />
      <path d="M20 14.5c3.2 3.4 4.9 6.7 4.9 10.1 0 3-2 5.6-4.9 6.9-2.9-1.3-4.9-3.9-4.9-6.9 0-3.4 1.7-6.7 4.9-10.1Z" fill="rgba(103,214,255,0.18)" stroke="#67d6ff" strokeWidth="1.2" />
      <circle cx="20" cy="24.5" r="1.7" fill="#f7e3bd" />
    </svg>
  );
}

function SectionTitle({ icon, title, aside }: { icon: ReactNode; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="text-gold-400/90" aria-hidden="true">
          {icon}
        </span>
        <h2 className="label-caps !mb-0 truncate">{title}</h2>
      </div>
      {aside}
    </div>
  );
}

function CycleTile({ cycle, compact, wide }: { cycle: OverlayCycle; compact: boolean; wide: boolean }) {
  const Icon = CYCLE_ICONS[cycle.icon];
  const tone = TONE_STYLES[cycle.tone];
  const urgent = cycle.endsAt !== null && cycle.remainingMs > 0 && cycle.remainingMs < 5 * 60_000;
  const hasCycle = cycle.endsAt !== null;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border bg-white/[0.028] transition-colors',
        tone.border,
        compact ? 'p-2' : 'p-2.5',
        wide && 'col-span-2',
      )}
    >
      <div className={cn('pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent opacity-80', tone.halo)} aria-hidden="true" />
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border', tone.icon)}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="truncate text-[11px] font-medium text-slate-300">{cycle.label}</span>
        </div>
        <span className={cn('shrink-0 font-display text-[13.5px] font-semibold leading-none', hasCycle ? tone.text : 'text-slate-400')}>
          {cycle.stateLabel}
        </span>
      </div>
      <div className="relative mt-2 flex items-center gap-2">
        <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
          <div
            className={cn('h-full rounded-full transition-[width] duration-700', tone.bar)}
            style={{ width: `${hasCycle ? cycle.progress : 0}%` }}
          />
        </div>
        <span
          className={cn(
            'shrink-0 font-mono text-[10px] leading-none tabular-nums',
            urgent ? 'text-coral-400' : hasCycle ? 'text-slate-300' : 'text-slate-400',
          )}
          title={hasCycle ? 'Temps restant avant le changement de cycle' : 'Cycle indisponible'}
          role={hasCycle ? 'timer' : undefined}
          aria-label={hasCycle ? `Temps restant : ${countdownLabel(cycle.remainingMs)}` : 'Cycle indisponible'}
        >
          {hasCycle ? countdownLabel(cycle.remainingMs) : '—'}
        </span>
      </div>
      {wide && cycle.detail && !compact && (
        <p className="relative mt-1.5 truncate text-[10px] leading-tight text-slate-400" title={cycle.detail}>
          {cycle.detail}
        </p>
      )}
    </div>
  );
}

function CyclesSection({ cycles, compact }: { cycles: OverlayCycle[]; compact: boolean }) {
  return (
    <section aria-label="Cycles planétaires">
      <SectionTitle
        icon={<Orbit className="h-3.5 w-3.5" />}
        title="Cycles planétaires"
        aside={<span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-400">temps réel</span>}
      />
      <div className="grid grid-cols-2 gap-2">
        {cycles.map((cycle, index) => {
          const wide = cycles.length % 2 === 1 && index === cycles.length - 1;
          return <CycleTile key={cycle.key} cycle={cycle} compact={compact} wide={wide} />;
        })}
      </div>
    </section>
  );
}

function FissureRow({ fissure, compact, divided }: { fissure: OverlayFissure; compact: boolean; divided: boolean }) {
  const tone = TONE_STYLES[fissure.tone];
  return (
    <div className={cn('flex items-center gap-2 px-2.5', compact ? 'py-1.5' : 'py-2', divided && 'border-t border-white/[0.055]')}>
      <span
        className={cn(
          'inline-flex w-[56px] shrink-0 items-center justify-center rounded-md border px-1 py-1 text-[9px] font-semibold uppercase tracking-wide leading-none',
          tone.pill,
        )}
      >
        {fissure.tierLabel}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[11.5px] font-medium leading-tight text-slate-100">{fissure.mission}</span>
          {fissure.isHard && (
            <span title="Tranchant d’Acier" className="inline-flex shrink-0 items-center gap-0.5 text-[9px] font-semibold text-gold-300">
              <Swords className="h-3 w-3" aria-hidden="true" />
              <span className="sr-only">Tranchant d’Acier</span>
            </span>
          )}
          {fissure.isStorm && (
            <span className="shrink-0 rounded bg-coral-400/15 px-1 py-px text-[8px] font-semibold uppercase tracking-wider leading-none text-coral-400">
              Tempête
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-[10px] leading-tight text-slate-400">
          {fissure.node}
          {!compact && fissure.enemy ? ` · ${fissure.enemy}` : ''}
        </p>
      </div>
      <span
        className={cn(
          'shrink-0 font-mono text-[10.5px] leading-none tabular-nums',
          fissure.urgent ? 'text-coral-400' : 'text-slate-300',
        )}
        title="Temps restant avant la fermeture"
        role="timer"
        aria-label={`Temps restant : ${countdownLabel(fissure.remainingMs)}`}
      >
        {countdownLabel(fissure.remainingMs)}
      </span>
    </div>
  );
}

function FissuresSection({ fissures, compact }: { fissures: OverlayFissure[]; compact: boolean }) {
  const limit = compact ? 3 : 4;
  const visible = fissures.slice(0, limit);
  const hidden = fissures.length - visible.length;

  return (
    <section aria-label="Fissures du Néant">
      <SectionTitle
        icon={<Layers className="h-3.5 w-3.5" />}
        title="Fissures du Néant"
        aside={
          <span className="rounded-md border border-ice-400/20 bg-ice-400/[0.08] px-1.5 py-0.5 font-mono text-[9px] leading-none text-ice-300">
            {fissures.length} active{fissures.length > 1 ? 's' : ''}
          </span>
        }
      />
      <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-black/25">
        {visible.length === 0 ? (
          <p className="px-3 py-3.5 text-center text-[11px] text-slate-400">Aucune fissure active pour le moment.</p>
        ) : (
          visible.map((fissure, index) => (
            <FissureRow key={fissure.id} fissure={fissure} compact={compact} divided={index > 0} />
          ))
        )}
      </div>
      {hidden > 0 && (
        <p className="mt-1.5 px-1 text-[10px] leading-tight text-slate-400">
          + {hidden} autre{hidden > 1 ? 's' : ''} fissure{hidden > 1 ? 's' : ''} active{hidden > 1 ? 's' : ''} dans TennoAtlas
        </p>
      )}
    </section>
  );
}

function TraderRow({ trader }: { trader: OverlayTrader }) {
  const tone = TONE_STYLES[trader.tone];
  const Icon = trader.key === 'varzia' ? Ticket : Gem;
  return (
    <div className={cn('flex items-center gap-2.5 rounded-xl border bg-white/[0.028] px-2.5 py-2', tone.border)}>
      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', tone.icon)}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[11.5px] font-medium leading-tight text-slate-100">{trader.name}</span>
          <span className={cn('shrink-0 rounded-full border px-1.5 py-0.5 text-[8.5px] font-semibold leading-none', tone.pill)}>
            {trader.statusLabel}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[10px] leading-tight text-slate-400">{trader.location}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[8px] font-semibold uppercase tracking-[0.12em] leading-none text-slate-400">
          {trader.status === 'active' ? 'Repart dans' : 'Arrive dans'}
        </p>
        <p
          className={cn('mt-1 font-mono text-[10.5px] leading-none tabular-nums', tone.text)}
          role="timer"
          aria-label={`${trader.status === 'active' ? 'Repart dans' : 'Arrive dans'} ${countdownLabel(trader.remainingMs)}`}
        >
          {countdownLabel(trader.remainingMs)}
        </p>
      </div>
    </div>
  );
}

function TradersSection({ traders }: { traders: OverlayTrader[] }) {
  return (
    <section aria-label="Voyageurs">
      <SectionTitle icon={<Pin className="h-3.5 w-3.5" />} title="Voyageurs" />
      {traders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/[0.08] bg-white/[0.018] px-3 py-2.5 text-center text-[10.5px] text-slate-400">
          Aucun voyageur en visite ou en approche.
        </p>
      ) : (
        <div className="space-y-1.5">
          {traders.map((trader) => (
            <TraderRow key={trader.key} trader={trader} />
          ))}
        </div>
      )}
    </section>
  );
}

function OverlaySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement du monde en direct">
      <div>
        <Skeleton className="mb-2 h-2.5 w-32" />
        <div className="grid grid-cols-2 gap-2">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-[58px] rounded-xl" />
          ))}
          <Skeleton className="col-span-2 h-[54px] rounded-xl" />
        </div>
      </div>
      <div>
        <Skeleton className="mb-2 h-2.5 w-28" />
        <div className="space-y-1.5">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-[46px] rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

function OverlayUnavailable({ message, onRetry, retrying }: { message: string; onRetry: () => void; retrying: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-coral-400/20 bg-coral-400/[0.05] px-4 py-9 text-center" role="alert">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-coral-400/25 bg-coral-400/10 text-coral-400">
        <WifiOff className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-3 font-display text-sm font-semibold text-slate-100">Monde en direct indisponible</p>
      <p className="mt-1 line-clamp-3 max-w-[270px] text-[11px] leading-relaxed text-slate-400">{message}</p>
      <Button
        size="sm"
        variant="secondary"
        className="mt-3.5"
        loading={retrying}
        icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        onClick={onRetry}
      >
        Réessayer
      </Button>
    </div>
  );
}

export function OverlayApp() {
  const desktop = isDesktop();
  const overlay = useAppStore((state) => state.overlay);
  const setOverlayPreferences = useAppStore((state) => state.setOverlayPreferences);
  const platform = useAppStore((state) => state.platform);
  const language = useAppStore((state) => state.language);
  const { data, isLoading, isFetching, error, refetch, lastUpdated } = useWorldstate();
  const now = useNow(1000);
  const [actionError, setActionError] = useState<string | null>(null);

  const clickThrough = overlay.clickThrough;
  const compact = overlay.compact;
  const alpha = clamp(overlay.opacity, 0.5, 1);

  // Applique le clic à travers à la fenêtre native, y compris quand la superposition est encore masquée.
  // En cas d'échec à l'activation, la préférence est annulée pour rester cohérente avec la fenêtre.
  useEffect(() => {
    if (!desktop) return;
    void setOverlayClickThrough(clickThrough).catch((cause: unknown) => {
      setActionError(safeErrorMessage(cause));
      if (clickThrough) setOverlayPreferences({ clickThrough: false });
    });
  }, [clickThrough, desktop, setOverlayPreferences]);

  // Alt+F4 ou fermeture demandée sur la superposition : on la masque au lieu de la détruire.
  useEffect(() => {
    if (!desktop) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) =>
        getCurrentWindow().onCloseRequested((event) => {
          event.preventDefault();
          void hideOverlay().catch((cause: unknown) => setActionError(safeErrorMessage(cause)));
        }),
      )
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [desktop]);

  const frameStyle: CSSProperties = {
    background: [
      'radial-gradient(120% 70% at 100% 0%, rgba(103, 214, 255, 0.10), transparent 55%)',
      'radial-gradient(100% 60% at 0% 100%, rgba(229, 183, 108, 0.08), transparent 55%)',
      `linear-gradient(155deg, rgba(16, 29, 52, ${Math.min(1, alpha + 0.06).toFixed(3)}) 0%, rgba(8, 15, 29, ${alpha.toFixed(3)}) 52%, rgba(4, 9, 17, ${alpha.toFixed(3)}) 100%)`,
    ].join(', '),
  };

  const cycles = buildOverlayCycles(data, now);
  const fissures = getOverlayFissures(data, now);
  const traders = getOverlayTraders(data, now);
  const allSectionsHidden = !overlay.showCycles && !overlay.showFissures && !overlay.showTrader;
  const statusLabel = error ? (data ? 'Partiel' : 'Hors ligne') : isLoading && !data ? 'Connexion' : 'Direct';
  const statusClass =
    statusLabel === 'Direct'
      ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
      : statusLabel === 'Connexion'
        ? 'border-ice-400/25 bg-ice-400/10 text-ice-300'
        : 'border-amber-400/25 bg-amber-400/10 text-amber-300';
  const syncLabel = overlaySyncLabel(lastUpdated, now, isFetching, Boolean(error));
  const errorMessage = error?.message
    ? error.message.length > 190
      ? `${error.message.slice(0, 187)}…`
      : error.message
    : 'Le service WarframeStatus ne répond pas pour le moment.';

  const handleHide = () => {
    setActionError(null);
    void hideOverlay().catch((cause: unknown) => setActionError(safeErrorMessage(cause)));
  };

  const handleRefresh = () => {
    setActionError(null);
    refetch();
  };

  return (
    <div className={cn('overlay-root', desktop ? 'is-desktop' : 'is-browser')}>
      <div className="overlay-frame" style={frameStyle}>
        <div
          className="pointer-events-none absolute inset-x-10 top-0 z-10 h-px bg-gradient-to-r from-transparent via-gold-300/70 to-transparent"
          aria-hidden="true"
        />

        <header
          data-tauri-drag-region
          className="overlay-drag relative flex shrink-0 items-center gap-2 border-b border-white/[0.07] px-3.5 pb-3 pt-3"
          title={desktop ? 'Glisser pour déplacer la superposition' : undefined}
        >
          <div className="pointer-events-none flex min-w-0 flex-1 items-center gap-2.5">
            <Emblem className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="whitespace-nowrap font-display text-[15px] font-semibold leading-none tracking-tight text-white">
                  Tenno<span className="text-gradient-gold">Atlas</span>
                </span>
                <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-medium leading-none', statusClass)}>
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full bg-current',
                      statusLabel === 'Direct' && 'animate-pulse',
                      statusLabel === 'Hors ligne' && 'bg-coral-400',
                    )}
                    aria-hidden="true"
                  />
                  {statusLabel}
                </span>
              </div>
              {!compact && (
                <p className="mt-1 truncate text-[10px] leading-none text-slate-400">
                  Superposition · {OVERLAY_PLATFORM_LABELS[platform] ?? platform} · {language === 'fr' ? 'Français' : 'English'}
                </p>
              )}
            </div>
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-1">
            <button
              type="button"
              className={cn(
                CONTROL_BUTTON,
                clickThrough && desktop && 'border-gold-400/35 bg-gold-400/15 text-gold-300 hover:border-gold-400/50 hover:bg-gold-400/20 hover:text-gold-200',
              )}
              onClick={() => {
                setActionError(null);
                setOverlayPreferences({ clickThrough: !clickThrough });
              }}
              disabled={!desktop}
              aria-pressed={clickThrough}
              aria-label={clickThrough ? 'Désactiver le clic à travers' : 'Activer le clic à travers'}
              title={
                desktop
                  ? clickThrough
                    ? 'Clic à travers actif — Ctrl+Maj+O pour masquer, puis désactivez-le dans Paramètres'
                    : 'Activer le clic à travers (la souris passera à travers le panneau)'
                  : 'Clic à travers disponible dans l’application de bureau'
              }
            >
              {clickThrough ? <LockOpen className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
            <button
              type="button"
              className={CONTROL_BUTTON}
              onClick={handleRefresh}
              disabled={isFetching}
              aria-label="Actualiser les données en direct"
              title="Actualiser les données"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={cn(CONTROL_BUTTON, 'hover:border-coral-400/35 hover:bg-coral-400/15 hover:text-coral-400')}
              onClick={handleHide}
              aria-label="Fermer la superposition"
              title={desktop ? 'Masquer la superposition (Ctrl+Maj+O)' : 'Fermer la fenêtre d’aperçu'}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="overlay-content scroll-thin px-3.5 py-3">
          {clickThrough && desktop && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-gold-400/25 bg-gold-400/[0.08] px-2.5 py-2 text-[10px] leading-snug text-gold-200">
              <LockOpen className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Clic à travers actif : la souris traverse le panneau. Appuyez sur <span className="kbd !text-[9px]">Ctrl+Maj+O</span> pour le masquer, puis désactivez l’option dans Paramètres.
              </span>
            </div>
          )}

          {actionError && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-coral-400/25 bg-coral-400/[0.08] px-2.5 py-2 text-[10px] leading-snug text-coral-400" role="alert">
              <span className="min-w-0 truncate">{actionError}</span>
              <button type="button" onClick={() => setActionError(null)} className="shrink-0 text-[10px] font-medium underline underline-offset-2">
                OK
              </button>
            </div>
          )}

          {isLoading && !data ? (
            <OverlaySkeleton />
          ) : !data ? (
            <OverlayUnavailable message={errorMessage} onRetry={handleRefresh} retrying={isFetching} />
          ) : (
            <div className={cn('space-y-3.5', compact && 'space-y-2.5')}>
              {error && (
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="flex w-full items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-2.5 py-2 text-left text-[10px] leading-snug text-amber-300 transition-colors hover:bg-amber-400/[0.1]"
                >
                  <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">Mise à jour impossible : dernières données connues affichées.</span>
                  <span className="shrink-0 font-medium underline underline-offset-2">Réessayer</span>
                </button>
              )}

              {allSectionsHidden ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-10 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-slate-400">
                    <Layers className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 font-display text-sm font-semibold text-slate-100">Superposition vide</p>
                  <p className="mt-1 max-w-[250px] text-[11px] leading-relaxed text-slate-400">
                    Toutes les sections sont masquées. Activez les cycles, les fissures ou les voyageurs dans Paramètres → Superposition.
                  </p>
                </div>
              ) : (
                <>
                  {overlay.showCycles && <CyclesSection cycles={cycles} compact={compact} />}
                  {overlay.showFissures && <FissuresSection fissures={fissures} compact={compact} />}
                  {overlay.showTrader && <TradersSection traders={traders} />}
                </>
              )}
            </div>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-white/[0.07] px-3.5 py-2 text-[9.5px] leading-none text-slate-400">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                error ? 'bg-amber-400' : isFetching ? 'animate-pulse bg-ice-400' : 'bg-mint-400',
              )}
              aria-hidden="true"
            />
            <span className="truncate">{syncLabel}</span>
          </span>
          {desktop ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Raccourci global pour afficher ou masquer la superposition">
              <span className="kbd !min-w-0 !px-1 !py-0.5 !text-[8.5px]">Ctrl+Maj+O</span>
            </span>
          ) : (
            <span className="shrink-0 whitespace-nowrap text-[9px] text-slate-400">Aperçu navigateur</span>
          )}
        </footer>
      </div>
    </div>
  );
}

export default OverlayApp;
