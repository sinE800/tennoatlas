import { describe, expect, it } from 'vitest';
import type { WarframeItem, WeaponItem } from '@/lib/types';
import {
  MAX_GOAL_QUANTITY,
  aggregateGoalRequirements,
  buildInventoryCatalog,
  buildRecipe,
  buildRecipes,
  componentKindOf,
  evaluateRequirements,
  filterRecipes,
  indexRecipes,
  jobState,
  recipeKindLabel,
  recipeStatus,
  requiredForComponents,
  sanitizeFoundryGoals,
  sanitizeFoundryJobs,
  sanitizeInventory,
  searchInventoryCatalog,
  summarizeGoals,
  toResourceCatalog,
  type FoundryGoal,
  type Recipe,
  type RecipeFilterState,
} from '@/features/foundry/foundryModel';

const EXCALIBUR: WarframeItem = {
  uniqueName: '/Lotus/Powersuits/Excalibur/Excalibur',
  name: 'Excalibur',
  category: 'Warframes',
  masterable: true,
  masteryReq: 0,
  buildPrice: 25000,
  buildTime: 86400,
  skipBuildTimePrice: 50,
  imageName: 'excalibur.png',
  components: [
    { uniqueName: '/Lotus/Types/Recipes/WarframeRecipes/ExcaliburBlueprint', name: 'Blueprint', itemCount: 1, category: 'Components', imageName: 'blueprint.png' },
    {
      uniqueName: '/Lotus/Types/Recipes/WarframeRecipes/ExcaliburChassisComponent',
      name: 'Chassis',
      itemCount: 1,
      category: 'Components',
      drops: [{ location: 'Mars/War (Assassination)', chance: 38.72, rarity: 'Common', type: 'Excalibur Chassis Blueprint' }],
    },
    { uniqueName: '/Lotus/Types/Items/MiscItems/OrokinCell', name: 'Orokin Cell', itemCount: 1, type: 'Resource', category: 'Misc' },
  ],
};

const BOLTOR: WeaponItem = {
  uniqueName: '/Lotus/Weapons/Tenno/Rifle/Boltor',
  name: 'Boltor',
  category: 'Primary',
  type: 'Rifle',
  masterable: true,
  masteryReq: 2,
  buildPrice: 25000,
  buildTime: 43200,
  imageName: 'boltor.png',
  components: [
    { uniqueName: '/Lotus/Types/Recipes/Weapons/BoltorBlueprint', name: 'Blueprint', itemCount: 1, category: 'Components' },
    {
      uniqueName: '/Lotus/Types/Recipes/Weapons/WeaponParts/BoltorBarrel',
      name: 'Barrel',
      itemCount: 1,
      category: 'Components',
      drops: [
        { location: 'Lith A1 Relic', chance: 11, rarity: 'Uncommon' },
        { location: 'Meso B2 Relic (Radiant)', chance: 16.67, rarity: 'Uncommon' },
      ],
    },
    { uniqueName: '/Lotus/Types/Items/MiscItems/Salvage', name: 'Salvage', itemCount: 900, type: 'Resource', category: 'Misc' },
  ],
};

const EXCALIBUR_PRIME: WarframeItem = {
  uniqueName: '/Lotus/Powersuits/Excalibur/ExcaliburPrime',
  name: 'Excalibur Prime',
  category: 'Warframes',
  isPrime: true,
  masterable: true,
  components: [],
};

const AFURIS: WeaponItem = {
  uniqueName: '/Lotus/Weapons/Tenno/Pistol/Afuris',
  name: 'Afuris',
  category: 'Secondary',
  type: 'Dual Pistols',
  masterable: true,
  masteryReq: 0,
  buildPrice: 20000,
  buildTime: 43200,
  components: [
    { uniqueName: '/Lotus/Types/Recipes/Weapons/AFurisBlueprint', name: 'Blueprint', itemCount: 1, category: 'Components' },
    { uniqueName: '/Lotus/Weapons/Tenno/Pistol/AutoPistol', name: 'Furis', itemCount: 2, type: 'Pistol', category: 'Secondary' },
    { uniqueName: '/Lotus/Types/Items/MiscItems/Neurode', name: 'Neurodes', itemCount: 2, type: 'Resource', category: 'Misc' },
  ],
};

