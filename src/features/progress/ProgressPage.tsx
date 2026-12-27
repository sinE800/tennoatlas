import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Backpack,
  Boxes,
  CheckCircle2,
  ChevronDown,
  Clock,
  Gem,
  Hammer,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  Sparkles,
  Target,
  TrendingUp,
  Wrench,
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
import { useNow } from '@/hooks/useNow';
import { cn, formatNumber, safeErrorMessage, warframeImageUrl } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  normalizeForSearch,
  useWarframes,
  useWeapons,
  weaponCategoryBadge,
  weaponTypeLabel,
} from '@/features/arsenal/arsenalModel';
import { loadRelicSnapshot } from '@/features/relics/aleca';
import {
  MAX_FOUNDRY_GOALS,
  buildRecipes,
  indexRecipes,
  summarizeGoals,
} from '@/features/foundry/foundryModel';
import { AlecaStatsCard } from './AlecaStatsCard';
import {
  MAX_MASTERY_RANK,
  buildCollectionRows,
  buildMasteryTargets,
  computeCollectionTotals,
  computeMastery,
  planNextRank,
  type MasteryTarget,
} from './progressModel';

const TARGET_PAGE_SIZE = 12;

function goTo(hash: string) {
  window.location.hash = hash;
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="panel-soft min-w-0 rounded-xl p-2.5 sm:p-3">
      <p className="label-caps truncate !text-[8px] !tracking-[0.12em] !text-slate-500 sm:!text-[9px]">{label}</p>
      <p className="mt-1 truncate font-display text-[14px] font-semibold leading-tight text-slate-50 sm:text-base">{value}</p>
      <p className="mt-0.5 truncate text-[10px] text-slate-500">{hint}</p>
    </div>
  );
}

function targetKindBadge(target: MasteryTarget): string {
  if (target.kind === 'warframe') {
    return target.category === 'Archwing' ? 'Archwing' : 'Warframe';
  }
  return weaponCategoryBadge(target.category);
}

function targetTypeLine(target: MasteryTarget): string {
  if (target.kind === 'warframe') return target.category === 'Archwing' ? 'Archwing' : 'Warframe';
  const type = target.type ? weaponTypeLabel(target.type) : '';
  return type || 'Arme';
}

