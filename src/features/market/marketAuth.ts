import { ApiError, apiFetch, apiRequest, rawToText, type RawApiResponse } from '@/lib/http';
import type { MarketCreateOrderInput, MarketOrder, MarketProfile } from '@/lib/types';

/**
 * Connexion Warframe Market.
 *
 * L'API v2 n'ouvre pas encore la connexion aux applications tierces : on utilise donc
 * l'API héritée `POST /v1/auth/signin`, qui renvoie un jeton JWT dans l'en-tête de réponse
 * `Authorization`. Ce jeton est ensuite envoyé en `Authorization: Bearer <jeton>` sur l'API v2.
 * Le mot de passe n'est jamais stocké ni journalisé : il ne sert qu'à la requête de connexion.
 */

export const MARKET_API = 'https://api.warframe.market';
const DEVICE_ID_KEY = 'tennoatlas:device-id';
const SESSION_EXPIRED_MESSAGE = 'Session Warframe Market expirée. Reconnectez-vous.';

let memoryDeviceId: string | null = null;

function looksLikeJwt(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 3 && parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part));
}

/** Retire le préfixe `JWT ` ou `Bearer ` d'un en-tête Authorization et valide le jeton. */
export function parseAuthToken(headerValue: string | null | undefined): string | null {
  if (typeof headerValue !== 'string') return null;
  let value = headerValue.trim();
  if (!value) return null;
  const match = /^(?:JWT|Bearer)\s+(.+)$/i.exec(value);
  if (match) value = match[1].trim();
  else if (!looksLikeJwt(value)) return null;
  return looksLikeJwt(value) ? value : null;
}

function randomUuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // crypto.randomUUID indisponible : repli ci-dessous.
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

/** Identifiant d'appareil stable, transmis à Warframe Market pour la session. */
export function getMarketDeviceId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(DEVICE_ID_KEY);
      if (stored && stored.trim().length >= 8) return stored.trim();
      const created = randomUuid();
      localStorage.setItem(DEVICE_ID_KEY, created);
      return created;
    }
  } catch {
    // Stockage local indisponible : identifiant éphémère en mémoire.
  }
  if (!memoryDeviceId) memoryDeviceId = randomUuid();
  return memoryDeviceId;
}

/** Message lisible pour un échec de connexion. */
export function extractSignInError(status: number, message?: string): string {
  if (status === 0) {
    return 'Connexion impossible. Vérifiez votre accès Internet, puis réessayez.';
  }
  if (status === 400 || status === 401 || status === 403) {
    return 'Email ou mot de passe incorrect. Les comptes créés via Steam ou Discord doivent d’abord ajouter un mot de passe dans les paramètres Warframe Market.';
  }
  if (status === 429) {
    return 'Trop de tentatives de connexion. Réessayez dans quelques minutes.';
  }
  if (status >= 500) {
    return 'Warframe Market est momentanément indisponible. Réessayez plus tard.';
  }
  const clean = message?.trim();
  if (clean && clean.length <= 200) return `Connexion refusée : ${clean}`;
  return `Connexion refusée (HTTP ${status}).`;
}

function getHeader(raw: RawApiResponse, name: string): string | null {
  const headers = raw.headers;
  if (!headers) return null;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof value === 'string') return value;
  }
  return null;
}

function parseJsonBody(raw: RawApiResponse): unknown {
  try {
    const text = rawToText(raw).trim();
    return text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

function messageFromBody(raw: RawApiResponse | undefined, fallback: string): string {
  if (!raw) return fallback;
  const parsed = parseJsonBody(raw);
  if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    for (const key of ['message', 'detail', 'error', 'title']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 200);
    }
    const payload = record.payload;
    if (payload && typeof payload === 'object') {
      const nested = payload as Record<string, unknown>;
      for (const key of ['message', 'detail', 'error']) {
        if (typeof nested[key] === 'string' && (nested[key] as string).trim()) {
          return (nested[key] as string).trim().slice(0, 200);
        }
      }
    }
  }
  return fallback;
}

/** Conserve le code HTTP sur l'erreur traduite (le runner d'écritures en a besoin : 401, 429, 509). */
function translatedError(message: string, status: number): Error {
  const translated = new Error(message);
  Object.assign(translated, { status });
  return translated;
}

