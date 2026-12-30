import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Hammer,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  Target,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  ProgressBar,
  SegmentedControl,
  Select,
  Skeleton,
  StatTile,
  type SegmentOption,
} from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { cn, formatDuration, formatNumber, safeErrorMessage, warframeImageUrl } from '@/lib/utils';
import { ImageWithFallback } from '@/components/ui';
import { useAppStore } from '@/store/useAppStore';
import { useWarframes, useWeapons } from '@/features/arsenal/arsenalModel';
import { formatBuildTime } from '@/features/arsenal/arsenalModel';
import { FoundryDetail } from './FoundryDetail';
import { ComponentKindBadge, QuantityStepper } from './FoundryBits';
import {
  FOUNDRY_KIND_LABELS,
  MAX_FOUNDRY_GOALS,
  buildInventoryCatalog,
  buildRecipes,
  filterRecipes,
  indexRecipes,
  jobState,
  recipeKindLabel,
  recipeStatus,
  summarizeGoals,
  useResourcesCatalog,
  type FoundryJob,
  type FoundryKind,
  type FoundryStartResult,
  type Recipe,
  type RecipeFilterState,
  type RecipeReadiness,
  type RecipeSortKey,
} from './foundryModel';

const PAGE_SIZE = 24;
const GRID_STYLE: CSSProperties = {
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
};

const KIND_OPTIONS: SegmentOption<'all' | FoundryKind>[] = [
  { value: 'all', label: 'Tous' },
  { value: 'warframe', label: 'Warframes' },
  { value: 'weapon', label: 'Armes' },
];

const READINESS_OPTIONS: SegmentOption<RecipeReadiness>[] = [
  { value: 'all', label: 'Tous' },
  { value: 'ready', label: 'Prêts' },
  { value: 'missing', label: 'À compléter' },
];

interface PageFeedback {
  tone: 'ok' | 'info' | 'error';
  text: string;
}

function RecipeCard({
  recipe,
  inventory,
  inGoal,
  onOpen,
  onToggleGoal,
}: {
  recipe: Recipe;
  inventory: Record<string, number>;
  inGoal: boolean;
  onOpen: () => void;
  onToggleGoal: () => void;
}) {
  const status = recipeStatus(recipe, inventory);
  const buildTimeLabel = formatBuildTime(recipe.buildTime);
  return (
    <Card
      padded={false}
      className={cn(
        'group flex flex-col overflow-hidden transition-colors duration-200 hover:border-white/15',
        inGoal && 'border-gold-400/25 bg-gold-400/[0.025]',
      )}
    >
      <button type="button" onClick={onOpen} className="flex flex-1 items-start gap-3 rounded-t-2xl p-3.5 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ice-300/70">
        <div className="flex h-[92px] w-[74px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.025]">
          <ImageWithFallback
            src={warframeImageUrl(recipe.imageName)}
            alt=""
            className="h-full w-full object-contain p-1.5 transition-transform duration-300 group-hover:scale-[1.04]"
            fallback={<span className="font-display text-lg font-semibold text-slate-400">{recipe.name.slice(0, 1)}</span>}
            fallbackClassName="flex h-full w-full items-center justify-center"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            <Badge tone={recipe.kind === 'warframe' ? 'ice' : 'gold'}>{recipeKindLabel(recipe)}</Badge>
            {recipe.isPrime && <Badge tone="gold">Prime</Badge>}
            <Badge tone="neutral">MR {formatNumber(recipe.masteryReq)}</Badge>
          </div>
          <p className="mt-2 font-display text-[15px] font-semibold leading-tight text-slate-50">{recipe.name}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
            {recipe.credits !== null && <span>{formatNumber(recipe.credits)} crédits</span>}
            {recipe.credits !== null && buildTimeLabel !== null && (
              <span className="text-slate-700" aria-hidden="true">
                ·
              </span>
            )}
            {buildTimeLabel !== null && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {buildTimeLabel}
              </span>
            )}
          </p>
        </div>
      </button>
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3.5 py-2.5">
        {status.ready ? (
          <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
            Prêt à fabriquer
          </Badge>
        ) : (
          <Badge tone="coral">
            Manque {formatNumber(status.missingCount)} composant{status.missingCount > 1 ? 's' : ''}
          </Badge>
        )}
        <Button
          size="sm"
          variant={inGoal ? 'outline' : 'ghost'}
          icon={inGoal ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Target className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onToggleGoal}
          aria-pressed={inGoal}
          title={inGoal ? 'Retirer de vos objectifs' : 'Ajouter à vos objectifs'}
        >
          {inGoal ? 'Objectif' : 'Cibler'}
        </Button>
      </div>
    </Card>
  );
}

