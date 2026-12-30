import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Activity, ArrowUpRight, Gem, Info, RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Skeleton,
  type BadgeTone,
} from '@/components/ui';
import type { Language } from '@/lib/types';
import {
  cn,
  formatNumber,
  humanizeSlug,
  marketItemIcon,
  marketItemName,
  safeErrorMessage,
} from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  getMaxRank,
  marketKeys,
  useMarketCatalog,
  useRecentOrders,
  type MarketCatalogItem,
} from '../marketApi';
import {
  buildMarketPulse,
  type MarketPulseEntry,
  type MarketPulseSignal,
} from './ducatModel';

export interface MarketPulseProps {
  onSelect: (slug: string) => void;
  className?: string;
}

const SIGNAL_META: Record<
  MarketPulseSignal,
  { label: string; tone: BadgeTone; bar: string; title: string }
> = {
  demande: {
    label: 'Demande forte',
    tone: 'gold',
    bar: 'from-gold-400 to-gold-200',
    title: 'Plus d’ordres d’achat que de vente : la demande dépasse l’offre. Bon moment pour vendre.',
  },
  equilibre: {
    label: 'Équilibré',
    tone: 'ice',
    bar: 'from-ice-500 to-ice-300',
    title: 'Achats et ventes s’équilibrent : les prix devraient rester stables.',
  },
  offre: {
    label: 'Offre forte',
    tone: 'coral',
    bar: 'from-coral-500 to-coral-400',
    title: 'Plus d’ordres de vente que d’achat : l’offre domine. Bon moment pour acheter bas.',
  },
};

/** Lignes (objet + rang) chargées avant de séparer demande et offre : couvre tous les signaux utiles. */
const PULSE_FETCH_LIMIT = 200;
const PULSE_ROWS_PER_SIDE = 5;

interface PulseTableProps {
  rows: MarketPulseEntry[];
  byId: Map<string, MarketCatalogItem>;
  language: Language;
  onSelect: (slug: string) => void;
}