function translateError(error: unknown, fallback: string): Error {
  if (error instanceof ApiError) {
    if (error.status === 401) return translatedError(SESSION_EXPIRED_MESSAGE, 401);
    if (error.status === 429) {
      return translatedError('Limite de requêtes Warframe Market atteinte. Réessayez dans un instant.', 429);
    }
    if (error.status === 509) {
      return translatedError('Trop de connexions simultanées sur Warframe Market. Réessayez dans un instant.', 509);
    }
    if (error.status >= 500) {
      return translatedError('Warframe Market est momentanément indisponible. Réessayez plus tard.', error.status);
    }
    return translatedError(error.message || fallback, error.status);
  }
  if (error instanceof Error) return error;
  return new Error(fallback);
}

function authHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

function normalizeProfile(raw: unknown): MarketProfile {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const nested =
    source.user && typeof source.user === 'object' ? (source.user as Record<string, unknown>) : source;
  const ingameName =
    typeof nested.ingameName === 'string'
      ? nested.ingameName.trim()
      : typeof nested.ingame_name === 'string'
        ? nested.ingame_name.trim()
        : '';
  if (!ingameName) throw new Error('Profil Warframe Market invalide : nom de joueur absent.');
  return {
    id: typeof nested.id === 'string' ? nested.id : undefined,
    ingameName,
    slug: typeof nested.slug === 'string' ? nested.slug : undefined,
    reputation:
      typeof nested.reputation === 'number' && Number.isFinite(nested.reputation)
        ? nested.reputation
        : undefined,
    platform: typeof nested.platform === 'string' ? nested.platform : undefined,
    crossplay: typeof nested.crossplay === 'boolean' ? nested.crossplay : undefined,
    locale: typeof nested.locale === 'string' ? nested.locale : undefined,
    status: typeof nested.status === 'string' ? nested.status : undefined,
    avatar: typeof nested.avatar === 'string' || nested.avatar === null ? (nested.avatar as string | null) : undefined,
    about: typeof nested.about === 'string' ? nested.about : undefined,
  };
}

function normalizeOrder(raw: unknown): MarketOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const order = raw as Record<string, unknown>;
  if (
    typeof order.id !== 'string' ||
    typeof order.platinum !== 'number' ||
    !Number.isFinite(order.platinum) ||
    order.platinum <= 0
  ) {
    return null;
  }
  // Type explicite obligatoire : une annonce sans type connu n’est jamais
  // assimilée à une vente (risque de fausse possession ou de fausse cible).
  const rawType = typeof order.type === 'string' ? order.type : order.order_type;
  const type = rawType === 'sell' || rawType === 'buy' ? rawType : null;
  if (!type) return null;
  if (
    order.quantity !== undefined &&
    (typeof order.quantity !== 'number' || !Number.isInteger(order.quantity) || order.quantity <= 0)
  ) {
    return null;
  }
  return {
    ...(order as unknown as MarketOrder),
    id: order.id,
    type,
    platinum: order.platinum,
    quantity:
      typeof order.quantity === 'number' && Number.isFinite(order.quantity) ? order.quantity : 1,
  };
}

function unwrapOrder(payload: unknown, fallback: string): MarketOrder {
  const record = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const candidate =
    record.data && typeof record.data === 'object' && !Array.isArray(record.data)
      ? record.data
      : record.payload && typeof record.payload === 'object'
        ? record.payload
        : record;
  const order = normalizeOrder(candidate);
  if (!order) throw new Error(fallback);
  return order;
}

/* ------------------------------------------------------------------ */
/* Connexion                                                           */
/* ------------------------------------------------------------------ */

export async function signInMarket(
  email: string,
  password: string,
): Promise<{ token: string; user: MarketProfile | null }> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Saisissez l’adresse email de votre compte Warframe Market.');
  }
  if (!password) {
    throw new Error('Saisissez votre mot de passe Warframe Market.');
  }

  let raw: RawApiResponse;
  try {
    raw = await apiRequest(`${MARKET_API}/v1/auth/signin`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'JWT',
      },
      body: JSON.stringify({
        auth_type: 'header',
        email: cleanEmail,
        password,
        device_id: getMarketDeviceId(),
      }),
      ttlSeconds: 0,
    });
  } catch (error) {
    throw new Error(extractSignInError(0, error instanceof Error ? error.message : undefined));
  }

  if (raw.status >= 400) {
    throw new Error(extractSignInError(raw.status, messageFromBody(raw, '')));
  }

  let token = parseAuthToken(getHeader(raw, 'authorization'));
  if (!token) {
    const parsed = parseJsonBody(raw);
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const payload = (record.payload ?? {}) as Record<string, unknown>;
      const data = (record.data ?? {}) as Record<string, unknown>;
      const candidates = [
        payload.token,
        data.token,
        payload.accessToken,
        data.accessToken,
        record.token,
      ];
      for (const candidate of candidates) {
        if (typeof candidate === 'string') {
          const parsedToken = parseAuthToken(candidate);
          if (parsedToken) {
            token = parsedToken;
            break;
          }
        }
      }
    }
  }
  if (!token) {
    throw new Error('Connexion refusée : jeton absent de la réponse de Warframe Market.');
  }

  let user: MarketProfile | null = null;
  try {
    user = await fetchMarketMe(token);
  } catch {
    // Le jeton reste utilisable ; le profil sera rechargé plus tard.
    user = null;
  }
  return { token, user };
}

