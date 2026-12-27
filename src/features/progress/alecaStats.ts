import { apiRequest, rawToText, type RawApiResponse } from '@/lib/http';

/**
 * Statistiques de compte AlecaFrame via jeton public (facultatif).
 *
 * Endpoint : GET https://stats.alecaframe.com/api/stats/public?token=…
 * Le jeton est créé dans AlecaFrame → Stats → Create Public Link, avec les
 * sections souhaitées (platine, ducats, crédits, Endo, échanges…). Il est lu
 * en session uniquement et n'est jamais écrit dans localStorage ni exporté.
 *
 * Piège : un jeton invalide renvoie HTTP 500 avec `detail: "Invalid token"`.
 * Les messages d'erreur ne relaient jamais l'URL ni le jeton.
 */

export const ALECA_STATS_URL = 'https://stats.alecaframe.com/api/stats/public';
const MAX_DATA_POINTS = 5000;
const MAX_TRADES = 5000;

export type AlecaStatsErrorCode = 'empty' | 'invalid' | 'network' | 'format' | 'server';

export class AlecaStatsError extends Error {
  readonly code: AlecaStatsErrorCode;

  constructor(message: string, code: AlecaStatsErrorCode) {
    super(message);
    this.name = 'AlecaStatsError';
    this.code = code;
  }
}

export interface AlecaDataPoint {
  ts: string;
  plat: number | null;
  credits: number | null;
  endo: number | null;
  ducats: number | null;
  aya: number | null;
  vitus: number | null;
  relicOpened: number | null;
  trades: number | null;
  mr: number | null;
  percentageCompletion: number | null;
}

export interface AlecaTradeObject {
  name: string;
  displayName: string;
  count: number;
  rank: number | null;
}

export interface AlecaTrade {
  ts: string;
  tx: AlecaTradeObject[];
  rx: AlecaTradeObject[];
  user: string;
  type: number | null;
  totalPlat: number | null;
}

export interface AlecaPublicStats {
  generalDataPoints: AlecaDataPoint[];
  trades: AlecaTrade[];
  lastUpdate: string | null;
  userHash: string | null;
  publicParts: number | null;
  usernameWhenPublic: string | null;
}

/** Bits du masque `publicParts` (documentation Swagger AlecaFrame). */
export const ALECA_PUBLIC_PARTS = [
  { bit: 1, label: 'Échanges' },
  { bit: 2, label: 'Platine' },
  { bit: 4, label: 'Ducats' },
  { bit: 8, label: 'Endo' },
  { bit: 16, label: 'Crédits' },
  { bit: 32, label: 'Données du compte' },
  { bit: 64, label: 'Aya' },
  { bit: 128, label: 'Reliques' },
  { bit: 256, label: 'Vitus' },
] as const;

