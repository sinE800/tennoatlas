import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarketCatalogItem } from '@/features/market/marketApi';
import type { MarketOrder } from '@/lib/types';
import {
  buildCsvExport,
  buildInventoryCsvRows,
  buildMarketOrderImport,
  parseCsvRows,
  parseInventoryFile,
  type ImportLookupEntry,
} from '@/features/inventory/inventoryImport';
import { resolvePrimeSetPartSlugs } from '@/features/inventory/inventoryModel';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

vi.stubGlobal('localStorage', new MemoryStorage());

const { useAppStore } = await import('@/store/useAppStore');

const lookup: ImportLookupEntry[] = [
  {
    key: '/AshBP',
    name: 'Ash Prime Blueprint',
    aliases: ['Ash Prime Blueprint', 'ash_prime_blueprint'],
  },
  { key: '/AshChassisBP', name: 'Ash Prime Chassis Blueprint', aliases: ['Châssis Ash Prime'] },
  { key: '/AshHelmetBP', name: 'Ash Prime Neuroptics Blueprint' },
  { key: '/AshSystemsBP', name: 'Ash Prime Systems Blueprint' },
  { key: '/AshSet', name: 'Ash Prime Set', aliases: ['ash_prime_set'] },
  { key: '/mod/primed-continuity', name: 'Primed Continuity', aliases: ['Continuité Accrue'] },
  { key: 'relic:axi_a1_relic:radiant', name: 'Axi A1 — Radieuse', aliases: ['Axi A1 Relic radiant'] },
  { key: 'currency:void-traces', name: 'Traces du Néant', aliases: ['void traces'] },
  { key: '/formula', name: '=1+1' },
];

const marketItems: MarketCatalogItem[] = [
  {
    id: 'relic-1',
    slug: 'axi_a1_relic',
    gameRef: '/Lotus/Types/Game/Projections/T4VoidProjectionE',
    tags: ['relic', 'axi'],
    i18n: { en: { name: 'Axi A1 Relic' } },
  },
  {
    id: 'set-1',
    slug: 'ash_prime_set',
    gameRef: '/AshPrime',
    tags: ['set', 'prime', 'warframe'],
    i18n: { en: { name: 'Ash Prime Set' } },
  },
  {
    id: 'part-1',
    slug: 'ash_prime_blueprint',
    gameRef: '/AshBP',
    tags: ['blueprint', 'prime', 'warframe'],
    i18n: { en: { name: 'Ash Prime Blueprint' } },
  },
  {
    id: 'part-2',
    slug: 'ash_prime_chassis_blueprint',
    gameRef: '/AshChassisBP',
    tags: ['component', 'prime', 'warframe', 'blueprint'],
    i18n: { en: { name: 'Ash Prime Chassis Blueprint' } },
  },
  {
    id: 'part-3',
    slug: 'ash_prime_neuroptics_blueprint',
    gameRef: '/AshHelmetBP',
    tags: ['component', 'prime', 'warframe', 'blueprint'],
    i18n: { en: { name: 'Ash Prime Neuroptics Blueprint' } },
  },
  {
    id: 'part-4',
    slug: 'ash_prime_systems_blueprint',
    gameRef: '/AshSystemsBP',
    tags: ['component', 'prime', 'warframe', 'blueprint'],
    i18n: { en: { name: 'Ash Prime Systems Blueprint' } },
  },
  {
    id: 'mod-1',
    slug: 'primed_continuity',
    gameRef: '/mod/primed-continuity',
    tags: ['mod', 'legendary'],
    maxRank: 10,
    i18n: { en: { name: 'Primed Continuity' } },
  },
  {
    id: 'other-1',
    slug: 'kronen_prime_set',
    gameRef: '/KronenPrime',
    tags: ['set', 'prime', 'weapon'],
    i18n: { en: { name: 'Kronen Prime Set' } },
  },
];

function sellOrder(overrides: Partial<MarketOrder> = {}): MarketOrder {
  return {
    id: 'o-1',
    type: 'sell',
    platinum: 20,
    quantity: 1,
    itemId: 'part-1',
    ...overrides,
  };
}

