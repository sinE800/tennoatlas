import { describe, expect, it } from 'vitest';
import type { MarketCatalogItem } from '@/features/market/marketApi';
import {
  CURRENCY_KEYS,
  CURRENCY_ORDER,
  buildModArcaneCatalog,
  buildPrimePartCatalog,
  buildPrimeSets,
  buildRelicCatalog,
  chanceWithSquad,
  compareNames,
  currencyIdOfKey,
  directRelicStock,
  expectedDucats,
  isCurrencyKey,
  isRelicInventoryKey,
  marketInventoryKey,
  parseRelicInventoryKey,
  refineCost,
  relicInventoryKey,
  resolvePrimeSetPartSlugs,
  runsForAtLeastChance,
  summarizeInventory,
  summarizeRelics,
  voidTracesCap,
} from '@/features/inventory/inventoryModel';

interface MarketFixture {
  slug: string;
  id?: string;
  nameEn?: string;
  nameFr?: string;
  gameRef?: string;
  tags?: string[];
  ducats?: number | null;
  maxRank?: number;
  rarity?: string;
  vaulted?: boolean;
  thumb?: string;
}

function makeMarket(input: MarketFixture): MarketCatalogItem {
  const nameEn = input.nameEn ?? input.slug;
  const nameFr = input.nameFr ?? nameEn;
  return {
    id: input.id ?? `id-${input.slug}`,
    slug: input.slug,
    gameRef: input.gameRef,
    tags: input.tags ?? [],
    ducats: input.ducats,
    maxRank: input.maxRank,
    rarity: input.rarity,
    vaulted: input.vaulted,
    i18n: {
      en: {
        name: nameEn,
        thumb: input.thumb ?? `items/images/en/thumbs/${input.slug}.png`,
      },
      fr: {
        name: nameFr,
        thumb: input.thumb ?? `items/images/fr/thumbs/${input.slug}.png`,
      },
    },
  } as unknown as MarketCatalogItem;
}

const AKSTILETTO_KEY =
  '/Lotus/Types/Recipes/Weapons/WeaponParts/AkstilettoPrimeBarrel';
const NIKANA_KEY = '/Lotus/Types/Recipes/WarframeRecipes/NikanaPrimeBlueprint';

function relicMarketItems(): MarketCatalogItem[] {
  return [
    makeMarket({
      slug: 'axi_a1_relic',
      nameEn: 'Axi A1 Relic',
      nameFr: 'Relique Axi A1',
      tags: ['relic', 'axi'],
      vaulted: true,
    }),
    makeMarket({
      slug: 'requiem_eterna_relic',
      nameEn: 'Requiem Eterna Relic',
      nameFr: 'Relique Requiem Eterna',
      tags: ['relic', 'requiem'],
      vaulted: false,
    }),
    makeMarket({
      slug: 'akstiletto_prime_barrel',
      nameEn: 'Akstiletto Prime Barrel',
      nameFr: 'Barrel Akstiletto Prime',
      gameRef: AKSTILETTO_KEY,
      tags: ['component', 'weapon', 'prime'],
      ducats: 25,
    }),
    makeMarket({
      slug: 'nikana_prime_blueprint',
      nameEn: 'Nikana Prime Blueprint',
      nameFr: 'Plan Nikana Prime',
      gameRef: NIKANA_KEY,
      tags: ['blueprint', 'weapon', 'prime'],
      ducats: 15,
    }),
  ];
}

function rawRelicDrops() {
  return {
    relics: [
      {
        tier: 'Axi',
        relicName: 'A1',
        state: 'Intact',
        rewards: [
          { itemName: 'Nikana Prime Blueprint', rarity: 'Rare', chance: 2 },
          { itemName: 'Akstiletto Prime Barrel', rarity: 'Uncommon', chance: 11 },
        ],
      },
      {
        tier: 'Axi',
        relicName: 'A1',
        state: 'Radiant',
        rewards: [
          { itemName: 'Nikana Prime Blueprint', rarity: 'Rare', chance: 10 },
          { itemName: 'Akstiletto Prime Barrel', rarity: 'Uncommon', chance: 20 },
        ],
      },
      {
        tier: 'Lith',
        relicName: 'A3',
        state: 'Exceptional',
        rewards: [
          { itemName: 'Forma Blueprint', rarity: 'Uncommon', chance: 13 },
          { itemName: 'Unknown Prime Part', rarity: 'Common', chance: 87 },
        ],
      },
      {
        tier: 'Requiem',
        relicName: 'ETERNA',
        state: 'Intact',
        rewards: [{ itemName: 'Fass', rarity: 'Rare', chance: 9.5 }],
      },
      // Entrées invalides : doivent être ignorées.
      { tier: 'Requiem', relicName: undefined, state: 'Intact', rewards: [] },
      { tier: 'Meso', relicName: 'M2', state: 'Unknown', rewards: [] },
    ],
  };
}

