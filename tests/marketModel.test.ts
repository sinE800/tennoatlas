import { describe, expect, it } from 'vitest';
import {
  buildBuyWhisper,
  buildSellWhisper,
  getMaxRank,
  marketHeaders,
  marketItemKind,
  marketItemUrl,
  rarityLabel,
  sanitizeItemName,
  summarizeMarketStats,
  summarizeSpread,
} from '@/features/market/marketApi';
import type { MarketItem, MarketOrder, MarketStats, MarketTopOrders } from '@/lib/types';

function order(platinum: number, quantity = 1): MarketOrder {
  return { id: `o-${platinum}-${quantity}`, type: 'sell', platinum, quantity };
}

const TOP: MarketTopOrders = {
  sell: [order(45), order(50)],
  buy: [order(40), order(35)],
};

const STATS: MarketStats = {
  statistics_closed: {
    '48hours': [
      { datetime: '2026-12-26T21:00:00Z', median: 44, avg_price: 43.5, volume: 10, min_price: 40, max_price: 46 },
      { datetime: '2026-12-26T19:00:00Z', median: 42, avg_price: 41, volume: 5, min_price: 38, max_price: 45 },
      { datetime: '2026-12-26T20:00:00Z', avg_price: 42.5, wa_price: 43, volume: 3, min_price: 39, max_price: 44 },
      { datetime: 'date-invalide', median: 999, volume: 1 },
      { datetime: '2026-12-26T22:00:00Z', median: 0, volume: 2 },
    ],
  },
};

describe('modèle du marché', () => {
  it('résume le meilleur achat, la meilleure vente et l’écart', () => {
    expect(summarizeSpread(TOP)).toEqual({ bestSell: 45, bestBuy: 40, spread: 5, spreadPercent: (5 / 45) * 100 });
    expect(summarizeSpread({ sell: [order(20)], buy: [] })).toEqual({ bestSell: 20, bestBuy: null, spread: null, spreadPercent: null });
    expect(summarizeSpread(null)).toEqual({ bestSell: null, bestBuy: null, spread: null, spreadPercent: null });
    const free = summarizeSpread({ sell: [order(0)], buy: [order(0)] });
    expect(free.spread).toBe(0);
    expect(free.spreadPercent).toBeNull();
  });

  it('résume les statistiques 48 h en ignorant les points invalides', () => {
    const summary = summarizeMarketStats(STATS);
    expect(summary.points.map((point) => point.price)).toEqual([42, 43, 44]);
    expect(summary.median).toBe(44);
    expect(summary.average).toBe(42.5);
    expect(summary.volume).toBe(21);
    expect(summary.min).toBe(38);
    expect(summary.max).toBe(46);
    const empty = summarizeMarketStats(null);
    expect(empty).toEqual({ points: [], median: null, average: null, volume: 0, min: null, max: null });
  });

  it('filtre les statistiques 48 h sur le rang d’un mod ou d’un arcane', () => {
    const ranked: MarketStats = {
      statistics_closed: {
        '48hours': [
          { datetime: '2026-12-26T19:00:00Z', median: 34, volume: 4, min_price: 30, max_price: 37, mod_rank: 0 },
          { datetime: '2026-12-26T20:00:00Z', median: 92, volume: 2, min_price: 90, max_price: 100, mod_rank: 10 },
          { datetime: '2026-12-26T21:00:00Z', median: 36, volume: 5, min_price: 24, max_price: 37, mod_rank: 0 },
          { datetime: '2026-12-26T21:00:00Z', median: 500, volume: 1 },
        ],
      },
    };
    const rank0 = summarizeMarketStats(ranked, 0);
    expect(rank0.points.map((point) => point.price)).toEqual([34, 36]);
    expect(rank0.median).toBe(36);
    expect(rank0.volume).toBe(9);
    expect(rank0.min).toBe(24);
    expect(rank0.max).toBe(37);
    expect(rank0.average).toBeNull();
    const rank10 = summarizeMarketStats(ranked, 10);
    expect(rank10.points.map((point) => point.price)).toEqual([92]);
    expect(rank10.median).toBe(92);
    expect(rank10.volume).toBe(2);
    const missing = summarizeMarketStats(ranked, 5);
    expect(missing).toEqual({ points: [], median: null, average: null, volume: 0, min: null, max: null });
    // Sans rang demandé (objet sans rang), tous les points restent comptés.
    expect(summarizeMarketStats(ranked).points).toHaveLength(4);
    expect(summarizeMarketStats(ranked, null).points).toHaveLength(4);
  });

  it('nettoie les noms et construit les messages /w sans guillemets dangereux', () => {
    expect(sanitizeItemName('  Wisp "Prime"\n Set  ')).toBe('Wisp Prime Set');
    expect(buildBuyWhisper('PetalZephyrandYou', 'Wisp "Prime" - Set', 45)).toBe(
      '/w PetalZephyrandYou Hi! I want to buy: "Wisp Prime - Set" for 45 platinum. (warframe.market)',
    );
    expect(buildSellWhisper('Acheteur', 'Ash Prime - Set', 60)).toBe(
      '/w Acheteur Hi! I want to sell: "Ash Prime - Set" for 60 platinum. (warframe.market)',
    );
  });

  it('construit les URL, en-têtes et libellés d’objet', () => {
    expect(marketHeaders('fr')).toMatchObject({ Accept: 'application/json', Language: 'fr' });
    expect(marketItemUrl('ash_prime_set')).toBe('https://warframe.market/items/ash_prime_set');
    expect(marketItemUrl('objet spécial')).toBe('https://warframe.market/items/objet%20sp%C3%A9cial');
    expect(rarityLabel('uncommon')).toBe('Peu commun');
    expect(rarityLabel('rare')).toBe('Rare');
    expect(rarityLabel('exotique')).toBe('Exotique');
    expect(rarityLabel(null)).toBeNull();
  });

  it('déduit le rang maximal et la catégorie principale', () => {
    expect(getMaxRank({ maxRank: 5 })).toBe(5);
    expect(getMaxRank({})).toBeUndefined();
    const item = (tags: string[]): MarketItem => ({ id: 'id', slug: 'slug', tags });
    expect(marketItemKind(item(['set', 'prime', 'warframe']))).toBe('Ensemble');
    expect(marketItemKind(item(['relic', 'lith']))).toBe('Relique');
    expect(marketItemKind(item(['mod', 'prime']))).toBe('Mod');
    expect(marketItemKind(item(['arcane_enhancement']))).toBe('Arcane');
    expect(marketItemKind(item(['weapon', 'primary']))).toBe('Arme');
    expect(marketItemKind(item(['warframe']))).toBe('Warframe');
    expect(marketItemKind(item(['ayatan_sculpture']))).toBe('Sculpture');
    expect(marketItemKind(item(['scene']))).toBe('Scène');
    expect(marketItemKind(item(['prime']))).toBe('Prime');
    expect(marketItemKind(item([]))).toBe('Objet');
    expect(marketItemKind(null)).toBe('Objet');
  });
});