describe('parseInventoryFile — JSON', () => {
  it('lit une enveloppe { inventory } et ignore les clés inconnues', () => {
    const result = parseInventoryFile(
      JSON.stringify({
        inventory: {
          '/AshBP': 2,
          '/mod/primed-continuity': 12,
          'inconnue': 4,
          '/AshChassisBP': 0,
          '/AshHelmetBP': '3',
        },
      }),
      lookup,
    );
    expect(result.entries).toEqual([
      { key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 2 },
      { key: '/mod/primed-continuity', name: 'Primed Continuity', quantity: 12 },
      { key: '/AshHelmetBP', name: 'Ash Prime Neuroptics Blueprint', quantity: 3 },
    ]);
    expect(result.skipped).toBe(2);
    expect(result.errors).toEqual([]);
  });

  it('lit une liste items par clé, uniqueName ou nom/alias', () => {
    const result = parseInventoryFile(
      JSON.stringify({
        items: [
          { uniqueName: '/AshBP', quantity: 1 },
          { name: 'Châssis Ash Prime', quantity: 2 },
          { name: 'Axi A1 Relic radiant', quantity: '4' },
          { key: 'totalement inconnu', quantity: 3 },
          { name: 'Ash Prime Blueprint', quantity: -1 },
          { name: 'Ash Prime Blueprint', quantity: 2.9 },
        ],
      }),
      lookup,
    );
    expect(result.entries).toEqual([
      { key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 3 },
      { key: '/AshChassisBP', name: 'Ash Prime Chassis Blueprint', quantity: 2 },
      { key: 'relic:axi_a1_relic:radiant', name: 'Axi A1 — Radieuse', quantity: 4 },
    ]);
    expect(result.skipped).toBe(2);
  });

  it('lit un objet simple clé → quantité et un tableau d’objets', () => {
    const simple = parseInventoryFile('{"currency:void-traces": 450, "/AshSet": "2"}', lookup);
    expect(simple.entries).toEqual([
      { key: 'currency:void-traces', name: 'Traces du Néant', quantity: 450 },
      { key: '/AshSet', name: 'Ash Prime Set', quantity: 2 },
    ]);
    const array = parseInventoryFile('[{"key":"/AshBP","quantity":5,"name":"ignoré"}]', lookup);
    expect(array.entries).toEqual([{ key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 5 }]);
  });

  it('additionne les doublons et borne les quantités à 2 000 000 000', () => {
    const result = parseInventoryFile(
      '[{"key":"/AshBP","quantity":1500000000},{"key":"/AshBP","quantity":1500000000},{"key":"/AshBP","quantity":40},{"key":"/mod/primed-continuity","quantity":0}]',
      lookup,
    );
    expect(result.entries).toEqual([{ key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 2_000_000_000 }]);
    expect(result.skipped).toBe(1);
  });

  it('reconnaît une ancienne clé de composant Prime et la convertit en …Component', () => {
    const legacy = '/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisBlueprint';
    const canonical = '/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent';
    const legacyLookup: ImportLookupEntry[] = [{ key: canonical, name: 'Châssis Ash Prime' }];
    const result = parseInventoryFile(JSON.stringify({ inventory: { [legacy]: 2 } }), legacyLookup);
    expect(result.entries).toEqual([{ key: canonical, name: 'Châssis Ash Prime', quantity: 2 }]);
    expect(result.skipped).toBe(0);
  });

  it('signale un JSON illisible, un contenu vide ou trop volumineux', () => {
    expect(parseInventoryFile('{oops', lookup)).toMatchObject({ entries: [], errors: ['Le fichier n’est pas un JSON valide.'] });
    expect(parseInventoryFile('   ', lookup)).toMatchObject({ entries: [], errors: ['Le contenu est vide.'] });
    expect(parseInventoryFile('a'.repeat(1_000_001), lookup)).toMatchObject({
      entries: [],
      errors: ['Contenu trop volumineux (1 Mo maximum).'],
    });
  });

  it('ignore les clés interdites et les quantités invalides', () => {
    const raw = '{"inventory":{"__proto__":2,"constructor":3,"/AshBP":1,"/AshChassisBP":"1e9"}}';
    const result = parseInventoryFile(raw, lookup);
    expect(result.entries).toEqual([{ key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 1 }]);
    expect(result.skipped).toBe(3);
  });
});

