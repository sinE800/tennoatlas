import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gem,
  Layers,
  Lock,
  Plus,
  Search,
  SearchX,
  Sparkles,
  Target,
  Users,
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
  Select,
  Skeleton,
  StatTile,
  type BadgeTone,
  type SegmentOption,
} from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import { normalizeForSearch } from '@/features/arsenal/arsenalModel';
import { MAX_INVENTORY_COUNT } from '@/features/foundry/foundryModel';
import { QuantityStepper } from '@/features/foundry/FoundryBits';
import { useAppStore } from '@/store/useAppStore';
import {
  CURRENCY_KEYS,
  CURRENCY_LABELS,
  RELIC_REFINEMENTS,
  RELIC_REFINEMENT_COSTS,
  RELIC_REFINEMENT_LABELS,
  chanceWithSquad,
  expectedDucats,
  refineCost,
  relicInventoryKey,
  runsForAtLeastChance,
  summarizeRelics,
  voidTracesCap,
  type RelicEntry,
  type RelicRefinement,
  type RelicReward,
} from './inventoryModel';

export interface RelicsTabProps {
  relics: RelicEntry[];
  loading: boolean;
  error: string | null;
  /** Erreur de rafraîchissement alors que des reliques en cache restent affichées. */
  warning?: string | null;
  onRetry: () => void;
}

type TierFilter = string;
type PlayerCount = '1' | '2' | '3' | '4';

function tierTone(tier: string): BadgeTone {
  switch (tier.toLowerCase()) {
    case 'lith':
      return 'ice';
    case 'meso':
      return 'violet';
    case 'neo':
      return 'mint';
    case 'axi':
      return 'gold';
    case 'requiem':
      return 'coral';
    case 'vanguard':
      return 'amber';
    default:
      return 'neutral';
  }
}

function rarityLabel(rarity: string): string {
  switch (rarity.toLowerCase()) {
    case 'common':
      return 'Commun';
    case 'uncommon':
      return 'Peu commun';
    case 'rare':
      return 'Rare';
    default:
      return rarity || 'Inconnue';
  }
}

function rarityTone(rarity: string): BadgeTone {
  switch (rarity.toLowerCase()) {
    case 'common':
      return 'neutral';
    case 'uncommon':
      return 'ice';
    case 'rare':
      return 'gold';
    default:
      return 'violet';
  }
}

