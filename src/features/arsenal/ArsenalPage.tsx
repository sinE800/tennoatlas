import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  BookOpen,
  ChevronDown,
  Lock,
  Orbit,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  Swords,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  ProgressBar,
  SegmentedControl,
  Select,
  Skeleton,
  type SegmentOption,
} from '@/components/ui';
import { cn, formatNumber, safeErrorMessage } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { ArsenalCard } from './ArsenalCard';
import { ArsenalDetail } from './ArsenalDetail';
import {
  WEAPON_CATEGORIES,
  WEAPON_CATEGORY_LABELS,
  filterAndSortEntries,
  frameCategoryOf,
  hasActiveFilters,
  useWarframes,
  useWeapons,
  type ArsenalEntry,
  type ContentTab,
  type EntryFilterState,
  type FrameCategoryFilter,
  type PrimeFilter,
  type ProgressFilter,
  type SortKey,
  type WeaponCategory,
  type WeaponCategoryFilter,
} from './arsenalModel';

const PAGE_SIZE = 24;

const GRID_STYLE: CSSProperties = {
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 352px), 1fr))',
};

const PRIME_OPTIONS: SegmentOption<PrimeFilter>[] = [
  { value: 'all', label: 'Tous' },
  { value: 'prime', label: 'Prime' },
  { value: 'standard', label: 'Classiques' },
];

const PROGRESS_OPTIONS: SegmentOption<ProgressFilter>[] = [
  { value: 'all', label: 'Tous' },
  { value: 'mastered', label: 'Maîtrisés' },
  { value: 'owned', label: 'Possédés' },
  { value: 'toMaster', label: 'À maîtriser' },
];

interface HeroStats {
  framesMastered: number;
  weaponsMastered: number;
  totalFrames: number;
  totalWeapons: number;
  masteredTotal: number;
  totalMasterable: number;
  ownedTotal: number;
  totalItems: number;
  pct: number;
  framesPct: number;
  weaponsPct: number;
  ownedPct: number;
}

function MiniProgress({
  label,
  value,
  percent,
  barClassName,
}: {
  label: string;
  value: string;
  percent: number;
  barClassName: string;
}) {
  return (
    <div className="panel-soft min-w-0 rounded-xl p-2 sm:p-3">
      <p className="label-caps truncate text-[8px] tracking-[0.1em] text-slate-500 sm:text-[9px] sm:tracking-[0.12em]">{label}</p>
      <p className="mt-1 truncate font-display text-[13px] font-semibold leading-tight text-slate-50 sm:text-[15px]">{value}</p>
      <ProgressBar
        value={percent}
        className="mt-2 h-1"
        barClassName={barClassName}
        label={`${label} : ${Math.round(percent)} %`}
      />
    </div>
  );
}

