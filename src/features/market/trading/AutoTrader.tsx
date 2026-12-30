import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gem,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Square,
  X,
  Zap,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  SegmentedControl,
  Skeleton,
  type BadgeTone,
  type SegmentOption,
} from '@/components/ui';
import {
  cn,
  formatNumber,
  marketItemIcon,
  marketItemName,
  safeErrorMessage,
} from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  FEATURED_SLUGS,
  fetchMarketStats,
  fetchTopOrders,
  getMaxRank,
  marketKeys,
  type MarketCatalogItem,
} from '../marketApi';
import { fetchMyMarketOrders } from '../marketAuth';
import {
  buildAutoOffer,
  collectAutoActions,
  rankAutoOffers,
  summarizeAutoActions,
  type AutoOfferCandidate,
  type AutoPlanAction,
  type AutoSideScope,
  type AutoSortMode,
} from './autoTraderModel';
import { runAutoPlan } from './autoTraderRunner';
import type { TradeVerdict } from './traderModel';

export interface AutoTraderProps {
  catalog: MarketCatalogItem[];
  trackedSlugs?: string[];
  onSelect: (slug: string) => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
  className?: string;
}

const AUTO_SCAN_ITEMS = 8;
/** Une requête toutes les 500 ms : 2 req/s maximum, sous la limite de 3 req/s. */
const INITIAL_STAGGER_MS = 500;
/** Rafraîchissement manuel ou automatique : une requête toutes les 600 ms. */
const REFRESH_STAGGER_MS = 600;
const AUTO_REFRESH_MS = 120_000;
/** Ensembles Prime généralement liquides, essayés avant le repli alphabétique. */
const POPULAR_PRIME_SLUGS = [
  'kullervo_prime_set',
  'citrine_prime_set',
  'styanax_prime_set',
  'voruna_prime_set',
  'revenant_prime_set',
  'saryn_prime_set',
  'mesa_prime_set',
  'octavia_prime_set',
] as const;

const SCOPE_OPTIONS: SegmentOption<AutoSideScope>[] = [
  { value: 'both', label: 'Achat + vente' },
  { value: 'buy', label: 'Achat' },
  { value: 'sell', label: 'Vente' },
];

const SORT_OPTIONS: SegmentOption<AutoSortMode>[] = [
  { value: 'margin', label: 'ROI %' },
  { value: 'profit', label: 'Profit (p)' },
  { value: 'score', label: 'Score' },
];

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

const ACTION_TONES: Record<AutoPlanAction['kind'], BadgeTone> = {
  create: 'mint',
  update: 'ice',
  unchanged: 'neutral',
  blocked: 'amber',
};

interface ScanTarget {
  slug: string;
  itemId: string;
  name: string;
  rank?: number;
  bulkTradable?: boolean;
  icon: string;
}

interface RunProgress {
  done: number;
  total: number;
}

