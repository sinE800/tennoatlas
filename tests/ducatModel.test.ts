import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DUCATS_PER_PLATINUM,
  DUCAT_EXCLUDED_TAGS,
  buildMarketPulse,
  convertDucats,
  evaluateDucatRatio,
  planDucatGoal,
  rankDucatDeals,
  type DucatCatalogLike,
} from '@/features/market/trading/ducatModel';
import type { MarketOrder } from '@/lib/types';

function makeOrder(overrides: Partial<MarketOrder> = {}): MarketOrder {
  return {
    id: 'order-1',
    type: 'sell',
    platinum: 10,
    quantity: 1,
    perTrade: 1,
    itemId: 'item-a',
    user: { ingameName: 'TennoVendeur' },
    updatedAt: '2026-12-27T10:00:00.000Z',
    ...overrides,
  };
}

function makeCatalogItem(overrides: Partial<DucatCatalogLike> = {}): DucatCatalogLike {
  return {
    id: 'item-a',
    slug: 'item_a_prime_part',
    ducats: 45,
    tags: ['prime', 'component'],
    ...overrides,
  };
}

describe('evaluateDucatRatio', () => {
  it('calcule les deux sens du ratio pour un prix raisonnable', () => {
    const result = evaluateDucatRatio({ ducats: 100, price: 10 });
    expect(result.valid).toBe(true);
    expect(result.ducatsPerPlatinum).toBe(10);
    expect(result.platinumPerDucat).toBe(0.1);
    expect(result.threshold).toBe(DEFAULT_DUCATS_PER_PLATINUM);
    expect(result.verdict).toBe('correct');
    expect(result.label).toBe('Correct');
    expect(result.advice).toContain('repère');
  });

  it('applique les paliers par défaut de 10 ducats par platine', () => {
    expect(evaluateDucatRatio({ ducats: 15, price: 1 }).verdict).toBe('excellent');
    expect(evaluateDucatRatio({ ducats: 150, price: 10 }).verdict).toBe('excellent');
    expect(evaluateDucatRatio({ ducats: 11.5, price: 1 }).verdict).toBe('bon');
    expect(evaluateDucatRatio({ ducats: 12, price: 1 }).verdict).toBe('bon');
    expect(evaluateDucatRatio({ ducats: 8, price: 1 }).verdict).toBe('correct');
    expect(evaluateDucatRatio({ ducats: 7.9, price: 1 }).verdict).toBe('faible');
    expect(evaluateDucatRatio({ ducats: 45, price: 10 }).verdict).toBe('faible');
    expect(evaluateDucatRatio({ ducats: 45, price: 10 }).label).toBe('Faible');
  });

  it('arrondit les ratios et signale les pièces peu chères', () => {
    const result = evaluateDucatRatio({ ducats: 45, price: 4 });
    expect(result.ducatsPerPlatinum).toBe(11.25);
    expect(result.platinumPerDucat).toBe(0.089);
    expect(result.verdict).toBe('correct');

    const cheap = evaluateDucatRatio({ ducats: 100, price: 6 });
    expect(cheap.ducatsPerPlatinum).toBe(16.67);
    expect(cheap.platinumPerDucat).toBe(0.06);
    expect(cheap.verdict).toBe('excellent');
    expect(cheap.advice).toContain('Baro Ki’Teer');
  });

  it('adapte les paliers à un seuil personnalisé', () => {
    const strict = evaluateDucatRatio({ ducats: 100, price: 10, threshold: 12 });
    expect(strict.threshold).toBe(12);
    expect(strict.verdict).toBe('correct');

    const relaxed = evaluateDucatRatio({ ducats: 100, price: 10, threshold: 8 });
    expect(relaxed.threshold).toBe(8);
    expect(relaxed.verdict).toBe('bon');

    const high = evaluateDucatRatio({ ducats: 100, price: 10, threshold: 6 });
    expect(high.verdict).toBe('excellent');
  });

  it('borne le seuil et utilise 10 par défaut s’il est invalide', () => {
    expect(evaluateDucatRatio({ ducats: 100, price: 10, threshold: 0 }).threshold).toBe(1);
    expect(evaluateDucatRatio({ ducats: 100, price: 10, threshold: -5 }).threshold).toBe(1);
    expect(evaluateDucatRatio({ ducats: 100, price: 10, threshold: 500 }).threshold).toBe(100);
    expect(evaluateDucatRatio({ ducats: 100, price: 10, threshold: Number.NaN }).threshold).toBe(10);
    expect(
      evaluateDucatRatio({ ducats: 100, price: 10, threshold: Number.POSITIVE_INFINITY }).threshold,
    ).toBe(10);
  });

  it('refuse les valeurs manquantes ou non positives', () => {
    for (const input of [
      { ducats: 0, price: 10 },
      { ducats: -5, price: 10 },
      { ducats: 45, price: 0 },
      { ducats: 45, price: -2 },
      { ducats: Number.NaN, price: 10 },
      { ducats: 45, price: Number.POSITIVE_INFINITY },
      { ducats: null, price: 10 },
      { ducats: 45, price: undefined },
    ]) {
      const result = evaluateDucatRatio(input);
      expect(result.valid).toBe(false);
      expect(result.verdict).toBe('incomplet');
      expect(result.label).toBe('Incomplet');
      expect(result.ducatsPerPlatinum).toBeNull();
      expect(result.platinumPerDucat).toBeNull();
      expect(result.advice).toBe('Renseignez des ducats et un prix en platine positifs.');
    }
  });
});

