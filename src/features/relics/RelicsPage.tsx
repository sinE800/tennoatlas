import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Coins,
  FlaskConical,
  Info,
  Layers,
  Loader2,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  SegmentedControl,
  Select,
  StatTile,
  type SegmentOption,
} from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { useAppStore } from '@/store/useAppStore';
import type { RelicInventoryEntry, RelicRefinement, RelicTier } from '@/lib/types';
import { cn, formatNumber, formatRelative, normalizeText, safeErrorMessage } from '@/lib/utils';
import {
  clearRelicSnapshot,
  clearStoredRelicSession,
  DEMO_RELIC_INVENTORY,
  fetchRelicInventory,
  loadRelicSnapshot,
  saveRelicSnapshot,
  type RelicSnapshot,
} from './aleca';
import { clearRelicToken, getRelicToken, setRelicToken } from './alecaToken';
import { RelicCard } from './RelicCard';
import { RelicConnectPanel } from './RelicConnectPanel';
import { RelicDetailModal } from './RelicDetailModal';
import {
  buildMarketMaps,
  buildRelicCatalog,
  formatExpectedDucats,
  REFINEMENT_META,
  RELIC_REFINEMENTS,
  RELIC_TIERS,
  sortViewsByName,
  summarizeInventory,
  TIER_META,
  type OwnedRelicView,
} from './relicModel';
import { useRawRelics, useRelicMarketItems } from './useRelicData';

type TierFilter = 'all' | RelicTier;
type RefinementFilter = 'all' | RelicRefinement;
type SortMode = 'name' | 'quantity' | 'value';

interface SelectedRelic {
  key: string;
  refinement: RelicRefinement;
}

function sumGroupExpected(items: OwnedRelicView[]): number | null {
  let total = 0;
  let valued = false;
  for (const item of items) {
    const ev = item.valuation?.evDucats;
    if (ev !== null && ev !== undefined) {
      total += ev * item.entry.count;
      valued = true;
    }
  }
  return valued ? total : null;
}

