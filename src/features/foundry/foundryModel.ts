import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http';
import type { ComponentDrop, CraftingComponent, WarframeItem, WeaponItem } from '@/lib/types';
import { WEAPON_CATEGORY_BADGES, normalizeForSearch } from '@/features/arsenal/arsenalModel';

/**
 * Modèle de la Forge et de l'Inventaire.
 *
 * Les recettes proviennent des composants WarframeStatus (WFCD) des Warframes et
 * des armes. Tout le stock (ressources, composants, blueprints) est déclaré par
 * le joueur et reste sur son appareil : aucune donnée de compte n'est lue.
 */

export const RESOURCES_URL = 'https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Resources.json';
export const MAX_INVENTORY_COUNT = 2_000_000_000;
export const MAX_INVENTORY_ENTRIES = 5000;
export const MAX_FOUNDRY_GOALS = 24;
export const MAX_GOAL_QUANTITY = 99;
export const MAX_CRAFT_QUANTITY = 10;
export const MAX_FOUNDRY_JOBS = 24;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type FoundryKind = 'warframe' | 'weapon';
export type ComponentKind = 'resource' | 'part' | 'blueprint';
export type RecipeReadiness = 'all' | 'ready' | 'missing';
export type RecipeSortKey = 'name-asc' | 'name-desc' | 'mr-asc' | 'time-asc';

export interface RecipeComponent {
  uniqueName: string;
  name: string;
  count: number;
  kind: ComponentKind;
  imageName?: string;
  description?: string;
  drops: ComponentDrop[];
}

export interface Recipe {
  uniqueName: string;
  name: string;
  kind: FoundryKind;
  imageName?: string;
  category?: string;
  type?: string;
  isPrime: boolean;
  masterable: boolean;
  masteryReq: number;
  credits: number | null;
  buildTime: number | null;
  rushPrice: number | null;
  components: RecipeComponent[];
}

export interface ResourceCatalogItem {
  uniqueName: string;
  name: string;
  description?: string;
  imageName?: string;
}

export interface InventoryCatalogEntry {
  uniqueName: string;
  name: string;
  kind: ComponentKind;
  imageName?: string;
  description?: string;
  drops: ComponentDrop[];
  /** Nombre de recettes qui utilisent cet élément. */
  usedIn: number;
}

export type RecipeComponentLike = Pick<RecipeComponent, 'uniqueName' | 'name' | 'count' | 'kind'> &
  Partial<Pick<RecipeComponent, 'imageName' | 'description' | 'drops'>>;

export interface Requirement {
  uniqueName: string;
  name: string;
  kind: ComponentKind;
  count: number;
  imageName?: string;
  description?: string;
  drops: ComponentDrop[];
}

export interface RequirementStatus extends Requirement {
  owned: number;
  missing: number;
}

export interface RecipeStatus {
  ready: boolean;
  missing: RequirementStatus[];
  requirements: RequirementStatus[];
  totalCount: number;
  missingCount: number;
}

export interface FoundryGoal {
  id: string;
  uniqueName: string;
  kind: FoundryKind;
  name: string;
  imageName?: string;
  quantity: number;
  addedAt: number;
}

export type FoundryGoalInput = Omit<FoundryGoal, 'id' | 'addedAt' | 'quantity'> & { quantity?: number };

export interface FoundryConsumed {
  uniqueName: string;
  name: string;
  count: number;
}

export interface FoundryJob {
  id: string;
  uniqueName: string;
  kind: FoundryKind;
  name: string;
  imageName?: string;
  startedAt: number;
  completesAt: number;
  buildTimeSeconds: number;
  /** Composants consommés pour cet exemplaire (blueprint compris). */
  consumed: FoundryConsumed[];
}

export interface FoundryStartInput {
  uniqueName: string;
  kind: FoundryKind;
  name: string;
  imageName?: string;
  buildTimeSeconds: number;
  quantity: number;
  components: RecipeComponentLike[];
}

export type FoundryStartResult =
  | { ok: true; count: number }
  | { ok: false; reason: 'missing' | 'limit' | 'invalid' };