function ArsenalHero({
  loading,
  stats,
  framesCount,
  weaponsCount,
}: {
  loading: boolean;
  stats: HeroStats | null;
  framesCount: number | null;
  weaponsCount: number | null;
}) {
  const countLabel =
    framesCount !== null && weaponsCount !== null
      ? `${formatNumber(framesCount)} Warframes & Archwings · ${formatNumber(weaponsCount)} armes`
      : 'Codex Warframe';

  return (
    <Card className="overflow-hidden p-0">
      <div className="grid lg:grid-cols-[1fr_1.12fr]">
        <div className="relative overflow-hidden p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-gold-400/[0.08] blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-ice-400/[0.07] blur-3xl"
          />
          <Orbit
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 -right-8 h-52 w-52 text-white/[0.035]"
          />
          <div className="relative">
            <p className="label-caps text-gold-300/90">Arsenal & Codex</p>
            <h2 className="mt-2 font-display text-[26px] font-semibold leading-[1.08] tracking-tight text-slate-50 sm:text-[30px]">
              Chaque Warframe. Chaque arme.
              <br />
              <span className="text-gradient-gold">Votre progression.</span>
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              Explorez le codex complet, comparez les statistiques et cochez votre équipement. TennoScope ne lit
              jamais votre compte de jeu : tout reste sur cet appareil.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge tone="mint" icon={<Lock className="h-3 w-3" aria-hidden="true" />}>
                Suivi 100 % local
              </Badge>
              <Badge tone="neutral" icon={<BookOpen className="h-3 w-3" aria-hidden="true" />}>
                {countLabel}
              </Badge>
            </div>
          </div>
        </div>

        <div className="relative flex flex-col justify-center border-t border-white/[0.07] p-5 sm:p-6 lg:border-l lg:border-t-0">
          {loading ? (
            <div className="space-y-4" role="status" aria-label="Chargement de la progression">
              <div className="flex items-end justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-8 w-24" />
                </div>
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="grid grid-cols-3 gap-2.5">
                <Skeleton className="h-[76px] rounded-xl" />
                <Skeleton className="h-[76px] rounded-xl" />
                <Skeleton className="h-[76px] rounded-xl" />
              </div>
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
          ) : stats ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="label-caps text-slate-400">Maîtrise globale</p>
                  <p className="mt-1.5 font-display text-[32px] font-semibold leading-none tracking-tight text-slate-50">
                    {Math.round(stats.pct)}
                    <span className="ml-1 text-lg font-medium text-slate-400">%</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs text-slate-300">
                    {formatNumber(stats.masteredTotal)} / {formatNumber(stats.totalMasterable)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">objets maîtrisés</p>
                </div>
              </div>

              <ProgressBar
                value={stats.pct}
                className="mt-3.5 h-2"
                barClassName="bg-gradient-to-r from-ice-400 via-gold-300 to-gold-400"
                label="Progression de maîtrise globale"
              />

              <div className="mt-4 grid grid-cols-3 gap-2">
                <MiniProgress
                  label="Warframes"
                  value={`${formatNumber(stats.framesMastered)} / ${formatNumber(stats.totalFrames)}`}
                  percent={stats.framesPct}
                  barClassName="bg-gradient-to-r from-ice-500 to-ice-300"
                />
                <MiniProgress
                  label="Armes"
                  value={`${formatNumber(stats.weaponsMastered)} / ${formatNumber(stats.totalWeapons)}`}
                  percent={stats.weaponsPct}
                  barClassName="bg-gradient-to-r from-gold-500 to-gold-300"
                />
                <MiniProgress
                  label="Possédés"
                  value={formatNumber(stats.ownedTotal)}
                  percent={stats.ownedPct}
                  barClassName="bg-gradient-to-r from-mint-500 to-mint-300"
                />
              </div>

              <p className="mt-3.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                Enregistré uniquement dans votre navigateur. Aucune donnée de compte n’est lue ni envoyée.
              </p>
            </>
          ) : (
            <div className="flex flex-col items-start gap-1.5">
              <p className="label-caps text-slate-400">Progression locale</p>
              <p className="text-sm text-slate-300">La progression sera disponible dès que le codex sera chargé.</p>
              <p className="text-xs leading-relaxed text-slate-500">
                Les listes Warframes et Armes sont nécessaires au calcul. Utilisez « Réessayer » dans la liste pour
                relancer le chargement.
              </p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function CategoryChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors duration-150',
        active
          ? 'border-ice-400/40 bg-ice-400/10 text-ice-200'
          : 'border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:bg-white/[0.05] hover:text-slate-200',
      )}
    >
      {label}
      {typeof count === 'number' && (
        <span className={cn('font-mono text-[10px]', active ? 'text-ice-300/70' : 'text-slate-600')}>
          {formatNumber(count)}
        </span>
      )}
    </button>
  );
}

