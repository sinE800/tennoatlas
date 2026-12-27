import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  MinusCircle,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { clearStoredRelicSession, fetchRelicInventory } from '@/features/relics/aleca';
import { clearStatsToken, getRelicToken, getStatsToken } from '@/features/relics/alecaToken';
import { openExternal } from '@/lib/desktop';
import { apiFetch, apiRequest } from '@/lib/http';
import { cn, formatNumber, formatTime, safeErrorMessage } from '@/lib/utils';
import { SettingsCard } from './SettingsControls';

type HealthKey = 'warframe' | 'market' | 'wfcd' | 'aleca';
type HealthStatus = 'idle' | 'loading' | 'ok' | 'error' | 'skipped';

interface HealthState {
  status: HealthStatus;
  detail: string;
  latencyMs?: number;
}

interface ServiceRow {
  key: HealthKey;
  name: string;
  endpoint: string;
  description: string;
}

const SERVICES: ServiceRow[] = [
  {
    key: 'warframe',
    name: 'WarframeStatus',
    endpoint: '/heartbeat',
    description: 'Worldstate, warframes, armes et actualités.',
  },
  {
    key: 'market',
    name: 'Warframe Market',
    endpoint: '/v2/versions',
    description: 'Catalogue, ordres et statistiques du marché.',
  },
  {
    key: 'wfcd',
    name: 'WFCD · jsDelivr',
    endpoint: '/package.json',
    description: 'Tables de butin des reliques (Relics.json).',
  },
  {
    key: 'aleca',
    name: 'AlecaFrame',
    endpoint: '/api/stats/public/…',
    description: 'Inventaire de reliques via jeton public (facultatif).',
  },
];

const INITIAL_HEALTH: Record<HealthKey, HealthState> = {
  warframe: { status: 'idle', detail: '' },
  market: { status: 'idle', detail: '' },
  wfcd: { status: 'idle', detail: '' },
  aleca: { status: 'idle', detail: '' },
};

function statusDisplay(state: HealthState): { label: string; tone: BadgeTone; icon: ReactNode; iconClass: string } {
  switch (state.status) {
    case 'ok':
      return {
        label: 'En ligne',
        tone: 'mint',
        icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
        iconClass: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
      };
    case 'error':
      return {
        label: 'Erreur',
        tone: 'coral',
        icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" />,
        iconClass: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
      };
    case 'skipped':
      return {
        label: 'Sans jeton',
        tone: 'neutral',
        icon: <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />,
        iconClass: 'border-white/10 bg-white/[0.04] text-slate-500',
      };
    case 'loading':
      return {
        label: 'Test…',
        tone: 'gold',
        icon: <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />,
        iconClass: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
      };
    default:
      return {
        label: 'Non testé',
        tone: 'neutral',
        icon: <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />,
        iconClass: 'border-white/10 bg-white/[0.04] text-slate-500',
      };
  }
}

