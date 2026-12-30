import { describe, expect, it, vi } from 'vitest';
import type { MarketCreateOrderInput, MarketOrder } from '@/lib/types';
import type { AutoPlanAction } from '@/features/market/trading/autoTraderModel';
import {
  AUTO_WRITE_DELAY_MS,
  runAutoPlan,
} from '@/features/market/trading/autoTraderRunner';

type UpdatePatch = Partial<Omit<MarketCreateOrderInput, 'itemId' | 'type'>>;

function makeAction(overrides: Partial<AutoPlanAction> = {}): AutoPlanAction {
  return {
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
    ...overrides,
  };
}

function creatingOrderMock() {
  return vi.fn(
    async (_token: string, input: MarketCreateOrderInput): Promise<MarketOrder> => ({
      id: `new-${input.itemId}-${input.type}`,
      type: input.type,
      platinum: input.platinum,
      quantity: input.quantity,
      itemId: input.itemId,
    }),
  );
}

function updatingOrderMock() {
  return vi.fn(async (_token: string, id: string, patch: UpdatePatch): Promise<MarketOrder> => ({
    id,
    type: 'sell',
    platinum: patch.platinum ?? 1,
    quantity: 1,
  }));
}

function sleepMock(onCall?: (ms: number, signal?: AbortSignal) => void) {
  return vi.fn(async (ms: number, signal?: AbortSignal) => {
    onCall?.(ms, signal);
  });
}

