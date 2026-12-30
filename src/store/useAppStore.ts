import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Language, MarketProfile, Platform } from '@/lib/types';
import { PRIME_LEGACY_KEY_MAP } from '@/features/inventory/primeKeyMigration';
import {
  MAX_CRAFT_QUANTITY,
  MAX_FOUNDRY_GOALS,
  MAX_FOUNDRY_JOBS,
  MAX_GOAL_QUANTITY,
  MAX_INVENTORY_COUNT,
  MAX_INVENTORY_ENTRIES,
  isForbiddenInventoryKey,
  requiredForComponents,
  sanitizeFoundryGoals,
  sanitizeFoundryJobs,
  sanitizeInventory,
  type FoundryConsumed,
  type FoundryGoal,
  type FoundryGoalInput,
  type FoundryJob,
  type FoundryStartInput,
  type FoundryStartResult,
} from '@/features/foundry/foundryModel';

export interface OverlayPreferences {
  opacity: number;
  clickThrough: boolean;
  compact: boolean;
  showCycles: boolean;
  showFissures: boolean;
  showTrader: boolean;
}

export interface TrackedMarketItem {
  slug: string;
  name: string;
  icon?: string;
  addedAt: number;
}

export interface MarketSession {
  token: string;
  user: MarketProfile;
  savedAt: number;
}

export interface TradeJournalEntry {
  id: string;
  name: string;
  slug?: string;
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  status: 'open' | 'sold';
  createdAt: number;
  soldAt?: number;
}

export interface TradeJournalInput {
  name: string;
  slug?: string;
  buyPrice: number;
  sellPrice: number;
  quantity: number;
}

export interface PriceAlert {
  id: string;
  slug: string;
  name: string;
  icon?: string;
  /** `buy` : acheter sous la cible ; `sell` : vendre au-dessus de la cible. */
  direction: 'buy' | 'sell';
  target: number;
  /** Rang surveillé pour les mods et arcanes. */
  rank?: number;
  createdAt: number;
}

export interface PriceAlertInput {
  slug: string;
  name: string;
  icon?: string;
  direction: 'buy' | 'sell';
  target: number;
  rank?: number;
}

export interface AppSettings {
  platform: Platform;
  language: Language;
  displayName: string;
  refreshSeconds: number;
  overlay: OverlayPreferences;
}

export type PortableAppData = Partial<{
  platform: Platform;
  language: Language;
  displayName: string;
  refreshSeconds: number;
  overlay: Partial<OverlayPreferences>;
  favorites: string[];
  tracked: TrackedMarketItem[];
  mastered: string[];
  owned: string[];
  inventory: Record<string, number>;
  foundryGoals: FoundryGoal[];
  foundryJobs: FoundryJob[];
  marketSession: MarketSession | null;
  tradeJournal: TradeJournalEntry[];
  priceAlerts: PriceAlert[];
}>;

export interface AppState extends AppSettings {
  /** Slugs d'objets suivis sur le marché. */
  favorites: string[];
  /** Objets suivis avec leur nom et icône (pour la veille marché). */
  tracked: TrackedMarketItem[];
  /** uniqueNames d'objets maîtrisés (arsenal). */
  mastered: string[];
  /** uniqueNames d'objets possédés (arsenal). */
  owned: string[];
  /** Stock local déclaré : uniqueName → quantité (ressources, composants, blueprints). */
  inventory: Record<string, number>;
  /** Objectifs de fabrication suivis (pour calculer ce qu'il manque). */
  foundryGoals: FoundryGoal[];
  /** Fabrications lancées localement, avec leur échéance. */
  foundryJobs: FoundryJob[];
  /** Session Warframe Market (jeton JWT uniquement, jamais le mot de passe). */
  marketSession: MarketSession | null;
  /** Journal local des achats et reventes pour suivre les profits. */
  tradeJournal: TradeJournalEntry[];
  /** Alertes de prix locales (vérifiées quand l'application est ouverte). */
  priceAlerts: PriceAlert[];

