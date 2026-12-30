import { describe, expect, it } from 'vitest';
import type { MarketOrder, MarketStats, MarketTopOrders } from '@/lib/types';
import {
  AUTO_MAX_VISIBLE_ORDERS,
  buildAutoOffer,
  collectAutoActions,
  rankAutoOffers,
  summarizeAutoActions,
  type AutoActionKind,
  type AutoOfferCandidate,
  type AutoPlanAction,
  type AutoSide,
  type AutoTraderItemInput,
} from '@/features/market/trading/autoTraderModel';

function makeOrder(
  overrides: Partial<MarketOrder> & Pick<MarketOrder, 'id' | 'type' | 'platinum'>,
): MarketOrder {
  return { quantity: 1, visible: true, ...overrides };
}

function topWith(
  sellPrices: Array<[string, number]>,
  buyPrices: Array<[string, number]>,
): MarketTopOrders {
  return {
    sell: sellPrices.map(([id, platinum]) =>
      makeOrder({ id, type: 'sell', platinum, user: { ingameName: id } }),
    ),
    buy: buyPrices.map(([id, platinum]) =>
      makeOrder({ id, type: 'buy', platinum, user: { ingameName: id } }),
    ),
  };
}

function stats48(
  points: Array<{ datetime: string; median: number; volume: number; mod_rank?: number }>,
): MarketStats {
  return { statistics_closed: { '48hours': points } };
}

function makeItem(overrides: Partial<AutoTraderItemInput> = {}): AutoTraderItemInput {
  return { itemId: 'item-1', slug: 'ash-prime-set', name: 'Ash Prime Set', ...overrides };
}

const BASE_STATS = stats48([
  { datetime: '2026-12-27T10:00:00Z', median: 44, volume: 12 },
  { datetime: '2026-12-27T11:00:00Z', median: 44, volume: 8 },
]);

function planAction(
  itemId: string,
  side: AutoSide,
  kind: AutoActionKind,
  overrides: Partial<AutoPlanAction> = {},
): AutoPlanAction {
  return {
    key: `${itemId}:${side}`,
    itemId,
    slug: itemId,
    name: itemId,
    side,
    kind,
    price: 10,
    currentPrice: kind === 'update' || kind === 'unchanged' ? 9 : null,
    orderId: kind === 'update' || kind === 'unchanged' ? `order-${itemId}-${side}` : null,
    quantity: 1,
    ...overrides,
  };
}

function candidateRow(
  key: string,
  options: {
    name?: string;
    roiPercent?: number | null;
    marginPlatinum?: number;
    score?: number;
    buyKind?: AutoActionKind;
    sellKind?: AutoActionKind;
  } = {},
): AutoOfferCandidate {
  const buyKind = options.buyKind ?? 'create';
  const sellKind = options.sellKind ?? 'create';
  const buy = planAction(key, 'buy', buyKind);
  const sell = planAction(key, 'sell', sellKind);
  const marginPlatinum = options.marginPlatinum ?? 2;
  return {
    key,
    itemId: key,
    slug: key,
    name: options.name ?? key,
    buyPrice: 10,
    sellPrice: 10 + marginPlatinum,
    marginPlatinum,
    roiPercent: options.roiPercent === undefined ? 20 : options.roiPercent,
    median48h: null,
    volume48h: 10,
    bestAsk: null,
    bestBid: null,
    score: options.score ?? 50,
    verdict: 'moyen',
    actions: { buy, sell },
    actionable:
      buyKind === 'create' ||
      buyKind === 'update' ||
      sellKind === 'create' ||
      sellKind === 'update',
  };
}

