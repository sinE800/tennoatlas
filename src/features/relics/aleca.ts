/**
 * Intégration de l'API publique AlecaFrame (inventaire de reliques).
 *
 * Endpoint : GET https://stats.alecaframe.com/api/stats/public/getRelicInventory?publicToken=…
 * Format après décodage base64 / binaire :
 *   uint32 LE  nombre d'entrées
 *   puis 9 octets par entrée :
 *     uint8   type (0 Lith, 1 Meso, 2 Neo, 3 Axi, 4 Requiem)
 *     uint8   raffinement (0 Intact, 1 Exceptional, 2 Flawless, 3 Radiant, 4→Exceptional, 5→Flawless, 6→Radiant)
 *     char[3] code ASCII (ex. « A1 »)
 *     uint32 LE quantité
 */

import { apiRequest, base64ToBytes, rawToBytes, rawToText, type RawApiResponse } from '@/lib/http';
import type { RelicInventoryEntry, RelicRefinement, RelicTier } from '@/lib/types';
import { clearRelicToken } from './alecaToken';

export const ALECA_RELIC_URL = 'https://stats.alecaframe.com/api/stats/public/getRelicInventory';

export type RelicImportErrorCode = 'empty' | 'invalid' | 'network' | 'format' | 'server';

export class RelicImportError extends Error {
  readonly code: RelicImportErrorCode;

  constructor(message: string, code: RelicImportErrorCode) {
    super(message);
    this.name = 'RelicImportError';
    this.code = code;
  }
}

const TIER_BY_INDEX: Array<RelicTier | undefined> = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
const REFINEMENT_BY_INDEX: Array<RelicRefinement | undefined> = [
  'Intact',
  'Exceptional',
  'Flawless',
  'Radiant',
  'Exceptional',
  'Flawless',
  'Radiant',
];
const TIER_ORDER: RelicTier[] = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
const MAX_RELIC_ENTRIES = 5000;

function formatError(): RelicImportError {
  return new RelicImportError(
    'La réponse d’AlecaFrame n’est pas au format attendu. Vérifiez que le jeton est bien un jeton public avec l’accès « reliques ».',
    'format',
  );
}

function compareEntries(a: RelicInventoryEntry, b: RelicInventoryEntry): number {
  const tierDiff = TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier);
  if (tierDiff !== 0) return tierDiff;
  return a.code.localeCompare(b.code, 'fr', { numeric: true, sensitivity: 'base' });
}

function normalizeEntries(entries: RelicInventoryEntry[]): RelicInventoryEntry[] {
  const merged = new Map<string, RelicInventoryEntry>();
  for (const entry of entries) {
    if (!Number.isFinite(entry.count) || entry.count <= 0) continue;
    const key = `${entry.tier}|${entry.refinement}|${entry.code}`;
    const previous = merged.get(key);
    if (previous) {
      previous.count += Math.trunc(entry.count);
    } else {
      merged.set(key, { ...entry, count: Math.trunc(entry.count) });
    }
  }
  return [...merged.values()].sort(compareEntries);
}

/** Décode le corps binaire (little endian) de l'inventaire de reliques. */
export function parseRelicInventoryBinary(bytes: Uint8Array): RelicInventoryEntry[] {
  if (bytes.length < 4) throw formatError();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(0, true);
  if (count > MAX_RELIC_ENTRIES) throw formatError();
  const expectedLength = 4 + count * 9;
  if (bytes.length < expectedLength) throw formatError();

  const entries: RelicInventoryEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    const offset = 4 + index * 9;
    const tier = TIER_BY_INDEX[bytes[offset]];
    const refinement = REFINEMENT_BY_INDEX[bytes[offset + 1]];
    if (!tier || !refinement) throw formatError();

    let code = '';
    for (let charIndex = 0; charIndex < 3; charIndex += 1) {
      const byte = bytes[offset + 2 + charIndex];
      if (byte === 0) continue;
      if (byte < 0x20 || byte > 0x7e) throw formatError();
      code += String.fromCharCode(byte);
    }
    code = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,3}$/.test(code)) throw formatError();

    const quantity = view.getUint32(offset + 5, true);
    if (quantity === 0) continue;
    entries.push({ tier, refinement, code, name: `${tier} ${code}`, count: quantity });
  }

  return normalizeEntries(entries);
}