function JobCard({
  job,
  now,
  onClaim,
  onCancel,
}: {
  job: FoundryJob;
  now: number;
  onClaim: () => void;
  onCancel: () => void;
}) {
  const state = jobState(job, now);
  return (
    <Card padded={false} className="flex flex-col overflow-hidden">
      <div className="flex items-start gap-3 p-3.5">
        <div className="flex h-[84px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.025]">
          <ImageWithFallback
            src={warframeImageUrl(job.imageName)}
            alt=""
            className="h-full w-full object-contain p-1.5"
            fallback={<Hammer className="h-5 w-5 text-slate-400" aria-hidden="true" />}
            fallbackClassName="flex h-full w-full items-center justify-center"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={job.kind === 'warframe' ? 'ice' : 'gold'}>{FOUNDRY_KIND_LABELS[job.kind]}</Badge>
            {state.ready ? (
              <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                Prête
              </Badge>
            ) : (
              <Badge tone="amber" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
                En fabrication
              </Badge>
            )}
          </div>
          <p className="mt-2 truncate font-display text-[15px] font-semibold leading-tight text-slate-50" title={job.name}>
            {job.name}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {state.ready ? 'Chronomètre terminé · à récupérer' : `Prête dans ${formatDuration(state.remainingMs)}`}
          </p>
        </div>
      </div>
      <div className="px-3.5">
        <ProgressBar
          value={state.percent}
          className="h-1.5"
          barClassName={state.ready ? 'bg-gradient-to-r from-mint-500 to-mint-300' : 'bg-gradient-to-r from-ice-500 to-gold-300'}
          label={`Avancement de la fabrication de ${job.name}`}
        />
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] px-3.5 py-2.5">
        <Button
          size="sm"
          variant={state.ready ? 'primary' : 'secondary'}
          disabled={!state.ready}
          icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onClaim}
          className="flex-1"
        >
          Récupérer
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onCancel}
          title="Annuler et restituer les composants consommés"
        >
          Annuler
        </Button>
      </div>
    </Card>
  );
}

