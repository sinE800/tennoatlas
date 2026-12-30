import { useDeferredValue, useMemo, useState } from 'react';
import { ArrowRight, Gem, GraduationCap, Info, Search, X } from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Input,
  Skeleton,
  type BadgeTone,
} from '@/components/ui';
import { cn, formatNumber, marketItemIcon, marketItemName, normalizeText } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  getMaxRank,
  rarityLabel,
  summarizeSpread,
  useMarketCatalog,
  useTopOrders,
  type MarketCatalogItem,
} from '../marketApi';
import { computeRankMargin, type RankMarginResult, type TradeVerdict } from './traderModel';
import { modRankupCost, resolveModRarity, type ModRankupCost } from './plannerModel';

export interface RankupCalculatorProps {
  className?: string;
}

const FIELD_LABEL = 'mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400';
const MAX_MATCHES = 6;

const VERDICT_META: Record<TradeVerdict, { label: string; tone: BadgeTone }> = {
  excellent: { label: 'Excellent', tone: 'mint' },
  bon: { label: 'Bon', tone: 'ice' },
  moyen: { label: 'Moyen', tone: 'gold' },
  faible: { label: 'Faible', tone: 'neutral' },
  perte: { label: 'Perte', tone: 'coral' },
  incomplet: { label: 'Incomplet', tone: 'neutral' },
};

function formatPlatinum(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${formatNumber(value)} p`;
}

function formatSignedPlatinum(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 100) / 100;
  return `${rounded > 0 ? '+' : ''}${formatNumber(rounded)} p`;
}

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')} %`;
}

function kindOf(item: MarketCatalogItem | null | undefined): 'mod' | 'arcane' {
  // Les 4 mods Peculiar portent aussi le tag `arcane_enhancement` : le tag `mod` prime.
  if (item?.tags?.includes('mod')) return 'mod';
  return item?.tags?.includes('arcane_enhancement') ? 'arcane' : 'mod';
}

/** Le catalogue v2 n'expose pas `rarity` : la rareté est portée par un tag (legendary, rare…). */
const RARITY_TAGS = ['common', 'uncommon', 'rare', 'legendary'] as const;

function rarityOf(item: MarketCatalogItem | null | undefined): string | undefined {
  if (!item) return undefined;
  if (item.rarity) return item.rarity;
  return item.tags?.find((tag) => (RARITY_TAGS as readonly string[]).includes(tag));
}

function adviceFor(margin: RankMarginResult, target?: number, isMax = true): string {
  const rankLabel = isMax || target === undefined ? 'au rang max' : `au rang ${target}`;
  if (margin.verdict === 'incomplet') {
    return `Prix manquant au rang 0 ou ${rankLabel} : aucune offre en ligne exploitable pour le moment.`;
  }
  if (margin.verdict === 'perte') {
    return `Monter cet objet coûte plus cher que de l’acheter ${rankLabel} : achetez-le directement ${rankLabel}.`;
  }
  if (margin.verdict === 'faible' || margin.verdict === 'moyen') {
    return 'Marge faible : à faire seulement si les copies sont déjà en stock ou obtenues en jouant.';
  }
  return `Marge intéressante : achetez les copies au rang 0, montez l’objet et revendez-le ${rankLabel}.`;
}

/**
 * Calculateur de montée en rang : compare le prix au rang 0 et au rang maximal d'un mod
 * ou d'un arcane, avec l'Endo, les crédits et les copies nécessaires.
 */
