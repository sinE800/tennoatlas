import { describe, expect, it } from 'vitest';
import type { Fissure } from '@/lib/types';
import {
  buildArchimedeas,
  buildCycle,
  getActiveFissures,
  getResetTimers,
  isEasternDaylightTime,
} from '@/features/worldstate/worldHelpers';
import {
  computeTierCounts,
  DEFAULT_FILTERS,
  getActiveFissures as getModelFissures,
  getTierMeta,
  isFissureActive,
  missionTypeLabel,
} from '@/features/fissures/fissureModel';

function sortieResetAt(now: string): number {
  const timer = getResetTimers(Date.parse(now)).find((entry) => entry.id === 'sortie');
  return timer?.at ?? Number.NaN;
}

describe('worldHelpers — réinitialisations', () => {
  it('place la Sortie à 17:00 UTC en hiver et 16:00 UTC en été', () => {
    expect(isEasternDaylightTime(Date.parse('2026-01-15T12:00:00Z'))).toBe(false);
    expect(isEasternDaylightTime(Date.parse('2026-07-15T12:00:00Z'))).toBe(true);
    expect(new Date(sortieResetAt('2026-01-15T10:00:00Z')).toISOString()).toBe('2026-01-15T17:00:00.000Z');
    expect(new Date(sortieResetAt('2026-07-15T10:00:00Z')).toISOString()).toBe('2026-07-15T16:00:00.000Z');
    expect(new Date(sortieResetAt('2026-01-15T18:00:00Z')).toISOString()).toBe('2026-01-16T17:00:00.000Z');
    expect(new Date(sortieResetAt('2026-07-15T17:00:00Z')).toISOString()).toBe('2026-07-16T16:00:00.000Z');
  });

  it('gère les jours de changement d’heure canadiens', () => {
    // 8 mars 2026 : passage à l'heure d'été à 07:00 UTC.
    expect(new Date(sortieResetAt('2026-03-08T05:00:00Z')).toISOString()).toBe('2026-03-08T16:00:00.000Z');
    expect(new Date(sortieResetAt('2026-03-07T18:00:00Z')).toISOString()).toBe('2026-03-08T16:00:00.000Z');
    // 1er novembre 2026 : retour à l'heure d'hiver à 06:00 UTC.
    expect(new Date(sortieResetAt('2026-11-01T05:00:00Z')).toISOString()).toBe('2026-11-01T17:00:00.000Z');
    expect(new Date(sortieResetAt('2026-10-31T18:00:00Z')).toISOString()).toBe('2026-11-01T17:00:00.000Z');
  });
});

describe('worldHelpers — robustesse des données API', () => {
  it('tolère des choix ou des missions malformés sans planter', () => {
    const cycle = buildCycle(
      'duviri',
      { duviriCycle: { state: 'joy', choices: 'pas-un-tableau' as unknown as [] } },
      1_000,
    );
    expect(cycle.choices).toEqual([]);
    expect(cycle.stateLabel).toBe('Joie');

    const world = {
      archimedeas: [
        {
          typeKey: 'DeepArchimedea',
          missions: [null, { missionTypeKey: 'Survival', risks: [null, { name: 'Risque A' }] }],
        },
      ],
    } as unknown as Parameters<typeof buildArchimedeas>[0];
    const views = buildArchimedeas(world);
    expect(views).toHaveLength(1);
    expect(views[0].missions).toHaveLength(1);
    expect(views[0].missions[0].risks.map((risk) => risk.name)).toEqual(['Risque A']);
  });
});

function makeFissure(overrides: Partial<Fissure> = {}): Fissure {
  return {
    id: 'f1',
    activation: '2026-12-28T10:00:00Z',
    expiry: '2026-12-28T11:00:00Z',
    node: 'Void T1',
    missionType: 'Extermination',
    tier: 'Lith',
    ...overrides,
  };
}

describe('fissureModel — dates invalides et clés héritées', () => {
  const now = Date.parse('2026-12-28T10:30:00Z');

  it('n’affiche jamais comme active une fissure sans expiration valide', () => {
    const invalid = makeFissure({ id: 'bad', expiry: 'date-invalide' });
    const sentinel = makeFissure({ id: 'sentinel', expiry: '+275760-09-13T00:00:00.000Z' });
    const valid = makeFissure({ id: 'ok' });
    expect(isFissureActive(invalid, now)).toBe(false);
    expect(isFissureActive(sentinel, now)).toBe(false);
    expect(getModelFissures([invalid, sentinel, valid], now).map((entry) => entry.id)).toEqual(['ok']);
    expect(getActiveFissures({ fissures: [invalid, valid] } as never, now)).toHaveLength(1);
  });

  it('ne laisse pas les clés héritées d’Object polluer les compteurs ou les libellés', () => {
    const counts = computeTierCounts([makeFissure({ tier: '__proto__' })], DEFAULT_FILTERS, now);
    expect(Object.getPrototypeOf(counts)).toBeNull();
    expect(counts['__proto__']).toBe(1);
    expect(getTierMeta('__proto__').label).toBe('__proto__');
    expect(missionTypeLabel('__proto__')).toBe('__proto__');
  });
});