describe('buildAutoOffer', () => {
  it('construit un candidat positif avec cibles, marge, ROI et créations', () => {
    const candidate = buildAutoOffer({
      item: makeItem(),
      top: topWith([['s1', 45], ['s2', 50]], [['b1', 40], ['b2', 35]]),
      stats: BASE_STATS,
      ownOrders: [],
    });

    expect(candidate).not.toBeNull();
    const row = candidate!;
    expect(row.key).toBe('item-1#any');
    expect(row.buyPrice).toBe(41);
    expect(row.sellPrice).toBe(44);
    expect(row.marginPlatinum).toBe(3);
    expect(row.roiPercent).toBeCloseTo(7.32, 2);
    expect(row.median48h).toBe(44);
    expect(row.volume48h).toBe(20);
    expect(row.bestAsk).toBe(45);
    expect(row.bestBid).toBe(40);
    expect(row.score).toBe(45);
    expect(row.verdict).toBe('moyen');
    expect(row.actionable).toBe(true);
    expect(row.actions.buy).toEqual({
      key: 'item-1:buy',
      itemId: 'item-1',
      slug: 'ash-prime-set',
      name: 'Ash Prime Set',
      side: 'buy',
      kind: 'create',
      price: 41,
      currentPrice: null,
      orderId: null,
      quantity: 1,
    });
    expect(row.actions.sell).toEqual({
      key: 'item-1:sell',
      itemId: 'item-1',
      slug: 'ash-prime-set',
      name: 'Ash Prime Set',
      side: 'sell',
      kind: 'create',
      price: 44,
      currentPrice: null,
      orderId: null,
      quantity: 1,
    });
    expect(row.actions.buy.rank).toBeUndefined();
    expect(row.actions.sell.bulkTradable).toBeUndefined();
  });

  it('filtre la médiane 48 h et le volume sur le rang du mod', () => {
    const candidate = buildAutoOffer({
      item: makeItem({ rank: 10, bulkTradable: true }),
      top: topWith([['s1', 96]], [['b1', 88]]),
      stats: stats48([
        { datetime: '2026-12-27T09:00:00Z', median: 30, volume: 100, mod_rank: 0 },
        { datetime: '2026-12-27T10:00:00Z', median: 92, volume: 2, mod_rank: 10 },
        { datetime: '2026-12-27T11:00:00Z', median: 92, volume: 5, mod_rank: 10 },
        { datetime: '2026-12-27T12:00:00Z', median: 500, volume: 50 },
      ]),
    });

    expect(candidate).not.toBeNull();
    const row = candidate!;
    expect(row.key).toBe('item-1#10');
    expect(row.rank).toBe(10);
    expect(row.bulkTradable).toBe(true);
    expect(row.median48h).toBe(92);
    expect(row.volume48h).toBe(7);
    expect(row.buyPrice).toBe(89);
    expect(row.sellPrice).toBe(92);
    expect(row.marginPlatinum).toBe(3);
    expect(row.roiPercent).toBeCloseTo(3.37, 2);
    expect(row.score).toBe(33);
    expect(row.verdict).toBe('faible');
    expect(row.actions.buy.rank).toBe(10);
    expect(row.actions.sell.rank).toBe(10);
    expect(row.actions.buy.bulkTradable).toBe(true);
    expect(row.actions.sell.bulkTradable).toBe(true);
  });

  it('tolère des statistiques absentes et borne les prix à 900 000 platinium', () => {
    const withoutStats = buildAutoOffer({
      item: makeItem(),
      top: topWith([['s1', 45]], [['b1', 40]]),
      stats: null,
    });
    expect(withoutStats).not.toBeNull();
    expect(withoutStats?.median48h).toBeNull();
    expect(withoutStats?.volume48h).toBe(0);
    expect(withoutStats?.buyPrice).toBe(41);
    expect(withoutStats?.sellPrice).toBe(44);

    const clamped = buildAutoOffer({
      item: makeItem(),
      top: topWith([['s1', 1_200_000]], [['b1', 100]]),
      stats: null,
    });
    expect(clamped).not.toBeNull();
    expect(clamped?.buyPrice).toBe(101);
    expect(clamped?.sellPrice).toBe(900_000);
    expect(clamped?.marginPlatinum).toBe(899_899);
  });

  it('exclut les propres ordres des prix concurrents, par identifiant et par pseudo', () => {
    const top = topWith(
      [['own-id', 30], ['s-other', 45], ['own-name', 32]],
      [['own-id-buy', 48], ['b-other', 40], ['own-name-buy', 47]],
    );
    top.sell[0].user = { ingameName: 'AutreNom' };
    top.sell[2].user = { ingameName: '  tennoTest ' };
    top.buy[0].user = { ingameName: 'AutreNom' };
    top.buy[2].user = { ingameName: 'TENNOTEST' };

    const candidate = buildAutoOffer({
      item: makeItem(),
      top,
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({ id: 'own-id', itemId: 'item-1', type: 'sell', platinum: 30 }),
        makeOrder({ id: 'own-id-buy', itemId: 'item-1', type: 'buy', platinum: 48 }),
      ],
      ownName: ' tennoTest ',
    });

    expect(candidate).not.toBeNull();
    expect(candidate?.bestAsk).toBe(45);
    expect(candidate?.bestBid).toBe(40);
    expect(candidate?.buyPrice).toBe(41);
    expect(candidate?.sellPrice).toBe(44);
    // Les propres annonces restent suivies pour la mise à jour, sans fausser la concurrence.
    expect(candidate?.actions.buy).toMatchObject({ kind: 'update', orderId: 'own-id-buy', currentPrice: 48 });
    expect(candidate?.actions.sell).toMatchObject({ kind: 'update', orderId: 'own-id', currentPrice: 30 });
  });

  it('retourne null sans acheteur concurrent, sans cible de vente ou sans marge', () => {
    expect(
      buildAutoOffer({
        item: makeItem(),
        top: topWith([['s1', 45]], []),
        stats: BASE_STATS,
      }),
    ).toBeNull();

    expect(
      buildAutoOffer({
        item: makeItem(),
        top: topWith([['s1', 45]], [['b1', 40]]),
        stats: BASE_STATS,
        ownOrders: [makeOrder({ id: 'b1', itemId: 'item-1', type: 'buy', platinum: 40 })],
        ownName: 'Moi',
      }),
    ).toBeNull();

    // Vendeur à 41 : acheteur cible 41, vendeur cible 40 → marge nulle ou négative.
    expect(
      buildAutoOffer({
        item: makeItem(),
        top: topWith([['s1', 41]], [['b1', 40]]),
        stats: null,
      }),
    ).toBeNull();
    // Vendeur à 42 : acheteur cible 41, vendeur cible 41 → marge nulle.
    expect(
      buildAutoOffer({
        item: makeItem(),
        top: topWith([['s1', 42]], [['b1', 40]]),
        stats: null,
      }),
    ).toBeNull();
    // Aucune offre de vente et aucune médiane : pas de cible de revente.
    expect(
      buildAutoOffer({
        item: makeItem(),
        top: topWith([], [['b1', 40]]),
        stats: null,
      }),
    ).toBeNull();
  });

  it('crée, met à jour ou laisse inchangée chaque annonce selon le prix cible', () => {
    const top = topWith([['s1', 45], ['s2', 50]], [['b1', 40]]);
    const updated = buildAutoOffer({
      item: makeItem(),
      top,
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({ id: 'own-buy', itemId: 'item-1', type: 'buy', platinum: 39, quantity: 2 }),
        makeOrder({ id: 'own-sell', itemId: 'item-1', type: 'sell', platinum: 44, quantity: 1 }),
        makeOrder({ id: 'other-item', itemId: 'item-2', type: 'sell', platinum: 10 }),
      ],
    });

    expect(updated?.actions.buy).toMatchObject({
      kind: 'update',
      orderId: 'own-buy',
      currentPrice: 39,
      price: 41,
      quantity: 2,
    });
    expect(updated?.actions.sell).toMatchObject({
      kind: 'unchanged',
      orderId: 'own-sell',
      currentPrice: 44,
      price: 44,
      quantity: 1,
    });
    expect(updated?.actionable).toBe(true);

    const unchanged = buildAutoOffer({
      item: makeItem(),
      top,
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({ id: 'own-buy', itemId: 'item-1', type: 'buy', platinum: 41, quantity: 1 }),
        makeOrder({ id: 'own-sell', itemId: 'item-1', type: 'sell', platinum: 44, quantity: 1 }),
      ],
    });
    expect(unchanged?.actions.buy.kind).toBe('unchanged');
    expect(unchanged?.actions.sell.kind).toBe('unchanged');
    expect(unchanged?.actionable).toBe(false);
  });

  it('respecte le plafond de 3 annonces visibles par objet, tous rangs confondus', () => {
    const item = makeItem({ rank: 10 });
    const top = topWith([['s1', 96]], [['b1', 88]]);
    const stats = stats48([
      { datetime: '2026-12-27T10:00:00Z', median: 92, volume: 4, mod_rank: 10 },
    ]);

    // Deux annonces visibles à d'autres rangs : un seul slot reste pour deux créations.
    const oneSlot = buildAutoOffer({
      item,
      top,
      stats,
      ownOrders: [
        makeOrder({ id: 'r0-buy', itemId: 'item-1', type: 'buy', platinum: 30, rank: 0 }),
        makeOrder({ id: 'r5-sell', itemId: 'item-1', type: 'sell', platinum: 50, rank: 5 }),
      ],
    });
    expect(oneSlot?.buyPrice).toBe(89);
    expect(oneSlot?.sellPrice).toBe(92);
    expect(oneSlot?.actions.buy).toMatchObject({ kind: 'create', price: 89, rank: 10 });
    expect(oneSlot?.actions.sell).toMatchObject({
      kind: 'blocked',
      blockedReason: 'limit',
      price: 92,
      currentPrice: null,
      orderId: null,
    });
    expect(oneSlot?.actionable).toBe(true);

    // Trois annonces visibles : plus aucune création possible.
    const full = buildAutoOffer({
      item,
      top,
      stats,
      ownOrders: [
        makeOrder({ id: 'v1', itemId: 'item-1', type: 'buy', platinum: 30, rank: 0 }),
        makeOrder({ id: 'v2', itemId: 'item-1', type: 'sell', platinum: 50, rank: 5 }),
        makeOrder({ id: 'v3', itemId: 'item-1', type: 'sell', platinum: 60, rank: 7 }),
      ],
    });
    expect(full?.actions.buy).toMatchObject({
      kind: 'blocked',
      blockedReason: 'limit',
      currentPrice: null,
    });
    expect(full?.actions.sell).toMatchObject({
      kind: 'blocked',
      blockedReason: 'limit',
      currentPrice: null,
    });
    expect(full?.actionable).toBe(false);

    // Au plafond, une annonce existante au bon rang reste modifiable.
    const updateAtCap = buildAutoOffer({
      item,
      top,
      stats,
      ownOrders: [
        makeOrder({ id: 'v1', itemId: 'item-1', type: 'buy', platinum: 30, rank: 0 }),
        makeOrder({ id: 'v2', itemId: 'item-1', type: 'sell', platinum: 50, rank: 5 }),
        makeOrder({ id: 'rank10-buy', itemId: 'item-1', type: 'buy', platinum: 85, rank: 10 }),
      ],
    });
    expect(updateAtCap?.actions.buy).toMatchObject({
      kind: 'update',
      orderId: 'rank10-buy',
      currentPrice: 85,
      price: 89,
    });
    expect(updateAtCap?.actions.sell).toMatchObject({ kind: 'blocked', blockedReason: 'limit' });
  });

  it('bloque une annonce masquée sans la réactiver ni la modifier', () => {
    const top = topWith([['s1', 45]], [['b1', 40]]);

    const withVisibleSell = buildAutoOffer({
      item: makeItem(),
      top,
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({
          id: 'hidden-buy',
          itemId: 'item-1',
          type: 'buy',
          platinum: 39,
          quantity: 3,
          visible: false,
        }),
        makeOrder({ id: 'visible-sell', itemId: 'item-1', type: 'sell', platinum: 44, quantity: 1 }),
      ],
    });
    expect(withVisibleSell?.actions.buy).toMatchObject({
      kind: 'blocked',
      blockedReason: 'hidden',
      orderId: 'hidden-buy',
      currentPrice: 39,
      quantity: 3,
      price: 41,
    });
    expect(withVisibleSell?.actions.sell).toMatchObject({
      kind: 'unchanged',
      orderId: 'visible-sell',
      price: 44,
    });
    expect(withVisibleSell?.actionable).toBe(false);

    // Une annonce masquée ne consomme pas de slot visible : le côté vente peut être créé.
    const createSell = buildAutoOffer({
      item: makeItem(),
      top,
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({
          id: 'hidden-buy',
          itemId: 'item-1',
          type: 'buy',
          platinum: 39,
          visible: false,
        }),
      ],
    });
    expect(createSell?.actions.buy).toMatchObject({ kind: 'blocked', blockedReason: 'hidden' });
    expect(createSell?.actions.sell).toMatchObject({ kind: 'create', price: 44, quantity: 1 });
    expect(createSell?.actionable).toBe(true);

    // Une annonce visible du même côté est prioritaire sur une annonce masquée.
    const visibleWins = buildAutoOffer({
      item: makeItem(),
      top,
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({
          id: 'hidden-buy',
          itemId: 'item-1',
          type: 'buy',
          platinum: 39,
          visible: false,
        }),
        makeOrder({ id: 'visible-buy', itemId: 'item-1', type: 'buy', platinum: 38, visible: true }),
      ],
    });
    expect(visibleWins?.actions.buy).toMatchObject({
      kind: 'update',
      orderId: 'visible-buy',
      currentPrice: 38,
      price: 41,
    });
    expect(visibleWins?.actions.sell).toMatchObject({ kind: 'create', price: 44 });
  });

  it('ne touche jamais aux annonces d’un autre rang', () => {
    const rankedItem = makeItem({ rank: 10 });
    const rankedTop = topWith([['s1', 96]], [['b1', 88]]);
    const rankedStats = stats48([
      { datetime: '2026-12-27T10:00:00Z', median: 92, volume: 4, mod_rank: 10 },
    ]);

    const ranked = buildAutoOffer({
      item: rankedItem,
      top: rankedTop,
      stats: rankedStats,
      ownOrders: [
        makeOrder({ id: 'rank0-sell', itemId: 'item-1', type: 'sell', platinum: 44, rank: 0 }),
        makeOrder({ id: 'rank0-buy', itemId: 'item-1', type: 'buy', platinum: 41, rank: 0 }),
        makeOrder({ id: 'rank10-sell', itemId: 'item-1', type: 'sell', platinum: 90, rank: 10 }),
      ],
    });
    expect(ranked?.actions.buy).toMatchObject({
      kind: 'blocked',
      blockedReason: 'limit',
      orderId: null,
      currentPrice: null,
    });
    expect(ranked?.actions.sell).toMatchObject({
      kind: 'update',
      orderId: 'rank10-sell',
      currentPrice: 90,
      price: 92,
      rank: 10,
    });

    const unranked = buildAutoOffer({
      item: makeItem(),
      top: topWith([['s1', 45]], [['b1', 40]]),
      stats: BASE_STATS,
      ownOrders: [
        makeOrder({
          id: 'rank5-buy',
          itemId: 'item-1',
          type: 'buy',
          platinum: 41,
          rank: 5,
          visible: true,
        }),
        makeOrder({ id: 'unranked-buy', itemId: 'item-1', type: 'buy', platinum: 40, visible: true }),
      ],
    });
    // L'annonce rang 5 n'est ni prise pour l'objet sans rang ni modifiée ; celle sans rang est mise à jour.
    expect(unranked?.actions.buy).toMatchObject({
      kind: 'update',
      orderId: 'unranked-buy',
      currentPrice: 40,
      price: 41,
    });
    expect(unranked?.actions.buy.rank).toBeUndefined();
    expect(unranked?.actions.sell).toMatchObject({ kind: 'create', price: 44 });
  });
});

