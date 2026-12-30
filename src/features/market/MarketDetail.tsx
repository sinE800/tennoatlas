import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Coins,
  Copy,
  ExternalLink,
  Gem,
  GraduationCap,
  Info,
  LineChart,
  Loader2,
  RefreshCw,
  ShoppingCart,
  Star,
  Tag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Skeleton,
} from '@/components/ui';
import { openExternal } from '@/lib/desktop';
import { PRIME_SET_PARTS } from '@/features/inventory/primeSetParts';
import {
  cn,
  copyToClipboard,
  formatNumber,
  formatRelative,
  humanizeSlug,
  marketItemIcon,
  marketItemName,
  safeErrorMessage,
} from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  buildBuyWhisper,
  buildSellWhisper,
  getMaxRank,
  marketItemKind,
  marketItemUrl,
  rarityLabel,
  summarizeMarketStats,
  summarizeSpread,
  useMarketItemDetail,
  useMarketStats,
  useTopOrders,
  type MarketCatalogItem,
} from './marketApi';
import { OrderList } from './OrderList';
import { OrderTicket } from './OrderTicket';
import { PriceAlertButton } from './PriceAlertButton';
import { Sparkline } from './Sparkline';
import { TradeInsights } from './TradeInsights';

export interface MarketDetailProps {
  slug: string;
  catalogItem?: MarketCatalogItem;
  catalog: MarketCatalogItem[];
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  onSelect?: (slug: string) => void;
}

type TileTone = 'gold' | 'ice' | 'violet' | 'mint' | 'coral';

const TILE_TONES: Record<TileTone, string> = {
  gold: 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300',
  ice: 'border-ice-400/20 bg-ice-400/[0.08] text-ice-300',
  violet: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300',
  mint: 'border-mint-400/20 bg-mint-400/[0.08] text-mint-300',
  coral: 'border-coral-400/20 bg-coral-400/[0.08] text-coral-400',
};

export function MarketDetailSkeleton() {
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-col gap-4 border-b border-white/[0.06] p-5 sm:flex-row">
        <Skeleton className="h-28 w-28 shrink-0 rounded-2xl sm:h-32 sm:w-32" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-36 rounded-lg" />
          </div>
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-[92px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-[186px] rounded-xl" />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Skeleton className="h-[220px] rounded-xl" />
          <Skeleton className="h-[220px] rounded-xl" />
        </div>
      </div>
    </Card>
  );
}