export async function fetchMarketMe(token: string): Promise<MarketProfile> {
  try {
    const payload = await apiFetch<unknown>(`${MARKET_API}/v2/me`, {
      method: 'GET',
      headers: authHeaders(token),
      ttlSeconds: 0,
    });
    const record = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const raw =
      record.data && typeof record.data === 'object'
        ? record.data
        : record.payload && typeof record.payload === 'object'
          ? (record.payload as Record<string, unknown>).user ?? record.payload
          : record;
    return normalizeProfile(raw);
  } catch (error) {
    throw translateError(error, 'Profil Warframe Market indisponible.');
  }
}

export async function fetchMyMarketOrders(token: string): Promise<MarketOrder[]> {
  try {
    const payload = await apiFetch<unknown>(`${MARKET_API}/v2/orders/my`, {
      method: 'GET',
      headers: authHeaders(token),
      ttlSeconds: 0,
    });
    const record = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    let list: unknown = record.data;
    if (record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
      const nested = record.data as Record<string, unknown>;
      if (nested.orders !== undefined) {
        list = nested.orders;
      } else if (Array.isArray(nested.buy_orders) || Array.isArray(nested.sell_orders)) {
        const buy = Array.isArray(nested.buy_orders) ? nested.buy_orders : [];
        const sell = Array.isArray(nested.sell_orders) ? nested.sell_orders : [];
        list = [...buy, ...sell];
      } else {
        list = undefined;
      }
    }
    if (!Array.isArray(list)) {
      const legacy = (record.payload ?? {}) as Record<string, unknown>;
      if (Array.isArray(legacy.orders)) {
        list = legacy.orders;
      } else if (Array.isArray(legacy.buy_orders) || Array.isArray(legacy.sell_orders)) {
        const buy = Array.isArray(legacy.buy_orders) ? legacy.buy_orders : [];
        const sell = Array.isArray(legacy.sell_orders) ? legacy.sell_orders : [];
        list = [...buy, ...sell];
      }
    }
    if (!Array.isArray(list)) {
      throw new Error('Réponse Warframe Market inattendue : annonces du compte illisibles.');
    }
    const orders: MarketOrder[] = [];
    for (const entry of list) {
      const order = normalizeOrder(entry);
      if (order) orders.push(order);
    }
    return orders;
  } catch (error) {
    throw translateError(error, 'Impossible de charger vos annonces Warframe Market.');
  }
}

/* ------------------------------------------------------------------ */
/* Annonces du compte                                                  */
/* ------------------------------------------------------------------ */

export async function createMarketOrder(
  token: string,
  input: MarketCreateOrderInput,
): Promise<MarketOrder> {
  const itemId = input.itemId.trim();
  if (!itemId) throw new Error('Objet invalide pour publier une annonce.');
  if (input.type !== 'sell' && input.type !== 'buy') throw new Error('Type d’annonce invalide.');
  const platinum = Math.round(input.platinum);
  const quantity = Math.round(input.quantity);
  if (!Number.isFinite(platinum) || platinum < 1 || platinum > 900_000) {
    throw new Error('Indiquez un prix en platinium entre 1 et 900 000.');
  }
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 9999) {
    throw new Error('Indiquez une quantité entre 1 et 9 999.');
  }

  const body: Record<string, unknown> = {
    itemId,
    type: input.type,
    platinum,
    quantity,
    visible: input.visible ?? true,
  };
  if (typeof input.rank === 'number' && Number.isFinite(input.rank)) {
    body.rank = Math.max(0, Math.round(input.rank));
  }
  if (typeof input.perTrade === 'number' && Number.isFinite(input.perTrade)) {
    const perTrade = Math.min(6, Math.max(1, Math.round(input.perTrade)));
    body.perTrade = perTrade;
  }

  try {
    const payload = await apiFetch<unknown>(`${MARKET_API}/v2/order`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify(body),
      ttlSeconds: 0,
    });
    return unwrapOrder(payload, 'Réponse invalide après la publication de l’annonce.');
  } catch (error) {
    throw translateError(error, 'Impossible de publier l’annonce.');
  }
}