describe('convertDucats', () => {
  it('convertit des ducats en platine', () => {
    expect(convertDucats({ mode: 'ducats-to-platinum', amount: 350, rate: 10 })).toBe(35);
    expect(convertDucats({ mode: 'ducats-to-platinum', amount: 45, rate: 10 })).toBe(4.5);
    expect(convertDucats({ mode: 'ducats-to-platinum', amount: 100, rate: 12.5 })).toBe(8);
    expect(convertDucats({ mode: 'ducats-to-platinum', amount: 100, rate: 3 })).toBe(33.33);
    expect(convertDucats({ mode: 'ducats-to-platinum', amount: 0, rate: 10 })).toBe(0);
  });

  it('convertit du platine en ducats (arrondi à l’entier)', () => {
    expect(convertDucats({ mode: 'platinum-to-ducats', amount: 35, rate: 10 })).toBe(350);
    expect(convertDucats({ mode: 'platinum-to-ducats', amount: 4.5, rate: 10 })).toBe(45);
    expect(convertDucats({ mode: 'platinum-to-ducats', amount: 10, rate: 12.5 })).toBe(125);
    expect(convertDucats({ mode: 'platinum-to-ducats', amount: 1, rate: 3.3 })).toBe(3);
    expect(convertDucats({ mode: 'platinum-to-ducats', amount: 0, rate: 10 })).toBe(0);
  });

  it('refuse les montants ou taux invalides', () => {
    for (const input of [
      { mode: 'ducats-to-platinum' as const, amount: -1, rate: 10 },
      { mode: 'ducats-to-platinum' as const, amount: Number.NaN, rate: 10 },
      { mode: 'platinum-to-ducats' as const, amount: Number.POSITIVE_INFINITY, rate: 10 },
      { mode: 'ducats-to-platinum' as const, amount: 100, rate: 0 },
      { mode: 'platinum-to-ducats' as const, amount: 100, rate: -3 },
      { mode: 'platinum-to-ducats' as const, amount: 100, rate: Number.NaN },
    ]) {
      expect(convertDucats(input)).toBeNull();
    }
    expect(
      convertDucats({ mode: 'autre' as unknown as 'ducats-to-platinum', amount: 10, rate: 10 }),
    ).toBeNull();
  });
});