export function sharedAlecaScopes(publicParts: number | null | undefined): string[] {
  if (typeof publicParts !== 'number' || !Number.isFinite(publicParts) || publicParts <= 0) return [];
  return ALECA_PUBLIC_PARTS.filter((part) => (publicParts & part.bit) !== 0).map((part) => part.label);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeTradeObject(value: unknown): AlecaTradeObject | null {
  if (!isRecord(value)) return null;
  const name = stringOrEmpty(value.name) || stringOrEmpty(value.displayName);
  if (!name) return null;
  const rawCount = finiteOrNull(value.cnt);
  const rawRank = finiteOrNull(value.rank);
  return {
    name,
    displayName: stringOrEmpty(value.displayName) || name,
    count: rawCount !== null && rawCount > 0 ? Math.floor(rawCount) : 1,
    rank: rawRank !== null ? Math.floor(rawRank) : null,
  };
}

function normalizeDataPoint(value: unknown): AlecaDataPoint | null {
  if (!isRecord(value)) return null;
  const ts = stringOrEmpty(value.ts);
  return {
    ts,
    plat: finiteOrNull(value.plat),
    credits: finiteOrNull(value.credits),
    endo: finiteOrNull(value.endo),
    ducats: finiteOrNull(value.ducats),
    aya: finiteOrNull(value.aya),
    vitus: finiteOrNull(value.vitus),
    relicOpened: finiteOrNull(value.relicOpened),
    trades: finiteOrNull(value.trades),
    mr: finiteOrNull(value.mr),
    percentageCompletion: finiteOrNull(value.percentageCompletion),
  };
}

function normalizeTrade(value: unknown): AlecaTrade | null {
  if (!isRecord(value)) return null;
  const objects = (raw: unknown): AlecaTradeObject[] =>
    Array.isArray(raw)
      ? raw
          .slice(0, 64)
          .map(normalizeTradeObject)
          .filter((entry): entry is AlecaTradeObject => entry !== null)
      : [];
  return {
    ts: stringOrEmpty(value.ts),
    tx: objects(value.tx),
    rx: objects(value.rx),
    user: stringOrEmpty(value.user),
    type: finiteOrNull(value.type),
    totalPlat: finiteOrNull(value.totalPlat),
  };
}

export function normalizeAlecaPublicStats(payload: unknown): AlecaPublicStats {
  if (!isRecord(payload)) {
    throw new AlecaStatsError(
      'La réponse d’AlecaFrame n’est pas au format attendu. Vérifiez qu’il s’agit d’un jeton public « Stats ».',
      'format',
    );
  }
  const rawPoints = payload.generalDataPoints;
  const rawTrades = payload.trades;
  const hasPoints = rawPoints === undefined || rawPoints === null || Array.isArray(rawPoints);
  const hasTrades = rawTrades === undefined || rawTrades === null || Array.isArray(rawTrades);
  if (!hasPoints || !hasTrades) {
    throw new AlecaStatsError(
      'La réponse d’AlecaFrame n’est pas au format attendu. Vérifiez qu’il s’agit d’un jeton public « Stats ».',
      'format',
    );
  }

  const generalDataPoints = (Array.isArray(rawPoints) ? rawPoints : [])
    .slice(0, MAX_DATA_POINTS)
    .map(normalizeDataPoint)
    .filter((entry): entry is AlecaDataPoint => entry !== null);
  const trades = (Array.isArray(rawTrades) ? rawTrades : [])
    .slice(0, MAX_TRADES)
    .map(normalizeTrade)
    .filter((entry): entry is AlecaTrade => entry !== null);

  return {
    generalDataPoints,
    trades,
    lastUpdate: typeof payload.lastUpdate === 'string' ? payload.lastUpdate : null,
    userHash: typeof payload.userHash === 'string' ? payload.userHash : null,
    publicParts: finiteOrNull(payload.publicParts),
    usernameWhenPublic: typeof payload.usernameWhenPublic === 'string' ? payload.usernameWhenPublic : null,
  };
}

function errorFromResponse(raw: RawApiResponse): AlecaStatsError {
  let detail = '';
  try {
    const parsed: unknown = JSON.parse(rawToText(raw));
    if (isRecord(parsed)) {
      detail = [parsed.detail, parsed.message, parsed.title, parsed.error]
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .join(' ');
    }
  } catch {
    // Corps non JSON : le statut suffit.
  }
  const lower = detail.toLowerCase();
  if (raw.status === 429) {
    return new AlecaStatsError('AlecaFrame limite les requêtes (1 requête/s). Réessayez dans quelques secondes.', 'server');
  }
  if (
    lower.includes('invalid token') ||
    (lower.includes('token') && /(invalid|expired|not found|refus|invalide|expir)/i.test(lower)) ||
    raw.status === 401 ||
    raw.status === 403
  ) {
    return new AlecaStatsError(
      'Jeton refusé par AlecaFrame. Vérifiez qu’il s’agit d’un jeton public « Stats » valide, avec les sections souhaitées (platine, ducats, crédits, échanges…).',
      'invalid',
    );
  }
  if (raw.status === 404) {
    return new AlecaStatsError('Le service de statistiques publiques d’AlecaFrame est introuvable (404).', 'server');
  }
  return new AlecaStatsError(`AlecaFrame n’a pas pu répondre correctement (HTTP ${raw.status}).`, 'server');
}

/** Décode une réponse brute de l'API Stats publique AlecaFrame. */
export function decodeAlecaStatsResponse(raw: RawApiResponse): AlecaPublicStats {
  if (raw.status >= 400) throw errorFromResponse(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawToText(raw));
  } catch {
    throw new AlecaStatsError(
      'La réponse d’AlecaFrame n’est pas un JSON valide. Vérifiez le jeton public puis réessayez.',
      'format',
    );
  }
  return normalizeAlecaPublicStats(parsed);
}

