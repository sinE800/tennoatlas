import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronRight,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  Swords,
  Timer,
  Wind,
  X,
} from 'lucide-react';
import type { Fissure } from '@/lib/types';
import {
  cn,
  copyToClipboard,
  formatClock,
  formatNumber,
  formatRelative,
  msUntil,
  safeErrorMessage,
} from '@/lib/utils';
import { useNow } from '@/hooks/useNow';
import { useWorldstate } from '@/features/worldstate/useWorldstate';
import { Button, EmptyState, ErrorState, Input, Skeleton } from '@/components/ui';
import { FissureCard } from './FissureCard';
import {
  ALL_TIERS,
  DEFAULT_FILTERS,
  buildRecruitmentMessage,
  collectTiers,
  computeSummary,
  computeTierCounts,
  filterFissures,
  getActiveFissures,
  getTierMeta,
  type FissureFilters,
} from './fissureModel';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

export default function FissuresPage() {
  const { data, isLoading, isFetching, error, refetch, lastUpdated } = useWorldstate();
  const now = useNow(1000);

  const [filters, setFilters] = useState<FissureFilters>({ ...DEFAULT_FILTERS });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const copyTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const fissures = useMemo(() => data?.fissures ?? [], [data]);
  const active = useMemo(() => getActiveFissures(fissures, now), [fissures, now]);
  const summary = useMemo(() => computeSummary(fissures, now), [fissures, now]);
  const visible = useMemo(() => filterFissures(fissures, filters, now), [fissures, filters, now]);
  const tierCounts = useMemo(() => computeTierCounts(fissures, filters, now), [fissures, filters, now]);

  const availableTiers = useMemo(() => collectTiers(active), [active]);
  const tierOptions = useMemo(
    () =>
      filters.tier !== ALL_TIERS && !availableTiers.includes(filters.tier)
        ? [...availableTiers, filters.tier]
        : availableTiers,
    [availableTiers, filters.tier],
  );

  const updateFilters = useCallback((patch: Partial<FissureFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS });
  }, []);

  const hasActiveFilters =
    filters.tier !== ALL_TIERS || filters.steelPath || filters.storm || filters.query.trim() !== '';

  const handleCopy = useCallback(async (fissure: Fissure) => {
    const ok = await copyToClipboard(buildRecruitmentMessage(fissure, Date.now()));

    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);

    if (!ok) {
      setToast({ message: 'Copie impossible. Sélectionnez le message manuellement.', tone: 'error' });
      toastTimer.current = window.setTimeout(() => setToast(null), 3200);
      return;
    }

    setCopiedId(fissure.id);
    setToast({ message: 'Annonce copiée dans le presse-papiers.', tone: 'success' });

    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      setCopiedId((current) => (current === fissure.id ? null : current));
    }, 2200);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const isInitialLoading = isLoading && !data;
  const hasFatalError = Boolean(error) && !data;
  const statsReady = Boolean(data);
  const lastSyncLabel =
    data && lastUpdated > 0 ? `Synchronisé ${formatRelative(new Date(lastUpdated).toISOString(), now)}` : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Bandeau d'aperçu */}
      <section className="panel relative overflow-hidden p-5 sm:p-6 lg:p-7" aria-labelledby="fissures-hero-title">
        <div className="pointer-events-none absolute inset-0 bg-grid-faint opacity-30" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 -top-28 h-72 w-72 rounded-full bg-ice-500/[0.13] blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -top-24 right-1/4 h-64 w-64 rounded-full bg-gold-500/[0.10] blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-400/45 to-transparent" aria-hidden="true" />

        <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] xl:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-ice-400/20 bg-ice-400/[0.07] px-2.5 py-1 text-[10px] font-semibold uppercase leading-none tracking-[0.16em] text-ice-300">
                <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ice-400 opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ice-400" />
                </span>
                Néant · Activité en direct
              </span>
              {lastSyncLabel && <span className="text-[11px] text-slate-400">{lastSyncLabel}</span>}
            </div>

            <h2
              id="fissures-hero-title"
              className="mt-4 font-display text-[26px] font-semibold leading-[1.08] tracking-tight text-slate-50 sm:text-[32px] xl:text-[30px] 2xl:text-[34px]"
            >
              Le Néant n’attend pas.
              <br />
              <span className="text-gradient-gold">Trouvez votre faille.</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
              Toutes les fissures actives, classées par fermeture imminente. Affinez par palier, Tranchant d’Acier
              ou Tempête, puis copiez votre annonce de recrutement en un clic.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                icon={
                  <RefreshCw
                    className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')}
                    aria-hidden="true"
                  />
                }
                onClick={() => {
                  refetch();
                }}
                disabled={isFetching || isInitialLoading}
              >
                {isFetching ? 'Actualisation…' : 'Actualiser'}
              </Button>
              <a
                href="#/world"
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-400 transition-colors hover:text-gold-300"
              >
                Voir tous les événements
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2" role="group" aria-label="Aperçu des fissures actives">
            <HeroStat
              icon={<Activity className="h-4 w-4" />}
              label="Actives"
              tone="ice"
              value={statsReady ? formatNumber(summary.active) : '—'}
              hint={
                statsReady
                  ? `${summary.active} ${summary.active > 1 ? 'fissures ouvertes' : 'fissure ouverte'}`
                  : 'Chargement…'
              }
            />
            <HeroStat
              icon={<Swords className="h-4 w-4" />}
              label="Tranchant d’Acier"
              tone="violet"
              value={statsReady ? formatNumber(summary.hard) : '—'}
              hint={
                statsReady
                  ? summary.hard > 0
                    ? 'Bonus Essence d’Acier'
                    : 'Aucune pour l’instant'
                  : 'Chargement…'
              }
            />
            <HeroStat
              icon={<Wind className="h-4 w-4" />}
              label="Tempêtes"
              tone="coral"
              value={statsReady ? formatNumber(summary.storm) : '—'}
              hint={
                statsReady
                  ? summary.storm > 0
                    ? 'Fissures Tempête actives'
                    : 'Aucune pour l’instant'
                  : 'Chargement…'
              }
            />
            <HeroStat
              icon={<Timer className="h-4 w-4" />}
              label="Prochaine fin"
              tone="gold"
              mono
              value={statsReady && summary.next ? formatClock(msUntil(summary.next.expiry, now)) : '—'}
              hint={
                statsReady && summary.next
                  ? `${summary.next.tier} · ${summary.next.node}`
                  : isInitialLoading
                    ? 'Chargement…'
                    : 'Aucune fissure active'
              }
            />
          </div>
        </div>
      </section>

      {isInitialLoading ? (
        <FissuresSkeleton />
      ) : hasFatalError ? (
        <ErrorState
          title="Impossible de charger les fissures"
          message={safeErrorMessage(error)}
          onRetry={() => {
            refetch();
          }}
        />
      ) : (
        <>
          {error && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-4 py-3 text-xs text-amber-200"
            >
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">Actualisation impossible.</strong> {safeErrorMessage(error)} Les
                  données affichées peuvent dater.
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  refetch();
                }}
              >
                Réessayer
              </Button>
            </div>
          )}

          {active.length === 0 ? (
            <EmptyState
              icon={<Timer className="h-5 w-5" aria-hidden="true" />}
              title="Aucune fissure active pour le moment"
              description="Le Néant se recharge. Actualisez dans quelques instants ou consultez les autres événements du système."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    refetch();
                  }}
                >
                  Actualiser
                </Button>
              }
            />
          ) : (
            <>
              {/* Filtres */}
              <section aria-label="Filtres et recherche des fissures" className="panel space-y-4 p-4 sm:p-5">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div className="relative min-w-0 flex-1 xl:max-w-xl">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      inputMode="search"
                      value={filters.query}
                      onChange={(event) => updateFilters({ query: event.target.value })}
                      placeholder="Rechercher un nœud, une mission, un ennemi…"
                      aria-label="Rechercher une fissure"
                      autoComplete="off"
                      spellCheck={false}
                      className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:appearance-none"
                    />
                    {filters.query && (
                      <button
                        type="button"
                        onClick={() => updateFilters({ query: '' })}
                        aria-label="Effacer la recherche"
                        className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <FilterToggle
                      checked={filters.steelPath}
                      onChange={(next) => updateFilters({ steelPath: next })}
                      icon={<Swords className="h-3.5 w-3.5" aria-hidden="true" />}
                      label="Tranchant d’Acier"
                      activeClassName="border-violet-400/35 bg-violet-400/[0.12] text-violet-300"
                    />
                    <FilterToggle
                      checked={filters.storm}
                      onChange={(next) => updateFilters({ storm: next })}
                      icon={<Wind className="h-3.5 w-3.5" aria-hidden="true" />}
                      label="Tempête"
                      activeClassName="border-coral-400/35 bg-coral-400/[0.12] text-coral-400"
                    />
                  </div>
                </div>

                <div className="hairline" aria-hidden="true" />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par palier de relique">
                    <button
                      type="button"
                      aria-pressed={filters.tier === ALL_TIERS}
                      onClick={() => updateFilters({ tier: ALL_TIERS })}
                      className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-all duration-150 active:scale-[0.98]',
                        filters.tier === ALL_TIERS
                          ? 'border-gold-300/40 bg-gradient-to-br from-gold-300 to-gold-500 text-abyss-950 shadow-[0_8px_20px_-12px_rgba(229,183,108,0.7)]'
                          : 'border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:bg-white/[0.05] hover:text-slate-100',
                      )}
                    >
                      Toutes
                      <span
                        className={cn(
                          'rounded-md px-1.5 py-0.5 font-mono text-[10px] leading-none',
                          filters.tier === ALL_TIERS ? 'bg-black/15 text-abyss-900' : 'bg-white/[0.05] text-slate-400',
                        )}
                      >
                        {active.length}
                      </span>
                    </button>

                    {tierOptions.map((tier) => {
                      const meta = getTierMeta(tier);
                      const selected = filters.tier === tier;
                      const count = tierCounts[tier] ?? 0;
                      return (
                        <button
                          key={tier}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => updateFilters({ tier })}
                          className={cn(
                            'inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-all duration-150 active:scale-[0.98]',
                            selected
                              ? meta.chipActive
                              : 'border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:bg-white/[0.05] hover:text-slate-100',
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
                          {tier}
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 font-mono text-[10px] leading-none',
                              selected ? 'bg-white/10 text-current' : 'bg-white/[0.05] text-slate-400',
                            )}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={resetFilters}
                    disabled={!hasActiveFilters}
                    className="text-slate-400 hover:text-slate-100"
                  >
                    Réinitialiser
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-400">
                  <p aria-live="polite">
                    <span className="font-semibold text-gold-300">{visible.length}</span>{' '}
                    {visible.length > 1 ? 'fissures affichées' : 'fissure affichée'} sur{' '}
                    <span className="font-medium text-slate-300">{active.length}</span>{' '}
                    {active.length > 1 ? 'actives' : 'active'}
                  </p>
                  <p className="inline-flex items-center gap-1.5">
                    <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                    Tri : fermeture imminente
                  </p>
                </div>
              </section>

              {visible.length === 0 ? (
                <EmptyState
                  icon={<Filter className="h-5 w-5" aria-hidden="true" />}
                  title="Aucune fissure ne correspond à vos filtres"
                  description="Essayez un autre palier, désactivez un filtre ou effacez votre recherche pour revoir toutes les fissures actives."
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={resetFilters}
                    >
                      Réinitialiser les filtres
                    </Button>
                  }
                />
              ) : (
                <div
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1780px]:grid-cols-3"
                  role="region"
                  aria-label="Liste des fissures actives"
                >
                  {visible.map((fissure, index) => (
                    <div
                      key={fissure.id}
                      className="h-full animate-rise"
                      style={{ animationDelay: `${Math.min(index, 9) * 35}ms` }}
                    >
                      <FissureCard
                        fissure={fissure}
                        now={now}
                        isNext={index === 0}
                        copied={copiedId === fissure.id}
                        onCopy={handleCopy}
                      />
                    </div>
                  ))}
                </div>
              )}

              <p className="flex items-center justify-center gap-2 px-2 text-center text-[11px] leading-relaxed text-slate-400">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400/70" aria-hidden="true" />
                Les fissures expirées disparaissent automatiquement. Les temps sont mis à jour chaque seconde.
              </p>
            </>
          )}
        </>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'pointer-events-none fixed bottom-6 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border bg-abyss-850/95 px-4 py-2.5 text-xs font-medium shadow-[0_20px_50px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl',
            toast.tone === 'success' ? 'border-mint-400/25 text-mint-300' : 'border-coral-400/25 text-coral-400',
          )}
        >
          {toast.tone === 'success' ? (
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sous-composants locaux                                              */
/* ------------------------------------------------------------------ */

type HeroTone = 'ice' | 'violet' | 'coral' | 'gold';

const HERO_TONES: Record<HeroTone, string> = {
  ice: 'border-ice-400/20 bg-ice-400/10 text-ice-300',
  violet: 'border-violet-400/20 bg-violet-400/10 text-violet-300',
  coral: 'border-coral-400/20 bg-coral-400/10 text-coral-400',
  gold: 'border-gold-400/20 bg-gold-400/10 text-gold-300',
};

interface HeroStatProps {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
  tone: HeroTone;
  mono?: boolean;
}

function HeroStat({ label, value, hint, icon, tone, mono = false }: HeroStatProps) {
  return (
    <div className="panel-soft relative overflow-hidden p-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="label-caps tracking-[0.12em]! text-slate-400!">{label}</p>
        <span
          className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', HERO_TONES[tone])}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      <p
        className={cn(
          'mt-2.5 font-display text-2xl font-semibold leading-none tabular-nums text-slate-50',
          mono ? 'font-mono text-[22px] tracking-tight' : 'text-[26px]',
        )}
      >
        {value}
      </p>
      <p className="mt-2 truncate text-[11px] text-slate-400" title={hint}>
        {hint}
      </p>
    </div>
  );
}

interface FilterToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  icon: ReactNode;
  label: string;
  activeClassName: string;
}

function FilterToggle({ checked, onChange, icon, label, activeClassName }: FilterToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-all duration-150 active:scale-[0.98]',
        checked
          ? activeClassName
          : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/15 hover:bg-white/[0.06] hover:text-slate-100',
      )}
    >
      {icon}
      {label}
      <span
        className={cn(
          'ml-0.5 flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150',
          checked ? 'bg-white/15' : 'bg-white/[0.07]',
        )}
        aria-hidden="true"
      >
        <span
          className={cn(
            'h-3 w-3 rounded-full transition-transform duration-150',
            checked ? 'translate-x-3 bg-current' : 'translate-x-0 bg-slate-500',
          )}
        />
      </span>
    </button>
  );
}

function FissuresSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Chargement des fissures actives…</span>

      <div className="panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Skeleton className="h-10 w-full xl:max-w-xl" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-10 w-44 rounded-xl" />
            <Skeleton className="h-10 w-32 rounded-xl" />
          </div>
        </div>
        <div className="hairline" aria-hidden="true" />
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 7 }).map((_, index) => (
            <Skeleton key={index} className="h-8 w-20 rounded-xl" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1780px]:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="panel p-5">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
            <div className="mt-5 flex items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-2xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="mt-4 h-8 w-40" />
            <div className="mt-4 rounded-xl border border-white/[0.05] bg-black/20 p-3.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-8 w-28" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-1 w-full" />
            </div>
            <Skeleton className="mt-4 h-8 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