export default function RelicsPage() {
  const language = useAppStore((state) => state.language);

  const [initial] = useState<{ token: string; snapshot: RelicSnapshot | null }>(() => {
    const token = getRelicToken();
    const stored = token ? loadRelicSnapshot() : null;
    return { token, snapshot: stored && !stored.isDemo ? stored : null };
  });

  const [tokenInput, setTokenInput] = useState(initial.token);
  // Coché par défaut : le jeton et l’inventaire restent en sessionStorage et disparaissent à la fermeture.
  const [remember, setRemember] = useState(true);
  const [showToken, setShowToken] = useState(false);
  const [snapshot, setSnapshot] = useState<RelicSnapshot | null>(initial.snapshot);
  const [tokenPersisted, setTokenPersisted] = useState(Boolean(initial.token && initial.snapshot));
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [refinementFilter, setRefinementFilter] = useState<RefinementFilter>('all');
  const [searchText, setSearchText] = useState('');
  const [sort, setSort] = useState<SortMode>('name');
  const [selected, setSelected] = useState<SelectedRelic | null>(null);

  const now = useNow(60_000);

  const hasInventory = Boolean(snapshot && snapshot.entries.length > 0);
  const rawQuery = useRawRelics(hasInventory);
  const marketQuery = useRelicMarketItems(language, hasInventory);

  const catalog = useMemo(() => (rawQuery.data ? buildRelicCatalog(rawQuery.data) : null), [rawQuery.data]);
  const market = useMemo(() => (marketQuery.data ? buildMarketMaps(marketQuery.data) : null), [marketQuery.data]);
  const entries: RelicInventoryEntry[] = snapshot?.entries ?? [];
  const summary = useMemo(() => summarizeInventory(entries, catalog, market), [entries, catalog, market]);

  const dataLoading = rawQuery.isLoading || marketQuery.isLoading;
  const dataFetching = rawQuery.isFetching || marketQuery.isFetching;
  const dataError = rawQuery.isError || marketQuery.isError;

  const resetFilters = () => {
    setTierFilter('all');
    setRefinementFilter('all');
    setSearchText('');
    setSort('name');
    setSelected(null);
  };

  const retryData = () => {
    void rawQuery.refetch();
    void marketQuery.refetch();
  };

  const runImport = async () => {
    if (importing) return;
    const token = tokenInput.trim();
    setImportError(null);
    if (!token) {
      setImportError('Collez votre jeton public AlecaFrame pour importer vos reliques.');
      return;
    }
    setImporting(true);
    try {
      const imported = await fetchRelicInventory(token);
      const next: RelicSnapshot = { entries: imported, importedAt: Date.now(), isDemo: false };
      setSnapshot(next);
      resetFilters();
      if (remember) {
        setRelicToken(token);
        saveRelicSnapshot(next);
        setTokenPersisted(true);
      } else {
        // Rien n'est écrit : le jeton et l'inventaire restent en mémoire du composant.
        clearStoredRelicSession();
        setTokenPersisted(false);
      }
    } catch (error) {
      setImportError(safeErrorMessage(error));
    } finally {
      setImporting(false);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runImport();
  };

  const handleDemo = () => {
    setImportError(null);
    resetFilters();
    setSnapshot({ entries: DEMO_RELIC_INVENTORY, importedAt: Date.now(), isDemo: true });
    setTokenPersisted(false);
  };

  const handleExitDemo = () => {
    setSnapshot(null);
    setImportError(null);
    resetFilters();
  };

  const handleDisconnect = () => {
    clearStoredRelicSession();
    setTokenInput('');
    setRemember(true);
    setTokenPersisted(false);
    setSnapshot(null);
    setImportError(null);
    resetFilters();
  };

  const handleRememberChange = (checked: boolean) => {
    setRemember(checked);
    if (!checked) {
      // Si une session précédente était mémorisée, on la retire immédiatement.
      clearRelicToken();
      if (snapshot && !snapshot.isDemo) {
        clearRelicSnapshot();
        setTokenPersisted(false);
      }
    }
  };

  /* ----------------------------- Filtrage ----------------------------- */

  const tierOptions = useMemo<SegmentOption<TierFilter>[]>(
    () => [
      { value: 'all', label: 'Tous', count: summary.totalRelics },
      ...RELIC_TIERS.filter((tier) => summary.tierCounts[tier] > 0 || tierFilter === tier).map((tier) => ({
        value: tier,
        label: tier,
        count: summary.tierCounts[tier],
      })),
    ],
    [summary.totalRelics, summary.tierCounts, tierFilter],
  );

  const filtered = useMemo(() => {
    const query = normalizeText(searchText);
    const list = sortViewsByName(summary.views).filter((view) => {
      const { entry } = view;
      if (tierFilter !== 'all' && entry.tier !== tierFilter) return false;
      if (refinementFilter !== 'all' && entry.refinement !== refinementFilter) return false;
      if (query) {
        const haystack = normalizeText(
          `${entry.name} ${entry.tier} ${entry.code} ${REFINEMENT_META[entry.refinement].label}`,
        );
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    if (sort === 'quantity') {
      list.sort((a, b) => b.entry.count - a.entry.count);
    } else if (sort === 'value') {
      const valueOf = (view: OwnedRelicView): number => {
        const ev = view.valuation?.evDucats;
        return ev !== null && ev !== undefined ? ev * view.entry.count : -1;
      };
      list.sort((a, b) => valueOf(b) - valueOf(a));
    }
    return list;
  }, [summary.views, tierFilter, refinementFilter, searchText, sort]);

  const grouped = useMemo(
    () =>
      RELIC_TIERS.filter((tier) => tierFilter === 'all' || tier === tierFilter)
        .map((tier) => ({ tier, items: filtered.filter((view) => view.entry.tier === tier) }))
        .filter((group) => group.items.length > 0),
    [filtered, tierFilter],
  );

  const filtersActive =
    tierFilter !== 'all' || refinementFilter !== 'all' || searchText.trim().length > 0 || sort !== 'name';

  const snapshotIso = snapshot ? new Date(snapshot.importedAt).toISOString() : undefined;
  const justImported = snapshot ? Math.abs(now - snapshot.importedAt) < 60_000 : false;
  const radiantPercent = summary.totalRelics > 0 ? Math.round((summary.radiantCount / summary.totalRelics) * 100) : 0;
  const coveredTiers = RELIC_TIERS.filter((tier) => summary.tierCounts[tier] > 0).length;

  const totalEvDisplay =
    summary.totalExpectedDucats !== null
      ? `≈ ${formatNumber(Math.round(summary.totalExpectedDucats))} ducats`
      : dataLoading
        ? 'Calcul…'
        : '—';

  return (
    <div className="space-y-6">
      {!snapshot ? (
        <RelicConnectPanel
          tokenInput={tokenInput}
          onTokenChange={setTokenInput}
          remember={remember}
          onRememberChange={handleRememberChange}
          showToken={showToken}
          onToggleShowToken={() => setShowToken((value) => !value)}
          importing={importing}
          error={importError}
          onSubmit={() => void runImport()}
          onDemo={handleDemo}
        />
      ) : (
        <>
          {/* Bandeau d'état de l'inventaire */}
          <Card padded={false} className="overflow-hidden">
            <div
              className={cn(
                'h-1 w-full bg-gradient-to-r',
                snapshot.isDemo ? 'from-amber-400/80 via-gold-400/60 to-transparent' : 'from-mint-400/80 via-ice-400/50 to-transparent',
              )}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={cn(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border',
                    snapshot.isDemo
                      ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
                      : 'border-mint-400/25 bg-mint-400/10 text-mint-300',
                  )}
                >
                  {snapshot.isDemo ? (
                    <FlaskConical className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Package className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-semibold tracking-tight text-slate-50 sm:text-lg">
                      {snapshot.isDemo ? 'Exemple de démonstration' : 'Inventaire synchronisé'}
                    </h2>
                    <Badge tone={snapshot.isDemo ? 'amber' : 'mint'} dot>
                      {snapshot.isDemo ? 'Démo · données fictives' : 'AlecaFrame'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Importé {justImported ? 'à l’instant' : formatRelative(snapshotIso, now)}
                    {snapshot.isDemo
                      ? ' · données fictives pour découvrir l’analyse, aucune donnée réelle de compte.'
                      : tokenPersisted
                        ? ' · jeton mémorisé pour cette session uniquement.'
                        : ' · jeton conservé en mémoire uniquement.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!snapshot.isDemo && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                    loading={importing}
                    onClick={() => void runImport()}
                  >
                    Actualiser
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={snapshot.isDemo ? 'outline' : 'ghost'}
                  icon={snapshot.isDemo ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={snapshot.isDemo ? handleExitDemo : handleDisconnect}
                  disabled={importing}
                >
                  {snapshot.isDemo ? 'Quitter la démo' : 'Déconnecter'}
                </Button>
              </div>
            </div>
          </Card>

          {importError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-2xl border border-coral-400/25 bg-coral-400/[0.06] px-4 py-3 text-xs leading-relaxed text-coral-400"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{importError}</span>
              </div>
              <button
                type="button"
                onClick={() => setImportError(null)}
                aria-label="Masquer l’erreur d’import"
                className="shrink-0 rounded-lg p-1 text-coral-400/80 transition hover:bg-coral-400/10 hover:text-coral-400"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {snapshot.entries.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" aria-hidden="true" />}
              title="Aucune relique dans cet inventaire"
              description="Le jeton a été accepté, mais AlecaFrame ne renvoie aucune relique pour ce compte. Vérifiez le compte lié, puis actualisez."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!snapshot.isDemo && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                      loading={importing}
                      onClick={() => void runImport()}
                    >
                      Actualiser
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={snapshot.isDemo ? handleExitDemo : handleDisconnect}>
                    {snapshot.isDemo ? 'Quitter la démo' : 'Déconnecter'}
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              {/* Résumé */}
              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                <StatTile
                  label="Reliques possédées"
                  value={formatNumber(summary.totalRelics)}
                  hint={`${summary.views.length} ligne${summary.views.length > 1 ? 's' : ''} d’inventaire`}
                  icon={<Package className="h-5 w-5" aria-hidden="true" />}
                  tone="gold"
                />
                <StatTile
                  label="Références uniques"
                  value={formatNumber(summary.distinctRelics)}
                  hint={`${coveredTiers} palier${coveredTiers > 1 ? 's' : ''} couvert${coveredTiers > 1 ? 's' : ''}`}
                  icon={<Layers className="h-5 w-5" aria-hidden="true" />}
                  tone="ice"
                />
                <StatTile
                  label="Reliques radiantes"
                  value={formatNumber(summary.radiantCount)}
                  hint={`${radiantPercent} % du stock`}
                  icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
                  tone="violet"
                />
                <StatTile
                  label="Valeur attendue"
                  value={totalEvDisplay}
                  hint={
                    dataError && summary.totalExpectedDucats === null && !dataLoading
                      ? 'Tables de butin indisponibles'
                      : 'Estimation en ducats, hors crédits et ressources'
                  }
                  icon={<Coins className="h-5 w-5" aria-hidden="true" />}
                  tone="mint"
                />
              </div>

              {/* État des tables de butin */}
              {dataError && !dataFetching ? (
                <div
                  role="status"
                  className="flex flex-col gap-3 rounded-2xl border border-gold-400/20 bg-gold-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-gold-200">Analyse des butins incomplète</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                        Impossible de charger les chances WFCD ou les valeurs en ducats du marché. Vos quantités restent exactes ;
                        les valeurs seront calculées dès que les tables seront revenues.
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                    loading={dataFetching}
                    onClick={retryData}
                  >
                    Réessayer
                  </Button>
                </div>
              ) : dataFetching ? (
                <div
                  role="status"
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-xs text-slate-400"
                >
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ice-400" aria-hidden="true" />
                  Analyse des tables de butin WFCD et des valeurs en ducats du marché…
                </div>
              ) : null}

              {/* Contrôles */}
              <div className="panel-soft space-y-3 p-3.5">
                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      value={searchText}
                      onChange={(event) => setSearchText(event.target.value)}
                      placeholder="Rechercher une relique (ex. Axi A1)…"
                      aria-label="Rechercher une relique"
                      className="pl-9"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:flex">
                    <Select
                      value={refinementFilter}
                      onChange={(event) => setRefinementFilter(event.target.value as RefinementFilter)}
                      aria-label="Filtrer par raffinement"
                      className="h-10 sm:w-[190px]"
                    >
                      <option value="all">Tous les raffinements</option>
                      {RELIC_REFINEMENTS.map((refinement) => (
                        <option key={refinement} value={refinement}>
                          {REFINEMENT_META[refinement].label} ({formatNumber(summary.refinementCounts[refinement])})
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={sort}
                      onChange={(event) => setSort(event.target.value as SortMode)}
                      aria-label="Trier les reliques"
                      className="h-10 sm:w-[180px]"
                    >
                      <option value="name">Tri : nom (A → Z)</option>
                      <option value="quantity">Tri : quantité</option>
                      <option value="value">Tri : valeur attendue</option>
                    </Select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SegmentedControl<TierFilter>
                    options={tierOptions}
                    value={tierFilter}
                    onChange={setTierFilter}
                    size="sm"
                    ariaLabel="Filtrer par palier de relique"
                  />
                  {filtersActive && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={resetFilters}
                    >
                      Réinitialiser
                    </Button>
                  )}
                </div>
              </div>

              {/* Résultats groupés par palier */}
              {grouped.length === 0 ? (
                <EmptyState
                  icon={<Search className="h-5 w-5" aria-hidden="true" />}
                  title="Aucune relique ne correspond"
                  description="Modifiez votre recherche ou réinitialisez les filtres pour retrouver tout votre inventaire."
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={resetFilters}
                    >
                      Réinitialiser les filtres
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-7">
                  {grouped.map(({ tier, items }) => {
                    const tierMeta = TIER_META[tier];
                    const units = items.reduce((total, view) => total + view.entry.count, 0);
                    const groupEv = sumGroupExpected(items);
                    return (
                      <section key={tier} aria-labelledby={`relic-group-${tier}`}>
                        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                'flex h-9 w-9 items-center justify-center rounded-xl border font-display text-[11px] font-semibold uppercase',
                                tierMeta.ring,
                                tierMeta.text,
                              )}
                              aria-hidden="true"
                            >
                              {tier.slice(0, 2)}
                            </span>
                            <div>
                              <h3 id={`relic-group-${tier}`} className="font-display text-base font-semibold tracking-tight text-slate-50">
                                Reliques {tier}
                              </h3>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {formatNumber(units)} relique{units > 1 ? 's' : ''} · {items.length} référence{items.length > 1 ? 's' : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {groupEv !== null ? `≈ ${formatNumber(Math.round(groupEv))} ducats` : 'Valeur en ducats indisponible'}
                          </span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 min-[1800px]:grid-cols-3">
                          {items.map((view) => (
                            <RelicCard
                              key={`${view.entry.name}|${view.entry.refinement}`}
                              view={view}
                              language={language}
                              market={market}
                              dataLoading={dataLoading}
                              dataError={dataError}
                              onOpen={() =>
                                setSelected({ key: view.entry.name, refinement: view.entry.refinement })
                              }
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Les valeurs en ducats sont des estimations calculées à partir des chances WFCD et des valeurs en ducats du marché
          Warframe. TennoScope n’est affilié ni à Digital Extremes, ni à AlecaFrame, ni à Warframe Market.
        </span>
      </p>

      {snapshot && selected && (
        <RelicDetailModal
          relicKey={selected.key}
          refinement={selected.refinement}
          ownedEntries={snapshot.entries}
          catalog={catalog}
          market={market}
          language={language}
          dataLoading={dataLoading}
          dataError={dataError}
          onRetryData={retryData}
          onChangeRefinement={(refinement) => setSelected((previous) => (previous ? { ...previous, refinement } : previous))}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

