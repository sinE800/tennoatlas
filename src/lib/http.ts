/**
 * Client HTTP unifié.
 * - Navigateur / aperçu : requêtes same-origin vers le proxy Vite (/wf-api, /wf-market, /wf-gh).
 * - Bureau (Tauri) : commande Rust `api_fetch` (cache TTL, timeout, liste blanche d'hôtes).
 *
 * Contrat Rust `api_fetch(url, headers?, ttlSeconds?)` → RawApiResponse (camelCase) :
 *   { status: number, body: string, contentType: string, base64: boolean, fromCache: boolean }
 * `body` est du texte brut si le Content-Type est JSON/texte/XML, sinon du base64.
 */

export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  /** Méthode HTTP. Défaut : GET. */
  method?: ApiMethod;
  headers?: Record<string, string>;
  /** Corps brut (JSON sérialisé) pour les méthodes autres que GET. */
  body?: string;
  /** Durée de vie du cache côté Rust, en secondes. Défaut : 60. */
  ttlSeconds?: number;
}

export interface RawApiResponse {
  status: number;
  body: string;
  contentType: string;
  base64: boolean;
  fromCache: boolean;
  /** En-têtes de réponse sélectionnés (clés en minuscules). */
  headers?: Record<string, string>;
}

export interface ApiUpstream {
  origin: string;
  prefix: string;
  label: string;
}

export const API_UPSTREAMS: ApiUpstream[] = [
  { origin: 'https://api.warframestat.us', prefix: '/wf-api', label: 'WarframeStatus' },
  { origin: 'https://api.warframe.market', prefix: '/wf-market', label: 'Warframe Market' },
  { origin: 'https://cdn.jsdelivr.net', prefix: '/wf-gh', label: 'WFCD (jsDelivr)' },
];

export class ApiError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(message: string, status: number, url: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.url = url;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function findUpstream(url: string): ApiUpstream | undefined {
  return API_UPSTREAMS.find((entry) => url === entry.origin || url.startsWith(`${entry.origin}/`));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const TEXTUAL_CONTENT_TYPE = /^(application\/(json|.*\+json|xml|.*\+xml|javascript|x-www-form-urlencoded)|text\/)/i;

/** Requête brute, sans interprétation du corps. Utile pour les réponses binaires. */
export async function apiRequest(url: string, options: ApiRequestOptions = {}): Promise<RawApiResponse> {
  const upstream = findUpstream(url);
  if (!upstream) {
    throw new ApiError(
      `Hôte non autorisé : ${url}. Les API supportées sont WarframeStatus, Warframe Market et le CDN WFCD.`,
      0,
      url,
    );
  }

  const method: ApiMethod = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  const ttlSeconds = options.ttlSeconds ?? 60;
  // Un corps n'est jamais envoyé avec GET.
  const body = method !== 'GET' && typeof options.body === 'string' ? options.body : undefined;

  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      const args: Record<string, unknown> = { url, headers, ttlSeconds, method };
      if (body !== undefined) args.body = body;
      return await invoke<RawApiResponse>('api_fetch', args);
    } catch (error) {
      const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Requête bureau impossible.';
      throw new ApiError(message, 0, url);
    }
  }

  const proxiedUrl = upstream.prefix + url.slice(upstream.origin.length);
  let response: Response;
  try {
    response = await fetch(proxiedUrl, {
      method,
      headers,
      // Le mode bureau a déjà son délai côté Rust ; en navigateur, on évite un
      // chargement bloqué indéfiniment si le service ne répond plus.
      signal: AbortSignal.timeout(20_000),
      ...(body !== undefined ? { body } : {}),
    });
  } catch (error) {
    const timedOut =
      typeof error === 'object' && error !== null && (error as { name?: string }).name === 'TimeoutError';
    throw new ApiError(
      timedOut
        ? 'Délai dépassé : le service n’a pas répondu à temps. Réessayez dans un instant.'
        : 'Impossible de joindre le service. Vérifiez votre connexion, ou lancez l’application de bureau.',
      0,
      url,
    );
  }

  const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
  const buffer = new Uint8Array(await response.arrayBuffer());
  // Seuls quelques en-têtes utiles sont conservés (jamais de cookie ni d’en-tête de proxy).
  const responseHeaders: Record<string, string> = {};
  for (const name of ['authorization', 'retry-after', 'content-type']) {
    const value = response.headers.get(name);
    if (value) responseHeaders[name] = value;
  }
  if (TEXTUAL_CONTENT_TYPE.test(contentType)) {
    return {
      status: response.status,
      body: new TextDecoder('utf-8').decode(buffer),
      contentType,
      base64: false,
      fromCache: false,
      headers: responseHeaders,
    };
  }
  return {
    status: response.status,
    body: bytesToBase64(buffer),
    contentType,
    base64: true,
    fromCache: false,
    headers: responseHeaders,
  };
}

export function rawToText(raw: RawApiResponse): string {
  return raw.base64 ? new TextDecoder('utf-8').decode(base64ToBytes(raw.body)) : raw.body;
}

export function rawToBytes(raw: RawApiResponse): Uint8Array {
  return raw.base64 ? base64ToBytes(raw.body) : new TextEncoder().encode(raw.body);
}

function extractErrorMessage(text: string, status: number): string {
  const trimmed = text.trim();
  if (trimmed) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        for (const key of ['message', 'detail', 'error', 'title']) {
          const value = record[key];
          if (typeof value === 'string' && value.trim()) return value;
          if (value && typeof value === 'object') {
            const nested = value as Record<string, unknown>;
            for (const nestedKey of ['message', 'detail', 'error']) {
              if (typeof nested[nestedKey] === 'string') return nested[nestedKey] as string;
            }
          }
        }
      }
      if (typeof parsed === 'string' && parsed.trim()) return parsed;
    } catch {
      if (trimmed.length < 300 && !trimmed.startsWith('<')) return trimmed;
    }
  }
  if (status === 404) return 'Ressource introuvable (404).';
  if (status === 401) return 'Authentification requise (401).';
  if (status === 403) return 'Accès refusé (403).';
  if (status === 429) return 'Limite de requêtes atteinte. Réessayez dans quelques instants.';
  if (status === 509) return 'Trop de connexions simultanées. Réessayez dans un instant.';
  if (status >= 500) return `Le service distant a renvoyé une erreur ${status}.`;
  return `Requête refusée (HTTP ${status}).`;
}

/** Requête JSON typée. Lève une ApiError lisible en cas de statut >= 400. */
export async function apiFetch<T = unknown>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  const raw = await apiRequest(url, options);
  const text = rawToText(raw);
  if (raw.status >= 400) {
    throw new ApiError(extractErrorMessage(text, raw.status), raw.status, url);
  }
  if (!text.trim()) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    if (/json/i.test(raw.contentType)) {
      throw new ApiError('Réponse JSON invalide reçue du service.', raw.status, url);
    }
    return text as T;
  }
}

/** Enveloppe standard Warframe Market v2 : { apiVersion, data, error }. */
export function unwrapV2<T>(payload: { data?: T; error?: unknown } | null | undefined): T {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Réponse Warframe Market invalide.');
  }
  if (payload.error) {
    const error = payload.error as { message?: string; code?: string | number } | string;
    const message = typeof error === 'string' ? error : error?.message || 'Erreur Warframe Market.';
    throw new Error(message);
  }
  if (payload.data === undefined) {
    throw new Error('Réponse Warframe Market sans données.');
  }
  return payload.data;
}
