import { ChevronRight, Gem, Lock, Package, Target } from 'lucide-react';
import { ImageWithFallback } from '@/components/ui';
import type { Language } from '@/lib/types';
import { cn, formatNumber, warframeImageUrl } from '@/lib/utils';
import {
  formatExpectedDucats,
  REFINEMENT_META,
  rewardName,
  TIER_META,
  type MarketMaps,
  type OwnedRelicView,
} from './relicModel';

export interface RelicCardProps {
  view: OwnedRelicView;
  language: Language;
  market: MarketMaps | null;
  dataLoading: boolean;
  dataError: boolean;
  onOpen: () => void;
}

export function RelicCard({ view, language, market, dataLoading, dataError, onOpen }: RelicCardProps) {
  const { entry, relic, valuation } = view;
  const tierMeta = TIER_META[entry.tier];
  const refinementMeta = REFINEMENT_META[entry.refinement];
  const bestReward = valuation?.rows[0];
  const ev = valuation?.evDucats ?? null;
  const totalEv = ev !== null ? ev * entry.count : null;

  let rewardLine: string;
  if (!relic) {
    rewardLine = dataLoading ? 'Analyse des butins en cours…' : dataError ? 'Tables de butin indisponibles' : 'Butins non référencés';
  } else if (!bestReward) {
    rewardLine = 'Aucun butin référencé pour ce raffinement';
  } else {
    rewardLine = `Meilleur butin : ${rewardName(bestReward.reward, market, language)}`;
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Voir les butins de ${entry.name}, ${refinementMeta.label}, ${formatNumber(entry.count)} en stock`}
      className="panel panel-interactive group relative flex w-full flex-col overflow-hidden p-0 text-left"
    >
      <span className={cn('pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b opacity-80', tierMeta.gradient)} aria-hidden="true" />
      <span
        className="pointer-events-none absolute -right-9 -top-9 h-36 w-36 rounded-full border border-white/[0.04]"
        aria-hidden="true"
      />

      <span className="relative flex flex-1 items-start gap-3 p-4 pb-3">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold leading-none', tierMeta.badge)}>
              <span className={cn('h-1.5 w-1.5 rounded-full', tierMeta.dot)} aria-hidden="true" />
              {entry.tier}
            </span>
            <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium leading-none', refinementMeta.badge)}>
              <span className={cn('h-1.5 w-1.5 rounded-full', refinementMeta.dot)} aria-hidden="true" />
              {refinementMeta.label}
            </span>
            {relic?.vaulted && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/20 px-2 py-1 text-[10px] font-medium leading-none text-slate-400"
                title="Relique actuellement dans le coffre"
              >
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                Coffre
              </span>
            )}
          </span>

          <span className="mt-2.5 block truncate font-display text-lg font-semibold tracking-tight text-slate-50">
            {entry.name}
          </span>

          <span className="mt-1.5 flex items-center gap-1.5 text-[11px] leading-snug text-slate-400">
            <Target className="h-3.5 w-3.5 shrink-0 text-gold-400/80" aria-hidden="true" />
            <span className="truncate" title={rewardLine}>
              {rewardLine}
            </span>
          </span>
        </span>

        <span className="flex shrink-0 flex-col items-end gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-abyss-950/65 px-2 py-1 font-mono text-xs font-semibold leading-none text-gold-200 backdrop-blur">
            <Package className="h-3 w-3 text-gold-400/80" aria-hidden="true" />×{formatNumber(entry.count)}
          </span>
          <span
            className={cn(
              'flex h-12 w-12 items-center justify-center rounded-2xl border backdrop-blur-sm transition-transform duration-200 group-hover:scale-105',
              tierMeta.ring,
            )}
          >
            <ImageWithFallback
              src={relic?.imageName ? warframeImageUrl(relic.imageName) : undefined}
              alt=""
              className="h-10 w-10 object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]"
              fallback={<Gem className={cn('h-6 w-6', tierMeta.text)} aria-hidden="true" />}
            />
          </span>
        </span>
      </span>

      <span className="relative mt-auto flex items-center justify-between gap-3 border-t border-white/[0.06] bg-black/15 px-4 py-2.5">
        <span className="min-w-0">
          {dataLoading && !valuation ? (
            <span className="block font-mono text-[11px] text-slate-500">Valeur en cours de calcul…</span>
          ) : ev !== null && totalEv !== null ? (
            <>
              <span className="block font-mono text-xs font-medium text-gold-200">
                ≈ {formatNumber(Math.round(totalEv))} ducats
              </span>
              <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                soit ≈ {formatExpectedDucats(ev)} ducats par relique
              </span>
            </>
          ) : (
            <span className="block font-mono text-[11px] text-slate-500">
              {dataError || !valuation ? 'Valeur en ducats indisponible' : 'Pas de valeur en ducats'}
            </span>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-slate-500 transition-colors group-hover:text-gold-300">
          Butins
          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </span>
    </button>
  );
}