type AutoRunResult = Awaited<ReturnType<typeof runAutoPlan>>;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('aborted'));
      return;
    }
    let timer = 0;
    const onAbort = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('aborted'));
    };
    timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function formatRoiPercent(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace('.', ',')} %`;
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;
}

function actionStatusLabel(action: AutoPlanAction): string {
  if (action.kind === 'create') return 'Créer';
  if (action.kind === 'update') {
    if (typeof action.currentPrice === 'number' && Number.isFinite(action.currentPrice)) {
      return `Modifier ${formatNumber(action.currentPrice)} → ${formatNumber(action.price)} p`;
    }
    return `Modifier → ${formatNumber(action.price)} p`;
  }
  if (action.kind === 'unchanged') return 'À jour';
  if (action.blockedReason === 'hidden') return 'Bloquée (masquée)';
  if (action.blockedReason === 'limit') return 'Limite 3 visibles';
  return 'Bloquée';
}

function actionStatusTitle(action: AutoPlanAction): string {
  if (action.kind === 'create') {
    return `Aucune annonce existante : création d’une annonce visible à ${formatNumber(action.price)} p.`;
  }
  if (action.kind === 'update') {
    return `Le prix de votre annonce passera de ${formatNumber(action.currentPrice ?? action.price)} p à ${formatNumber(action.price)} p.`;
  }
  if (action.kind === 'unchanged') {
    return 'Votre annonce est déjà à ce prix : aucun appel ne sera fait.';
  }
  if (action.blockedReason === 'hidden') {
    return 'Une annonce masquée existe pour cet objet : réactivez-la dans « Mes annonces » avant de la mettre à jour.';
  }
  if (action.blockedReason === 'limit') {
    return '3 annonces visibles maximum par objet sur Warframe Market : supprimez-en une avant d’en créer une nouvelle.';
  }
  return 'Action impossible pour le moment.';
}

function stopReasonMessage(reason: unknown): string | null {
  if (typeof reason !== 'string' || !reason.trim()) return null;
  const value = reason.toLowerCase();
  if (value.includes('auth') || value.includes('session') || value.includes('401')) {
    return 'Session Warframe Market expirée. Reconnectez-vous via la carte Compte ci-dessus, puis relancez la mise à jour.';
  }
  if (value.includes('rate') || value.includes('limit') || value.includes('429') || value.includes('509')) {
    return 'Limite de requêtes Warframe Market atteinte. Réessayez dans quelques minutes.';
  }
  if (value.includes('cancel') || value.includes('abort')) {
    return 'Envoi arrêté. Les annonces déjà traitées restent en place.';
  }
  return 'Envoi interrompu avant la fin.';
}

function ActionStatusBadge({ action }: { action: AutoPlanAction }) {
  return (
    <Badge tone={ACTION_TONES[action.kind]} title={actionStatusTitle(action)}>
      {actionStatusLabel(action)}
    </Badge>
  );
}

const SIDES_BY_SCOPE: Record<AutoSideScope, Array<'buy' | 'sell'>> = {
  both: ['buy', 'sell'],
  buy: ['buy'],
  sell: ['sell'],
};

const SIDE_LABELS: Record<'buy' | 'sell', string> = { buy: 'Achat', sell: 'Vente' };

function hasActionableSide(row: AutoOfferCandidate, scope: AutoSideScope): boolean {
  return SIDES_BY_SCOPE[scope].some((side) => {
    const kind = row.actions[side].kind;
    return kind === 'create' || kind === 'update';
  });
}

/**
 * Gestionnaire d'annonces : repère les meilleures marges achat-revente, prépare les ordres
 * d'achat et de vente, puis met à jour les annonces du compte après confirmation explicite.
 * Aucune écriture automatique : l'auto n'actualise que les données de marché (lecture).
 */
export function AutoTrader({
  catalog,
  trackedSlugs = [],
  onSelect,
  onNotify,
  className,
}: AutoTraderProps) {
  const language = useAppStore((state) => state.language);
  const session = useAppStore((state) => state.marketSession);
  const token = session?.token ?? null;
  const loggedIn = Boolean(token && session?.user);
  const queryClient = useQueryClient();

  const [scope, setScope] = useState<AutoSideScope>('both');
  const [sortBy, setSortBy] = useState<AutoSortMode>('margin');
  const [deselectedKeys, setDeselectedKeys] = useState<Set<string>>(() => new Set<string>());
  // Le compteur est lié au pool courant : un nouveau pool repart de zéro sans activer toutes ses requêtes d'un coup.
  const [stage, setStage] = useState<{ key: string; steps: number }>({ key: '', steps: 0 });
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pendingActions, setPendingActions] = useState<AutoPlanAction[]>([]);
  const [executing, setExecuting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [runProgress, setRunProgress] = useState<RunProgress | null>(null);
  const [runResult, setRunResult] = useState<AutoRunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const refreshingRef = useRef(false);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const readyStepsRef = useRef(0);
  const executingRef = useRef(false);
  const applyAbortRef = useRef<AbortController | null>(null);
  const topQueriesRef = useRef<Array<{ refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown> }>>([]);
  const statsQueriesRef = useRef<Array<{ refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown> }>>([]);

  const trackedKey = trackedSlugs.join(',');

  const pool = useMemo<ScanTarget[]>(() => {
    const bySlug = new Map(catalog.map((item) => [item.slug, item]));
    const picked: ScanTarget[] = [];
    const seen = new Set<string>();
    const tracked = new Set(trackedKey.split(',').filter(Boolean));

    const add = (slug: string) => {
      if (picked.length >= AUTO_SCAN_ITEMS || seen.has(slug)) return;
      const item = bySlug.get(slug);
      if (!item || !item.id) return;
      seen.add(slug);
      picked.push({
        slug: item.slug,
        itemId: item.id,
        name: marketItemName(item, language),
        rank: getMaxRank(item),
        bulkTradable: item.bulkTradable,
        icon: marketItemIcon(item, language),
      });
    };

    for (const slug of FEATURED_SLUGS) add(slug);
    for (const slug of trackedKey.split(',').filter(Boolean)) add(slug);
    for (const slug of POPULAR_PRIME_SLUGS) add(slug);

    if (picked.length < AUTO_SCAN_ITEMS) {
      const liquidSets = catalog
        .filter(
          (item) =>
            item.tags?.includes('set') &&
            item.tags?.includes('prime') &&
            !seen.has(item.slug) &&
            !tracked.has(item.slug),
        )
        .sort((a, b) => marketItemName(a, language).localeCompare(marketItemName(b, language), 'fr'));
      for (const item of liquidSets) add(item.slug);
    }

    return picked;
  }, [catalog, language, trackedKey]);

  const poolKey = pool.map((target) => target.slug).join('|');
  const iconBySlug = useMemo(() => new Map(pool.map((target) => [target.slug, target.icon])), [pool]);
  const readySteps = stage.key === poolKey ? stage.steps : 0;
  readyStepsRef.current = readySteps;

  // Activation échelonnée : top de l'objet i à l'étape 2i, stats à l'étape 2i+1.
  useEffect(() => {
    if (pool.length === 0) return;
    const totalSteps = pool.length * 2;
    let step = 1;
    setStage({ key: poolKey, steps: 1 });
    const timer = window.setInterval(() => {
      step += 1;
      const next = Math.min(totalSteps, step);
      setStage({ key: poolKey, steps: next });
      if (step >= totalSteps) window.clearInterval(timer);
    }, INITIAL_STAGGER_MS);
    return () => window.clearInterval(timer);
  }, [poolKey, pool.length]);

  const topQueries = useQueries({
    queries: pool.map((target, index) => ({
      queryKey: marketKeys.top(target.slug, target.rank),
      queryFn: () => fetchTopOrders(target.slug, { language, rank: target.rank }),
      enabled: index * 2 < readySteps,
      staleTime: 60_000,
      retry: 0,
    })),
  });

  const statsQueries = useQueries({
    queries: pool.map((target, index) => ({
      queryKey: marketKeys.stats(target.slug),
      queryFn: () => fetchMarketStats(target.slug, language),
      enabled: index * 2 + 1 < readySteps,
      staleTime: 10 * 60_000,
      retry: 0,
    })),
  });

  topQueriesRef.current = topQueries;
  statsQueriesRef.current = statsQueries;

  const ownOrdersQuery = useQuery({
    queryKey: ['market', 'my-orders', token ?? ''],
    queryFn: () => fetchMyMarketOrders(token ?? ''),
    enabled: Boolean(token),
    staleTime: 30_000,
    retry: false,
  });

  // Abandon propre des requêtes et de l'envoi au démontage.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      refreshAbortRef.current?.abort();
      applyAbortRef.current?.abort();
    };
  }, []);

  // Changement de pool : on annule le rafraîchissement en cours et on réinitialise l'UI liée au plan.
  useEffect(() => {
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    refreshingRef.current = false;
    if (mountedRef.current) setRefreshing(false);
    setDeselectedKeys(new Set<string>());
    setConfirming(false);
    setPendingActions([]);
    setRunResult(null);
    setRunError(null);
    return () => {
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      refreshingRef.current = false;
    };
  }, [poolKey]);

  const refreshSequential = useCallback(async () => {
    if (refreshingRef.current || executingRef.current) return;
    const tops = topQueriesRef.current;
    const stats = statsQueriesRef.current;
    const count = Math.min(tops.length, stats.length);
    if (count === 0) return;

    const controller = new AbortController();
    refreshAbortRef.current = controller;
    refreshingRef.current = true;
    setRefreshing(true);

    const waitNext = async (): Promise<boolean> => {
      try {
        await sleep(REFRESH_STAGGER_MS, controller.signal);
      } catch {
        return false;
      }
      return !controller.signal.aborted;
    };

    try {
      // Les propres annonces sont relues d'abord (lecture), puis les prix publics un par un.
      if (loggedIn && token) {
        try {
          await queryClient.refetchQueries({ queryKey: ['market', 'my-orders', token], exact: true });
        } catch {
          // L'erreur reste affichée par la requête du compte ; la file publique continue.
        }
        if (!(await waitNext())) return;
      }
      for (let index = 0; index < count; index += 1) {
        if (controller.signal.aborted) break;
        if (index * 2 < readyStepsRef.current) {
          try {
            await tops[index]?.refetch({ cancelRefetch: false });
          } catch {
            // L'erreur reste affichée par la requête concernée ; on poursuit la file.
          }
        }
        if (!(await waitNext())) break;
        if (index * 2 + 1 < readyStepsRef.current) {
          try {
            await stats[index]?.refetch({ cancelRefetch: false });
          } catch {
            // Idem : la file continue pour les autres objets.
          }
        }
        if (index < count - 1 && !(await waitNext())) break;
      }
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
        refreshingRef.current = false;
        if (mountedRef.current) setRefreshing(false);
      }
    }
  }, [loggedIn, queryClient, token]);

  // Auto (lecture seule) : rafraîchit les conseils toutes les 2 min, jamais les annonces.
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (executingRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void refreshSequential();
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [autoRefresh, refreshSequential]);

  const launchedAll = pool.length === 0 || readySteps >= pool.length * 2;
  const topFailedCount = topQueries.filter((query) => query.isError).length;
  const allTopFailed = pool.length > 0 && launchedAll && topQueries.every((query) => query.isError);
  const scanInProgress =
    pool.length > 0 &&
    (!launchedAll ||
      topQueries.some((query) => query.isPending) ||
      statsQueries.some((query) => query.isPending));

  let analyzedCount = 0;
  for (let index = 0; index < pool.length; index += 1) {
    const top = topQueries[index];
    const stats = statsQueries[index];
    if (top && stats && !top.isPending && !stats.isPending) analyzedCount += 1;
  }

  const ownOrdersLoading =
    loggedIn && (ownOrdersQuery.isPending || (ownOrdersQuery.isError && ownOrdersQuery.isFetching));
  const ownOrdersFailed = loggedIn && ownOrdersQuery.isError && !ownOrdersQuery.isFetching;
  const ownOrdersReady = !loggedIn || ownOrdersQuery.isSuccess;

  const rows: AutoOfferCandidate[] = [];
  if (ownOrdersReady) {
    const ownOrders = ownOrdersQuery.data ?? [];
    const ownName = session?.user?.ingameName;
    pool.forEach((target, index) => {
      const top = topQueries[index]?.data;
      if (!top) return;
      const candidate = buildAutoOffer({
        item: {
          itemId: target.itemId,
          slug: target.slug,
          name: target.name,
          rank: target.rank,
          bulkTradable: target.bulkTradable,
        },
        top,
        stats: statsQueries[index]?.data,
        ownOrders,
        ownName,
      });
      if (candidate) rows.push(candidate);
    });
  }

  const sortedRows = rankAutoOffers(rows, sortBy);
  const visibleSides = SIDES_BY_SCOPE[scope];
  const actionableRows = sortedRows.filter((row) => hasActionableSide(row, scope));
  const selectedKeys = new Set(
    actionableRows.filter((row) => !deselectedKeys.has(row.key)).map((row) => row.key),
  );
  const selectedCount = selectedKeys.size;
  const actions = ownOrdersReady ? collectAutoActions(sortedRows, selectedKeys, scope) : [];
  const summary = summarizeAutoActions(actions);
  const pendingSummary = summarizeAutoActions(pendingActions);
  const initialLoading =
    ownOrdersReady && pool.length > 0 && rows.length === 0 && !allTopFailed && scanInProgress;
  const canApply =
    loggedIn && ownOrdersReady && !scanInProgress && !executing && summary.total > 0;

  const resultLabel = scanInProgress
    ? `Analyse ${Math.min(analyzedCount, pool.length)} / ${pool.length} objets…`
    : topFailedCount > 0
      ? `${plural(sortedRows.length, 'opportunité')} · ${plural(topFailedCount, 'objet', 'objets')} indisponible${topFailedCount > 1 ? 's' : ''}`
      : `${plural(sortedRows.length, 'opportunité')} sur ${pool.length} objets analysés`;

  const toggleRowSelection = (key: string, checked: boolean) => {
    if (executing) return;
    setDeselectedKeys((previous) => {
      const next = new Set(previous);
      if (checked) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAll = () => {
    if (executing) return;
    setDeselectedKeys(new Set<string>());
  };

  const deselectAll = () => {
    if (executing) return;
    setDeselectedKeys(new Set(actionableRows.map((row) => row.key)));
  };

  const requestApply = () => {
    if (!canApply || actions.length === 0) return;
    refreshAbortRef.current?.abort();
    setPendingActions(actions);
    setConfirming(true);
    setRunResult(null);
    setRunError(null);
  };

  const cancelApply = () => {
    setConfirming(false);
    setPendingActions([]);
  };

  const handleConfirm = async () => {
    if (!token || executing || pendingActions.length === 0) return;
    const runActions = pendingActions;
    refreshAbortRef.current?.abort();

    const controller = new AbortController();
    applyAbortRef.current = controller;
    executingRef.current = true;
    setExecuting(true);
    setStopping(false);
    setConfirming(false);
    setRunResult(null);
    setRunError(null);
    setRunProgress({ done: 0, total: runActions.length });
    onNotify?.(`Envoi de ${plural(runActions.length, 'modification')} à Warframe Market…`);

    try {
      const result = await runAutoPlan({
        token,
        actions: runActions,
        signal: controller.signal,
        onProgress: (done: number, total: number) => {
          if (mountedRef.current) setRunProgress({ done, total });
        },
      });

      if (mountedRef.current) {
        setRunResult(result);
        setPendingActions([]);
      }
      void queryClient.invalidateQueries({ queryKey: ['market', 'my-orders'] });

      const parts = [`${plural(result.completed, 'annonce')} mise${result.completed > 1 ? 's' : ''} à jour`];
      if (result.failed > 0) parts.push(`${plural(result.failed, 'échec')}`);
      if (result.skipped > 0) parts.push(`${plural(result.skipped, 'action')} non traitée${result.skipped > 1 ? 's' : ''}`);
      const stopped = Boolean(result.stoppedReason);
      const cancelled = typeof result.stoppedReason === 'string' && result.stoppedReason.toLowerCase().includes('cancel');
      if (mountedRef.current) {
        onNotify?.(
          `${parts.join(' · ')}.`,
          result.failed > 0 || (stopped && !cancelled) ? 'error' : 'success',
        );
      }
    } catch (error) {
      const message = safeErrorMessage(error);
      if (mountedRef.current) {
        setRunError(message);
        onNotify?.(`Mise à jour interrompue : ${message}`, 'error');
      }
      void queryClient.invalidateQueries({ queryKey: ['market', 'my-orders'] });
    } finally {
      applyAbortRef.current = null;
      executingRef.current = false;
      if (mountedRef.current) {
        setExecuting(false);
        setStopping(false);
      }
    }
  };

  const requestStop = () => {
    if (!applyAbortRef.current || stopping) return;
    setStopping(true);
    applyAbortRef.current.abort();
  };

  const resultStopMessage = runResult ? stopReasonMessage(runResult.stoppedReason) : null;
  const resultCancelled =
    typeof runResult?.stoppedReason === 'string' && runResult.stoppedReason.toLowerCase().includes('cancel');
  const resultTone: BadgeTone = runResult
    ? runResult.failed > 0 || (runResult.stoppedReason && !resultCancelled)
      ? runResult.completed > 0
        ? 'amber'
        : 'coral'
      : resultCancelled || runResult.stoppedReason
        ? 'amber'
        : 'mint'
    : 'neutral';
  const resultLabelShort = runResult
    ? resultCancelled
      ? 'Arrêté'
      : runResult.failed > 0 || runResult.stoppedReason
        ? runResult.completed > 0
          ? 'Partiel'
          : 'Arrêté'
        : 'Terminé'
    : '';
  const progressCurrent =
    runProgress === null
      ? 0
      : Math.min(
          runProgress.total,
          Math.max(0, runProgress.done) + (executing && runProgress.total > 0 ? 1 : 0),
        );

  return (
    <Card
      padded={false}
      className={cn('overflow-hidden', className)}
      aria-label="Gestionnaire d’annonces"
      aria-busy={executing || scanInProgress || undefined}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.08] text-gold-300">
            <Zap className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Gestionnaire d’annonces
              </h3>
              <Badge tone="mint" icon={<ShieldCheck className="h-3 w-3" aria-hidden="true" />}>
                Sans bot
              </Badge>
            </div>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-400">
              Repère les meilleures marges achat-revente, prépare vos ordres d’achat et de vente et met à
              jour vos annonces après confirmation.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={autoRefresh ? 'outline' : 'secondary'}
            aria-pressed={autoRefresh}
            disabled={executing}
            icon={<Clock className={cn('h-3.5 w-3.5', autoRefresh && 'text-gold-300')} aria-hidden="true" />}
            onClick={() => setAutoRefresh((value) => !value)}
            title={
              autoRefresh
                ? 'Désactiver l’actualisation automatique des conseils (lecture seule)'
                : 'Actualiser les conseils toutes les 2 min, uniquement quand l’application est visible. Aucune écriture.'
            }
          >
            {autoRefresh ? 'Auto activé · 2 min' : 'Auto (lecture seule)'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            loading={refreshing}
            disabled={executing || refreshing || !launchedAll || pool.length === 0}
            icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => {
              void refreshSequential();
            }}
            title={
              !launchedAll
                ? 'Analyse initiale en cours'
                : refreshing
                  ? 'Actualisation des prix en cours'
                  : 'Relancer les prix et statistiques, un objet après l’autre'
            }
          >
            Actualiser
          </Button>
        </div>
      </header>

      <div className="space-y-3 border-b border-white/[0.06] px-5 py-4">
        <p className="flex items-start gap-2 rounded-xl border border-mint-400/20 bg-mint-400/[0.04] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-300">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" aria-hidden="true" />
          <span>
            <span className="font-medium text-mint-200">Sans bot.</span> Aucune écriture automatique.
            L’auto actualise seulement les conseils (lecture). Les annonces partent après confirmation,
            une par une, espacées de 0,7 s. Aucun message ni échange dans Warframe.
          </span>
        </p>

        {!loggedIn && (
          <p className="flex items-start gap-2 rounded-xl border border-gold-400/20 bg-gold-400/[0.05] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-300" aria-hidden="true" />
            <span>
              Connectez-vous à Warframe Market (carte Compte ci-dessus) pour publier et mettre à jour vos
              annonces. Les conseils restent disponibles sans connexion.
            </span>
          </p>
        )}

        {loggedIn && ownOrdersFailed && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-300"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
            <span>
              {safeErrorMessage(ownOrdersQuery.error)} L’envoi est désactivé tant que vos annonces ne sont
              pas chargées, pour éviter les doublons.
            </span>
          </p>
        )}

        {sortedRows.length > 0 && ownOrdersReady && (
          <>
            <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-wrap items-start gap-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-400">
                    Annonces gérées
                  </p>
                  <div
                    className={cn(executing && 'pointer-events-none opacity-50')}
                    aria-disabled={executing || undefined}
                  >
                    <SegmentedControl
                      options={SCOPE_OPTIONS}
                      value={scope}
                      onChange={(value) => {
                        if (!executing) setScope(value);
                      }}
                      size="sm"
                      ariaLabel="Choisir les annonces à mettre à jour"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-400">
                    Classement
                  </p>
                  <div
                    className={cn(executing && 'pointer-events-none opacity-50')}
                    aria-disabled={executing || undefined}
                  >
                    <SegmentedControl
                      options={SORT_OPTIONS}
                      value={sortBy}
                      onChange={(value) => {
                        if (!executing) setSortBy(value);
                      }}
                      size="sm"
                      ariaLabel="Trier les offres"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={executing || actionableRows.length === 0 || selectedCount === actionableRows.length}
                  onClick={selectAll}
                >
                  Tout sélectionner
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={executing || selectedCount === 0}
                  onClick={deselectAll}
                >
                  Tout désélectionner
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span aria-live="polite">
                {selectedCount} / {actionableRows.length} objet{actionableRows.length > 1 ? 's' : ''}{' '}
                sélectionné{actionableRows.length > 1 ? 's' : ''} · {resultLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Écritures uniquement après confirmation
              </span>
            </div>
          </>
        )}
      </div>

      {loggedIn && ownOrdersLoading ? (
        <div className="space-y-2 p-5" role="status" aria-live="polite">
          <div className="space-y-2" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-11 w-full rounded-xl" />
            ))}
          </div>
          <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-[11px] text-slate-400">
            <Loader2 className="h-3 w-3 animate-spin text-ice-400" aria-hidden="true" />
            Chargement de vos annonces…
          </p>
        </div>
      ) : loggedIn && ownOrdersFailed ? (
        <div className="p-5">
          <ErrorState
            compact
            title="Annonces du compte indisponibles"
            message="Impossible de charger vos annonces Warframe Market pour le moment. L’envoi reste désactivé pour éviter les doublons."
            onRetry={() => {
              void ownOrdersQuery.refetch();
            }}
          />
        </div>
      ) : pool.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Gem className="h-5 w-5" aria-hidden="true" />}
            title="Catalogue en cours de chargement"
            description="Le gestionnaire a besoin du catalogue Warframe Market pour choisir les objets à analyser."
          />
        </div>
      ) : allTopFailed ? (
        <div className="p-5">
          <ErrorState
            compact
            title="Conseils indisponibles"
            message="Warframe Market n’a pas répondu pour les objets analysés. Vérifiez votre connexion puis actualisez."
            onRetry={() => {
              void refreshSequential();
            }}
          />
        </div>
      ) : initialLoading ? (
        <div className="space-y-2 p-5" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-xl bg-white/[0.02] px-3 py-2.5"
            >
              <Skeleton className="h-4 w-4 shrink-0 rounded" />
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
              <Skeleton className="h-3.5 flex-1" style={{ width: `${45 + ((index * 11) % 25)}%` }} />
              <Skeleton className="hidden h-3.5 w-16 sm:block" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="hidden h-6 w-20 rounded-full md:block" />
            </div>
          ))}
          <p
            className="flex items-center justify-center gap-1.5 pt-1 text-center text-[11px] text-slate-400"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="h-3 w-3 animate-spin text-ice-400" aria-hidden="true" />
            Analyse {Math.min(analyzedCount, pool.length)} / {pool.length} objets…
          </p>
        </div>
      ) : sortedRows.length === 0 ? (
        <div className="p-5">
          <EmptyState
            compact
            icon={<Info className="h-5 w-5" aria-hidden="true" />}
            title="Aucune opportunité chiffrable"
            description="Aucun des objets analysés n’a à la fois un acheteur, un vendeur et une marge positive exploitables. Ajoutez des objets à votre veille ou actualisez dans quelques minutes."
            action={
              <Button
                size="sm"
                variant="secondary"
                loading={refreshing}
                disabled={!launchedAll || executing}
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  void refreshSequential();
                }}
              >
                Actualiser
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="scroll-thin overflow-x-auto">
            <table
              className="w-full min-w-[860px] border-collapse text-left text-xs"
              aria-label="Meilleures offres achat-revente et état de vos annonces"
            >
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-400">
                  <th scope="col" className="w-9 py-2.5 pl-5 pr-1 font-medium">
                    <span className="sr-only">Sélection</span>
                  </th>
                  <th scope="col" className="px-2.5 py-2.5 pl-3 font-medium">
                    Objet
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium"
                    title="Prix cible de l’ordre d’achat : meilleur acheteur + 1 p"
                  >
                    Achat
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium"
                    title="Prix cible de l’ordre de vente : 1 p sous le vendeur le plus bas, plafonné par la médiane 48 h"
                  >
                    Vente
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium"
                    title="Différence entre la vente et l’achat, et retour sur investissement"
                  >
                    Marge
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium"
                    title="Échanges clôturés sur 48 h (au rang max pour les mods et arcanes)"
                  >
                    Volume
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium"
                    title="Score d’opportunité et verdict"
                  >
                    Score
                  </th>
                  <th
                    scope="col"
                    className="py-2.5 pl-2.5 pr-5 text-right font-medium"
                    title={
                      scope === 'both'
                        ? 'Actions prévues sur vos annonces d’achat et de vente'
                        : scope === 'buy'
                          ? 'Action prévue sur votre annonce d’achat'
                          : 'Action prévue sur votre annonce de vente'
                    }
                  >
                    Action prévue
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => {
                  const rowActionable = hasActionableSide(row, scope);
                  const selected = rowActionable && selectedKeys.has(row.key);
                  const icon = iconBySlug.get(row.slug) ?? '';
                  const verdict = row.verdict as TradeVerdict;
                  return (
                    <tr
                      key={row.key}
                      className={cn(
                        'border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]',
                        selected && 'bg-gold-400/[0.035]',
                        !rowActionable && 'opacity-75',
                      )}
                    >
                      <td className="py-2.5 pl-5 pr-1 align-middle">
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!rowActionable || executing}
                          onChange={(event) => toggleRowSelection(row.key, event.target.checked)}
                          aria-label={`Sélectionner ${row.name}`}
                          title={
                            rowActionable
                              ? selected
                                ? 'Retirer cet objet de la sélection'
                                : 'Sélectionner cet objet pour la mise à jour'
                              : 'Aucune création ni modification à envoyer pour cet objet dans ce mode'
                          }
                          className="h-4 w-4 cursor-pointer accent-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </td>
                      <td className="px-2.5 py-2.5 pl-3">
                        <button
                          type="button"
                          onClick={() => onSelect(row.slug)}
                          className="group flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-offset-4"
                          title={`Voir ${row.name} dans le marché`}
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
                            <span className="flex flex-wrap items-center gap-x-1.5">
                              <span
                                className="block max-w-[180px] truncate text-xs font-medium text-slate-100 group-hover:text-gold-200"
                                title={row.name}
                              >
                                {row.name}
                              </span>
                              {typeof row.rank === 'number' && (
                                <span className="text-[10px] text-slate-400">
                                  rang {row.rank} (max)
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-slate-400">
                              {rowActionable
                                ? selected
                                  ? 'Sélectionné pour la mise à jour'
                                  : 'Non sélectionné'
                                : 'Aucune écriture à faire'}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td
                        className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono text-slate-200"
                        title="Prix cible de votre ordre d’achat"
                      >
                        {formatNumber(row.buyPrice)} p
                      </td>
                      <td
                        className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono text-ice-300"
                        title="Prix cible de votre ordre de vente"
                      >
                        {formatNumber(row.sellPrice)} p
                      </td>
                      <td
                        className="whitespace-nowrap px-2.5 py-2.5 text-right"
                        title="Marge par unité et retour sur investissement"
                      >
                        <span className="block font-mono font-semibold text-mint-300">
                          {row.marginPlatinum > 0 ? '+' : ''}
                          {formatNumber(row.marginPlatinum)} p
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                          {formatRoiPercent(row.roiPercent)} ROI
                        </span>
                      </td>
                      <td
                        className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono text-slate-400"
                        title="Échanges clôturés sur 48 h"
                      >
                        {formatNumber(row.volume48h)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-right">
                        <div className="flex flex-col items-end gap-0.5">
                          <Badge
                            tone={VERDICT_TONES[verdict] ?? 'neutral'}
                            title={`Score d’opportunité ${row.score}/100`}
                          >
                            {VERDICT_LABELS[verdict] ?? row.verdict}
                          </Badge>
                          <span className="font-mono text-[10px] text-slate-400">{row.score}/100</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-2.5 pr-5 text-right">
                        <div className="flex flex-col items-end gap-1">
                          {visibleSides.map((side) => (
                            <span key={side} className="inline-flex items-center gap-1.5">
                              <span className="text-[10px] uppercase tracking-[0.06em] text-slate-400">
                                {SIDE_LABELS[side]}
                              </span>
                              <ActionStatusBadge action={row.actions[side]} />
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <footer className="flex items-start gap-1.5 border-t border-white/[0.06] px-5 py-3 text-[11px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <p>
              Prix conseillés d’après les 5 meilleures offres en ligne et la médiane 48 h (au rang max
              pour les mods et arcanes). Les modifications portent uniquement sur vos propres annonces
              Warframe Market : aucun achat, aucune vente ni aucun échange n’est automatisé dans Warframe.
            </p>
          </footer>
        </>
      )}

      {ownOrdersReady && pool.length > 0 && sortedRows.length > 0 && (
        <div className="space-y-3 border-t border-white/[0.06] bg-black/20 px-5 py-4">
          {executing ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ice-400/25 bg-ice-400/[0.06] px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ice-300" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-slate-100">
                    Envoi {progressCurrent} / {runProgress?.total ?? pendingActions.length}…
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    Une annonce à la fois, 0,7 s entre chaque appel. Laissez l’application ouverte.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="danger"
                disabled={stopping}
                icon={<Square className="h-3 w-3 fill-current" aria-hidden="true" />}
                onClick={requestStop}
              >
                {stopping ? 'Arrêt…' : 'Arrêter'}
              </Button>
            </div>
          ) : confirming ? (
            <div
              role="alertdialog"
              aria-modal="false"
              aria-label="Confirmer l’envoi des annonces"
              className="rounded-xl border border-gold-400/25 bg-gold-400/[0.06] p-4"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    Confirmer l’envoi de {plural(pendingSummary.total, 'modification')} à Warframe Market ?
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {plural(pendingSummary.creates, 'création')} ·{' '}
                    {plural(pendingSummary.updates, 'modification')}. Vos annonces seront créées ou
                    mises à jour une par une, espacées de 0,7 s. Rien n’est envoyé avant votre
                    confirmation.
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={cancelApply}>
                  Annuler
                </Button>
                <Button size="sm" variant="primary" onClick={() => void handleConfirm()}>
                  Confirmer l’envoi
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-200">
                  {summary.total === 0
                    ? 'Aucune modification à envoyer.'
                    : `${plural(summary.creates, 'annonce')} à créer · ${plural(summary.updates, 'modification')}`}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                  {!loggedIn
                    ? 'Connectez-vous à Warframe Market pour publier vos annonces.'
                    : scanInProgress
                      ? 'Analyse en cours : la mise à jour sera disponible dès qu’elle sera terminée.'
                      : refreshing
                        ? 'Actualisation des prix en cours : votre confirmation interrompra la lecture.'
                        : 'Un clic prépare l’envoi ; une confirmation explicite reste obligatoire.'}
                </p>
              </div>
              <Button
                size="sm"
                variant="primary"
                disabled={!canApply}
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={requestApply}
                title={
                  !loggedIn
                    ? 'Connectez-vous pour mettre à jour vos annonces'
                    : scanInProgress
                      ? 'Analyse en cours'
                      : summary.total === 0
                        ? 'Aucune création ni modification à envoyer'
                        : 'Préparer l’envoi des annonces (confirmation demandée)'
                }
              >
                Mettre à jour {plural(summary.total, 'annonce')}
              </Button>
            </div>
          )}

          {runError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-3 text-xs text-slate-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-coral-400">Mise à jour interrompue</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">{runError}</p>
              </div>
              <button
                type="button"
                onClick={() => setRunError(null)}
                aria-label="Fermer l’erreur"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {runResult && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs',
                resultTone === 'mint'
                  ? 'border-mint-400/25 bg-mint-400/[0.06] text-slate-200'
                  : resultTone === 'amber'
                    ? 'border-gold-400/25 bg-gold-400/[0.06] text-slate-200'
                    : 'border-coral-400/25 bg-coral-400/[0.06] text-slate-200',
              )}
            >
              {resultTone === 'mint' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
              ) : (
                <AlertTriangle
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0',
                    resultTone === 'amber' ? 'text-gold-300' : 'text-coral-400',
                  )}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-slate-100">Bilan de l’envoi</p>
                  <Badge tone={resultTone}>{resultLabelShort}</Badge>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {plural(runResult.completed, 'annonce')} mise{runResult.completed > 1 ? 's' : ''} à jour
                  {' · '}
                  {plural(runResult.failed, 'échec')}
                  {runResult.skipped > 0
                    ? ` · ${plural(runResult.skipped, 'action')} non traitée${runResult.skipped > 1 ? 's' : ''}`
                    : ''}
                  .
                </p>
                {resultStopMessage && (
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{resultStopMessage}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRunResult(null)}
                aria-label="Fermer le bilan de l’envoi"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default AutoTrader;
