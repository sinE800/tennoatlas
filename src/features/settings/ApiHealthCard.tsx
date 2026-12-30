import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  CheckCircle2,
  Loader2,
  MinusCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { apiFetch } from '@/lib/http';
import { cn, formatTime, safeErrorMessage } from '@/lib/utils';
import { SettingsCard } from './SettingsControls';

type HealthKey = 'warframe' | 'market' | 'wfcd';
type HealthStatus = 'idle' | 'loading' | 'ok' | 'error';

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
    description: 'Ressources et composants WFCD (Resources.json).',
  },
];

const INITIAL_HEALTH: Record<HealthKey, HealthState> = {
  warframe: { status: 'idle', detail: '' },
  market: { status: 'idle', detail: '' },
  wfcd: { status: 'idle', detail: '' },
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
        iconClass: 'border-white/10 bg-white/[0.04] text-slate-400',
      };
  }
}

export function ApiHealthCard() {
  const [health, setHealth] = useState<Record<HealthKey, HealthState>>(INITIAL_HEALTH);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const startedRef = useRef(false);
  const runIdRef = useRef(0);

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

    await Promise.all(tasks);
    if (runIdRef.current === runId) setLastCheckedAt(Date.now());
  }, []);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void runChecks();
  }, [runChecks]);

  const checking = Object.values(health).some((state) => state.status === 'loading');

  return (
    <SettingsCard
      icon={<Activity className="h-5 w-5" aria-hidden="true" />}
      title="Connexions & API"
      description="Testez la disponibilité des services utilisés par TennoAtlas : WarframeStatus, Warframe Market et WFCD."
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
                    <code className="rounded-md bg-white/[0.045] px-1.5 py-0.5 font-mono text-[10px] leading-none text-slate-400">
                      {service.endpoint}
                    </code>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{state.detail || service.description}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                {state.status === 'ok' && typeof state.latencyMs === 'number' && (
                  <span className="font-mono text-[10px] text-slate-400">{state.latencyMs} ms</span>
                )}
                <Badge tone={display.tone} dot={state.status === 'ok'}>
                  {display.label}
                </Badge>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>
          {lastCheckedAt
            ? `Dernière vérification : ${formatTime(new Date(lastCheckedAt).toISOString())}`
            : checking
              ? 'Vérification des services en cours…'
              : 'Aucune vérification effectuée.'}
        </span>
      </div>
    </SettingsCard>
  );
}