export interface GoalSummary {
  goalCount: number;
  itemCount: number;
  totalComponents: number;
  coveredComponents: number;
  missingComponents: number;
  totalUnits: number;
  missingUnits: number;
  percent: number;
  missing: RequirementStatus[];
  requirements: RequirementStatus[];
}

export interface RecipeFilterState {
  query: string;
  kind: 'all' | FoundryKind;
  readiness: RecipeReadiness;
  sort: RecipeSortKey;
}

/* ------------------------------------------------------------------ */
/* Libellés                                                            */
/* ------------------------------------------------------------------ */

export const COMPONENT_KIND_LABELS: Record<ComponentKind, string> = {
  resource: 'Ressource',
  part: 'Composant',
  blueprint: 'Blueprint',
};

export const FOUNDRY_KIND_LABELS: Record<FoundryKind, string> = {
  warframe: 'Warframe / Archwing',
  weapon: 'Arme',
};

const KIND_ORDER: Record<ComponentKind, number> = { blueprint: 0, part: 1, resource: 2 };

/* ------------------------------------------------------------------ */
/* Construction des recettes                                           */
/* ------------------------------------------------------------------ */

function asPositiveInt(value: unknown, fallback = 1): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function asOptionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function normalizeDrops(raw: unknown): ComponentDrop[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => ({
      location: typeof entry.location === 'string' ? entry.location : undefined,
      type: typeof entry.type === 'string' ? entry.type : undefined,
      chance: typeof entry.chance === 'number' && Number.isFinite(entry.chance) ? entry.chance : undefined,
      rarity: typeof entry.rarity === 'string' ? entry.rarity : undefined,
      uniqueName: typeof entry.uniqueName === 'string' ? entry.uniqueName : undefined,
    }))
    .filter((drop) => Boolean(drop.location))
    .sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))
    .slice(0, 12);
}

/**
 * Un composant est :
 * - un blueprint : catégorie « Components » et nom/identifiant « Blueprint » (consommé à la fabrication) ;
 * - une pièce (Châssis, Neuroptiques, Canon, autre arme requise…) : catégorie « Components »
 *   ou catégorie d'arme (ex. Furis requis pour fabriquer Afuris) ;
 * - une ressource ou un consommable (Forma, catalyseur, ressources…) dans les autres cas.
 */