export default function ProgressPage() {
  const now = useNow(30_000);
  const language = useAppStore((state) => state.language);
  const mastered = useAppStore((state) => state.mastered);
  const owned = useAppStore((state) => state.owned);
  const inventory = useAppStore((state) => state.inventory);
  const goals = useAppStore((state) => state.foundryGoals);
  const jobs = useAppStore((state) => state.foundryJobs);
  const favorites = useAppStore((state) => state.favorites);
  const tracked = useAppStore((state) => state.tracked);
  const addFoundryGoal = useAppStore((state) => state.addFoundryGoal);

  const framesQuery = useWarframes(language);
  const weaponsQuery = useWeapons(language);

  const [targetQuery, setTargetQuery] = useState('');
  const [targetKind, setTargetKind] = useState<'all' | 'warframe' | 'weapon'>('all');
  const [showLocked, setShowLocked] = useState(false);
  const [visibleTargets, setVisibleTargets] = useState(TARGET_PAGE_SIZE);
  const [goalNotice, setGoalNotice] = useState<string | null>(null);
  const [relicSnapshot] = useState(() => loadRelicSnapshot());

  const frames = framesQuery.data ?? [];
  const weapons = weaponsQuery.data ?? [];
  const dataReady = Boolean(framesQuery.data && weaponsQuery.data);
  const loading = framesQuery.isPending || weaponsQuery.isPending;
  const fatalError = (framesQuery.isError && !framesQuery.data) || (weaponsQuery.isError && !weaponsQuery.data);

  const masteredSet = useMemo(() => new Set(mastered), [mastered]);
  const ownedSet = useMemo(() => new Set(owned), [owned]);

  const mastery = useMemo(
    () => (dataReady ? computeMastery(frames, weapons, masteredSet) : null),
    [dataReady, frames, weapons, masteredSet],
  );
  const targets = useMemo(
    () => (dataReady ? buildMasteryTargets(frames, weapons, masteredSet, ownedSet) : []),
    [dataReady, frames, weapons, masteredSet, ownedSet],
  );
  const plan = useMemo(
    () => (mastery ? planNextRank(targets, mastery.rank, mastery.pointsToNext) : null),
    [mastery, targets],
  );
  const collectionRows = useMemo(
    () => (dataReady ? buildCollectionRows(frames, weapons, ownedSet, masteredSet) : []),
    [dataReady, frames, weapons, ownedSet, masteredSet],
  );
  const totals = useMemo(() => computeCollectionTotals(frames, weapons, ownedSet, masteredSet), [frames, weapons, ownedSet, masteredSet]);
  const recipesByUniqueName = useMemo(() => indexRecipes(buildRecipes(frames, weapons)), [frames, weapons]);
  const goalSummary = useMemo(
    () => summarizeGoals(goals, recipesByUniqueName, inventory),
    [goals, recipesByUniqueName, inventory],
  );
  const goalsByUniqueName = useMemo(() => new Map(goals.map((goal) => [goal.uniqueName, goal])), [goals]);

  useEffect(() => {
    setVisibleTargets(TARGET_PAGE_SIZE);
  }, [targetQuery, targetKind, showLocked]);

  const sortedTargets = useMemo(() => {
    if (!mastery) return [];
    const tokens = normalizeForSearch(targetQuery).split(/\s+/).filter(Boolean);
    const unlocked = targets
      .filter((target) => target.masteryReq <= mastery.rank)
      .sort((a, b) => b.points - a.points || a.masteryReq - b.masteryReq || a.name.localeCompare(b.name, 'fr', { numeric: true }));
    const locked = targets
      .filter((target) => target.masteryReq > mastery.rank)
      .sort((a, b) => a.masteryReq - b.masteryReq || b.points - a.points || a.name.localeCompare(b.name, 'fr', { numeric: true }));
    return [...unlocked, ...(showLocked ? locked : [])].filter((target) => {
      if (targetKind !== 'all' && target.kind !== targetKind) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeForSearch(`${target.name} ${target.category ?? ''} ${target.type ?? ''}`);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [targets, mastery, targetQuery, targetKind, showLocked]);

  const readyJobs = jobs.filter((job) => job.completesAt <= now).length;
  const inventoryKeys = Object.keys(inventory).length;
  const inventoryUnits = Object.values(inventory).reduce((sum, value) => sum + value, 0);
  const relicReferences = relicSnapshot?.entries.length ?? 0;
  const relicTotal = relicSnapshot ? relicSnapshot.entries.reduce((sum, entry) => sum + entry.count, 0) : null;
  const remainingTargets = sortedTargets.length - visibleTargets;
  const targetFiltersActive = targetQuery.trim().length > 0 || targetKind !== 'all' || showLocked;

  const resetTargetFilters = () => {
    setTargetQuery('');
    setTargetKind('all');
    setShowLocked(false);
  };

  const handleForgeGoal = (target: MasteryTarget) => {
    if (goalsByUniqueName.has(target.uniqueName)) return;
    if (goals.length >= MAX_FOUNDRY_GOALS) {
      setGoalNotice(`Limite de ${MAX_FOUNDRY_GOALS} objectifs de forge atteinte. Retirez un objectif dans la Forge.`);
      return;
    }
    addFoundryGoal({
      uniqueName: target.uniqueName,
      kind: target.kind,
      name: target.name,
      imageName: target.imageName,
      quantity: 1,
    });
    setGoalNotice(`« ${target.name} » ajouté à vos objectifs de forge.`);
  };

  const kindOptions: SegmentOption<'all' | 'warframe' | 'weapon'>[] = [
    { value: 'all', label: 'Tous' },
    { value: 'warframe', label: 'Warframes' },
    { value: 'weapon', label: 'Armes' },
  ];

  return (
    <div className="space-y-5">
      {/* Héros */}
      <Card className="overflow-hidden p-0">
        <div className="grid lg:grid-cols-[1.02fr_1.1fr]">
          <div className="relative overflow-hidden p-5 sm:p-6">
            <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-gold-400/[0.09] blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-violet-400/[0.08] blur-3xl" />
            <TrendingUp aria-hidden="true" className="pointer-events-none absolute -bottom-9 -right-7 h-48 w-48 text-white/[0.035]" />
            <div className="relative">
              <p className="label-caps text-gold-300/90">Progression & Statistiques</p>
              <h2 className="mt-2 font-display text-[26px] font-semibold leading-[1.08] tracking-tight text-slate-50 sm:text-[30px]">
                Votre rang. Votre collection.
                <br />
                <span className="text-gradient-gold">Vos chiffres.</span>
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
                Estimez votre rang de maîtrise à partir de votre arsenal local, voyez ce qu’il vous reste à apprendre et réunissez
                vos statistiques de collection — avec, en option, vos statistiques de compte AlecaFrame.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge tone="mint" icon={<Lock className="h-3 w-3" aria-hidden="true" />}>
                  Calcul local
                </Badge>
                <Badge tone="neutral" icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}>
                  Codex WFCD
                </Badge>
                <Badge tone="violet" icon={<TrendingUp className="h-3 w-3" aria-hidden="true" />}>
                  AlecaFrame facultatif
                </Badge>
              </div>
            </div>
          </div>

          <div className="relative flex flex-col justify-center border-t border-white/[0.07] p-5 sm:p-6 lg:border-l lg:border-t-0">
            {loading ? (
              <div className="space-y-4" role="status" aria-label="Chargement de la progression">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-9 w-44" />
                <Skeleton className="h-2 w-full rounded-full" />
                <div className="grid grid-cols-3 gap-2.5">
                  <Skeleton className="h-[76px] rounded-xl" />
                  <Skeleton className="h-[76px] rounded-xl" />
                  <Skeleton className="h-[76px] rounded-xl" />
                </div>
              </div>
            ) : mastery ? (
              <>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="label-caps text-slate-400">Rang de maîtrise estimé</p>
                    <p className="mt-1.5 font-display text-[32px] font-semibold leading-none tracking-tight text-slate-50">
                      {mastery.rankLabel}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xs text-slate-300">
                      {formatNumber(mastery.pointsIntoRank)} / {formatNumber(mastery.pointsForNext)} pts
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {mastery.nextRankLabel ? `vers ${mastery.nextRankLabel}` : 'rang maximal du codex'}
                    </p>
                  </div>
                </div>
                <ProgressBar
                  value={mastery.rankProgressPercent}
                  className="mt-3.5 h-2"
                  barClassName="bg-gradient-to-r from-ice-400 via-gold-300 to-gold-400"
                  label="Progression vers le rang de maîtrise suivant"
                />
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <MiniStat label="Points" value={formatNumber(mastery.points)} hint={`${formatNumber(mastery.totalPossible)} max codex`} />
                  <MiniStat label="Codex" value={`${Math.round(mastery.completionPercent)} %`} hint={`${formatNumber(mastery.masteredCount)} / ${formatNumber(mastery.masterableCount)} maîtrisés`} />
                  <MiniStat label="Reste à apprendre" value={formatNumber(mastery.masterableCount - mastery.masteredCount)} hint="objets du codex" />
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                  <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  Estimation : chaque objet coché « maîtrisé » compte au rang maximal (30, ou 40 pour les armes surclassées). Carte
                  stellaire, junctions et intrinsèques ne sont pas comptés.
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400">La progression sera estimée dès que le codex sera chargé.</p>
            )}
          </div>
        </div>
      </Card>

      {fatalError && (
        <ErrorState
          title="Codex indisponible"
          message={safeErrorMessage(framesQuery.error ?? weaponsQuery.error)}
          onRetry={() => {
            if (framesQuery.isError) void framesQuery.refetch();
            if (weaponsQuery.isError) void weaponsQuery.refetch();
          }}
        />
      )}

      {mastery && plan && (
        <>
          {/* Objectif rang suivant */}
          <section aria-labelledby="progress-next-rank-heading">
            <Card className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="label-caps mb-1">Prochain palier</p>
                  <h2 id="progress-next-rank-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
                    Objectif : rang suivant
                  </h2>
                </div>
                {mastery.nextRankLabel ? (
                  <Badge tone="gold" size="md" icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}>
                    {mastery.nextRankLabel}
                  </Badge>
                ) : (
                  <Badge tone="mint" size="md">
                    Rang maximal
                  </Badge>
                )}
              </div>

              {mastery.rank >= MAX_MASTERY_RANK || mastery.nextThreshold === null ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3.5 py-3 text-xs leading-relaxed text-mint-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
                  <span>Vous avez atteint le rang maximal pris en charge (Légendaire 6 · MR 36) avec le codex disponible.</span>
                </div>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-slate-300">
                    Il vous manque{' '}
                    <span className="font-semibold text-gold-200">{formatNumber(mastery.pointsToNext)} points</span> pour atteindre{' '}
                    <span className="font-semibold text-slate-100">{mastery.nextRankLabel}</span>.
                  </p>
                  <ProgressBar
                    value={mastery.rankProgressPercent}
                    className="h-2"
                    barClassName="bg-gradient-to-r from-ice-500 via-ice-300 to-gold-300"
                    label="Avancement vers le rang suivant"
                  />

                  {plan.picks.length > 0 ? (
                    <>
                      <div
                        className={cn(
                          'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed',
                          plan.enough
                            ? 'border-mint-400/20 bg-mint-400/[0.05] text-slate-300'
                            : 'border-amber-400/20 bg-amber-400/[0.05] text-slate-300',
                        )}
                      >
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
                        <span>
                          {plan.enough ? (
                            <>
                              Avec les objets déjà débloqués à votre rang,{' '}
                              <span className="font-semibold text-slate-100">
                                {formatNumber(plan.picks.length)} objet{plan.picks.length > 1 ? 's' : ''}
                              </span>{' '}
                              du codex {plan.picks.length > 1 ? 'suffisent' : 'suffit'} ({formatNumber(plan.pointsCovered)} points).
                            </>
                          ) : (
                            <>
                              Le codex accessible à votre rang couvre{' '}
                              <span className="font-semibold text-slate-100">
                                {formatNumber(plan.pointsCovered)} points sur {formatNumber(mastery.pointsToNext)}
                              </span>
                              . Les nœuds de la Carte stellaire, les junctions, les intrinsèques Railjack/Drifter et les compagnons
                              ajoutent aussi des points de maîtrise hors codex.
                            </>
                          )}
                        </span>
                      </div>

                      <ul className="flex flex-wrap gap-2">
                        {plan.picks.slice(0, 8).map((target) => (
                          <li
                            key={target.uniqueName}
                            className="inline-flex max-w-full items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] py-1.5 pl-1.5 pr-2.5"
                          >
                            <ImageWithFallback
                              src={warframeImageUrl(target.imageName)}
                              alt=""
                              className="h-8 w-7 shrink-0 rounded-lg object-contain"
                              fallback={<Target className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />}
                              fallbackClassName="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03]"
                            />
                            <span className="truncate text-xs text-slate-200">{target.name}</span>
                            <span className="font-mono text-[10px] text-gold-300">+{formatNumber(target.points)}</span>
                          </li>
                        ))}
                      </ul>
                      {plan.picks.length > 8 && (
                        <p className="text-[11px] text-slate-500">
                          + {formatNumber(plan.picks.length - 8)} autre{plan.picks.length - 8 > 1 ? 's' : ''} objet
                          {plan.picks.length - 8 > 1 ? 's' : ''} dans cette sélection.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs leading-relaxed text-slate-400">
                      Aucun objet débloqué à votre rang ne reste à maîtriser dans le codex. Les nœuds de la Carte stellaire, les
                      junctions et les intrinsèques peuvent encore apporter des points.
                    </p>
                  )}
                </>
              )}
            </Card>
          </section>

          {/* Chiffres clés */}
          <section aria-labelledby="progress-stats-heading" className="space-y-3">
            <div className="px-0.5">
              <p className="label-caps mb-1">Vue d’ensemble</p>
              <h2 id="progress-stats-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
                Vos statistiques
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4">
              <StatTile
                label="Warframes possédés"
                value={`${formatNumber(totals.framesOwned)} / ${formatNumber(frames.length)}`}
                hint={`${formatNumber(totals.framesMastered)} maîtrisé${totals.framesMastered > 1 ? 's' : ''}`}
                icon={<Backpack className="h-4 w-4" aria-hidden="true" />}
                tone="ice"
              />
              <StatTile
                label="Armes possédées"
                value={`${formatNumber(totals.weaponsOwned)} / ${formatNumber(weapons.length)}`}
                hint={`${formatNumber(totals.weaponsMastered)} maîtrisée${totals.weaponsMastered > 1 ? 's' : ''}`}
                icon={<Hammer className="h-4 w-4" aria-hidden="true" />}
                tone="gold"
              />
              <StatTile
                label="Primes possédées"
                value={`${formatNumber(totals.primesOwned)} / ${formatNumber(totals.primesTotal)}`}
                hint={`${formatNumber(totals.primesMastered)} maîtrisé${totals.primesMastered > 1 ? 's' : ''}`}
                icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                tone="violet"
              />
              <StatTile
                label="Reste à maîtriser"
                value={formatNumber(mastery.masterableCount - mastery.masteredCount)}
                hint={`${formatNumber(mastery.masteredCount)} objets validés`}
                icon={<Target className="h-4 w-4" aria-hidden="true" />}
                tone="coral"
              />
              <StatTile
                label="Stock déclaré"
                value={formatNumber(inventoryKeys)}
                hint={`${formatNumber(inventoryUnits)} unités · ressources et pièces`}
                icon={<Boxes className="h-4 w-4" aria-hidden="true" />}
                tone="mint"
              />
              <StatTile
                label="Objectifs de forge"
                value={formatNumber(goals.length)}
                hint={
                  goals.length > 0
                    ? `${formatNumber(goalSummary.missingUnits)} unité${goalSummary.missingUnits > 1 ? 's' : ''} manquante${goalSummary.missingUnits > 1 ? 's' : ''}`
                    : 'aucun objectif'
                }
                icon={<Target className="h-4 w-4" aria-hidden="true" />}
                tone={goals.length > 0 && goalSummary.missingComponents > 0 ? 'gold' : 'neutral'}
              />
              <StatTile
                label="Fabrications"
                value={formatNumber(jobs.length)}
                hint={`${formatNumber(readyJobs)} prête${readyJobs > 1 ? 's' : ''} · ${formatNumber(jobs.length - readyJobs)} en cours`}
                icon={<Clock className="h-4 w-4" aria-hidden="true" />}
                tone="ice"
              />
              <StatTile
                label="Reliques importées"
                value={relicTotal !== null ? formatNumber(relicTotal) : '—'}
                hint={
                  relicSnapshot
                    ? relicSnapshot.isDemo
                      ? 'Démo · session'
                      : `Session AlecaFrame · ${formatNumber(relicReferences)} réf.`
                    : 'aucune relique importée'
                }
                icon={<Gem className="h-4 w-4" aria-hidden="true" />}
                tone={relicTotal !== null ? 'mint' : 'neutral'}
              />
              <StatTile
                label="Veille marché"
                value={formatNumber(tracked.length)}
                hint={`${formatNumber(favorites.length)} favori${favorites.length > 1 ? 's' : ''}`}
                icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
                tone="violet"
              />
            </div>
          </section>

          {/* Complétion */}
          <section aria-labelledby="progress-completion-heading">
            <Card className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="label-caps mb-1">Maîtrise par catégorie</p>
                  <h2 id="progress-completion-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
                    Complétion du codex
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {formatNumber(mastery.masteredCount)} / {formatNumber(mastery.masterableCount)} objets maîtrisés ·{' '}
                  {Math.round(mastery.completionPercent)} %
                </span>
              </div>
              {collectionRows.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune donnée de collection disponible.</p>
              ) : (
                <div className="grid gap-2.5 lg:grid-cols-2">
                  {collectionRows.map((row) => (
                    <div key={row.key} className="panel-soft rounded-xl p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-xs font-medium text-slate-200">{row.label}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          <span className="text-slate-200">{formatNumber(row.mastered)}</span> / {formatNumber(row.total)}
                          <span className="text-slate-600"> · {Math.round(row.percent)} %</span>
                        </span>
                      </div>
                      <ProgressBar
                        value={row.percent}
                        className="mt-2 h-1.5"
                        barClassName={cn(
                          row.key === 'prime' && 'bg-gradient-to-r from-violet-500 to-violet-300',
                          (row.key === 'warframes' || row.key === 'archwings') && 'bg-gradient-to-r from-ice-500 to-ice-300',
                          !['prime', 'warframes', 'archwings'].includes(row.key) && 'bg-gradient-to-r from-gold-500 to-gold-300',
                        )}
                        label={`Maîtrise ${row.label}`}
                      />
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        {formatNumber(row.owned)} possédé{row.owned > 1 ? 's' : ''} sur {formatNumber(row.total)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </section>
        </>
      )}

      {/* À maîtriser */}
      {mastery && (
        <section aria-labelledby="progress-targets-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
            <div>
              <p className="label-caps mb-1">Progression</p>
              <h2 id="progress-targets-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
                Ce qu’il vous manque pour progresser
              </h2>
            </div>
            <p className="text-[11px] text-slate-500">
              {formatNumber(targets.length)} objet{targets.length > 1 ? 's' : ''} du codex non maîtrisé{targets.length > 1 ? 's' : ''}
            </p>
          </div>

          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <Input
                  type="search"
                  value={targetQuery}
                  onChange={(event) => setTargetQuery(event.target.value)}
                  placeholder="Rechercher un Warframe ou une arme à maîtriser…"
                  aria-label="Rechercher dans les objets à maîtriser"
                  className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
                  autoComplete="off"
                  spellCheck={false}
                />
                {targetQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTargetQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <SegmentedControl options={kindOptions} value={targetKind} onChange={setTargetKind} size="sm" ariaLabel="Filtrer les objets à maîtriser" />
                <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
                  <input
                    type="checkbox"
                    checked={showLocked}
                    onChange={(event) => setShowLocked(event.target.checked)}
                    className="h-3.5 w-3.5 accent-gold-400"
                  />
                  Inclure les objets verrouillés (MR insuffisant)
                </label>
              </div>
            </div>

            {goalNotice && (
              <p role="status" className="flex items-start gap-2 rounded-xl border border-gold-400/20 bg-gold-400/[0.05] px-3.5 py-2.5 text-[11px] leading-relaxed text-gold-100">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-300" aria-hidden="true" />
                <span className="flex-1">{goalNotice}</span>
                <button
                  type="button"
                  onClick={() => setGoalNotice(null)}
                  aria-label="Masquer le message"
                  className="rounded-md p-0.5 text-gold-200/70 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </p>
            )}

            {sortedTargets.length === 0 ? (
              <EmptyState
                icon={targetFiltersActive ? <SearchX className="h-5 w-5" aria-hidden="true" /> : <CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
                title={
                  targetFiltersActive
                    ? 'Aucun objet ne correspond'
                    : targets.length === 0
                      ? 'Tout le codex est maîtrisé !'
                      : 'Aucun objet débloqué à votre rang'
                }
                description={
                  targetFiltersActive
                    ? 'Essayez un autre terme, changez de type ou affichez les objets verrouillés.'
                    : targets.length === 0
                      ? 'Chaque Warframe et chaque arme du codex sont cochés « maîtrisé ». Les prochains ajouts du jeu apparaîtront ici.'
                      : 'Activez « Inclure les objets verrouillés » pour voir les objets à venir, ou gagnez des points avec la Carte stellaire et les junctions.'
                }
                action={
                  targetFiltersActive ? (
                    <Button size="sm" variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />} onClick={resetTargetFilters}>
                      Réinitialiser les filtres
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <ul className="space-y-2">
                  {sortedTargets.slice(0, visibleTargets).map((target) => {
                    const locked = target.masteryReq > mastery.rank;
                    const inGoal = goalsByUniqueName.has(target.uniqueName);
                    const craftable = recipesByUniqueName.has(target.uniqueName);
                    return (
                      <li key={target.uniqueName} className="panel-soft flex flex-wrap items-center gap-3 rounded-xl p-3">
                        <div className="flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.03]">
                          <ImageWithFallback
                            src={warframeImageUrl(target.imageName)}
                            alt=""
                            className="h-full w-full object-contain p-1"
                            fallback={<Target className="h-4 w-4 text-slate-500" aria-hidden="true" />}
                            fallbackClassName="flex h-full w-full items-center justify-center"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-slate-100">{target.name}</p>
                            <Badge tone={target.kind === 'warframe' ? 'ice' : 'gold'}>{targetKindBadge(target)}</Badge>
                            {target.isPrime && <Badge tone="gold">Prime</Badge>}
                            {locked && (
                              <Badge tone="amber" icon={<Lock className="h-3 w-3" aria-hidden="true" />}>
                                MR {formatNumber(target.masteryReq)} requis
                              </Badge>
                            )}
                            {target.owned ? <Badge tone="mint">Possédé</Badge> : <Badge tone="neutral">À obtenir</Badge>}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {targetTypeLine(target)}
                            <span className="mx-1.5 text-slate-700" aria-hidden="true">
                              ·
                            </span>
                            MR {formatNumber(target.masteryReq)}
                            <span className="mx-1.5 text-slate-700" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-gold-300">+{formatNumber(target.points)} pts</span>
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {target.owned ? (
                            <span className="hidden text-[11px] text-slate-500 sm:inline">À monter en jeu puis cocher dans l’Arsenal</span>
                          ) : craftable ? (
                            inGoal ? (
                              <Badge tone="gold" icon={<Target className="h-3 w-3" aria-hidden="true" />}>
                                Dans la forge
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Target className="h-3.5 w-3.5" aria-hidden="true" />}
                                onClick={() => handleForgeGoal(target)}
                              >
                                Ajouter à la forge
                              </Button>
                            )
                          ) : (
                            <Badge tone="neutral">Hors fabrication</Badge>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {remainingTargets > 0 && (
                  <div className="flex justify-center pt-1">
                    <Button
                      variant="secondary"
                      size="md"
                      icon={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => setVisibleTargets((count) => count + TARGET_PAGE_SIZE)}
                    >
                      Afficher plus
                      <span className="ml-1 font-mono text-[11px] text-slate-500">
                        · {formatNumber(remainingTargets)} restant{remainingTargets > 1 ? 's' : ''}
                      </span>
                    </Button>
                  </div>
                )}

                <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
                  <Wrench className="mt-px h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  « Ajouter à la forge » crée un objectif : la page Forge calcule alors les composants et ressources qui vous
                  manquent. Les objets marqués « Hors fabrication » (sans recette dans le codex) s’obtiennent autrement.
                </p>
              </>
            )}
          </Card>
        </section>
      )}

      {loading && !mastery && (
        <Card className="flex items-center gap-2.5 p-4 text-xs text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin text-ice-400" aria-hidden="true" />
          Chargement du codex pour calculer la progression…
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => goTo('#/foundry')}
        >
          Ouvrir la Forge
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<Backpack className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => goTo('#/inventory')}
        >
          Ouvrir l’Inventaire
        </Button>
      </div>

      <AlecaStatsCard />

      <p className="flex items-start gap-2 px-0.5 text-[11px] leading-relaxed text-slate-500">
        <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
        Les statistiques de collection proviennent de votre suivi local et de votre stock déclaré. Le rang de maîtrise est une
        estimation sur le codex (hors Carte stellaire, junctions et intrinsèques). Seules les statistiques AlecaFrame, si vous
        fournissez un jeton public, viennent d’un service tiers.
      </p>
    </div>
  );
}