function formatPlatinum(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${formatNumber(value)} p`;
}

/** Fiche détaillée d'un objet : prix, carnet d'ordres, tendance et actions. */
export function MarketDetail({ slug, catalogItem, catalog, onNotify, onSelect }: MarketDetailProps) {
  const language = useAppStore((state) => state.language);
  const tracked = useAppStore((state) => state.tracked);
  const toggleTracked = useAppStore((state) => state.toggleTracked);

  const detailQuery = useMarketItemDetail(slug, language);
  const detail = detailQuery.data ?? catalogItem;
  const maxRank = getMaxRank(detail);
  const [rank, setRank] = useState<number | null>(() => getMaxRank(catalogItem) ?? null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (maxRank !== undefined && rank === null) setRank(maxRank);
  }, [maxRank, rank]);

  // Le catalogue expose déjà `maxRank` pour les objets concernés : les ordres se chargent
  // en parallèle de la fiche. Si la fiche révèle un rang absent du catalogue, on recharge au bon rang.
  const topRank = maxRank !== undefined ? (rank ?? maxRank) : undefined;
  const topQuery = useTopOrders(slug, topRank);
  const statsQuery = useMarketStats(slug);
  // Mods et arcanes : la médiane 48 h et la courbe sont filtrées sur le rang affiché.
  const statsSummary = useMemo(
    () => summarizeMarketStats(statsQuery.data, topRank ?? null),
    [statsQuery.data, topRank],
  );
  const spread = useMemo(() => summarizeSpread(topQuery.data), [topQuery.data]);

  const itemName = marketItemName(detail, language) || humanizeSlug(slug);
  const iconUrl = marketItemIcon(detail, language) || marketItemIcon(catalogItem, language);
  const description =
    detail?.i18n?.[language]?.description ??
    detail?.i18n?.fr?.description ??
    detail?.i18n?.en?.description ??
    '';
  const isTracked = tracked.some((entry) => entry.slug === slug);
  const topLoading = topQuery.isPending && !topQuery.data;
  const statsLoading = statsQuery.isPending && !statsQuery.data;

  // Pièces de l'ensemble avec leurs multiplicités (Dual Kamas : 2 lames, 1 plan, 2 manches).
  const partItems = useMemo(() => {
    const ids = detail?.setParts ?? [];
    if (ids.length === 0) return [];
    const byId = new Map(catalog.map((entry) => [entry.id, entry]));
    const bySlug = new Map(catalog.map((entry) => [entry.slug, entry]));
    const entries: { part: MarketCatalogItem; quantity: number }[] = [];
    const known =
      slug && Object.prototype.hasOwnProperty.call(PRIME_SET_PARTS, slug) ? PRIME_SET_PARTS[slug] : undefined;
    if (known && known.length > 0) {
      const counts = new Map<string, number>();
      for (const partSlug of known) counts.set(partSlug, (counts.get(partSlug) ?? 0) + 1);
      for (const [partSlug, quantity] of counts) {
        const part = bySlug.get(partSlug);
        // L'ensemble peut figurer dans sa propre liste de pièces : on l'exclut.
        if (part && part.id !== detail?.id) entries.push({ part, quantity });
      }
      if (entries.length > 0) return entries;
    }
    const seen = new Set<string>();
    for (const id of ids) {
      const part = byId.get(id);
      if (part && part.id !== detail?.id && !seen.has(part.id)) {
        seen.add(part.id);
        entries.push({ part, quantity: 1 });
      }
    }
    return entries;
  }, [catalog, detail?.id, detail?.setParts, slug]);
  const partUnits = partItems.reduce((total, entry) => total + entry.quantity, 0);

  if (!detail && detailQuery.isPending) return <MarketDetailSkeleton />;
  if (!detail) {
    return (
      <ErrorState
        title="Fiche objet indisponible"
        message={safeErrorMessage(detailQuery.error)}
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const handleWatch = () => {
    toggleTracked({ slug, name: itemName, icon: iconUrl || undefined });
    onNotify(
      isTracked ? `${itemName} retiré de votre veille.` : `${itemName} ajouté à votre veille marché.`,
    );
  };

  const handleCopy = async (message: string, toast: string) => {
    const ok = await copyToClipboard(message);
    onNotify(ok ? toast : 'Copie impossible. Sélectionnez le message manuellement.', ok ? 'success' : 'error');
  };

  const bestSellOrder = topQuery.data?.sell?.[0];
  const bestBuyOrder = topQuery.data?.buy?.[0];
  const canBuy = Boolean(bestSellOrder?.user?.ingameName);
  const canSell = Boolean(bestBuyOrder?.user?.ingameName);

  const tags = detail.tags ?? [];
  const rarity = rarityLabel(detail.rarity);
  const ordersUnavailable = 'Offres momentanément indisponibles';

  const tiles: Array<{
    label: string;
    value: string | null;
    hint: string;
    tone: TileTone;
    icon: ReactNode;
    loading: boolean;
    copy?: { message: string; toast: string } | null;
    copyLabel?: string;
  }> = [
    {
      label: 'Achat conseillé',
      value: formatPlatinum(spread.bestSell),
      hint:
        spread.bestSell === null && !topLoading
          ? topQuery.isError
            ? ordersUnavailable
            : topRank !== undefined
              ? `Aucune offre au rang ${topRank}`
              : 'Aucune offre de vente en ligne'
          : topRank !== undefined
            ? `Offre la moins chère · rang ${topRank}`
            : 'Offre de vente la moins chère',
      tone: 'gold',
      icon: <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />,
      loading: topLoading,
      copy:
        canBuy && bestSellOrder
          ? {
              message: buildBuyWhisper(bestSellOrder.user!.ingameName, itemName, bestSellOrder.platinum),
              toast: `Message d'achat copié pour ${bestSellOrder.user!.ingameName}.`,
            }
          : null,
      copyLabel: 'Copier le message d’achat',
    },
    {
      label: 'Vente conseillée',
      value: formatPlatinum(spread.bestBuy),
      hint:
        spread.bestBuy === null && !topLoading
          ? topQuery.isError
            ? ordersUnavailable
            : topRank !== undefined
              ? `Aucune offre au rang ${topRank}`
              : 'Aucune offre d’achat en ligne'
          : topRank !== undefined
            ? `Offre la plus élevée · rang ${topRank}`
            : 'Offre d’achat la plus élevée',
      tone: 'ice',
      icon: <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />,
      loading: topLoading,
      copy:
        canSell && bestBuyOrder
          ? {
              message: buildSellWhisper(bestBuyOrder.user!.ingameName, itemName, bestBuyOrder.platinum),
              toast: `Message de vente copié pour ${bestBuyOrder.user!.ingameName}.`,
            }
          : null,
      copyLabel: 'Copier le message de vente',
    },
    {
      label: 'Médiane 48 h',
      value: statsSummary.median !== null ? `${formatNumber(statsSummary.median)} p` : null,
      hint:
        statsSummary.volume > 0
          ? `${formatNumber(statsSummary.volume)} échanges${topRank !== undefined ? ` · rang ${topRank}` : ''}`
          : statsQuery.isError
            ? 'Statistiques indisponibles'
            : topRank !== undefined
              ? `Aucun échange au rang ${topRank}`
              : 'Aucun échange clôturé',
      tone: 'violet',
      icon: <LineChart className="h-3.5 w-3.5" aria-hidden="true" />,
      loading: statsLoading,
    },
    {
      label: 'Écart',
      value: spread.spread !== null ? `${formatNumber(spread.spread)} p` : null,
      hint:
        spread.spreadPercent !== null
          ? `${spread.spreadPercent.toFixed(1).replace('.', ',')} % du prix d’achat`
          : 'Vendeurs et acheteurs requis',
      tone: spread.spread !== null && spread.spread < 0 ? 'coral' : 'mint',
      icon: <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />,
      loading: topLoading,
    },
  ];

  return (
    <Card className="overflow-hidden p-0" aria-label={`Fiche marché de ${itemName}`}>
      {/* En-tête */}
      <div className="relative overflow-hidden border-b border-white/[0.06] p-5">
        <div
          className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gold-400/[0.09] blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-ice-400/[0.08] blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center self-start rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.08] to-black/30 sm:h-32 sm:w-32">
            <div
              className="pointer-events-none absolute inset-x-4 bottom-2 h-6 rounded-full bg-gold-400/20 blur-xl"
              aria-hidden="true"
            />
            <ImageWithFallback
              src={iconUrl}
              alt={itemName}
              className="relative h-full w-full object-contain p-2 drop-shadow-[0_16px_26px_rgba(0,0,0,0.6)]"
              fallback={<Gem className="h-10 w-10 text-slate-400" aria-hidden="true" />}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="gold">{marketItemKind(detail)}</Badge>
              {tags.includes('prime') && <Badge tone="ice">Prime</Badge>}
              {rarity && <Badge tone="violet">{rarity}</Badge>}
              {detail.tradable === false && <Badge tone="coral">Non échangeable</Badge>}
            </div>

            <h2 className="mt-2 font-display text-2xl font-semibold leading-tight text-slate-50 sm:text-[26px]">
              {itemName}
            </h2>

            {detailQuery.isPending ? (
              <div className="mt-3 space-y-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
            ) : description ? (
              <div className="mt-2">
                <p
                  className={cn(
                    'whitespace-pre-line text-sm leading-relaxed text-slate-400',
                    !expanded && 'line-clamp-3',
                  )}
                >
                  {description}
                </p>
                {description.length > 230 && (
                  <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="mt-1.5 text-xs font-medium text-ice-300 transition-colors hover:text-ice-200"
                  >
                    {expanded ? 'Réduire' : 'Lire la suite'}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-400">Aucune description fournie pour cet objet.</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
              {typeof detail.ducats === 'number' && detail.ducats > 0 && (
                <span className="inline-flex items-center gap-1.5" title="Valeur en ducats">
                  <Gem className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
                  {formatNumber(detail.ducats)} ducats
                </span>
              )}
              {typeof detail.reqMasteryRank === 'number' && detail.reqMasteryRank > 0 && (
                <span className="inline-flex items-center gap-1.5" title="Maîtrise requise">
                  <GraduationCap className="h-3.5 w-3.5 text-ice-400" aria-hidden="true" />
                  Maîtrise {detail.reqMasteryRank}
                </span>
              )}
              {typeof detail.tradingTax === 'number' && detail.tradingTax > 0 && (
                <span className="inline-flex items-center gap-1.5" title="Taxe d'échange">
                  <Coins className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Taxe {formatNumber(detail.tradingTax)} crédits
                </span>
              )}
              {maxRank !== undefined && (
                <span className="inline-flex items-center gap-1.5" title="Rang maximal">
                  <Star className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                  {maxRank} rangs
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={isTracked ? 'outline' : 'secondary'}
                aria-pressed={isTracked}
                icon={
                  <Star
                    className={cn('h-3.5 w-3.5', isTracked && 'fill-gold-300 text-gold-300')}
                    aria-hidden="true"
                  />
                }
                onClick={handleWatch}
              >
                {isTracked ? 'Suivi' : 'Suivre le prix'}
              </Button>
              <PriceAlertButton
                slug={slug}
                name={itemName}
                icon={iconUrl || undefined}
                rank={topRank}
                bestAsk={spread.bestSell}
                bestBid={spread.bestBuy}
                onNotify={onNotify}
              />
              <Button
                size="sm"
                variant="secondary"
                icon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  void openExternal(marketItemUrl(slug));
                }}
              >
                Ouvrir sur Warframe Market
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {detailQuery.isError && catalogItem && (
          <div className="flex items-start gap-2.5 rounded-xl border border-coral-400/20 bg-coral-400/[0.06] px-3.5 py-2.5 text-xs text-slate-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
            <p className="flex-1">
              Certaines informations détaillées n’ont pas pu être chargées.{' '}
              <button
                type="button"
                className="font-medium text-ice-300 hover:text-ice-200"
                onClick={() => {
                  void detailQuery.refetch();
                }}
              >
                Réessayer
              </button>
            </p>
          </div>
        )}

        {/* Indicateurs de prix */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="panel-soft flex flex-col p-3.5">
              <div className="flex items-start justify-between gap-2">
                <p className="label-caps !tracking-[0.1em] !text-slate-400">{tile.label}</p>
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border',
                    TILE_TONES[tile.tone],
                  )}
                >
                  {tile.icon}
                </span>
              </div>
              <div className="mt-2 min-h-[28px]">
                {tile.loading ? (
                  <Skeleton className="h-6 w-16" />
                ) : (
                  <p
                    className={cn(
                      'font-display text-xl font-semibold leading-tight',
                      tile.value === null ? 'text-slate-400' : 'text-slate-50',
                    )}
                  >
                    {tile.value ?? '—'}
                  </p>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-slate-400">{tile.hint}</p>
              {tile.copy && tile.copyLabel && (
                <button
                  type="button"
                  onClick={() => {
                    if (tile.copy) void handleCopy(tile.copy.message, tile.copy.toast);
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 self-start text-[11px] font-medium text-gold-300 transition-colors hover:text-gold-200"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  {tile.copyLabel}
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Sélecteur de rang */}
        {maxRank !== undefined && (
          <div className="panel-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-sm font-semibold text-slate-100">Rang de l’objet</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Prix et ordres affichés pour le rang {rank ?? maxRank}
                {(rank ?? maxRank) === maxRank ? ' (max)' : ''}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choisir le rang">
              {Array.from({ length: maxRank + 1 }, (_, value) => value).map((value) => {
                const active = value === (rank ?? maxRank);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRank(value)}
                    className={cn(
                      'h-7 min-w-7 rounded-lg border px-2 font-mono text-[11px] font-medium transition-all',
                      active
                        ? 'border-gold-300/50 bg-gradient-to-br from-gold-300 to-gold-500 text-abyss-950'
                        : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100',
                    )}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tendance 48 h */}
        <div className="panel-soft p-4">
          <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">Tendance 48 h</h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Prix médian clôturé par heure{topRank !== undefined ? ` · rang ${topRank}` : ''}
              </p>
            </div>
            {statsSummary.median !== null && (
              <Badge tone="ice">Dernier {formatNumber(statsSummary.median)} p</Badge>
            )}
          </div>

          {statsLoading ? (
            <Skeleton className="h-[156px] w-full rounded-xl" />
          ) : statsSummary.points.length >= 2 ? (
            <>
              <Sparkline points={statsSummary.points} className="mt-2" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                <span>
                  Min. {formatNumber(statsSummary.min)} p · Max. {formatNumber(statsSummary.max)} p
                </span>
                <span>
                  {statsSummary.points.length} points · {formatNumber(statsSummary.volume)} échanges
                </span>
              </div>
            </>
          ) : (
            <div className="mt-3 flex h-[118px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 text-center text-xs text-slate-400">
              <LineChart className="h-5 w-5 text-slate-400" aria-hidden="true" />
              {statsQuery.isError
                ? 'Statistiques momentanément indisponibles.'
                : topRank !== undefined
                  ? `Pas assez d’échanges clôturés au rang ${topRank} sur 48 h pour tracer une tendance.`
                  : 'Pas assez d’échanges clôturés sur 48 h pour tracer une tendance.'}
            </div>
          )}
        </div>

        {/* Carnet d'ordres */}
        <section className="space-y-3" aria-label="Carnet d’ordres">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">Carnet d’ordres en direct</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Joueurs en ligne uniquement
                {topRank !== undefined ? ` · rang ${topRank}${topRank === maxRank ? ' (max)' : ''}` : ''}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              {topQuery.isFetching ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-ice-400" aria-hidden="true" />
                  Actualisation…
                </>
              ) : topQuery.dataUpdatedAt > 0 ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-mint-400" aria-hidden="true" />
                  Mis à jour {formatRelative(new Date(topQuery.dataUpdatedAt).toISOString())}
                </>
              ) : null}
            </span>
          </div>

          {topLoading ? (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
              {[0, 1].map((index) => (
                <div key={index} className="panel-soft space-y-2 p-3">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  {[0, 1, 2, 3].map((row) => (
                    <Skeleton key={row} className="h-11 w-full rounded-xl" />
                  ))}
                </div>
              ))}
            </div>
          ) : topQuery.isError ? (
            <ErrorState
              compact
              title="Carnet d’ordres indisponible"
              message={safeErrorMessage(topQuery.error)}
              onRetry={() => {
                void topQuery.refetch();
              }}
            />
          ) : (topQuery.data?.sell.length ?? 0) === 0 && (topQuery.data?.buy.length ?? 0) === 0 ? (
            <EmptyState
              compact
              icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
              title="Aucun ordre en ligne pour le moment"
              description={
                topRank !== undefined
                  ? `Personne n’a d’offre active au rang ${topRank} pour cet objet. Réessayez dans quelques minutes ou consultez les autres rangs.`
                  : 'Les offres réapparaissent dès qu’un joueur se connecte.'
              }
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    void topQuery.refetch();
                  }}
                >
                  Actualiser
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
              <OrderList
                side="sell"
                orders={topQuery.data?.sell ?? []}
                itemName={itemName}
                onCopy={(message, toast) => {
                  void handleCopy(message, toast);
                }}
              />
              <OrderList
                side="buy"
                orders={topQuery.data?.buy ?? []}
                itemName={itemName}
                onCopy={(message, toast) => {
                  void handleCopy(message, toast);
                }}
              />
            </div>
          )}
        </section>

        {/* Analyses de trading : arbitrage d'ensemble, marge de rang, valeur en ducats */}
        <TradeInsights
          slug={slug}
          detail={detail}
          catalog={catalog}
          bestAsk={spread.bestSell}
          bestBid={spread.bestBuy}
          onSelect={onSelect}
        />

        {/* Publication d'annonce (si connecté à Warframe Market) */}
        <OrderTicket
          itemId={detail.id}
          itemName={itemName}
          maxRank={maxRank}
          bulkTradable={detail.bulkTradable}
          bestAsk={spread.bestSell}
          bestBid={spread.bestBuy}
          onNotify={onNotify}
        />

        {/* Composition d'ensemble */}
        {partItems.length > 1 && (
          <div className="panel-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">Composants de l’ensemble</h3>
                <p className="mt-0.5 text-[11px] text-slate-400">Les pièces qui composent cet ensemble.</p>
              </div>
              <Badge tone="gold">{partUnits} pièces</Badge>
            </div>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {partItems.map(({ part, quantity }) => (
                <li key={part.id}>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]',
                      part.id === detail.id
                        ? 'border-gold-400/30 bg-gold-400/10 text-gold-200'
                        : 'border-white/[0.07] bg-white/[0.03] text-slate-300',
                    )}
                  >
                    <Tag className="h-3 w-3 opacity-60" aria-hidden="true" />
                    {marketItemName(part, language)}
                    {quantity > 1 && (
                      <span className="font-mono text-gold-300">×{quantity}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
          <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Prix indicatifs issus des ordres publics Warframe Market. Les échanges se font dans Warframe, sous
          votre responsabilité.
        </p>
      </div>
    </Card>
  );
}