const ashBlueprint = makeMarket({
  slug: 'ash_prime_blueprint',
  nameEn: 'Ash Prime Blueprint',
  nameFr: 'Plan Ash Prime',
  gameRef: '/Lotus/AshPrimeBlueprint',
  tags: ['blueprint', 'prime', 'warframe'],
  ducats: 45,
});
const ashChassis = makeMarket({
  slug: 'ash_prime_chassis_blueprint',
  nameEn: 'Ash Prime Chassis Blueprint',
  nameFr: 'Plan Châssis Ash Prime',
  gameRef: '/Lotus/AshPrimeChassisBlueprint',
  tags: ['blueprint', 'component', 'prime', 'warframe'],
  ducats: 15,
});
const ashNeuroptics = makeMarket({
  slug: 'ash_prime_neuroptics_blueprint',
  nameEn: 'Ash Prime Neuroptics Blueprint',
  nameFr: 'Plan Neuroptiques Ash Prime',
  gameRef: '/Lotus/AshPrimeNeuropticsBlueprint',
  tags: ['blueprint', 'component', 'prime', 'warframe'],
  ducats: 45,
});
const ashSystems = makeMarket({
  slug: 'ash_prime_systems_blueprint',
  nameEn: 'Ash Prime Systems Blueprint',
  nameFr: 'Plan Systèmes Ash Prime',
  gameRef: '/Lotus/AshPrimeSystemsBlueprint',
  tags: ['blueprint', 'component', 'prime', 'warframe'],
  ducats: 65,
});
const ashSet = makeMarket({
  slug: 'ash_prime_set',
  nameEn: 'Ash Prime Set',
  nameFr: 'Ensemble Ash Prime',
  gameRef: '/Lotus/AshPrime',
  tags: ['set', 'prime', 'warframe'],
  ducats: 170,
});

function ashMarketItems(): MarketCatalogItem[] {
  return [ashSet, ashBlueprint, ashChassis, ashNeuroptics, ashSystems];
}

describe('clés et devises', () => {
  it('encode, analyse et reconnaît les clés de reliques', () => {
    expect(relicInventoryKey('axi_a1_relic', 'radiant')).toBe('relic:axi_a1_relic:radiant');
    expect(parseRelicInventoryKey('relic:axi_a1_relic:radiant')).toEqual({
      slug: 'axi_a1_relic',
      refinement: 'radiant',
    });
    expect(parseRelicInventoryKey('relic:axi_a1_relic')).toBeNull();
    expect(parseRelicInventoryKey('relic:axi_a1_relic:legendary')).toBeNull();
    expect(parseRelicInventoryKey('currency:platinum')).toBeNull();
    expect(isRelicInventoryKey('relic:requiem_eterna_relic:intact')).toBe(true);
    expect(isRelicInventoryKey('relic:Axi')).toBe(false);
  });

  it('définit les clés de devises', () => {
    expect(CURRENCY_ORDER).toHaveLength(8);
    expect(CURRENCY_KEYS['void-traces']).toBe('currency:void-traces');
    expect(CURRENCY_KEYS['regal-aya']).toBe('currency:regal-aya');
    expect(currencyIdOfKey('currency:regal-aya')).toBe('regal-aya');
    expect(currencyIdOfKey('currency:platinum')).toBe('platinum');
    expect(currencyIdOfKey('currency:inconnu')).toBeNull();
    expect(isCurrencyKey('currency:ducats')).toBe(true);
    expect(isCurrencyKey('relic:axi_a1_relic:intact')).toBe(false);
  });

  it('préfère gameRef puis retombe sur le slug Warframe Market', () => {
    expect(marketInventoryKey({ slug: 'akstiletto_prime_barrel', gameRef: ` ${AKSTILETTO_KEY} ` })).toBe(
      AKSTILETTO_KEY,
    );
    expect(marketInventoryKey({ slug: 'serration', gameRef: '   ' })).toBe('wfm:serration');
    expect(marketInventoryKey({ slug: 'serration' })).toBe('wfm:serration');
  });

  it('canonise les composants Prime Warframe en Component, sauf le blueprint principal', () => {
    expect(
      marketInventoryKey({
        slug: 'ash_prime_chassis_blueprint',
        gameRef: '/Lotus/AshPrimeChassisBlueprint',
        tags: ['blueprint', 'component', 'prime', 'warframe'],
      }),
    ).toBe('/Lotus/AshPrimeChassisComponent');
    expect(
      marketInventoryKey({
        slug: 'ash_prime_blueprint',
        gameRef: '/Lotus/AshPrimeBlueprint',
        tags: ['blueprint', 'prime', 'warframe'],
      }),
    ).toBe('/Lotus/AshPrimeBlueprint');
    // Sans tag component ou prime, la clé reste inchangée.
    expect(
      marketInventoryKey({ slug: 'other', gameRef: '/Lotus/OtherBlueprint', tags: ['blueprint', 'warframe'] }),
    ).toBe('/Lotus/OtherBlueprint');
  });

  it('trie les noms avec le collateur français partagé', () => {
    const names = ['Élan', 'ash', 'Ash Prime', 'Braton 10', 'Braton 2'];
    expect([...names].sort(compareNames)).toEqual(['ash', 'Ash Prime', 'Braton 2', 'Braton 10', 'Élan']);
  });
});

