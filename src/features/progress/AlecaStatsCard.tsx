import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChartLine,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Badge, Button, Card, Input } from '@/components/ui';
import { openExternal } from '@/lib/desktop';
import { cn, formatDateTime, formatNumber, safeErrorMessage } from '@/lib/utils';
import { clearStatsToken, getStatsToken, setStatsToken } from '@/features/relics/alecaToken';
import {
  AlecaStatsError,
  earliestDataPoint,
  fetchAlecaPublicStats,
  latestDataPoint,
  sharedAlecaScopes,
  summarizeTrades,
  tradeTypeLabel,
  type AlecaDataPoint,
  type AlecaPublicStats,
} from './alecaStats';

type MetricKey = Exclude<keyof AlecaDataPoint, 'ts'>;

interface MetricDefinition {
  key: MetricKey;
  label: string;
  format: (value: number) => string;
  color: string;
  chart: boolean;
}

const METRICS: MetricDefinition[] = [
  { key: 'plat', label: 'Platine', format: (value) => formatNumber(value), color: '#f0d196', chart: true },
  { key: 'credits', label: 'Crédits', format: (value) => formatNumber(value), color: '#67d6ff', chart: true },
  { key: 'endo', label: 'Endo', format: (value) => formatNumber(value), color: '#c4b5fd', chart: true },
  { key: 'ducats', label: 'Ducats', format: (value) => formatNumber(value), color: '#fb923c', chart: true },
  { key: 'aya', label: 'Aya', format: (value) => formatNumber(value), color: '#6fe3a1', chart: false },
  { key: 'vitus', label: 'Vitus Essence', format: (value) => formatNumber(value), color: '#f472b6', chart: false },
  { key: 'relicOpened', label: 'Reliques ouvertes', format: (value) => formatNumber(value), color: '#67d6ff', chart: false },
  { key: 'trades', label: 'Échanges', format: (value) => formatNumber(value), color: '#f0d196', chart: false },
  { key: 'mr', label: 'Rang de maîtrise', format: (value) => `MR ${formatNumber(value)}`, color: '#c4b5fd', chart: false },
  { key: 'percentageCompletion', label: 'Complétion', format: (value) => `${formatNumber(value)} %`, color: '#6fe3a1', chart: false },
];