const RECIPES = buildRecipes([EXCALIBUR], [BOLTOR, EXCALIBUR_PRIME, AFURIS]);
const BY_ID = indexRecipes(RECIPES);
const EXCALIBUR_RECIPE = BY_ID.get(EXCALIBUR.uniqueName) as Recipe;
const BOLTOR_RECIPE = BY_ID.get(BOLTOR.uniqueName) as Recipe;

const BASE_FILTERS: RecipeFilterState = { query: '', kind: 'all', readiness: 'all', sort: 'name-asc' };

describe('foundryModel — recettes et composants', () => {
  it('classe blueprints, pièces, armes-ingrédients et ressources', () => {
    expect(componentKindOf({ name: 'Blueprint', uniqueName: '/x/ExcaliburBlueprint', category: 'Components' })).toBe('blueprint');
    expect(componentKindOf({ name: 'Chassis', uniqueName: '/x/ChassisComponent', category: 'Components' })).toBe('part');
    expect(componentKindOf({ name: 'Orokin Cell', type: 'Resource', category: 'Misc' })).toBe('resource');
    expect(componentKindOf({ name: 'Forma', type: 'Equipment Adapter', category: 'Misc' })).toBe('resource');
    expect(componentKindOf({ name: 'Furis', uniqueName: '/Lotus/Weapons/Tenno/Pistol/AutoPistol', type: 'Pistol', category: 'Secondary' })).toBe('part');
  });

  it('construit les recettes fabricables et ignore les objets sans composants', () => {
    expect(RECIPES.map((recipe) => recipe.name)).toEqual(['Excalibur', 'Boltor', 'Afuris']);
    expect(buildRecipe('warframe', EXCALIBUR_PRIME)).toBeNull();
    expect(EXCALIBUR_RECIPE).toMatchObject({
      kind: 'warframe',
      credits: 25000,
      buildTime: 86400,
      rushPrice: 50,
      isPrime: false,
      masteryReq: 0,
    });
    expect(EXCALIBUR_RECIPE.components.map((component) => [component.name, component.kind, component.count])).toEqual([
      ['Blueprint', 'blueprint', 1],
      ['Chassis', 'part', 1],
      ['Orokin Cell', 'resource', 1],
    ]);
    expect(BOLTOR_RECIPE.rushPrice).toBeNull();
    expect(BOLTOR_RECIPE.components.find((component) => component.name === 'Barrel')?.drops[0].location).toBe('Meso B2 Relic (Radiant)');
    expect(recipeKindLabel(BOLTOR_RECIPE)).toBe('Primaire');
    expect(recipeKindLabel(EXCALIBUR_RECIPE)).toBe('Warframe');
  });

  it('fusionne les composants en double dans une même recette', () => {
    const merged = buildRecipe('weapon', {
      ...BOLTOR,
      uniqueName: '/test/Merged',
      components: [
        { uniqueName: '/x/Salvage', name: 'Salvage', itemCount: 900, type: 'Resource' },
        { uniqueName: '/x/Salvage', name: 'Salvage', itemCount: 100, type: 'Resource' },
      ],
    });
    expect(merged?.components).toHaveLength(1);
    expect(merged?.components[0].count).toBe(1000);
  });

  it('multiplie pièces, ressources et blueprints par la quantité', () => {
    const afuris = BY_ID.get(AFURIS.uniqueName) as Recipe;
    const requirements = requiredForComponents(afuris.components, 3);
    const byName = Object.fromEntries(requirements.map((requirement) => [requirement.name, requirement]));
    // Un blueprint de Warframe ou d’arme est consommé : un par exemplaire.
    expect(byName.Blueprint.count).toBe(3);
    expect(byName.Furis.count).toBe(6);
    expect(byName.Neurodes.count).toBe(6);
    expect(requiredForComponents(afuris.components, 0).find((entry) => entry.name === 'Furis')?.count).toBe(2);
    expect(requiredForComponents(afuris.components, MAX_GOAL_QUANTITY + 50).find((entry) => entry.name === 'Furis')?.count).toBe(198);
    expect(requiredForComponents(afuris.components, MAX_GOAL_QUANTITY + 50).find((entry) => entry.name === 'Blueprint')?.count).toBe(99);
  });
});