describe('reliques : coûts, plafond et probabilités', () => {
  it('calcule le coût de passage d’un raffinement à un autre', () => {
    expect(refineCost('intact', 'exceptional')).toBe(25);
    expect(refineCost('intact', 'flawless')).toBe(50);
    expect(refineCost('intact', 'radiant')).toBe(100);
    expect(refineCost('exceptional', 'flawless')).toBe(25);
    expect(refineCost('flawless', 'radiant')).toBe(50);
    expect(refineCost('radiant', 'intact')).toBe(0);
  });

  it('calcule le plafond de traces du Néant selon le rang de maîtrise', () => {
    expect(voidTracesCap(0)).toBe(100);
    expect(voidTracesCap(10)).toBe(600);
    expect(voidTracesCap(30)).toBe(1600);
    expect(voidTracesCap(36)).toBe(1900);
    expect(voidTracesCap(-3)).toBe(100);
    expect(voidTracesCap(Number.NaN)).toBe(100);
  });

  it('calcule la chance en escouade de 1 à 4 joueurs', () => {
    expect(chanceWithSquad(10, 1)).toBeCloseTo(10, 6);
    expect(chanceWithSquad(10, 4)).toBeCloseTo(34.39, 2);
    expect(chanceWithSquad(0, 4)).toBe(0);
    expect(chanceWithSquad(100, 4)).toBe(100);
    // Les joueurs sont bornés entre 1 et 4.
    expect(chanceWithSquad(10, 0)).toBeCloseTo(10, 6);
    expect(chanceWithSquad(10, 9)).toBeCloseTo(34.39, 2);
    expect(chanceWithSquad(Number.NaN, 2)).toBe(0);
  });

  it('calcule le nombre d’ouvertures pour atteindre une chance cible', () => {
    expect(runsForAtLeastChance(10)).toBe(22);
    expect(runsForAtLeastChance(10, 50)).toBe(7);
    expect(runsForAtLeastChance(50, 50)).toBe(1);
    expect(runsForAtLeastChance(100)).toBe(1);
    expect(runsForAtLeastChance(0)).toBeNull();
    expect(runsForAtLeastChance(-5)).toBeNull();
    expect(runsForAtLeastChance(50, 100)).toBeNull();
  });

  it('calcule l’espérance de ducats', () => {
    const reward = (chance: number, ducats: number | null) => ({
      name: 'Test',
      englishName: 'Test',
      rarity: 'Rare',
      chance,
      ducats,
    });
    expect(expectedDucats(undefined)).toBeNull();
    expect(expectedDucats([])).toBeNull();
    expect(expectedDucats([reward(50, 15), reward(50, 45)])).toBe(30);
    expect(expectedDucats([reward(25.33, 15), reward(74.67, null)])).toBeCloseTo(3.8, 2);
    expect(expectedDucats([reward(100, 0)])).toBe(0);
    expect(expectedDucats([reward(100, null)])).toBeNull();
  });
});