describe('parseInventoryFile — CSV', () => {
  it('lit un CSV avec en-tête, guillemets et séparateur point-virgule', () => {
    const csv = '\uFEFFkey;name;quantity\r\n"/AshBP";"Ash Prime Blueprint";2\r\n"/AshChassisBP";"Châssis; Ash";1\r\n';
    const result = parseInventoryFile(csv, lookup);
    expect(result.entries).toEqual([
      { key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 2 },
      { key: '/AshChassisBP', name: 'Ash Prime Chassis Blueprint', quantity: 1 },
    ]);
    expect(result.errors).toEqual([]);
  });

  it('résout par nom sans tenir compte des accents ni de la casse', () => {
    const csv = 'nom,quantite\nprimed continuity,4\n"Châssis Ash Prime",2\nObjet inconnu,9\n';
    const result = parseInventoryFile(csv, lookup);
    expect(result.entries).toEqual([
      { key: '/mod/primed-continuity', name: 'Primed Continuity', quantity: 4 },
      { key: '/AshChassisBP', name: 'Ash Prime Chassis Blueprint', quantity: 2 },
    ]);
    expect(result.skipped).toBe(1);
  });

  it('refuse un en-tête sans quantité et gère les guillemets doublés', () => {
    expect(parseInventoryFile('key,name\n/AshBP,Ash Prime Blueprint', lookup).errors[0]).toMatch(/En-tête CSV invalide/);
    const rows = parseCsvRows('a,"b ""c""",d\r\n1,"ligne\nsuivie",3', ',');
    expect(rows).toEqual([
      ['a', 'b "c"', 'd'],
      ['1', 'ligne\nsuivie', '3'],
    ]);
  });

  it('importe le CSV exporté (aller-retour) avec BOM', () => {
    const rows = [
      { key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 7 },
      { key: 'relic:axi_a1_relic:radiant', name: 'Axi A1 — Radieuse', quantity: 3 },
    ];
    const csv = buildCsvExport(rows);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const parsed = parseInventoryFile(csv, lookup);
    expect(parsed.entries).toEqual(rows);
    expect(parsed.skipped).toBe(0);
  });

  it('neutralise les formules CSV à l’export et conserve l’aller-retour', () => {
    const csv = buildCsvExport([
      { key: '/formula', name: '=1+1', quantity: 2 },
      { key: '/AshBP', name: '@SUM(A1)', quantity: 3 },
    ]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("'@SUM(A1)");
    const parsed = parseInventoryFile(csv, lookup);
    expect(parsed.entries).toEqual([
      { key: '/formula', name: '=1+1', quantity: 2 },
      { key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 3 },
    ]);
    expect(parsed.skipped).toBe(0);
    // Le préfixe neutralisant est retiré à l’import : le nom redevient reconnaissable.
    const byName = parseInventoryFile("name,quantity\n'=1+1,2\n", lookup);
    expect(byName.entries).toEqual([{ key: '/formula', name: '=1+1', quantity: 2 }]);
  });
});

describe('buildInventoryCsvRows', () => {
  it('nomme les clés connues et fournit des replis lisibles', () => {
    const rows = buildInventoryCsvRows(
      {
        '/AshBP': 2,
        'relic:axi_a1_relic:intact': 5,
        'currency:void-traces': 120,
        '/inconnue': 1,
      },
      lookup,
      marketItems,
    );
    const byKey = new Map(rows.map((row) => [row.key, row.name]));
    expect(byKey.get('/AshBP')).toBe('Ash Prime Blueprint');
    expect(byKey.get('relic:axi_a1_relic:intact')).toContain('Intacte');
    expect(byKey.get('currency:void-traces')).toBe('Traces du Néant');
    expect(byKey.get('/inconnue')).toBe('/inconnue');
  });

  it('trie les lignes en français et utilise les noms anglais si demandé', () => {
    const rows = buildInventoryCsvRows({ '/AshChassisBP': 1, '/AshBP': 2 }, lookup, marketItems);
    expect(rows.map((row) => row.name)).toEqual(['Ash Prime Blueprint', 'Ash Prime Chassis Blueprint']);
    const englishItem = {
      id: 'english-1',
      slug: 'english_only',
      gameRef: '/Lotus/EnglishOnlyBlueprint',
      tags: ['prime', 'blueprint'],
      i18n: { en: { name: 'English Only Blueprint' } },
    } as MarketCatalogItem;
    const englishRows = buildInventoryCsvRows(
      { '/Lotus/EnglishOnlyBlueprint': 1 },
      [],
      [englishItem],
      'en',
    );
    expect(englishRows[0].name).toBe('English Only Blueprint');
  });
});

describe('buildMarketOrderImport', () => {
  it('ignore les annonces d’achat et les objets inconnus', () => {
    const result = buildMarketOrderImport(
      [
        sellOrder({ id: 'buy', type: 'buy' }),
        sellOrder({ id: 'unknown', itemId: 'nope' }),
      ],
      marketItems,
      lookup,
    );
    expect(result.entries).toEqual([]);
    expect(result.skippedBuy).toBe(1);
    expect(result.skippedUnknown).toBe(1);
  });

  it('importe une relique avec son raffinement subtype', () => {
    const result = buildMarketOrderImport(
      [
        sellOrder({ itemId: 'relic-1', subtype: 'radiant', quantity: 3 }),
        sellOrder({ id: 'o-2', itemId: 'relic-1', subtype: 'invalide', quantity: 1 }),
        sellOrder({ id: 'o-3', itemId: 'relic-1', quantity: 1 }),
      ],
      marketItems,
      lookup,
    );
    expect(result.entries).toEqual([
      { key: 'relic:axi_a1_relic:radiant', name: 'Axi A1 — Radieuse', quantity: 3 },
    ]);
    expect(result.skippedUnknown).toBe(2);
  });

  it('éclate un ensemble Prime en pièces avec le nom « Ensemble → Pièce »', () => {
    const result = buildMarketOrderImport(
      [sellOrder({ itemId: 'set-1', quantity: 2 })],
      marketItems,
      lookup,
    );
    expect(result.entries).toHaveLength(4);
    expect(result.entries.every((entry) => entry.quantity === 2)).toBe(true);
    expect(result.entries.map((entry) => entry.key).sort()).toEqual([
      '/AshBP',
      '/AshChassisBP',
      '/AshHelmetBP',
      '/AshSystemsBP',
    ]);
    expect(result.entries[0].name).toMatch(/^Ash Prime Set → /);
    expect(result.skippedUnknown).toBe(0);
  });

  it('signale un ensemble sans composition connue', () => {
    const result = buildMarketOrderImport([sellOrder({ itemId: 'other-1' })], marketItems, lookup);
    expect(result.entries).toEqual([]);
    expect(result.skippedUnknown).toBe(1);
  });

  it('rejette un ensemble connu dont aucune pièce n’est dans le lookup local', () => {
    const withoutAshParts = lookup.filter(
      (entry) => !['/AshBP', '/AshChassisBP', '/AshHelmetBP', '/AshSystemsBP'].includes(entry.key),
    );
    const result = buildMarketOrderImport([sellOrder({ itemId: 'set-1', quantity: 2 })], marketItems, withoutAshParts);
    expect(result.entries).toEqual([]);
    expect(result.skippedUnknown).toBe(1);
  });

  it('canonise en …Component une pièce Warframe Prime importée d’un ensemble', () => {
    const xSet = {
      id: 'x-set',
      slug: 'x_prime_set',
      tags: ['set', 'prime', 'warframe'],
      i18n: { en: { name: 'X Prime Set' } },
    } as MarketCatalogItem;
    const xChassis = {
      id: 'x-chassis',
      slug: 'x_prime_chassis_blueprint',
      gameRef: '/Lotus/XPrimeChassisBlueprint',
      tags: ['component', 'prime', 'warframe', 'blueprint'],
      i18n: { en: { name: 'X Prime Chassis Blueprint' } },
    } as MarketCatalogItem;
    const xLookup: ImportLookupEntry[] = [
      { key: '/Lotus/XPrimeChassisComponent', name: 'Châssis X Prime' },
    ];
    expect(resolvePrimeSetPartSlugs(xSet, [xSet, xChassis])).toEqual(['x_prime_chassis_blueprint']);
    const result = buildMarketOrderImport(
      [sellOrder({ itemId: 'x-set', quantity: 2 })],
      [...marketItems, xSet, xChassis],
      xLookup,
    );
    expect(result.entries).toEqual([
      { key: '/Lotus/XPrimeChassisComponent', name: 'X Prime Set → X Prime Chassis Blueprint', quantity: 2 },
    ]);
    expect(result.skippedUnknown).toBe(0);
  });

  it('classe rivens et objets divers hors périmètre', () => {
    const rivenItem = {
      id: 'riven-1',
      slug: 'riven_test',
      tags: ['mod', 'riven_mod'],
      i18n: { en: { name: 'Riven Test' } },
    } as MarketCatalogItem;
    const miscItem = {
      id: 'misc-1',
      slug: 'ornament',
      tags: ['misc'],
      i18n: { en: { name: 'Ornement' } },
    } as MarketCatalogItem;
    const result = buildMarketOrderImport(
      [sellOrder({ id: 'r1', itemId: 'riven-1' }), sellOrder({ id: 'm1', itemId: 'misc-1' })],
      [...marketItems, rivenItem, miscItem],
      lookup,
    );
    expect(result.entries).toEqual([]);
    expect(result.skippedOutOfScope).toBe(2);
    expect(result.skippedUnknown).toBe(0);
  });

  it('rejette une quantité explicite invalide (0, négative, NaN, texte)', () => {
    const result = buildMarketOrderImport(
      [
        sellOrder({ id: 'q1', quantity: 0 }),
        sellOrder({ id: 'q2', quantity: -2 }),
        sellOrder({ id: 'q3', quantity: Number.NaN }),
        sellOrder({ id: 'q4', quantity: 'deux' as unknown as number }),
      ],
      marketItems,
      lookup,
    );
    expect(result.entries).toEqual([]);
    expect(result.skippedUnknown).toBe(4);
  });

  it('applique les multiplicités d’un ensemble Prime (Dual Kamas)', () => {
    const dkSet = {
      id: 'dk-set',
      slug: 'dual_kamas_prime_set',
      tags: ['set', 'prime', 'weapon'],
      i18n: { en: { name: 'Dual Kamas Prime Set' } },
    } as MarketCatalogItem;
    const dkBlade = {
      id: 'dk-blade',
      slug: 'dual_kamas_prime_blade',
      gameRef: '/Lotus/DualKamasPrimeBlade',
      tags: ['component', 'prime', 'weapon'],
      i18n: { en: { name: 'Dual Kamas Prime Blade' } },
    } as MarketCatalogItem;
    const dkBlueprint = {
      id: 'dk-bp',
      slug: 'dual_kamas_prime_blueprint',
      gameRef: '/Lotus/DualKamasPrimeBlueprint',
      tags: ['blueprint', 'prime', 'weapon'],
      i18n: { en: { name: 'Dual Kamas Prime Blueprint' } },
    } as MarketCatalogItem;
    const dkHandle = {
      id: 'dk-handle',
      slug: 'dual_kamas_prime_handle',
      gameRef: '/Lotus/DualKamasPrimeHandle',
      tags: ['component', 'prime', 'weapon'],
      i18n: { en: { name: 'Dual Kamas Prime Handle' } },
    } as MarketCatalogItem;
    const dkLookup: ImportLookupEntry[] = [
      ...lookup,
      { key: '/Lotus/DualKamasPrimeBlade', name: 'Lame Dual Kamas Prime' },
      { key: '/Lotus/DualKamasPrimeBlueprint', name: 'Plan Dual Kamas Prime' },
      { key: '/Lotus/DualKamasPrimeHandle', name: 'Manche Dual Kamas Prime' },
    ];
    const result = buildMarketOrderImport(
      [sellOrder({ itemId: 'dk-set', quantity: 2 })],
      [...marketItems, dkSet, dkBlade, dkBlueprint, dkHandle],
      dkLookup,
    );
    expect(result.entries).toEqual([
      {
        key: '/Lotus/DualKamasPrimeBlade',
        name: 'Dual Kamas Prime Set → Dual Kamas Prime Blade',
        quantity: 4,
      },
      {
        key: '/Lotus/DualKamasPrimeBlueprint',
        name: 'Dual Kamas Prime Set → Dual Kamas Prime Blueprint',
        quantity: 2,
      },
      {
        key: '/Lotus/DualKamasPrimeHandle',
        name: 'Dual Kamas Prime Set → Dual Kamas Prime Handle',
        quantity: 4,
      },
    ]);
    expect(result.skippedUnknown).toBe(0);
  });

  it('compte les références ignorées une fois la limite de 5 000 entrées atteinte', () => {
    const manyItems = [...marketItems];
    const manyLookup = [...lookup];
    const orders = [];
    for (let index = 0; index < 5001; index += 1) {
      const id = `bulk-${index}`;
      manyItems.push({
        id,
        slug: `bulk_${index}`,
        tags: ['mod'],
        i18n: { en: { name: `Bulk ${index}` } },
      } as MarketCatalogItem);
      manyLookup.push({ key: `wfm:bulk_${index}`, name: `Bulk ${index}` });
      orders.push(sellOrder({ id: `o-${index}`, itemId: id }));
    }
    const result = buildMarketOrderImport(orders, manyItems, manyLookup);
    expect(result.entries).toHaveLength(5000);
    expect(result.skippedUnknown).toBe(1);
  });

  it('importe mods et pièces et additionne les annonces du même objet', () => {
    const result = buildMarketOrderImport(
      [
        sellOrder({ id: 's1', itemId: 'mod-1', quantity: 2, rank: 10 }),
        sellOrder({ id: 's2', itemId: 'mod-1', quantity: 3, rank: 0 }),
        sellOrder({ id: 's3', itemId: 'part-1', quantity: 4, visible: false }),
      ],
      marketItems,
      lookup,
    );
    expect(result.entries).toEqual([
      { key: '/mod/primed-continuity', name: 'Primed Continuity', quantity: 5 },
      { key: '/AshBP', name: 'Ash Prime Blueprint', quantity: 4 },
    ]);
  });
});

describe('applyInventory — store', () => {
  beforeEach(() => {
    useAppStore.getState().resetAll();
  });

  it('fusionne en gardant le maximum et conserve les autres clés', () => {
    useAppStore.getState().setInventoryCount('/AshBP', 10);
    useAppStore.getState().setInventoryCount('currency:void-traces', 80);
    useAppStore.getState().applyInventory({ '/AshBP': 4, '/mod/primed-continuity': 2 }, 'merge');
    expect(useAppStore.getState().inventory).toEqual({
      '/AshBP': 10,
      'currency:void-traces': 80,
      '/mod/primed-continuity': 2,
    });
  });

  it('remplace tout l’inventaire en ignorant les entrées invalides', () => {
    useAppStore.getState().setInventoryCount('/AshBP', 10);
    useAppStore.getState().applyInventory(
      { '/AshBP': 3, '/AshChassisBP': 2.9, '/bad': -4, 'x': 'nope' } as unknown as Record<string, number>,
      'replace',
    );
    expect(useAppStore.getState().inventory).toEqual({ '/AshBP': 3, '/AshChassisBP': 2 });
  });

  it('ne touche pas à la session Warframe Market', () => {
    useAppStore.getState().setMarketSession({ token: 'jeton-test', user: { ingameName: 'TennoTest' } });
    useAppStore.getState().applyInventory({ '/AshBP': 1 }, 'merge');
    expect(useAppStore.getState().marketSession?.token).toBe('jeton-test');
  });

  it('refuse une nouvelle clé au-delà de 5 000 entrées et les clés interdites', () => {
    useAppStore.getState().setInventoryCount('/AshBP', 3);
    useAppStore.getState().setInventoryCount('__proto__', 2);
    useAppStore.getState().setInventoryCount('constructor', 2);
    useAppStore.getState().adjustInventory('prototype', 1);
    expect(useAppStore.getState().inventory).toEqual({ '/AshBP': 3 });
    const entries: Record<string, number> = { '/AshBP': 3 };
    for (let index = 0; index < 4999; index += 1) entries[`/bulk${index}`] = 1;
    useAppStore.getState().applyInventory(entries, 'replace');
    useAppStore.getState().setInventoryCount('/AshChassisBP', 1);
    useAppStore.getState().adjustInventory('/AshHelmetBP', 1);
    expect(Object.keys(useAppStore.getState().inventory)).toHaveLength(5000);
    expect(useAppStore.getState().inventory['/AshChassisBP']).toBeUndefined();
    expect(useAppStore.getState().inventory['/AshHelmetBP']).toBeUndefined();
  });

  it('accepte jusqu’à 5 000 références dans sanitizeInventory', async () => {
    const { MAX_INVENTORY_ENTRIES, sanitizeInventory } = await import('@/features/foundry/foundryModel');
    const entries: Record<string, number> = {};
    for (let index = 0; index < MAX_INVENTORY_ENTRIES + 5; index += 1) entries[`/k${index}`] = 1;
    const clean = sanitizeInventory(entries);
    expect(MAX_INVENTORY_ENTRIES).toBe(5000);
    expect(Object.keys(clean ?? {})).toHaveLength(5000);
  });
});