function CatalogSkeleton() {
  return (
    <div className="grid gap-3" style={GRID_STYLE} role="status" aria-label="Chargement du catalogue de fabrication">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="panel flex items-start gap-3 p-3.5">
          <Skeleton className="h-[92px] w-[74px] shrink-0 rounded-xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 py-1">
            <Skeleton className="h-4 w-20 rounded-full" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function FoundryPage() {
  const now = useNow(1_000);
  const language = useAppStore((state) => state.language);
  const inventory = useAppStore((state) => state.inventory);
  const goals = useAppStore((state) => state.foundryGoals);
  const jobs = useAppStore((state) => state.foundryJobs);
  const addFoundryGoal = useAppStore((state) => state.addFoundryGoal);
  const removeFoundryGoal = useAppStore((state) => state.removeFoundryGoal);
  const setFoundryGoalQuantity = useAppStore((state) => state.setFoundryGoalQuantity);
  const startFoundryJobs = useAppStore((state) => state.startFoundryJobs);
  const claimFoundryJob = useAppStore((state) => state.claimFoundryJob);
  const cancelFoundryJob = useAppStore((state) => state.cancelFoundryJob);
  const setInventoryCount = useAppStore((state) => state.setInventoryCount);

  const framesQuery = useWarframes(language);
  const weaponsQuery = useWeapons(language);
  const resourcesQuery = useResourcesCatalog();

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | FoundryKind>('all');
  const [readiness, setReadiness] = useState<RecipeReadiness>('all');
  const [sort, setSort] = useState<RecipeSortKey>('name-asc');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selectedUniqueName, setSelectedUniqueName] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PageFeedback | null>(null);
  const catalogRef = useRef<HTMLDivElement>(null);

  const frames = framesQuery.data ?? [];
  const weapons = weaponsQuery.data ?? [];

  const recipes = useMemo(() => buildRecipes(frames, weapons), [frames, weapons]);
  const recipesByUniqueName = useMemo(() => indexRecipes(recipes), [recipes]);
  const catalog = useMemo(
    () => buildInventoryCatalog(recipes, resourcesQuery.data ?? []),
    [recipes, resourcesQuery.data],
  );
  const catalogSize = catalog.length;

  const filters: RecipeFilterState = useMemo(
    () => ({ query, kind: kindFilter, readiness, sort }),
    [query, kindFilter, readiness, sort],
  );
  const filtered = useMemo(() => filterRecipes(recipes, filters, inventory), [recipes, filters, inventory]);
  const goalSummary = useMemo(() => summarizeGoals(goals, recipesByUniqueName, inventory), [goals, recipesByUniqueName, inventory]);
  const goalsByUniqueName = useMemo(() => new Map(goals.map((goal) => [goal.uniqueName, goal])), [goals]);

  const sortedJobs = useMemo(
    () =>
      [...jobs].sort((a, b) => {
        const aReady = a.completesAt <= now ? 0 : 1;
        const bReady = b.completesAt <= now ? 0 : 1;
        if (aReady !== bReady) return aReady - bReady;
        return a.completesAt - b.completesAt;
      }),
    [jobs, now],
  );
  const readyJobs = jobs.filter((job) => job.completesAt <= now).length;
  const buildingJobs = jobs.length - readyJobs;

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, kindFilter, readiness, sort]);

  useEffect(() => {
    setSelectedUniqueName(null);
  }, [language]);

  const selectedRecipe = selectedUniqueName ? (recipesByUniqueName.get(selectedUniqueName) ?? null) : null;
  const selectedGoal = selectedRecipe ? (goalsByUniqueName.get(selectedRecipe.uniqueName) ?? null) : null;

  const closeDetail = useCallback(() => setSelectedUniqueName(null), []);

  const handleToggleGoal = useCallback(
    (recipe: Recipe) => {
      const existing = goalsByUniqueName.get(recipe.uniqueName);
      if (existing) {
        removeFoundryGoal(existing.id);
        setFeedback({ tone: 'info', text: `« ${recipe.name} » retiré de vos objectifs.` });
        return;
      }
      if (goals.length >= MAX_FOUNDRY_GOALS) {
        setFeedback({
          tone: 'error',
          text: `Limite de ${MAX_FOUNDRY_GOALS} objectifs atteinte. Retirez un objectif avant d’en ajouter un nouveau.`,
        });
        return;
      }
      addFoundryGoal({
        uniqueName: recipe.uniqueName,
        kind: recipe.kind,
        name: recipe.name,
        imageName: recipe.imageName,
        quantity: 1,
      });
      setFeedback({ tone: 'ok', text: `« ${recipe.name} » ajouté à vos objectifs. Les besoins sont recalculés ci-dessus.` });
    },
    [addFoundryGoal, goals.length, goalsByUniqueName, removeFoundryGoal],
  );

  const handleClaim = useCallback(
    (job: FoundryJob) => {
      const claimed = claimFoundryJob(job.id);
      if (claimed) {
        setFeedback({ tone: 'ok', text: `« ${job.name} » rejoint votre arsenal possédé.` });
      } else {
        setFeedback({ tone: 'error', text: 'La fabrication n’est pas encore terminée.' });
      }
    },
    [claimFoundryJob],
  );

  const handleCancel = useCallback(
    (job: FoundryJob) => {
      const cancelled = cancelFoundryJob(job.id);
      if (cancelled) {
        setFeedback({ tone: 'info', text: `Fabrication annulée : « ${job.name} ». Les composants consommés sont restitués.` });
      }
    },
    [cancelFoundryJob],
  );

  const handleStart = useCallback(
    (recipe: Recipe, quantity: number): FoundryStartResult =>
      startFoundryJobs({
        uniqueName: recipe.uniqueName,
        kind: recipe.kind,
        name: recipe.name,
        imageName: recipe.imageName,
        buildTimeSeconds: recipe.buildTime ?? 0,
        quantity,
        components: recipe.components,
      }),
    [startFoundryJobs],
  );

  const resetFilters = useCallback(() => {
    setQuery('');
    setKindFilter('all');
    setReadiness('all');
    setSort('name-asc');
  }, []);

  const scrollToCatalog = useCallback(() => {
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const loading = framesQuery.isPending || weaponsQuery.isPending;
  const fatalError =
    (framesQuery.isError && !framesQuery.data) || (weaponsQuery.isError && !weaponsQuery.data);
  const remaining = filtered.length - visible;
  const activeFilters = query.trim().length > 0 || kindFilter !== 'all' || readiness !== 'all' || sort !== 'name-asc';

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden p-0">
        <div className="grid lg:grid-cols-[1.08fr_1fr]">
          <div className="relative overflow-hidden p-5 sm:p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-coral-400/[0.08] blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-gold-400/[0.08] blur-3xl"
            />
            <Hammer
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-8 -right-6 h-48 w-48 text-white/[0.035]"
            />
            <div className="relative">
              <p className="label-caps text-gold-300/90">Forge & Fabrication</p>
              <h2 className="mt-2 font-display text-[26px] font-semibold leading-[1.08] tracking-tight text-slate-50 sm:text-[30px]">
                Fabriquez. Suivez.
                <br />
                <span className="text-gradient-gold">Récupérez.</span>
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
                Ciblez les Warframes et armes qui vous intéressent. TennoAtlas cumule leurs composants, les compare au stock que
                vous déclarez et affiche précisément ce qu’il vous manque.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge tone="mint" icon={<Lock className="h-3 w-3" aria-hidden="true" />}>
                  Stock 100 % local
                </Badge>
                <Badge tone="neutral" icon={<Wrench className="h-3 w-3" aria-hidden="true" />}>
                  {loading ? 'Chargement des recettes…' : `${formatNumber(recipes.length)} recettes de fabrication`}
                </Badge>
                <Badge tone="neutral" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
                  Chronomètre local
                </Badge>
              </div>
            </div>
          </div>

          <div className="relative flex flex-col justify-center border-t border-white/[0.07] p-5 sm:p-6 lg:border-l lg:border-t-0">
            <div className="grid grid-cols-2 gap-2.5">
              <StatTile
                label="Objectifs"
                value={formatNumber(goals.length)}
                hint="objets ciblés"
                icon={<Target className="h-4 w-4" aria-hidden="true" />}
                tone="gold"
              />
              <StatTile
                label="Prêtes"
                value={formatNumber(readyJobs)}
                hint="à récupérer"
                icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                tone="mint"
              />
              <StatTile
                label="En fabrication"
                value={formatNumber(buildingJobs)}
                hint="chronomètre local"
                icon={<Clock className="h-4 w-4" aria-hidden="true" />}
                tone="ice"
              />
              <StatTile
                label="Unités manquantes"
                value={formatNumber(goals.length > 0 ? goalSummary.missingUnits : 0)}
                hint={goals.length > 0 ? 'pour vos objectifs' : 'ajoutez un objectif'}
                icon={<Wrench className="h-4 w-4" aria-hidden="true" />}
                tone={goals.length > 0 && goalSummary.missingUnits > 0 ? 'coral' : 'neutral'}
              />
            </div>
            {goals.length > 0 && (
              <>
                <ProgressBar
                  value={goalSummary.percent}
                  className="mt-3.5 h-2"
                  barClassName="bg-gradient-to-r from-ice-400 via-gold-300 to-gold-400"
                  label="Stock réuni pour vos objectifs"
                />
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  {goalSummary.missingComponents === 0
                    ? 'Tous les composants de vos objectifs sont en stock.'
                    : `${formatNumber(goalSummary.coveredComponents)} composant${goalSummary.coveredComponents > 1 ? 's' : ''} sur ${formatNumber(goalSummary.totalComponents)} réunis (${Math.round(goalSummary.percent)} % des unités nécessaires).`}
                </p>
              </>
            )}
          </div>
        </div>
      </Card>

      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed',
            feedback.tone === 'ok' && 'border-mint-400/25 bg-mint-400/[0.06] text-mint-200',
            feedback.tone === 'info' && 'border-ice-400/25 bg-ice-400/[0.06] text-ice-200',
            feedback.tone === 'error' && 'border-coral-400/25 bg-coral-400/[0.06] text-coral-200',
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Masquer le message"
            className="mt-0.5 shrink-0 rounded-md p-0.5 text-current/70 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Fabrications en cours */}
      {jobs.length > 0 && (
        <section aria-labelledby="foundry-jobs-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
            <div>
              <p className="label-caps mb-1">Chronomètres locaux</p>
              <h2 id="foundry-jobs-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
                Fabrications en cours
              </h2>
            </div>
            <p className="text-[11px] text-slate-400">Non synchronisé avec le jeu · récupération manuelle</p>
          </div>
          <div className="grid gap-3" style={GRID_STYLE}>
            {sortedJobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                now={now}
                onClaim={() => handleClaim(job)}
                onCancel={() => handleCancel(job)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Ce qu'il manque */}
      <section aria-labelledby="foundry-goals-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <p className="label-caps mb-1">Plan de fabrication</p>
            <h2 id="foundry-goals-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
              Ce qu’il vous manque
            </h2>
          </div>
          <p className="text-[11px] text-slate-400">Besoins cumulés de vos objectifs, comparés à votre stock</p>
        </div>

        <Card className="p-4 sm:p-5">
          {goals.length === 0 ? (
            <EmptyState
              icon={<Target className="h-5 w-5" aria-hidden="true" />}
              title="Aucun objectif de fabrication"
              description="Cliquez sur « Cibler » sur une recette du catalogue, ou ouvrez sa fiche pour l’ajouter avec une quantité. TennoAtlas calculera alors tout ce qu’il vous manque."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Hammer className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={scrollToCatalog}
                >
                  Parcourir le catalogue
                </Button>
              }
              compact
            />
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-slate-300">
                    <span className="font-semibold text-slate-50">
                      {formatNumber(goalSummary.coveredComponents)} / {formatNumber(goalSummary.totalComponents)}
                    </span>{' '}
                    composants réunis
                    <span className="mx-1.5 text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    {formatNumber(goalSummary.goalCount)} objectif{goalSummary.goalCount > 1 ? 's' : ''} ·{' '}
                    {formatNumber(goalSummary.itemCount)} objet{goalSummary.itemCount > 1 ? 's' : ''}
                  </p>
                  <span className="font-mono text-xs text-slate-300">{Math.round(goalSummary.percent)} %</span>
                </div>
                <ProgressBar
                  value={goalSummary.percent}
                  className="mt-2.5 h-2"
                  barClassName={
                    goalSummary.missingComponents === 0
                      ? 'bg-gradient-to-r from-mint-500 to-mint-300'
                      : 'bg-gradient-to-r from-coral-500 via-gold-400 to-gold-300'
                  }
                  label="Progression du stock pour les objectifs"
                />
              </div>

              <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
                <div className="min-w-0">
                  <h3 className="mb-2.5 flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                    <Wrench className="h-4 w-4 text-coral-400" aria-hidden="true" />
                    À réunir
                    <span className="font-mono text-[10px] font-normal normal-case tracking-normal text-slate-400">
                      ({formatNumber(goalSummary.missingComponents)})
                    </span>
                  </h3>
                  {goalSummary.missing.length === 0 ? (
                    <div className="flex items-start gap-2.5 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3.5 py-3 text-xs leading-relaxed text-mint-200">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
                      <span>Tout est réuni pour vos objectifs. Ouvrez une recette pour lancer la fabrication.</span>
                    </div>
                  ) : (
                    <ul className="scroll-thin max-h-[380px] space-y-2 overflow-y-auto pr-1">
                      {goalSummary.missing.map((requirement) => (
                        <li
                          key={requirement.uniqueName}
                          className="flex flex-wrap items-center gap-2 rounded-xl border border-coral-400/15 bg-coral-400/[0.035] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-xs font-medium text-slate-100">{requirement.name}</p>
                              <ComponentKindBadge kind={requirement.kind} />
                            </div>
                            <p className="mt-1 text-[11px] text-slate-400">
                              Requis <span className="font-mono text-slate-200">{formatNumber(requirement.count)}</span>
                              <span className="mx-1.5 text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              Stock <span className="font-mono text-slate-300">{formatNumber(requirement.owned)}</span>
                            </p>
                          </div>
                          <Badge tone="coral">Manque {formatNumber(requirement.missing)}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="min-w-0">
                  <h3 className="mb-2.5 flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                    <Target className="h-4 w-4 text-gold-400" aria-hidden="true" />
                    Mes objectifs
                    <span className="font-mono text-[10px] font-normal normal-case tracking-normal text-slate-400">
                      ({formatNumber(goals.length)} / {MAX_FOUNDRY_GOALS})
                    </span>
                  </h3>
                  <ul className="scroll-thin max-h-[380px] space-y-2 overflow-y-auto pr-1">
                    {goals.map((goal) => {
                      const recipe = recipesByUniqueName.get(goal.uniqueName);
                      return (
                        <li key={goal.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
                          <div className="flex h-11 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.03]">
                            <ImageWithFallback
                              src={warframeImageUrl(goal.imageName)}
                              alt=""
                              className="h-full w-full object-contain p-1"
                              fallback={<Target className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                              fallbackClassName="flex h-full w-full items-center justify-center"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-slate-100" title={goal.name}>
                              {goal.name}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-400">{FOUNDRY_KIND_LABELS[goal.kind]}</p>
                          </div>
                          <QuantityStepper
                            value={goal.quantity}
                            onChange={(value) => setFoundryGoalQuantity(goal.id, value)}
                            min={1}
                            max={99}
                            label={`Quantité pour ${goal.name}`}
                          />
                          <div className="flex items-center gap-1">
                            <Button
                              size="iconSm"
                              variant="ghost"
                              disabled={!recipe}
                              onClick={() => recipe && setSelectedUniqueName(recipe.uniqueName)}
                              aria-label={`Voir la recette de ${goal.name}`}
                              title="Voir la recette"
                            >
                              <Hammer className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              size="iconSm"
                              variant="ghost"
                              onClick={() => {
                                removeFoundryGoal(goal.id);
                                setFeedback({ tone: 'info', text: `« ${goal.name} » retiré de vos objectifs.` });
                              }}
                              aria-label={`Retirer ${goal.name} des objectifs`}
                              title="Retirer des objectifs"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </Card>
      </section>

      {/* Catalogue */}
      <section ref={catalogRef} aria-labelledby="foundry-catalog-heading" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <p className="label-caps mb-1">Codex de fabrication</p>
            <h2 id="foundry-catalog-heading" className="font-display text-lg font-semibold tracking-tight text-slate-50">
              Catalogue fabricable
            </h2>
          </div>
          <p className="text-[11px] text-slate-400">
            {catalogSize > 0 ? `${formatNumber(catalogSize)} éléments au catalogue d’inventaire` : 'Recettes WarframeStatus (WFCD)'}
          </p>
        </div>

        <Card className="space-y-4 p-4 sm:p-5">
          <h3 className="sr-only">Rechercher et filtrer les recettes</h3>
          <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Rechercher un Warframe, une arme, un composant…"
                aria-label="Rechercher une recette de fabrication"
                className="h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
                autoComplete="off"
                spellCheck={false}
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl options={KIND_OPTIONS} value={kindFilter} onChange={setKindFilter} size="sm" ariaLabel="Filtrer par type de recette" />
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value as RecipeSortKey)}
                aria-label="Trier les recettes"
                className="h-9 w-[186px] text-xs"
              >
                <option value="name-asc">Tri : A → Z</option>
                <option value="name-desc">Tri : Z → A</option>
                <option value="mr-asc">MR croissant</option>
                <option value="time-asc">Fabrication la plus rapide</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <SegmentedControl
              options={READINESS_OPTIONS}
              value={readiness}
              onChange={setReadiness}
              size="sm"
              ariaLabel="Filtrer par disponibilité des composants"
            />
            {activeFilters && (
              <Button
                variant="ghost"
                size="sm"
                icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={resetFilters}
                className="text-slate-400 hover:text-slate-100"
              >
                Réinitialiser les filtres
              </Button>
            )}
          </div>
        </Card>

        {!loading && !fatalError && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400" aria-live="polite">
              <span>
                <span className="font-semibold text-slate-200">{formatNumber(filtered.length)}</span>{' '}
                {filtered.length > 1 ? 'recettes' : 'recette'}
              </span>
              {filtered.length > 0 && (
                <>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {formatNumber(Math.min(visible, filtered.length))} affichée{Math.min(visible, filtered.length) > 1 ? 's' : ''}
                  </span>
                </>
              )}
              {readiness === 'ready' && (
                <>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span>avec votre stock actuel</span>
                </>
              )}
            </p>
            {(framesQuery.isFetching || weaponsQuery.isFetching) && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                Actualisation…
              </span>
            )}
          </div>
        )}

        {loading ? (
          <CatalogSkeleton />
        ) : fatalError ? (
          <ErrorState
            title="Catalogue de fabrication indisponible"
            message={safeErrorMessage(framesQuery.error ?? weaponsQuery.error)}
            onRetry={() => {
              if (framesQuery.isError) void framesQuery.refetch();
              if (weaponsQuery.isError) void weaponsQuery.refetch();
            }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
            title={activeFilters ? 'Aucune recette ne correspond' : 'Aucune recette disponible'}
            description={
              activeFilters
                ? 'Essayez un autre terme, un autre type ou désactivez le filtre de disponibilité.'
                : 'L’API n’a renvoyé aucune recette fabricable pour cette langue.'
            }
            action={
              activeFilters ? (
                <Button size="sm" variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />} onClick={resetFilters}>
                  Réinitialiser les filtres
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="grid gap-3" style={GRID_STYLE}>
              {filtered.slice(0, visible).map((recipe) => (
                <RecipeCard
                  key={recipe.uniqueName}
                  recipe={recipe}
                  inventory={inventory}
                  inGoal={goalsByUniqueName.has(recipe.uniqueName)}
                  onOpen={() => setSelectedUniqueName(recipe.uniqueName)}
                  onToggleGoal={() => handleToggleGoal(recipe)}
                />
              ))}
            </div>
            {remaining > 0 && (
              <div className="flex justify-center pt-1">
                <Button
                  variant="secondary"
                  size="md"
                  icon={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setVisible((count) => count + PAGE_SIZE)}
                >
                  Afficher plus
                  <span className="ml-1 font-mono text-[11px] text-slate-400">
                    · {formatNumber(remaining)} {remaining > 1 ? 'restantes' : 'restante'}
                  </span>
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <p className="flex items-start gap-2 px-0.5 text-[11px] leading-relaxed text-slate-400">
        <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
        Les recettes viennent du codex communautaire WarframeStatus (WFCD). Votre stock, vos objectifs et vos fabrications restent
        sur cet appareil : TennoAtlas ne lit pas votre compte Warframe et ne lance rien dans le jeu.
      </p>

      {selectedRecipe && (
        <FoundryDetail
          recipe={selectedRecipe}
          inventory={inventory}
          goal={selectedGoal}
          jobCount={jobs.length}
          onClose={closeDetail}
          onAddGoal={(quantity) => {
            const added = addFoundryGoal({
              uniqueName: selectedRecipe.uniqueName,
              kind: selectedRecipe.kind,
              name: selectedRecipe.name,
              imageName: selectedRecipe.imageName,
              quantity,
            });
            if (added) {
              setFeedback({ tone: 'ok', text: `« ${selectedRecipe.name} » ajouté à vos objectifs (×${formatNumber(quantity)}).` });
            }
            return added;
          }}
          onRemoveGoal={() => {
            if (selectedGoal) {
              removeFoundryGoal(selectedGoal.id);
              setFeedback({ tone: 'info', text: `« ${selectedRecipe.name} » retiré de vos objectifs.` });
            }
          }}
          onSetInventory={(uniqueName, count) => setInventoryCount(uniqueName, count)}
          onStart={(quantity) => {
            const result = handleStart(selectedRecipe, quantity);
            if (result.ok) {
              setFeedback({ tone: 'ok', text: `Fabrication lancée : « ${selectedRecipe.name} » ×${formatNumber(result.count)}.` });
            }
            return result;
          }}
        />
      )}
    </div>
  );
}
