import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Layers,
  Lock,
  Minus,
  Plus,
  Search,
  SearchX,
  Sparkles,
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
  SegmentedControl,
  Skeleton,
  StatTile,
  type BadgeTone,
  type SegmentOption,
} from '@/components/ui';
import { formatNumber } from '@/lib/utils';
import { normalizeForSearch } from '@/features/arsenal/arsenalModel';
import { marketItemUrl } from '@/features/market/marketApi';
import { MAX_INVENTORY_COUNT } from '@/features/foundry/foundryModel';
import { useAppStore } from '@/store/useAppStore';
import { compareNames, type ModArcaneEntry } from './inventoryModel';

const MAX_QUANTITY = MAX_INVENTORY_COUNT;
const PAGE_SIZE = 60;

type KindFilter = 'all' | 'mod' | 'arcane';
type PossessionFilter = 'all' | 'owned';

export interface ModsArcanesTabProps {
  entries: ModArcaneEntry[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const RARITY_LABELS: Record<string, string> = {
  common: 'Commun',
  uncommon: 'Peu commun',
  rare: 'Rare',
  legendary: 'Légendaire',
  peculiar: 'Particulier',
};

const RARITY_TONES: Record<string, BadgeTone> = {
  common: 'neutral',
  uncommon: 'mint',
  rare: 'amber',
  legendary: 'gold',
  peculiar: 'violet',
};

function countOf(inventory: Record<string, number>, key: string): number {
  const raw = inventory[key];
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_QUANTITY, Math.max(0, Math.floor(value)));
}

function rarityInfo(entry: ModArcaneEntry): { label: string; tone: BadgeTone } | null {
  const fromField = typeof entry.rarity === 'string' ? entry.rarity.toLowerCase() : '';
  const fromTags =
    (entry.tags ?? []).find((tag) => Object.prototype.hasOwnProperty.call(RARITY_LABELS, tag)) ?? '';
  const raw = fromField || fromTags;
  if (!raw) return null;
  const label = RARITY_LABELS[raw] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
  return { label, tone: RARITY_TONES[raw] ?? 'neutral' };
}

function ModsSkeletons() {
  return (
    <section aria-label="Mods et arcanes" className="space-y-4" role="status" aria-live="polite">
      <span className="sr-only">Chargement du catalogue des mods et arcanes…</span>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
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
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-9 w-56 rounded-xl" />
        </div>
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 rounded-xl border border-white/[0.06] p-2.5">
            <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-2.5 w-1/4" />
            </div>
            <Skeleton className="h-7 w-28 rounded-lg" />
          </div>
        ))}
      </Card>
    </section>
  );
}

