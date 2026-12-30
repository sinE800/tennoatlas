import { describe, expect, it } from 'vitest';
import type { WeaponItem } from '@/lib/types';
import {
  damageBreakdown,
  filterAndSortEntries,
  toWeaponList,
  triggerLabel,
  weaponDamageTotal,
  type EntryFilterState,
} from '@/features/arsenal/arsenalModel';

function weapon(overrides: Partial<WeaponItem> & Pick<WeaponItem, 'uniqueName' | 'name'>): WeaponItem {
  return {
    category: 'Primary',
    type: 'Rifle',
    masterable: true,
    masteryReq: 0,
    isPrime: false,
    ...overrides,
  };
}

describe('arsenalModel — déclencheurs', () => {
  it('traduit les valeurs françaises et anglaises du codex', () => {
    expect(triggerLabel('AUTO')).toBe('Automatique');
    expect(triggerLabel('ACTIVÉE')).toBe('Actif');
    expect(triggerLabel('Active')).toBe('Actif');
    expect(triggerLabel('RAFALE')).toBe('Rafale');
    expect(triggerLabel('Auto Burst')).toBe('Rafale');
    expect(triggerLabel('Rafale Auto')).toBe('Rafale');
    expect(triggerLabel('MAINTENUE')).toBe('Maintenu');
    expect(triggerLabel('CHARGÉE')).toBe('Chargement');
    expect(triggerLabel('inconnu-perso')).toBe('Inconnu-perso');
    expect(triggerLabel('')).toBe('Inconnu');
  });
});

describe('arsenalModel — dégâts', () => {
  it('affiche « — » pour un composant Zaw dont le total vaut 0', () => {
    const zaw = weapon({
      uniqueName: '/Lotus/Weapons/Zaw/Balla',
      name: 'Balla',
      type: 'Zaw Component',
      damage: { total: 0, magnetic: 0.50006479 },
    });
    expect(weaponDamageTotal(zaw)).toBeNull();
    expect(damageBreakdown(zaw.damage)).toEqual([]);
  });

  it('garde le total fourni en priorité sur la somme des types', () => {
    const explicit = weapon({
      uniqueName: '/w/explicit',
      name: 'Explicite',
      damage: { total: 100, impact: 10 },
    });
    expect(weaponDamageTotal(explicit)).toBe(100);
    expect(damageBreakdown(explicit.damage)).toEqual([
      expect.objectContaining({ key: 'impact', value: 10, share: 1 }),
    ]);
  });

  it('ajoute le type Tau', () => {
    const haalvu = weapon({
      uniqueName: '/w/haalvu',
      name: 'Haalvu',
      damage: { total: 33, tau: 33 },
    });
    expect(weaponDamageTotal(haalvu)).toBe(33);
    expect(damageBreakdown(haalvu.damage)).toEqual([
      expect.objectContaining({ key: 'tau', label: 'Tau', value: 33, share: 1 }),
    ]);
  });
});

describe('arsenalModel — liste et filtres', () => {
  it('déduplique les armes homonymes en gardant celles qui ont des données de fabrication', () => {
    const list = toWeaponList([
      weapon({ uniqueName: '/Lotus/DoppelgangerGrimoire', name: 'Grimoire', damage: { total: 25 } }),
      weapon({
        uniqueName: '/Lotus/Grimoire',
        name: 'Grimoire',
        damage: { total: 150 },
        buildPrice: 25_000,
        components: [{ name: 'Blueprint', itemCount: 1 }],
      }),
      weapon({ uniqueName: '/Lotus/BallaPvP', name: 'Balla', category: 'Melee', type: 'Melee' }),
      weapon({
        uniqueName: '/Lotus/Balla',
        name: 'Balla',
        category: 'Melee',
        type: 'Melee',
        buildPrice: 1_000,
        components: [{ name: 'Blueprint', itemCount: 1 }],
      }),
    ]);
    expect(list.map((item) => item.uniqueName).sort()).toEqual(['/Lotus/Balla', '/Lotus/Grimoire']);
  });

  it('exclut les objets non maîtrisables du filtre « Maîtrisés »', () => {
    const entries = [
      { kind: 'warframe' as const, item: { uniqueName: '/f/excalibur', name: 'Excalibur', masterable: true } },
      { kind: 'warframe' as const, item: { uniqueName: '/f/helminth', name: 'Helminth', masterable: false } },
    ];
    const filters: EntryFilterState = {
      query: '',
      prime: 'all',
      progress: 'mastered',
      frameCategory: 'all',
      weaponCategory: 'all',
      sort: 'name-asc',
    };
    const result = filterAndSortEntries(entries, filters, new Set(['/f/excalibur', '/f/helminth']), new Set());
    expect(result.map((entry) => entry.item.uniqueName)).toEqual(['/f/excalibur']);
  });
});
