import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Gem, Info, Layers, Star, TrendingUp } from 'lucide-react';
import { Badge, Card, Skeleton, type BadgeTone } from '@/components/ui';
import { cn, formatNumber, marketItemName } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { PRIME_SET_PARTS } from '@/features/inventory/primeSetParts';
import {
  fetchTopOrders,
  getMaxRank,
  marketKeys,
  type MarketCatalogItem,
} from './marketApi';
import {
  computeRankMargin,
  computeSetArbitrage,
  evaluateDucats,
  type DucatEvaluation,
  type TradeVerdict,
} from './trading/traderModel';

export interface TradeInsightsProps {
  slug: string;
  detail: MarketCatalogItem & { setParts?: string[]; bulkTradable?: boolean };
  catalog: MarketCatalogItem[];
  bestAsk?: number | null;
  bestBid?: number | null;
  onSelect?: (slug: string) => void;
  className?: string;
}

const VERDICT_LABELS: Record<TradeVerdict, string> = {
  excellent: 'Excellent',
  bon: 'Bon',
  moyen: 'Moyen',
  faible: 'Faible',
  perte: 'Perte',
  incomplet: 'Incomplet',
};

const VERDICT_TONES: Record<TradeVerdict, BadgeTone> = {
  excellent: 'gold',
  bon: 'mint',
  moyen: 'ice',
  faible: 'neutral',
  perte: 'coral',
  incomplet: 'neutral',
};

const DUCAT_LABELS: Record<DucatEvaluation['verdict'], string> = {
  excellent: 'Excellent',
  correct: 'Correct',
  faible: 'Faible',
  incomplet: 'Incomplet',
};

const DUCAT_TONES: Record<DucatEvaluation['verdict'], BadgeTone> = {
  excellent: 'gold',
  correct: 'mint',
  faible: 'coral',
  incomplet: 'neutral',
};

const MAX_SET_PARTS = 6;

interface SetPartEntry {
  id: string;
  slug: string;
  part: MarketCatalogItem | null;
  /** Quantité requise (2 lames pour une arme double, par exemple). */
  quantity: number;
}

function StatLine({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[11px]">
      <span className="text-slate-400">{label}</span>
      <span className={cn('font-mono', strong ? 'font-semibold text-slate-50' : 'text-slate-200')}>{value}</span>
    </div>
  );
}

function BlockSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <Skeleton className="h-3.5 w-24" />
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-4/5" />
      <Skeleton className="h-3.5 w-2/3" />
    </div>
  );
}

/**
 * Analyses de trading d'un objet : arbitrage d'ensemble (pièces vs ensemble complet),
 * marge de rang (rang 0 vs rang max) et valeur en ducats.
 */