function ArsenalGridSkeleton() {
  return (
    <div className="grid gap-3" style={GRID_STYLE} role="status" aria-label="Chargement du codex">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="panel flex items-stretch gap-3.5 p-3.5 sm:gap-4 sm:p-4">
          <Skeleton className="h-[116px] w-[92px] shrink-0 rounded-xl sm:h-[128px] sm:w-[108px]" />
          <div className="flex min-w-0 flex-1 flex-col py-1">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="mt-2.5 h-5 w-3/4" />
            <Skeleton className="mt-2 h-3 w-1/2" />
            <Skeleton className="mt-3 h-3 w-2/3" />
            <div className="mt-auto flex gap-1.5 pt-3">
              <Skeleton className="h-7 w-20 rounded-lg" />
              <Skeleton className="h-7 w-20 rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ArsenalPage() {
  const language = useAppStore((state) => state.language);
  const masteredList = useAppStore((state) => state.mastered);
  const ownedList = useAppStore((state) => state.owned);
  const toggleMastered = useAppStore((state) => state.toggleMastered);
  const toggleOwned = useAppStore((state) => state.toggleOwned);

  const masteredSet = useMemo(() => new Set(masteredList), [masteredList]);
  const ownedSet = useMemo(() => new Set(ownedList), [ownedList]);

  const framesQuery = useWarframes(language);
  const weaponsQuery = useWeapons(language);

  const [tab, setTab] = useState<ContentTab>('warframes');
  const [query, setQuery] = useState('');
  const [primeFilter, setPrimeFilter] = useState<PrimeFilter>('all');
  const [frameCategory, setFrameCategory] = useState<FrameCategoryFilter>('all');
  const [weaponCategory, setWeaponCategory] = useState<WeaponCategoryFilter>('all');
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [sort, setSort] = useState<SortKey>('name-asc');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<ArsenalEntry | null>(null);

  const activeQuery = tab === 'warframes' ? framesQuery : weaponsQuery;
  const activeData = activeQuery.data;

  // Ferme la fiche si la langue change (les libellés du codex sont rechargés).
  useEffect(() => {
    setSelected(null);
  }, [language]);

  // Retour à la première page dès qu'un filtre, un tri ou un onglet change.
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [tab, query, primeFilter, frameCategory, weaponCategory, progressFilter, sort]);

  const closeDetail = useCallback(() => setSelected(null), []);

  const entries = useMemo<ArsenalEntry[]>(() => {
    if (tab === 'warframes') {
      return (framesQuery.data ?? []).map((item): ArsenalEntry => ({ kind: 'warframe', item }));
    }
    return (weaponsQuery.data ?? []).map((item): ArsenalEntry => ({ kind: 'weapon', item }));
  }, [framesQuery.data, weaponsQuery.data, tab]);

  const filters: EntryFilterState = useMemo(
    () => ({
      query,
      prime: primeFilter,
      progress: progressFilter,
      frameCategory,
      weaponCategory,
      sort,
    }),
    [query, primeFilter, progressFilter, frameCategory, weaponCategory, sort],
  );

  const filtered = useMemo(
    () => filterAndSortEntries(entries, filters, masteredSet, ownedSet),
    [entries, filters, masteredSet, ownedSet],
  );

  const activeFilters = hasActiveFilters(tab, filters);

  const resetFilters = useCallback(() => {
    setQuery('');
    setPrimeFilter('all');
    setProgressFilter('all');
    if (tab === 'warframes') setFrameCategory('all');
    else setWeaponCategory('all');
  }, [tab]);

  const handleTabChange = useCallback((next: ContentTab) => {
    setTab(next);
    setSelected(null);
  }, []);

  const frameCounts = useMemo(() => {
    const counts = { Warframes: 0, Archwing: 0 };
    for (const item of framesQuery.data ?? []) counts[frameCategoryOf(item)] += 1;
    return counts;
  }, [framesQuery.data]);

  const weaponCounts = useMemo(() => {
    const counts: Record<WeaponCategory, number> = {
      Primary: 0,
      Secondary: 0,
      Melee: 0,
      'Arch-Gun': 0,
      'Arch-Melee': 0,
    };
    for (const item of weaponsQuery.data ?? []) {
      const category = item.category;
      if (category && category in counts) counts[category as WeaponCategory] += 1;
    }
    return counts;
  }, [weaponsQuery.data]);

  const heroLoading = framesQuery.isPending || weaponsQuery.isPending;

  const heroStats = useMemo<HeroStats | null>(() => {
    const frames = framesQuery.data;
    const weapons = weaponsQuery.data;
    if (!frames || !weapons) return null;

    const masterableFrames = frames.filter((item) => item.masterable !== false);
    const masterableWeapons = weapons.filter((item) => item.masterable !== false);
    const framesMastered = masterableFrames.filter((item) => masteredSet.has(item.uniqueName)).length;
    const weaponsMastered = masterableWeapons.filter((item) => masteredSet.has(item.uniqueName)).length;
    const framesOwned = frames.filter((item) => ownedSet.has(item.uniqueName)).length;
    const weaponsOwned = weapons.filter((item) => ownedSet.has(item.uniqueName)).length;

    const totalFrames = masterableFrames.length;
    const totalWeapons = masterableWeapons.length;
    const totalMasterable = totalFrames + totalWeapons;
    const totalItems = frames.length + weapons.length;
    const masteredTotal = framesMastered + weaponsMastered;
    const ownedTotal = framesOwned + weaponsOwned;

    return {
      framesMastered,
      weaponsMastered,
      totalFrames,
      totalWeapons,
      masteredTotal,
      totalMasterable,
      ownedTotal,
      totalItems,
      pct: totalMasterable > 0 ? (masteredTotal / totalMasterable) * 100 : 0,
      framesPct: totalFrames > 0 ? (framesMastered / totalFrames) * 100 : 0,
      weaponsPct: totalWeapons > 0 ? (weaponsMastered / totalWeapons) * 100 : 0,
      ownedPct: totalItems > 0 ? (ownedTotal / totalItems) * 100 : 0,
    };
  }, [framesQuery.data, weaponsQuery.data, masteredSet, ownedSet]);

  const tabOptions: SegmentOption<ContentTab>[] = [
    {
      value: 'warframes',
      label: 'Warframes',
      icon: <Orbit className="h-3.5 w-3.5" aria-hidden="true" />,
      count: framesQuery.data?.length,
    },
    {
      value: 'weapons',
      label: 'Armes',
      icon: <Swords className="h-3.5 w-3.5" aria-hidden="true" />,
      count: weaponsQuery.data?.length,
    },
  ];

  const showInitialLoading = activeQuery.isPending && !activeData;
  const showFatalError = activeQuery.isError && !activeData;
  const remaining = filtered.length - visible;
  const selectedOwned = selected ? ownedSet.has(selected.item.uniqueName) : false;
  const selectedMastered = selected ? masteredSet.has(selected.item.uniqueName) : false;

  return (
    <div className="space-y-5">
      <ArsenalHero
        loading={heroLoading}
        stats={heroStats}
        framesCount={framesQuery.data?.length ?? null}
        weaponsCount={weaponsQuery.data?.length ?? null}
      />

      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="sr-only">Parcourir le codex Warframe et armes</h2>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            options={tabOptions}
            value={tab}
            onChange={handleTabChange}
            ariaLabel="Catégorie du codex"
          />
          {activeFilters && (
            <Button
              variant="ghost"
              size="sm"
              icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={resetFilters}
              className="text-slate-400 hover:text-slate-100"
            >
              Réinitialiser les filtres
            </Button>
          )}
        </div>

        <div className="hairline" aria-hidden="true" />

        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un Warframe, une arme, une aptitude…"
              aria-label="Rechercher dans le codex"
              className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
              autoComplete="off"
              spellCheck={false}
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              options={PRIME_OPTIONS}
              value={primeFilter}
              onChange={setPrimeFilter}
              size="sm"
              ariaLabel="Filtrer par version"
            />
            <Select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              aria-label="Trier le codex"
              className="h-9 w-[168px] text-xs"
            >
              <option value="name-asc">Tri : A → Z</option>
              <option value="name-desc">Tri : Z → A</option>
              <option value="mr-asc">MR croissant</option>
              <option value="mr-desc">MR décroissant</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par catégorie">
            {tab === 'warframes' ? (
              <>
                <CategoryChip
                  active={frameCategory === 'all'}
                  onClick={() => setFrameCategory('all')}
                  label="Tout"
                  count={framesQuery.data?.length}
                />
                <CategoryChip
                  active={frameCategory === 'Warframes'}
                  onClick={() => setFrameCategory('Warframes')}
                  label="Warframes"
                  count={framesQuery.data ? frameCounts.Warframes : undefined}
                />
                <CategoryChip
                  active={frameCategory === 'Archwing'}
                  onClick={() => setFrameCategory('Archwing')}
                  label="Archwings"
                  count={framesQuery.data ? frameCounts.Archwing : undefined}
                />
              </>
            ) : (
              <>
                <CategoryChip
                  active={weaponCategory === 'all'}
                  onClick={() => setWeaponCategory('all')}
                  label="Toutes"
                  count={weaponsQuery.data?.length}
                />
                {WEAPON_CATEGORIES.map((category) => (
                  <CategoryChip
                    key={category}
                    active={weaponCategory === category}
                    onClick={() => setWeaponCategory(category)}
                    label={WEAPON_CATEGORY_LABELS[category]}
                    count={weaponsQuery.data ? weaponCounts[category] : undefined}
                  />
                ))}
              </>
            )}
          </div>

          <div className="hidden h-5 w-px bg-white/10 xl:block" aria-hidden="true" />

          <SegmentedControl
            options={PROGRESS_OPTIONS}
            value={progressFilter}
            onChange={setProgressFilter}
            size="sm"
            ariaLabel="Filtrer par progression"
          />
        </div>
      </Card>

      {!showInitialLoading && !showFatalError && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400" aria-live="polite">
            <span>
              <span className="font-semibold text-slate-200">{formatNumber(filtered.length)}</span>{' '}
              {filtered.length > 1 ? 'résultats' : 'résultat'}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span>{tab === 'warframes' ? 'Warframes & Archwings' : 'Armes'}</span>
            {filtered.length > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span>
                  {formatNumber(Math.min(visible, filtered.length))} affiché{Math.min(visible, filtered.length) > 1 ? 's' : ''}
                </span>
              </>
            )}
          </p>
          {activeQuery.isFetching && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              Actualisation…
            </span>
          )}
        </div>
      )}

      {showInitialLoading ? (
        <ArsenalGridSkeleton />
      ) : showFatalError ? (
        <ErrorState
          title="Codex indisponible"
          message={safeErrorMessage(activeQuery.error)}
          onRetry={() => activeQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
          title={activeFilters ? 'Aucune fiche ne correspond' : 'Le codex est vide'}
          description={
            activeFilters
              ? 'Essayez un autre terme ou élargissez vos filtres pour retrouver l’ensemble du codex.'
              : 'L’API n’a renvoyé aucune entrée pour cette catégorie.'
          }
          action={
            activeFilters ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={resetFilters}
              >
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => activeQuery.refetch()}
              >
                Recharger
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="grid gap-3" style={GRID_STYLE}>
            {filtered.slice(0, visible).map((entry) => (
              <ArsenalCard
                key={`${entry.kind}-${entry.item.uniqueName}`}
                entry={entry}
                owned={ownedSet.has(entry.item.uniqueName)}
                mastered={masteredSet.has(entry.item.uniqueName)}
                onOpen={() => setSelected(entry)}
                onToggleOwned={() => toggleOwned(entry.item.uniqueName)}
                onToggleMastered={() => toggleMastered(entry.item.uniqueName)}
              />
            ))}
          </div>

          {remaining > 0 && (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                size="md"
                icon={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setVisible((count) => count + PAGE_SIZE)}
              >
                Afficher plus
                <span className="ml-1 font-mono text-[11px] text-slate-500">
                  · {formatNumber(remaining)} {remaining > 1 ? 'restantes' : 'restante'}
                </span>
              </Button>
            </div>
          )}
        </>
      )}

      {selected && (
        <ArsenalDetail
          entry={selected}
          owned={selectedOwned}
          mastered={selectedMastered}
          onClose={closeDetail}
          onToggleOwned={() => toggleOwned(selected.item.uniqueName)}
          onToggleMastered={() => toggleMastered(selected.item.uniqueName)}
        />
      )}
    </div>
  );
}