describe('buildRelicCatalog', () => {
  it('rejette des données WFCD invalides', () => {
    expect(() => buildRelicCatalog(null, relicMarketItems(), 'fr')).toThrow();
    expect(() => buildRelicCatalog({ relics: {} }, relicMarketItems(), 'fr')).toThrow();
    expect(buildRelicCatalog({ relics: [] }, relicMarketItems(), 'fr')).toEqual([]);
  });

  it('regroupe les raffinements, trie par palier et mappe les récompenses', () => {
    const relics = buildRelicCatalog(rawRelicDrops(), relicMarketItems(), 'fr');
    expect(relics.map((relic) => relic.slug)).toEqual([
      'lith_a3_relic',
      'axi_a1_relic',
      'requiem_eterna_relic',
    ]);
    const [lith, axi, requiem] = relics;

    expect(lith.tier).toBe('Lith');
    expect(lith.code).toBe('A3');
    expect(lith.displayName).toBe('Lith A3');
    expect(lith.refinements).toEqual(['exceptional']);
    expect(lith.vaulted).toBe(false);
    expect(lith.name).toBe('Lith A3');
    expect(lith.icon).toBeUndefined();

    expect(axi.tier).toBe('Axi');
    expect(axi.code).toBe('A1');
    expect(axi.displayName).toBe('Axi A1');
    expect(axi.name).toBe('Relique Axi A1');
    expect(axi.englishName).toBe('Axi A1 Relic');
    expect(axi.vaulted).toBe(true);
    expect(axi.icon).toContain('axi_a1_relic');
    expect(axi.refinements).toEqual(['intact', 'radiant']);
    expect(axi.rewards.exceptional).toBeUndefined();
    expect(axi.rewards.flawless).toBeUndefined();

    const intact = axi.rewards.intact ?? [];
    expect((axi.rewards.radiant ?? []).map((reward) => reward.rarity)).toEqual(['Uncommon', 'Rare']);
    expect(intact).toHaveLength(2);
    expect(intact.map((reward) => reward.chance)).toEqual([11, 2]);
    expect(intact[0]).toMatchObject({
      name: 'Barrel Akstiletto Prime',
      englishName: 'Akstiletto Prime Barrel',
      slug: 'akstiletto_prime_barrel',
      key: AKSTILETTO_KEY,
      rarity: 'Uncommon',
      chance: 11,
      ducats: 25,
    });
    expect(intact[1]).toMatchObject({
      name: 'Plan Nikana Prime',
      slug: 'nikana_prime_blueprint',
      key: NIKANA_KEY,
      rarity: 'Rare',
      chance: 2,
      ducats: 15,
    });
    // Les récompenses non reconnues restent affichables sans slug ni ducats.
    const forma = lith.rewards.exceptional?.find((reward) => reward.englishName === 'Forma Blueprint');
    expect(forma).toMatchObject({
      name: 'Forma Blueprint',
      rarity: 'Uncommon',
      chance: 13,
      ducats: null,
    });
    expect(forma?.slug).toBeUndefined();
    expect(forma?.key).toBeUndefined();

    expect(requiem.code).toBe('Eterna');
    expect(requiem.displayName).toBe('Requiem Eterna');
    expect(requiem.name).toBe('Relique Requiem Eterna');
    expect(requiem.englishName).toBe('Requiem Eterna Relic');
    expect(requiem.vaulted).toBe(false);
    expect(requiem.refinements).toEqual(['intact']);
    expect(requiem.rewards.intact).toHaveLength(1);
    expect(requiem.rewards.intact?.[0]).toMatchObject({
      name: 'Fass',
      englishName: 'Fass',
      rarity: 'Rare',
      chance: 9.5,
      ducats: null,
    });
  });

  it('localise en anglais et conserve les codes numériques', () => {
    const relics = buildRelicCatalog(rawRelicDrops(), relicMarketItems(), 'en');
    const axi = relics.find((relic) => relic.slug === 'axi_a1_relic');
    expect(axi?.name).toBe('Axi A1 Relic');
    expect(axi?.rewards.intact?.[0].name).toBe('Akstiletto Prime Barrel');
  });

  it('gère une relique absente du catalogue Warframe Market', () => {
    const raw = {
      relics: [
        {
          tier: 'Neo',
          relicName: 'Z9',
          state: 'Flawless',
          rewards: [{ itemName: 'Forma Blueprint', rarity: 'Uncommon', chance: 100 }],
        },
        { tier: 'Axi', relicName: 'B2', state: 'Radiant', rewards: [] },
      ],
    };
    const relics = buildRelicCatalog(raw, [], 'fr');
    expect(relics.map((relic) => relic.slug)).toEqual(['neo_z9_relic', 'axi_b2_relic']);
    expect(relics[0]).toMatchObject({
      displayName: 'Neo Z9',
      name: 'Neo Z9',
      vaulted: false,
      refinements: ['flawless'],
      rewards: {
        flawless: [{ name: 'Forma Blueprint', englishName: 'Forma Blueprint', rarity: 'Common', chance: 100, ducats: null }],
      },
    });
    expect(relics[0].icon).toBeUndefined();
    expect(relics[1].refinements).toEqual(['radiant']);
    expect(relics[1].rewards.radiant).toEqual([]);
  });
});