function MetricSparkline({
  label,
  color,
  points,
}: {
  label: string;
  color: string;
  points: Array<{ ts: number; value: number }>;
}) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const width = 320;
  const height = 84;
  const padX = 6;
  const padTop = 8;
  const padBottom = 8;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || Math.max(1, Math.abs(max) * 0.05);
  const xFor = (index: number) => padX + (index / (points.length - 1)) * (width - padX * 2);
  const yFor = (value: number) => padTop + (1 - (value - min) / range) * (height - padTop - padBottom);
  const coords = points.map((point, index) => [xFor(index), yFor(point.value)] as const);
  const linePath = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const areaPath = `${linePath} L${xFor(points.length - 1).toFixed(2)},${height - padBottom} L${xFor(0).toFixed(2)},${height - padBottom} Z`;

  return (
    <div className="panel-soft rounded-xl p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-200">{label}</p>
        <p className="font-mono text-[10px] text-slate-500">
          {formatNumber(Math.round(min))} → {formatNumber(Math.round(max))}
        </p>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 h-20 w-full"
        role="img"
        aria-label={`Évolution de ${label} sur ${points.length} relevés : de ${formatNumber(Math.round(min))} à ${formatNumber(Math.round(max))}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`aleca-area-${rawId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#aleca-area-${rawId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

function formatDelta(delta: number): string {
  if (delta > 0) return `+${formatNumber(delta)}`;
  return formatNumber(delta);
}

export function AlecaStatsCard() {
  const [token, setToken] = useState(() => getStatsToken());
  const [showToken, setShowToken] = useState(false);
  const [remember, setRemember] = useState(true);
  const [stats, setStats] = useState<AlecaPublicStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const requestIdRef = useRef(0);
  const autoLoadedRef = useRef(false);

  const load = useCallback(async (rawToken: string, persist: boolean) => {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      setError('Collez d’abord un jeton public AlecaFrame « Stats ».');
      return;
    }
    const runId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAlecaPublicStats(trimmed);
      if (requestIdRef.current !== runId) return;
      setStats(result);
      setLoadedAt(Date.now());
      if (persist) setStatsToken(trimmed);
      else clearStatsToken();
    } catch (cause) {
      if (requestIdRef.current !== runId) return;
      setStats(null);
      setError(cause instanceof AlecaStatsError ? cause.message : safeErrorMessage(cause));
    } finally {
      if (requestIdRef.current === runId) setLoading(false);
    }
  }, []);

  // Recharge automatiquement le jeton de session s'il existe déjà (relu depuis sessionStorage).
  useEffect(() => {
    if (autoLoadedRef.current) return;
    autoLoadedRef.current = true;
    const stored = getStatsToken();
    if (stored) void load(stored, true);
  }, [load]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void load(token, remember);
  };

  const handleClear = () => {
    requestIdRef.current += 1;
    clearStatsToken();
    setToken('');
    setStats(null);
    setError(null);
    setLoadedAt(null);
    setLoading(false);
  };

  const latest = stats ? latestDataPoint(stats) : null;
  const earliest = stats ? earliestDataPoint(stats) : null;
  const scopes = stats ? sharedAlecaScopes(stats.publicParts) : [];
  const tradeSummary = useMemo(() => (stats ? summarizeTrades(stats.trades) : null), [stats]);
  const charts = useMemo(() => {
    if (!stats || stats.generalDataPoints.length < 2) return [];
    const series: Array<{ metric: MetricDefinition; points: Array<{ ts: number; value: number }> }> = [];
    for (const metric of METRICS.filter((entry) => entry.chart)) {
      const points: Array<{ ts: number; value: number }> = [];
      for (const point of stats.generalDataPoints) {
        const value = point[metric.key];
        const ts = Date.parse(point.ts);
        if (typeof value === 'number' && Number.isFinite(value) && Number.isFinite(ts)) {
          points.push({ ts, value });
        }
      }
      if (points.length >= 2) series.push({ metric, points });
    }
    return series;
  }, [stats]);

  const recentTrades = useMemo(() => {
    if (!stats) return [];
    return [...stats.trades]
      .sort((a, b) => {
        const aTime = Date.parse(a.ts);
        const bTime = Date.parse(b.ts);
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      })
      .slice(0, 6);
  }, [stats]);

  const emptyStats = stats !== null && stats.generalDataPoints.length === 0 && stats.trades.length === 0;

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-400/[0.08] text-violet-300">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="label-caps mb-1">Facultatif · jeton public</p>
            <h2 className="font-display text-lg font-semibold tracking-tight text-slate-50 sm:text-xl">
              Statistiques AlecaFrame
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
              Importez vos statistiques de compte suivies par AlecaFrame (platine, crédits, Endo, ducats, échanges, rang de
              maîtrise…) grâce à un jeton public « Stats » en lecture seule. Le jeton reste en session et n’est jamais exporté.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void openExternal('https://docs.alecaframe.com/api.html')}
        >
          Documentation AlecaFrame
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="aleca-stats-token" className="mb-1.5 block text-xs font-medium text-slate-200">
            Jeton public AlecaFrame · Stats
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input
              id="aleca-stats-token"
              type={showToken ? 'text' : 'password'}
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Collez votre jeton public « Stats »"
              autoComplete="off"
              spellCheck={false}
              className="h-10 pl-10 pr-11 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => setShowToken((value) => !value)}
              aria-label={showToken ? 'Masquer le jeton' : 'Afficher le jeton'}
              title={showToken ? 'Masquer le jeton' : 'Afficher le jeton'}
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200"
            >
              {showToken ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-3.5 w-3.5 accent-gold-400"
            />
            Se souvenir du jeton pour cette session (sessionStorage)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={loading}
              icon={<RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />}
            >
              {stats ? 'Actualiser' : 'Charger mes statistiques'}
            </Button>
            {(token.length > 0 || stats || error) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleClear}
              >
                Effacer le jeton
              </Button>
            )}
          </div>
        </div>
      </form>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.06] px-3.5 py-3 text-xs leading-relaxed text-coral-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-coral-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!stats && !loading && !error && (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
          <p className="text-xs font-medium text-slate-200">Comment obtenir ce jeton ?</p>
          <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-400">
            <li>
              <span className="font-mono text-[10px] text-gold-300">1.</span> Ouvrez AlecaFrame → onglet <strong className="text-slate-200">Stats</strong> →{' '}
              <strong className="text-slate-200">Create Public Link</strong>.
            </li>
            <li>
              <span className="font-mono text-[10px] text-gold-300">2.</span> Cochez les sections à partager : échanges, platine,
              ducats, Endo, crédits, données du compte, Aya, reliques, Vitus.
            </li>
            <li>
              <span className="font-mono text-[10px] text-gold-300">3.</span> Copiez le jeton public, collez-le ci-dessus puis cliquez
              sur <strong className="text-slate-200">Charger mes statistiques</strong>.
            </li>
          </ol>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
            Le jeton reliques de la page Reliques est distinct : il ne donne accès qu’à l’inventaire de reliques.
          </p>
        </div>
      )}

      {stats && (
        <div className="space-y-4 border-t border-white/[0.06] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
              {stats.usernameWhenPublic ? `Jeton valide · ${stats.usernameWhenPublic}` : 'Jeton valide'}
            </Badge>
            {stats.lastUpdate && <Badge tone="neutral">Mis à jour · {formatDateTime(stats.lastUpdate)}</Badge>}
            {loadedAt !== null && <Badge tone="neutral">Chargé · {formatDateTime(new Date(loadedAt).toISOString())}</Badge>}
            {stats.generalDataPoints.length > 1 && (
              <Badge tone="neutral" icon={<ChartLine className="h-3 w-3" aria-hidden="true" />}>
                {formatNumber(stats.generalDataPoints.length)} relevés
              </Badge>
            )}
            {stats.trades.length > 0 && <Badge tone="neutral">{formatNumber(stats.trades.length)} échanges</Badge>}
          </div>

          {scopes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-mint-300" aria-hidden="true" />
              <span>Sections partagées :</span>
              {scopes.map((scope) => (
                <Badge key={scope} tone="ice">
                  {scope}
                </Badge>
              ))}
            </div>
          )}

          {emptyStats && (
            <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-3.5 py-3 text-xs leading-relaxed text-amber-200">
              Ce jeton est valide, mais il ne partage aucune statistique ni échange. Recréez un lien public dans AlecaFrame en
              cochant les sections souhaitées, puis rechargez le jeton.
            </div>
          )}

          {latest && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-5">
              {METRICS.map((metric) => {
                const value = latest[metric.key];
                const first = earliest ? earliest[metric.key] : null;
                const delta = typeof value === 'number' && typeof first === 'number' && stats.generalDataPoints.length > 1 ? value - first : null;
                return (
                  <div key={metric.key} className="panel-soft rounded-xl p-3">
                    <p className="label-caps !tracking-[0.12em] !text-slate-500">{metric.label}</p>
                    <p className="mt-1.5 font-display text-lg font-semibold leading-none text-slate-50">
                      {typeof value === 'number' ? metric.format(value) : '—'}
                    </p>
                    <p className="mt-1.5 text-[10px] leading-snug text-slate-500">
                      {delta !== null ? (
                        <>
                          <span className={cn('font-mono', delta > 0 ? 'text-mint-300' : delta < 0 ? 'text-coral-400' : 'text-slate-400')}>
                            {formatDelta(delta)}
                          </span>{' '}
                          depuis le 1er relevé
                        </>
                      ) : typeof value === 'number' ? (
                        'Dernier relevé'
                      ) : (
                        'Non partagé ou indisponible'
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {charts.length > 0 && (
            <div>
              <h3 className="mb-2.5 flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                <ChartLine className="h-4 w-4 text-ice-400" aria-hidden="true" />
                Évolution sur la période partagée
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {charts.map(({ metric, points }) => (
                  <MetricSparkline key={metric.key} label={metric.label} color={metric.color} points={points} />
                ))}
              </div>
            </div>
          )}

          {tradeSummary && tradeSummary.total > 0 && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                <TrendingUp className="h-4 w-4 text-gold-400" aria-hidden="true" />
                Échanges
              </h3>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <div className="panel-soft rounded-xl p-3">
                  <p className="label-caps !tracking-[0.12em] !text-slate-500">Ventes</p>
                  <p className="mt-1.5 font-display text-lg font-semibold leading-none text-slate-50">{formatNumber(tradeSummary.sales)}</p>
                </div>
                <div className="panel-soft rounded-xl p-3">
                  <p className="label-caps !tracking-[0.12em] !text-slate-500">Achats</p>
                  <p className="mt-1.5 font-display text-lg font-semibold leading-none text-slate-50">{formatNumber(tradeSummary.purchases)}</p>
                </div>
                <div className="panel-soft rounded-xl p-3">
                  <p className="label-caps !tracking-[0.12em] !text-slate-500">Échanges</p>
                  <p className="mt-1.5 font-display text-lg font-semibold leading-none text-slate-50">{formatNumber(tradeSummary.exchanges)}</p>
                </div>
                <div className="panel-soft rounded-xl p-3">
                  <p className="label-caps !tracking-[0.12em] !text-slate-500">Volume platine</p>
                  <p className="mt-1.5 font-display text-lg font-semibold leading-none text-slate-50">
                    {formatNumber(tradeSummary.volumePlat)}
                  </p>
                </div>
              </div>

              {tradeSummary.topItems.length > 0 && (
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <p className="label-caps !tracking-[0.12em] !text-slate-500">Objets les plus échangés</p>
                  <ul className="mt-2.5 flex flex-wrap gap-2">
                    {tradeSummary.topItems.map((item) => (
                      <li key={item.name} className="inline-flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300">
                        <span className="max-w-[220px] truncate" title={item.name}>
                          {item.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">{formatNumber(item.count)}×</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {recentTrades.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] text-slate-500">Derniers échanges transmis par le jeton</p>
                  <ul className="space-y-2">
                    {recentTrades.map((trade, index) => {
                      const names = [...trade.tx, ...trade.rx].map(
                        (object) =>
                          `${object.displayName}${object.count > 1 ? ` ×${formatNumber(object.count)}` : ''}${object.rank !== null ? ` (rang ${formatNumber(object.rank)})` : ''}`,
                      );
                      const tone = trade.type === 0 ? 'mint' : trade.type === 1 ? 'ice' : 'violet';
                      return (
                        <li key={`${trade.ts}-${index}`} className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Badge tone={tone}>{tradeTypeLabel(trade.type)}</Badge>
                            {trade.user && <span className="text-[11px] text-slate-400">avec {trade.user}</span>}
                            <span className="ml-auto font-mono text-[11px] text-slate-200">
                              {trade.totalPlat !== null ? `${formatNumber(trade.totalPlat)} platine` : '—'}
                            </span>
                          </div>
                          {names.length > 0 && (
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{names.join(' · ')}</p>
                          )}
                          <p className="mt-1 text-[10px] text-slate-500">{formatDateTime(trade.ts)}</p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
            <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-mint-400/80" aria-hidden="true" />
            Données fournies par l’API publique AlecaFrame avec le jeton que vous avez créé. TennoScope n’écrit rien, ne modifie
            aucun échange et ne conserve pas ce jeton après la session.
          </p>
        </div>
      )}
    </Card>
  );
}
