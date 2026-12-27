import { describe, expect, it } from 'vitest';
import type { MarketItem, RawRelicItem, RelicInventoryEntry } from '@/lib/types';
import type { RawApiResponse } from '@/lib/http';
import {
  decodeRelicInventoryResponse,
  DEMO_RELIC_INVENTORY,
  parseRelicInventoryBinary,
  RelicImportError,
} from './aleca';
import {
  buildMarketMaps,
  buildRelicCatalog,
  formatChance,
  summarizeInventory,
  valuateRelic,
} from './relicModel';
import { sanitizePortableData } from '../settings/DataCard';

interface RawBinaryEntry {
  tier: number;
  refinement: number;
  code: string;
  count: number;
}

function encodeBinary(entries: RawBinaryEntry[]): Uint8Array {
  const bytes = new Uint8Array(4 + entries.length * 9);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, entries.length, true);
  entries.forEach((entry, index) => {
    const offset = 4 + index * 9;
    bytes[offset] = entry.tier;
    bytes[offset + 1] = entry.refinement;
    for (let charIndex = 0; charIndex < 3; charIndex += 1) {
      bytes[offset + 2 + charIndex] = entry.code.charCodeAt(charIndex) || 0;
    }
    view.setUint32(offset + 5, entry.count, true);
  });
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function response(patch: Partial<RawApiResponse>): RawApiResponse {
  return { status: 200, body: '', contentType: 'application/json', base64: false, fromCache: false, ...patch };
}

const bytes = encodeBinary([
  { tier: 3, refinement: 0, code: 'A1', count: 4 },
  { tier: 3, refinement: 3, code: 'A1', count: 1 },
  { tier: 0, refinement: 4, code: 'P10', count: 2 },
  { tier: 1, refinement: 5, code: 'C5', count: 3 },
  { tier: 2, refinement: 6, code: 'K3', count: 5 },
  { tier: 4, refinement: 3, code: 'I', count: 1 },
]);

