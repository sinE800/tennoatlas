import { useEffect, useMemo, useRef } from 'react';
import {
  ArrowUpRight,
  Coins,
  Gem,
  Info,
  Lock,
  Package,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, ImageWithFallback, LoadingState, Skeleton } from '@/components/ui';
import { openExternal } from '@/lib/desktop';
import type { Language, RelicInventoryEntry, RelicRefinement, RelicTier } from '@/lib/types';
import { cn, formatNumber, marketItemIcon, warframeImageUrl } from '@/lib/utils';
import {
  formatChance,
  formatExpectedDucats,
  isRelicTier,
  ownedCountFor,
  rarityBadgeClass,
  rarityLabel,
  REFINEMENT_META,
  RELIC_REFINEMENTS,
  rewardDucats,
  rewardName,
  TIER_META,
  valuateRelic,
  type MarketMaps,
  type RelicCatalog,
  type RelicDetails,
} from './relicModel';

export interface RelicDetailModalProps {
  relicKey: string;
  refinement: RelicRefinement;
  ownedEntries: RelicInventoryEntry[];
  catalog: RelicCatalog | null;
  market: MarketMaps | null;
  language: Language;
  dataLoading: boolean;
  dataError: boolean;
  onRetryData: () => void;
  onChangeRefinement: (refinement: RelicRefinement) => void;
  onClose: () => void;
}

function splitRelicKey(key: string): { tier: RelicTier | null; code: string } {
  const [tierPart, ...rest] = key.split(/\s+/);
  return {
    tier: tierPart && isRelicTier(tierPart) ? tierPart : null,
    code: rest.join(' ') || key,
  };
}