export function RankupCalculator({ className }: RankupCalculatorProps) {
  const language = useAppStore((state) => state.language);
  const catalogQuery = useMarketCatalog();
  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Rang visé : le rang max par défaut, ou un rang intermédiaire choisi par l'utilisateur.
  const [targetRank, setTargetRank] = useState<number | null>(null);

  const rankable = useMemo(
    () =>
      catalog.filter((item) => {
        if (getMaxRank(item) === undefined) return false;
        const tags = item.tags ?? [];
        if (tags.includes('arcane_helmet')) return false;
        return tags.includes('mod') || tags.includes('arcane_enhancement');
      }),
    [catalog],
  );

  const needle = normalizeText(deferredQuery);

  const matches = useMemo(() => {
    const tokens = needle.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];
    const entries = rankable
      .map((item) => {
        const name = marketItemName(item, language);
        const english = item.i18n?.en?.name ?? '';
        return {
          item,
          name,
          normalizedName: normalizeText(name),
          haystack: normalizeText(`${name} ${english} ${item.slug}`),
        };
      })
      .filter((entry) => tokens.every((token) => entry.haystack.includes(token)));

    const score = (entry: (typeof entries)[number]): number => {
      if (entry.normalizedName === needle) return 0;
      if (entry.normalizedName.startsWith(needle)) return 1;
      if (entry.normalizedName.includes(needle)) return 2;
      return 3;
    };

    entries.sort(
      (a, b) => score(a) - score(b) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
    );
    return entries.slice(0, MAX_MATCHES);
  }, [language, needle, rankable]);

  const selected = useMemo(
    () => (selectedId ? catalog.find((item) => item.id === selectedId) ?? null : null),
    [catalog, selectedId],
  );
  const selectedMaxRank = getMaxRank(selected);
  const selectedKind = kindOf(selected);
  const hasSelection = Boolean(selected && selectedMaxRank !== undefined);
  const targetRankValue =
    hasSelection && selectedMaxRank !== undefined
      ? Math.min(selectedMaxRank, Math.max(1, targetRank ?? selectedMaxRank))
      : undefined;
  const targetIsMax = targetRankValue !== undefined && targetRankValue === selectedMaxRank;

  const rank0Query = useTopOrders(selected?.slug, 0, { enabled: hasSelection });
  const targetRankQuery = useTopOrders(selected?.slug, targetRankValue, {
    enabled: hasSelection && targetRankValue !== undefined,
  });

  const rank0Spread = useMemo(() => summarizeSpread(rank0Query.data), [rank0Query.data]);
  const targetSpread = useMemo(() => summarizeSpread(targetRankQuery.data), [targetRankQuery.data]);

  const loading = hasSelection && (rank0Query.isPending || targetRankQuery.isPending);
  const failed = hasSelection && (rank0Query.isError || targetRankQuery.isError);

  const margin = useMemo<RankMarginResult | null>(() => {
    if (!hasSelection || targetRankValue === undefined) return null;
    return computeRankMargin({
      kind: selectedKind,
      rank0Ask: rank0Spread.bestSell,
      maxRankAsk: targetSpread.bestSell,
      maxRank: targetRankValue,
    });
  }, [hasSelection, targetSpread.bestSell, rank0Spread.bestSell, selectedKind, targetRankValue]);

  const rankup = useMemo<ModRankupCost | null>(() => {
    if (!hasSelection || selectedKind !== 'mod' || targetRankValue === undefined) return null;
    return modRankupCost({ rarity: rarityOf(selected), fromRank: 0, toRank: targetRankValue });
  }, [hasSelection, selected, selectedKind, targetRankValue]);

  const verdict = margin && !loading && !failed ? VERDICT_META[margin.verdict] : null;

  const tiles: Array<{ label: string; value: string; hint: string }> = [];
  if (selected && selectedMaxRank !== undefined && margin) {
    const rank0Text = formatPlatinum(rank0Spread.bestSell);
    const targetText = formatPlatinum(targetSpread.bestSell);
    const targetLabel =
      targetIsMax || targetRankValue === undefined ? 'Prix rang max' : `Prix rang ${targetRankValue}`;
    const targetHint = `Rang ${targetRankValue}${targetIsMax ? ' (max)' : ''} · vendeur le moins cher`;

    if (selectedKind === 'arcane') {
      tiles.push(
        {
          label: 'Prix rang 0',
          value: rank0Text,
          hint: 'Vendeur le moins cher en ligne',
        },
        {
          label: targetLabel,
          value: targetText,
          hint: targetHint,
        },
        {
          label: 'Copies nécessaires',
          value: formatNumber(margin.copiesNeeded),
          hint: `rang 0 × ${formatNumber(margin.copiesNeeded)} pour le rang ${targetRankValue}`,
        },
        {
          label: 'Coût des copies',
          value: formatPlatinum(margin.copiesCost),
          hint: `${formatNumber(margin.copiesNeeded)} × ${rank0Text}`,
        },
        {
          label: 'Marge',
          value: formatSignedPlatinum(margin.margin),
          hint:
            margin.marginPercent !== null
              ? `${formatPercent(margin.marginPercent)} sur les copies`
              : 'Prix rang 0 et rang visé requis',
        },
      );
    } else if (rankup) {
      const rarity = rarityLabel(rankup.rarity) ?? rankup.rarity;
      tiles.push(
        {
          label: 'Prix rang 0',
          value: rank0Text,
          hint: 'Vendeur le moins cher en ligne',
        },
        {
          label: targetLabel,
          value: targetText,
          hint: targetHint,
        },
        {
          label: 'Marge',
          value: formatSignedPlatinum(margin.margin),
          hint:
            margin.marginPercent !== null
              ? `${formatPercent(margin.marginPercent)} sur le mod rang 0`
              : 'Prix rang 0 et rang visé requis',
        },
        {
          label: 'Endo requis',
          value: `${formatNumber(rankup.endo)} Endo`,
          hint: `Rareté ${rarity} · rang 0 → ${targetRankValue}`,
        },
        {
          label: 'Crédits requis',
          value: `${formatNumber(rankup.credits)} cr`,
          hint: `Fusion du rang 0 au rang ${targetRankValue}`
        },
        {
          label: 'Copies',
          value: '1',
          hint: 'Un seul mod à monter',
        },
      );
    }
  }

  const selectedRarity =
    selected && selectedKind === 'mod' ? rarityLabel(resolveModRarity(rarityOf(selected))) : null;

  const note =
    !selected || selectedMaxRank === undefined
      ? ''
      : selectedKind === 'arcane'
        ? 'Aucun coût Endo/crédits pour monter un arcane ; vérifiez la taxe d’échange en jeu. La marge est calculée sur les copies achetées au prix du vendeur le moins cher au rang 0.'
        : rankup?.rarity === 'legendary'
          ? 'L’acheteur d’un mod légendaire paie 1 000 000 crédits de taxe d’échange, quel que soit son rang. L’Endo et les crédits de fusion ne sont pas comptés dans la marge en platine.'
          : 'L’Endo et les crédits de fusion ne sont pas comptés dans la marge en platine. Vérifiez la taxe d’échange sur la fiche de l’objet.';

  return (
    <Card
      className={cn('overflow-hidden p-0', className)}
      aria-label="Calculateur de montée en rang"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-400/[0.08] text-violet-300">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">Montée en rang</h3>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Comparez le prix rang 0 et le prix au rang visé, avec l’Endo, les crédits et les copies
              nécessaires.
            </p>
          </div>
        </div>
        {verdict ? (
          <Badge tone={verdict.tone}>{verdict.label}</Badge>
        ) : (
          <Badge tone="neutral">
            Rang 0 → {targetRankValue !== undefined && !targetIsMax ? targetRankValue : 'max'}
          </Badge>
        )}
      </header>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Recherche */}
        <div className="space-y-3">
          <div>
            <label htmlFor="rankup-search" className={FIELD_LABEL}>
              Rechercher un mod ou un arcane
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                id="rankup-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ex. Primed Continuity, Arcane Energize…"
                className="pl-10"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Mods et arcanes du catalogue Warframe Market, au rang maximum.
            </p>
          </div>

          {catalogQuery.isError && catalog.length === 0 ? (
            <ErrorState
              compact
              title="Catalogue indisponible"
              message="Le catalogue Warframe Market n’a pas pu être chargé."
              onRetry={() => {
                void catalogQuery.refetch();
              }}
            />
          ) : catalogQuery.isPending && catalog.length === 0 ? (
            <div className="space-y-2" aria-hidden="true">
              {[0, 1, 2].map((index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : needle.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
              Tapez le nom d’un mod ou d’un arcane (par exemple « Primed », « Arcane » ou « Umbra »)
              pour afficher les correspondances.
            </p>
          ) : matches.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
              Aucun mod ou arcane ne correspond à « {query.trim()} ».
            </p>
          ) : (
            <ul className="space-y-1.5" aria-label="Résultats de recherche">
              {matches.map(({ item, name }) => {
                const maxRank = getMaxRank(item);
                const kind = kindOf(item);
                const active = selectedId === item.id;
                return (
                  <li key={item.id || item.slug}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setTargetRank(null);
                        setQuery('');
                      }}
                      aria-pressed={active}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors',
                        active
                          ? 'border-violet-400/30 bg-violet-400/[0.08]'
                          : 'border-white/[0.06] bg-white/[0.02] hover:border-violet-400/25 hover:bg-violet-400/[0.05]',
                      )}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                        <ImageWithFallback
                          src={marketItemIcon(item, language)}
                          alt=""
                          className="h-full w-full object-contain p-1"
                          fallback={
                            <Gem className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          }
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className="block truncate text-xs font-medium text-slate-100"
                          title={name}
                        >
                          {name}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {kind === 'arcane' ? 'Arcane' : 'Mod'} · rang max {maxRank}
                        </span>
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Résultat */}
        <div className="space-y-3">
          {selected && (
            <div className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-black/25">
                <ImageWithFallback
                  src={marketItemIcon(selected, language)}
                  alt=""
                  className="h-full w-full object-contain p-1"
                  fallback={<Gem className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-slate-100 [overflow-wrap:anywhere]">
                  {marketItemName(selected, language)}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone={selectedKind === 'arcane' ? 'violet' : 'gold'}>
                    {selectedKind === 'arcane' ? 'Arcane' : 'Mod'}
                  </Badge>
                  {selectedMaxRank !== undefined && (
                    <Badge tone="neutral">Rang max {selectedMaxRank}</Badge>
                  )}
                  {selectedRarity && <Badge tone="neutral">{selectedRarity}</Badge>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Retirer l’objet sélectionné"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {selected && selectedMaxRank !== undefined && selectedMaxRank > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-slate-400">Rang visé</p>
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="Choisir le rang visé"
              >
                {Array.from({ length: selectedMaxRank }, (_, index) => index + 1).map((value) => {
                  const active = value === targetRankValue;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTargetRank(value === selectedMaxRank ? null : value)}
                      title={value === selectedMaxRank ? 'Rang maximal' : `Rang ${value}`}
                      className={cn(
                        'h-6 min-w-6 rounded-md border px-1.5 font-mono text-[10.5px] font-medium transition-all',
                        active
                          ? 'border-violet-400/50 bg-violet-400/20 text-violet-100'
                          : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
                      )}
                    >
                      {value}
                      {value === selectedMaxRank ? ' max' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!selected || selectedMaxRank === undefined ? (
            <EmptyState
              compact
              icon={<Search className="h-5 w-5" aria-hidden="true" />}
              title="Choisissez un mod ou un arcane"
              description="Recherchez un mod ou un arcane pour comparer le prix au rang 0 et le prix au rang visé."
            />
          ) : loading ? (
            <div className="grid grid-cols-2 gap-2.5" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <div key={index} className="panel-soft space-y-2 p-3">
                  <Skeleton className="h-2.5 w-20" />
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-2.5 w-24" />
                </div>
              ))}
            </div>
          ) : failed ? (
            <ErrorState
              compact
              title="Prix indisponibles"
              message="Warframe Market n’a pas répondu pour cet objet. Vérifiez votre connexion puis réessayez."
              onRetry={() => {
                void rank0Query.refetch();
                void targetRankQuery.refetch();
              }}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                {tiles.map((tile) => (
                  <div key={tile.label} className="panel-soft p-3">
                    <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">
                      {tile.label}
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-semibold text-slate-100">
                      {tile.value}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{tile.hint}</p>
                  </div>
                ))}
              </div>

              {margin && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {adviceFor(margin, targetRankValue, targetIsMax)}
                  </p>
                  <Badge tone={VERDICT_META[margin.verdict].tone}>
                    {VERDICT_META[margin.verdict].label}
                  </Badge>
                </div>
              )}

              <p className="flex items-start gap-1.5 text-[10px] leading-snug text-slate-400">
                <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                {note}
              </p>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

export default RankupCalculator;