  setPlatform: (platform: Platform) => void;
  setLanguage: (language: Language) => void;
  setDisplayName: (displayName: string) => void;
  setRefreshSeconds: (seconds: number) => void;
  setOverlayPreferences: (patch: Partial<OverlayPreferences>) => void;
  toggleFavorite: (slug: string) => void;
  isFavorite: (slug: string) => boolean;
  toggleTracked: (item: Omit<TrackedMarketItem, 'addedAt'>) => void;
  removeTracked: (slug: string) => void;
  toggleMastered: (uniqueName: string) => void;
  toggleOwned: (uniqueName: string) => void;
  setInventoryCount: (uniqueName: string, count: number) => void;
  adjustInventory: (uniqueName: string, delta: number) => void;
  /** Import local : complète avec le maximum actuel/entrant, ou remplace tout l'inventaire. */
  applyInventory: (entries: Record<string, number>, mode: 'merge' | 'replace') => void;
  /** Retourne false si la limite de 24 objectifs est atteinte. */
  addFoundryGoal: (goal: FoundryGoalInput) => boolean;
  removeFoundryGoal: (id: string) => void;
  setFoundryGoalQuantity: (id: string, quantity: number) => void;
  startFoundryJobs: (input: FoundryStartInput, now?: number) => FoundryStartResult;
  claimFoundryJob: (id: string, now?: number) => boolean;
  cancelFoundryJob: (id: string) => boolean;
  setMarketSession: (session: { token: string; user: MarketProfile } | null) => void;
  addJournalEntry: (entry: TradeJournalInput) => void;
  markJournalEntrySold: (id: string, sellPrice?: number) => void;
  removeJournalEntry: (id: string) => void;
  /** Retourne false si la limite de 24 alertes est atteinte (hors mise à jour d’une alerte existante). */
  addPriceAlert: (alert: PriceAlertInput) => boolean;
  removePriceAlert: (id: string) => void;
  resetProgress: () => void;
  resetAll: () => void;
  /** Import contrôlé de données locales (sans jetons ni secrets). */
  importData: (data: PortableAppData) => void;
}

export function defaultOverlayPreferences(): OverlayPreferences {
  return {
    opacity: 0.92,
    clickThrough: false,
    compact: false,
    showCycles: true,
    showFissures: true,
    showTrader: true,
  };
}

const PLATFORMS: Platform[] = ['pc', 'ps4', 'xb1', 'swi'];
const LANGUAGES: Language[] = ['fr', 'en'];

function clampOverlayOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0.92;
  return Math.min(1, Math.max(0.5, value));
}

/** Assainit les préférences de superposition (stockage local ou import). */
export function sanitizeOverlayPreferences(value: unknown): OverlayPreferences {
  const defaults = defaultOverlayPreferences();
  if (!value || typeof value !== 'object') return defaults;
  const raw = value as Partial<Record<keyof OverlayPreferences, unknown>>;
  const bool = (key: 'clickThrough' | 'compact' | 'showCycles' | 'showFissures' | 'showTrader'): boolean =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : defaults[key];
  return {
    opacity: clampOverlayOpacity(raw.opacity),
    clickThrough: bool('clickThrough'),
    compact: bool('compact'),
    showCycles: bool('showCycles'),
    showFissures: bool('showFissures'),
    showTrader: bool('showTrader'),
  };
}

/** Liste de chaînes non vides, sans doublon, bornée en nombre et en longueur. */
function sanitizeStringList(value: unknown, max = 2000): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const clean = entry.trim().slice(0, 400);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function sanitizeTracked(value: unknown): TrackedMarketItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: TrackedMarketItem[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<TrackedMarketItem>;
    if (typeof entry.slug !== 'string' || typeof entry.name !== 'string') continue;
    const slug = entry.slug.trim().slice(0, 200);
    const name = entry.name.trim().slice(0, 120);
    if (!slug || !name || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      slug,
      name,
      icon: typeof entry.icon === 'string' ? entry.icon : undefined,
      addedAt: typeof entry.addedAt === 'number' && Number.isFinite(entry.addedAt) ? entry.addedAt : Date.now(),
    });
    if (out.length >= 24) break;
  }
  return out;
}

