import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Language, Platform } from '@/lib/types';
import {
  MAX_CRAFT_QUANTITY,
  MAX_FOUNDRY_GOALS,
  MAX_FOUNDRY_JOBS,
  MAX_GOAL_QUANTITY,
  MAX_INVENTORY_COUNT,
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
  addFoundryGoal: (goal: FoundryGoalInput) => void;
  removeFoundryGoal: (id: string) => void;
  setFoundryGoalQuantity: (id: string, quantity: number) => void;
  startFoundryJobs: (input: FoundryStartInput, now?: number) => FoundryStartResult;
  claimFoundryJob: (id: string, now?: number) => boolean;
  cancelFoundryJob: (id: string) => boolean;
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

function withInventoryCount(inventory: Record<string, number>, uniqueName: string, count: number): Record<string, number> {
  const next = { ...inventory };
  const clean = clampInventoryCount(count);
  if (clean <= 0) delete next[uniqueName];
  else next[uniqueName] = clean;
  return next;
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

      setPlatform: (platform) => set({ platform }),
      setLanguage: (language) => set({ language }),
      setDisplayName: (displayName) => set({ displayName: displayName.trim().slice(0, 32) || 'Tenno' }),
      setRefreshSeconds: (refreshSeconds) =>
        set({ refreshSeconds: Math.min(900, Math.max(15, Math.round(refreshSeconds))) }),
      setOverlayPreferences: (patch) =>
        set((state) => ({ overlay: { ...defaultOverlayPreferences(), ...state.overlay, ...patch } })),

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
          return {
            tracked: [{ ...item, addedAt: Date.now() }, ...state.tracked].slice(0, 24),
            favorites: state.favorites.includes(item.slug) ? state.favorites : [...state.favorites, item.slug],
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
        if (!key) return;
        set((state) => ({ inventory: withInventoryCount(state.inventory, key, count) }));
      },
      adjustInventory: (uniqueName, delta) => {
        const key = uniqueName.trim();
        if (!key || !Number.isFinite(delta)) return;
        set((state) => ({
          inventory: withInventoryCount(state.inventory, key, (state.inventory[key] ?? 0) + delta),
        }));
      },

      addFoundryGoal: (goal) => {
        const uniqueName = goal.uniqueName.trim();
        if (!uniqueName || !goal.name.trim()) return;
        set((state) => {
          const requested = Number.isFinite(goal.quantity) ? Math.floor(goal.quantity ?? 1) : 1;
          const quantity = Math.min(MAX_GOAL_QUANTITY, Math.max(1, requested));
          const existing = state.foundryGoals.find((entry) => entry.uniqueName === uniqueName);
          if (existing) {
            return {
              foundryGoals: state.foundryGoals.map((entry) =>
                entry.id === existing.id
                  ? { ...entry, quantity: Math.min(MAX_GOAL_QUANTITY, entry.quantity + quantity) }
                  : entry,
              ),
            };
          }
          if (state.foundryGoals.length >= MAX_FOUNDRY_GOALS) return {};
          const created: FoundryGoal = {
            id: makeId('goal'),
            uniqueName,
            kind: goal.kind,
            name: goal.name.trim().slice(0, 120),
            imageName: goal.imageName,
            quantity,
            addedAt: Date.now(),
          };
          return { foundryGoals: [...state.foundryGoals, created] };
        });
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

        // Un blueprint est réutilisable : il doit être présent mais n'est ni multiplié ni consommé.
        const requirements = requiredForComponents(input.components, quantity);
        for (const requirement of requirements) {
          if ((state.inventory[requirement.uniqueName] ?? 0) < requirement.count) {
            return { ok: false, reason: 'missing' };
          }
        }

        const nextInventory = { ...state.inventory };
        for (const requirement of requirements) {
          if (requirement.kind === 'blueprint') continue;
          const left = (nextInventory[requirement.uniqueName] ?? 0) - requirement.count;
          if (left > 0) nextInventory[requirement.uniqueName] = left;
          else delete nextInventory[requirement.uniqueName];
        }

        const perUnitConsumed: FoundryConsumed[] = requiredForComponents(input.components, 1)
          .filter((requirement) => requirement.kind !== 'blueprint')
          .map((requirement) => ({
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
        if (!job || now < job.completesAt) return false;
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
          const inventory = { ...state.inventory };
          for (const consumed of job.consumed) {
            inventory[consumed.uniqueName] = Math.min(
              MAX_INVENTORY_COUNT,
              (inventory[consumed.uniqueName] ?? 0) + consumed.count,
            );
          }
          return {
            foundryJobs: state.foundryJobs.filter((entry) => entry.id !== id),
            inventory,
          };
        });
        return true;
      },

      resetProgress: () =>
        set({
          favorites: [],
          tracked: [],
          mastered: [],
          owned: [],
          inventory: {},
          foundryGoals: [],
          foundryJobs: [],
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
        }),
      importData: (data) =>
        set((state) => {
          const platforms: Platform[] = ['pc', 'ps4', 'xb1', 'swi'];
          const languages: Language[] = ['fr', 'en'];
          const stringArray = (value: unknown): string[] | undefined =>
            Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string').slice(0, 2000) : undefined;
          const tracked = Array.isArray(data.tracked)
            ? data.tracked
                .filter((entry) => entry && typeof entry.slug === 'string' && typeof entry.name === 'string')
                .slice(0, 24)
                .map((entry) => ({
                  slug: entry.slug,
                  name: entry.name,
                  icon: typeof entry.icon === 'string' ? entry.icon : undefined,
                  addedAt: typeof entry.addedAt === 'number' ? entry.addedAt : Date.now(),
                }))
            : undefined;
          const refreshSeconds =
            typeof data.refreshSeconds === 'number' && Number.isFinite(data.refreshSeconds)
              ? Math.min(900, Math.max(15, Math.round(data.refreshSeconds)))
              : state.refreshSeconds;
          const inventory = sanitizeInventory(data.inventory);
          const foundryGoals = sanitizeFoundryGoals(data.foundryGoals);
          const foundryJobs = sanitizeFoundryJobs(data.foundryJobs);
          return {
            platform: data.platform && platforms.includes(data.platform) ? data.platform : state.platform,
            language: data.language && languages.includes(data.language) ? data.language : state.language,
            displayName: typeof data.displayName === 'string' ? data.displayName.trim().slice(0, 32) || 'Tenno' : state.displayName,
            refreshSeconds,
            overlay: { ...defaultOverlayPreferences(), ...state.overlay, ...(data.overlay ?? {}) },
            favorites: stringArray(data.favorites) ?? state.favorites,
            tracked: tracked ?? state.tracked,
            mastered: stringArray(data.mastered) ?? state.mastered,
            owned: stringArray(data.owned) ?? state.owned,
            inventory: inventory ?? state.inventory,
            foundryGoals: foundryGoals ?? state.foundryGoals,
            foundryJobs: foundryJobs ?? state.foundryJobs,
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
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AppState>;
        // Les actions ne sont jamais persistées : on garde celles de `current`.
        return {
          ...current,
          ...saved,
          overlay: { ...defaultOverlayPreferences(), ...(saved.overlay ?? {}) },
          favorites: Array.isArray(saved.favorites) ? saved.favorites : current.favorites,
          tracked: Array.isArray(saved.tracked) ? saved.tracked : current.tracked,
          mastered: Array.isArray(saved.mastered) ? saved.mastered : current.mastered,
          owned: Array.isArray(saved.owned) ? saved.owned : current.owned,
          inventory: sanitizeInventory(saved.inventory) ?? current.inventory,
          foundryGoals: sanitizeFoundryGoals(saved.foundryGoals) ?? current.foundryGoals,
          foundryJobs: sanitizeFoundryJobs(saved.foundryJobs) ?? current.foundryJobs,
        };
      },
    },
  ),
);