function formatChance(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(2).replace('.', ',')} %`;
}

function parseInteger(value: string, min: number, max: number): number {
  if (value.trim() === '') return min;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

function relicHaystack(relic: RelicEntry): string {
  return normalizeForSearch(
    `${relic.displayName} ${relic.name} ${relic.englishName} ${relic.tier} ${relic.code} ${relic.slug}`,
  );
}

function RelicThumb({ relic, size = 'md' }: { relic: RelicEntry; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-9 w-9' : 'h-11 w-11';
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.03]',
        box,
      )}
    >
      <ImageWithFallback
        src={relic.icon}
        alt=""
        className="h-full w-full object-contain p-1"
        fallback={<Gem className="h-4 w-4 text-gold-300/70" aria-hidden="true" />}
        fallbackClassName="flex h-full w-full items-center justify-center"
      />
    </div>
  );
}

function RewardsList({
  rewards,
  inventory,
}: {
  rewards: RelicReward[];
  inventory: Record<string, number>;
}) {
  if (rewards.length === 0) {
    return (
      <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs text-slate-400">
        Aucune récompense n’est publiée pour ce raffinement.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-white/[0.02]">
      {rewards.map((reward, index) => {
        const owned = reward.key ? (inventory[reward.key] ?? 0) : 0;
        return (
          <li key={`${reward.slug ?? reward.englishName}-${index}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
            <div className="min-w-0 flex-1 basis-[180px]">
              <p className="text-xs font-medium leading-snug text-slate-100 [overflow-wrap:anywhere]">{reward.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge tone={rarityTone(reward.rarity)}>{rarityLabel(reward.rarity)}</Badge>
                {owned > 0 && (
                  <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                    Possédé ×{formatNumber(owned)}
                  </Badge>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="min-w-[58px] text-right text-ice-200">
                <span className="sr-only">Chance : </span>
                {formatChance(reward.chance)}
              </span>
              <span className="min-w-[68px] text-right text-gold-300">
                <span className="sr-only">Valeur : </span>
                {reward.ducats !== null ? `${formatNumber(reward.ducats)} ducats` : '—'}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function RelicsTab({ relics, loading, error, warning, onRetry }: RelicsTabProps) {
  const inventory = useAppStore((state) => state.inventory);
  const setInventoryCount = useAppStore((state) => state.setInventoryCount);

  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [ownedQuery, setOwnedQuery] = useState('');
  const [addQuery, setAddQuery] = useState('');
  const [ownedLimit, setOwnedLimit] = useState(60);
  const [addLimit, setAddLimit] = useState(40);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [selectedRefinement, setSelectedRefinement] = useState<RelicRefinement>('intact');
  const [refinementTouched, setRefinementTouched] = useState(false);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [players, setPlayers] = useState<PlayerCount>('1');
  const [masteryRank, setMasteryRank] = useState(10);
  const [notice, setNotice] = useState<string | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);

  const countOf = (relic: RelicEntry, refinement: RelicRefinement): number =>
    inventory[relicInventoryKey(relic.slug, refinement)] ?? 0;

  /** Raffinement possédé le plus haut (Radieuse d’abord), sinon le premier disponible. */
  const defaultRefinement = (relic: RelicEntry): RelicRefinement => {
    const owned = [...relic.refinements].reverse().find((refinement) => countOf(relic, refinement) > 0);
    return owned ?? relic.refinements[0] ?? 'intact';
  };

  const ownedRelics = useMemo(
    () =>
      relics.filter((relic) =>
        relic.refinements.some((refinement) => (inventory[relicInventoryKey(relic.slug, refinement)] ?? 0) > 0),
      ),
    [relics, inventory],
  );

  const tiers = useMemo(() => {
    const seen: string[] = [];
    for (const relic of relics) {
      if (!seen.includes(relic.tier)) seen.push(relic.tier);
    }
    return seen;
  }, [relics]);

  const summary = useMemo(() => summarizeRelics(relics, inventory), [relics, inventory]);
  const tierCountMap = useMemo(
    () => new Map(summary.byTier.map((entry) => [entry.tier, entry.count])),
    [summary.byTier],
  );

  const traces = inventory[CURRENCY_KEYS['void-traces']] ?? 0;
  const tracesLabel = CURRENCY_LABELS['void-traces'];
  const tracesCap = voidTracesCap(masteryRank);

  const selectedRelic = useMemo(() => {
    const explicit = selectedSlug ? relics.find((relic) => relic.slug === selectedSlug) : undefined;
    return explicit ?? ownedRelics[0] ?? null;
  }, [relics, ownedRelics, selectedSlug]);

  // Sans choix explicite (ouverture de l’onglet, relique auto-sélectionnée), on
  // affiche le raffinement le plus haut possédé.
  const activeRefinement: RelicRefinement = selectedRelic
    ? refinementTouched && selectedRelic.refinements.includes(selectedRefinement)
      ? selectedRefinement
      : defaultRefinement(selectedRelic)
    : 'intact';

  useEffect(() => {
    setTargetIndex(null);
  }, [selectedRelic?.slug, activeRefinement]);

  useEffect(() => {
    setOwnedLimit(60);
  }, [ownedQuery, tierFilter]);

  useEffect(() => {
    setAddLimit(40);
  }, [addQuery]);

  const filteredOwned = useMemo(() => {
    const tokens = normalizeForSearch(ownedQuery).split(/\s+/).filter(Boolean);
    return ownedRelics.filter((relic) => {
      if (tierFilter === 'vaulted') {
        if (!relic.vaulted) return false;
      } else if (tierFilter !== 'all' && relic.tier !== tierFilter) {
        return false;
      }
      if (tokens.length === 0) return true;
      const haystack = relicHaystack(relic);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [ownedRelics, ownedQuery, tierFilter]);

  const addMatches = useMemo(() => {
    const tokens = normalizeForSearch(addQuery).split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];
    return relics.filter((relic) => {
      const haystack = relicHaystack(relic);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [relics, addQuery]);

  const rewards = selectedRelic ? (selectedRelic.rewards[activeRefinement] ?? []) : [];
  const expected = useMemo(() => expectedDucats(rewards), [rewards]);
  const targetReward = targetIndex !== null ? (rewards[targetIndex] ?? null) : null;
  const squadSize = Number(players);
  const targetSquadChance = targetReward ? chanceWithSquad(targetReward.chance, squadSize) : null;
  // En escouade, les essais portent sur la chance cumulée des N joueurs (même relique).
  const targetRuns = targetReward
    ? runsForAtLeastChance(squadSize > 1 && targetSquadChance !== null ? targetSquadChance : targetReward.chance, 90)
    : null;
  const targetSoloRuns = targetReward ? runsForAtLeastChance(targetReward.chance, 90) : null;

  const selectedCopies = selectedRelic
    ? selectedRelic.refinements.reduce((sum, refinement) => sum + countOf(selectedRelic, refinement), 0)
    : 0;
  const radiantPlanCost = selectedRelic
    ? selectedRelic.refinements.reduce(
        (sum, refinement) => sum + countOf(selectedRelic, refinement) * refineCost(refinement, 'radiant'),
        0,
      )
    : 0;
  const radiantPlanReady = traces >= radiantPlanCost;
  // Requiem Eterna n’a qu’un état (Intacte) : aucun raffinage possible.
  const refinable = Boolean(selectedRelic && selectedRelic.refinements.includes('radiant'));

  const tierOptions: SegmentOption<TierFilter>[] = [
    { value: 'all', label: 'Tout', count: summary.total },
    ...tiers.map((tier) => ({ value: tier as TierFilter, label: tier, count: tierCountMap.get(tier) ?? 0 })),
    ...(summary.vaulted > 0 || tierFilter === 'vaulted'
      ? [{ value: 'vaulted' as TierFilter, label: 'Voûtées', count: summary.vaulted }]
      : []),
  ];

  const refinementOptions: SegmentOption<RelicRefinement>[] = selectedRelic
    ? selectedRelic.refinements.map((refinement) => ({
        value: refinement,
        label: RELIC_REFINEMENT_LABELS[refinement],
        count: countOf(selectedRelic, refinement),
      }))
    : [];

  const playerOptions: SegmentOption<PlayerCount>[] = [
    { value: '1', label: 'Solo' },
    { value: '2', label: '2' },
    { value: '3', label: '3' },
    { value: '4', label: '4' },
  ];

  const focusAddSearch = () => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    addInputRef.current?.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    addInputRef.current?.focus();
  };

  const handleAdd = (relic: RelicEntry, refinement: RelicRefinement) => {
    const current = countOf(relic, refinement);
    const next = Math.min(MAX_INVENTORY_COUNT, current + 1);
    const key = relicInventoryKey(relic.slug, refinement);
    setInventoryCount(key, next);
    if ((useAppStore.getState().inventory[key] ?? 0) !== next) {
      setNotice('Limite de 5 000 entrées atteinte : cette relique n’a pas été ajoutée.');
      return;
    }
    setSelectedSlug(relic.slug);
    setSelectedRefinement(refinement);
    setRefinementTouched(true);
    setNotice(`${relic.displayName} (${RELIC_REFINEMENT_LABELS[refinement]}) ajoutée : ${formatNumber(next)} en stock.`);
  };

  if (loading) {
    return (
      <section aria-labelledby="inventory-relics-heading" className="space-y-4" role="status" aria-label="Chargement des reliques">
        <h2 id="inventory-relics-heading" className="sr-only">
          Reliques du Néant
        </h2>
        <Card className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[74px] w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-9 w-full max-w-xl rounded-xl" />
        </Card>
        <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-[520px] w-full rounded-2xl" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-labelledby="inventory-relics-heading" className="space-y-4">
        <h2 id="inventory-relics-heading" className="sr-only">
          Reliques du Néant
        </h2>
        <ErrorState title="Reliques indisponibles" message={error} onRetry={onRetry} />
      </section>
    );
  }

  if (relics.length === 0) {
    return (
      <section aria-labelledby="inventory-relics-heading" className="space-y-4">
        <h2 id="inventory-relics-heading" className="sr-only">
          Reliques du Néant
        </h2>
        <EmptyState
          icon={<Gem className="h-5 w-5" aria-hidden="true" />}
          title="Catalogue de reliques vide"
          description="Les données de reliques n’ont pas pu être chargées. Réessayez dans un instant."
          action={
            <Button size="sm" variant="secondary" onClick={onRetry}>
              Réessayer
            </Button>
          }
        />
      </section>
    );
  }

  const visibleOwned = filteredOwned.slice(0, ownedLimit);
  const visibleAdd = addMatches.slice(0, addLimit);

  return (
    <section aria-labelledby="inventory-relics-heading" className="space-y-4">
      <h2 id="inventory-relics-heading" className="sr-only">
        Reliques du Néant
      </h2>

      {warning && (
        <p
          role="alert"
          className="rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-2.5 text-[11px] text-coral-200"
        >
          Reliques en cache affichées : {warning}
        </p>
      )}

      {/* Synthèse */}
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label-caps text-gold-300/90">Reliques du Néant</p>
            <h3 className="mt-1 font-display text-base font-semibold tracking-tight text-slate-50">
              Votre stock, palier par palier
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {formatNumber(relics.length)} reliques au catalogue · {formatNumber(ownedRelics.length)} possédée
              {ownedRelics.length > 1 ? 's' : ''} · quantités stockées sur cet appareil.
            </p>
          </div>
          <Badge tone="neutral" icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}>
            {formatNumber(relics.length)} reliques WFCD + Warframe Market
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <StatTile
            label="Reliques possédées"
            value={formatNumber(summary.total)}
            hint={`${formatNumber(summary.distinct)} référence${summary.distinct > 1 ? 's' : ''} distincte${summary.distinct > 1 ? 's' : ''}`}
            icon={<Layers className="h-4 w-4" aria-hidden="true" />}
            tone="gold"
          />
          <StatTile
            label="Valeur estimée"
            value={`${formatNumber(summary.ducats)} ducats`}
            hint="valeur moyenne des récompenses"
            icon={<Gem className="h-4 w-4" aria-hidden="true" />}
            tone="violet"
          />
          <StatTile
            label="Voûtées"
            value={formatNumber(summary.vaulted)}
            hint="copies de reliques voûtées"
            icon={<Lock className="h-4 w-4" aria-hidden="true" />}
            tone="coral"
          />
          <StatTile
            label={tracesLabel}
            value={formatNumber(traces)}
            hint={`plafond MR ${masteryRank} : ${formatNumber(tracesCap)}`}
            icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            tone="ice"
          />
        </div>

        <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-400">Filtrer « Mes reliques » (copies) :</p>
          <SegmentedControl
            options={tierOptions}
            value={tierFilter}
            onChange={setTierFilter}
            size="sm"
            ariaLabel="Filtrer les reliques par palier"
          />
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="contents xl:block xl:min-w-0 xl:space-y-4">
          {/* Mes reliques */}
          <Card className="order-1 space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Mes reliques</h3>
                <p className="mt-1 text-xs text-slate-400" aria-live="polite">
                  {formatNumber(filteredOwned.length)} relique{filteredOwned.length > 1 ? 's' : ''} affichée
                  {filteredOwned.length > 1 ? 's' : ''}
                  {tierFilter === 'vaulted'
                    ? ' · voûtées'
                    : tierFilter !== 'all'
                      ? ` · palier ${tierFilter}`
                      : ''}
                </p>
              </div>
              <div className="relative min-w-0 lg:w-[240px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <Input
                  type="search"
                  value={ownedQuery}
                  onChange={(event) => setOwnedQuery(event.target.value)}
                  placeholder="Filtrer mes reliques…"
                  aria-label="Rechercher dans mes reliques"
                  className="h-9 pl-9 pr-9 text-xs [&::-webkit-search-cancel-button]:hidden"
                  autoComplete="off"
                  spellCheck={false}
                />
                {ownedQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOwnedQuery('')}
                    aria-label="Effacer la recherche dans mes reliques"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {ownedRelics.length === 0 ? (
              <EmptyState
                icon={<Gem className="h-5 w-5" aria-hidden="true" />}
                title="Votre stock de reliques est vide"
                description="Ajoutez vos reliques avec la recherche ci-dessous : choisissez le palier, le nom et le raffinement, puis « + »."
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={focusAddSearch}
                  >
                    Ajouter une relique
                  </Button>
                }
                compact
              />
            ) : filteredOwned.length === 0 ? (
              <EmptyState
                icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
                title="Aucune relique ne correspond"
                description="Changez de palier ou effacez le texte recherché."
                compact
              />
            ) : (
              <>
                <ul className="space-y-2">
                  {visibleOwned.map((relic) => {
                    const isSelected = selectedRelic?.slug === relic.slug;
                    return (
                      <li key={relic.slug}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSlug(relic.slug);
                            setSelectedRefinement(defaultRefinement(relic));
                            setRefinementTouched(true);
                          }}
                          aria-pressed={isSelected}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition',
                            isSelected
                              ? 'border-gold-400/40 bg-gold-400/[0.07] shadow-[0_0_0_1px_rgba(229,183,108,0.12)]'
                              : 'border-white/[0.07] bg-white/[0.025] hover:border-white/15 hover:bg-white/[0.05]',
                          )}
                        >
                          <span className="sr-only">Sélectionner </span>
                          <RelicThumb relic={relic} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-slate-100">{relic.displayName}</span>
                              <Badge tone={tierTone(relic.tier)}>{relic.tier}</Badge>
                              {relic.vaulted && (
                                <Badge tone="coral" icon={<Lock className="h-2.5 w-2.5" aria-hidden="true" />}>
                                  Voûtée
                                </Badge>
                              )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {relic.refinements.map((refinement) => {
                                const count = countOf(relic, refinement);
                                if (count <= 0) return null;
                                return (
                                  <span
                                    key={refinement}
                                    className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-black/25 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                                  >
                                    <span className="text-slate-400">{RELIC_REFINEMENT_LABELS[refinement]}</span>
                                    <span className="font-semibold text-gold-200">{formatNumber(count)}</span>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {filteredOwned.length > ownedLimit && (
                  <div className="flex justify-center">
                    <Button size="sm" variant="secondary" onClick={() => setOwnedLimit((limit) => limit + 60)}>
                      Afficher plus ({formatNumber(filteredOwned.length - ownedLimit)} restantes)
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>

          {/* Ajouter une relique */}
          <Card className="order-3 space-y-4 p-4 sm:p-5 xl:order-none">
            <div>
              <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Ajouter une relique</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Recherchez parmi les {formatNumber(relics.length)} reliques du catalogue (nom, code ou palier), puis ajoutez
                le raffinement possédé.
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                ref={addInputRef}
                type="search"
                value={addQuery}
                onChange={(event) => setAddQuery(event.target.value)}
                placeholder="Ex. Axi A1, Lith, Requiem Eterna…"
                aria-label="Rechercher une relique à ajouter"
                className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
                autoComplete="off"
                spellCheck={false}
              />
              {addQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAddQuery('')}
                  aria-label="Effacer la recherche de relique"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {notice && (
              <p role="status" aria-live="polite" className="flex items-center gap-2 text-[11px] text-mint-200">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {notice}
              </p>
            )}

            {addQuery.trim().length === 0 ? (
              <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs leading-relaxed text-slate-400">
                Tapez un nom ou un code (par exemple « Axi A1 », « Lith » ou « Requiem Eterna ») pour retrouver une relique.
                Vous pouvez aussi filtrer votre stock par palier ci-dessus.
              </p>
            ) : addMatches.length === 0 ? (
              <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs text-slate-400">
                Aucune relique trouvée. Vérifiez l’orthographe, le code ou le palier (par exemple « Axi A1 » ou
                « Requiem Eterna »).
              </p>
            ) : (
              <>
                <p className="text-[11px] text-slate-400" aria-live="polite">
                  {formatNumber(addMatches.length)} résultat{addMatches.length > 1 ? 's' : ''}
                  {addMatches.length > addLimit ? ` · ${formatNumber(addLimit)} affichés` : ''}
                </p>
                <ul className="space-y-2">
                  {visibleAdd.map((relic) => {
                    const isSelected = selectedRelic?.slug === relic.slug;
                    return (
                      <li
                        key={relic.slug}
                        className={cn(
                          'rounded-xl border px-3 py-2.5 transition',
                          isSelected ? 'border-gold-400/35 bg-gold-400/[0.05]' : 'border-white/[0.07] bg-white/[0.025]',
                        )}
                      >
                        <div className="flex items-start gap-2.5">
                          <RelicThumb relic={relic} size="sm" />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSlug(relic.slug);
                                setSelectedRefinement(defaultRefinement(relic));
                                setRefinementTouched(true);
                              }}
                              aria-label={`Voir ${relic.displayName}`}
                              className="text-left text-xs font-semibold text-slate-100 underline-offset-2 hover:text-gold-200 hover:underline"
                            >
                              {relic.displayName}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <Badge tone={tierTone(relic.tier)}>{relic.tier}</Badge>
                              {relic.vaulted && (
                                <Badge tone="coral" icon={<Lock className="h-2.5 w-2.5" aria-hidden="true" />}>
                                  Voûtée
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {relic.refinements.map((refinement) => {
                            const current = countOf(relic, refinement);
                            const label = RELIC_REFINEMENT_LABELS[refinement];
                            return (
                              <button
                                key={refinement}
                                type="button"
                                onClick={() => handleAdd(relic, refinement)}
                                disabled={current >= MAX_INVENTORY_COUNT}
                                aria-label={`Ajouter ${relic.displayName} ${label}`}
                                title={`Ajouter ${label} (stock actuel : ${formatNumber(current)})`}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-[10px] font-medium text-slate-300 transition hover:border-gold-400/30 hover:bg-gold-400/[0.08] hover:text-gold-100 disabled:pointer-events-none disabled:opacity-40"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                                {label}
                                {current > 0 && <span className="font-mono text-gold-200">({formatNumber(current)})</span>}
                              </button>
                            );
                          })}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {addMatches.length > addLimit && (
                  <div className="flex justify-center">
                    <Button size="sm" variant="secondary" onClick={() => setAddLimit((limit) => limit + 40)}>
                      Afficher plus ({formatNumber(addMatches.length - addLimit)} restantes)
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>

        {/* Fiche & planificateur */}
        <div className="order-2 min-w-0 xl:order-none">
          <Card className="space-y-4 p-4 sm:p-5" aria-label="Fiche et planificateur de relique">
            <div>
              <p className="label-caps text-ice-300/90">Fiche & planificateur</p>
              <h3 className="mt-1 font-display text-base font-semibold tracking-tight text-slate-50">
                Récompenses, raffinage et chances
              </h3>
            </div>

            {!selectedRelic ? (
              <EmptyState
                icon={<Target className="h-5 w-5" aria-hidden="true" />}
                title="Sélectionnez une relique"
                description="Cliquez sur une relique de votre stock ou sur un résultat de recherche pour afficher ses récompenses, son raffinage et ses chances."
                compact
              />
            ) : (
              <>
                <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                  <RelicThumb relic={selectedRelic} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-display text-sm font-semibold text-slate-50">{selectedRelic.displayName}</h4>
                      <Badge tone={tierTone(selectedRelic.tier)}>{selectedRelic.tier}</Badge>
                      {selectedRelic.vaulted && (
                        <Badge tone="coral" icon={<Lock className="h-2.5 w-2.5" aria-hidden="true" />}>
                          Voûtée
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{selectedRelic.englishName}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatNumber(selectedCopies)} copie{selectedCopies > 1 ? 's' : ''} possédée
                      {selectedCopies > 1 ? 's' : ''} · {selectedRelic.refinements.length} raffinement
                      {selectedRelic.refinements.length > 1 ? 's' : ''} disponible
                      {selectedRelic.refinements.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>

                {selectedRelic.refinements.length > 1 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-slate-400">Raffinement affiché pour les récompenses :</p>
                    <SegmentedControl
                      options={refinementOptions}
                      value={activeRefinement}
                      onChange={(value) => {
                        setSelectedRefinement(value);
                        setRefinementTouched(true);
                      }}
                      size="sm"
                      ariaLabel="Raffinement de la relique"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="panel-soft p-3">
                    <p className="label-caps !text-slate-400">Valeur attendue</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-gold-300">
                      {expected !== null ? `${formatNumber(Math.round(expected * 10) / 10)} ducats` : '—'}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">valeur moyenne en ducats</p>
                  </div>
                  <div className="panel-soft p-3">
                    <p className="label-caps !text-slate-400">Coût cumulé</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-ice-300">
                      {formatNumber(RELIC_REFINEMENT_COSTS[activeRefinement])} traces
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">pour {RELIC_REFINEMENT_LABELS[activeRefinement]}</p>
                  </div>
                </div>

                <RewardsList rewards={rewards} inventory={inventory} />

                {/* Quantités possédées par raffinement */}
                <div className="space-y-2">
                  <h4 className="font-display text-xs font-semibold text-slate-100">Mes quantités pour cette relique</h4>
                  <ul className="space-y-2">
                    {selectedRelic.refinements.map((refinement) => {
                      const label = RELIC_REFINEMENT_LABELS[refinement];
                      const count = countOf(selectedRelic, refinement);
                      return (
                        <li
                          key={refinement}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-100">{label}</p>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {!refinable
                                ? `${formatNumber(RELIC_REFINEMENT_COSTS[refinement])} traces · relique non raffinable`
                                : refinement === 'radiant'
                                  ? `Coût cumulé : ${formatNumber(RELIC_REFINEMENT_COSTS[refinement])} traces`
                                  : `${formatNumber(RELIC_REFINEMENT_COSTS[refinement])} traces · encore ${formatNumber(
                                      refineCost(refinement, 'radiant'),
                                    )} pour passer en Radieuse`}
                            </p>
                          </div>
                          <QuantityStepper
                            value={count}
                            min={0}
                            max={MAX_INVENTORY_COUNT}
                            label={`Quantité ${selectedRelic.displayName} ${label}`}
                            onChange={(value) =>
                              setInventoryCount(relicInventoryKey(selectedRelic.slug, refinement), value)
                            }
                          />
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Traces, plafond et plan de raffinage */}
                <div className="space-y-3 rounded-xl border border-ice-400/15 bg-ice-400/[0.03] p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-300">{tracesLabel}</span>
                      <Input
                        type="number"
                        min={0}
                        max={MAX_INVENTORY_COUNT}
                        inputMode="numeric"
                        value={traces}
                        onChange={(event) =>
                          setInventoryCount(
                            CURRENCY_KEYS['void-traces'],
                            parseInteger(event.target.value, 0, MAX_INVENTORY_COUNT),
                          )
                        }
                        aria-label="Traces du Néant"
                        className="h-9 font-mono text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-300">Rang de maîtrise (simulation)</span>
                      <Input
                        type="number"
                        min={0}
                        max={40}
                        inputMode="numeric"
                        value={masteryRank}
                        onChange={(event) => setMasteryRank(parseInteger(event.target.value, 0, 40))}
                        aria-label="Rang de maîtrise (simulation)"
                        className="h-9 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] leading-relaxed text-slate-400">
                    <span>
                      Plafond à MR {masteryRank} : <strong className="font-mono text-slate-200">{formatNumber(tracesCap)}</strong>{' '}
                      traces.
                    </span>
                    {traces > tracesCap && <Badge tone="coral">Plafond dépassé</Badge>}
                  </div>
                  {refinable ? (
                    <div className="rounded-lg border border-violet-400/15 bg-violet-400/[0.05] px-3 py-2.5">
                      <p className="text-[11px] text-slate-300">
                        Coût pour passer toutes vos copies de cette relique en Radieuse
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-violet-200">
                          {formatNumber(radiantPlanCost)} traces
                        </span>
                        {selectedCopies === 0 ? (
                          <span className="text-[10px] text-slate-400">Aucune copie possédée.</span>
                        ) : radiantPlanCost === 0 ? (
                          <Badge tone="mint">Toutes vos copies sont déjà en Radieuse</Badge>
                        ) : radiantPlanReady ? (
                          <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                            Traces suffisantes
                          </Badge>
                        ) : (
                          <Badge tone="coral">Il manque {formatNumber(radiantPlanCost - traces)} traces</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                        25 traces par passage en Exceptionnelle, 50 en Sans défaut, 100 en Radieuse (coût cumulé depuis
                        Intacte).
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Cette relique n’a qu’un état (Intacte) : elle ne peut pas être raffinée.
                    </p>
                  )}
                </div>

                {/* Calculateur de chance */}
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-black/20 p-3">
                  <div className="flex items-center gap-2">
                    <Target className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
                    <h4 className="font-display text-xs font-semibold text-slate-100">Calculateur de chance</h4>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">Récompense ciblée</span>
                    <Select
                      value={targetIndex === null ? '' : String(targetIndex)}
                      onChange={(event) =>
                        setTargetIndex(event.target.value === '' ? null : Number(event.target.value))
                      }
                      aria-label="Récompense ciblée"
                      className="h-9 text-xs"
                    >
                      <option value="">Choisir une récompense…</option>
                      {rewards.map((reward, index) => (
                        <option key={`${reward.slug ?? reward.englishName}-${index}`} value={index}>
                          {reward.name} — {formatChance(reward.chance)}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Joueurs qui ouvrent la même relique
                    </span>
                    <SegmentedControl
                      options={playerOptions}
                      value={players}
                      onChange={setPlayers}
                      size="sm"
                      ariaLabel="Nombre de joueurs"
                    />
                  </div>
                  {targetReward ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.025] p-2.5">
                        <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">Par ouverture</p>
                        <p className="mt-1 font-mono text-sm font-semibold text-gold-200">
                          {formatChance(targetReward.chance)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.025] p-2.5">
                        <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">
                          {squadSize > 1 ? `À ${squadSize} joueurs (même relique)` : 'En solo'}
                        </p>
                        <p className="mt-1 font-mono text-sm font-semibold text-ice-200">
                          {squadSize > 1
                            ? targetSquadChance !== null
                              ? formatChance(targetSquadChance)
                              : '—'
                            : formatChance(targetReward.chance)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.025] p-2.5">
                        <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">Essais pour 90 %</p>
                        <p className="mt-1 font-mono text-sm font-semibold text-violet-200">
                          {targetRuns !== null
                            ? `${formatNumber(targetRuns)} essai${targetRuns > 1 ? 's' : ''}`
                            : '—'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Choisissez une récompense pour estimer la chance par ouverture, la chance à plusieurs et le nombre
                      d’essais pour atteindre 90 %.
                    </p>
                  )}
                  {targetReward && squadSize > 1 && targetSoloRuns !== null && (
                    <p className="text-[10px] leading-relaxed text-slate-400">
                      En solo : {formatNumber(targetSoloRuns)} essai{targetSoloRuns > 1 ? 's' : ''} pour 90 %. En
                      escouade, chaque joueur ouvre la même relique au même raffinement ; les chances se cumulent.
                    </p>
                  )}
                </div>

                <p className="text-[10px] leading-relaxed text-slate-400">
                  Valeurs de ducats et probabilités indicatives issues du catalogue Warframe Market et des données de drop
                  WFCD. Rafinement : {RELIC_REFINEMENTS.map((refinement) => `${RELIC_REFINEMENT_LABELS[refinement]} ${RELIC_REFINEMENT_COSTS[refinement]}`).join(' · ')} traces.
                </p>
              </>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}