export function defaultSettings(): AppSettings {
  return {
    platform: 'pc',
    language: 'fr',
    displayName: 'Tenno',
    refreshSeconds: 60,
    overlay: defaultOverlayPreferences(),
  };
}

const PERSIST_KEY = 'tennoatlas:v1';
const LEGACY_PERSIST_KEY = 'tennoscope:v1';

/** Reprend les données locales enregistrées par la version 0.0.1 au premier lancement. */
function migrateLegacyStorage(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (localStorage.getItem(PERSIST_KEY)) return;
    const legacy = localStorage.getItem(LEGACY_PERSIST_KEY);
    if (!legacy) return;
    localStorage.setItem(PERSIST_KEY, legacy);
    localStorage.removeItem(LEGACY_PERSIST_KEY);
  } catch {
    // Stockage local indisponible : le magasin démarre avec les valeurs par défaut.
  }
}

migrateLegacyStorage();

function makeId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID()}`;
    }
  } catch {
    // crypto.randomUUID indisponible (contexte non sécurisé) : repli ci-dessous.
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function clampInventoryCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.min(MAX_INVENTORY_COUNT, Math.max(0, Math.floor(count)));
}

export function sanitizePriceAlerts(value: unknown): PriceAlert[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const alerts: PriceAlert[] = [];
  const seenIds = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<PriceAlert>;
    if (typeof entry.id !== 'string' || !entry.id.trim() || typeof entry.slug !== 'string' || !entry.slug.trim()) {
      continue;
    }
    if (typeof entry.name !== 'string' || !entry.name.trim()) continue;
    if (entry.direction !== 'buy' && entry.direction !== 'sell') continue;
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    const target = typeof entry.target === 'number' && Number.isFinite(entry.target) ? Math.round(entry.target) : 0;
    if (target < 1) continue;
    alerts.push({
      id: entry.id,
      slug: entry.slug,
      name: entry.name.slice(0, 120),
      icon: typeof entry.icon === 'string' ? entry.icon : undefined,
      direction: entry.direction,
      target: Math.min(999_999, target),
      rank: typeof entry.rank === 'number' && Number.isFinite(entry.rank) ? Math.max(0, Math.round(entry.rank)) : undefined,
      createdAt: typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt) ? entry.createdAt : Date.now(),
    });
  }
  return alerts.slice(0, 24);
}

export function sanitizeJournal(value: unknown): TradeJournalEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries: TradeJournalEntry[] = [];
  const seenIds = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<TradeJournalEntry>;
    if (typeof entry.id !== 'string' || !entry.id.trim()) continue;
    if (typeof entry.name !== 'string' || !entry.name.trim()) continue;
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    const num = (input: unknown, fallback: number) =>
      typeof input === 'number' && Number.isFinite(input) ? input : fallback;
    entries.push({
      id: entry.id,
      name: entry.name.slice(0, 120),
      slug: typeof entry.slug === 'string' ? entry.slug : undefined,
      buyPrice: Math.min(999_999, Math.max(0, Math.round(num(entry.buyPrice, 0)))),
      sellPrice: Math.min(999_999, Math.max(0, Math.round(num(entry.sellPrice, 0)))),
      quantity: Math.min(9999, Math.max(1, Math.round(num(entry.quantity, 1)))),
      status: entry.status === 'sold' ? 'sold' : 'open',
      createdAt: num(entry.createdAt, Date.now()),
      soldAt: typeof entry.soldAt === 'number' && Number.isFinite(entry.soldAt) ? entry.soldAt : undefined,
    });
  }
  return entries.slice(0, 200);
}

/**
 * Migre les anciennes clés de composants Prime (`…Blueprint`) vers la clé
 * canonique `…Component` attendue par la Forge et l’onglet Prime. Si les deux
 * clés coexistent, les quantités sont additionnées (plafonnées).
 */
export function migrateLegacyPrimeKeys(inventory: Record<string, number>): Record<string, number> {
  let changed = false;
  const next = { ...inventory };
  for (const [legacy, canonical] of Object.entries(PRIME_LEGACY_KEY_MAP)) {
    if (!Object.prototype.hasOwnProperty.call(next, legacy)) continue;
    const value = next[legacy];
    delete next[legacy];
    next[canonical] = Math.min(MAX_INVENTORY_COUNT, (next[canonical] ?? 0) + value);
    changed = true;
  }
  return changed ? next : inventory;
}

function withInventoryCount(inventory: Record<string, number>, uniqueName: string, count: number): Record<string, number> {
  if (isForbiddenInventoryKey(uniqueName)) return inventory;
  const next = { ...inventory };
  const clean = clampInventoryCount(count);
  if (clean <= 0) {
    delete next[uniqueName];
    return next;
  }
  // Le plafond de 5 000 entrées s’applique aussi à la saisie manuelle :
  // au-delà, une nouvelle clé serait perdue au prochain rechargement.
  if (!Object.prototype.hasOwnProperty.call(inventory, uniqueName) && Object.keys(inventory).length >= MAX_INVENTORY_ENTRIES) {
    return inventory;
  }
  next[uniqueName] = clean;
  return next;
}

/** Un jeton JWT expiré n’est jamais réutilisé au rechargement. */
function isExpiredMarketToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp) && payload.exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

/**
 * Synchronise le magasin entre les fenêtres (principale et superposition).
 * Les onglets navigateur reçoivent l’événement `storage` ; les webviews Tauri
 * sont rattrapées par une lecture périodique du stockage local.
 */
export function startCrossWindowSync(intervalMs = 1500): () => void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return () => undefined;
  let lastRaw: string | null = null;
  try {
    lastRaw = localStorage.getItem(PERSIST_KEY);
  } catch {
    return () => undefined;
  }
  let rehydrating = false;
  const sync = () => {
    if (rehydrating) return;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(PERSIST_KEY);
    } catch {
      return;
    }
    if (raw === lastRaw) return;
    lastRaw = raw;
    if (raw === null) return;
    rehydrating = true;
    void useAppStore.persist
      .rehydrate()
      .catch(() => undefined)
      .finally(() => {
        let current: string | null = null;
        try {
          current = localStorage.getItem(PERSIST_KEY);
        } catch {
          current = raw;
        }
        lastRaw = current;
        rehydrating = false;
        // Une autre fenêtre a écrit pendant la réhydratation : on relit sans attendre le tick.
        if (current !== null && current !== raw) sync();
      });
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PERSIST_KEY) sync();
  };
  window.addEventListener('storage', onStorage);
  const timer = window.setInterval(sync, Math.max(500, intervalMs));
  return () => {
    window.removeEventListener('storage', onStorage);
    window.clearInterval(timer);
  };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...defaultSettings(),
      favorites: [],
      tracked: [],
      mastered: [],
      owned: [],
      inventory: {},
      foundryGoals: [],
      foundryJobs: [],
      marketSession: null,
      tradeJournal: [],
      priceAlerts: [],

      setPlatform: (platform) => set({ platform }),
      setLanguage: (language) => set({ language }),
      setDisplayName: (displayName) => set({ displayName: displayName.trim().slice(0, 32) || 'Tenno' }),
      setRefreshSeconds: (refreshSeconds) => {
        if (typeof refreshSeconds !== 'number' || !Number.isFinite(refreshSeconds)) return;
        set({ refreshSeconds: Math.min(900, Math.max(15, Math.round(refreshSeconds))) });
      },
      setOverlayPreferences: (patch) =>
        set((state) => ({
          overlay: sanitizeOverlayPreferences({ ...state.overlay, ...patch }),
        })),

      toggleFavorite: (slug) =>
        set((state) => ({
          favorites: state.favorites.includes(slug)
            ? state.favorites.filter((entry) => entry !== slug)
            : [...state.favorites, slug],
        })),
      isFavorite: (slug) => get().favorites.includes(slug),

      toggleTracked: (item) =>
        set((state) => {
          const exists = state.tracked.some((entry) => entry.slug === item.slug);
          if (exists) {
            return {
              tracked: state.tracked.filter((entry) => entry.slug !== item.slug),
              favorites: state.favorites.filter((slug) => slug !== item.slug),
            };
          }
          const all = [{ ...item, addedAt: Date.now() }, ...state.tracked];
          const kept = all.slice(0, 24);
          const keptSlugs = new Set(kept.map((entry) => entry.slug));
          // Un objet évincé au-delà de 24 sort aussi des favoris pour garder les deux listes cohérentes.
          const evictedSlugs = new Set(all.filter((entry) => !keptSlugs.has(entry.slug)).map((entry) => entry.slug));
          const favorites = state.favorites.filter((slug) => !evictedSlugs.has(slug));
          return {
            tracked: kept,
            favorites: favorites.includes(item.slug) ? favorites : [...favorites, item.slug],
          };
        }),
      removeTracked: (slug) =>
        set((state) => ({
          tracked: state.tracked.filter((entry) => entry.slug !== slug),
          favorites: state.favorites.filter((entry) => entry !== slug),
        })),

      toggleMastered: (uniqueName) =>
        set((state) => ({
          mastered: state.mastered.includes(uniqueName)
            ? state.mastered.filter((entry) => entry !== uniqueName)
            : [...state.mastered, uniqueName],
        })),
      toggleOwned: (uniqueName) =>
        set((state) => ({
          owned: state.owned.includes(uniqueName)
            ? state.owned.filter((entry) => entry !== uniqueName)
            : [...state.owned, uniqueName],
        })),

      setInventoryCount: (uniqueName, count) => {
        const key = uniqueName.trim();
        if (!key || isForbiddenInventoryKey(key)) return;
        set((state) => ({ inventory: withInventoryCount(state.inventory, key, count) }));
      },
      adjustInventory: (uniqueName, delta) => {
        const key = uniqueName.trim();
        if (!key || isForbiddenInventoryKey(key) || !Number.isFinite(delta)) return;
        set((state) => {
          const current = Object.prototype.hasOwnProperty.call(state.inventory, key) ? state.inventory[key] : 0;
          return { inventory: withInventoryCount(state.inventory, key, current + delta) };
        });
      },
      applyInventory: (entries, mode) => {
        const clean = sanitizeInventory(entries);
        if (!clean) return;
        const incoming = migrateLegacyPrimeKeys(clean);
        set((state) => {
          if (mode === 'replace') return { inventory: incoming };
          const merged: Record<string, number> = { ...state.inventory };
          for (const [key, value] of Object.entries(incoming)) {
            merged[key] = Math.max(merged[key] ?? 0, value);
          }
          return { inventory: migrateLegacyPrimeKeys(sanitizeInventory(merged) ?? state.inventory) };
        });
      },

      addFoundryGoal: (goal) => {
        const uniqueName = goal.uniqueName.trim();
        if (!uniqueName || !goal.name.trim()) return false;
        const state = get();
        const requested = Number.isFinite(goal.quantity) ? Math.floor(goal.quantity ?? 1) : 1;
        const quantity = Math.min(MAX_GOAL_QUANTITY, Math.max(1, requested));
        const existing = state.foundryGoals.find((entry) => entry.uniqueName === uniqueName);
        if (existing) {
          set({
            foundryGoals: state.foundryGoals.map((entry) =>
              entry.id === existing.id
                ? { ...entry, quantity: Math.min(MAX_GOAL_QUANTITY, entry.quantity + quantity) }
                : entry,
            ),
          });
          return true;
        }
        if (state.foundryGoals.length >= MAX_FOUNDRY_GOALS) return false;
        const created: FoundryGoal = {
          id: makeId('goal'),
          uniqueName,
          kind: goal.kind,
          name: goal.name.trim().slice(0, 120),
          imageName: goal.imageName,
          quantity,
          addedAt: Date.now(),
        };
        set({ foundryGoals: [...state.foundryGoals, created] });
        return true;
      },
      removeFoundryGoal: (id) =>
        set((state) => ({ foundryGoals: state.foundryGoals.filter((goal) => goal.id !== id) })),
      setFoundryGoalQuantity: (id, quantity) =>
        set((state) => ({
          foundryGoals: state.foundryGoals.map((goal) => {
            if (goal.id !== id) return goal;
            const clean = Number.isFinite(quantity) ? Math.floor(quantity) : 1;
            return { ...goal, quantity: Math.min(MAX_GOAL_QUANTITY, Math.max(1, clean)) };
          }),
        })),

      startFoundryJobs: (input, now = Date.now()) => {
        const quantity = Number.isFinite(input.quantity) ? Math.floor(input.quantity) : 0;
        if (!input.uniqueName.trim() || !input.name.trim() || quantity < 1 || quantity > MAX_CRAFT_QUANTITY) {
          return { ok: false, reason: 'invalid' };
        }
        const state = get();
        if (state.foundryJobs.length + quantity > MAX_FOUNDRY_JOBS) {
          return { ok: false, reason: 'limit' };
        }

        // Warframes et armes : le blueprint est consommé, un par exemplaire.
        const requirements = requiredForComponents(input.components, quantity);
        for (const requirement of requirements) {
          const owned = Object.prototype.hasOwnProperty.call(state.inventory, requirement.uniqueName)
            ? state.inventory[requirement.uniqueName]
            : 0;
          if (owned < requirement.count) {
            return { ok: false, reason: 'missing' };
          }
        }

        const nextInventory = { ...state.inventory };
        for (const requirement of requirements) {
          const left = (nextInventory[requirement.uniqueName] ?? 0) - requirement.count;
          if (left > 0) nextInventory[requirement.uniqueName] = left;
          else delete nextInventory[requirement.uniqueName];
        }

        const perUnitConsumed: FoundryConsumed[] = requiredForComponents(input.components, 1).map((requirement) => ({
            uniqueName: requirement.uniqueName,
            name: requirement.name,
            count: requirement.count,
          }));

        const buildSeconds =
          Number.isFinite(input.buildTimeSeconds) && input.buildTimeSeconds > 0
            ? Math.round(input.buildTimeSeconds)
            : 0;
        const startedAt = Number.isFinite(now) ? now : Date.now();
        const createdAt = startedAt;
        const created: FoundryJob[] = Array.from({ length: quantity }, () => ({
          id: makeId('job'),
          uniqueName: input.uniqueName,
          kind: input.kind,
          name: input.name,
          imageName: input.imageName,
          startedAt: createdAt,
          completesAt: createdAt + buildSeconds * 1000,
          buildTimeSeconds: buildSeconds,
          consumed: perUnitConsumed.map((item) => ({ ...item })),
        }));

        set({
          inventory: nextInventory,
          foundryJobs: [...created, ...state.foundryJobs].slice(0, MAX_FOUNDRY_JOBS),
        });
        return { ok: true, count: quantity };
      },

      claimFoundryJob: (id, now = Date.now()) => {
        const job = get().foundryJobs.find((entry) => entry.id === id);
        const at = Number.isFinite(now) ? now : Date.now();
        if (!job || at < job.completesAt) return false;
        set((state) => {
          const owned = state.owned.includes(job.uniqueName) ? state.owned : [...state.owned, job.uniqueName];
          let foundryGoals = state.foundryGoals;
          const goal = foundryGoals.find((entry) => entry.uniqueName === job.uniqueName);
          if (goal) {
            const nextQuantity = goal.quantity - 1;
            foundryGoals =
              nextQuantity <= 0
                ? foundryGoals.filter((entry) => entry.id !== goal.id)
                : foundryGoals.map((entry) => (entry.id === goal.id ? { ...entry, quantity: nextQuantity } : entry));
          }
          return {
            foundryJobs: state.foundryJobs.filter((entry) => entry.id !== id),
            owned,
            foundryGoals,
          };
        });
        return true;
      },

      cancelFoundryJob: (id) => {
        const job = get().foundryJobs.find((entry) => entry.id === id);
        if (!job) return false;
        set((state) => {
          let inventory = state.inventory;
          for (const consumed of job.consumed) {
            const current = Object.prototype.hasOwnProperty.call(inventory, consumed.uniqueName)
              ? inventory[consumed.uniqueName]
              : 0;
            // Respecte les clés interdites, le plafond de 5 000 entrées et 2 000 000 000.
            inventory = withInventoryCount(inventory, consumed.uniqueName, current + consumed.count);
          }
          return {
            foundryJobs: state.foundryJobs.filter((entry) => entry.id !== id),
            inventory,
          };
        });
        return true;
      },

      setMarketSession: (session) =>
        set({
          marketSession:
            session && session.token.trim() && session.user?.ingameName
              ? { token: session.token.trim(), user: session.user, savedAt: Date.now() }
              : null,
        }),
      addJournalEntry: (entry) => {
        const name = entry.name.trim().slice(0, 120);
        if (!name) return;
        const cleanNumber = (value: number, min: number, max: number) =>
          Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min;
        const buyPrice = cleanNumber(entry.buyPrice, 0, 999_999);
        const sellPrice = cleanNumber(entry.sellPrice, 0, 999_999);
        const quantity = cleanNumber(entry.quantity, 1, 9999);
        const created: TradeJournalEntry = {
          id: makeId('trade'),
          name,
          slug: entry.slug,
          buyPrice,
          sellPrice,
          quantity,
          status: 'open',
          createdAt: Date.now(),
        };
        set((state) => ({
          tradeJournal: [created, ...state.tradeJournal].slice(0, 200),
        }));
      },
      markJournalEntrySold: (id, sellPrice) =>
        set((state) => ({
          tradeJournal: state.tradeJournal.map((entry) => {
            if (entry.id !== id || entry.status === 'sold') return entry;
            const nextPrice =
              typeof sellPrice === 'number' && Number.isFinite(sellPrice)
                ? Math.min(999_999, Math.max(0, Math.round(sellPrice)))
                : entry.sellPrice;
            return { ...entry, status: 'sold', sellPrice: nextPrice, soldAt: Date.now() };
          }),
        })),
      removeJournalEntry: (id) =>
        set((state) => ({ tradeJournal: state.tradeJournal.filter((entry) => entry.id !== id) })),
      addPriceAlert: (alert) => {
        const slug = alert.slug.trim();
        const name = alert.name.trim().slice(0, 120);
        const target = Number.isFinite(alert.target) ? Math.round(alert.target) : 0;
        if (!slug || !name || target < 1 || target > 999_999) return false;
        if (alert.direction !== 'buy' && alert.direction !== 'sell') return false;
        const rank =
          typeof alert.rank === 'number' && Number.isFinite(alert.rank)
            ? Math.max(0, Math.round(alert.rank))
            : undefined;
        const state = get();
        const same = state.priceAlerts.find(
          (entry) =>
            entry.slug === slug && entry.direction === alert.direction && entry.rank === rank,
        );
        if (same) {
          set({
            priceAlerts: state.priceAlerts.map((entry) =>
              entry.id === same.id ? { ...entry, target, name, icon: alert.icon } : entry,
            ),
          });
          return true;
        }
        // Pas de suppression silencieuse : au-delà de 24 alertes, la création est refusée.
        if (state.priceAlerts.length >= 24) return false;
        const created: PriceAlert = {
          id: makeId('alert'),
          slug,
          name,
          icon: alert.icon,
          direction: alert.direction,
          target: Math.min(999_999, target),
          rank,
          createdAt: Date.now(),
        };
        set({ priceAlerts: [created, ...state.priceAlerts] });
        return true;
      },
      removePriceAlert: (id) =>
        set((state) => ({ priceAlerts: state.priceAlerts.filter((entry) => entry.id !== id) })),

      resetProgress: () =>
        set({
          favorites: [],
          tracked: [],
          mastered: [],
          owned: [],
          inventory: {},
          foundryGoals: [],
          foundryJobs: [],
          tradeJournal: [],
          priceAlerts: [],
        }),
      resetAll: () =>
        set({
          ...defaultSettings(),
          favorites: [],
          tracked: [],
          mastered: [],
          owned: [],
          inventory: {},
          foundryGoals: [],
          foundryJobs: [],
          tradeJournal: [],
          priceAlerts: [],
          marketSession: null,
        }),
      importData: (data) =>
        set((state) => {
          const stringArray = (value: unknown): string[] | undefined => sanitizeStringList(value);
          const tracked = sanitizeTracked(data.tracked);
          const refreshSeconds =
            typeof data.refreshSeconds === 'number' && Number.isFinite(data.refreshSeconds)
              ? Math.min(900, Math.max(15, Math.round(data.refreshSeconds)))
              : state.refreshSeconds;
          const cleanInventory = sanitizeInventory(data.inventory);
          const inventory = cleanInventory ? migrateLegacyPrimeKeys(cleanInventory) : undefined;
          const foundryGoals = sanitizeFoundryGoals(data.foundryGoals);
          const foundryJobs = sanitizeFoundryJobs(data.foundryJobs);
          return {
            platform: data.platform && PLATFORMS.includes(data.platform) ? data.platform : state.platform,
            language: data.language && LANGUAGES.includes(data.language) ? data.language : state.language,
            displayName: typeof data.displayName === 'string' ? data.displayName.trim().slice(0, 32) || 'Tenno' : state.displayName,
            refreshSeconds,
            overlay: sanitizeOverlayPreferences({ ...state.overlay, ...(data.overlay ?? {}) }),
            favorites: stringArray(data.favorites) ?? state.favorites,
            tracked: tracked ?? state.tracked,
            mastered: stringArray(data.mastered) ?? state.mastered,
            owned: stringArray(data.owned) ?? state.owned,
            inventory: inventory ?? state.inventory,
            foundryGoals: foundryGoals ?? state.foundryGoals,
            foundryJobs: foundryJobs ?? state.foundryJobs,
            tradeJournal: sanitizeJournal(data.tradeJournal) ?? state.tradeJournal,
            priceAlerts: sanitizePriceAlerts(data.priceAlerts) ?? state.priceAlerts,
          };
        }),
    }),
    {
      name: PERSIST_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        platform: state.platform,
        language: state.language,
        displayName: state.displayName,
        refreshSeconds: state.refreshSeconds,
        overlay: state.overlay,
        favorites: state.favorites,
        tracked: state.tracked,
        mastered: state.mastered,
        owned: state.owned,
        inventory: state.inventory,
        foundryGoals: state.foundryGoals,
        foundryJobs: state.foundryJobs,
        marketSession: state.marketSession,
        tradeJournal: state.tradeJournal,
        priceAlerts: state.priceAlerts,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AppState>;
        // Les actions ne sont jamais persistées : on ne recopie que les champs de données
        // explicitement validés ci-dessous, jamais une clé arbitraire du stockage local.
        return {
          ...current,
          platform: saved.platform && PLATFORMS.includes(saved.platform) ? saved.platform : current.platform,
          language: saved.language && LANGUAGES.includes(saved.language) ? saved.language : current.language,
          displayName:
            typeof saved.displayName === 'string' ? saved.displayName.trim().slice(0, 32) || 'Tenno' : current.displayName,
          refreshSeconds:
            typeof saved.refreshSeconds === 'number' && Number.isFinite(saved.refreshSeconds)
              ? Math.min(900, Math.max(15, Math.round(saved.refreshSeconds)))
              : current.refreshSeconds,
          overlay: sanitizeOverlayPreferences(saved.overlay),
          favorites: sanitizeStringList(saved.favorites) ?? current.favorites,
          tracked: sanitizeTracked(saved.tracked) ?? current.tracked,
          mastered: sanitizeStringList(saved.mastered) ?? current.mastered,
          owned: sanitizeStringList(saved.owned) ?? current.owned,
          inventory: migrateLegacyPrimeKeys(sanitizeInventory(saved.inventory) ?? current.inventory),
          foundryGoals: sanitizeFoundryGoals(saved.foundryGoals) ?? current.foundryGoals,
          foundryJobs: sanitizeFoundryJobs(saved.foundryJobs) ?? current.foundryJobs,
          marketSession:
            saved.marketSession &&
            typeof saved.marketSession.token === 'string' &&
            saved.marketSession.token.trim() &&
            !isExpiredMarketToken(saved.marketSession.token) &&
            saved.marketSession.user &&
            typeof saved.marketSession.user.ingameName === 'string'
              ? saved.marketSession
              : null,
          tradeJournal: sanitizeJournal(saved.tradeJournal) ?? current.tradeJournal,
          priceAlerts: sanitizePriceAlerts(saved.priceAlerts) ?? current.priceAlerts,
        };
      },
    },
  ),
);