describe('foundryModel — stock, objectifs et disponibilité', () => {
  it('évalue les besoins par rapport au stock déclaré', () => {
    const requirements = requiredForComponents(BOLTOR_RECIPE.components, 1);
    const partial = evaluateRequirements(requirements, { '/Lotus/Types/Recipes/Weapons/BoltorBlueprint': 1, '/Lotus/Types/Recipes/Weapons/WeaponParts/BoltorBarrel': 0, '/Lotus/Types/Items/MiscItems/Salvage': 1200 });
    expect(partial.find((entry) => entry.name === 'Blueprint')).toMatchObject({ owned: 1, missing: 0 });
    expect(partial.find((entry) => entry.name === 'Barrel')).toMatchObject({ owned: 0, missing: 1 });
    expect(partial.find((entry) => entry.name === 'Salvage')).toMatchObject({ owned: 1200, missing: 0 });

    const status = recipeStatus(BOLTOR_RECIPE, { '/Lotus/Types/Recipes/Weapons/BoltorBlueprint': 1, '/Lotus/Types/Recipes/Weapons/WeaponParts/BoltorBarrel': 0, '/Lotus/Types/Items/MiscItems/Salvage': 1200 });
    expect(status.ready).toBe(false);
    expect(status.missingCount).toBe(1);
    expect(status.missing[0].name).toBe('Barrel');
  });

  it('agrège les objectifs et calcule ce qu’il manque', () => {
    const goals: FoundryGoal[] = [
      { id: 'g1', uniqueName: EXCALIBUR.uniqueName, kind: 'warframe', name: 'Excalibur', quantity: 1, addedAt: 1 },
      { id: 'g2', uniqueName: BOLTOR.uniqueName, kind: 'weapon', name: 'Boltor', quantity: 2, addedAt: 2 },
      { id: 'g3', uniqueName: '/inconnu', kind: 'weapon', name: 'Inconnu', quantity: 5, addedAt: 3 },
    ];
    const aggregate = aggregateGoalRequirements(goals, BY_ID);
    expect(aggregate.map((entry) => [entry.name, entry.count])).toEqual([
      ['Blueprint', 1],
      ['Blueprint', 2],
      ['Barrel', 2],
      ['Chassis', 1],
      ['Orokin Cell', 1],
      ['Salvage', 1800],
    ]);

    const summary = summarizeGoals(
      goals,
      BY_ID,
      {
        '/Lotus/Types/Recipes/WarframeRecipes/ExcaliburBlueprint': 1,
        '/Lotus/Types/Recipes/WarframeRecipes/ExcaliburChassisComponent': 1,
        '/Lotus/Types/Recipes/Weapons/WeaponParts/BoltorBarrel': 1,
        '/Lotus/Types/Items/MiscItems/Salvage': 900,
      },
    );
    expect(summary.goalCount).toBe(3);
    expect(summary.itemCount).toBe(8);
    expect(summary.totalComponents).toBe(6);
    expect(summary.coveredComponents).toBe(2);
    expect(summary.missingComponents).toBe(4);
    expect(summary.totalUnits).toBe(1807);
    expect(summary.missingUnits).toBe(904);
    expect(summary.percent).toBeCloseTo((903 / 1807) * 100, 5);
    expect(summary.missing[0]).toMatchObject({ name: 'Salvage', count: 1800, owned: 900, missing: 900 });
    expect(summary.missing.map((entry) => entry.name).sort()).toEqual(['Barrel', 'Blueprint', 'Orokin Cell', 'Salvage']);
    expect(summary.missing.some((entry) => entry.name === 'Blueprint' && entry.owned === 0)).toBe(true);
    expect(summary.missing.some((entry) => entry.name === 'Chassis')).toBe(false);
  });

  it('signale des objectifs vides comme complets', () => {
    const summary = summarizeGoals([], BY_ID, {});
    expect(summary).toMatchObject({ goalCount: 0, totalComponents: 0, missingComponents: 0, percent: 100, missing: [] });
  });

  it('filtre par type, disponibilité, recherche et trie', () => {
    const stock = {
      '/Lotus/Types/Recipes/Weapons/BoltorBlueprint': 1,
      '/Lotus/Types/Recipes/Weapons/WeaponParts/BoltorBarrel': 1,
      '/Lotus/Types/Items/MiscItems/Salvage': 900,
    };
    expect(filterRecipes(RECIPES, BASE_FILTERS, stock).map((recipe) => recipe.name)).toEqual(['Afuris', 'Boltor', 'Excalibur']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, kind: 'weapon' }, stock).map((recipe) => recipe.name)).toEqual(['Afuris', 'Boltor']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, readiness: 'ready' }, stock).map((recipe) => recipe.name)).toEqual(['Boltor']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, readiness: 'missing' }, stock).map((recipe) => recipe.name)).toEqual(['Afuris', 'Excalibur']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, query: 'orokin' }, stock).map((recipe) => recipe.name)).toEqual(['Excalibur']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, query: 'BOLT' }, stock).map((recipe) => recipe.name)).toEqual(['Boltor']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, sort: 'time-asc' }, stock).map((recipe) => recipe.name)).toEqual(['Afuris', 'Boltor', 'Excalibur']);
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, sort: 'mr-asc' }, stock)[0].name).toBe('Afuris');
    expect(filterRecipes(RECIPES, { ...BASE_FILTERS, sort: 'name-desc' }, stock).map((recipe) => recipe.name)).toEqual(['Excalibur', 'Boltor', 'Afuris']);
  });
});