export default function ModsArcanesTab({ entries, loading, error, onRetry }: ModsArcanesTabProps) {
  const inventory = useAppStore((state) => state.inventory);
  const setInventoryCount = useAppStore((state) => state.setInventoryCount);

  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [possession, setPossession] = useState<PossessionFilter>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const { modEntries, arcaneEntries, ownedModTypes, modCopies, ownedArcaneTypes, arcaneCopies } = useMemo(() => {
    const mods = entries.filter((entry) => entry.kind === 'mod');
    const arcanes = entries.filter((entry) => entry.kind === 'arcane');
    let ownedMods = 0;
    let modCopiesCount = 0;
    for (const entry of mods) {
      const quantity = countOf(inventory, entry.key);
      if (quantity > 0) {
        ownedMods += 1;
        modCopiesCount += quantity;
      }
    }
    let ownedArcanes = 0;
    let arcaneCopiesCount = 0;
    for (const entry of arcanes) {
      const quantity = countOf(inventory, entry.key);
      if (quantity > 0) {
        ownedArcanes += 1;
        arcaneCopiesCount += quantity;
      }
    }
    return {
      modEntries: mods,
      arcaneEntries: arcanes,
      ownedModTypes: ownedMods,
      modCopies: modCopiesCount,
      ownedArcaneTypes: ownedArcanes,
      arcaneCopies: arcaneCopiesCount,
    };
  }, [entries, inventory]);

  const ownedTypes = ownedModTypes + ownedArcaneTypes;
  const ownedCopies = modCopies + arcaneCopies;

  const kindOptions: SegmentOption<KindFilter>[] = [
    { value: 'all', label: 'Tous', count: entries.length },
    { value: 'mod', label: 'Mods', count: modEntries.length },
    { value: 'arcane', label: 'Arcanes', count: arcaneEntries.length },
  ];

  const possessionOptions: SegmentOption<PossessionFilter>[] = [
    { value: 'all', label: 'Tous', count: entries.length },
    { value: 'owned', label: 'Possédés', count: ownedTypes },
  ];

  const filtered = useMemo(() => {
    const tokens = normalizeForSearch(query).split(/\s+/).filter(Boolean);
    const list = entries.filter((entry) => {
      if (kindFilter !== 'all' && entry.kind !== kindFilter) return false;
      if (possession === 'owned' && countOf(inventory, entry.key) <= 0) return false;
      if (tokens.length === 0) return true;
      const rarity = rarityInfo(entry)?.label ?? '';
      const haystack = normalizeForSearch(
        `${entry.name} ${entry.englishName} ${entry.slug} ${(entry.aliases ?? []).join(' ')} ${(entry.tags ?? []).join(' ')} ${
          entry.kind === 'mod' ? 'mod' : 'arcane'
        } ${rarity}${
          typeof entry.maxRank === 'number' && entry.maxRank > 0 ? ` rang ${entry.maxRank} rang max ${entry.maxRank}` : ''
        }`,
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
  }, [entries, kindFilter, possession, query, inventory]);

  const visible = filtered.slice(0, limit);
  const remaining = filtered.length - visible.length;

  const handleKind = (value: KindFilter) => {
    setKindFilter(value);
    setLimit(PAGE_SIZE);
  };
  const handlePossession = (value: PossessionFilter) => {
    setPossession(value);
    setLimit(PAGE_SIZE);
  };
  const handleQuery = (value: string) => {
    setQuery(value);
    setLimit(PAGE_SIZE);
  };

  if (loading && entries.length === 0) return <ModsSkeletons />;

  if (error && entries.length === 0) {
    return (
      <ErrorState
        title="Catalogue des mods et arcanes indisponible"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!loading && entries.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
        title="Aucun mod ni arcane au catalogue"
        description="Le catalogue Warframe Market ne contient aucun mod ni arcane pour le moment. Réessayez dans un instant."
        action={
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    );
  }

  return (
    <section aria-label="Mods et arcanes" className="space-y-4">
      <h2 className="sr-only">Mods et arcanes possédés</h2>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <StatTile
          label="Mods"
          value={formatNumber(ownedModTypes)}
          hint={`${formatNumber(modCopies)} copie${modCopies > 1 ? 's' : ''} · ${formatNumber(modEntries.length)} mods au catalogue`}
          icon={<Layers className="h-4 w-4" aria-hidden="true" />}
          tone="violet"
        />
        <StatTile
          label="Arcanes"
          value={formatNumber(ownedArcaneTypes)}
          hint={`${formatNumber(arcaneCopies)} copie${arcaneCopies > 1 ? 's' : ''} · ${formatNumber(arcaneEntries.length)} arcanes au catalogue`}
          icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
          tone="gold"
        />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-2.5 text-[11px] text-coral-200"
        >
          Certaines données sont momentanément indisponibles : {error}
        </p>
      )}

      <Card padded={false} className="overflow-hidden">
        <div className="space-y-3 border-b border-white/[0.06] px-4 py-4 sm:px-5">
          <div>
            <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">
              Mods & arcanes
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Suivez vos copies de mods et d’arcanes. Les objets possédés sont affichés en premier.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="relative w-full min-w-0 sm:w-[300px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(event) => handleQuery(event.target.value)}
                placeholder="Rechercher un mod, un arcane, une rareté…"
                aria-label="Rechercher un mod ou un arcane"
                className="h-9 pl-9 pr-9 text-xs [&::-webkit-search-cancel-button]:hidden"
                autoComplete="off"
                spellCheck={false}
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleQuery('')}
                  aria-label="Effacer la recherche de mods et arcanes"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
              <SegmentedControl
                options={kindOptions}
                value={kindFilter}
                onChange={handleKind}
                size="sm"
                ariaLabel="Filtrer par type d’objet"
              />
              <SegmentedControl
                options={possessionOptions}
                value={possession}
                onChange={handlePossession}
                size="sm"
                ariaLabel="Filtrer les mods et arcanes par possession"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-400" aria-live="polite">
            <span className="font-semibold text-slate-200">{formatNumber(filtered.length)}</span>{' '}
            objet{filtered.length > 1 ? 's' : ''} · {formatNumber(ownedTypes)} possédé
            {ownedTypes > 1 ? 's' : ''} ({formatNumber(ownedCopies)} copie{ownedCopies > 1 ? 's' : ''})
          </p>
        </div>

        <div className="p-4 sm:p-5">
          {filtered.length === 0 ? (
            possession === 'owned' && entries.length > 0 ? (
              <EmptyState
                compact
                icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
                title="Aucun mod ni arcane possédé"
                description="Passez le filtre sur « Tous » puis augmentez la quantité d’un objet pour l’ajouter à votre stock."
                action={
                  <Button size="sm" variant="secondary" onClick={() => handlePossession('all')}>
                    Voir tous les objets
                  </Button>
                }
              />
            ) : (
              <EmptyState
                compact
                icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
                title="Aucun objet ne correspond"
                description="Changez le type (Tous / Mods / Arcanes), le filtre de possession ou le texte recherché."
              />
            )
          ) : (
            <>
              <ul className="grid gap-2.5" aria-label="Liste des mods et arcanes">
                {visible.map((entry) => {
                  const quantity = countOf(inventory, entry.key);
                  const rarity = rarityInfo(entry);
                  return (
                    <li
                      key={entry.key}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.03]">
                          <ImageWithFallback
                            src={entry.icon}
                            alt=""
                            className="h-full w-full object-contain p-1"
                            fallback={
                              entry.kind === 'mod' ? (
                                <Layers className="h-4 w-4 text-slate-400" aria-hidden="true" />
                              ) : (
                                <Sparkles className="h-4 w-4 text-slate-400" aria-hidden="true" />
                              )
                            }
                            fallbackClassName="flex h-full w-full items-center justify-center"
                          />
                        </span>
                        <div className="min-w-[140px] flex-1">
                          <p
                            className="truncate text-xs font-medium text-slate-100"
                            title={entry.name}
                          >
                            {entry.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge tone={entry.kind === 'mod' ? 'violet' : 'gold'}>
                              {entry.kind === 'mod' ? 'Mod' : 'Arcane'}
                            </Badge>
                            {rarity && <Badge tone={rarity.tone}>{rarity.label}</Badge>}
                            {typeof entry.maxRank === 'number' && entry.maxRank > 0 && (
                              <span
                                className="text-[10px] text-slate-400"
                                title="Rang maximal du mod ; les rangs possédés ne sont pas suivis."
                              >
                                Rang max possible {entry.maxRank}
                              </span>
                            )}
                            {quantity > 0 && <Badge tone="mint">Possédé ×{formatNumber(quantity)}</Badge>}
                          </div>
                        </div>

                        <div className="ml-auto flex shrink-0 items-center gap-1">
                          <a
                            href={marketItemUrl(entry.slug)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Ouvrir ${entry.name} sur Warframe Market`}
                            title="Ouvrir sur Warframe Market"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-gold-200"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>

                          <div
                            role="group"
                            aria-label={`Stock de ${entry.name}`}
                            className="flex shrink-0 items-center gap-1"
                          >
                            <button
                              type="button"
                              aria-label={`Diminuer la quantité de ${entry.name}`}
                              onClick={() => setInventoryCount(entry.key, Math.max(0, quantity - 1))}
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
                                setInventoryCount(entry.key, raw === '' ? 0 : clampQuantity(Number(raw)));
                              }}
                              aria-label={`Quantité de ${entry.name}`}
                              className="h-7 w-[68px] rounded-lg border border-white/10 bg-white/[0.04] px-1 text-center font-mono text-[11px] text-slate-100 transition focus:border-ice-400/60 focus:ring-2 focus:ring-ice-400/25"
                            />
                            <button
                              type="button"
                              aria-label={`Augmenter la quantité de ${entry.name}`}
                              onClick={() => setInventoryCount(entry.key, Math.min(MAX_QUANTITY, quantity + 1))}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Retirer ${entry.name} du stock`}
                            onClick={() => setInventoryCount(entry.key, 0)}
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

              {remaining > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setLimit((current) => current + PAGE_SIZE)}
                  >
                    Afficher plus
                  </Button>
                  <span className="text-[11px] text-slate-400">
                    {formatNumber(remaining)} objet{remaining > 1 ? 's' : ''} restant
                    {remaining > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <p className="flex items-start gap-2 px-0.5 text-[11px] leading-relaxed text-slate-400">
        <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
        Copies possédées, tous rangs confondus : les quantités restent locales et ne sont jamais lues dans le jeu.
      </p>
    </section>
  );
}
