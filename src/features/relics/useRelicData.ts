import { useQuery } from '@tanstack/react-query';
import { apiFetch, unwrapV2 } from '@/lib/http';
import type { Language, MarketItem, RawRelicItem } from '@/lib/types';
import { MARKET_ITEMS_URL, RELIC_RAW_URL } from './relicModel';

/**
 * Tables de butin WFCD (~9 Mo) — chargées uniquement quand un inventaire est affiché.
 * Clé alignée sur le contrat d'équipe : ['relics','raw'].
 */
export function useRawRelics(enabled: boolean) {
  return useQuery<RawRelicItem[]>({
    queryKey: ['relics', 'raw'],
    queryFn: async () => {
      const data = await apiFetch<RawRelicItem[]>(RELIC_RAW_URL, { ttlSeconds: 86_400 });
      if (!Array.isArray(data)) throw new Error('La table des reliques WFCD est invalide.');
      return data;
    },
    enabled,
    staleTime: 24 * 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
    retry: 1,
  });
}

/**
 * Catalogue Warframe Market (noms localisés + ducats).
 * Même clé que l'espace Marché : ['market','items', language] → cache partagé.
 */
export function useRelicMarketItems(language: Language, enabled: boolean) {
  return useQuery<MarketItem[]>({
    queryKey: ['market', 'items', language],
    queryFn: async () => {
      const payload = await apiFetch<{ apiVersion?: string; data?: MarketItem[]; error?: unknown }>(MARKET_ITEMS_URL, {
        headers: { Language: language, Accept: 'application/json' },
        ttlSeconds: 3600,
      });
      const data = unwrapV2(payload);
      if (!Array.isArray(data)) throw new Error('Le catalogue Warframe Market est invalide.');
      return data;
    },
    enabled,
    staleTime: 60 * 60_000,
    gcTime: 2 * 60 * 60_000,
    retry: 1,
  });
}