export function RelicDetailModal({
  relicKey,
  refinement,
  ownedEntries,
  catalog,
  market,
  language,
  dataLoading,
  dataError,
  onRetryData,
  onChangeRefinement,
  onClose,
}: RelicDetailModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  const relic: RelicDetails | undefined = catalog?.get(relicKey);
  const { tier: parsedTier, code } = splitRelicKey(relicKey);
  const tier: RelicTier | null = relic?.tier ?? parsedTier;
  const tierMeta = tier ? TIER_META[tier] : null;
  const refinementMeta = REFINEMENT_META[refinement];
  const ownedCount = ownedCountFor(ownedEntries, relicKey, refinement);

  const valuation = useMemo(() => {
    if (!relic) return null;
    // Les chances restent affichables même si le catalogue Market (ducats) n'est pas disponible.
    return valuateRelic(relic, refinement, market);
  }, [relic, market, refinement]);

  const ladder = useMemo(() => {
    if (!relic) return [];
    return RELIC_REFINEMENTS.map((ref) => ({
      refinement: ref,
      owned: ownedCountFor(ownedEntries, relicKey, ref),
      evDucats: market ? valuateRelic(relic, ref, market).evDucats : null,
    }));
  }, [relic, market, ownedEntries, relicKey]);

  const totalForOwned =
    ownedCount > 0 && valuation?.evDucats !== null && valuation?.evDucats !== undefined
      ? valuation.evDucats * ownedCount
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-abyss-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="relic-modal-title"
        className="panel relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
      >
        {/* En-tête */}
        <div className="relative shrink-0 overflow-hidden border-b border-white/[0.06] px-5 pb-5 pt-5 sm:px-6">
          <div
            className={cn('pointer-events-none absolute inset-0 bg-gradient-to-br', tierMeta?.gradient ?? 'from-white/[0.05] to-transparent')}
            aria-hidden="true"
          />
          <div className="bg-grid-faint pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fermer le détail de la relique"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-abyss-950/70 text-slate-300 backdrop-blur transition hover:border-white/20 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="relative flex items-start gap-4 pr-10">
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {tier && tierMeta && (
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold leading-none', tierMeta.badge)}>
                    <span className={cn('h-1.5 w-1.5 rounded-full', tierMeta.dot)} aria-hidden="true" />
                    {tier}
                  </span>
                )}
                <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium leading-none', refinementMeta.badge)}>
                  <span className={cn('h-1.5 w-1.5 rounded-full', refinementMeta.dot)} aria-hidden="true" />
                  {refinementMeta.label}
                </span>
                {relic?.vaulted && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/25 px-2 py-1 text-[10px] font-medium leading-none text-slate-400">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    Coffre
                  </span>
                )}
              </div>
              <h2 id="relic-modal-title" className="font-display text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                {tier ? `${tier} ${code}` : relicKey}
              </h2>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  {ownedCount > 0 ? (
                    <>
                      Dans votre inventaire :{' '}
                      <strong className="font-mono font-semibold text-gold-300">×{formatNumber(ownedCount)}</strong>
                    </>
                  ) : (
                    'Absente de votre inventaire'
                  )}
                </span>
                {relic && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{relic.rewards.length} butins possibles</span>
                  </>
                )}
              </p>
            </div>

            <div
              className={cn(
                'relative hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl border sm:flex',
                tierMeta?.ring ?? 'border-white/10 bg-white/[0.04]',
              )}
            >
              <ImageWithFallback
                src={relic?.imageName ? warframeImageUrl(relic.imageName) : undefined}
                alt=""
                className="h-16 w-16 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.55)]"
                fallback={<Gem className={cn('h-8 w-8', tierMeta?.text ?? 'text-slate-400')} aria-hidden="true" />}
              />
            </div>
          </div>
        </div>

        {/* Corps défilant */}
        <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {dataError && !relic && !dataLoading ? (
            <ErrorState
              compact
              title="Tables de butin indisponibles"
              message="Impossible de charger les chances de butin (WFCD) et les valeurs en ducats (Warframe Market)."
              onRetry={onRetryData}
            />
          ) : dataLoading && !relic ? (
            <div className="space-y-3">
              <LoadingState compact label="Chargement des butins et des valeurs en ducats…" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : !relic ? (
            <EmptyState
              compact
              icon={<Gem className="h-5 w-5" aria-hidden="true" />}
              title="Butins introuvables pour cette relique"
              description="Les tables WFCD ne référencent pas encore cette relique, ou son code est inconnu. La quantité de votre inventaire reste valide."
            />
          ) : (
            <>
              {/* Valeur attendue */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="panel-soft flex items-center gap-3 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-300">
                    <Coins className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="label-caps !tracking-[0.12em] !text-slate-500">Par relique</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold leading-tight text-slate-50">
                      {dataLoading && !market
                        ? 'Calcul…'
                        : valuation?.evDucats !== null && valuation?.evDucats !== undefined
                          ? `≈ ${formatExpectedDucats(valuation.evDucats)} ducats`
                          : '—'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Espérance en ducats</p>
                  </div>
                </div>
                <div className="panel-soft flex items-center gap-3 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ice-400/25 bg-ice-400/10 text-ice-300">
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="label-caps !tracking-[0.12em] !text-slate-500">
                      {ownedCount > 0 ? `Vos ${formatNumber(ownedCount)} relique${ownedCount > 1 ? 's' : ''}` : 'Votre stock'}
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-semibold leading-tight text-slate-50">
                      {ownedCount === 0
                        ? '—'
                        : totalForOwned !== null
                          ? `≈ ${formatNumber(Math.round(totalForOwned))} ducats`
                          : '—'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {ownedCount === 0 ? 'Aucune dans votre inventaire' : 'Valeur cumulée estimée'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Comparateur de raffinements */}
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-100">Comparer les raffinements</h3>
                  <span className="text-[11px] text-slate-500">Chances et valeur évoluent avec le raffinement</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {ladder.map((step) => {
                    const meta = REFINEMENT_META[step.refinement];
                    const active = step.refinement === refinement;
                    return (
                      <button
                        key={step.refinement}
                        type="button"
                        onClick={() => onChangeRefinement(step.refinement)}
                        aria-pressed={active}
                        className={cn(
                          'group rounded-xl border px-3 py-2.5 text-left transition-all',
                          active
                            ? 'border-gold-400/40 bg-gold-400/[0.09] shadow-[0_10px_28px_-18px_rgba(229,183,108,0.8)]'
                            : 'border-white/[0.07] bg-white/[0.025] hover:border-white/15 hover:bg-white/[0.05]',
                        )}
                      >
                        <span className="flex items-center justify-between gap-1">
                          <span className={cn('text-xs font-medium', active ? 'text-gold-200' : 'text-slate-300')}>
                            {meta.label}
                          </span>
                          {step.owned > 0 && (
                            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] leading-none text-slate-300">
                              ×{formatNumber(step.owned)}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block font-mono text-[11px] text-slate-400">
                          {step.evDucats !== null ? `≈ ${formatExpectedDucats(step.evDucats)} ducats` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tableau des butins */}
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-100">Butins possibles — {refinementMeta.label}</h3>
                  {valuation && valuation.evDucats !== null && (
                    <span className="text-[11px] text-slate-500">
                      {formatChance(valuation.knownChance)} des chances valorisées en ducats
                    </span>
                  )}
                </div>

                {valuation && valuation.rows.length > 0 ? (
                  <div className="scroll-thin overflow-x-auto rounded-xl border border-white/[0.07] bg-black/20">
                    <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                          <th scope="col" className="px-3.5 py-2.5 font-medium">Récompense</th>
                          <th scope="col" className="px-3 py-2.5 font-medium">Rareté</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-medium">Chance</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-medium">Ducats</th>
                          <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Contribution</th>
                        </tr>
                      </thead>
                      <tbody>
                        {valuation.rows.map((row, index) => {
                          const marketItem = row.reward.slug && market ? market.bySlug.get(row.reward.slug) : undefined;
                          const icon = marketItemIcon(marketItem, language);
                          const name = rewardName(row.reward, market, language);
                          return (
                            <tr
                              key={row.reward.key}
                              className={cn(
                                'border-b border-white/[0.04] last:border-b-0',
                                index === 0 && row.expectedDucats > 0 && 'bg-gold-400/[0.035]',
                              )}
                            >
                              <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-white/[0.03]">
                                    <ImageWithFallback
                                      src={icon}
                                      alt=""
                                      className="h-full w-full object-contain p-0.5"
                                      fallback={<Sparkles className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />}
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="max-w-[220px] truncate font-medium text-slate-100" title={name}>
                                      {name}
                                    </p>
                                    {row.reward.slug && (
                                      <button
                                        type="button"
                                        onClick={() => void openExternal(`https://warframe.market/items/${row.reward.slug}`)}
                                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-slate-500 transition hover:text-ice-300"
                                      >
                                        Voir le marché
                                        <ArrowUpRight className="h-2.5 w-2.5" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={cn(
                                    'inline-flex whitespace-nowrap rounded-full border px-2 py-1 text-[10px] font-medium leading-none',
                                    rarityBadgeClass(row.reward.rarity),
                                  )}
                                >
                                  {rarityLabel(row.reward.rarity)}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-slate-200">{formatChance(row.chance)}</td>
                              <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                                {row.ducats !== undefined ? formatNumber(row.ducats) : <span className="text-slate-600">—</span>}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono font-medium text-gold-300">
                                {row.expectedDucats > 0 ? `+${formatExpectedDucats(row.expectedDucats)}` : <span className="text-slate-600">0</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={<Info className="h-5 w-5" aria-hidden="true" />}
                    title="Aucune chance de butin pour ce raffinement"
                    description="Les tables WFCD ne fournissent pas de probabilités pour cette combinaison."
                  />
                )}

                <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {market
                      ? 'Estimation calculée à partir des chances WFCD et des valeurs en ducats du marché. Les crédits, ressources et butins sans valeur en ducats comptent pour 0. Les prix du marché peuvent varier.'
                      : 'Les chances WFCD sont affichées, mais les valeurs en ducats du marché ne sont pas disponibles pour le moment.'}
                  </span>
                </p>
              </div>
            </>
          )}
        </div>

        {/* Pied */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] bg-abyss-950/45 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Badge tone="neutral" dot>
              {refinementMeta.label}
            </Badge>
            <span>{ownedCount > 0 ? `${formatNumber(ownedCount)} en stock` : 'Stock : 0'}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>
    </div>
  );
}