function PulseTable({ rows, byId, language, onSelect }: PulseTableProps) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-y border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-400">
            <th scope="col" className="px-5 py-2 font-medium">
              Objet
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Pression
            </th>
            <th
              scope="col"
              className="px-3 py-2 text-right font-medium"
              title="Ordres d’achat récents · unités demandées"
            >
              Achats
            </th>
            <th
              scope="col"
              className="px-3 py-2 text-right font-medium"
              title="Ordres de vente récents · unités offertes"
            >
              Ventes
            </th>
            <th
              scope="col"
              className="px-5 py-2 text-right font-medium"
              title="Meilleur achat / meilleure vente par unité"
            >
              Prix achat / vente
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const meta = SIGNAL_META[row.signal];
            const item = byId.get(row.itemId);
            const name = (item ? marketItemName(item, language) : '') || humanizeSlug(row.slug);
            const icon = marketItemIcon(item, language);
            const itemMaxRank = getMaxRank(item);
            const pressurePercent = Math.round(row.pressure * 100);
            return (
              <tr
                key={`${row.itemId}-${row.rank ?? 'any'}`}
                className="border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]"
              >
                <td className="px-5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onSelect(row.slug)}
                    className="group flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-offset-4"
                    title={`Voir ${name} dans le marché`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                      <ImageWithFallback
                        src={icon}
                        alt=""
                        className="h-full w-full object-contain p-1"
                        fallback={<Gem className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-slate-100 group-hover:text-gold-200">
                        {name}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400">
                        {formatNumber(row.totalOrders)} ordre{row.totalOrders > 1 ? 's' : ''}{' '}
                        récent{row.totalOrders > 1 ? 's' : ''}
                        {row.rank !== null
                          ? ` · rang ${row.rank}${itemMaxRank !== undefined && row.rank === itemMaxRank ? ' (max)' : ''}`
                          : ''}
                      </span>
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-gold-300"
                      aria-hidden="true"
                    />
                  </button>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <div
                      className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.07]"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pressurePercent}
                      aria-label={`Pression d’achat pour ${name}`}
                    >
                      <div
                        className={cn('h-full rounded-full bg-gradient-to-r', meta.bar)}
                        style={{ width: `${pressurePercent}%` }}
                      />
                    </div>
                    <span className="w-9 text-right font-mono text-slate-300">
                      {pressurePercent} %
                    </span>
                  </div>
                </td>
                <td
                  className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] text-slate-400"
                  title="Ordres d’achat récents · unités demandées"
                >
                  <span className="font-mono text-slate-200">{formatNumber(row.buyOrders)}</span>{' '}
                  ordre{row.buyOrders > 1 ? 's' : ''} ·{' '}
                  <span className="font-mono text-slate-300">{formatNumber(row.buyQuantity)}</span> u
                </td>
                <td
                  className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] text-slate-400"
                  title="Ordres de vente récents · unités offertes"
                >
                  <span className="font-mono text-slate-200">{formatNumber(row.sellOrders)}</span>{' '}
                  ordre{row.sellOrders > 1 ? 's' : ''} ·{' '}
                  <span className="font-mono text-slate-300">{formatNumber(row.sellQuantity)}</span>{' '}
                  u
                </td>
                <td className="whitespace-nowrap px-5 py-2.5 text-right font-mono">
                  <span className="text-mint-300" title="Meilleur prix d’achat en ligne (par unité)">
                    {row.bestBuy !== null ? `${formatNumber(row.bestBuy)} p` : '—'}
                  </span>
                  <span className="mx-1 text-slate-400">/</span>
                  <span className="text-ice-300" title="Meilleur prix de vente en ligne (par unité)">
                    {row.bestSell !== null ? `${formatNumber(row.bestSell)} p` : '—'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface PulseSectionProps extends PulseTableProps {
  title: string;
  hint: string;
  tone: BadgeTone;
}

function PulseSection({ title, hint, tone, rows, byId, language, onSelect }: PulseSectionProps) {
  return (
    <section aria-label={title} className="pb-1">
      <div className="flex flex-wrap items-center gap-2 px-5 py-3">
        <Badge tone={tone}>{title}</Badge>
        <p className="text-[11px] text-slate-400">{hint}</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 pb-3 text-[11px] text-slate-400">
          Aucun objet dans ce cas sur les 4 dernières heures.
        </p>
      ) : (
        <PulseTable rows={rows} byId={byId} language={language} onSelect={onSelect} />
      )}
    </section>
  );
}

/**
 * Radar du marché : pression d'achat par objet calculée sur les annonces récentes
 * (4 h, joueurs en ligne). Deux classements : demande forte (plutôt vendre) et
 * offre forte (plutôt acheter).
 */