export function componentKindOf(component: { name?: string; uniqueName?: string; type?: string; category?: string }): ComponentKind {
  const name = component.name ?? '';
  const uniqueName = component.uniqueName ?? '';
  if (component.type === 'Resource' || component.type === 'Misc' || component.category === 'Resources') {
    return 'resource';
  }
  if (component.category === 'Components') {
    if (/blueprint/i.test(name) || /Blueprint$/i.test(uniqueName)) return 'blueprint';
    return 'part';
  }
  if (component.category && /^(Primary|Secondary|Melee|Arch-Gun|Arch-Melee)$/.test(component.category)) {
    return 'part';
  }
  if (/\/Weapons\//.test(uniqueName)) return 'part';
  return 'resource';
}

function toRecipeComponent(component: CraftingComponent): RecipeComponent | null {
  const uniqueName = (component.uniqueName ?? component.name ?? '').trim();
  const name = (component.name ?? component.uniqueName ?? '').trim();
  if (!uniqueName || !name) return null;
  const rawDrops = component.drops ?? component.drop ?? [];
  return {
    uniqueName,
    name,
    count: asPositiveInt(component.itemCount, 1),
    kind: componentKindOf(component),
    imageName: typeof component.imageName === 'string' && component.imageName ? component.imageName : undefined,
    description: typeof component.description === 'string' && component.description ? component.description : undefined,
    drops: normalizeDrops(rawDrops),
  };
}

export function buildRecipe(kind: FoundryKind, item: WarframeItem | WeaponItem): Recipe | null {
  const rawComponents = Array.isArray(item.components) ? item.components : [];
  const components = rawComponents
    .map((component) => toRecipeComponent(component))
    .filter((component): component is RecipeComponent => component !== null);
  if (components.length === 0) return null;

  // Fusionne d'éventuels doublons de composants dans une même recette.
  const merged = new Map<string, RecipeComponent>();
  for (const component of components) {
    const previous = merged.get(component.uniqueName);
    if (previous) previous.count += component.count;
    else merged.set(component.uniqueName, { ...component });
  }

  return {
    uniqueName: item.uniqueName,
    name: item.name,
    kind,
    imageName: item.imageName,
    category: item.category,
    type: item.type,
    isPrime: item.isPrime === true,
    masterable: item.masterable !== false,
    masteryReq: typeof item.masteryReq === 'number' && Number.isFinite(item.masteryReq) ? item.masteryReq : 0,
    credits: asOptionalNumber(item.buildPrice),
    buildTime: asOptionalNumber(item.buildTime),
    rushPrice: asOptionalNumber(item.skipBuildTimePrice),
    components: [...merged.values()],
  };
}

export function buildRecipes(frames: WarframeItem[], weapons: WeaponItem[]): Recipe[] {
  const recipes: Recipe[] = [];
  for (const frame of frames) {
    const recipe = buildRecipe('warframe', frame);
    if (recipe) recipes.push(recipe);
  }
  for (const weapon of weapons) {
    const recipe = buildRecipe('weapon', weapon);
    if (recipe) recipes.push(recipe);
  }
  return recipes;
}

export function indexRecipes(recipes: Recipe[]): Map<string, Recipe> {
  return new Map(recipes.map((recipe) => [recipe.uniqueName, recipe]));
}

export function recipeKindLabel(recipe: Pick<Recipe, 'kind' | 'category' | 'type'>): string {
  if (recipe.kind === 'warframe') {
    return recipe.category === 'Archwing' ? 'Archwing' : 'Warframe';
  }
  if (recipe.category === 'Archwing') return 'Arme d’archwing';
  if (recipe.category && recipe.category in WEAPON_CATEGORY_BADGES) {
    return WEAPON_CATEGORY_BADGES[recipe.category] ?? 'Arme';
  }
  return recipe.category ?? 'Arme';
}

/* ------------------------------------------------------------------ */
/* Catalogue de l'inventaire                                           */
/* ------------------------------------------------------------------ */

export function toResourceCatalog(payload: unknown): ResourceCatalogItem[] {
  if (!Array.isArray(payload)) throw new Error('Le catalogue des ressources WFCD a renvoyé une réponse inattendue.');
  const entries: ResourceCatalogItem[] = [];
  for (const entry of payload) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.uniqueName !== 'string' || typeof record.name !== 'string') continue;
    entries.push({
      uniqueName: record.uniqueName,
      name: record.name,
      description: typeof record.description === 'string' ? record.description : undefined,
      imageName: typeof record.imageName === 'string' ? record.imageName : undefined,
    });
  }
  return entries;
}

/** Catalogue unifié : ressources WFCD + composants et blueprints issus des recettes. */
export function buildInventoryCatalog(recipes: Recipe[], resources: ResourceCatalogItem[]): InventoryCatalogEntry[] {
  const map = new Map<string, InventoryCatalogEntry>();

  for (const resource of resources) {
    map.set(resource.uniqueName, {
      uniqueName: resource.uniqueName,
      name: resource.name,
      kind: 'resource',
      imageName: resource.imageName,
      description: resource.description,
      drops: [],
      usedIn: 0,
    });
  }

  for (const recipe of recipes) {
    const seen = new Set<string>();
    for (const component of recipe.components) {
      const alreadyCounted = seen.has(component.uniqueName);
      seen.add(component.uniqueName);
      const previous = map.get(component.uniqueName);
      if (previous) {
        if (!previous.imageName && component.imageName) previous.imageName = component.imageName;
        if (!previous.description && component.description) previous.description = component.description;
        if (previous.drops.length === 0 && component.drops.length > 0) previous.drops = component.drops;
        if (!alreadyCounted) previous.usedIn += 1;
      } else {
        map.set(component.uniqueName, {
          uniqueName: component.uniqueName,
          name: component.name,
          kind: component.kind,
          imageName: component.imageName,
          description: component.description,
          drops: component.drops,
          usedIn: 1,
        });
      }
    }
  }

  return [...map.values()];
}