describe('classement et sélection des opportunités', () => {
  it('trie par marge (ROI), profit ou score sans muter les lignes', () => {
    const rows = [
      candidateRow('a', { name: 'A', roiPercent: 20, marginPlatinum: 10, score: 50 }),
      candidateRow('b', { name: 'B', roiPercent: null, marginPlatinum: 50, score: 80 }),
      candidateRow('c', { name: 'C', roiPercent: 20, marginPlatinum: 30, score: 40 }),
      candidateRow('d', { name: 'D', roiPercent: 10, marginPlatinum: 100, score: 90 }),
    ];

    expect(rankAutoOffers(rows).map((row) => row.key)).toEqual(['c', 'a', 'd', 'b']);
    expect(rankAutoOffers(rows, 'margin').map((row) => row.key)).toEqual(['c', 'a', 'd', 'b']);
    expect(rankAutoOffers(rows, 'profit').map((row) => row.key)).toEqual(['d', 'b', 'c', 'a']);
    expect(rankAutoOffers(rows, 'score').map((row) => row.key)).toEqual(['d', 'b', 'a', 'c']);
    expect(rows.map((row) => row.key)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('garde l’ordre reçu pour les égalités', () => {
    const first = candidateRow('z', { name: 'Z', roiPercent: 15, marginPlatinum: 5, score: 60 });
    const second = candidateRow('a', { name: 'A', roiPercent: 15, marginPlatinum: 5, score: 60 });

    expect(rankAutoOffers([first, second], 'margin').map((row) => row.key)).toEqual(['z', 'a']);
    expect(rankAutoOffers([second, first], 'profit').map((row) => row.key)).toEqual(['a', 'z']);
    expect(rankAutoOffers([first, second], 'score').map((row) => row.key)).toEqual(['z', 'a']);
  });

  it('collecte les actions à envoyer selon la sélection et le côté choisi', () => {
    const r1 = candidateRow('r1', { buyKind: 'create', sellKind: 'update' });
    const r2 = candidateRow('r2', { buyKind: 'unchanged', sellKind: 'blocked' });
    const r3 = candidateRow('r3', { buyKind: 'create', sellKind: 'create' });
    const rows = [r1, r2, r3];
    const selection = new Set(['r1', 'r3']);

    expect(collectAutoActions(rows, selection, 'both').map((action) => action.key)).toEqual([
      'r1:buy',
      'r1:sell',
      'r3:buy',
      'r3:sell',
    ]);
    expect(collectAutoActions(rows, selection, 'buy').map((action) => action.key)).toEqual([
      'r1:buy',
      'r3:buy',
    ]);
    expect(collectAutoActions(rows, selection, 'sell').map((action) => action.key)).toEqual([
      'r1:sell',
      'r3:sell',
    ]);
    // r2 est sélectionné mais n'a que des actions inchangée/bloquée : rien à envoyer.
    expect(
      collectAutoActions(rows, new Set(['r1', 'r2', 'r3']), 'both').map((action) => action.key),
    ).toEqual(['r1:buy', 'r1:sell', 'r3:buy', 'r3:sell']);
    expect(collectAutoActions(rows, new Set(), 'both')).toEqual([]);
  });

  it('résume les créations et modifications, sans compter inchangées ni bloquées', () => {
    const r1 = candidateRow('r1', { buyKind: 'create', sellKind: 'update' });
    const r2 = candidateRow('r2', { buyKind: 'unchanged', sellKind: 'blocked' });
    const r3 = candidateRow('r3', { buyKind: 'create', sellKind: 'create' });

    expect(summarizeAutoActions([r1.actions.buy, r1.actions.sell, r3.actions.buy])).toEqual({
      creates: 2,
      updates: 1,
      total: 3,
    });
    expect(
      summarizeAutoActions([r1.actions.buy, r1.actions.sell, r3.actions.buy, r2.actions.buy, r2.actions.sell]),
    ).toEqual({ creates: 2, updates: 1, total: 3 });
    expect(summarizeAutoActions([])).toEqual({ creates: 0, updates: 0, total: 0 });
  });

  it('expose la limite de trois annonces visibles par objet', () => {
    expect(AUTO_MAX_VISIBLE_ORDERS).toBe(3);
  });
});
