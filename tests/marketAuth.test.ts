import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, apiRequest } from '@/lib/http';
import {
  closeMarketOrder,
  createMarketOrder,
  deleteMarketOrder,
  extractSignInError,
  fetchMarketMe,
  fetchMyMarketOrders,
  getMarketDeviceId,
  parseAuthToken,
  signInMarket,
  signOutMarket,
  updateMarketOrder,
} from '@/features/market/marketAuth';

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>();
  return {
    ...actual,
    apiRequest: vi.fn(),
    apiFetch: vi.fn(),
  };
});

const requestMock = vi.mocked(apiRequest);
const fetchMock = vi.mocked(apiFetch);

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature';

function rawResponse(overrides: Record<string, unknown> = {}) {
  return {
    status: 200,
    body: '{}',
    contentType: 'application/json',
    base64: false,
    fromCache: false,
    headers: {},
    ...overrides,
  };
}

beforeEach(() => {
  requestMock.mockReset();
  fetchMock.mockReset();
});

describe('jetons et erreurs de connexion', () => {
  it('retire le préfixe JWT ou Bearer et valide le jeton', () => {
    expect(parseAuthToken(`JWT ${TOKEN}`)).toBe(TOKEN);
    expect(parseAuthToken(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(parseAuthToken(TOKEN)).toBe(TOKEN);
    expect(parseAuthToken('JWT')).toBeNull();
    expect(parseAuthToken('JWT pas-un-jwt')).toBeNull();
    expect(parseAuthToken('Basic abc')).toBeNull();
    expect(parseAuthToken(null)).toBeNull();
    expect(parseAuthToken(undefined)).toBeNull();
  });

  it('donne des messages français clairs selon le statut', () => {
    expect(extractSignInError(401)).toContain('Email ou mot de passe incorrect');
    expect(extractSignInError(403)).toContain('Steam ou Discord');
    expect(extractSignInError(429)).toContain('Trop de tentatives');
    expect(extractSignInError(503)).toContain('indisponible');
    expect(extractSignInError(0)).toContain('Connexion impossible');
    expect(extractSignInError(418, 'théière')).toContain('théière');
  });
});

describe('identifiant d’appareil', () => {
  it('génère un identifiant stable stocké localement', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    vi.stubGlobal('localStorage', fakeStorage);
    try {
      const first = getMarketDeviceId();
      const second = getMarketDeviceId();
      expect(first).toBe(second);
      expect(first.length).toBeGreaterThanOrEqual(8);
      expect(store.get('tennoatlas:device-id')).toBe(first);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('connexion Warframe Market', () => {
  it('lit le jeton dans l’en-tête de réponse et charge le profil', async () => {
    requestMock.mockResolvedValueOnce(
      rawResponse({
        status: 200,
        headers: { authorization: `JWT ${TOKEN}` },
        body: JSON.stringify({ payload: { user: { ingame_name: 'TennoTest' } } }),
      }),
    );
    fetchMock.mockResolvedValueOnce({
      data: { ingameName: 'TennoTest', reputation: 42, platform: 'pc' },
    });

    const result = await signInMarket('  test@example.com ', 'secret');
    expect(result.token).toBe(TOKEN);
    expect(result.user?.ingameName).toBe('TennoTest');

    const [url, options] = requestMock.mock.calls[0];
    expect(url).toBe('https://api.warframe.market/v1/auth/signin');
    expect(options?.method).toBe('POST');
    expect(options?.headers?.Authorization).toBe('JWT');
    expect(options?.headers?.['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(options?.body));
    expect(body).toMatchObject({ auth_type: 'header', email: 'test@example.com', password: 'secret' });
    expect(typeof body.device_id).toBe('string');
    expect(body.device_id.length).toBeGreaterThan(0);

    const [meUrl, meOptions] = fetchMock.mock.calls[0];
    expect(meUrl).toBe('https://api.warframe.market/v2/me');
    expect(meOptions?.headers?.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('refuse des identifiants vides sans appel réseau', async () => {
    await expect(signInMarket('', 'secret')).rejects.toThrow('email');
    await expect(signInMarket('test@example.com', '')).rejects.toThrow('mot de passe');
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('traduit une erreur 401 en message clair', async () => {
    requestMock.mockResolvedValueOnce(rawResponse({ status: 401, body: '{"message":"Invalid credentials"}' }));
    await expect(signInMarket('test@example.com', 'mauvais')).rejects.toThrow('Email ou mot de passe incorrect');
  });

  it('tolère un profil indisponible après connexion', async () => {
    requestMock.mockResolvedValueOnce(rawResponse({ headers: { Authorization: `JWT ${TOKEN}` } }));
    fetchMock.mockRejectedValueOnce(new ApiError('Non autorisé', 401, 'https://api.warframe.market/v2/me'));
    const result = await signInMarket('test@example.com', 'secret');
    expect(result).toEqual({ token: TOKEN, user: null });
  });

  it('repli sur le jeton du corps JSON si l’en-tête manque', async () => {
    requestMock.mockResolvedValueOnce(
      rawResponse({ status: 200, body: JSON.stringify({ payload: { token: TOKEN } }) }),
    );
    fetchMock.mockResolvedValueOnce({ data: { ingame_name: 'Fallback' } });
    const result = await signInMarket('test@example.com', 'secret');
    expect(result.token).toBe(TOKEN);
  });
});

describe('profil et annonces du compte', () => {
  it('charge le profil et signale une session expirée', async () => {
    fetchMock.mockResolvedValueOnce({ data: { ingameName: 'TennoTest', reputation: 7 } });
    await expect(fetchMarketMe(TOKEN)).resolves.toMatchObject({ ingameName: 'TennoTest', reputation: 7 });

    fetchMock.mockRejectedValueOnce(new ApiError('Non autorisé', 401, 'https://api.warframe.market/v2/me'));
    await expect(fetchMarketMe(TOKEN)).rejects.toThrow('Session Warframe Market expirée');
  });

  it('charge et filtre les annonces du compte', async () => {
    fetchMock.mockResolvedValueOnce({
      data: [
        { id: 'o1', type: 'sell', platinum: 12, quantity: 2, itemId: 'item1' },
        { id: 'o2', type: 'buy', platinum: 8, quantity: 1, itemId: 'item2' },
        { id: 'o4', order_type: 'sell', platinum: 9, quantity: 1, itemId: 'item3' },
        { id: 42, platinum: 10 },
        { id: 'o3', platinum: 'gratuit' },
        // Type absent ou inconnu : jamais assimilé à une vente.
        { id: 'o5', platinum: 10, quantity: 1, itemId: 'item1' },
        { id: 'o6', type: 'trade', platinum: 10, quantity: 1, itemId: 'item1' },
        // Quantité explicitement invalide : annonce rejetée.
        { id: 'o7', type: 'sell', platinum: 10, quantity: 0, itemId: 'item1' },
        { id: 'o8', type: 'sell', platinum: 10, quantity: 'deux', itemId: 'item1' },
        { id: 'o9', type: 'sell', platinum: 10, quantity: 1.5, itemId: 'item1' },
        { id: 'o10', type: 'sell', platinum: 0, quantity: 1, itemId: 'item1' },
        // Quantité omise : défaut 1.
        { id: 'o11', type: 'sell', platinum: 5, itemId: 'item1' },
      ],
    });
    const orders = await fetchMyMarketOrders(TOKEN);
    expect(orders).toHaveLength(4);
    expect(orders[0]).toMatchObject({ id: 'o1', type: 'sell', platinum: 12, quantity: 2 });
    expect(orders[1]).toMatchObject({ id: 'o2', type: 'buy', platinum: 8 });
    expect(orders[2]).toMatchObject({ id: 'o4', type: 'sell', platinum: 9, quantity: 1 });
    expect(orders[3]).toMatchObject({ id: 'o11', type: 'sell', platinum: 5, quantity: 1 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.warframe.market/v2/orders/my');
    expect(options?.headers?.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('accepte une enveloppe { data: { orders } } et rejette une réponse illisible', async () => {
    fetchMock.mockResolvedValueOnce({
      data: { orders: [{ id: 'o1', type: 'sell', platinum: 15, quantity: 1, itemId: 'item1' }] },
    });
    const orders = await fetchMyMarketOrders(TOKEN);
    expect(orders).toEqual([{ id: 'o1', type: 'sell', platinum: 15, quantity: 1, itemId: 'item1' }]);

    fetchMock.mockResolvedValueOnce({ data: { inattendu: true } });
    await expect(fetchMyMarketOrders(TOKEN)).rejects.toThrow('inattendue');

    // Enveloppe imbriquée avec achats et ventes séparés : les deux sont conservés.
    fetchMock.mockResolvedValueOnce({
      data: {
        buy_orders: [{ id: 'b1', type: 'buy', platinum: 5, quantity: 1, itemId: 'item1' }],
        sell_orders: [{ id: 's1', type: 'sell', platinum: 9, quantity: 1, itemId: 'item1' }],
      },
    });
    expect((await fetchMyMarketOrders(TOKEN)).map((order) => order.id)).toEqual(['b1', 's1']);

    // Enveloppe héritée payload.buy_orders / payload.sell_orders.
    fetchMock.mockResolvedValueOnce({
      payload: {
        buy_orders: [{ id: 'b2', type: 'buy', platinum: 4, quantity: 1, itemId: 'item2' }],
        sell_orders: [{ id: 's2', type: 'sell', platinum: 7, quantity: 1, itemId: 'item2' }],
      },
    });
    expect((await fetchMyMarketOrders(TOKEN)).map((order) => order.id)).toEqual(['b2', 's2']);
  });

  it('publie une annonce avec seulement les champs définis', async () => {
    fetchMock.mockResolvedValueOnce({ data: { id: 'new', type: 'sell', platinum: 55, quantity: 1 } });
    const order = await createMarketOrder(TOKEN, {
      itemId: 'item1',
      type: 'sell',
      platinum: 55,
      quantity: 1,
      visible: true,
      rank: undefined,
    });
    expect(order.id).toBe('new');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.warframe.market/v2/order');
    expect(options?.method).toBe('POST');
    expect(options?.headers?.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(options?.headers?.['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(options?.body));
    expect(body).toEqual({ itemId: 'item1', type: 'sell', platinum: 55, quantity: 1, visible: true });
    expect('rank' in body).toBe(false);
    expect('perTrade' in body).toBe(false);
  });

  it('valide le prix et la quantité avant publication', async () => {
    await expect(
      createMarketOrder(TOKEN, { itemId: 'item1', type: 'sell', platinum: 0, quantity: 1 }),
    ).rejects.toThrow('platinium');
    await expect(
      createMarketOrder(TOKEN, { itemId: 'item1', type: 'sell', platinum: 10, quantity: 0 }),
    ).rejects.toThrow('quantité');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('modifie une annonce sans renvoyer itemId ni type', async () => {
    fetchMock.mockResolvedValueOnce({ data: { id: 'o1', type: 'sell', platinum: 40, quantity: 1 } });
    await updateMarketOrder(TOKEN, 'o1', { platinum: 40, quantity: 1, visible: false });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.warframe.market/v2/order/o1');
    expect(options?.method).toBe('PATCH');
    const body = JSON.parse(String(options?.body));
    expect(body).toEqual({ platinum: 40, quantity: 1, visible: false });
    expect(body.itemId).toBeUndefined();
    expect(body.type).toBeUndefined();
  });

  it('supprime et clôture une annonce', async () => {
    requestMock.mockResolvedValueOnce(rawResponse({ status: 200 }));
    await expect(deleteMarketOrder(TOKEN, 'o1')).resolves.toBeUndefined();
    const [url, options] = requestMock.mock.calls[0];
    expect(url).toBe('https://api.warframe.market/v2/order/o1');
    expect(options?.method).toBe('DELETE');

    requestMock.mockResolvedValueOnce(rawResponse({ status: 200 }));
    await expect(closeMarketOrder(TOKEN, 'o1', 3)).resolves.toBeUndefined();
    const [closeUrl, closeOptions] = requestMock.mock.calls[1];
    expect(closeUrl).toBe('https://api.warframe.market/v2/order/o1/close');
    expect(closeOptions?.method).toBe('POST');
    expect(JSON.parse(String(closeOptions?.body))).toEqual({ quantity: 3 });
  });

  it('signale une session expirée à la suppression', async () => {
    requestMock.mockResolvedValueOnce(rawResponse({ status: 401 }));
    await expect(deleteMarketOrder(TOKEN, 'o1')).rejects.toThrow('Session Warframe Market expirée');
  });

  it('ne lève jamais à la déconnexion', async () => {
    requestMock.mockRejectedValueOnce(new Error('réseau'));
    await expect(signOutMarket(TOKEN)).resolves.toBeUndefined();
  });

  it('conserve le statut 509 et borne les modifications d’annonce', async () => {
    fetchMock.mockRejectedValueOnce(
      new ApiError('Trop de requêtes', 509, 'https://api.warframe.market/v2/order'),
    );
    let error: (Error & { status?: number }) | undefined;
    try {
      await createMarketOrder(TOKEN, { itemId: 'item1', type: 'sell', platinum: 10, quantity: 1 });
    } catch (cause) {
      error = cause as Error & { status?: number };
    }
    expect(error).toBeInstanceOf(Error);
    expect(error?.status).toBe(509);
    expect(error?.message).toContain('Trop de connexions simultanées');

    await expect(updateMarketOrder(TOKEN, 'o1', { platinum: 900_001 })).rejects.toThrow('900 000');
    await expect(updateMarketOrder(TOKEN, 'o1', { quantity: 10_000 })).rejects.toThrow('9 999');
    await expect(updateMarketOrder(TOKEN, 'o1', {})).rejects.toThrow('Aucune modification');
    await expect(updateMarketOrder(TOKEN, '   ', { platinum: 10 })).rejects.toThrow('Annonce introuvable');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