/** Recherche dans le catalogue de l'inventaire (nom, nom anglais, identifiant). */
export function searchInventoryCatalog(
  catalog: InventoryCatalogEntry[],
  query: string,
  kind: 'all' | ComponentKind = 'all',
  limit = 24,
): InventoryCatalogEntry[] {
  const tokens = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  const filtered = catalog.filter((entry) => {
    if (kind !== 'all' && entry.kind !== kind) return false;
    if (tokens.length === 0) return false;
    const haystack = normalizeForSearch(`${entry.name} ${entry.uniqueName}`);
    return tokens.every((token) => haystack.includes(token));
  });
  filtered.sort((a, b) => {
    const byUse = b.usedIn - a.usedIn;
    if (byUse !== 0) return byUse;
    return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
  });
  return filtered.slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Besoins, stock et objectifs                                         */
/* ------------------------------------------------------------------ */

function normalizeQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_GOAL_QUANTITY, Math.max(1, Math.floor(quantity)));
}

/**
 * Besoins pour fabriquer `quantity` exemplaires.
 * Un blueprint de Warframe ou d’arme est consommé à la fabrication : il est
 * requis pour chaque exemplaire, comme les pièces et les ressources.
 */
export function requiredForComponents(components: RecipeComponentLike[], quantity: number): Requirement[] {
  const qty = normalizeQuantity(quantity);
  const map = new Map<string, Requirement>();
  for (const component of components) {
    const count = Math.max(1, Math.floor(component.count || 1)) * qty;
    const previous = map.get(component.uniqueName);
    if (previous) {
      previous.count += count;
      continue;
    }
    map.set(component.uniqueName, {
      uniqueName: component.uniqueName,
      name: component.name,
      kind: component.kind,
      count,
      imageName: component.imageName,
      description: component.description,
      drops: component.drops ?? [],
    });
  }
  return [...map.values()].sort((a, b) => {
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (byKind !== 0) return byKind;
    return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
  });
}

export function evaluateRequirements(requirements: Requirement[], inventory: Record<string, number>): RequirementStatus[] {
  return requirements.map((requirement) => {
    const rawOwned = inventory[requirement.uniqueName];
    const owned = typeof rawOwned === 'number' && Number.isFinite(rawOwned) ? Math.max(0, Math.floor(rawOwned)) : 0;
    return { ...requirement, owned, missing: Math.max(0, requirement.count - owned) };
  });
}

export function recipeStatus(recipe: Recipe, inventory: Record<string, number>, quantity = 1): RecipeStatus {
  const requirements = evaluateRequirements(requiredForComponents(recipe.components, quantity), inventory);
  const missing = requirements.filter((requirement) => requirement.missing > 0);
  return {
    ready: missing.length === 0,
    missing,
    requirements,
    totalCount: requirements.length,
    missingCount: missing.length,
  };
}

export function aggregateGoalRequirements(goals: FoundryGoal[], recipesByUniqueName: Map<string, Recipe>): Requirement[] {
  const totals = new Map<string, Requirement>();
  for (const goal of goals) {
    const recipe = recipesByUniqueName.get(goal.uniqueName);
    if (!recipe) continue;
    for (const requirement of requiredForComponents(recipe.components, goal.quantity)) {
      const previous = totals.get(requirement.uniqueName);
      if (previous) {
        previous.count += requirement.count;
      } else {
        totals.set(requirement.uniqueName, { ...requirement });
      }
    }
  }
  return [...totals.values()].sort((a, b) => {
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (byKind !== 0) return byKind;
    return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
  });
}