export function ApiHealthCard() {
  const [health, setHealth] = useState<Record<HealthKey, HealthState>>(INITIAL_HEALTH);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [tokenTick, setTokenTick] = useState(0);
  const startedRef = useRef(false);
  const runIdRef = useRef(0);

  const tokens = useMemo(
    () => ({ relic: getRelicToken(), stats: getStatsToken() }),
    // `tokenTick` invalide volontairement le calcul après effacement d'un jeton.
    [tokenTick],
  );

  const runChecks = useCallback(async () => {
    const runId = ++runIdRef.current;
    const mark = (key: HealthKey, next: HealthState) => {
      if (runIdRef.current !== runId) return;
      setHealth((previous) => ({ ...previous, [key]: next }));
    };

    const runOne = async (key: HealthKey, task: () => Promise<string>) => {
      mark(key, { status: 'loading', detail: 'Vérification en cours…' });
      const started = performance.now();
      try {
        const detail = await task();
        mark(key, { status: 'ok', detail, latencyMs: Math.round(performance.now() - started) });
      } catch (error) {
        mark(key, { status: 'error', detail: safeErrorMessage(error), latencyMs: Math.round(performance.now() - started) });
      }
    };

    setLastCheckedAt(null);
    const tasks: Array<Promise<void>> = [];

    tasks.push(
      runOne('warframe', async () => {
        const response = await apiFetch<{ message?: string; code?: number }>('https://api.warframestat.us/heartbeat', {
          ttlSeconds: 0,
        });
        if (response?.message !== 'Success') throw new Error('Réponse inattendue du service.');
        return 'Service opérationnel';
      }),
    );

    tasks.push(
      runOne('market', async () => {
        const response = await apiFetch<{ apiVersion?: string; data?: unknown }>('https://api.warframe.market/v2/versions', {
          ttlSeconds: 0,
        });
        return response?.apiVersion ? `API v${response.apiVersion}` : 'Service opérationnel';
      }),
    );

    tasks.push(
      runOne('wfcd', async () => {
        const response = await apiFetch<{ version?: string }>(
          'https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/package.json',
          { ttlSeconds: 0 },
        );
        return response?.version ? `WFCD v${response.version}` : 'CDN accessible';
      }),
    );

    // Les jetons sont relus au moment du test (jamais mis en cache ici).
    const relicToken = getRelicToken();
    const statsToken = getStatsToken();
    if (!relicToken && !statsToken) {
      mark('aleca', {
        status: 'skipped',
        detail: 'Aucun jeton en session — ajoutez votre jeton public dans Reliques pour tester cet accès.',
      });
    } else {
      tasks.push(
        runOne('aleca', async () => {
          if (relicToken) {
            const entries = await fetchRelicInventory(relicToken);
            const total = entries.reduce((sum, entry) => sum + entry.count, 0);
            return `Jeton reliques valide · ${formatNumber(total)} relique${total > 1 ? 's' : ''} lue${total > 1 ? 's' : ''}`;
          }
          const raw = await apiRequest(
            `https://stats.alecaframe.com/api/stats/public?token=${encodeURIComponent(statsToken)}`,
            { ttlSeconds: 0 },
          );
          if (raw.status >= 400) throw new Error('Jeton Stats refusé par AlecaFrame (invalide ou expiré).');
          return 'Jeton Stats valide';
        }),
      );
    }

    await Promise.all(tasks);
    if (runIdRef.current === runId) setLastCheckedAt(Date.now());
  }, []);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void runChecks();
  }, [runChecks]);

  const checking = Object.values(health).some((state) => state.status === 'loading');

  const handleClearRelic = () => {
    clearStoredRelicSession();
    setTokenTick((value) => value + 1);
    void runChecks();
  };

  const handleClearStats = () => {
    clearStatsToken();
    setTokenTick((value) => value + 1);
    void runChecks();
  };

  return (
    <SettingsCard
      icon={<Activity className="h-5 w-5" aria-hidden="true" />}
      title="Connexions & API"
      description="Testez la disponibilité des services utilisés par TennoScope. Aucun jeton n’est requis, sauf pour l’accès AlecaFrame."
      action={
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          loading={checking}
          onClick={() => void runChecks()}
        >
          Tester
        </Button>
      }
    >
      <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-black/15">
        {SERVICES.map((service) => {
          const state = health[service.key];
          const display = statusDisplay(state);
          return (
            <li key={service.key} className="flex flex-col gap-2.5 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', display.iconClass)}>
                  {display.icon}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-medium text-slate-100">{service.name}</p>
                    <code className="rounded-md bg-white/[0.045] px-1.5 py-0.5 font-mono text-[10px] leading-none text-slate-500">
                      {service.endpoint}
                    </code>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{state.detail || service.description}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                {state.status === 'ok' && typeof state.latencyMs === 'number' && (
                  <span className="font-mono text-[10px] text-slate-500">{state.latencyMs} ms</span>
                )}
                <Badge tone={display.tone} dot={state.status === 'ok'}>
                  {display.label}
                </Badge>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {lastCheckedAt
            ? `Dernière vérification : ${formatTime(new Date(lastCheckedAt).toISOString())}`
            : checking
              ? 'Vérification des services en cours…'
              : 'Aucune vérification effectuée.'}
        </span>
        <button
          type="button"
          onClick={() => void openExternal('https://docs.alecaframe.com/api.html')}
          className="inline-flex items-center gap-1 text-slate-400 transition hover:text-ice-300"
        >
          Documentation AlecaFrame
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-400/[0.08] text-violet-300">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200">Jetons AlecaFrame en session</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                {tokens.relic && tokens.stats
                  ? 'Jetons reliques et Stats présents dans sessionStorage.'
                  : tokens.relic
                    ? 'Jeton reliques présent dans sessionStorage.'
                    : tokens.stats
                      ? 'Jeton Stats présent dans sessionStorage.'
                      : 'Aucun jeton en session. Le test AlecaFrame est facultatif.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tokens.relic && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleClearRelic}
              >
                Effacer reliques
              </Button>
            )}
            {tokens.stats && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleClearStats}
              >
                Effacer Stats
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => { window.location.hash = '#/relics'; }}>
              {tokens.relic ? 'Gérer dans Reliques' : 'Ouvrir Reliques'}
            </Button>
          </div>
        </div>
      </div>
    </SettingsCard>
  );
}