export function MarketPulse({ onSelect, className }: MarketPulseProps) {
  const language = useAppStore((state) => state.language);
  const queryClient = useQueryClient();
  const recentQuery = useRecentOrders();
  const catalogQuery = useMarketCatalog();

  const orders = recentQuery.data;
  const catalog = catalogQuery.data;

  const rows = useMemo(
    () =>
      buildMarketPulse(orders ?? [], catalog ?? [], {
        limit: PULSE_FETCH_LIMIT,
        minOrders: 2,
      }),
    [orders, catalog],
  );

  // Demande forte : pression la plus haute, puis le plus d'ordres et de volume.
  const demandRows = useMemo(
    () =>
      rows
        .filter((row) => row.signal === 'demande')
        .sort(
          (a, b) =>
            b.pressure - a.pressure ||
            b.totalOrders - a.totalOrders ||
            b.buyQuantity + b.sellQuantity - (a.buyQuantity + a.sellQuantity) ||
            a.slug.localeCompare(b.slug),
        )
        .slice(0, PULSE_ROWS_PER_SIDE),
    [rows],
  );

  // Offre forte : pression la plus basse, puis le plus d'ordres et de volume.
  const supplyRows = useMemo(
    () =>
      rows
        .filter((row) => row.signal === 'offre')
        .sort(
          (a, b) =>
            a.pressure - b.pressure ||
            b.totalOrders - a.totalOrders ||
            b.buyQuantity + b.sellQuantity - (a.buyQuantity + a.sellQuantity) ||
            a.slug.localeCompare(b.slug),
        )
        .slice(0, PULSE_ROWS_PER_SIDE),
    [rows],
  );

  const balancedCount = useMemo(
    () => rows.filter((row) => row.signal === 'equilibre').length,
    [rows],
  );
  const hasRows = demandRows.length > 0 || supplyRows.length > 0;

  const byId = useMemo(() => new Map((catalog ?? []).map((item) => [item.id, item])), [catalog]);

  const initialLoading = !hasRows && (recentQuery.isPending || catalogQuery.isPending);
  const failed = !hasRows && !initialLoading && (recentQuery.isError || catalogQuery.isError);
  const fetching = recentQuery.isFetching || catalogQuery.isFetching;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: marketKeys.recent(language) });
    if (catalogQuery.isError) void catalogQuery.refetch();
  };

  return (
    <Card className={cn('overflow-hidden p-0', className)} aria-label="Radar du marché">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ice-400/20 bg-ice-400/[0.08] text-ice-300">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-slate-100">Radar du marché</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Pression d’achat des 4 dernières heures : voyez qui attend quoi avant de fixer votre
              prix.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={fetching && !initialLoading}
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={refresh}
        >
          Actualiser
        </Button>
      </header>

      {initialLoading ? (
        <div className="space-y-2 p-5" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-xl bg-white/[0.02] px-3 py-2.5">
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
              <Skeleton className="h-3.5 flex-1" style={{ width: `${45 + ((index * 11) % 25)}%` }} />
              <Skeleton className="hidden h-5 w-20 rounded-full sm:block" />
              <Skeleton className="hidden h-3.5 w-20 md:block" />
              <Skeleton className="h-3.5 w-14" />
            </div>
          ))}
        </div>
      ) : failed ? (
        <div className="p-5">
          <ErrorState
            compact
            title="Radar indisponible"
            message={`${safeErrorMessage(recentQuery.error ?? catalogQuery.error)} Vérifiez votre connexion puis réessayez.`}
            onRetry={refresh}
          />
        </div>
      ) : !hasRows ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Info className="h-5 w-5" aria-hidden="true" />}
            title="Pas assez d’offres récentes"
            description="Le radar a besoin d’au moins deux annonces récentes sur un même objet, avec une demande ou une offre nettement dominante. Revenez dans quelques minutes."
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={refresh}
              >
                Actualiser
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="divide-y divide-white/[0.06]">
            <PulseSection
              title="Demande forte — à vendre"
              hint="Des acheteurs attendent : vendez ces objets au prix fort."
              tone="gold"
              rows={demandRows}
              byId={byId}
              language={language}
              onSelect={onSelect}
            />
            <PulseSection
              title="Offre forte — à acheter"
              hint="Trop de vendeurs : achetez bas sans vous presser."
              tone="coral"
              rows={supplyRows}
              byId={byId}
              language={language}
              onSelect={onSelect}
            />
          </div>
          <footer className="flex items-start gap-1.5 border-t border-white/[0.06] px-5 py-3 text-[11px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <p>
              Annonces récentes en ligne (4 h, 500 max). Pression = quantité demandée / (demandée +
              offerte). Demande forte : 65 % ou plus ; offre forte : 35 % ou moins
              {balancedCount > 0
                ? ` ; ${balancedCount} objet${balancedCount > 1 ? 's' : ''} équilibré${balancedCount > 1 ? 's' : ''} non affiché${balancedCount > 1 ? 's' : ''}`
                : ''}
              . Demande forte : vendez au prix fort ; offre forte : achetez bas. Mods et arcanes : chaque rang
              est classé séparément.
            </p>
          </footer>
        </>
      )}
    </Card>
  );
}

export default MarketPulse;