export function summarizeGoals(
  goals: FoundryGoal[],
  recipesByUniqueName: Map<string, Recipe>,
  inventory: Record<string, number>,
): GoalSummary {
  const requirements = evaluateRequirements(aggregateGoalRequirements(goals, recipesByUniqueName), inventory);
  const missing = requirements
    .filter((requirement) => requirement.missing > 0)
    .sort((a, b) => {
      const byMissing = b.missing - a.missing;
      if (byMissing !== 0) return byMissing;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
    });
  const totalUnits = requirements.reduce((sum, requirement) => sum + requirement.count, 0);
  const missingUnits = missing.reduce((sum, requirement) => sum + requirement.missing, 0);
  const goalCount = goals.length;
  const itemCount = goals.reduce((sum, goal) => sum + goal.quantity, 0);
  return {
    goalCount,
    itemCount,
    totalComponents: requirements.length,
    coveredComponents: requirements.length - missing.length,
    missingComponents: missing.length,
    totalUnits,
    missingUnits,
    percent: totalUnits > 0 ? ((totalUnits - missingUnits) / totalUnits) * 100 : 100,
    missing,
    requirements,
  };
}

/* ------------------------------------------------------------------ */
/* Fabrications en cours                                               */
/* ------------------------------------------------------------------ */

export interface JobState {
  ready: boolean;
  remainingMs: number;
  percent: number;
}

export function jobState(job: Pick<FoundryJob, 'startedAt' | 'completesAt'>, now: number): JobState {
  const total = Math.max(0, job.completesAt - job.startedAt);
  const remainingMs = Math.max(0, job.completesAt - now);
  const elapsed = Math.max(0, now - job.startedAt);
  const percent = total > 0 ? Math.min(100, Math.max(0, (elapsed / total) * 100)) : 100;
  return { ready: remainingMs <= 0, remainingMs, percent };
}

/* ------------------------------------------------------------------ */
/* Assainissement des données locales                                  */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const FORBIDDEN_INVENTORY_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export function isForbiddenInventoryKey(key: string): boolean {
  return FORBIDDEN_INVENTORY_KEYS.has(key);
}

export function sanitizeInventory(input: unknown): Record<string, number> | undefined {
  if (!isRecord(input)) return undefined;
  const inventory: Record<string, number> = {};
  let count = 0;
  for (const [key, value] of Object.entries(input)) {
    if (count >= MAX_INVENTORY_ENTRIES) break;
    const uniqueName = key.trim();
    if (!uniqueName || uniqueName.length > 300 || isForbiddenInventoryKey(uniqueName)) continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const quantity = Math.min(MAX_INVENTORY_COUNT, Math.floor(value));
    if (quantity <= 0) continue;
    inventory[uniqueName] = quantity;
    count += 1;
  }
  return inventory;
}

function sanitizeFoundryKind(value: unknown): FoundryKind | null {
  return value === 'warframe' || value === 'weapon' ? value : null;
}

function boundedText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

export function sanitizeFoundryGoals(input: unknown): FoundryGoal[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const goals: FoundryGoal[] = [];
  const seen = new Set<string>();
  const seenIds = new Set<string>();
  for (const entry of input) {
    if (goals.length >= MAX_FOUNDRY_GOALS) break;
    if (!isRecord(entry)) continue;
    const kind = sanitizeFoundryKind(entry.kind);
    const uniqueName = boundedText(entry.uniqueName, 300);
    const name = boundedText(entry.name, 120);
    const id = boundedText(entry.id, 120);
    if (!kind || !uniqueName || !name || !id || seen.has(uniqueName) || seenIds.has(id)) continue;
    const rawQuantity = typeof entry.quantity === 'number' && Number.isFinite(entry.quantity) ? Math.floor(entry.quantity) : 1;
    const addedAt = typeof entry.addedAt === 'number' && Number.isFinite(entry.addedAt) ? entry.addedAt : Date.now();
    seen.add(uniqueName);
    seenIds.add(id);
    goals.push({
      id,
      uniqueName,
      kind,
      name,
      imageName: boundedText(entry.imageName, 200) ?? undefined,
      quantity: Math.min(MAX_GOAL_QUANTITY, Math.max(1, rawQuantity)),
      addedAt,
    });
  }
  return goals;
}

