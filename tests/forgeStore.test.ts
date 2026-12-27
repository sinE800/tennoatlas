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
    useAppStore.getState().setInventoryCount('/cell', 9_999_999);
    expect(useAppStore.getState().inventory['/cell']).toBe(1_000_000);
    useAppStore.getState().setInventoryCount('/cell', -4);
    expect(useAppStore.getState().inventory).toEqual({});
    useAppStore.getState().setInventoryCount('   ', 10);
    expect(useAppStore.getState().inventory).toEqual({});
  });

  it('réserve les composants, garde le blueprint et récupère la fabrication à l’échéance', () => {
    const now = 1_000_000;
    stock({ '/bp': 1, '/chassis': 1, '/cell': 3 });
    useAppStore.getState().addFoundryGoal({ uniqueName: START.uniqueName, kind: 'warframe', name: 'Excalibur', quantity: 1 });
    expect(useAppStore.getState().foundryGoals).toHaveLength(1);

    const result = useAppStore.getState().startFoundryJobs(START, now);
    expect(result).toEqual({ ok: true, count: 1 });
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1, '/cell': 1 });

    const job = useAppStore.getState().foundryJobs[0];
    expect(job.uniqueName).toBe('/f/excalibur');
    expect(job.startedAt).toBe(now);
    expect(job.completesAt).toBe(now + 86_400_000);
    expect(job.consumed).toEqual([
      { uniqueName: '/chassis', name: 'Chassis', count: 1 },
      { uniqueName: '/cell', name: 'Orokin Cell', count: 2 },
    ]);

    // Le blueprint est réutilisable : on peut relancer dès que les autres composants sont là.
    stock({ '/chassis': 1, '/cell': 2 });
    expect(useAppStore.getState().startFoundryJobs(START, now)).toEqual({ ok: true, count: 1 });
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1 });
    expect(useAppStore.getState().foundryJobs).toHaveLength(2);

    const target = useAppStore.getState().foundryJobs[0];
    expect(useAppStore.getState().claimFoundryJob(target.id, target.completesAt - 1)).toBe(false);
    expect(useAppStore.getState().owned).not.toContain('/f/excalibur');
    expect(useAppStore.getState().claimFoundryJob(target.id, target.completesAt)).toBe(true);
    expect(useAppStore.getState().owned).toContain('/f/excalibur');
    expect(useAppStore.getState().foundryJobs).toHaveLength(1);
    expect(useAppStore.getState().foundryGoals).toHaveLength(0);
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1 });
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
    stock({ '/bp': 1, '/chassis': 20, '/cell': 40 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 10 }, now)).toEqual({ ok: true, count: 10 });
    expect(useAppStore.getState().foundryJobs).toHaveLength(10);
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1, '/chassis': 10, '/cell': 20 });

    stock({ '/chassis': 20, '/cell': 40 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 10 }, now)).toEqual({ ok: true, count: 10 });
    expect(useAppStore.getState().foundryJobs).toHaveLength(20);

    stock({ '/chassis': 10, '/cell': 20 });
    expect(useAppStore.getState().startFoundryJobs({ ...START, quantity: 10 }, now)).toEqual({ ok: false, reason: 'limit' });
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1, '/chassis': 10, '/cell': 20 });

    const job = useAppStore.getState().foundryJobs[0];
    expect(useAppStore.getState().cancelFoundryJob(job.id)).toBe(true);
    expect(useAppStore.getState().foundryJobs).toHaveLength(19);
    expect(useAppStore.getState().inventory).toEqual({ '/bp': 1, '/chassis': 11, '/cell': 22 });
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
    } as unknown as PortableAppData);

    const state = useAppStore.getState();
    expect(state.inventory).toEqual({ '/bp': 2 });
    expect(state.foundryGoals).toHaveLength(1);
    expect(state.foundryGoals[0]).toMatchObject({ id: 'g1', quantity: 99 });
    expect(state.foundryJobs).toHaveLength(1);
    expect(state.foundryJobs[0].consumed).toEqual([{ uniqueName: '/cell', name: 'Orokin Cell', count: 2 }]);
    expect(state.mastered).toEqual(['/f/excalibur']);

    state.resetProgress();
    expect(useAppStore.getState()).toMatchObject({ inventory: {}, foundryGoals: [], foundryJobs: [], mastered: [], owned: [] });
  });
});