describe('planDucatGoal', () => {
  it('chiffre un objectif de mod Primé avec surplus', () => {
    const plan = planDucatGoal({ targetDucats: 350, pricePerPart: 5, ducatsPerPart: 45 });
    expect(plan.valid).toBe(true);
    expect(plan.partsNeeded).toBe(8);
    expect(plan.totalCost).toBe(40);
    expect(plan.effectiveDucats).toBe(360);
    expect(plan.leftoverDucats).toBe(10);
    expect(plan.ducatsPerPlatinum).toBe(9);
    expect(plan.advice).toBe(
      '8 pièces à 5 p : 360 ducats pour 40 p (10 ducats en surplus).',
    );
  });

  it('gère un objectif atteint exactement', () => {
    const plan = planDucatGoal({ targetDucats: 100, pricePerPart: 2, ducatsPerPart: 25 });
    expect(plan.partsNeeded).toBe(4);
    expect(plan.totalCost).toBe(8);
    expect(plan.effectiveDucats).toBe(100);
    expect(plan.leftoverDucats).toBe(0);
    expect(plan.ducatsPerPlatinum).toBe(12.5);
  });

  it('gère les petits objectifs et les grands paliers', () => {
    const small = planDucatGoal({ targetDucats: 20, pricePerPart: 1, ducatsPerPart: 15 });
    expect(small.partsNeeded).toBe(2);
    expect(small.totalCost).toBe(2);
    expect(small.effectiveDucats).toBe(30);
    expect(small.leftoverDucats).toBe(10);
    expect(small.ducatsPerPlatinum).toBe(15);
    expect(small.advice).toContain('2 pièces');

    const large = planDucatGoal({ targetDucats: 1000, pricePerPart: 9, ducatsPerPart: 100 });
    expect(large.partsNeeded).toBe(10);
    expect(large.totalCost).toBe(90);
    expect(large.effectiveDucats).toBe(1000);
    expect(large.leftoverDucats).toBe(0);
  });

  it('gère les prix décimaux', () => {
    const plan = planDucatGoal({ targetDucats: 100, pricePerPart: 4.5, ducatsPerPart: 45 });
    expect(plan.partsNeeded).toBe(3);
    expect(plan.totalCost).toBe(13.5);
    expect(plan.effectiveDucats).toBe(135);
    expect(plan.leftoverDucats).toBe(35);
    expect(plan.ducatsPerPlatinum).toBe(10);
  });

  it('refuse les paramètres invalides', () => {
    for (const input of [
      { targetDucats: 0, pricePerPart: 5, ducatsPerPart: 45 },
      { targetDucats: -10, pricePerPart: 5, ducatsPerPart: 45 },
      { targetDucats: 350, pricePerPart: 0, ducatsPerPart: 45 },
      { targetDucats: 350, pricePerPart: 5, ducatsPerPart: 0 },
      { targetDucats: 350, pricePerPart: Number.NaN, ducatsPerPart: 45 },
      { targetDucats: 350, pricePerPart: 5, ducatsPerPart: Number.POSITIVE_INFINITY },
    ]) {
      const plan = planDucatGoal(input);
      expect(plan.valid).toBe(false);
      expect(plan.partsNeeded).toBe(0);
      expect(plan.totalCost).toBe(0);
      expect(plan.ducatsPerPlatinum).toBeNull();
      expect(plan.advice).toBe('Renseignez un objectif, un prix et une valeur en ducats positifs.');
    }
  });
});