describe('summarizeRelics', () => {
  const relics = buildRelicCatalog(rawRelicDrops(), relicMarketItems(), 'fr');

  it('agrège les copies par palier et par raffinement avec la valeur en ducats', () => {
    const inventory = {
      [relicInventoryKey('axi_a1_relic', 'intact')]: 2,
      [relicInventoryKey('axi_a1_relic', 'radiant')]: 1,
      [relicInventoryKey('lith_a3_relic', 'exceptional')]: 3,
      [relicInventoryKey('axi_a1_relic', 'flawless')]: 0,
    };
    const summary = summarizeRelics(relics, inventory);
    expect(directRelicStock(inventory)).toEqual({ types: 2, units: 6 });
    expect(directRelicStock({ '/AshBP': 4, [relicInventoryKey('axi_a1_relic', 'intact')]: 0 })).toEqual({
      types: 0,
      units: 0,
    });
    // Axi Intacte : 11 % × 25 + 2 % × 15 = 3,05 ; Radieuse : 20 % × 25 + 10 % × 15 = 6,5.
    expect(summary.total).toBe(6);
    expect(summary.distinct).toBe(2);
    expect(summary.vaulted).toBe(3);
    expect(summary.ducats).toBe(12.6);
    expect(summary.byRefinement).toEqual({ intact: 2, exceptional: 3, flawless: 0, radiant: 1 });
    expect(summary.byTier).toEqual([
      { tier: 'Lith', count: 3 },
      { tier: 'Axi', count: 3 },
    ]);
  });

  it('retourne des compteurs vides sans reliques possédées', () => {
    const summary = summarizeRelics(relics, {});
    expect(summary.total).toBe(0);
    expect(summary.distinct).toBe(0);
    expect(summary.vaulted).toBe(0);
    expect(summary.ducats).toBe(0);
    expect(summary.byTier).toEqual([]);
    expect(summary.byRefinement).toEqual({ intact: 0, exceptional: 0, flawless: 0, radiant: 0 });
  });
});

describe('buildPrimePartCatalog', () => {
  it('ne garde que les pièces et blueprints Prime, dédupliqués et triés', () => {
    const items = [
      ...ashMarketItems(),
      makeMarket({
        slug: 'akstiletto_prime_barrel',
        nameEn: 'Akstiletto Prime Barrel',
        nameFr: 'Barrel Akstiletto Prime',
        gameRef: AKSTILETTO_KEY,
        tags: ['component', 'weapon', 'prime'],
        ducats: 25,
      }),
      makeMarket({
        slug: 'akstiletto_prime_barrel', // doublon de slug et de clé gameRef
        nameEn: 'Akstiletto Prime Barrel',
        nameFr: 'Barrel Akstiletto Prime',
        gameRef: AKSTILETTO_KEY,
        tags: ['component', 'weapon', 'prime'],
        ducats: 25,
      }),
      makeMarket({ slug: 'axi_a1_relic', tags: ['relic', 'axi'], nameEn: 'Axi A1 Relic' }),
      makeMarket({ slug: 'serration', tags: ['mod', 'common'], nameEn: 'Serration' }),
      makeMarket({ slug: 'credit_booster', tags: ['prime', 'misc'], nameEn: 'Booster' }),
    ];
    const parts = buildPrimePartCatalog(items, 'fr');
    expect(parts).toHaveLength(5);
    expect(new Set(parts.map((part) => part.slug))).toEqual(
      new Set(ashMarketItems().slice(1).map((item) => item.slug).concat('akstiletto_prime_barrel')),
    );
    const names = parts.map((part) => part.name);
    expect(names).toEqual(
      [...names].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true })),
    );
    const chassis = parts.find((part) => part.slug === 'ash_prime_chassis_blueprint');
    expect(chassis).toMatchObject({
      key: '/Lotus/AshPrimeChassisComponent',
      name: 'Plan Châssis Ash Prime',
      englishName: 'Ash Prime Chassis Blueprint',
      ducats: 15,
      isBlueprint: true,
    });
    expect(chassis?.icon).toContain('ash_prime_chassis_blueprint');
    const barrel = parts.find((part) => part.slug === 'akstiletto_prime_barrel');
    expect(barrel).toMatchObject({ key: AKSTILETTO_KEY, isBlueprint: false, ducats: 25 });
  });

  it('accepte un objet sans gameRef avec la clé wfm et des ducats absents', () => {
    const parts = buildPrimePartCatalog(
      [
        makeMarket({
          slug: 'mystery_prime_part',
          nameEn: 'Mystery Prime Part',
          tags: ['component', 'prime', 'warframe'],
        }),
      ],
      'fr',
    );
    expect(parts[0]).toMatchObject({ key: 'wfm:mystery_prime_part', ducats: null });
  });

  it('inclut les pièces Prime sans tag component ou blueprint (Kavasa)', () => {
    const parts = buildPrimePartCatalog(
      [
        makeMarket({
          slug: 'kavasa_prime_band',
          nameEn: 'Kavasa Prime Band',
          nameFr: 'Bande Kavasa Prime',
          gameRef: '/Lotus/KavasaBand',
          tags: ['prime'],
          ducats: 45,
        }),
        makeMarket({ slug: 'gilded_truth', tags: ['syndicate', 'mod', 'rare', 'primary', 'prime'] }),
      ],
      'fr',
    );
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({
      slug: 'kavasa_prime_band',
      key: '/Lotus/KavasaBand',
      ducats: 45,
      isBlueprint: false,
    });
  });
});

