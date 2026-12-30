import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Gem,
  Layers,
  Lock,
  Minus,
  Plus,
  Search,
  SearchX,
  Trash2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Input,
  ProgressBar,
  SegmentedControl,
  Skeleton,
  StatTile,
  type SegmentOption,
} from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import { normalizeForSearch } from '@/features/arsenal/arsenalModel';
import { marketItemUrl } from '@/features/market/marketApi';
import { MAX_INVENTORY_COUNT } from '@/features/foundry/foundryModel';
import { useAppStore } from '@/store/useAppStore';
import { compareNames, type PrimePartEntry, type PrimeSetProgress } from './inventoryModel';

const MAX_QUANTITY = MAX_INVENTORY_COUNT;
const SETS_PAGE = 36;
const PARTS_PAGE = 48;

type SetFilter = 'all' | 'missing' | 'complete';
type PartsFilter = 'all' | 'owned';

export interface PrimeTabProps {
  parts: PrimePartEntry[];
  sets: PrimeSetProgress[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function countOf(inventory: Record<string, number>, key: string): number {
  const raw = inventory[key];
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_QUANTITY, Math.max(0, Math.floor(value)));
}

function formatDucats(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${formatNumber(value)} ducats` : '—';
}

function SetSkeletons() {
  return (
    <section aria-label="Objets Prime" className="space-y-4" role="status" aria-live="polite">
      <span className="sr-only">Chargement du catalogue Prime…</span>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="panel-soft flex items-center gap-3 p-3.5">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-2.5 w-16 rounded-full" />
              <Skeleton className="h-5 w-24" />
            </div>
          </div>
        ))}
      </div>
      <Card className="space-y-4 p-4 sm:p-5" aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-9 w-56 rounded-xl" />
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-xl border border-white/[0.06] p-3.5">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-9 w-9 rounded-lg" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}

export default function PrimeTab({ parts, sets, loading, error, onRetry }: PrimeTabProps) {
  const inventory = useAppStore((state) => state.inventory);
  const setInventoryCount = useAppStore((state) => state.setInventoryCount);

  const [setQuery, setSetQuery] = useState('');
  const [setFilter, setSetFilter] = useState<SetFilter>('all');
  const [setsLimit, setSetsLimit] = useState(SETS_PAGE);
  const [partQuery, setPartQuery] = useState('');
  const [partsFilter, setPartsFilter] = useState<PartsFilter>('all');
  const [partsLimit, setPartsLimit] = useState(PARTS_PAGE);

  const ownedPartTypes = useMemo(
    () => parts.filter((part) => countOf(inventory, part.key) > 0).length,
    [parts, inventory],
  );

  const ownedUnits = useMemo(
    () => parts.reduce((sum, part) => sum + countOf(inventory, part.key), 0),
    [parts, inventory],
  );

  const ownedDucats = useMemo(
    () =>
      parts.reduce((sum, part) => {
        const quantity = countOf(inventory, part.key);
        if (quantity <= 0 || typeof part.ducats !== 'number') return sum;
        return sum + quantity * part.ducats;
      }, 0),
    [parts, inventory],
  );

  const completeSets = useMemo(() => sets.filter((set) => set.complete).length, [sets]);

  const setOptions: SegmentOption<SetFilter>[] = [
    { value: 'all', label: 'Tous', count: sets.length },
    { value: 'missing', label: 'À compléter', count: sets.length - completeSets },
    { value: 'complete', label: 'Complets', count: completeSets },
  ];

  const filteredSets = useMemo(() => {
    const tokens = normalizeForSearch(setQuery).split(/\s+/).filter(Boolean);
    const list = sets.filter((set) => {
      if (setFilter === 'missing' && set.complete) return false;
      if (setFilter === 'complete' && !set.complete) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeForSearch(
        `${set.name} ${set.slug} ${set.parts.map((part) => part.name).join(' ')}`,
      );
      return tokens.every((token) => haystack.includes(token));
    });
    return list.sort((a, b) => {
      if (a.complete !== b.complete) return a.complete ? 1 : -1;
      if (!a.complete && a.percent !== b.percent) return b.percent - a.percent;
      if (!a.complete && a.missingParts.length !== b.missingParts.length) {
        return a.missingParts.length - b.missingParts.length;
      }
      return compareNames(a.name, b.name);
    });
  }, [sets, setFilter, setQuery]);

  const visibleSets = filteredSets.slice(0, setsLimit);
  const remainingSets = filteredSets.length - visibleSets.length;

  const partFilterOptions: SegmentOption<PartsFilter>[] = [
    { value: 'all', label: 'Toutes', count: parts.length },
    { value: 'owned', label: 'Possédées', count: ownedPartTypes },
  ];

  const filteredParts = useMemo(() => {
    const tokens = normalizeForSearch(partQuery).split(/\s+/).filter(Boolean);
    const list = parts.filter((part) => {
      if (partsFilter === 'owned' && countOf(inventory, part.key) <= 0) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeForSearch(
        `${part.name} ${part.englishName} ${part.slug} ${part.isBlueprint ? 'blueprint' : ''}`,
      );
      return tokens.every((token) => haystack.includes(token));
    });
    return list.sort((a, b) => {
      const aQty = countOf(inventory, a.key);
      const bQty = countOf(inventory, b.key);
      const aOwned = aQty > 0;
      const bOwned = bQty > 0;
      if (aOwned !== bOwned) return aOwned ? -1 : 1;
      if (aQty !== bQty) return bQty - aQty;
      return compareNames(a.name, b.name);
    });
  }, [parts, partsFilter, partQuery, inventory]);

  const visibleParts = filteredParts.slice(0, partsLimit);
  const remainingParts = filteredParts.length - visibleParts.length;

  const handleSetQuery = (value: string) => {
    setSetQuery(value);
    setSetsLimit(SETS_PAGE);
  };
  const handleSetFilter = (value: SetFilter) => {
    setSetFilter(value);
    setSetsLimit(SETS_PAGE);
  };
  const handlePartQuery = (value: string) => {
    setPartQuery(value);
    setPartsLimit(PARTS_PAGE);
  };
  const handlePartsFilter = (value: PartsFilter) => {
    setPartsFilter(value);
    setPartsLimit(PARTS_PAGE);
  };

  if (loading && parts.length === 0 && sets.length === 0) return <SetSkeletons />;

  if (error && parts.length === 0 && sets.length === 0) {
    return (
      <ErrorState
        title="Catalogue Prime indisponible"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!loading && parts.length === 0 && sets.length === 0) {
    return (
      <EmptyState
        icon={<Layers className="h-5 w-5" aria-hidden="true" />}
        title="Aucune pièce Prime au catalogue"
        description="Le catalogue Warframe Market ne contient aucune pièce Prime pour le moment. Réessayez dans un instant."
        action={
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    );
  }

  return (
    <section aria-label="Objets Prime" className="space-y-4">
      <h2 className="sr-only">Pièces et ensembles Prime</h2>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatTile
          label="Pièces Prime"
          value={formatNumber(ownedPartTypes)}
          hint={`${formatNumber(ownedUnits)} unité${ownedUnits > 1 ? 's' : ''} possédée${ownedUnits > 1 ? 's' : ''}`}
          icon={<Layers className="h-4 w-4" aria-hidden="true" />}
          tone="gold"
        />
        <StatTile
          label="Valeur ducats"
          value={formatNumber(ownedDucats)}
          hint="si tout le stock était converti"
          icon={<Gem className="h-4 w-4" aria-hidden="true" />}
          tone="gold"
        />
        <StatTile
          label="Ensembles complets"
          value={`${formatNumber(completeSets)} / ${formatNumber(sets.length)}`}
          hint="ensembles Prime du catalogue"
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          tone="mint"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-2.5 text-[11px] text-coral-200">
          Certaines données Prime sont momentanément indisponibles : {error}
        </p>
      )}

      {/* Ensembles Prime */}
      <Card padded={false} className="overflow-hidden">
        <div className="space-y-3 border-b border-white/[0.06] px-4 py-4 sm:px-5">
          <div>
            <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">
              Ensembles Prime
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              La complétion se met à jour avec les quantités saisies dans « Pièces Prime » ci-dessous. Les ensembles
              presque complets sont affichés en premier.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
            <div className="relative w-full min-w-0 sm:w-[250px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={setQuery}
                onChange={(event) => handleSetQuery(event.target.value)}
                placeholder="Rechercher un ensemble ou une pièce…"
                aria-label="Rechercher un ensemble Prime"
                className="h-9 pl-9 pr-9 text-xs [&::-webkit-search-cancel-button]:hidden"
                autoComplete="off"
                spellCheck={false}
              />
              {setQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSetQuery('')}
                  aria-label="Effacer la recherche d’ensembles Prime"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <SegmentedControl
              options={setOptions}
              value={setFilter}
              onChange={handleSetFilter}
              size="sm"
              ariaLabel="Filtrer les ensembles Prime"
            />
          </div>
          <p className="text-[11px] text-slate-400" aria-live="polite">
            <span className="font-semibold text-slate-200">{formatNumber(filteredSets.length)}</span>{' '}
            ensemble{filteredSets.length > 1 ? 's' : ''} affiché{filteredSets.length > 1 ? 's' : ''} ·{' '}
            {formatNumber(visibleSets.length)} visible{visibleSets.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {sets.length === 0 ? (
            <EmptyState
              compact
              icon={<Layers className="h-5 w-5" aria-hidden="true" />}
              title="Aucun ensemble Prime"
              description="Le catalogue Warframe Market ne fournit pas d’ensemble Prime pour le moment."
            />
          ) : filteredSets.length === 0 ? (
            <EmptyState
              compact
              icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
              title="Aucun ensemble ne correspond"
              description="Changez le filtre Tous / À compléter / Complets ou le texte recherché."
            />
          ) : (
            <>
              <ul className="grid gap-3 xl:grid-cols-2" aria-label="Ensembles Prime">
                {visibleSets.map((set) => (
                  <li key={set.slug}>
                    <Card padded={false} className="flex h-full flex-col gap-3 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                          <ImageWithFallback
                            src={set.icon}
                            alt=""
                            className="h-full w-full object-contain p-1"
                            fallback={<Layers className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                            fallbackClassName="flex h-full w-full items-center justify-center"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className="font-display text-[13px] font-semibold leading-tight text-slate-50 [overflow-wrap:anywhere]"
                            title={set.name}
                          >
                            {set.name}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {set.complete ? (
                              <Badge tone="mint" icon={<CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />}>
                                Complet
                              </Badge>
                            ) : (
                              <Badge tone={set.ownedParts > 0 ? 'gold' : 'neutral'}>
                                {set.ownedParts}/{set.totalParts} pièces
                              </Badge>
                            )}
                            <span className="text-[10px] text-slate-400">
                              {formatDucats(set.totalDucats)} au total
                            </span>
                          </div>
                        </div>
                      </div>

                      <ProgressBar
                        value={set.percent}
                        label={`Complétion de ${set.name}`}
                        barClassName={set.complete ? 'from-mint-500 to-mint-300' : undefined}
                      />

                      <ul className="space-y-1" aria-label={`Pièces de ${set.name}`}>
                        {set.parts.map((part) => {
                          const done = part.missing === 0;
                          return (
                            <li
                              key={`${set.slug}:${part.key}`}
                              className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-1.5"
                            >
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 shrink-0 rounded-full',
                                  done ? 'bg-mint-300' : part.owned > 0 ? 'bg-gold-300' : 'bg-slate-600',
                                )}
                                aria-hidden="true"
                              />
                              <span
                                className="min-w-0 flex-1 truncate text-[11px] text-slate-200"
                                title={part.name}
                              >
                                {part.name}
                              </span>
                              <Badge
                                tone={done ? 'mint' : 'coral'}
                                title={done ? 'Possédé' : `Manque ${part.missing}`}
                              >
                                <span className="sr-only">{done ? 'Possédé : ' : `Manque ${part.missing} : `}</span>
                                {formatNumber(part.owned)}/{formatNumber(part.required)}
                              </Badge>
                              <span className="shrink-0 font-mono text-[10px] text-gold-300/90">
                                {part.ducats !== null ? `${formatNumber(part.ducats)} ducats` : '—'}
                              </span>
                            </li>
                          );
                        })}
                      </ul>

                      <p className="mt-auto border-t border-white/[0.05] pt-2 text-[10px] text-slate-400">
                        {set.complete
                          ? 'Toutes les pièces sont en stock.'
                          : `${formatNumber(set.missingParts.length)} pièce${set.missingParts.length > 1 ? 's' : ''} manquante${set.missingParts.length > 1 ? 's' : ''} · valeur manquante : ${formatDucats(set.missingDucats)}`}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
              {remainingSets > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSetsLimit((current) => current + SETS_PAGE)}
                  >
                    Afficher plus
                  </Button>
                  <span className="text-[11px] text-slate-400">
                    {formatNumber(remainingSets)} ensemble{remainingSets > 1 ? 's' : ''} restant
                    {remainingSets > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      {/* Pièces Prime */}
      <Card padded={false} className="overflow-hidden">
        <div className="space-y-3 border-b border-white/[0.06] px-4 py-4 sm:px-5">
          <div>
            <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">
              Pièces Prime
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Ajustez la quantité possédée de chaque pièce ou blueprint. Les pièces possédées sont affichées en
              premier.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
            <div className="relative w-full min-w-0 sm:w-[250px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={partQuery}
                onChange={(event) => handlePartQuery(event.target.value)}
                placeholder="Rechercher une pièce Prime…"
                aria-label="Rechercher une pièce Prime"
                className="h-9 pl-9 pr-9 text-xs [&::-webkit-search-cancel-button]:hidden"
                autoComplete="off"
                spellCheck={false}
              />
              {partQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => handlePartQuery('')}
                  aria-label="Effacer la recherche de pièces Prime"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <SegmentedControl
              options={partFilterOptions}
              value={partsFilter}
              onChange={handlePartsFilter}
              size="sm"
              ariaLabel="Filtrer les pièces Prime"
            />
          </div>
          <p className="text-[11px] text-slate-400" aria-live="polite">
            <span className="font-semibold text-slate-200">{formatNumber(filteredParts.length)}</span>{' '}
            pièce{filteredParts.length > 1 ? 's' : ''} · {formatNumber(ownedPartTypes)} possédée
            {ownedPartTypes > 1 ? 's' : ''}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          {filteredParts.length === 0 ? (
            <EmptyState
              compact
              icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
              title="Aucune pièce Prime ne correspond"
              description="Changez le filtre Toutes / Possédées ou le texte recherché."
            />
          ) : (
            <>
              <ul className="grid gap-2.5" aria-label="Liste des pièces Prime">
                {visibleParts.map((part) => {
                  const quantity = countOf(inventory, part.key);
                  return (
                    <li
                      key={part.key}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.03]">
                          <ImageWithFallback
                            src={part.icon}
                            alt=""
                            className="h-full w-full object-contain p-1"
                            fallback={<Gem className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                            fallbackClassName="flex h-full w-full items-center justify-center"
                          />
                        </span>
                        <div className="min-w-[130px] flex-1">
                          <p
                            className="truncate text-xs font-medium text-slate-100"
                            title={part.name}
                          >
                            {part.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {part.isBlueprint && <Badge tone="gold">Blueprint</Badge>}
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-gold-300">
                              <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                              {formatDucats(part.ducats)}
                            </span>
                            {quantity > 0 && <Badge tone="mint">Possédé ×{formatNumber(quantity)}</Badge>}
                          </div>
                        </div>

                        <div className="ml-auto flex shrink-0 items-center gap-1">
                          <a
                            href={marketItemUrl(part.slug)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Ouvrir ${part.name} sur Warframe Market`}
                            title="Ouvrir sur Warframe Market"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-gold-200"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>

