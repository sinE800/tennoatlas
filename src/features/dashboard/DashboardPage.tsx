import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Backpack,
  Bell,
  ChevronRight,
  Eye,
  Gem,
  Hammer,
  MonitorUp,
  Orbit,
  PackageCheck,
  Radar,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Store,
  Swords,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { Worldstate } from '@/lib/types';
import { useWorldstate } from '@/features/worldstate/useWorldstate';
import { MarketWatchCompact } from '@/features/market/MarketWatchCompact';
import { useNow } from '@/hooks/useNow';
import { toggleOverlay } from '@/lib/desktop';
import { cn, formatClock, formatNumber, formatRelative, msUntil, safeErrorMessage } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SectionHeading,
  Skeleton,
} from '@/components/ui';
import {
  CYCLE_ORDER,
  activeFissures,
  buildPriorities,
  cycleProgress,
  fissureTierTone,
  resolveCycle,
  translateEnemy,
  translateMissionType,
  type CycleDisplay,
  type DashboardTone,
  type PriorityItem,
} from './dashboardModel';

/* ------------------------------------------------------------------ */
/* Styles par tonalité (littéraux complets pour l'analyse Tailwind)    */
/* ------------------------------------------------------------------ */

const TONE_CHIP: Record<DashboardTone, string> = {
  gold: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
  ice: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
  violet: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  mint: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  coral: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
  amber: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  neutral: 'border-white/10 bg-white/[0.05] text-slate-300',
};

const TONE_BAR: Record<DashboardTone, string> = {
  gold: 'from-gold-500 to-gold-300',
  ice: 'from-ice-500 to-ice-300',
  violet: 'from-violet-500 to-violet-300',
  mint: 'from-mint-500 to-mint-300',
  coral: 'from-coral-500 to-coral-400',
  amber: 'from-amber-500 to-amber-300',
  neutral: 'from-slate-600 to-slate-400',
};

const TONE_DOT: Record<DashboardTone, string> = {
  gold: 'bg-gold-400',
  ice: 'bg-ice-400',
  violet: 'bg-violet-400',
  mint: 'bg-mint-400',
  coral: 'bg-coral-400',
  amber: 'bg-amber-400',
  neutral: 'bg-slate-500',
};

const TONE_GLOW: Record<DashboardTone, string> = {
  gold: 'bg-gold-400/20',
  ice: 'bg-ice-400/20',
  violet: 'bg-violet-400/20',
  mint: 'bg-mint-400/20',
  coral: 'bg-coral-400/20',
  amber: 'bg-amber-400/20',
  neutral: 'bg-slate-400/10',
};

type LiveStateKey = 'live' | 'syncing' | 'stale' | 'connecting' | 'offline';

const LIVE_BADGE: Record<LiveStateKey, { label: string; dot: string; text: string; pulse: boolean }> = {
  live: { label: 'Données en direct', dot: 'bg-mint-400', text: 'text-mint-300', pulse: true },
  syncing: { label: 'Synchronisation…', dot: 'bg-gold-400', text: 'text-gold-200', pulse: true },
  stale: { label: 'Données en cache', dot: 'bg-amber-400', text: 'text-amber-300', pulse: false },
  connecting: { label: 'Connexion aux serveurs…', dot: 'bg-ice-400', text: 'text-ice-300', pulse: true },
  offline: { label: 'Mode hors ligne', dot: 'bg-coral-400', text: 'text-coral-400', pulse: false },
};

function getLiveState(hasData: boolean, hasError: boolean, isFetching: boolean): LiveStateKey {
  if (!hasData) return hasError ? 'offline' : 'connecting';
  if (hasError) return 'stale';
  return isFetching ? 'syncing' : 'live';
}

/* ------------------------------------------------------------------ */
/* Emblème décoratif (SVG + animations CSS discrètes)                  */
/* ------------------------------------------------------------------ */