export function TradeInsights({
  slug,
  detail,
  catalog,
  bestAsk,
  bestBid,
  onSelect,
  className,
}: TradeInsightsProps) {
  const language = useAppStore((state) => state.language);
  const tags = detail.tags ?? [];
  const setPartIds = detail.setParts ?? [];
  const isSet = tags.includes('set') && setPartIds.length > 1;
  const maxRank = getMaxRank(detail);
  const showRank = maxRank !== undefined && maxRank > 0;
  const ducats = typeof detail.ducats === 'number' ? detail.ducats : null;
  const showDucats = ducats !== null && ducats > 0 && typeof bestAsk === 'number' && bestAsk > 0;

  // Pièces de l'ensemble avec leurs multiplicités : la composition WFCD fait foi
  // (28 ensembles exigent deux exemplaires d'une même pièce), sinon repli sur `setParts`.
  const partEntries = useMemo<SetPartEntry[]>(() => {
    if (!isSet) return [];
    const known = Object.prototype.hasOwnProperty.call(PRIME_SET_PARTS, slug) ? PRIME_SET_PARTS[slug] : undefined;
    const entries: SetPartEntry[] = [];
    if (known && known.length > 0) {
      const bySlug = new Map(catalog.map((item) => [item.slug, item]));
      const counts = new Map<string, number>();
      for (const partSlug of known) counts.set(partSlug, (counts.get(partSlug) ?? 0) + 1);
      for (const [partSlug, quantity] of counts) {
        if (entries.length >= MAX_SET_PARTS) break;
        const part = bySlug.get(partSlug) ?? null;
        entries.push({ id: part?.id ?? partSlug, slug: partSlug, part, quantity });
      }
      if (entries.length > 0) return entries;
    }
    const byId = new Map(catalog.map((item) => [item.id, item]));
    const seen = new Set<string>();
    for (const id of setPartIds) {
      if (entries.length >= MAX_SET_PARTS) break;
      // `setParts` peut contenir l'ensemble lui-même : on ne le compte jamais comme une pièce.
      if (id === detail.id || seen.has(id)) continue;
      seen.add(id);
      const part = byId.get(id) ?? null;
      entries.push({ id, slug: part?.slug ?? '', part, quantity: 1 });
    }
    return entries;
  }, [catalog, detail.id, isSet, setPartIds, slug]);

  const hasSetAsk = typeof bestAsk === 'number' && bestAsk > 0;
  const needsSetQuery = isSet && !hasSetAsk;

  const setQueries = useQueries({
    queries: isSet
      ? [
          ...partEntries.map((entry) => {
            const partSlug = entry.slug;
            const rank = getMaxRank(entry.part);
            return {
              queryKey: marketKeys.top(partSlug, rank),
              queryFn: () => fetchTopOrders(partSlug, { language, rank }),
              enabled: Boolean(partSlug),
              staleTime: 60_000,
              retry: 0,
            };
          }),
          ...(needsSetQuery
            ? [
                {
                  queryKey: marketKeys.top(slug, maxRank),
                  queryFn: () => fetchTopOrders(slug, { language, rank: maxRank }),
                  enabled: true,
                  staleTime: 60_000,
                  retry: 0,
                },
              ]
            : []),
        ]
      : [],
  });

  const setLoading = isSet && setQueries.some((query) => query.isPending);
  const setTop = needsSetQuery ? setQueries[partEntries.length]?.data : undefined;
  const setSellPrice = hasSetAsk ? (bestAsk as number) : (setTop?.sell?.[0]?.platinum ?? null);
  const setBuyPrice =
    typeof bestBid === 'number' && bestBid > 0 ? bestBid : (setTop?.buy?.[0]?.platinum ?? null);

  const setResult = useMemo(() => {
    if (!isSet) return null;
    return computeSetArbitrage({
      setSellPrice,
      setBuyPrice,
      parts: partEntries.flatMap((entry, index) => {
        const top = setQueries[index]?.data;
        const name = entry.part ? marketItemName(entry.part, language) : `Pièce inconnue (${entry.id})`;
        const sellPrice = entry.part ? (top?.sell?.[0]?.platinum ?? null) : null;
        const buyPrice = entry.part ? (top?.buy?.[0]?.platinum ?? null) : null;
        return Array.from({ length: entry.quantity }, () => ({ name, sellPrice, buyPrice }));
      }),
    });
    // setQueries est recréé à chaque rendu : on dépend de ses données.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bestBid,
    isSet,
    language,
    partEntries,
    setSellPrice,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setQueries.map((query) => query.dataUpdatedAt).join(','),
  ]);

  const rankQueries = useQueries({
    queries: showRank
      ? [0, maxRank].map((rank) => ({
          queryKey: marketKeys.top(slug, rank),
          queryFn: () => fetchTopOrders(slug, { language, rank }),
          enabled: showRank,
          staleTime: 60_000,
          retry: 0,
        }))
      : [],
  });
  const rankLoading = showRank && rankQueries.some((query) => query.isPending);
  // Les 4 mods Peculiar portent aussi le tag `arcane_enhancement` : le tag `mod` prime.
  const rankKind: 'mod' | 'arcane' = tags.includes('mod')
    ? 'mod'
    : tags.includes('arcane_enhancement')
      ? 'arcane'
      : 'mod';
  const rankResult = useMemo(() => {
    if (!showRank || maxRank === undefined) return null;
    return computeRankMargin({
      kind: rankKind,
      rank0Ask: rankQueries[0]?.data?.sell?.[0]?.platinum ?? null,
      maxRankAsk: rankQueries[1]?.data?.sell?.[0]?.platinum ?? null,
      maxRank,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxRank, rankKind, showRank, rankQueries[0]?.dataUpdatedAt, rankQueries[1]?.dataUpdatedAt]);

  const ducatResult = useMemo(() => {
    if (!showDucats) return null;
    return evaluateDucats({ ducats, price: bestAsk });
  }, [bestAsk, ducats, showDucats]);

  if (!isSet && !showRank && !showDucats) return null;

  const handleSelect = (partSlug?: string) => {
    if (partSlug && onSelect) onSelect(partSlug);
  };

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Analyses de trading">
      <header className="flex items-center gap-2.5 border-b border-white/[0.06] px-4 py-3.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-400/[0.08] text-violet-300">
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-slate-100">Analyses de trading</h3>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Marge d’ensemble, intérêt des rangs et valeur en ducats.
          </p>
        </div>
      </header>

      <div className={cn('grid gap-3 p-4', isSet && (showRank || showDucats) ? 'md:grid-cols-2' : '')}>
        {/* Arbitrage d'ensemble */}
        {isSet && setResult && (
          <section className="panel-soft flex flex-col p-4" aria-label="Arbitrage d’ensemble">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
                <h4 className="font-display text-xs font-semibold text-slate-100">Arbitrage d’ensemble</h4>
              </div>
              {!setLoading && (
                <Badge tone={VERDICT_TONES[setResult.verdict]}>
                  {VERDICT_LABELS[setResult.verdict]}
                </Badge>
              )}
            </div>

            {setLoading ? (
              <div className="mt-3">
                <BlockSkeleton />
              </div>
            ) : (
              <>
                <div className="mt-3 space-y-1.5">
                  <StatLine
                    label="Pièces (meilleur vendeur)"
                    value={setResult.partsCost !== null ? `${formatNumber(setResult.partsCost)} p` : '—'}
                  />
                  <StatLine
                    label="Ensemble complet"
                    value={setResult.setPrice !== null ? `${formatNumber(setResult.setPrice)} p` : '—'}
                  />
                  <StatLine
                    label="Marge"
                    strong
                    value={
                      setResult.margin !== null
                        ? `${setResult.margin > 0 ? '+' : ''}${formatNumber(setResult.margin)} p${
                            setResult.marginPercent !== null
                              ? ` (${setResult.marginPercent.toFixed(1).replace('.', ',')} %)`
                              : ''
                          }`
                        : '—'
                    }
                  />
                  <StatLine
                    label="Échanges nécessaires"
                    value={`${setResult.tradesNeeded} (pièces + vente)`}
                  />
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">{setResult.advice}</p>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {partEntries.map((entry, index) => {
                    const name = entry.part
                      ? marketItemName(entry.part, language)
                      : `Pièce inconnue (${entry.id})`;
                    const ask = setQueries[index]?.data?.sell?.[0]?.platinum;
                    const clickable = Boolean(entry.part && onSelect);
                    return (
                      <li key={entry.slug || entry.id}>
                        <button
                          type="button"
                          disabled={!clickable}
                          onClick={() => handleSelect(entry.part?.slug)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] transition-colors',
                            clickable
                              ? 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-gold-400/30 hover:text-gold-200'
                              : 'cursor-default border-white/[0.06] bg-white/[0.02] text-slate-400',
                          )}
                          title={clickable ? `Voir ${name}` : name}
                        >
                          {name}
                          {entry.quantity > 1 && (
                            <span className="font-mono font-semibold text-gold-300">×{entry.quantity}</span>
                          )}
                          <span className="font-mono text-slate-400">
                            {ask !== undefined ? `${formatNumber(ask * entry.quantity)} p` : '—'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        )}

        {/* Marge de rang */}
        {showRank && maxRank !== undefined && rankResult && (
          <section className="panel-soft flex flex-col p-4" aria-label="Marge de rang">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                <h4 className="font-display text-xs font-semibold text-slate-100">Marge de rang</h4>
              </div>
              {!rankLoading && (
                <Badge tone={VERDICT_TONES[rankResult.verdict]}>
                  {VERDICT_LABELS[rankResult.verdict]}
                </Badge>
              )}
            </div>

            {rankLoading ? (
              <div className="mt-3">
                <BlockSkeleton />
              </div>
            ) : (
              <>
                <div className="mt-3 space-y-1.5">
                  <StatLine
                    label="Prix rang 0 (meilleur vendeur)"
                    value={
                      rankQueries[0]?.data?.sell?.[0]?.platinum !== undefined
                        ? `${formatNumber(rankQueries[0].data.sell[0].platinum)} p`
                        : 'Aucune offre'
                    }
                  />
                  <StatLine
                    label={`Prix rang ${maxRank} (meilleur vendeur)`}
                    value={
                      rankQueries[1]?.data?.sell?.[0]?.platinum !== undefined
                        ? `${formatNumber(rankQueries[1].data.sell[0].platinum)} p`
                        : 'Aucune offre'
                    }
                  />
                  <StatLine
                    label={rankKind === 'arcane' ? 'Copies rang 0 requises' : 'Copies requises'}
                    value={
                      rankResult.copiesCost !== null
                        ? `${formatNumber(rankResult.copiesNeeded)} · ${formatNumber(rankResult.copiesCost)} p`
                        : formatNumber(rankResult.copiesNeeded)
                    }
                  />
                  <StatLine
                    label="Marge"
                    strong
                    value={
                      rankResult.margin !== null
                        ? `${rankResult.margin > 0 ? '+' : ''}${formatNumber(rankResult.margin)} p${
                            rankResult.marginPercent !== null
                              ? ` (${rankResult.marginPercent.toFixed(1).replace('.', ',')} %)`
                              : ''
                          }`
                        : '—'
                    }
                  />
                </div>
                <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                  <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{rankResult.note}</span>
                </p>
              </>
            )}
          </section>
        )}

        {/* Valeur en ducats */}
        {showDucats && ducatResult && ducatResult.ducatsPerPlatinum !== null && (
          <section className="panel-soft flex flex-col p-4" aria-label="Valeur en ducats">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gem className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
                <h4 className="font-display text-xs font-semibold text-slate-100">Valeur en ducats</h4>
              </div>
              <Badge tone={DUCAT_TONES[ducatResult.verdict]}>{DUCAT_LABELS[ducatResult.verdict]}</Badge>
            </div>
            <div className="mt-3 space-y-1.5">
              <StatLine label="Valeur Ducats" value={`${formatNumber(ducats)} ducats`} />
              <StatLine label="Prix d’achat" value={`${formatNumber(bestAsk)} p`} />
              <StatLine
                label="Rendement"
                strong
                value={`${ducatResult.ducatsPerPlatinum.toFixed(1).replace('.', ',')} ducats / p`}
              />
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">{ducatResult.advice}</p>
            <p className="mt-1.5 text-[10px] text-slate-400">Repère communautaire : 10 ducats ≈ 1 platine.</p>
          </section>
        )}
      </div>
    </Card>
  );
}

export default TradeInsights;
