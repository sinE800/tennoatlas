/**
 * Jetons publics AlecaFrame — stockage éphémère uniquement (sessionStorage).
 * Aucun jeton n'est écrit dans le localStorage, exporté ou journalisé.
 */

export type AlecaTokenKind = 'relicToken' | 'statsToken';

const STORAGE_KEYS: Record<AlecaTokenKind, string> = {
  relicToken: 'tennoscope.aleca.relicToken',
  statsToken: 'tennoscope.aleca.statsToken',
};

function session(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function getAlecaToken(kind: AlecaTokenKind): string {
  try {
    return session()?.getItem(STORAGE_KEYS[kind]) ?? '';
  } catch {
    return '';
  }
}

export function setAlecaToken(kind: AlecaTokenKind, token: string): void {
  const value = token.trim();
  if (!value) {
    clearAlecaToken(kind);
    return;
  }
  try {
    session()?.setItem(STORAGE_KEYS[kind], value);
  } catch {
    // Stockage de session indisponible : le jeton reste en mémoire du composant.
  }
}

export function clearAlecaToken(kind: AlecaTokenKind): void {
  try {
    session()?.removeItem(STORAGE_KEYS[kind]);
  } catch {
    // Rien à nettoyer.
  }
}

export function hasAlecaToken(kind: AlecaTokenKind): boolean {
  return getAlecaToken(kind).length > 0;
}

export const getRelicToken = (): string => getAlecaToken('relicToken');
export const setRelicToken = (token: string): void => setAlecaToken('relicToken', token);
export const clearRelicToken = (): void => clearAlecaToken('relicToken');

export const getStatsToken = (): string => getAlecaToken('statsToken');
export const setStatsToken = (token: string): void => setAlecaToken('statsToken', token);
export const clearStatsToken = (): void => clearAlecaToken('statsToken');