describe('buildPrimeSets', () => {
  it('utilise la composition exacte d’un ensemble connu et calcule la progression', () => {
    const inventory = {
      '/Lotus/AshPrimeBlueprint': 1,
      '/Lotus/AshPrimeChassisComponent': 1,
      '/Lotus/AshPrimeNeuropticsComponent': 1,
    };
    const sets = buildPrimeSets(ashMarketItems(), inventory, 'fr');
    expect(sets).toHaveLength(1);
    const ash = sets[0];
    expect(ash).toMatchObject({
      slug: 'ash_prime_set',
      name: 'Ensemble Ash Prime',
      ducats: 170,
      totalParts: 4,
      ownedParts: 3,
      totalDucats: 170,
      missingDucats: 65,
      percent: 75,
      complete: false,
    });
    expect(ash.parts.map((part) => part.slug).sort()).toEqual(
      [
        'ash_prime_blueprint',
        'ash_prime_chassis_blueprint',
        'ash_prime_neuroptics_blueprint',
        'ash_prime_systems_blueprint',
      ].sort(),
    );
    expect(ash.missingParts).toHaveLength(1);
    expect(ash.missingParts[0]).toMatchObject({
      slug: 'ash_prime_systems_blueprint',
      key: '/Lotus/AshPrimeSystemsComponent',
      required: 1,
      owned: 0,
      missing: 1,
      ducats: 65,
    });
    const blueprint = ash.parts.find((part) => part.slug === 'ash_prime_blueprint');
    expect(blueprint).toMatchObject({
      key: '/Lotus/AshPrimeBlueprint',
      name: 'Plan Ash Prime',
      required: 1,
      owned: 1,
      missing: 0,
      ducats: 45,
    });
    expect(ash.icon).toContain('ash_prime_set');
  });

  it('marque un ensemble complet quand toutes les pièces sont possédées', () => {
    const inventory = {
      '/Lotus/AshPrimeBlueprint': 2,
      '/Lotus/AshPrimeChassisComponent': 1,
      '/Lotus/AshPrimeNeuropticsComponent': 1,
      '/Lotus/AshPrimeSystemsComponent': 1,
    };
    const [ash] = buildPrimeSets(ashMarketItems(), inventory, 'fr');
    expect(ash.complete).toBe(true);
    expect(ash.ownedParts).toBe(4);
    expect(ash.missingParts).toEqual([]);
    expect(ash.missingDucats).toBe(0);
    expect(ash.percent).toBe(100);
  });

  it('retombe sur le préfixe du nom pour un ensemble inconnu du mapping', () => {
    const set = makeMarket({
      slug: 'orion_prime_set',
      nameEn: 'Orion Prime Set',
      nameFr: 'Ensemble Orion Prime',
      tags: ['set', 'prime', 'warframe'],
      ducats: 200,
    });
    const partA = makeMarket({
      slug: 'orion_prime_blueprint',
      nameEn: 'Orion Prime Blueprint',
      nameFr: 'Plan Orion Prime',
      gameRef: '/Lotus/OrionPrimeBlueprint',
      tags: ['blueprint', 'prime', 'warframe'],
      ducats: 50,
    });
    const partB = makeMarket({
      slug: 'orion_prime_chassis_blueprint',
      nameEn: 'Orion Prime Chassis Blueprint',
      nameFr: 'Plan Châssis Orion Prime',
      gameRef: '/Lotus/OrionPrimeChassisBlueprint',
      tags: ['blueprint', 'component', 'prime', 'warframe'],
      ducats: 25,
    });
    const unrelated = makeMarket({
      slug: 'orionium_prime_barrel',
      nameEn: 'Orionium Prime Barrel',
      nameFr: 'Barrel Orionium Prime',
      tags: ['component', 'prime', 'weapon'],
      ducats: 100,
    });
    const sets = buildPrimeSets([set, partA, partB, unrelated], { '/Lotus/OrionPrimeBlueprint': 2 }, 'fr');
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({
      slug: 'orion_prime_set',
      totalParts: 2,
      ownedParts: 1,
      missingDucats: 25,
      totalDucats: 75,
      percent: 50,
      complete: false,
    });
    expect(sets[0].parts.map((part) => part.slug).sort()).toEqual([
      'orion_prime_blueprint',
      'orion_prime_chassis_blueprint',
    ]);
  });

  it('gère les ensembles à pièces multiples (Dual Kamas : deux lames, deux manches)', () => {
    const set = makeMarket({
      slug: 'dual_kamas_prime_set',
      nameEn: 'Dual Kamas Prime Set',
      nameFr: 'Ensemble Dual Kamas Prime',
      tags: ['set', 'prime', 'weapon'],
      ducats: 305,
    });
    const blade = makeMarket({
      slug: 'dual_kamas_prime_blade',
      nameEn: 'Dual Kamas Prime Blade',
      nameFr: 'Lame Dual Kamas Prime',
      gameRef: '/Lotus/DualKamasPrimeBlade',
      tags: ['component', 'prime', 'weapon'],
      ducats: 100,
    });
    const blueprint = makeMarket({
      slug: 'dual_kamas_prime_blueprint',
      nameEn: 'Dual Kamas Prime Blueprint',
      nameFr: 'Plan Dual Kamas Prime',
      gameRef: '/Lotus/DualKamasPrimeBlueprint',
      tags: ['blueprint', 'prime', 'weapon'],
      ducats: 15,
    });
    const handle = makeMarket({
      slug: 'dual_kamas_prime_handle',
      nameEn: 'Dual Kamas Prime Handle',
      nameFr: 'Manche Dual Kamas Prime',
      gameRef: '/Lotus/DualKamasPrimeHandle',
      tags: ['component', 'prime', 'weapon'],
      ducats: 45,
    });
    const items = [set, blade, blueprint, handle];
    expect(resolvePrimeSetPartSlugs(set, items)).toEqual([
      'dual_kamas_prime_blade',
      'dual_kamas_prime_blade',
      'dual_kamas_prime_blueprint',
      'dual_kamas_prime_handle',
      'dual_kamas_prime_handle',
    ]);
    const [partial] = buildPrimeSets(items, { '/Lotus/DualKamasPrimeBlade': 1, '/Lotus/DualKamasPrimeBlueprint': 1 }, 'fr');
    expect(partial).toMatchObject({ totalParts: 5, ownedParts: 2, percent: 40, complete: false });
    expect(partial.parts.find((part) => part.slug === 'dual_kamas_prime_blade')).toMatchObject({
      required: 2,
      owned: 1,
      missing: 1,
    });
    expect(partial.totalDucats).toBe(305);
    expect(partial.missingDucats).toBe(190);
    const ownedBoth = {
      '/Lotus/DualKamasPrimeBlade': 2,
      '/Lotus/DualKamasPrimeBlueprint': 1,
      '/Lotus/DualKamasPrimeHandle': 2,
    };
    const [complete] = buildPrimeSets(items, ownedBoth, 'fr');
    expect(complete).toMatchObject({ ownedParts: 5, percent: 100, complete: true, missingDucats: 0 });
  });

  it('ignore un ensemble sans pièce résolue', () => {
    const lone = makeMarket({
      slug: 'lone_prime_set',
      nameEn: 'Lone Prime Set',
      nameFr: 'Ensemble Lone Prime',
      tags: ['set', 'prime'],
      ducats: 10,
    });
    expect(buildPrimeSets([lone], {}, 'fr')).toEqual([]);
  });

  it('ne confond pas une clé héritée de Object avec un ensemble du mapping', () => {
    const ctor = makeMarket({ slug: 'constructor', nameEn: 'Constructor Prime Set', tags: ['set', 'prime'] });
    const proto = makeMarket({ slug: 'toString', nameEn: 'Proto Prime Set', tags: ['set', 'prime'] });
    expect(resolvePrimeSetPartSlugs(ctor, [])).toEqual([]);
    expect(resolvePrimeSetPartSlugs(proto, [])).toEqual([]);
  });
});

