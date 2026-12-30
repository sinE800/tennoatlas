/**
 * Exécution encadrée d'un plan d'annonces Warframe Market.
 *
 * Le runner n'est appelé qu'après confirmation explicite de l'utilisateur. Il envoie
 * les écritures une par une, avec un délai de 700 ms entre chaque appel (moins de
 * 3 requêtes/s), sans parallélisme ni relance automatique en cas de 429, 509 ou 401.
 */

import { createMarketOrder, updateMarketOrder } from '../marketAuth';
import type { AutoPlanAction } from './autoTraderModel';

/** Délai entre deux écritures : 1,43 requête/s, sous la limite de 3 requêtes/s. */
export const AUTO_WRITE_DELAY_MS = 700;

export type AutoRunStopReason = 'cancelled' | 'unauthorized' | 'rate-limit' | null;

export interface AutoRunStepResult {
  action: AutoPlanAction;
  status: 'done' | 'error' | 'skipped';
  error?: string;
}

export interface AutoRunResult {
  results: AutoRunStepResult[];
  completed: number;
  failed: number;
  skipped: number;
  stoppedReason: AutoRunStopReason;
}

export interface RunAutoPlanOptions {
  token: string;
  actions: AutoPlanAction[];
  signal?: AbortSignal;
  delayMs?: number;
  onProgress?: (done: number, total: number, action: AutoPlanAction) => void;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  createOrder?: typeof createMarketOrder;
  updateOrder?: typeof updateMarketOrder;
}

function createAbortError(): Error {
  const error = new Error('Envoi annulé.');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || error.message === 'Envoi annulé.')
  );
}

/** Attente annulable entre deux écritures. */
function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === 'string' && error.trim()) return error.trim();
  return 'Erreur lors de la mise à jour de l’annonce.';
}

function errorStatus(error: unknown): number | null {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && Number.isFinite(status)) return status;
  }
  return null;
}

/** Classe les erreurs qui doivent interrompre tout le lot, sans nouvelle tentative. */
function classifyStop(error: unknown): 'unauthorized' | 'rate-limit' | null {
  const status = errorStatus(error);
  const message = errorMessage(error);
  if (status === 401 || /session warframe market expirée|\b401\b/i.test(message)) {
    return 'unauthorized';
  }
  if (
    status === 429 ||
    status === 509 ||
    /limite de requêtes|trop de connexions|\b429\b|\b509\b/i.test(message)
  ) {
    return 'rate-limit';
  }
  return null;
}

/**
 * Exécute les actions `create` et `update` d'un plan, séquentiellement et à cadence lente.
 * Une erreur isolée sur une annonce n'arrête pas le lot ; 401, 429 et 509 l'arrêtent net.
 */
export async function runAutoPlan(options: RunAutoPlanOptions): Promise<AutoRunResult> {
  const {
    token,
    actions,
    signal,
    delayMs = AUTO_WRITE_DELAY_MS,
    onProgress,
    sleep = defaultSleep,
    createOrder = createMarketOrder,
    updateOrder = updateMarketOrder,
  } = options;

  const total = actions.length;
  const results: AutoRunStepResult[] = [];
  let completed = 0;
  let failed = 0;
  let skipped = 0;
  let stoppedReason: AutoRunStopReason = null;
  let writesAttempted = 0;

  const record = (
    action: AutoPlanAction,
    status: AutoRunStepResult['status'],
    error?: string,
  ): void => {
    const step: AutoRunStepResult = error ? { action, status, error } : { action, status };
    results.push(step);
    if (status === 'done') completed += 1;
    else if (status === 'error') failed += 1;
    else skipped += 1;
    onProgress?.(results.length, total, action);
  };

  for (const action of actions) {
    if (stoppedReason !== null) {
      record(action, 'skipped');
      continue;
    }
    if (action.kind !== 'create' && action.kind !== 'update') {
      record(action, 'skipped');
      continue;
    }
    if (signal?.aborted) {
      stoppedReason = 'cancelled';
      record(action, 'skipped');
      continue;
    }

    // Une seule écriture à la fois : on attend avant chaque appel, sauf le premier.
    if (writesAttempted > 0) {
      try {
        await sleep(delayMs, signal);
      } catch {
        stoppedReason = 'cancelled';
        record(action, 'skipped');
        continue;
      }
      if (signal?.aborted) {
        stoppedReason = 'cancelled';
        record(action, 'skipped');
        continue;
      }
    }

    writesAttempted += 1;
    try {
      if (action.kind === 'create') {
        await createOrder(token, {
          itemId: action.itemId,
          type: action.side,
          platinum: action.price,
          quantity: action.quantity,
          visible: true,
          rank: action.rank,
          perTrade: action.bulkTradable ? 1 : undefined,
        });
      } else {
        if (!action.orderId) {
          throw new Error('Annonce introuvable pour la mise à jour.');
        }
        await updateOrder(token, action.orderId, { platinum: action.price });
      }
      record(action, 'done');
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) {
        stoppedReason = 'cancelled';
        record(action, 'skipped');
        continue;
      }
      const stop = classifyStop(error);
      record(action, 'error', errorMessage(error));
      if (stop !== null) stoppedReason = stop;
    }
  }

  return { results, completed, failed, skipped, stoppedReason };
}