describe('decodeur AlecaFrame', () => {
  it('decode le format binaire 9 octets par relique', () => {
    const entries = parseRelicInventoryBinary(bytes);
    expect(entries).toHaveLength(6);
    // Tri stable : Lith, Meso, Neo, Axi, Requiem.
    expect(entries.find((entry) => entry.tier === 'Axi' && entry.refinement === 'Intact')).toMatchObject({
      tier: 'Axi',
      refinement: 'Intact',
      code: 'A1',
      name: 'Axi A1',
      count: 4,
    });
    expect(entries.find((entry) => entry.tier === 'Lith')).toMatchObject({ refinement: 'Exceptional', count: 2 });
    expect(entries.find((entry) => entry.tier === 'Meso')).toMatchObject({ refinement: 'Flawless', count: 3 });
    expect(entries.find((entry) => entry.tier === 'Neo')).toMatchObject({ refinement: 'Radiant', count: 5 });
    expect(entries.find((entry) => entry.tier === 'Requiem')).toMatchObject({ code: 'I', count: 1 });
  });

  it('fusionne les doublons et ignore les quantites nulles', () => {
    const merged = parseRelicInventoryBinary(
      encodeBinary([
        { tier: 3, refinement: 0, code: 'A1', count: 2 },
        { tier: 3, refinement: 0, code: 'A1', count: 3 },
        { tier: 0, refinement: 0, code: 'A1', count: 0 },
      ]),
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.count).toBe(5);
  });

  it('rejette les charges tronquees ou corrompues', () => {
    expect(() => parseRelicInventoryBinary(bytes.subarray(0, bytes.length - 1))).toThrow(RelicImportError);
    expect(() => parseRelicInventoryBinary(new Uint8Array([1, 2]))).toThrow(RelicImportError);
    const bad = encodeBinary([{ tier: 9, refinement: 0, code: 'A1', count: 1 }]);
    expect(() => parseRelicInventoryBinary(bad)).toThrow(RelicImportError);
  });

  it('accepte le texte base64 brut, la chaine JSON base64 et le binaire brut', () => {
    const base64 = toBase64(bytes);
    expect(decodeRelicInventoryResponse(response({ body: base64, contentType: 'text/plain' }))).toHaveLength(6);
    expect(decodeRelicInventoryResponse(response({ body: JSON.stringify(base64), contentType: 'application/json' }))).toHaveLength(6);
    expect(
      decodeRelicInventoryResponse(
        response({ body: JSON.stringify({ base64 }), contentType: 'application/json' }),
      ),
    ).toHaveLength(6);
    expect(
      decodeRelicInventoryResponse(
        response({ body: base64, contentType: 'application/octet-stream', base64: true }),
      ),
    ).toHaveLength(6);
    // Corps binaire dont le Content-Type annonce du texte (base64 de base64).
    expect(
      decodeRelicInventoryResponse(
        response({ body: toBase64(new TextEncoder().encode(base64)), contentType: 'application/octet-stream', base64: true }),
      ),
    ).toHaveLength(6);
  });

  it('traduit un jeton invalide en erreur lisible sans exposer le jeton', () => {
    const invalid = response({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ title: 'An error occurred', status: 500, detail: 'Invalid token' }),
    });
    expect(() => decodeRelicInventoryResponse(invalid)).toThrow(/Jeton refusé/);
    try {
      decodeRelicInventoryResponse(invalid);
    } catch (error) {
      expect(error).toBeInstanceOf(RelicImportError);
      expect((error as RelicImportError).code).toBe('invalid');
    }
  });

  it('fournit un exemple de demonstration non vide et sans doublon', () => {
    expect(DEMO_RELIC_INVENTORY.length).toBeGreaterThan(4);
    const keys = DEMO_RELIC_INVENTORY.map((entry) => `${entry.name}|${entry.refinement}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(DEMO_RELIC_INVENTORY.reduce((sum, entry) => sum + entry.count, 0)).toBeGreaterThan(20);
  });
});

const RAW: RawRelicItem[] = [
  {
    uniqueName: 'intact',
    name: 'Axi A1 Intact',
    imageName: 'RelicAxiA.png',
    vaulted: true,
    rewards: [
      { chance: 98, rarity: 'Common', item: { name: 'Common Prime Part', warframeMarket: { urlName: 'common_prime_part' } } },
      { chance: 2, rarity: 'Rare', item: { name: 'Nikana Prime Blueprint', warframeMarket: { urlName: 'nikana_prime_blueprint' } } },
    ],
  },
  {
    uniqueName: 'radiant',
    name: 'Axi A1 Radiant',
    imageName: 'RelicAxiA.png',
    vaulted: true,
    rewards: [
      { chance: 90, rarity: 'Common', item: { name: 'Common Prime Part', warframeMarket: { urlName: 'common_prime_part' } } },
      { chance: 10, rarity: 'Rare', item: { name: 'Nikana Prime Blueprint', warframeMarket: { urlName: 'nikana_prime_blueprint' } } },
    ],
  },
  {
    uniqueName: 'unrefined',
    name: 'Axi A1 Relic',
    rewards: [{ chance: 100, rarity: 'Common', item: { name: 'Should Be Ignored' } }],
  },
];

const MARKET_ITEMS: MarketItem[] = [
  {
    id: '1',
    slug: 'common_prime_part',
    ducats: 15,
    i18n: { fr: { name: 'Pièce commune' }, en: { name: 'Common Prime Part' } },
  },
  {
    id: '2',
    slug: 'nikana_prime_blueprint',
    ducats: 45,
    i18n: { fr: { name: 'Nikana Prime - Schéma' }, en: { name: 'Nikana Prime Blueprint' } },
  },
];

describe('modele des reliques', () => {
  const catalog = buildRelicCatalog(RAW);
  const market = buildMarketMaps(MARKET_ITEMS);
  const relic = catalog.get('Axi A1');

  it('regroupe les variantes WFCD en reliques avec quatre raffinements', () => {
    expect(catalog.size).toBe(1);
    expect(relic).toBeDefined();
    expect(relic?.vaulted).toBe(true);
    expect(relic?.rewards).toHaveLength(2);
    expect(relic?.rewards[1]?.chances).toEqual({ Intact: 2, Radiant: 10 });
  });

  it('calcule la valeur attendue en ducats et la couverture des chances', () => {
    expect(relic).toBeDefined();
    if (!relic) return;
    const intact = valuateRelic(relic, 'Intact', market);
    expect(intact.evDucats).toBeCloseTo(15.6, 5);
    expect(intact.knownChance).toBeCloseTo(100, 5);
    // Tri par contribution attendue : 98 % × 15 = 14,7 ducats passe devant 2 % × 45 = 0,9 ducat.
    expect(intact.rows[0]?.reward.slug).toBe('common_prime_part');
    expect(intact.rows[1]?.reward.slug).toBe('nikana_prime_blueprint');
    expect(intact.rows[1]?.expectedDucats).toBeCloseTo(0.9, 5);
    const radiant = valuateRelic(relic, 'Radiant', market);
    expect(radiant.evDucats).toBeCloseTo(18, 5);
    // Raffinement sans données dans ce jeu de test.
    expect(valuateRelic(relic, 'Exceptional', market).evDucats).toBeNull();
    // Sans catalogue de marché : pas d'estimation.
    expect(valuateRelic(relic, 'Intact', null).evDucats).toBeNull();
  });

  it('resume un inventaire (quantites, paliers, radiantes, valeur cumulee)', () => {
    const entries: RelicInventoryEntry[] = [
      { tier: 'Axi', refinement: 'Intact', code: 'A1', name: 'Axi A1', count: 2 },
      { tier: 'Axi', refinement: 'Radiant', code: 'A1', name: 'Axi A1', count: 1 },
      { tier: 'Meso', refinement: 'Intact', code: 'C5', name: 'Meso C5', count: 3 },
    ];
    const summary = summarizeInventory(entries, catalog, market);
    expect(summary.totalRelics).toBe(6);
    expect(summary.distinctRelics).toBe(2);
    expect(summary.radiantCount).toBe(1);
    expect(summary.tierCounts).toMatchObject({ Axi: 3, Meso: 3, Lith: 0 });
    expect(summary.totalExpectedDucats).toBeCloseTo(49.2, 5);
    expect(summary.views.find((view) => view.entry.name === 'Meso C5')?.valuation).toBeUndefined();
    expect(summarizeInventory(entries, null, market).totalExpectedDucats).toBeNull();
    expect(summarizeInventory(entries, catalog, null).totalExpectedDucats).toBeNull();
  });

  it('formate les chances en francais', () => {
    expect(formatChance(25.33)).toBe('25,33 %');
    expect(formatChance(2)).toBe('2 %');
  });
});

describe('sauvegarde locale', () => {
  it('nettoie les donnees importees et ignore les secrets et champs inconnus', () => {
    const clean = sanitizePortableData({
      platform: 'ps4',
      language: 'de',
      displayName: '  Alice  ',
      refreshSeconds: 5,
      overlay: { opacity: 0.1, clickThrough: true, compact: 'oui', showCycles: false, token: 'x' },
      favorites: ['ash_prime_set', 'ash_prime_set', 42],
      tracked: [
        { slug: 'ash_prime_set', name: 'Ash Prime - Set', icon: 'icon.png', addedAt: 12 },
        { slug: 'bad' },
      ],
      mastered: ['/Lotus/Powersuits/Ninja/Ninja'],
      owned: 'pas-un-tableau',
      token: 'secret',
      unknown: { nested: true },
    });

    expect(clean.platform).toBe('ps4');
    expect(clean.language).toBeUndefined();
    expect(clean.displayName).toBe('Alice');
    expect(clean.refreshSeconds).toBe(15);
    expect(clean.overlay).toEqual({ opacity: 0.5, clickThrough: true, showCycles: false });
    expect(clean.favorites).toEqual(['ash_prime_set']);
    expect(clean.tracked).toHaveLength(1);
    expect(clean.tracked?.[0]).toMatchObject({ slug: 'ash_prime_set', icon: 'icon.png', addedAt: 12 });
    expect(clean.mastered).toEqual(['/Lotus/Powersuits/Ninja/Ninja']);
    expect(clean.owned).toBeUndefined();
    expect((clean as Record<string, unknown>).token).toBeUndefined();
    expect(sanitizePortableData({})).toEqual({});
  });
});