describe('rankDucatDeals', () => {
  const catalog: DucatCatalogLike[] = [
    makeCatalogItem({ id: 'a', slug: 'part_100', ducats: 100, tags: ['prime', 'component'] }),
    makeCatalogItem({ id: 'b', slug: 'part_45', ducats: 45, tags: ['prime', 'component'] }),
    makeCatalogItem({ id: 'c', slug: 'part_15', ducats: 15, tags: ['prime', 'component'] }),
  ];

  it('classe les ventes par ratio ducats/platine décroissant', () => {
    const deals = rankDucatDeals(
      [
        makeOrder({ id: 'o1', itemId: 'a', platinum: 10, quantity: 2 }),
        makeOrder({ id: 'o2', itemId: 'b', platinum: 4, quantity: 1, user: { ingameName: 'VendeurB' } }),
        makeOrder({ id: 'o3', itemId: 'c', platinum: 1, quantity: 3 }),
      ],
      catalog,
    );
    expect(deals.map((deal) => deal.slug)).toEqual(['part_15', 'part_45', 'part_100']);
    expect(deals[0]).toMatchObject({
      orderId: 'o3',
      itemId: 'c',
      slug: 'part_15',
      ducats: 15,
      platinum: 1,
      price: 1,
      perTrade: 1,
      ratio: 15,
      platinumPerDucat: 0.067,
      quantity: 3,
      seller: 'TennoVendeur',
      updatedAt: '2026-12-27T10:00:00.000Z',
    });
    expect(deals[1].ratio).toBe(11.25);
    expect(deals[1].seller).toBe('VendeurB');
    expect(deals[2].ratio).toBe(10);
    expect(deals[2].platinumPerDucat).toBe(0.1);
  });

  it('exclut les ensembles, reliques, mods, arcanes, skins et objets sans ducats', () => {
    expect(DUCAT_EXCLUDED_TAGS).toEqual([
      'set',
      'relic',
      'mod',
      'arcane_enhancement',
      'arcane_helmet',
      'skin',
    ]);
    const excludedCatalog: DucatCatalogLike[] = [
      makeCatalogItem({ id: 'set', slug: 'ash_prime_set', ducats: 100, tags: ['prime', 'set'] }),
      makeCatalogItem({ id: 'relic', slug: 'axi_a2_relic', ducats: 45, tags: ['relic'] }),
      makeCatalogItem({ id: 'mod', slug: 'primed_continuity', ducats: 100, tags: ['mod', 'prime'] }),
      makeCatalogItem({ id: 'arcane', slug: 'arcane_energize', ducats: 100, tags: ['arcane_enhancement'] }),
      makeCatalogItem({ id: 'helmet', slug: 'arcane_helmet_x', ducats: 100, tags: ['arcane_helmet'] }),
      makeCatalogItem({ id: 'skin', slug: 'skin_x', ducats: 100, tags: ['skin'] }),
      makeCatalogItem({ id: 'upper', slug: 'upper_set', ducats: 100, tags: ['PRIME', 'Set'] }),
      makeCatalogItem({ id: 'zero', slug: 'zero_ducats', ducats: 0, tags: ['prime', 'component'] }),
      makeCatalogItem({ id: 'null', slug: 'null_ducats', ducats: null, tags: ['prime', 'component'] }),
      makeCatalogItem({ id: 'none', slug: 'no_ducats', ducats: undefined, tags: ['prime', 'component'] }),
      makeCatalogItem({ id: 'ok', slug: 'ok_part', ducats: 45, tags: ['prime', 'component'] }),
    ];
    const orders = excludedCatalog.map((item, index) =>
      makeOrder({ id: `o-${index}`, itemId: item.id, platinum: 1, quantity: 1 }),
    );
    const deals = rankDucatDeals(orders, excludedCatalog);
    expect(deals).toHaveLength(1);
    expect(deals[0].slug).toBe('ok_part');
  });

  it('ignore les ordres d’achat, masqués, inconnus ou invalides', () => {
    const deals = rankDucatDeals(
      [
        makeOrder({ id: 'buy', type: 'buy', itemId: 'a', platinum: 5 }),
        makeOrder({ id: 'hidden', visible: false, itemId: 'a', platinum: 5 }),
        makeOrder({ id: 'unknown', itemId: 'inconnu', platinum: 5 }),
        makeOrder({ id: 'zero-price', itemId: 'a', platinum: 0 }),
        makeOrder({ id: 'bad-price', itemId: 'a', platinum: Number.NaN }),
        makeOrder({ id: 'zero-qty', itemId: 'a', platinum: 5, quantity: 0 }),
        makeOrder({ id: 'valid', itemId: 'a', platinum: 5, quantity: 1 }),
      ],
      catalog,
    );
    expect(deals).toHaveLength(1);
    expect(deals[0].orderId).toBe('valid');
  });

  it('calcule le ratio et le prix par unité pour un lot (perTrade)', () => {
    const deals = rankDucatDeals(
      [makeOrder({ id: 'lot', itemId: 'b', platinum: 15, perTrade: 3, quantity: 4 })],
      catalog,
    );
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({
      ducats: 45,
      platinum: 15,
      price: 5,
      perTrade: 3,
      ratio: 9,
      platinumPerDucat: 0.111,
      quantity: 4,
    });
  });

  it('borne perTrade entre 1 et 100', () => {
    const zero = rankDucatDeals(
      [makeOrder({ id: 'zero', itemId: 'b', platinum: 5, perTrade: 0 })],
      catalog,
    );
    expect(zero[0].perTrade).toBe(1);
    expect(zero[0].ratio).toBe(9);

    const huge = rankDucatDeals(
      [makeOrder({ id: 'huge', itemId: 'b', platinum: 5000, perTrade: 500 })],
      catalog,
    );
    expect(huge[0].perTrade).toBe(100);
    expect(huge[0].ratio).toBe(0.9);
    expect(huge[0].price).toBe(50);
  });

  it('déduplique par objet en gardant le meilleur ratio puis le prix le plus bas', () => {
    const samePrice = rankDucatDeals(
      [
        makeOrder({ id: 'petit', itemId: 'a', platinum: 10, quantity: 1 }),
        makeOrder({ id: 'gros', itemId: 'a', platinum: 10, quantity: 5 }),
      ],
      catalog,
    );
    expect(samePrice).toHaveLength(1);
    expect(samePrice[0].orderId).toBe('gros');

    const better = rankDucatDeals(
      [
        makeOrder({ id: 'cher', itemId: 'a', platinum: 12, quantity: 5 }),
        makeOrder({ id: 'moins-cher', itemId: 'a', platinum: 10, quantity: 1 }),
      ],
      catalog,
    );
    expect(better).toHaveLength(1);
    expect(better[0].orderId).toBe('moins-cher');
    expect(better[0].ratio).toBe(10);
  });

  it('applique minRatio et limit', () => {
    const orders = [
      makeOrder({ id: 'o1', itemId: 'a', platinum: 10 }),
      makeOrder({ id: 'o2', itemId: 'b', platinum: 4 }),
      makeOrder({ id: 'o3', itemId: 'c', platinum: 1 }),
    ];
    expect(rankDucatDeals(orders, catalog, { minRatio: 10.5 }).map((deal) => deal.slug)).toEqual([
      'part_15',
      'part_45',
    ]);
    expect(rankDucatDeals(orders, catalog, { limit: 2 })).toHaveLength(2);
    expect(rankDucatDeals(orders, catalog, { limit: 0 })).toHaveLength(1);
    expect(rankDucatDeals(orders, catalog, { limit: 999 })).toHaveLength(3);
  });

  it('trie par ratio puis ducats puis prix', () => {
    const sameRatioCatalog: DucatCatalogLike[] = [
      makeCatalogItem({ id: 'x', slug: 'x_part', ducats: 45 }),
      makeCatalogItem({ id: 'y', slug: 'y_part', ducats: 100 }),
      makeCatalogItem({ id: 'z', slug: 'z_part', ducats: 45 }),
    ];
    const deals = rankDucatDeals(
      [
        makeOrder({ id: 'ox', itemId: 'x', platinum: 4 }),
        makeOrder({ id: 'oy', itemId: 'y', platinum: Number.NaN }),
        makeOrder({ id: 'oz', itemId: 'z', platinum: 3 }),
      ],
      sameRatioCatalog,
    );
    // y est invalide (prix NaN) : z (15 d/p) passe avant x (11,25 d/p).
    expect(deals.map((deal) => deal.slug)).toEqual(['z_part', 'x_part']);

    const tie = rankDucatDeals(
      [
        makeOrder({ id: 'a1', itemId: 'a', platinum: 10 }), // 10 d/p, 100 ducats
        makeOrder({ id: 'b1', itemId: 'b', platinum: 4.5 }), // 10 d/p, 45 ducats
      ],
      catalog,
    );
    expect(tie.map((deal) => deal.slug)).toEqual(['part_100', 'part_45']);
  });

  it('laisse seller et updatedAt vides si absents', () => {
    const deals = rankDucatDeals(
      [
        makeOrder({
          id: 'anon',
          itemId: 'a',
          platinum: 10,
          user: { ingameName: '   ' },
          updatedAt: undefined,
          createdAt: '2026-12-27T09:00:00.000Z',
        }),
        makeOrder({ id: 'no-user', itemId: 'b', platinum: 4, user: undefined, updatedAt: undefined }),
      ],
      catalog,
    );
    const anon = deals.find((deal) => deal.orderId === 'anon');
    expect(anon?.seller).toBeUndefined();
    expect(anon?.updatedAt).toBe('2026-12-27T09:00:00.000Z');
    const noUser = deals.find((deal) => deal.orderId === 'no-user');
    expect(noUser?.seller).toBeUndefined();
    expect(noUser?.updatedAt).toBeUndefined();
  });

  it('retourne un tableau vide sans ordres ou sans catalogue', () => {
    expect(rankDucatDeals([], catalog)).toEqual([]);
    expect(rankDucatDeals(null, catalog)).toEqual([]);
    expect(rankDucatDeals([makeOrder()], [])).toEqual([]);
    expect(rankDucatDeals([makeOrder()], null)).toEqual([]);
  });

  it('ne modifie pas les tableaux reçus', () => {
    const orders = [
      makeOrder({ id: 'o1', itemId: 'c', platinum: 1 }),
      makeOrder({ id: 'o2', itemId: 'a', platinum: 10 }),
    ];
    const ordersSnapshot = JSON.stringify(orders);
    const catalogSnapshot = JSON.stringify(catalog);
    rankDucatDeals(orders, catalog);
    expect(JSON.stringify(orders)).toBe(ordersSnapshot);
    expect(JSON.stringify(catalog)).toBe(catalogSnapshot);
  });
});