export async function updateMarketOrder(
  token: string,
  id: string,
  patch: Partial<Omit<MarketCreateOrderInput, 'itemId' | 'type'>>,
): Promise<MarketOrder> {
  const orderId = id.trim();
  if (!orderId) throw new Error('Annonce introuvable.');
  const body: Record<string, unknown> = {};
  if (typeof patch.platinum === 'number' && Number.isFinite(patch.platinum)) {
    const platinum = Math.round(patch.platinum);
    if (platinum < 1 || platinum > 900_000) {
      throw new Error('Indiquez un prix en platinium entre 1 et 900 000.');
    }
    body.platinum = platinum;
  }
  if (typeof patch.quantity === 'number' && Number.isFinite(patch.quantity)) {
    const quantity = Math.round(patch.quantity);
    if (quantity < 1 || quantity > 9999) {
      throw new Error('Indiquez une quantité entre 1 et 9 999.');
    }
    body.quantity = quantity;
  }
  if (typeof patch.visible === 'boolean') body.visible = patch.visible;
  if (typeof patch.rank === 'number' && Number.isFinite(patch.rank)) {
    body.rank = Math.max(0, Math.round(patch.rank));
  }
  if (typeof patch.perTrade === 'number' && Number.isFinite(patch.perTrade)) {
    body.perTrade = Math.min(6, Math.max(1, Math.round(patch.perTrade)));
  }
  if (Object.keys(body).length === 0) {
    throw new Error('Aucune modification à envoyer pour cette annonce.');
  }

  try {
    const payload = await apiFetch<unknown>(
      `${MARKET_API}/v2/order/${encodeURIComponent(orderId)}`,
      {
        method: 'PATCH',
        headers: authHeaders(token, true),
        body: JSON.stringify(body),
        ttlSeconds: 0,
      },
    );
    return unwrapOrder(payload, 'Réponse invalide après la modification de l’annonce.');
  } catch (error) {
    throw translateError(error, 'Impossible de modifier l’annonce.');
  }
}

export async function deleteMarketOrder(token: string, id: string): Promise<void> {
  const orderId = id.trim();
  if (!orderId) throw new Error('Annonce introuvable.');
  let raw: RawApiResponse;
  try {
    raw = await apiRequest(`${MARKET_API}/v2/order/${encodeURIComponent(orderId)}`, {
      method: 'DELETE',
      headers: authHeaders(token),
      ttlSeconds: 0,
    });
  } catch {
    throw new Error('Connexion impossible pour supprimer l’annonce.');
  }
  if (raw.status === 401) throw new Error(SESSION_EXPIRED_MESSAGE);
  if (raw.status === 429) throw new Error('Limite de requêtes Warframe Market atteinte. Réessayez dans un instant.');
  if (raw.status === 509) throw new Error('Trop de connexions simultanées sur Warframe Market. Réessayez dans un instant.');
  if (raw.status >= 400) {
    throw new Error(messageFromBody(raw, `Suppression refusée (HTTP ${raw.status}).`));
  }
}

export async function closeMarketOrder(token: string, id: string, quantity: number): Promise<void> {
  const orderId = id.trim();
  if (!orderId) throw new Error('Annonce introuvable.');
  const cleanQuantity = Math.round(quantity);
  if (!Number.isFinite(cleanQuantity) || cleanQuantity < 1) {
    throw new Error('Quantité à clôturer invalide.');
  }
  let raw: RawApiResponse;
  try {
    raw = await apiRequest(`${MARKET_API}/v2/order/${encodeURIComponent(orderId)}/close`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({ quantity: cleanQuantity }),
      ttlSeconds: 0,
    });
  } catch {
    throw new Error('Connexion impossible pour clôturer l’annonce.');
  }
  if (raw.status === 401) throw new Error(SESSION_EXPIRED_MESSAGE);
  if (raw.status === 429) throw new Error('Limite de requêtes Warframe Market atteinte. Réessayez dans un instant.');
  if (raw.status === 509) throw new Error('Trop de connexions simultanées sur Warframe Market. Réessayez dans un instant.');
  if (raw.status >= 400) {
    throw new Error(messageFromBody(raw, `Clôture refusée (HTTP ${raw.status}).`));
  }
}

/** Déconnexion au mieux : le jeton local est effacé même si l'appel échoue. */
export async function signOutMarket(token: string): Promise<void> {
  try {
    await apiRequest(`${MARKET_API}/v1/auth/signout`, {
      method: 'GET',
      headers: authHeaders(token),
      ttlSeconds: 0,
    });
  } catch {
    // Déconnexion locale garantie par l'appelant.
  }
}