describe('foundryModel — catalogue, chronomètre et assainissement', () => {
  it('fusionne ressources WFCD et composants des recettes', () => {
    const resources = toResourceCatalog([
      { uniqueName: '/Lotus/Types/Items/MiscItems/Salvage', name: 'Salvage', description: 'Pièces de vaisseau.', imageName: 'salvage.png' },
      { uniqueName: '/Lotus/Types/Items/MiscItems/Unknown', name: 'Inconnu' },
      { name: 'Sans identifiant' },
    ]);
    expect(resources).toHaveLength(2);

    const catalog = buildInventoryCatalog(RECIPES, resources);
    const salvage = catalog.find((entry) => entry.uniqueName === '/Lotus/Types/Items/MiscItems/Salvage');
    expect(salvage).toMatchObject({ name: 'Salvage', kind: 'resource', usedIn: 1, description: 'Pièces de vaisseau.', imageName: 'salvage.png' });
    const chassis = catalog.find((entry) => entry.name === 'Chassis');
    expect(chassis).toMatchObject({ kind: 'part', usedIn: 1 });
    expect(chassis?.drops).toHaveLength(1);
    const furis = catalog.find((entry) => entry.uniqueName === '/Lotus/Weapons/Tenno/Pistol/AutoPistol');
    expect(furis).toMatchObject({ name: 'Furis', kind: 'part', usedIn: 1 });

    expect(searchInventoryCatalog(catalog, '', 'all')).toEqual([]);
    expect(searchInventoryCatalog(catalog, 'salv').map((entry) => entry.name)).toEqual(['Salvage']);
    expect(searchInventoryCatalog(catalog, 'blueprint boltor', 'blueprint').some((entry) => entry.uniqueName.endsWith('BoltorBlueprint'))).toBe(true);
    expect(searchInventoryCatalog(catalog, 'furis', 'part').map((entry) => entry.name)).toEqual(['Furis']);
    expect(searchInventoryCatalog(catalog, 'introuvable')).toEqual([]);
  });

  it('calcule l’avancement et la fin d’une fabrication', () => {
    const job = { startedAt: 1_000, completesAt: 11_000 };
    expect(jobState(job, 1_000)).toEqual({ ready: false, remainingMs: 10_000, percent: 0 });
    expect(jobState(job, 6_000)).toEqual({ ready: false, remainingMs: 5_000, percent: 50 });
    expect(jobState(job, 11_000)).toEqual({ ready: true, remainingMs: 0, percent: 100 });
    expect(jobState(job, 99_000)).toEqual({ ready: true, remainingMs: 0, percent: 100 });
    expect(jobState({ startedAt: 5, completesAt: 5 }, 4)).toEqual({ ready: false, remainingMs: 1, percent: 100 });
  });

  it('assainit stock, objectifs et fabrications importés', () => {
    expect(sanitizeInventory({ a: 5.8, b: -2, c: '3', d: 2_000_000, '': 4 })).toEqual({ a: 5, d: 2_000_000 });
    expect(sanitizeInventory({ e: 5_000_000_000 })).toEqual({ e: 2_000_000_000 });
    expect(sanitizeInventory(null)).toBeUndefined();
    expect(sanitizeInventory([])).toBeUndefined();

    const dangerous = JSON.parse('{"__proto__":2,"constructor":3,"prototype":4,"ok":1}') as Record<string, number>;
    const cleanDangerous = sanitizeInventory(dangerous);
    expect(cleanDangerous).toEqual({ ok: 1 });
    expect(Object.keys(cleanDangerous ?? {})).toEqual(['ok']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const goals = sanitizeFoundryGoals([
      { id: 'g1', uniqueName: '/frame', kind: 'warframe', name: 'Excalibur', quantity: 500, addedAt: 42, imageName: 'x.png', ignored: true },
      { id: 'g1', uniqueName: '/autre', kind: 'warframe', name: 'Id en double', quantity: 1 },
      { id: 'g2', uniqueName: '/frame', kind: 'warframe', name: 'Doublon', quantity: 1 },
      { id: 'g3', uniqueName: '/bad', kind: 'autre', name: 'Invalide', quantity: 1 },
      { id: '', uniqueName: '/empty', kind: 'weapon', name: 'Sans id', quantity: 1 },
      null,
    ]);
    expect(goals).toEqual([
      { id: 'g1', uniqueName: '/frame', kind: 'warframe', name: 'Excalibur', quantity: MAX_GOAL_QUANTITY, addedAt: 42, imageName: 'x.png' },
    ]);
    expect(sanitizeFoundryGoals('nope')).toBeUndefined();

    const jobs = sanitizeFoundryJobs([
      {
        id: 'j1',
        uniqueName: '/frame',
        kind: 'warframe',
        name: 'Excalibur',
        startedAt: 1_000,
        completesAt: 3_000,
        buildTimeSeconds: 2,
        consumed: [
          { uniqueName: '/cell', name: 'Orokin Cell', count: 2 },
          { uniqueName: '/bad', name: '', count: 4 },
          { uniqueName: '/zero', name: 'Zéro', count: 0 },
          { uniqueName: '__proto__', name: 'Clé interdite', count: 1 },
        ],
      },
      { id: 'j1', uniqueName: '/x', kind: 'weapon', name: 'Id en double', startedAt: 1_000, completesAt: 3_000 },
      { id: 'j2', uniqueName: '/x', kind: 'weapon', name: 'Sans dates' },
      { id: 'j3', uniqueName: '/y', kind: 'weapon', name: 'Durée déduite', startedAt: 1_000, completesAt: 4_000 },
    ]);
    expect(jobs).toHaveLength(2);
    expect(jobs?.[0]).toMatchObject({ id: 'j1', buildTimeSeconds: 2, consumed: [{ uniqueName: '/cell', name: 'Orokin Cell', count: 2 }] });
    expect(jobs?.[1]).toMatchObject({ id: 'j3', buildTimeSeconds: 3, consumed: [] });
    expect(jobs?.[1]?.imageName).toBeUndefined();
    expect(sanitizeFoundryJobs({})).toBeUndefined();
  });
});