function HeroEmblem() {
  return (
    <div
      className="pointer-events-none absolute inset-y-0 right-0 z-0 hidden w-[46%] items-center justify-center lg:flex"
      aria-hidden="true"
    >
      <div className="absolute h-56 w-56 rounded-full bg-gold-400/[0.13] blur-3xl" />
      <div className="absolute right-10 top-10 h-28 w-28 rounded-full bg-ice-400/[0.09] blur-2xl" />

      <svg viewBox="0 0 380 320" className="relative h-full w-full p-4 xl:p-6" fill="none" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="ts-gold" x1="120" y1="80" x2="260" y2="250" gradientUnits="userSpaceOnUse">
            <stop stopColor="#f7e3bd" />
            <stop offset="0.5" stopColor="#e5b76c" />
            <stop offset="1" stopColor="#a97733" />
          </linearGradient>
          <linearGradient id="ts-ice" x1="150" y1="120" x2="230" y2="215" gradientUnits="userSpaceOnUse">
            <stop stopColor="#a5e8ff" />
            <stop offset="1" stopColor="#35b7ee" />
          </linearGradient>
          <radialGradient id="ts-core" cx="0.5" cy="0.45" r="0.6">
            <stop stopColor="#e5b76c" stopOpacity="0.26" />
            <stop offset="1" stopColor="#e5b76c" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="190" cy="160" r="120" fill="url(#ts-core)" />

        {/* Orbites */}
        <g stroke="url(#ts-gold)" strokeWidth="1" opacity="0.5">
          <circle cx="190" cy="160" r="122" />
          <circle cx="190" cy="160" r="104" strokeDasharray="1 8" opacity="0.8" />
        </g>
        <g stroke="#67d6ff" strokeWidth="0.8" opacity="0.24">
          <ellipse cx="190" cy="160" rx="150" ry="50" transform="rotate(-24 190 160)" />
          <ellipse cx="190" cy="160" rx="150" ry="50" transform="rotate(36 190 160)" />
        </g>
        <g stroke="url(#ts-gold)" strokeWidth="0.9" opacity="0.45">
          <path d="M190 22v22M190 276v22M52 160H28M352 160h-24" />
          <circle cx="190" cy="160" r="136" strokeDasharray="42 54 8 28" opacity="0.55" />
          <line x1="190" y1="12" x2="190" y2="308" strokeDasharray="2 10" opacity="0.2" />
        </g>

        {/* Arc animé */}
        <g className="origin-center animate-spin-slow [transform-box:fill-box]">
          <circle
            cx="190"
            cy="160"
            r="122"
            stroke="url(#ts-gold)"
            strokeWidth="1.6"
            strokeDasharray="110 656"
            strokeLinecap="round"
            opacity="0.9"
          />
        </g>

        {/* Points orbitaux */}
        <circle cx="190" cy="38" r="3.5" fill="#f7e3bd" />
        <circle cx="56" cy="198" r="2.5" fill="#67d6ff" opacity="0.9" />
        <circle cx="322" cy="112" r="2" fill="#e5b76c" opacity="0.9" />

        {/* Lentille centrale */}
        <path
          d="M190 82C219 105 240 131 240 160C240 194 218 219 190 234C162 219 140 194 140 160C140 131 161 105 190 82Z"
          fill="#08101d"
          fillOpacity="0.74"
          stroke="url(#ts-gold)"
          strokeWidth="2"
        />
        <path
          d="M190 107C208 120 220 137 220 158C220 180 208 198 190 208C172 198 160 180 160 158C160 137 172 120 190 107Z"
          fill="#67d6ff"
          fillOpacity="0.1"
          stroke="url(#ts-ice)"
          strokeWidth="1.6"
        />
        <path d="M190 126L200 158L190 190L180 158L190 126Z" fill="url(#ts-gold)" fillOpacity="0.92" />
        <circle cx="190" cy="160" r="4.2" fill="#08101d" stroke="#f7e3bd" strokeWidth="1.5" />
        <path d="M190 82V58M140 160H112M240 160H268" stroke="url(#ts-gold)" strokeWidth="1" opacity="0.5" />
      </svg>

      <div className="absolute bottom-5 right-5 rounded-xl border border-white/10 bg-abyss-950/65 px-3 py-2 backdrop-blur-md xl:bottom-7 xl:right-8">
        <p className="label-caps text-[9px]">Secteur</p>
        <p className="mt-1 font-display text-xs font-medium text-gold-200">Système Origine</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tuile de progression locale                                         */
/* ------------------------------------------------------------------ */

interface ProgressTileProps {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  tone: DashboardTone;
}

function ProgressTile({ label, value, hint, icon: Icon, tone }: ProgressTileProps) {
  return (
    <div className="panel-soft group relative h-full overflow-hidden p-4 transition-colors duration-200 hover:border-white/10 hover:bg-white/[0.045]">
      <div
        className={cn(
          'pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-60 blur-2xl transition-opacity duration-300 group-hover:opacity-90',
          TONE_GLOW[tone],
        )}
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-caps">{label}</p>
          <p className="mt-2 font-display text-2xl font-semibold leading-none tracking-tight text-slate-50">
            {formatNumber(value)}
          </p>
          <p className="mt-2 text-[11px] leading-snug text-slate-500">{hint}</p>
        </div>
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', TONE_CHIP[tone])}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cycles                                                              */
/* ------------------------------------------------------------------ */

function CycleCell({ display, now }: { display: CycleDisplay; now: number }) {
  const { cycle, tone, icon: Icon } = display;
  const remaining = msUntil(cycle?.expiry, now);
  const hasExpiry = Boolean(cycle?.expiry);
  const progress = cycleProgress(cycle, now);
  const clock = hasExpiry ? formatClock(remaining) : '—';

  return (
    <div
      className="group relative bg-abyss-900/70 p-4 transition-colors duration-200 hover:bg-abyss-800/55"
      role="group"
      aria-label={`${display.title} : ${display.stateLabel}${hasExpiry ? `, bascule dans ${clock}` : ''}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', TONE_CHIP[tone])}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold leading-none',
            TONE_CHIP[tone],
          )}
        >
          <span className={cn('h-1.5 w-1.5 rounded-full', TONE_DOT[tone])} aria-hidden="true" />
          {display.stateLabel}
        </span>
      </div>

      <p className="mt-3.5 font-display text-[13px] font-medium leading-snug text-slate-100">{display.title}</p>
      <p className="mt-1 font-mono text-lg font-medium tabular-nums tracking-tight text-slate-50">{clock}</p>

      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
        <div
          className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-linear', TONE_BAR[tone])}
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="mt-2 text-[10px] text-slate-500">{hasExpiry ? 'avant bascule' : 'données indisponibles'}</p>
    </div>
  );
}

function CyclesPanel({ now, worldstate }: { now: number; worldstate: Worldstate }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="grid grid-cols-2 gap-px bg-white/[0.06] sm:grid-cols-3 2xl:grid-cols-6">
        {CYCLE_ORDER.map((key) => (
          <CycleCell key={key} display={resolveCycle(key, worldstate)} now={now} />
        ))}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Priorités du jour                                                   */
/* ------------------------------------------------------------------ */

function PriorityRow({ item, now }: { item: PriorityItem; now: number }) {
  const Icon = item.icon;
  const remaining = item.expiresAt ? msUntil(item.expiresAt, now) : null;
  const clock = remaining !== null && remaining > 0 ? formatClock(remaining) : null;
  const urgent = remaining !== null && remaining > 0 && remaining < 15 * 60_000;

  return (
    <li>
      <a
        href="#/world"
        className="group flex items-center gap-3 rounded-xl px-3 py-3 transition-colors duration-150 hover:bg-white/[0.04]"
      >
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', TONE_CHIP[item.tone])}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-medium text-slate-100">{item.title}</span>
            {item.badge && (
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] leading-none text-slate-400">
                {item.badge}
              </span>
            )}
          </span>
          <span className="mt-1 block truncate text-xs text-slate-400" title={item.subtitle}>
            {item.subtitle}
          </span>
        </span>

        <span className="shrink-0 text-right">
          {clock ? (
            <>
              <span
                className={cn(
                  'block font-mono text-[13px] font-medium tabular-nums',
                  urgent ? 'text-coral-400' : 'text-slate-100',
                )}
              >
                {clock}
              </span>
              <span className="mt-0.5 block text-[10px] text-slate-500">{item.countdownLabel ?? 'Temps restant'}</span>
            </>
          ) : (
            <Badge tone={item.tone}>{item.statusLabel ?? 'Actif'}</Badge>
          )}
        </span>

        <ChevronRight
          className="hidden h-4 w-4 shrink-0 text-slate-600 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-gold-300 sm:block"
          aria-hidden="true"
        />
      </a>
    </li>
  );
}

function PrioritiesPanel({
  priorities,
  now,
  className,
}: {
  priorities: PriorityItem[];
  now: number;
  className?: string;
}) {
  return (
    <Card className={cn('flex h-full flex-col p-0', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
        <div>
          <p className="label-caps mb-1.5">À ne pas manquer</p>
          <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Priorités du jour</h3>
        </div>
        {priorities.length > 0 && (
          <Badge tone="gold" dot>
            {priorities.length} en cours
          </Badge>
        )}
      </div>
      <div className="hairline mx-5" aria-hidden="true" />

      {priorities.length === 0 ? (
        <EmptyState
          compact
          className="m-5 flex-1 border-0 bg-transparent py-8"
          icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
          title="Aucune priorité active"
          description="Sorties, chasses Archon et marchands sont au repos. Revenez après le prochain reset."
        />
      ) : (
        <ul className="flex-1 space-y-0.5 px-2 py-2.5">
          {priorities.map((item) => (
            <PriorityRow key={item.id} item={item} now={now} />
          ))}
        </ul>
      )}

      <div className="mt-auto border-t border-white/[0.06] px-5 py-3">
        <a
          href="#/world"
          className="group inline-flex items-center gap-1.5 text-xs font-medium text-ice-300 transition-colors hover:text-ice-200"
        >
          Tout voir dans Monde
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </a>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Fissures imminentes                                                 */
/* ------------------------------------------------------------------ */

function FissuresPanel({
  fissures,
  now,
  className,
}: {
  fissures: ReturnType<typeof activeFissures>;
  now: number;
  className?: string;
}) {
  const upcoming = fissures.slice(0, 4);

  return (
    <Card className={cn('flex h-full flex-col p-0', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
        <div>
          <p className="label-caps mb-1.5">Fissures du Néant</p>
          <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Prochaines fermetures</h3>
        </div>
        {fissures.length > 0 ? (
          <Badge tone="gold" dot>
            {fissures.length} active{fissures.length > 1 ? 's' : ''}
          </Badge>
        ) : (
          <Badge tone="neutral">Aucune</Badge>
        )}
      </div>
      <div className="hairline mx-5" aria-hidden="true" />

      {upcoming.length === 0 ? (
        <EmptyState
          compact
          className="m-5 flex-1 border-0 bg-transparent py-8"
          icon={<Radar className="h-5 w-5" aria-hidden="true" />}
          title="Le Néant est calme"
          description="Aucune fissure ouverte pour le moment. Elles réapparaissent régulièrement."
        />
      ) : (
        <ul className="flex-1 space-y-0.5 px-2 py-2.5">
          {upcoming.map((fissure) => {
            const remaining = msUntil(fissure.expiry, now);
            const urgent = remaining > 0 && remaining < 5 * 60_000;
            const tone = fissureTierTone(fissure.tier);
            const enemy = translateEnemy(fissure.enemy);

            return (
              <li key={fissure.id}>
                <a
                  href="#/fissures"
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-white/[0.04]"
                >
                  <span
                    className={cn('h-10 w-1 shrink-0 rounded-full bg-gradient-to-b', TONE_BAR[tone])}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={tone} className="px-1.5 py-0.5 text-[9px] uppercase tracking-wider">
                        {fissure.tier}
                      </Badge>
                      <span className="truncate text-sm font-medium text-slate-100">
                        {translateMissionType(fissure.missionType)}
                      </span>
                      {fissure.isHard && (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border border-gold-400/20 bg-gold-400/[0.08] px-1.5 py-0.5 text-[9px] font-medium leading-none text-gold-300"
                          title="Voie de l’Acier"
                        >
                          <Swords className="h-2.5 w-2.5" aria-hidden="true" />
                          Acier
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-400" title={`${fissure.node}${enemy ? ` · ${enemy}` : ''}`}>
                      {fissure.node}
                      {enemy ? ` · ${enemy}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span
                      className={cn(
                        'block font-mono text-xs font-medium tabular-nums',
                        urgent ? 'text-coral-400' : 'text-slate-200',
                      )}
                    >
                      {formatClock(remaining)}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">restant</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-auto border-t border-white/[0.06] px-5 py-3">
        <a
          href="#/fissures"
          className="group inline-flex items-center gap-1.5 text-xs font-medium text-gold-300 transition-colors hover:text-gold-200"
        >
          Toutes les fissures
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </a>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Accès rapides                                                       */
/* ------------------------------------------------------------------ */

interface QuickLink {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tone: DashboardTone;
}

const QUICK_LINKS: readonly QuickLink[] = [
  {
    href: '#/inventory',
    title: 'Inventaire',
    description: 'Équipement, ressources et reliques',
    icon: Backpack,
    tone: 'mint',
  },
  {
    href: '#/foundry',
    title: 'Forge',
    description: 'Ce qu’il manque et fabrications en cours',
    icon: Hammer,
    tone: 'coral',
  },
  {
    href: '#/progress',
    title: 'Progression',
    description: 'Rang de maîtrise et statistiques',
    icon: TrendingUp,
    tone: 'amber',
  },
  {
    href: '#/world',
    title: 'Monde',
    description: 'Cycles, sorties, Baro et événements',
    icon: Orbit,
    tone: 'ice',
  },
  {
    href: '#/fissures',
    title: 'Fissures',
    description: 'Toutes les failles actives, triées par urgence',
    icon: Radar,
    tone: 'gold',
  },
  {
    href: '#/market',
    title: 'Marché',
    description: 'Prix, ordres en ligne et veille',
    icon: Store,
    tone: 'mint',
  },
  {
    href: '#/arsenal',
    title: 'Arsenal',
    description: 'Warframes, armes et maîtrise locale',
    icon: Swords,
    tone: 'violet',
  },
  {
    href: '#/relics',
    title: 'Reliques',
    description: 'Import AlecaFrame et valeur en ducats',
    icon: Gem,
    tone: 'amber',
  },
];

function QuickAccessPanel() {
  return (
    <Card className="flex h-full flex-col p-0">
      <div className="px-5 pb-4 pt-5">
        <p className="label-caps mb-1.5">Navigation</p>
        <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Accès rapides</h3>
      </div>
      <div className="hairline mx-5" aria-hidden="true" />
      <nav aria-label="Accès rapides" className="flex-1 p-2">
        {QUICK_LINKS.map((link) => {
          const Icon = link.icon;
          return (
            <a
              key={link.href}
              href={link.href}
              className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-white/[0.04]"
            >
              <span
                className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', TONE_CHIP[link.tone])}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-100">{link.title}</span>
                <span className="mt-0.5 block truncate text-[11px] text-slate-500">{link.description}</span>
              </span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-slate-600 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-gold-300"
                aria-hidden="true"
              />
            </a>
          );
        })}
      </nav>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Squelette des sections en direct                                    */
/* ------------------------------------------------------------------ */

function LiveSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <span className="sr-only">Chargement des données du monde en direct…</span>

      <div className="space-y-3" aria-hidden="true">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-5 w-52" />
          </div>
        </div>
        <Card className="overflow-hidden p-0">
          <div className="grid grid-cols-2 gap-px bg-white/[0.06] sm:grid-cols-3 2xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="bg-abyss-900/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Skeleton className="h-9 w-9 rounded-xl" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                <Skeleton className="mt-4 h-3.5 w-24" />
                <Skeleton className="mt-2 h-5 w-16" />
                <Skeleton className="mt-4 h-1 w-full rounded-full" />
                <Skeleton className="mt-2 h-2.5 w-16" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12" aria-hidden="true">
        {[0, 1].map((panel) => (
          <Card key={panel} className={cn('space-y-2 p-5', panel === 0 ? 'lg:col-span-7' : 'lg:col-span-5')}>
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-5 w-44" />
            <div className="pt-3">
              {Array.from({ length: 4 }).map((_, row) => (
                <div key={row} className="flex items-center gap-3 py-3">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-44" />
                  </div>
                  <Skeleton className="h-4 w-14" />
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const now = useNow(1_000);
  const { data, isLoading, isFetching, error, refetch, lastUpdated } = useWorldstate();

  const displayName = useAppStore((state) => state.displayName);
  const masteredCount = useAppStore((state) => state.mastered.length);
  const ownedCount = useAppStore((state) => state.owned.length);
  const trackedCount = useAppStore((state) => state.tracked.length);
  const favoritesCount = useAppStore((state) => state.favorites.length);

  const [overlayBusy, setOverlayBusy] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);

  async function handleOverlay() {
    setOverlayBusy(true);
    setOverlayError(null);
    try {
      await toggleOverlay();
    } catch (cause) {
      setOverlayError(
        `Impossible d’ouvrir la superposition pour le moment. ${safeErrorMessage(cause)}`,
      );
    } finally {
      setOverlayBusy(false);
    }
  }

  const liveState = LIVE_BADGE[getLiveState(Boolean(data), Boolean(error), isFetching)];
  const hour = new Date(now).getHours();
  const greeting = hour >= 6 && hour < 18 ? 'Bonjour' : 'Bonsoir';

  const priorities = data ? buildPriorities(data, now) : [];
  const fissures = data ? activeFissures(data, now) : [];

  const updatedLabel =
    lastUpdated > 0
      ? formatRelative(new Date(lastUpdated).toISOString(), now)
      : data?.timestamp
        ? formatRelative(data.timestamp, now)
        : null;

  return (
    <div className="space-y-6">
      {/* Héro */}
      <section className="panel relative overflow-hidden animate-rise" aria-labelledby="dashboard-greeting">
        <div
          className="pointer-events-none absolute inset-0 bg-grid-faint opacity-35 [mask-image:linear-gradient(100deg,transparent_10%,black_65%,transparent)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-gold-400/[0.14] blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-ice-500/[0.10] blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-300/50 to-transparent"
          aria-hidden="true"
        />

        <HeroEmblem />

        <div className="relative z-10 p-6 sm:p-8 lg:min-h-[340px] lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-6 bg-gold-400/70" aria-hidden="true" />
              <span className="label-caps text-gold-300/80">Pont de commandement</span>
            </div>
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-abyss-950/55 px-3 py-1.5 text-[11px] font-medium backdrop-blur-md"
            >
              <span
                className={cn('h-1.5 w-1.5 rounded-full', liveState.dot, liveState.pulse && 'animate-pulse')}
                aria-hidden="true"
              />
              <span className={liveState.text}>{liveState.label}</span>
            </span>
          </div>

          <div className="mt-6 lg:max-w-[56%]">
            <h2
              id="dashboard-greeting"
              className="font-display text-[2rem] font-semibold leading-[1.05] tracking-tight text-slate-50 sm:text-4xl xl:text-[2.75rem]"
            >
              {greeting},
              <br />
              <span className="text-gradient-gold">{displayName}</span>
            </h2>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300/90 sm:text-[15px]">
              Le monde en direct, les prix du marché et votre progression, réunis sur un seul pont.
              Gardez une longueur d’avance sur le Système Origine.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="lg"
                loading={overlayBusy}
                icon={<MonitorUp className="h-4 w-4" aria-hidden="true" />}
                onClick={handleOverlay}
              >
                Ouvrir la superposition
              </Button>
              <a
                href="#/market"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-5 text-sm font-medium text-slate-100 transition-all duration-150 hover:border-white/20 hover:bg-white/[0.09] active:scale-[0.98]"
              >
                <Store className="h-4 w-4 text-gold-300" aria-hidden="true" />
                Explorer le marché
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              </a>
            </div>

            {overlayError && (
              <p role="alert" className="mt-3 text-xs leading-relaxed text-coral-400">
                {overlayError}
              </p>
            )}

            <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
              <Shield className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
              API publiques uniquement · aucune lecture du jeu ni injection dans le processus Warframe.
            </p>
          </div>
        </div>
      </section>

      {/* Progression locale */}
      <section aria-labelledby="dashboard-progress-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <p className="label-caps mb-1">Sur cet appareil</p>
            <h2
              id="dashboard-progress-heading"
              className="font-display text-lg font-semibold tracking-tight text-slate-50"
            >
              Votre progression
            </h2>
          </div>
          <p className="text-[11px] text-slate-500">Suivi local · aucune donnée de compte requise</p>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <ProgressTile
            label="Maîtrisés"
            value={masteredCount}
            hint="Warframes & armes validés"
            icon={Swords}
            tone="gold"
          />
          <ProgressTile
            label="Possédés"
            value={ownedCount}
            hint="Collection dans l’arsenal"
            icon={PackageCheck}
            tone="ice"
          />
          <ProgressTile
            label="Veille marché"
            value={trackedCount}
            hint="Objets suivis en direct"
            icon={Eye}
            tone="violet"
          />
          <ProgressTile
            label="Favoris"
            value={favoritesCount}
            hint="Signets enregistrés"
            icon={Star}
            tone="mint"
          />
        </div>
      </section>

      {/* Monde en direct */}
      {data && error && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-2.5 text-xs text-amber-200"
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Dernières données connues affichées — la synchronisation avec WarframeStatus a échoué.
        </div>
      )}

      {!data && !error && <LiveSkeleton />}

      {!data && error && (
        <ErrorState
          title="Le monde en direct est injoignable"
          message={safeErrorMessage(error)}
          onRetry={() => refetch()}
        />
      )}

      {data && (
        <div className="space-y-5">
          {/* Cycles */}
          <section aria-label="Horloges du système" className="space-y-3">
            <SectionHeading
              eyebrow="En direct"
              title="Horloges du système"
              subtitle="Les cycles qui rythment vos farms, mis à jour chaque seconde."
              icon={<Orbit className="h-5 w-5" aria-hidden="true" />}
              action={
                <div className="flex items-center gap-1.5">
                  {updatedLabel && (
                    <span className="hidden text-[11px] text-slate-500 sm:inline">Mis à jour {updatedLabel}</span>
                  )}
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    aria-label="Rafraîchir les données du monde en direct"
                    title="Rafraîchir"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} aria-hidden="true" />
                  </Button>
                </div>
              }
            />
            <CyclesPanel now={now} worldstate={data} />
          </section>

          {/* Priorités + fissures */}
          <div className="grid gap-5 lg:grid-cols-12">
            <PrioritiesPanel priorities={priorities} now={now} className="lg:col-span-7" />
            <FissuresPanel fissures={fissures} now={now} className="lg:col-span-5" />
          </div>
        </div>
      )}

      {/* Veille marché + raccourcis */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MarketWatchCompact limit={4} className="h-full" />
        </div>
        <div className="lg:col-span-5">
          <QuickAccessPanel />
        </div>
      </div>

      {/* Note de bas de page discrète */}
      <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2 pb-1 text-center text-[11px] text-slate-600">
        <Bell className="h-3 w-3" aria-hidden="true" />
        Les chronos continuent de défiler en temps réel, même sans recharger la page.
      </p>
    </div>
  );
}
