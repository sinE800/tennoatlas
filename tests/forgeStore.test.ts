import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeComponentLike } from '@/features/foundry/foundryModel';
import type { PortableAppData } from '@/store/useAppStore';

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

const COMPONENTS: RecipeComponentLike[] = [
  { uniqueName: '/bp', name: 'Blueprint', count: 1, kind: 'blueprint' },
  { uniqueName: '/chassis', name: 'Chassis', count: 1, kind: 'part' },
  { uniqueName: '/cell', name: 'Orokin Cell', count: 2, kind: 'resource' },
];

const START = {
  uniqueName: '/f/excalibur',
  kind: 'warframe' as const,
  name: 'Excalibur',
  buildTimeSeconds: 86_400,
  quantity: 1,
  components: COMPONENTS,
};

function stock(counts: Record<string, number>) {
  const state = useAppStore.getState();
  for (const [key, value] of Object.entries(counts)) state.setInventoryCount(key, value);
}

describe('useAppStore — inventaire et forge', () => {
  beforeEach(() => {
    useAppStore.getState().resetAll();
  });

  it('borne les quantités du stock et retire les entrées à zéro', () => {
    const state = useAppStore.getState();
    state.setInventoryCount('/cell', 5.9);
    expect(useAppStore.getState().inventory).toEqual({ '/cell': 5 });
    useAppStore.getState().adjustInventory('/cell', -2);
    expect(useAppStore.getState().inventory).toEqual({ '/cell': 3 });
    useAppStore.getState().adjustInventory('/cell', -99);
    expect(useAppStore.getState().inventory).toEqual({});
    useAppStore.getState().setInventoryCount('/cell', 9_999_999_999);
    expect(useAppStore.getState().inventory['/cell']).toBe(2_000_000_000);
    useAppStore.getState().setInventoryCount('/cell', -4);
    expect(useAppStore.getState().inventory).toEqual({});
    useAppStore.getState().setInventoryCount('   ', 10);
    expect(useAppStore.getState().inventory).toEqual({});
  });

  it('refuse une nouvelle clé au-delà de 5 000 entrées et les clés interdites', () => {
    const entries: Record<string, number> = {};
    for (let index = 0; index < 5000; index += 1) entries[`/k${index}`] = 1;
    useAppStore.getState().applyInventory(entries, 'replace');
    useAppStore.getState().setInventoryCount('/extra', 4);
    useAppStore.getState().adjustInventory('/extra2', 2);
    expect(Object.keys(useAppStore.getState().inventory)).toHaveLength(5000);
    expect(useAppStore.getState().inventory['/extra']).toBeUndefined();
    expect(useAppStore.getState().inventory['/extra2']).toBeUndefined();
    // Une clé existante reste modifiable.
    useAppStore.getState().setInventoryCount('/k0', 9);
    expect(useAppStore.getState().inventory['/k0']).toBe(9);
    useAppStore.getState().setInventoryCount('__proto__', 2);
    useAppStore.getState().setInventoryCount('constructor', 2);
    useAppStore.getState().adjustInventory('prototype', 1);
    expect(Object.keys(useAppStore.getState().inventory)).toHaveLength(5000);
  });

  it('réserve les composants, consomme le blueprint et récupère la fabrication à l’échéance', () => {
    const now = 1_000_000;
    stock({ '/bp': 1, '/chassis': 1, '/cell': 3 });
    useAppStore.getState().addFoundryGoal({ uniqueName: START.uniqueName, kind: 'warframe', name: 'Excalibur', quantity: 1 });
    expect(useAppStore.getState().foundryGoals).toHaveLength(1);

    const result = useAppStore.getState().startFoundryJobs(START, now);
    expect(result).toEqual({ ok: true, count: 1 });
    expect(useAppStore.getState().inventory).toEqual({ '/cell': 1 });

    const job = useAppStore.getState().foundryJobs[0];
    expect(job.uniqueName).toBe('/f/excalibur');
    expect(job.startedAt).toBe(now);
    expect(job.completesAt).toBe(now + 86_400_000);
    expect(job.consumed).toEqual([
      { uniqueName: '/bp', name: 'Blueprint', count: 1 },
      { uniqueName: '/chassis', name: 'Chassis', count: 1 },
      { uniqueName: '/cell', name: 'Orokin Cell', count: 2 },
    ]);

    // Sans nouveau blueprint, impossible de relancer : il est consommé.
    stock({ '/chassis': 1, '/cell': 2 });
    expect(useAppStore.getState().startFoundryJobs(START, now)).toEqual({ ok: false, reason: 'missing' });
    expect(useAppStore.getState().foundryJobs).toHaveLength(1);
    expect(useAppStore.getState().inventory).toEqual({ '/cell': 2, '/chassis': 1 });

    stock({ '/bp': 1 });
    expect(useAppStore.getState().startFoundryJobs(START, now)).toEqual({ ok: true, count: 1 });
    expect(useAppStore.getState().inventory).toEqual({});
    expect(useAppStore.getState().foundryJobs).toHaveLength(2);

    const target = useAppStore.getState().foundryJobs[0];
    expect(useAppStore.getState().claimFoundryJob(target.id, target.completesAt - 1)).toBe(false);
    expect(useAppStore.getState().owned).not.toContain('/f/excalibur');
    expect(useAppStore.getState().claimFoundryJob(target.id, target.completesAt)).toBe(true);
    expect(useAppStore.getState().owned).toContain('/f/excalibur');
    expect(useAppStore.getState().foundryJobs).toHaveLength(1);
    expect(useAppStore.getState().foundryGoals).toHaveLength(0);
    expect(useAppStore.getState().inventory).toEqual({});
    expect(useAppStore.getState().claimFoundryJob('inconnu', now)).toBe(false);
  });

  it('refuse un lancement si un composant manque, sans modifier le stock', () => {
    stock({ '/bp': 1, '/chassis': 0, '/cell': 10 });
    const result = useAppStore.getState().startFoundryJobs({ ...START, quantity: 2 }, 5_000);
    expect(result).toEqual({ ok: false, reason: 'missing' });
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1, '/cell': 10 });
    expect(useAppStore.getState().foundryJobs).toEqual([]);

    stock({ '/bp': 0, '/chassis': 2, '/cell': 4 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 2 }, 5_000)).toEqual({ ok: false, reason: 'missing' });
    expect(useAppStore.getState().foundryJobs).toEqual([]);

    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 0 }, 5_000)).toEqual({ ok: false, reason: 'invalid' });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 11 }, 5_000)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('crée un exemplaire par unité, limite la file à 24 et restitue les composants à l’annulation', () => {
    const now = 2_000_000;
    stock({ '/bp': 20, '/chassis': 20, '/cell': 40 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 10 }, now)).toEqual({ ok: true, count: 10 });
    expect(useAppStore.getState().foundryJobs).toHaveLength(10);
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 10, '/chassis': 10, '/cell': 20 });

    stock({ '/bp': 10, '/chassis': 20, '/cell': 40 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 10 }, now)).toEqual({ ok: true, count: 10 });
    expect(useAppStore.getState().foundryJobs).toHaveLength(20);
    expect(useAppStore.getState().inventory).toEqual({ '/chassis': 10, '/cell': 20 });

    stock({ '/bp': 10, '/chassis': 10, '/cell': 20 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 10 }, now)).toEqual({ ok: false, reason: 'limit' });
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 10, '/chassis': 10, '/cell': 20 });

    const job = useAppStore.getState().foundryJobs[0];
    expect(useAppStore.getState().cancelFoundryJob(job.id)).toBe(true);
    expect(useAppStore.getState().foundryJobs).toHaveLength(19);
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 11, '/chassis': 11, '/cell': 22 });
    expect(useAppStore.getState().cancelFoundryJob(job.id)).toBe(false);
  });

  it('gère les objectifs : cumul, bornes et retrait', () => {
    useAppStore.getState().addFoundryGoal({ uniqueName: '/f/excalibur', kind: 'warframe', name: 'Excalibur', quantity: 1 });
    useAppStore.getState().addFoundryGoal({ uniqueName: '/f/excalibur', kind: 'warframe', name: 'Excalibur', quantity: 2 });
    const goals = useAppStore.getState().foundryGoals;
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ quantity: 3, name: 'Excalibur', kind: 'warframe' });

    useAppStore.getState().setFoundryGoalQuantity(goals[0].id, 0);
    expect(useAppStore.getState().foundryGoals[0].quantity).toBe(1);
    useAppStore.getState().setFoundryGoalQuantity(goals[0].id, 500);
    expect(useAppStore.getState().foundryGoals[0].quantity).toBe(99);

    useAppStore.getState().addFoundryGoal({ uniqueName: '/w/boltor', kind: 'weapon', name: 'Boltor', quantity: 1, imageName: 'boltor.png' });
    expect(useAppStore.getState().foundryGoals).toHaveLength(2);
    useAppStore.getState().removeFoundryGoal(goals[0].id);
    expect(useAppStore.getState().foundryGoals).toHaveLength(1);
    expect(useAppStore.getState().foundryGoals[0].name).toBe('Boltor');
  });

  it('importe des données locales assainies et efface tout avec resetProgress', () => {
    useAppStore.getState().importData({
      inventory: { '/bp': 2.9, '/bad': -5, 'x': 'nope' },
      foundryGoals: [
        { id: 'g1', uniqueName: '/f/excalibur', kind: 'warframe', name: 'Excalibur', quantity: 500, addedAt: 7 },
        { id: '', uniqueName: '/bad', kind: 'weapon', name: 'Invalide', quantity: 1, addedAt: 1 },
      ],
      foundryJobs: [
        {
          id: 'j1',
          uniqueName: '/f/excalibur',
          kind: 'warframe',
          name: 'Excalibur',
          startedAt: 1_000,
          completesAt: 3_000,
          buildTimeSeconds: 2,
          consumed: [
            { uniqueName: '/cell', name: 'Orokin Cell', count: 2 },
            { uniqueName: '/bad', name: '', count: 9 },
          ],
        },
        { id: 'j2', uniqueName: '/x', kind: 'weapon', name: 'Sans dates' },
      ],
      mastered: ['/f/excalibur'],
      tradeJournal: [
        { id: 't1', name: 'Ash Prime Set', buyPrice: 120, sellPrice: 180, quantity: 1, status: 'sold', createdAt: 1_000, soldAt: 2_000 },
        { id: '', name: 'Invalide' },
      ],
      priceAlerts: [
        { id: 'a1', slug: 'ash_prime_set', name: 'Ash Prime Set', direction: 'sell', target: 200, createdAt: 5 },
        { id: 'a2', slug: 'x', name: 'Achat', direction: 'buy', target: 80 },
        { id: 'a3', slug: 'x', name: 'Invalide', direction: 'autre', target: 10 },
        { id: '  ', slug: 'x', name: 'Id vide', direction: 'buy', target: 10 },
        { id: 'a4', slug: ' ', name: 'Slug vide', direction: 'buy', target: 10 },
        { id: 'a5', slug: 'x', name: '   ', direction: 'buy', target: 10 },
      ],
    } as unknown as PortableAppData);

    const state = useAppStore.getState();
    expect(state.inventory).toEqual({ '/bp': 2 });
    expect(state.foundryGoals).toHaveLength(1);
    expect(state.foundryGoals[0]).toMatchObject({ id: 'g1', quantity: 99 });
    expect(state.foundryJobs).toHaveLength(1);
    expect(state.foundryJobs[0].consumed).toEqual([{ uniqueName: '/cell', name: 'Orokin Cell', count: 2 }]);
    expect(state.mastered).toEqual(['/f/excalibur']);
    expect(state.tradeJournal).toEqual([
      { id: 't1', name: 'Ash Prime Set', slug: undefined, buyPrice: 120, sellPrice: 180, quantity: 1, status: 'sold', createdAt: 1_000, soldAt: 2_000 },
    ]);
    expect(state.priceAlerts).toHaveLength(2);
    expect(state.priceAlerts[0]).toMatchObject({ id: 'a1', direction: 'sell', target: 200, createdAt: 5 });
    expect(state.priceAlerts[1]).toMatchObject({ id: 'a2', direction: 'buy', target: 80 });
    expect(typeof state.priceAlerts[1].createdAt).toBe('number');

    state.resetProgress();
    expect(useAppStore.getState()).toMatchObject({
      inventory: {},
      foundryGoals: [],
      foundryJobs: [],
      mastered: [],
      owned: [],
      tradeJournal: [],
      priceAlerts: [],
    });
  });

  it('migre les anciennes clés Prime …Blueprint vers …Component', async () => {
    const { migrateLegacyPrimeKeys } = await import('@/store/useAppStore');
    const legacy = '/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisBlueprint';
    const canonical = '/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent';
    expect(migrateLegacyPrimeKeys({ [legacy]: 2, '/autre': 1 })).toEqual({ [canonical]: 2, '/autre': 1 });
    expect(migrateLegacyPrimeKeys({ [legacy]: 2, [canonical]: 1 })).toEqual({ [canonical]: 3 });
    expect(migrateLegacyPrimeKeys({ '/autre': 1 })).toEqual({ '/autre': 1 });

    useAppStore.getState().applyInventory({ [legacy]: 2 }, 'replace');
    expect(useAppStore.getState().inventory).toEqual({ [canonical]: 2 });

    useAppStore.getState().importData({ inventory: { [legacy]: 3 } } as unknown as PortableAppData);
    expect(useAppStore.getState().inventory).toEqual({ [canonical]: 3 });
  });

  it('ne restaure pas un jeton expiré au rechargement et migre l’inventaire', async () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    const expiredToken = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ exp: 1 }))}.sig`;
    const validToken = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ exp: future }))}.sig`;
    const legacy = '/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisBlueprint';
    const canonical = '/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent';

    localStorage.setItem(
      'tennoatlas:v1',
      JSON.stringify({
        state: {
          inventory: { [legacy]: 4 },
          marketSession: { token: expiredToken, user: { ingameName: 'TennoTest' }, savedAt: 1 },
        },
        version: 1,
      }),
    );
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().marketSession).toBeNull();
    expect(useAppStore.getState().inventory).toEqual({ [canonical]: 4 });

    localStorage.setItem(
      'tennoatlas:v1',
      JSON.stringify({
        state: {
          inventory: {},
          marketSession: { token: validToken, user: { ingameName: 'TennoTest' }, savedAt: 1 },
        },
        version: 1,
      }),
    );
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().marketSession?.token).toBe(validToken);
  });

  it('refuse la 25e alerte et évince proprement la 25e surveillance', () => {
    for (let index = 0; index < 24; index += 1) {
      const added = useAppStore.getState().addPriceAlert({
        slug: `item-${index}`,
        name: `Objet ${index}`,
        direction: 'sell',
        target: 10 + index,
      });
      expect(added).toBe(true);
    }
    expect(
      useAppStore.getState().addPriceAlert({
        slug: 'item-24',
        name: 'Objet 24',
        direction: 'sell',
        target: 12,
      }),
    ).toBe(false);
    expect(useAppStore.getState().priceAlerts).toHaveLength(24);
    // Mettre à jour une alerte existante reste possible même quand la limite est atteinte.
    expect(
      useAppStore.getState().addPriceAlert({
        slug: 'item-0',
        name: 'Objet 0',
        direction: 'sell',
        target: 99,
      }),
    ).toBe(true);
    expect(useAppStore.getState().priceAlerts).toHaveLength(24);
    expect(useAppStore.getState().priceAlerts.find((alert) => alert.slug === 'item-0')?.target).toBe(99);

    for (let index = 0; index < 24; index += 1) {
      useAppStore.getState().toggleTracked({ slug: `tr-${index}`, name: `Suivi ${index}` });
    }
    useAppStore.getState().toggleTracked({ slug: 'tr-24', name: 'Suivi 24' });
    expect(useAppStore.getState().tracked).toHaveLength(24);
    expect(useAppStore.getState().tracked[0].slug).toBe('tr-24');
    expect(useAppStore.getState().tracked.some((entry) => entry.slug === 'tr-0')).toBe(false);
    expect(useAppStore.getState().favorites).not.toContain('tr-0');
    expect(useAppStore.getState().favorites).toContain('tr-24');
  });

  it('refuse le 25e objectif de forge et retourne un booléen', () => {
    for (let index = 0; index < 24; index += 1) {
      expect(
        useAppStore.getState().addFoundryGoal({
          uniqueName: `/f/w${index}`,
          kind: 'warframe',
          name: `W${index}`,
          quantity: 1,
        }),
      ).toBe(true);
    }
    expect(
      useAppStore.getState().addFoundryGoal({
        uniqueName: '/f/w24',
        kind: 'warframe',
        name: 'W24',
        quantity: 1,
      }),
    ).toBe(false);
    expect(useAppStore.getState().foundryGoals).toHaveLength(24);
    // Un objectif existant reste cumulable même quand la limite est atteinte.
    expect(
      useAppStore.getState().addFoundryGoal({
        uniqueName: '/f/w0',
        kind: 'warframe',
        name: 'W0',
        quantity: 2,
      }),
    ).toBe(true);
    expect(useAppStore.getState().foundryGoals).toHaveLength(24);
    expect(useAppStore.getState().foundryGoals.find((goal) => goal.uniqueName === '/f/w0')?.quantity).toBe(3);
  });

  it('assainit les imports et un stockage local altéré', async () => {
    useAppStore.getState().importData({
      platform: 'linux',
      language: 'xx',
      displayName: '   ',
      refreshSeconds: 5000,
      overlay: { opacity: 9, clickThrough: 'oui', compact: true },
      favorites: [' a ', 'a', '', 5],
      tracked: [{ slug: 'x', name: 'X' }, { slug: 'x', name: 'Doublon' }, { slug: '', name: 'Vide' }],
      mastered: 'pas-un-tableau',
    } as unknown as PortableAppData);
    let state = useAppStore.getState();
    expect(state.platform).toBe('pc');
    expect(state.language).toBe('fr');
    expect(state.displayName).toBe('Tenno');
    expect(state.refreshSeconds).toBe(900);
    expect(state.overlay.opacity).toBe(1);
    expect(state.overlay.clickThrough).toBe(false);
    expect(state.overlay.compact).toBe(true);
    expect(state.favorites).toEqual(['a']);
    expect(state.tracked).toHaveLength(1);
    expect(state.mastered).toEqual([]);

    localStorage.setItem(
      'tennoatlas:v1',
      JSON.stringify({
        state: {
          platform: 'linux',
          language: 'xx',
          displayName: 42,
          refreshSeconds: 'vite',
          overlay: { opacity: -3, clickThrough: 'oui', showTrader: false },
          favorites: ['ok', 'ok', '', 3],
          tracked: [{ slug: 't', name: 'T' }, { slug: 't', name: 'T2' }, { name: 'sans-slug' }],
          mastered: 'nope',
          owned: null,
          inventory: { '/cell': -4, '/ok': 3.8 },
          priceAlerts: [
            { id: 'a', slug: 's', name: 'N', direction: 'sell', target: 50 },
            { id: 'a', slug: 's2', name: 'N2', direction: 'sell', target: 20 },
          ],
          // Une clé d'action injectée dans le stockage ne doit jamais écraser une action.
          setPlatform: null,
          addPriceAlert: 1,
        },
        version: 1,
      }),
    );
    await useAppStore.persist.rehydrate();
    state = useAppStore.getState();
    expect(state.platform).toBe('pc');
    expect(state.language).toBe('fr');
    expect(state.displayName).toBe('Tenno');
    expect(state.refreshSeconds).toBe(900);
    expect(state.overlay).toMatchObject({ opacity: 0.5, clickThrough: false, showTrader: false });
    expect(state.favorites).toEqual(['ok']);
    expect(state.tracked).toHaveLength(1);
    expect(state.mastered).toEqual([]);
    expect(state.owned).toEqual([]);
    expect(state.inventory).toEqual({ '/ok': 3 });
    expect(state.priceAlerts).toHaveLength(1);
    expect(typeof state.setPlatform).toBe('function');
    expect(typeof state.addPriceAlert).toBe('function');
  });
});