describe('buildModArcaneCatalog', () => {
  function modItems(): MarketCatalogItem[] {
    return [
      makeMarket({
        slug: 'primed_continuity',
        nameEn: 'Primed Continuity',
        nameFr: 'Continuité Accrue',
        gameRef: '/Lotus/Upgrades/PrimedContinuity',
        tags: ['mod', 'legendary', 'warframe'],
        maxRank: 10,
      }),
      makeMarket({
        slug: 'arcane_energize',
        nameEn: 'Arcane Energize',
        nameFr: 'Arcane Énergétique',
        gameRef: '/Lotus/Upgrades/ArcaneEnergize',
        tags: ['legendary', 'arcane_enhancement'],
        maxRank: 5,
        rarity: 'Legendary',
      }),
      makeMarket({
        slug: 'serration',
        nameEn: 'Serration',
        nameFr: 'Serration',
        tags: ['mod', 'common', 'rifle'],
        maxRank: 10,
      }),
      makeMarket({
        slug: 'peculiar_impetus',
        nameEn: 'Peculiar Impetus',
        nameFr: 'Élan Singulier',
        tags: ['mod', 'arcane_enhancement', 'peculiar', 'warframe'],
        maxRank: 5,
      }),
      makeMarket({
        slug: 'riven_mod_test',
        nameEn: 'Riven Test',
        tags: ['mod', 'riven_mod'],
      }),
      makeMarket({
        slug: 'some_augment_mod',
        nameEn: 'Some Augment',
        tags: ['mod', 'augment'],
      }),
      makeMarket({
        slug: 'veiled_test',
        nameEn: 'Veiled Test',
        tags: ['mod', 'veiled_riven'],
      }),
      makeMarket({
        slug: 'riven_shotgun_test',
        nameEn: 'Riven Shotgun Test',
        tags: ['mod'],
      }),
      makeMarket({ slug: 'axi_a1_relic', nameEn: 'Axi A1 Relic', tags: ['relic', 'axi'] }),
    ];
  }

  it('garde mods et arcanes, exclut les rivens et déduit rareté et rang', () => {
    const entries = buildModArcaneCatalog(modItems(), 'fr');
    expect(entries.map((entry) => entry.slug)).toEqual([
      'arcane_energize',
      'primed_continuity',
      'peculiar_impetus',
      'serration',
    ]);
    const peculiar = entries.find((entry) => entry.slug === 'peculiar_impetus');
    expect(peculiar).toMatchObject({ kind: 'mod', name: 'Élan Singulier', englishName: 'Peculiar Impetus' });
    expect(peculiar?.aliases).toContain('Peculiar Impetus');
    const arcane = entries.find((entry) => entry.slug === 'arcane_energize');
    expect(arcane).toMatchObject({
      key: '/Lotus/Upgrades/ArcaneEnergize',
      kind: 'arcane',
      name: 'Arcane Énergétique',
      englishName: 'Arcane Energize',
      maxRank: 5,
      rarity: 'legendary',
    });
    expect(arcane?.icon).toContain('arcane_energize');
    const mod = entries.find((entry) => entry.slug === 'primed_continuity');
    expect(mod).toMatchObject({
      key: '/Lotus/Upgrades/PrimedContinuity',
      kind: 'mod',
      name: 'Continuité Accrue',
      maxRank: 10,
      rarity: 'legendary',
    });
    const serration = entries.find((entry) => entry.slug === 'serration');
    expect(serration).toMatchObject({ key: 'wfm:serration', kind: 'mod', rarity: 'common', maxRank: 10 });
  });

  it('retourne une liste vide sans mod ni arcane', () => {
    expect(buildModArcaneCatalog([], 'fr')).toEqual([]);
  });
});