                          <div
                            role="group"
                            aria-label={`Stock de ${part.name}`}
                            className="flex shrink-0 items-center gap-1"
                          >
                            <button
                              type="button"
                              aria-label={`Diminuer la quantité de ${part.name}`}
                              onClick={() => setInventoryCount(part.key, Math.max(0, quantity - 1))}
                              disabled={quantity <= 0}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={MAX_QUANTITY}
                              inputMode="numeric"
                              value={quantity}
                              onChange={(event) => {
                                const raw = event.target.value;
                                setInventoryCount(part.key, raw === '' ? 0 : clampQuantity(Number(raw)));
                              }}
                              aria-label={`Quantité de ${part.name}`}
                              className="h-7 w-[68px] rounded-lg border border-white/10 bg-white/[0.04] px-1 text-center font-mono text-[11px] text-slate-100 transition focus:border-ice-400/60 focus:ring-2 focus:ring-ice-400/25"
                            />
                            <button
                              type="button"
                              aria-label={`Augmenter la quantité de ${part.name}`}
                              onClick={() => setInventoryCount(part.key, Math.min(MAX_QUANTITY, quantity + 1))}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Retirer ${part.name} du stock`}
                            onClick={() => setInventoryCount(part.key, 0)}
                            disabled={quantity <= 0}
                            title="Retirer du stock"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-coral-400/10 hover:text-coral-400 disabled:pointer-events-none disabled:opacity-35"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {remainingParts > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setPartsLimit((current) => current + PARTS_PAGE)}
                  >
                    Afficher plus
                  </Button>
                  <span className="text-[11px] text-slate-400">
                    {formatNumber(remainingParts)} pièce{remainingParts > 1 ? 's' : ''} restante
                    {remainingParts > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <p className="flex items-start gap-2 px-0.5 text-[11px] leading-relaxed text-slate-400">
        <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
        Quantités locales, conservées sur cet appareil et jamais lues dans le jeu. La valeur en ducats est
        indicative (catalogue Warframe Market).
      </p>
    </section>
  );
}