/** Récupère les statistiques publiques AlecaFrame. Le jeton n'apparaît jamais dans les erreurs. */
export async function fetchAlecaPublicStats(token: string): Promise<AlecaPublicStats> {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new AlecaStatsError('Collez d’abord un jeton public AlecaFrame « Stats ».', 'empty');
  }
  let raw: RawApiResponse;
  try {
    raw = await apiRequest(`${ALECA_STATS_URL}?token=${encodeURIComponent(trimmed)}`, { ttlSeconds: 0 });
  } catch {
    throw new AlecaStatsError('Impossible de joindre AlecaFrame. Vérifiez votre connexion puis réessayez.', 'network');
  }
  return decodeAlecaStatsResponse(raw);
}

/* ------------------------------------------------------------------ */
/* Synthèse                                                            */
/* ------------------------------------------------------------------ */

export function latestDataPoint(stats: AlecaPublicStats): AlecaDataPoint | null {
  if (stats.generalDataPoints.length === 0) return null;
  return stats.generalDataPoints[stats.generalDataPoints.length - 1] ?? null;
}

export function earliestDataPoint(stats: AlecaPublicStats): AlecaDataPoint | null {
  return stats.generalDataPoints[0] ?? null;
}

export function tradeTypeLabel(type: number | null): string {
  if (type === 0) return 'Vente';
  if (type === 1) return 'Achat';
  if (type === 2) return 'Échange';
  return 'Transaction';
}

export interface TradeSummary {
  total: number;
  sales: number;
  purchases: number;
  exchanges: number;
  volumePlat: number;
  topItems: Array<{ name: string; count: number; platLinked: number }>;
}

/** Synthèse des échanges : comptes, volume de platine et objets les plus échangés. */
export function summarizeTrades(trades: AlecaTrade[]): TradeSummary {
  let sales = 0;
  let purchases = 0;
  let exchanges = 0;
  let volumePlat = 0;
  const items = new Map<string, { name: string; count: number; trades: number }>();

  for (const trade of trades) {
    if (trade.type === 0) sales += 1;
    else if (trade.type === 1) purchases += 1;
    else exchanges += 1;
    if (trade.totalPlat !== null) volumePlat += Math.abs(trade.totalPlat);
    const seen = new Set<string>();
    for (const object of [...trade.tx, ...trade.rx]) {
      // Le platine et les crédits sont des moyens de paiement, pas des objets échangés.
      const label = `${object.name} ${object.displayName}`.toLowerCase();
      if (label.includes('platinum') || label.includes('credits')) continue;
      const key = object.name;
      const entry = items.get(key) ?? { name: object.displayName || object.name, count: 0, trades: 0 };
      entry.count += object.count;
      if (!seen.has(key)) {
        entry.trades += 1;
        seen.add(key);
      }
      items.set(key, entry);
    }
  }

  const topItems = [...items.values()]
    .sort((a, b) => b.trades - a.trades || b.count - a.count || a.name.localeCompare(b.name, 'fr'))
    .slice(0, 6)
    .map((entry) => ({ name: entry.name, count: entry.count, platLinked: entry.trades }));

  return { total: trades.length, sales, purchases, exchanges, volumePlat, topItems };
}