function tryParseBinary(bytes: Uint8Array): RelicInventoryEntry[] | null {
  if (bytes.length < 4) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(0, true);
  if (count > MAX_RELIC_ENTRIES) return null;
  const expectedLength = 4 + count * 9;
  if (bytes.length < expectedLength) return null;
  // Tolère uniquement un remplissage nul final (padding de transport).
  for (let index = expectedLength; index < bytes.length; index += 1) {
    if (bytes[index] !== 0) return null;
  }
  try {
    return parseRelicInventoryBinary(bytes.subarray(0, expectedLength));
  } catch {
    return null;
  }
}

function normalizeBase64(payload: string): string {
  return payload
    .trim()
    .replace(/^data:[^;,]+;base64,/i, '')
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
}

function decodeBase64Payload(payload: string): Uint8Array {
  const clean = normalizeBase64(payload);
  if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) throw formatError();
  const padded = clean.length % 4 === 0 ? clean : clean + '='.repeat(4 - (clean.length % 4));
  try {
    return base64ToBytes(padded);
  } catch {
    throw formatError();
  }
}

function extractBase64FromJson(text: string): string | Uint8Array | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (typeof parsed === 'string') return parsed;
  if (Array.isArray(parsed) && parsed.every((value) => typeof value === 'number' && value >= 0 && value <= 255)) {
    return new Uint8Array(parsed as number[]);
  }
  if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    for (const key of ['base64', 'relics', 'inventory', 'data', 'payload']) {
      const candidate = record[key];
      if (typeof candidate === 'string' && candidate.trim()) return candidate;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const nested = candidate as Record<string, unknown>;
        for (const nestedKey of ['base64', 'relics', 'inventory', 'data']) {
          const value = nested[nestedKey];
          if (typeof value === 'string' && value.trim()) return value;
        }
      }
    }
  }
  return null;
}

/** Décode une charge utile texte : base64 brut, chaîne JSON base64, ou base64 enveloppé dans un objet. */
function decodeTextPayload(text: string): RelicInventoryEntry[] {
  let payload = text.replace(/^\uFEFF/, '').trim();
  if (!payload) throw formatError();

  if (payload.startsWith('{') || payload.startsWith('[') || payload.startsWith('"')) {
    const candidate = extractBase64FromJson(payload);
    if (candidate === null) throw formatError();
    if (candidate instanceof Uint8Array) {
      const entries = tryParseBinary(candidate);
      if (!entries) throw formatError();
      return entries;
    }
    payload = candidate;
  }

  const bytes = decodeBase64Payload(payload);
  try {
    return parseRelicInventoryBinary(bytes);
  } catch {
    throw formatError();
  }
}

function errorFromResponse(raw: RawApiResponse): RelicImportError {
  let detail = '';
  try {
    const parsed: unknown = JSON.parse(rawToText(raw));
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      detail = [record.detail, record.message, record.title, record.error]
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .join(' ');
    }
  } catch {
    // Corps non JSON : le statut suffit.
  }

  const lower = detail.toLowerCase();
  if (raw.status === 429) {
    return new RelicImportError('AlecaFrame limite les requêtes (1 requête/s). Réessayez dans quelques secondes.', 'server');
  }
  if (
    lower.includes('invalid token') ||
    lower.includes('token') && /(invalid|expired|not found|refus|invalide|expir)/i.test(lower) ||
    raw.status === 401 ||
    raw.status === 403
  ) {
    return new RelicImportError(
      'Jeton refusé par AlecaFrame. Vérifiez qu’il s’agit d’un jeton public avec l’accès « reliques » activé, puis réessayez.',
      'invalid',
    );
  }
  if (raw.status === 404) {
    return new RelicImportError('Le service d’inventaire de reliques d’AlecaFrame est introuvable (404).', 'server');
  }
  return new RelicImportError(`AlecaFrame n’a pas pu répondre correctement (HTTP ${raw.status}).`, 'server');
}

/** Décode une réponse brute (binaire ou texte base64) de l'API reliques AlecaFrame. */
export function decodeRelicInventoryResponse(raw: RawApiResponse): RelicInventoryEntry[] {
  if (raw.status >= 400) throw errorFromResponse(raw);
  try {
    if (raw.base64) {
      const bytes = rawToBytes(raw);
      const direct = tryParseBinary(bytes);
      if (direct) return direct;
      const asText = new TextDecoder('utf-8').decode(bytes);
      return decodeTextPayload(asText);
    }
    return decodeTextPayload(raw.body);
  } catch (error) {
    if (error instanceof RelicImportError) throw error;
    throw formatError();
  }
}

