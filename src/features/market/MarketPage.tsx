import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Gem,
  Layers,
  Loader2,
  PackageSearch,
  Search,
  Sparkles,
  Star,
  Store,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Input,
  SegmentedControl,
  Skeleton,
  type SegmentOption,
} from '@/components/ui';
import {
  cn,
  formatNumber,
  humanizeSlug,
  marketItemIcon,
  marketItemName,
  normalizeText,
  safeErrorMessage,
} from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  FEATURED_SLUGS,
  getMaxRank,
  marketItemKind,
  useMarketCatalog,
  type MarketCatalogItem,
} from './marketApi';
import { MarketDetail, MarketDetailSkeleton } from './MarketDetail';
import { MarketAccountCard } from './MarketAccountCard';
import { MarketWatchCompact } from './MarketWatchCompact';
import { AutoTrader } from './trading/AutoTrader';
import { BaroPlanner } from './trading/BaroPlanner';
import { Ducanator } from './trading/Ducanator';
import { DucatDeals } from './trading/DucatDeals';
import { MarketPulse } from './trading/MarketPulse';
import { OpportunityScanner } from './trading/OpportunityScanner';
import { PlatinumPlanner } from './trading/PlatinumPlanner';
import { PriceAlerts } from './trading/PriceAlerts';
import { ProfitCalculator } from './trading/ProfitCalculator';
import { RankupCalculator } from './trading/RankupCalculator';
import { TradeJournal } from './trading/TradeJournal';
import { TradingCoach } from './trading/TradingCoach';

type MarketView = 'catalog' | 'trading';

const VIEW_OPTIONS: SegmentOption<MarketView>[] = [
  { value: 'catalog', label: 'Catalogue & veille' },
  { value: 'trading', label: 'Trading & profits' },
];

type CategoryFilter = 'all' | 'sets' | 'warframes' | 'weapons' | 'mods' | 'relics' | 'arcanes';

const PAGE_SIZE = 70;

const CATEGORY_FILTERS: Array<{
  value: CategoryFilter;
  label: string;
  matches: (item: MarketCatalogItem) => boolean;
}> = [
  { value: 'all', label: 'Tous', matches: () => true },
  { value: 'sets', label: 'Ensembles', matches: (item) => item.tags?.includes('set') ?? false },
  { value: 'warframes', label: 'Warframes', matches: (item) => item.tags?.includes('warframe') ?? false },
  { value: 'weapons', label: 'Armes', matches: (item) => item.tags?.includes('weapon') ?? false },
  { value: 'mods', label: 'Mods', matches: (item) => item.tags?.includes('mod') ?? false },
  { value: 'relics', label: 'Reliques', matches: (item) => item.tags?.includes('relic') ?? false },
  {
    value: 'arcanes',
    label: 'Arcanes',
    matches: (item) =>
      Boolean(item.tags?.includes('arcane_enhancement')) && !item.tags?.includes('mod'),
  },
];

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