describe('runAutoPlan', () => {
  it('crée puis modifie les annonces une par une avec 700 ms entre chaque écriture', async () => {
    const log: string[] = [];
    const createOrder = vi.fn(
      async (_token: string, input: MarketCreateOrderInput): Promise<MarketOrder> => {
        log.push(`create:${input.type}`);
        return {
          id: `new-${input.type}`,
          type: input.type,
          platinum: input.platinum,
          quantity: input.quantity,
        };
      },
    );
    const updateOrder = vi.fn(
      async (_token: string, id: string, patch: UpdatePatch): Promise<MarketOrder> => {
        log.push(`update:${id}:${patch.platinum}`);
        return { id, type: 'sell', platinum: patch.platinum ?? 0, quantity: 1 };
      },
    );
    const sleep = vi.fn(async (ms: number, _signal?: AbortSignal) => {
      log.push(`sleep:${ms}`);
    });
    const progress = vi.fn();
    const actions = [
      makeAction({
        key: 'item-1:buy',
        itemId: 'item-1',
        side: 'buy',
        kind: 'create',
        price: 41,
        quantity: 1,
        rank: 10,
        bulkTradable: true,
      }),
      makeAction({
        key: 'item-2:sell',
        itemId: 'item-2',
        name: 'Wisp Prime Set',
        side: 'sell',
        kind: 'update',
        price: 44,
        currentPrice: 40,
        orderId: 'order-sell',
        quantity: 2,
      }),
      makeAction({
        key: 'item-3:sell',
        itemId: 'item-3',
        name: 'Nikana Prime Set',
        side: 'sell',
        kind: 'create',
        price: 60,
        quantity: 1,
      }),
    ];

    const result = await runAutoPlan({
      token: 'jeton-test',
      actions,
      createOrder,
      updateOrder,
      sleep,
      onProgress: progress,
    });

    expect(AUTO_WRITE_DELAY_MS).toBe(700);
    expect(result.stoppedReason).toBeNull();
    expect(result.completed).toBe(3);
    expect(result.failed).toBe(0);
    expect(result.skipped).toBe(0);
    expect(result.results.map((step) => step.status)).toEqual(['done', 'done', 'done']);

    expect(createOrder).toHaveBeenNthCalledWith(1, 'jeton-test', {
      itemId: 'item-1',
      type: 'buy',
      platinum: 41,
      quantity: 1,
      visible: true,
      rank: 10,
      perTrade: 1,
    });
    expect(updateOrder).toHaveBeenCalledWith('jeton-test', 'order-sell', { platinum: 44 });
    expect(createOrder).toHaveBeenNthCalledWith(2, 'jeton-test', {
      itemId: 'item-3',
      type: 'sell',
      platinum: 60,
      quantity: 1,
      visible: true,
      rank: undefined,
      perTrade: undefined,
    });

    expect(log).toEqual([
      'create:buy',
      'sleep:700',
      'update:order-sell:44',
      'sleep:700',
      'create:sell',
    ]);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([700, 700]);
    expect(progress).toHaveBeenCalledTimes(3);
    expect(progress).toHaveBeenNthCalledWith(1, 1, 3, actions[0]);
    expect(progress).toHaveBeenNthCalledWith(2, 2, 3, actions[1]);
    expect(progress).toHaveBeenNthCalledWith(3, 3, 3, actions[2]);
  });

  it('ignore les actions inchangées ou bloquées sans aucun appel réseau', async () => {
    const createOrder = creatingOrderMock();
    const updateOrder = updatingOrderMock();
    const sleep = sleepMock();
    const progress = vi.fn();
    const actions = [
      makeAction({ key: 'a:buy', itemId: 'a', kind: 'unchanged', currentPrice: 41, orderId: 'o1' }),
      makeAction({
        key: 'a:sell',
        itemId: 'a',
        side: 'sell',
        kind: 'blocked',
        blockedReason: 'limit',
        price: 44,
      }),
      makeAction({ key: 'b:buy', itemId: 'b', kind: 'create', price: 10 }),
      makeAction({
        key: 'b:sell',
        itemId: 'b',
        side: 'sell',
        kind: 'update',
        price: 20,
        orderId: 'o2',
        currentPrice: 18,
      }),
    ];

    const result = await runAutoPlan({
      token: 't',
      actions,
      createOrder,
      updateOrder,
      sleep,
      onProgress: progress,
    });

    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(createOrder).toHaveBeenCalledWith('t', {
      itemId: 'b',
      type: 'buy',
      platinum: 10,
      quantity: 1,
      visible: true,
      rank: undefined,
      perTrade: undefined,
    });
    expect(updateOrder).toHaveBeenCalledTimes(1);
    expect(updateOrder).toHaveBeenCalledWith('t', 'o2', { platinum: 20 });
    // Les actions ignorées ne déclenchent aucun appel ; une seule attente sépare les deux écritures.
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep.mock.calls[0][0]).toBe(700);
    expect(result.results.map((step) => step.status)).toEqual(['skipped', 'skipped', 'done', 'done']);
    expect(result.completed).toBe(2);
    expect(result.failed).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.stoppedReason).toBeNull();
    expect(progress).toHaveBeenCalledTimes(4);
    expect(progress.mock.calls.map(([done]) => done)).toEqual([1, 2, 3, 4]);
  });

  it('ne fait aucun appel quand toutes les actions sont déjà à jour ou bloquées', async () => {
    const createOrder = creatingOrderMock();
    const updateOrder = updatingOrderMock();
    const sleep = sleepMock();
    const actions = [
      makeAction({ key: 'a:buy', itemId: 'a', kind: 'unchanged', currentPrice: 41, orderId: 'o1' }),
      makeAction({
        key: 'a:sell',
        itemId: 'a',
        side: 'sell',
        kind: 'blocked',
        blockedReason: 'hidden',
        price: 44,
      }),
    ];

    const result = await runAutoPlan({ token: 't', actions, createOrder, updateOrder, sleep });

    expect(createOrder).not.toHaveBeenCalled();
    expect(updateOrder).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
    expect(result.completed).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.stoppedReason).toBeNull();
  });

  const stopCases: Array<[string, Error, 'rate-limit' | 'unauthorized']> = [
    ['429 par statut', Object.assign(new Error('Refusé'), { status: 429 }), 'rate-limit'],
    ['509 par statut', Object.assign(new Error('Refusé'), { status: 509 }), 'rate-limit'],
    ['401 par statut', Object.assign(new Error('Refusé'), { status: 401 }), 'unauthorized'],
    [
      'limite de requêtes par message',
      new Error('Limite de requêtes Warframe Market atteinte. Réessayez dans un instant.'),
      'rate-limit',
    ],
    [
      'trop de connexions par message',
      new Error('Trop de connexions simultanées. Réessayez dans un instant.'),
      'rate-limit',
    ],
    [
      'session expirée par message',
      new Error('Session Warframe Market expirée. Reconnectez-vous.'),
      'unauthorized',
    ],
  ];

  it.each(stopCases)('arrête le lot sans relance sur %s', async (_label, failure, reason) => {
    const createOrder = vi.fn(
      async (_token: string, _input: MarketCreateOrderInput): Promise<MarketOrder> => {
        throw failure;
      },
    );
    const updateOrder = updatingOrderMock();
    const sleep = sleepMock();
    const actions = [
      makeAction({ key: 'a:buy', itemId: 'a' }),
      makeAction({ key: 'b:buy', itemId: 'b' }),
      makeAction({ key: 'c:buy', itemId: 'c' }),
    ];

    const result = await runAutoPlan({ token: 't', actions, createOrder, updateOrder, sleep });

    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(updateOrder).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
    expect(result.results.map((step) => step.status)).toEqual(['error', 'skipped', 'skipped']);
    expect(result.results[0].error).toBe(failure.message);
    expect(result.completed).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.skipped).toBe(2);
    expect(result.stoppedReason).toBe(reason);
  });

  it('s’arrête sans aucune écriture si le signal est déjà annulé', async () => {
    const controller = new AbortController();
    controller.abort();
    const createOrder = creatingOrderMock();
    const updateOrder = updatingOrderMock();
    const sleep = sleepMock();
    const progress = vi.fn();
    const actions = [
      makeAction({ key: 'a:buy', itemId: 'a' }),
      makeAction({ key: 'b:sell', itemId: 'b', side: 'sell' }),
    ];

    const result = await runAutoPlan({
      token: 't',
      actions,
      signal: controller.signal,
      createOrder,
      updateOrder,
      sleep,
      onProgress: progress,
    });

    expect(createOrder).not.toHaveBeenCalled();
    expect(updateOrder).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
    expect(result.results.map((step) => step.status)).toEqual(['skipped', 'skipped']);
    expect(result.completed).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.stoppedReason).toBe('cancelled');
    expect(progress).toHaveBeenCalledTimes(2);
  });

  it('s’arrête proprement si le signal est annulé pendant l’attente entre deux écritures', async () => {
    const controller = new AbortController();
    const createOrder = creatingOrderMock();
    const updateOrder = updatingOrderMock();
    const sleep = vi.fn(async (_ms: number, _signal?: AbortSignal) => {
      controller.abort();
      const error = new Error('Envoi annulé.');
      error.name = 'AbortError';
      throw error;
    });
    const actions = [
      makeAction({ key: 'a:buy', itemId: 'a' }),
      makeAction({ key: 'b:buy', itemId: 'b' }),
      makeAction({ key: 'c:buy', itemId: 'c' }),
    ];

    const result = await runAutoPlan({
      token: 't',
      actions,
      signal: controller.signal,
      createOrder,
      updateOrder,
      sleep,
    });

    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(result.results.map((step) => step.status)).toEqual(['done', 'skipped', 'skipped']);
    expect(result.completed).toBe(1);
    expect(result.failed).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.stoppedReason).toBe('cancelled');
  });

  it('vérifie le signal même si l’attente se termine après annulation', async () => {
    const controller = new AbortController();
    const createOrder = creatingOrderMock();
    const updateOrder = updatingOrderMock();
    const sleep = vi.fn(async () => {
      controller.abort();
    });
    const actions = [
      makeAction({ key: 'a:buy', itemId: 'a' }),
      makeAction({ key: 'b:buy', itemId: 'b' }),
    ];

    const result = await runAutoPlan({
      token: 't',
      actions,
      signal: controller.signal,
      createOrder,
      updateOrder,
      sleep,
    });

    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(result.results.map((step) => step.status)).toEqual(['done', 'skipped']);
    expect(result.stoppedReason).toBe('cancelled');
  });

  it('continue après une erreur isolée et espace quand même les écritures', async () => {
    const log: string[] = [];
    const createOrder = vi.fn(
      async (_token: string, input: MarketCreateOrderInput): Promise<MarketOrder> => {
        if (input.itemId === 'item-1') throw new Error('Objet invalide.');
        log.push(`create:${input.itemId}`);
        return {
          id: `new-${input.itemId}`,
          type: input.type,
          platinum: input.platinum,
          quantity: input.quantity,
        };
      },
    );
    const updateOrder = vi.fn(
      async (_token: string, id: string, patch: UpdatePatch): Promise<MarketOrder> => {
        log.push(`update:${id}`);
        return { id, type: 'sell', platinum: patch.platinum ?? 0, quantity: 1 };
      },
    );
    const sleep = vi.fn(async (ms: number) => {
      log.push(`sleep:${ms}`);
    });
    const actions = [
      makeAction({ key: 'item-1:buy', itemId: 'item-1', kind: 'create', price: 41 }),
      makeAction({
        key: 'item-2:sell',
        itemId: 'item-2',
        side: 'sell',
        kind: 'update',
        price: 44,
        currentPrice: 40,
        orderId: 'order-2',
      }),
      makeAction({ key: 'item-3:buy', itemId: 'item-3', kind: 'create', price: 12 }),
    ];

    const result = await runAutoPlan({ token: 't', actions, createOrder, updateOrder, sleep });

    expect(result.results.map((step) => step.status)).toEqual(['error', 'done', 'done']);
    expect(result.results[0].error).toBe('Objet invalide.');
    expect(result.completed).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.skipped).toBe(0);
    expect(result.stoppedReason).toBeNull();
    expect(createOrder).toHaveBeenCalledTimes(2);
    expect(updateOrder).toHaveBeenCalledTimes(1);
    expect(log).toEqual(['sleep:700', 'update:order-2', 'sleep:700', 'create:item-3']);
  });

  it('signale une mise à jour sans identifiant d’annonce et poursuit la suite', async () => {
    const createOrder = creatingOrderMock();
    const updateOrder = updatingOrderMock();
    const sleep = sleepMock();
    const actions = [
      makeAction({
        key: 'a:sell',
        itemId: 'a',
        side: 'sell',
        kind: 'update',
        price: 44,
        currentPrice: 40,
        orderId: null,
      }),
      makeAction({ key: 'b:buy', itemId: 'b', kind: 'create', price: 12 }),
    ];

    const result = await runAutoPlan({ token: 't', actions, createOrder, updateOrder, sleep });

    expect(updateOrder).not.toHaveBeenCalled();
    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(result.results.map((step) => step.status)).toEqual(['error', 'done']);
    expect(result.results[0].error).toBe('Annonce introuvable pour la mise à jour.');
    expect(result.completed).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.skipped).toBe(0);
    expect(result.stoppedReason).toBeNull();
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});
