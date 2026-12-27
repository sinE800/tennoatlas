import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http';
import type { Cycle, Language, Platform, Worldstate } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';

const CYCLE_KEYS = ['earthCycle', 'cetusCycle', 'cambionCycle', 'zarimanCycle', 'vallisCycle', 'duviriCycle'] as const;

/**
 * Rafraîchit au plus tôt à la fin d'un cycle planétaire : le worldstate peut être mis en cache
 * jusqu'à ~2 min par l'API, ce qui laissait sinon les cartes bloquées sur « 0:00 ».
 */
function nextRefreshDelay(data: Worldstate | undefined, baseMs: number): number {
  if (!data) return baseMs;
  const now = Date.now();
  let delay = baseMs;
  for (const key of CYCLE_KEYS) {
    const cycle = data[key] as Cycle | undefined;
    const expiry = cycle?.expiry ? Date.parse(cycle.expiry) : Number.NaN;
    if (!Number.isFinite(expiry)) continue;
    const delta = expiry - now;
    if (delta > 0) delay = Math.min(delay, delta + 2500);
    else if (delta > -180_000) delay = Math.min(delay, 8000);
  }
  return Math.max(3000, delay);
}

export interface UseWorldstateResult {
  data: Worldstate | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
  lastUpdated: number;
  isStale: boolean;
}

export function worldstateUrl(platform: Platform, language: Language): string {
  return `https://api.warframestat.us/${platform}/?language=${encodeURIComponent(language)}`;
}

export function worldstateQueryKey(platform: Platform, language: Language) {
  return ['worldstate', platform, language] as const;
}

/**
 * Source unique du monde en direct : WarframeStatus (WFCD).
 * Le cache React Query est partagé par le tableau de bord, la page Monde, le rail et la superposition.
 */
export function useWorldstate(): UseWorldstateResult {
  const platform = useAppStore((state) => state.platform);
  const language = useAppStore((state) => state.language);
  const refreshSeconds = useAppStore((state) => state.refreshSeconds);

  const query = useQuery<Worldstate, Error>({
    queryKey: worldstateQueryKey(platform, language),
    queryFn: async () => {
      const payload = await apiFetch<unknown>(worldstateUrl(platform, language), { ttlSeconds: 45 });
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('Réponse inattendue du service WarframeStatus.');
      }
      return payload as Worldstate;
    },
    staleTime: 30_000,
    refetchInterval: (query) => nextRefreshDelay(query.state.data, Math.max(15, refreshSeconds) * 1000),
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
    retry: 1,
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error ?? null,
    refetch: () => {
      void query.refetch();
    },
    lastUpdated: query.dataUpdatedAt,
    isStale: query.isStale,
  };
}