export function sanitizeFoundryJobs(input: unknown): FoundryJob[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const jobs: FoundryJob[] = [];
  const seenIds = new Set<string>();
  for (const entry of input) {
    if (jobs.length >= MAX_FOUNDRY_JOBS) break;
    if (!isRecord(entry)) continue;
    const kind = sanitizeFoundryKind(entry.kind);
    const uniqueName = boundedText(entry.uniqueName, 300);
    const name = boundedText(entry.name, 120);
    const id = boundedText(entry.id, 120);
    const startedAt = typeof entry.startedAt === 'number' && Number.isFinite(entry.startedAt) ? entry.startedAt : null;
    const completesAt = typeof entry.completesAt === 'number' && Number.isFinite(entry.completesAt) ? entry.completesAt : null;
    if (!kind || !uniqueName || !name || !id || seenIds.has(id) || startedAt === null || completesAt === null) continue;
    seenIds.add(id);
    const buildTimeSeconds =
      typeof entry.buildTimeSeconds === 'number' && Number.isFinite(entry.buildTimeSeconds) && entry.buildTimeSeconds >= 0
        ? Math.round(entry.buildTimeSeconds)
        : Math.max(0, Math.round((completesAt - startedAt) / 1000));
    const consumed: FoundryConsumed[] = [];
    if (Array.isArray(entry.consumed)) {
      for (const item of entry.consumed.slice(0, 64)) {
        if (!isRecord(item)) continue;
        const itemName = boundedText(item.name, 120);
        const itemKey = boundedText(item.uniqueName, 300);
        const count = typeof item.count === 'number' && Number.isFinite(item.count) ? Math.floor(item.count) : 0;
        if (!itemName || !itemKey || isForbiddenInventoryKey(itemKey) || count <= 0) continue;
        consumed.push({ uniqueName: itemKey, name: itemName, count: Math.min(MAX_INVENTORY_COUNT, count) });
      }
    }
    jobs.push({
      id,
      uniqueName,
      kind,
      name,
      imageName: boundedText(entry.imageName, 200) ?? undefined,
      startedAt,
      completesAt,
      buildTimeSeconds,
      consumed,
    });
  }
  return jobs;
}

/* ------------------------------------------------------------------ */
/* Filtres et tri des recettes                                         */
/* ------------------------------------------------------------------ */

export function recipeHaystack(recipe: Recipe): string {
  return normalizeForSearch(
    `${recipe.name} ${recipe.category ?? ''} ${recipe.type ?? ''} ${recipe.isPrime ? 'prime' : ''} ${recipe.components.map((component) => component.name).join(' ')}`,
  );
}

export function filterRecipes(recipes: Recipe[], filters: RecipeFilterState, inventory: Record<string, number>): Recipe[] {
  const tokens = normalizeForSearch(filters.query).split(/\s+/).filter(Boolean);
  const filtered = recipes.filter((recipe) => {
    if (filters.kind !== 'all' && recipe.kind !== filters.kind) return false;
    if (filters.readiness !== 'all') {
      const ready = recipeStatus(recipe, inventory).ready;
      if (filters.readiness === 'ready' && !ready) return false;
      if (filters.readiness === 'missing' && ready) return false;
    }
    if (tokens.length > 0) {
      const haystack = recipeHaystack(recipe);
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }
    return true;
  });

  const direction = filters.sort === 'name-desc' ? -1 : 1;
  return filtered.sort((a, b) => {
    if (filters.sort === 'mr-asc') {
      const diff = a.masteryReq - b.masteryReq;
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
    }
    if (filters.sort === 'time-asc') {
      const aTime = a.buildTime ?? Number.POSITIVE_INFINITY;
      const bTime = b.buildTime ?? Number.POSITIVE_INFINITY;
      if (aTime !== bTime) return aTime - bTime;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
    }
    return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }) * direction;
  });
}

/* ------------------------------------------------------------------ */
/* Hook : catalogue des ressources WFCD                                */
/* ------------------------------------------------------------------ */

/** Ressources WFCD (~257 entrées, ~300 Ko) pour compléter le catalogue de l'inventaire. */
export function useResourcesCatalog(): UseQueryResult<ResourceCatalogItem[], Error> {
  return useQuery<ResourceCatalogItem[], Error>({
    queryKey: ['foundry', 'resources'],
    queryFn: async () => toResourceCatalog(await apiFetch<unknown>(RESOURCES_URL, { ttlSeconds: 24 * 60 * 60 })),
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
}