/** Récupère et décode l'inventaire de reliques à partir d'un jeton public AlecaFrame. */
export async function fetchRelicInventory(token: string): Promise<RelicInventoryEntry[]> {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new RelicImportError('Collez votre jeton public AlecaFrame pour importer vos reliques.', 'empty');
  }
  if (trimmed.length < 8 || trimmed.length > 4096) {
    throw new RelicImportError('Ce jeton ne ressemble pas à un jeton public AlecaFrame valide.', 'invalid');
  }

  let raw: RawApiResponse;
  try {
    const url = `${ALECA_RELIC_URL}?publicToken=${encodeURIComponent(trimmed)}`;
    raw = await apiRequest(url, { ttlSeconds: 10, headers: { Accept: 'application/json, application/octet-stream' } });
  } catch {
    // Ne jamais relayer l'URL : elle contient le jeton.
    throw new RelicImportError(
      'Impossible de joindre l’API AlecaFrame. Vérifiez votre connexion puis réessayez.',
      'network',
    );
  }
  return decodeRelicInventoryResponse(raw);
}

/* ------------------------------------------------------------------ */
/* Exemple de démonstration (clairement étiqueté dans l'interface)     */
/* ------------------------------------------------------------------ */

export const DEMO_RELIC_INVENTORY: RelicInventoryEntry[] = normalizeEntries([
  { tier: 'Lith', refinement: 'Intact', code: 'P10', name: 'Lith P10', count: 6 },
  { tier: 'Lith', refinement: 'Exceptional', code: 'P10', name: 'Lith P10', count: 2 },
  { tier: 'Meso', refinement: 'Intact', code: 'C5', name: 'Meso C5', count: 5 },
  { tier: 'Meso', refinement: 'Flawless', code: 'C5', name: 'Meso C5', count: 2 },
  { tier: 'Neo', refinement: 'Intact', code: 'K3', name: 'Neo K3', count: 4 },
  { tier: 'Neo', refinement: 'Radiant', code: 'K3', name: 'Neo K3', count: 1 },
  { tier: 'Axi', refinement: 'Intact', code: 'A1', name: 'Axi A1', count: 4 },
  { tier: 'Axi', refinement: 'Radiant', code: 'A1', name: 'Axi A1', count: 1 },
  { tier: 'Requiem', refinement: 'Radiant', code: 'I', name: 'Requiem I', count: 1 },
]);

/* ------------------------------------------------------------------ */
/* Persistance de session (inventaire, sans secret)                    */
/* ------------------------------------------------------------------ */

export interface RelicSnapshot {
  entries: RelicInventoryEntry[];
  importedAt: number;
  isDemo: boolean;
}

const SNAPSHOT_KEY = 'tennoscope.aleca.relicSnapshot';

function snapshotStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isValidEntry(value: unknown): value is RelicInventoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.tier === 'string' &&
    TIER_ORDER.includes(entry.tier as RelicTier) &&
    typeof entry.refinement === 'string' &&
    ['Intact', 'Exceptional', 'Flawless', 'Radiant'].includes(entry.refinement) &&
    typeof entry.code === 'string' &&
    entry.code.length > 0 &&
    entry.code.length <= 3 &&
    typeof entry.name === 'string' &&
    typeof entry.count === 'number' &&
    Number.isFinite(entry.count) &&
    entry.count >= 0 &&
    entry.count <= 1_000_000
  );
}

export function saveRelicSnapshot(snapshot: RelicSnapshot): void {
  try {
    snapshotStorage()?.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Stockage de session indisponible : l'inventaire reste en mémoire.
  }
}

export function loadRelicSnapshot(): RelicSnapshot | null {
  const storage = snapshotStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.entries) || !record.entries.every(isValidEntry)) return null;
    const importedAt = typeof record.importedAt === 'number' && Number.isFinite(record.importedAt) ? record.importedAt : Date.now();
    return {
      entries: normalizeEntries(record.entries.slice(0, MAX_RELIC_ENTRIES)),
      importedAt,
      isDemo: record.isDemo === true,
    };
  } catch {
    return null;
  }
}

export function clearRelicSnapshot(): void {
  try {
    snapshotStorage()?.removeItem(SNAPSHOT_KEY);
  } catch {
    // Rien à nettoyer.
  }
}

/** Efface le jeton relique et l'inventaire de session associé. */
export function clearStoredRelicSession(): void {
  clearRelicToken();
  clearRelicSnapshot();
}