describe('summarizeInventory', () => {
  it('agrège reliques, pièces Prime, mods et arcanes possédés', () => {
    const marketItems = [
      ...relicMarketItems(),
      ...ashMarketItems(),
      makeMarket({
        slug: 'primed_continuity',
        nameEn: 'Primed Continuity',
        nameFr: 'Continuité Accrue',
        gameRef: '/Lotus/Upgrades/PrimedContinuity',
        tags: ['mod', 'legendary', 'warframe'],
        maxRank: 10,
      }),
      makeMarket({
        slug: 'arcane_energize',
        nameEn: 'Arcane Energize',
        nameFr: 'Arcane Énergétique',
        gameRef: '/Lotus/Upgrades/ArcaneEnergize',
        tags: ['legendary', 'arcane_enhancement'],
        maxRank: 5,
      }),
    ];
    const relics = buildRelicCatalog(rawRelicDrops(), marketItems, 'fr');
    const primeParts = buildPrimePartCatalog(marketItems, 'fr');
    const modArcanes = buildModArcaneCatalog(marketItems, 'fr');
    const inventory = {
      [relicInventoryKey('axi_a1_relic', 'intact')]: 2,
      [relicInventoryKey('axi_a1_relic', 'radiant')]: 1,
      '/Lotus/AshPrimeChassisComponent': 2,
      '/Lotus/Upgrades/PrimedContinuity': 3,
      '/Lotus/Upgrades/ArcaneEnergize': 1,
      '/Lotus/AshPrimeSystemsComponent': 0,
    };
    const summary = summarizeInventory({ inventory, relics, primeParts, modArcanes });
    expect(summary).toEqual({
      relicTypes: 2,
      relicUnits: 3,
      relicDucats: 12.6,
      primeTypes: 1,
      primeUnits: 2,
      primeDucats: 30,
      modTypes: 1,
      modCopies: 3,
      arcaneTypes: 1,
      arcaneCopies: 1,
    });
  });

  it('retourne des zéros quand l’inventaire est vide', () => {
    expect(
      summarizeInventory({
        inventory: {},
        relics: [],
        primeParts: [],
        modArcanes: [],
      }),
    ).toEqual({
      relicTypes: 0,
      relicUnits: 0,
      relicDucats: 0,
      primeTypes: 0,
      primeUnits: 0,
      primeDucats: 0,
      modTypes: 0,
      modCopies: 0,
      arcaneTypes: 0,
      arcaneCopies: 0,
    });
  });
});