describe('buildMarketPulse', () => {
  const catalog: DucatCatalogLike[] = [
    makeCatalogItem({ id: 'a', slug: 'part_a' }),
    makeCatalogItem({ id: 'b', slug: 'part_b' }),
    makeCatalogItem({ id: 'c', slug: 'part_c' }),
    makeCatalogItem({ id: 'd', slug: 'part_d' }),
  ];

  it('calcule la pression d’achat et le signal par objet', () => {
    const pulse = buildMarketPulse(
      [
        makeOrder({ id: 'b1', type: 'buy', itemId: 'a', platinum: 12, quantity: 5 }),
        makeOrder({ id: 'b2', type: 'buy', itemId: 'a', platinum: 10, quantity: 3 }),
        makeOrder({ id: 's1', type: 'sell', itemId: 'a', platinum: 15, quantity: 2 }),
        makeOrder({ id: 'b3', type: 'buy', itemId: 'b', platinum: 8, quantity: 1 }),
        makeOrder({ id: 's2', type: 'sell', itemId: 'b', platinum: 9, quantity: 3 }),
        makeOrder({ id: 'b4', type: 'buy', itemId: 'c', platinum: 5, quantity: 1 }),
        makeOrder({ id: 's3', type: 'sell', itemId: 'c', platinum: 6, quantity: 1 }),
      ],
      catalog,
    );
    expect(pulse.map((entry) => entry.slug)).toEqual(['part_a', 'part_c', 'part_b']);
    expect(pulse[0]).toEqual({
      itemId: 'a',
      slug: 'part_a',
      rank: null,
      buyOrders: 2,
      sellOrders: 1,
      buyQuantity: 8,
      sellQuantity: 2,
      bestBuy: 12,
      bestSell: 15,
      totalOrders: 3,
      pressure: 0.8,
      signal: 'demande',
    });
    expect(pulse[1]).toMatchObject({ pressure: 0.5, signal: 'equilibre' });
    expect(pulse[2]).toMatchObject({
      buyOrders: 1,
      sellOrders: 1,
      buyQuantity: 1,
      sellQuantity: 3,
      pressure: 0.25,
      signal: 'offre',
    });
  });

  it('applique les seuils exacts de 0,65 et 0,35', () => {
    const pulse = buildMarketPulse(
      [
        makeOrder({ id: 'd1', type: 'buy', itemId: 'a', platinum: 5, quantity: 13 }),
        makeOrder({ id: 'd2', type: 'sell', itemId: 'a', platinum: 6, quantity: 7 }),
        makeOrder({ id: 'o1', type: 'buy', itemId: 'b', platinum: 5, quantity: 7 }),
        makeOrder({ id: 'o2', type: 'sell', itemId: 'b', platinum: 6, quantity: 13 }),
        makeOrder({ id: 'e1', type: 'buy', itemId: 'c', platinum: 5, quantity: 13 }),
        makeOrder({ id: 'e2', type: 'sell', itemId: 'c', platinum: 6, quantity: 8 }),
      ],
      catalog,
    );
    const bySlug = new Map(pulse.map((entry) => [entry.slug, entry]));
    expect(bySlug.get('part_a')?.pressure).toBe(0.65);
    expect(bySlug.get('part_a')?.signal).toBe('demande');
    expect(bySlug.get('part_b')?.pressure).toBe(0.35);
    expect(bySlug.get('part_b')?.signal).toBe('offre');
    expect(bySlug.get('part_c')?.pressure).toBe(0.619);
    expect(bySlug.get('part_c')?.signal).toBe('equilibre');
  });

  it('exclut les objets sous minOrders et accepte minOrders à 1', () => {
    const orders = [
      makeOrder({ id: 'b1', type: 'buy', itemId: 'a', platinum: 12, quantity: 3 }),
      makeOrder({ id: 's1', type: 'sell', itemId: 'b', platinum: 15, quantity: 2 }),
      makeOrder({ id: 's2', type: 'sell', itemId: 'c', platinum: 16, quantity: 4 }),
    ];
    expect(buildMarketPulse(orders, catalog).map((entry) => entry.slug)).toEqual([]);
    const withSingle = buildMarketPulse(orders, catalog, { minOrders: 1 });
    expect(withSingle.map((entry) => entry.slug)).toEqual(['part_a', 'part_c', 'part_b']);
    expect(withSingle[0]).toMatchObject({ pressure: 1, signal: 'demande', bestSell: null });
    expect(withSingle[1]).toMatchObject({ pressure: 0, signal: 'offre', bestBuy: null });
    expect(withSingle[2]).toMatchObject({ pressure: 0, signal: 'offre', bestBuy: null });
  });

  it('calcule les meilleurs prix par unité avec perTrade', () => {
    const pulse = buildMarketPulse(
      [
        makeOrder({ id: 'b1', type: 'buy', itemId: 'a', platinum: 30, perTrade: 2, quantity: 1 }),
        makeOrder({ id: 'b2', type: 'buy', itemId: 'a', platinum: 12, perTrade: 1, quantity: 1 }),
        makeOrder({ id: 's1', type: 'sell', itemId: 'a', platinum: 20, perTrade: 2, quantity: 1 }),
        makeOrder({ id: 's2', type: 'sell', itemId: 'a', platinum: 14, perTrade: 1, quantity: 1 }),
      ],
      catalog,
    );
    expect(pulse).toHaveLength(1);
    expect(pulse[0].bestBuy).toBe(15);
    expect(pulse[0].bestSell).toBe(10);
    expect(pulse[0].pressure).toBe(0.5);
  });

  it('trie par pression, puis nombre d’ordres, puis quantités, puis slug', () => {
    const orders = [
      // part_a : pression 0.5, 2 ordres, 2 unités
      makeOrder({ id: 'a1', type: 'buy', itemId: 'a', platinum: 5, quantity: 1 }),
      makeOrder({ id: 'a2', type: 'sell', itemId: 'a', platinum: 6, quantity: 1 }),
      // part_b : pression 0.5, 4 ordres, 4 unités
      makeOrder({ id: 'b1', type: 'buy', itemId: 'b', platinum: 5, quantity: 1 }),
      makeOrder({ id: 'b2', type: 'buy', itemId: 'b', platinum: 5, quantity: 1 }),
      makeOrder({ id: 'b3', type: 'sell', itemId: 'b', platinum: 6, quantity: 1 }),
      makeOrder({ id: 'b4', type: 'sell', itemId: 'b', platinum: 6, quantity: 1 }),
      // part_c : pression 0.5, 2 ordres, 10 unités
      makeOrder({ id: 'c1', type: 'buy', itemId: 'c', platinum: 5, quantity: 5 }),
      makeOrder({ id: 'c2', type: 'sell', itemId: 'c', platinum: 6, quantity: 5 }),
      // part_d : pression 0.5, 2 ordres, 10 unités aussi mais slug après part_c
      makeOrder({ id: 'd1', type: 'buy', itemId: 'd', platinum: 5, quantity: 5 }),
      makeOrder({ id: 'd2', type: 'sell', itemId: 'd', platinum: 6, quantity: 5 }),
    ];
    const pulse = buildMarketPulse(orders, catalog);
    expect(pulse.map((entry) => entry.slug)).toEqual(['part_b', 'part_c', 'part_d', 'part_a']);
  });

  it('applique limit et ignore les ordres ou objets invalides', () => {
    const pulse = buildMarketPulse(
      [
        makeOrder({ id: 'hidden', type: 'buy', itemId: 'a', platinum: 5, quantity: 4, visible: false }),
        makeOrder({ id: 'unknown', type: 'buy', itemId: 'zzz', platinum: 5, quantity: 4 }),
        makeOrder({ id: 'zero', type: 'sell', itemId: 'a', platinum: 0, quantity: 4 }),
        makeOrder({ id: 'bad-qty', type: 'sell', itemId: 'a', platinum: 5, quantity: 0 }),
        makeOrder({ id: 'bad-type', type: 'autre' as 'sell', itemId: 'a', platinum: 5, quantity: 2 }),
        makeOrder({ id: 'ok1', type: 'buy', itemId: 'a', platinum: 5, quantity: 5 }),
        makeOrder({ id: 'ok2', type: 'sell', itemId: 'a', platinum: 6, quantity: 1 }),
        makeOrder({ id: 'ok3', type: 'buy', itemId: 'b', platinum: 5, quantity: 4 }),
        makeOrder({ id: 'ok4', type: 'sell', itemId: 'b', platinum: 6, quantity: 1 }),
      ],
      catalog,
      { limit: 1 },
    );
    expect(pulse).toHaveLength(1);
    expect(pulse[0].slug).toBe('part_a');
    expect(pulse[0].buyOrders).toBe(1);
    expect(pulse[0].sellOrders).toBe(1);
  });

  it('sépare les rangs d’un même mod et calcule une pression par rang', () => {
    const modCatalog: DucatCatalogLike[] = [
      makeCatalogItem({ id: 'm', slug: 'primed_continuity', ducats: null, tags: ['mod', 'legendary'] }),
    ];
    const pulse = buildMarketPulse(
      [
        makeOrder({ id: 'r0-b1', type: 'buy', itemId: 'm', platinum: 30, quantity: 2, rank: 0 }),
        makeOrder({ id: 'r0-b2', type: 'buy', itemId: 'm', platinum: 28, quantity: 1, rank: 0 }),
        makeOrder({ id: 'r0-s1', type: 'sell', itemId: 'm', platinum: 34, quantity: 6, rank: 0 }),
        makeOrder({ id: 'r10-b1', type: 'buy', itemId: 'm', platinum: 90, quantity: 1, rank: 10 }),
        makeOrder({ id: 'r10-s1', type: 'sell', itemId: 'm', platinum: 100, quantity: 3, rank: 10 }),
        makeOrder({ id: 'r10-s2', type: 'sell', itemId: 'm', platinum: 98, quantity: 2, rank: 10 }),
      ],
      modCatalog,
    );
    expect(pulse).toHaveLength(2);
    expect(pulse[0]).toEqual({
      itemId: 'm',
      slug: 'primed_continuity',
      rank: 0,
      buyOrders: 2,
      sellOrders: 1,
      buyQuantity: 3,
      sellQuantity: 6,
      bestBuy: 30,
      bestSell: 34,
      totalOrders: 3,
      pressure: 0.333,
      signal: 'offre',
    });
    expect(pulse[1]).toMatchObject({
      rank: 10,
      buyOrders: 1,
      sellOrders: 2,
      buyQuantity: 1,
      sellQuantity: 5,
      bestBuy: 90,
      bestSell: 98,
      totalOrders: 3,
      pressure: 0.167,
      signal: 'offre',
    });
  });

  it('ne mélange pas les ordres de rangs différents', () => {
    const modCatalog: DucatCatalogLike[] = [
      makeCatalogItem({ id: 'm', slug: 'serration', ducats: null, tags: ['mod'] }),
    ];
    // Un seul ordre par rang : sous minOrders (2), aucun groupe n’est retenu.
    expect(
      buildMarketPulse(
        [
          makeOrder({ id: 'a', type: 'buy', itemId: 'm', platinum: 5, quantity: 4, rank: 0 }),
          makeOrder({ id: 'b', type: 'sell', itemId: 'm', platinum: 30, quantity: 4, rank: 10 }),
        ],
        modCatalog,
      ),
    ).toEqual([]);
    const pulse = buildMarketPulse(
      [
        makeOrder({ id: 'a', type: 'buy', itemId: 'm', platinum: 5, quantity: 4, rank: 0 }),
        makeOrder({ id: 'b', type: 'buy', itemId: 'm', platinum: 6, quantity: 1, rank: 0 }),
        makeOrder({ id: 'c', type: 'sell', itemId: 'm', platinum: 30, quantity: 4, rank: 10 }),
        makeOrder({ id: 'd', type: 'sell', itemId: 'm', platinum: 28, quantity: 1, rank: 10 }),
      ],
      modCatalog,
    );
    expect(
      pulse.map((entry) => ({ rank: entry.rank, pressure: entry.pressure, signal: entry.signal })),
    ).toEqual([
      { rank: 0, pressure: 1, signal: 'demande' },
      { rank: 10, pressure: 0, signal: 'offre' },
    ]);
  });

  it('retourne un tableau vide sans ordres ou sans catalogue', () => {
    expect(buildMarketPulse([], catalog)).toEqual([]);
    expect(buildMarketPulse(null, catalog)).toEqual([]);
    expect(buildMarketPulse([makeOrder()], [])).toEqual([]);
    expect(buildMarketPulse([makeOrder()], null)).toEqual([]);
  });
});