function ResultsSkeleton() {
  return (
    <div className="space-y-1.5 p-2" aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-2.5 py-2">
          <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5" style={{ width: `${55 + ((index * 13) % 30)}%` }} />
            <Skeleton className="h-2.5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Marché Warframe : catalogue, veille de prix, fiche objet et carnet d'ordres en direct.
 * Source : API publique Warframe Market (v2 + statistiques v1).
 */
export default function MarketPage() {
  const language = useAppStore((state) => state.language);
  const tracked = useAppStore((state) => state.tracked);
  const toggleTracked = useAppStore((state) => state.toggleTracked);

  const catalogQuery = useMarketCatalog();
  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [view, setView] = useState<MarketView>('catalog');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [toast, setToast] = useState<ToastState | null>(null);

  const detailRef = useRef<HTMLDivElement | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ id: Date.now(), message, tone });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // Sélectionne un objet vedette dès que le catalogue est disponible.
  useEffect(() => {
    if (selectedSlug || catalog.length === 0) return;
    const featured =
      FEATURED_SLUGS.map((slug) => catalog.find((item) => item.slug === slug)).find(
        (item): item is MarketCatalogItem => Boolean(item),
      ) ?? catalog[0];
    if (featured) setSelectedSlug(featured.slug);
  }, [catalog, selectedSlug]);

  const trackedSet = useMemo(() => new Set(tracked.map((entry) => entry.slug)), [tracked]);
  const bySlug = useMemo(() => new Map(catalog.map((item) => [item.slug, item])), [catalog]);
  const selectedItem = selectedSlug ? bySlug.get(selectedSlug) : undefined;

  const needle = normalizeText(deferredQuery);
  const searching = query !== deferredQuery;
  const activeCategory = CATEGORY_FILTERS.find((entry) => entry.value === filter) ?? CATEGORY_FILTERS[0];

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: 0,
      sets: 0,
      warframes: 0,
      weapons: 0,
      mods: 0,
      relics: 0,
      arcanes: 0,
    };
    for (const item of catalog) {
      for (const definition of CATEGORY_FILTERS) {
        if (definition.matches(item)) counts[definition.value] += 1;
      }
    }
    return counts;
  }, [catalog]);

  const filterOptions: SegmentOption<CategoryFilter>[] = useMemo(
    () =>
      CATEGORY_FILTERS.map((definition) => ({
        value: definition.value,
        label: definition.label,
        count: catalog.length > 0 ? categoryCounts[definition.value] : undefined,
      })),
    [catalog.length, categoryCounts],
  );

  const filtered = useMemo(() => {
    const tokens = needle.split(/\s+/).filter(Boolean);
    const featuredOrder = new Map<string, number>(FEATURED_SLUGS.map((slug, index) => [slug, index]));

    const entries = catalog
      .filter((item) => activeCategory.matches(item))
      .map((item) => {
        const name = marketItemName(item, language);
        const englishName = item.i18n?.en?.name ?? '';
        const tags = (item.tags ?? []).join(' ');
        const haystack = normalizeText(`${name} ${englishName} ${humanizeSlug(item.slug)} ${tags}`);
        return { item, name, haystack, normalizedName: normalizeText(name) };
      })
      .filter((entry) => tokens.every((token) => entry.haystack.includes(token)));

    const score = (entry: (typeof entries)[number]): number => {
      if (tokens.length === 0) {
        const featured = featuredOrder.get(entry.item.slug);
        if (featured !== undefined) return featured;
        if (trackedSet.has(entry.item.slug)) return 100;
        return 1000;
      }
      if (entry.normalizedName === needle) return 0;
      if (entry.normalizedName.startsWith(needle)) return 1;
      if (entry.normalizedName.includes(needle)) return 2;
      if (normalizeText(entry.item.slug).includes(needle)) return 3;
      return 4;
    };

    entries.sort(
      (a, b) => score(a) - score(b) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
    );
    return entries;
    // activeCategory dérive de `filter` ; on évite une dépendance instable sur l'objet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, filter, language, needle, trackedSet]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [needle, filter, language, catalog]);

  const visibleEntries = filtered.slice(0, visibleCount);

  const handleSelect = (slug: string) => {
    setSelectedSlug(slug);
    if (window.matchMedia('(max-width: 1023px)').matches) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const handleTrack = (item: MarketCatalogItem, name: string) => {
    const wasTracked = trackedSet.has(item.slug);
    toggleTracked({ slug: item.slug, name, icon: marketItemIcon(item, language) || undefined });
    notify(wasTracked ? `${name} retiré de votre veille.` : `${name} ajouté à votre veille.`);
  };

  const resetFilters = () => {
    setQuery('');
    setFilter('all');
  };

  const handleScannerSelect = (slug: string) => {
    setSelectedSlug(slug);
    setView('catalog');
    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const catalogEmpty = catalog.length === 0;
  const showGlobalError = catalogEmpty && catalogQuery.isError;
  const initialLoading = catalogEmpty && catalogQuery.isPending;

  return (
    <div className="space-y-5">
      {/* En-tête + recherche */}
      <Card className="overflow-hidden p-0">
        <div className="relative border-b border-white/[0.06] px-5 py-5 sm:px-6 sm:py-6">
          <div className="pointer-events-none absolute inset-0 bg-grid-faint opacity-40" aria-hidden="true" />
          <div
            className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-gold-400/[0.12] blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-32 left-1/4 h-56 w-56 rounded-full bg-ice-400/[0.07] blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <p className="label-caps flex items-center gap-2 text-gold-300">
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                Marché communautaire
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-tight text-slate-50 sm:text-[28px]">
                Le juste prix, <span className="text-gradient-gold">maintenant</span>.
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                Cherchez parmi des milliers d’objets échangeables, comparez les ordres en ligne et copiez
                votre message d’achat ou de vente en un clic.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="panel-soft inline-flex items-center gap-2 px-3 py-2 text-[11px] text-slate-300">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-50" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-400" />
                </span>
                Ordres en direct
              </span>
              <span className="panel-soft inline-flex items-center gap-2 px-3 py-2 text-[11px] text-slate-300">
                <Layers className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
                {catalog.length > 0
                  ? `${formatNumber(catalog.length)} objets`
                  : 'Catalogue Warframe Market'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher : Ash Prime Set, Mire Rampante, Axi A2…"
              aria-label="Rechercher un objet sur Warframe Market"
              className="h-12 rounded-2xl border-white/10 bg-black/25 pl-11 pr-11 text-sm"
              autoComplete="off"
              spellCheck={false}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <SegmentedControl
              options={filterOptions}
              value={filter}
              onChange={setFilter}
              size="sm"
              ariaLabel="Filtrer les objets par catégorie"
            />
            <p className="text-[11px] text-slate-400 xl:text-right">
              {searching
                ? 'Recherche…'
                : needle
                  ? `${formatNumber(filtered.length)} résultat${filtered.length > 1 ? 's' : ''} pour « ${query.trim()} »`
                  : `${formatNumber(filtered.length)} objet${filtered.length > 1 ? 's' : ''} dans cette catégorie · prix en platinium (p)`}
            </p>
          </div>
        </div>
      </Card>

      {/* Compte Warframe Market */}
      <MarketAccountCard onNotify={notify} />

      {/* Choix de vue : catalogue ou outils de trading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          options={VIEW_OPTIONS}
          value={view}
          onChange={setView}
          size="sm"
          ariaLabel="Choisir la vue du marché"
        />
        <p className="text-[11px] text-slate-400">
          {view === 'catalog'
            ? 'Prix en direct, fiche objet et veille.'
            : 'Gestionnaire d’annonces, Ducanator, bonnes affaires, alertes, objectifs, Baro et radar du marché.'}
        </p>
      </div>

      {view === 'trading' ? (
        <div className="space-y-5">
          <AutoTrader
            catalog={catalog}
            trackedSlugs={tracked.map((entry) => entry.slug)}
            onSelect={handleScannerSelect}
            onNotify={notify}
          />
          <Ducanator />
          <DucatDeals onSelect={handleScannerSelect} onNotify={notify} />
          <PriceAlerts onSelect={handleScannerSelect} />
          <OpportunityScanner
            catalog={catalog}
            trackedSlugs={tracked.map((entry) => entry.slug)}
            onSelect={handleScannerSelect}
          />
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <PlatinumPlanner />
            <RankupCalculator />
          </div>
          <BaroPlanner />
          <MarketPulse onSelect={handleScannerSelect} />
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <ProfitCalculator onNotify={notify} />
            <TradingCoach />
          </div>
          <TradeJournal />
        </div>
      ) : (
        <>
          {/* Veille */}
          <MarketWatchCompact limit={6} onSelect={handleSelect} />

          {showGlobalError ? (
            <Card>
              <ErrorState
                title="Catalogue Warframe Market indisponible"
                message={`${safeErrorMessage(catalogQuery.error)} Vérifiez votre connexion puis réessayez.`}
                onRetry={() => {
                  void catalogQuery.refetch();
                }}
              />
            </Card>
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(265px,0.78fr)_minmax(0,1.42fr)]">
          {/* Catalogue */}
          <Card padded={false} className="flex max-h-[480px] min-h-[420px] flex-col overflow-hidden lg:max-h-[860px]">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ice-400/20 bg-ice-400/[0.08] text-ice-300">
                  <PackageSearch className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-slate-100">Catalogue</h3>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400" aria-live="polite">
                    {initialLoading
                      ? 'Chargement des objets…'
                      : `${formatNumber(filtered.length)} objet${filtered.length > 1 ? 's' : ''}${activeCategory.value !== 'all' ? ` · ${activeCategory.label}` : ''}`}
                  </p>
                </div>
              </div>
              {searching && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-ice-400" aria-hidden="true" />
              )}
            </div>

            {initialLoading ? (
              <ResultsSkeleton />
            ) : visibleEntries.length === 0 ? (
              <div className="flex flex-1 items-center p-4">
                <EmptyState
                  compact
                  className="w-full"
                  icon={<Search className="h-5 w-5" aria-hidden="true" />}
                  title="Aucun objet trouvé"
                  description={
                    needle
                      ? `Rien ne correspond à « ${query.trim()} » dans cette catégorie. Essayez un autre terme ou élargissez le filtre.`
                      : 'Aucun objet dans cette catégorie pour le moment.'
                  }
                  action={
                    (needle || filter !== 'all') && (
                      <Button size="sm" variant="secondary" onClick={resetFilters}>
                        Réinitialiser les filtres
                      </Button>
                    )
                  }
                />
              </div>
            ) : (
              <>
                <ul className="scroll-thin min-h-0 flex-1 space-y-1 overflow-y-auto p-2" aria-label="Objets du catalogue">
                  {visibleEntries.map(({ item, name }) => {
                    const selected = selectedSlug === item.slug;
                    const isTracked = trackedSet.has(item.slug);
                    const icon = marketItemIcon(item, language);
                    const kind = marketItemKind(item);
                    const maxRank = getMaxRank(item);
                    return (
                      <li key={item.id || item.slug}>
                        <div
                          className={cn(
                            'group flex items-center gap-0.5 rounded-xl border transition-colors',
                            selected
                              ? 'border-gold-400/30 bg-gold-400/[0.08]'
                              : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.035]',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelect(item.slug)}
                            aria-current={selected ? 'true' : undefined}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 text-left"
                          >
                            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-black/25">
                              <ImageWithFallback
                                src={icon}
                                alt=""
                                className="h-full w-full object-contain p-1"
                                fallback={<Gem className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={cn(
                                  'block truncate text-[13px] font-medium',
                                  selected ? 'text-gold-200' : 'text-slate-100',
                                )}
                                title={name}
                              >
                                {name}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] leading-tight text-slate-400">
                                <span>{kind}</span>
                                {typeof item.ducats === 'number' && item.ducats > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-gold-400/90" title="Valeur en ducats">
                                    <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                                    {formatNumber(item.ducats)}
                                  </span>
                                )}
                                {maxRank !== undefined && <span>Rang max {maxRank}</span>}
                                {isTracked && <span className="text-gold-300">Suivi</span>}
                              </span>
                            </span>
                            <ChevronRight
                              className={cn(
                                'h-4 w-4 shrink-0 transition-transform',
                                selected
                                  ? 'text-gold-300'
                                  : '-translate-x-1 text-slate-400 group-hover:translate-x-0 group-hover:text-slate-400',
                              )}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTrack(item, name)}
                            aria-label={
                              isTracked
                                ? `Retirer ${name} de la veille`
                                : `Suivre ${name} dans la veille marché`
                            }
                            aria-pressed={isTracked}
                            title={isTracked ? 'Retirer de la veille' : 'Suivre le prix'}
                            className={cn(
                              'mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                              isTracked
                                ? 'text-gold-300 hover:bg-gold-400/10 hover:text-gold-200'
                                : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-300',
                            )}
                          >
                            <Star
                              className={cn('h-3.5 w-3.5', isTracked && 'fill-gold-300')}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="border-t border-white/[0.06] px-3.5 py-3">
                  {filtered.length > visibleCount ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                    >
                      Afficher {formatNumber(Math.min(PAGE_SIZE, filtered.length - visibleCount))} objets de
                      plus
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatNumber(visibleCount)} / {formatNumber(filtered.length)}
                      </span>
                    </Button>
                  ) : (
                    <p className="text-center text-[11px] text-slate-400">
                      Fin des résultats · {formatNumber(filtered.length)} objet
                      {filtered.length > 1 ? 's' : ''}
                    </p>
                  )}
                </div>
              </>
            )}
          </Card>

          {/* Fiche détaillée */}
          <div ref={detailRef} className="min-w-0 scroll-mt-6">
            {selectedSlug ? (
              <MarketDetail
                key={selectedSlug}
                slug={selectedSlug}
                catalogItem={selectedItem}
                catalog={catalog}
                onNotify={notify}
                onSelect={handleSelect}
              />
            ) : initialLoading || catalogQuery.isPending ? (
              <MarketDetailSkeleton />
            ) : (
              <Card className="flex min-h-[420px] items-center justify-center">
                <EmptyState
                  icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
                  title="Choisissez un objet"
                  description="Sélectionnez un objet dans le catalogue pour afficher ses prix, sa tendance et son carnet d’ordres en direct."
                />
              </Card>
            )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={cn(
            'animate-rise fixed bottom-5 right-5 z-[80] flex max-w-sm items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl',
            toast.tone === 'error'
              ? 'border-coral-400/30 bg-[#1a0e13]/95 text-coral-400'
              : 'border-gold-400/25 bg-[#0f1726]/95 text-slate-100',
          )}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
          )}
          <span className="leading-snug">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
