import type { BadgeTone } from '@/components/ui';
import type { Cycle, Fissure, VoidTrader, Worldstate } from '@/lib/types';
import { clamp, formatClock, formatRelative } from '@/lib/utils';

export type OverlayCycleKey = 'cetus' | 'vallis' | 'cambion' | 'zariman' | 'duviri';

export type OverlayCycleIcon =
  | 'sun'
  | 'moon'
  | 'warm'
  | 'cold'
  | 'fass'
  | 'vome'
  | 'corpus'
  | 'grineer'
  | 'joy'
  | 'anger'
  | 'envy'
  | 'sorrow'
  | 'fear'
  | 'unknown';

export interface OverlayCycle {
  key: OverlayCycleKey;
  label: string;
  stateKey: string;
  stateLabel: string;
  icon: OverlayCycleIcon;
  tone: BadgeTone;
  endsAt: number | null;
  remainingMs: number;
  progress: number;
  /** Détail optionnel, ex. les choix de Duviri. */
  detail?: string;
}

export interface OverlayFissure {
  id: string;
  tierLabel: string;
  tone: BadgeTone;
  mission: string;
  node: string;
  enemy?: string;
  remainingMs: number;
  urgent: boolean;
  isHard: boolean;
  isStorm: boolean;
}

export type OverlayTraderKey = 'baro' | 'varzia';

export interface OverlayTrader {
  key: OverlayTraderKey;
  name: string;
  location: string;
  status: 'active' | 'upcoming';
  statusLabel: string;
  remainingMs: number;
  tone: BadgeTone;
}

export const OVERLAY_PLATFORM_LABELS: Record<string, string> = {
  pc: 'PC',
  ps4: 'PlayStation',
  xb1: 'Xbox',
  swi: 'Switch',
};

/** Rejette les dates sentinelles de l'API (1970, +275760…). */
function toTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  const year = new Date(timestamp).getUTCFullYear();
  if (year < 2000 || year > 9000) return null;
  return timestamp;
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

interface CycleStateMeta {
  label: string;
  icon: OverlayCycleIcon;
  tone: BadgeTone;
}

const CYCLE_LABELS: Record<OverlayCycleKey, string> = {
  cetus: 'Cetus',
  vallis: 'Vallis',
  cambion: 'Cambion',
  zariman: 'Zariman',
  duviri: 'Duviri',
};

const CYCLE_STATES: Record<OverlayCycleKey, Record<string, CycleStateMeta>> = {
  cetus: {
    day: { label: 'Jour', icon: 'sun', tone: 'gold' },
    night: { label: 'Nuit', icon: 'moon', tone: 'violet' },
  },
  vallis: {
    warm: { label: 'Chaud', icon: 'warm', tone: 'amber' },
    cold: { label: 'Froid', icon: 'cold', tone: 'ice' },
  },
  cambion: {
    fass: { label: 'Fass', icon: 'fass', tone: 'violet' },
    vome: { label: 'Vome', icon: 'vome', tone: 'mint' },
  },
  zariman: {
    corpus: { label: 'Corpus', icon: 'corpus', tone: 'ice' },
    grineer: { label: 'Grineer', icon: 'grineer', tone: 'coral' },
  },
  duviri: {
    joy: { label: 'Joie', icon: 'joy', tone: 'gold' },
    anger: { label: 'Colère', icon: 'anger', tone: 'coral' },
    envy: { label: 'Envie', icon: 'envy', tone: 'mint' },
    sorrow: { label: 'Chagrin', icon: 'sorrow', tone: 'ice' },
    fear: { label: 'Peur', icon: 'fear', tone: 'violet' },
  },
};

const CYCLE_ORDER: OverlayCycleKey[] = ['cetus', 'vallis', 'cambion', 'zariman', 'duviri'];

function cycleFromWorld(world: Worldstate | undefined, key: OverlayCycleKey): Cycle | undefined {
  if (!world) return undefined;
  switch (key) {
    case 'cetus':
      return world.cetusCycle;
    case 'vallis':
      return world.vallisCycle;
    case 'cambion':
      return world.cambionCycle;
    case 'zariman':
      return world.zarimanCycle;
    case 'duviri':
      return world.duviriCycle;
    default:
      return undefined;
  }
}

function normalizeCycleState(key: OverlayCycleKey, cycle: Cycle | undefined): string {
  if (!cycle) return '';
  const raw = typeof cycle.state === 'string' ? cycle.state.trim().toLowerCase() : '';
  if (raw) return raw;
  switch (key) {
    case 'cetus':
      return typeof cycle.isDay === 'boolean' ? (cycle.isDay ? 'day' : 'night') : '';
    case 'vallis':
      return typeof cycle.isWarm === 'boolean' ? (cycle.isWarm ? 'warm' : 'cold') : '';
    case 'zariman':
      return typeof cycle.isCorpus === 'boolean' ? (cycle.isCorpus ? 'corpus' : 'grineer') : '';
    default:
      return '';
  }
}

function duviriDetail(cycle: Cycle | undefined): string | undefined {
  if (!cycle || !Array.isArray(cycle.choices)) return undefined;
  const normal =
    cycle.choices.find((group) => group?.category === 'normal') ??
    cycle.choices.find((group) => group?.categoryKey === 'EXC_NORMAL') ??
    cycle.choices[0];
  const choices = (Array.isArray(normal?.choices) ? normal.choices : [])
    .map((choice) => (typeof choice === 'string' ? choice.trim() : ''))
    .filter(Boolean);
  if (choices.length === 0) return undefined;
  return `Choix : ${choices.join(' · ')}`;
}

export function buildOverlayCycles(world: Worldstate | undefined, now: number): OverlayCycle[] {
  return CYCLE_ORDER.map((key) => {
    const cycle = cycleFromWorld(world, key);
    const stateKey = normalizeCycleState(key, cycle);
    const meta = CYCLE_STATES[key][stateKey];
    const startsAt = toTimestamp(cycle?.activation);
    const endsAt = toTimestamp(cycle?.expiry);
    const remainingMs = endsAt !== null ? Math.max(0, endsAt - now) : 0;
    const totalMs = startsAt !== null && endsAt !== null && endsAt > startsAt ? endsAt - startsAt : 0;
    const progress = totalMs > 0 && startsAt !== null ? clamp(((now - startsAt) / totalMs) * 100) : 0;

    return {
      key,
      label: CYCLE_LABELS[key],
      stateKey,
      stateLabel: meta?.label ?? (stateKey ? capitalize(stateKey) : '—'),
      icon: meta?.icon ?? 'unknown',
      tone: meta?.tone ?? 'neutral',
      endsAt,
      remainingMs,
      progress,
      detail: key === 'duviri' ? duviriDetail(cycle) : undefined,
    };
  });
}

const MISSION_LABELS: Record<string, string> = {
  assassination: 'Assassinat',
  assault: 'Assaut',
  capture: 'Capture',
  defense: 'Défense',
  disruption: 'Perturbation',
  excavation: 'Excavation',
  extermination: 'Extermination',
  hijack: 'Détournement',
  interception: 'Interception',
  'mobile defense': 'Défense mobile',
  convoy_defense: 'Défense de convoi',
  'convoy defense': 'Défense de convoi',
  rescue: 'Sauvetage',
  sabotage: 'Sabotage',
  'sanctuary onslaught': 'Onslaught du Sanctuaire',
  'elite sanctuary onslaught': 'Onslaught du Sanctuaire (Élite)',
  skirmish: 'Escarmouche',
  spy: 'Espionnage',
  survival: 'Survie',
  'void flood': 'Déluge du Néant',
  'void cascade': 'Cascade du Néant',
  'void armageddon': 'Armageddon du Néant',
  'void survival': 'Survie du Néant',
  'conjunction survival': 'Survie conjointe',
  'mirror defense': 'Défense miroir',
  alchemy: 'Alchimie',
  ascention: 'Ascension',
  ascension: 'Ascension',
};

/** Traduction française des types de mission courants ; conserve le libellé brut sinon. */
export function translateMission(raw: string): string {
  const key = raw.trim();
  if (!key) return 'Mission';
  return MISSION_LABELS[key.toLowerCase()] ?? key;
}

const TIER_TONES: Array<[string, BadgeTone]> = [
  ['lith', 'ice'],
  ['meso', 'mint'],
  ['neo', 'gold'],
  ['axi', 'violet'],
  ['requiem', 'coral'],
  ['omnia', 'amber'],
];

export function fissureTierTone(tier: string): BadgeTone {
  const normalized = tier.trim().toLowerCase();
  return TIER_TONES.find(([needle]) => normalized.includes(needle))?.[1] ?? 'neutral';
}

function buildOverlayFissure(fissure: Fissure, index: number, now: number, endsAt: number): OverlayFissure | null {
  if (!fissure || typeof fissure !== 'object') return null;
  const rawTier = typeof fissure.tier === 'string' ? fissure.tier.trim() : '';
  const rawMission = fissure.missionType || fissure.missionTypeKey || '';
  const rawNode = typeof fissure.node === 'string' ? fissure.node.trim() : '';
  const rawEnemy = typeof fissure.enemy === 'string' ? fissure.enemy.trim() : '';
  const remainingMs = Math.max(0, endsAt - now);
  return {
    id: typeof fissure.id === 'string' && fissure.id ? fissure.id : `fissure-${index}`,
    tierLabel: rawTier || 'Inconnu',
    tone: fissureTierTone(rawTier),
    mission: translateMission(rawMission),
    node: rawNode || 'Nœud inconnu',
    enemy: rawEnemy || undefined,
    remainingMs,
    urgent: remainingMs <= 5 * 60_000,
    isHard: fissure.isHard === true,
    isStorm: fissure.isStorm === true,
  };
}

/** Fissures actives, triées par fermeture imminente. */
export function getOverlayFissures(world: Worldstate | undefined, now: number): OverlayFissure[] {
  const list = Array.isArray(world?.fissures) ? world.fissures : [];
  const active: Array<{ fissure: OverlayFissure; endsAt: number }> = [];
  list.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') return;
    const endsAt = toTimestamp(raw.expiry);
    if (endsAt === null || endsAt <= now) return;
    const fissure = buildOverlayFissure(raw, index, now, endsAt);
    if (fissure) active.push({ fissure, endsAt });
  });
  return active.sort((a, b) => a.endsAt - b.endsAt).map((entry) => entry.fissure);
}

function buildTrader(
  key: OverlayTraderKey,
  fallbackName: string,
  tone: BadgeTone,
  trader: VoidTrader | null | undefined,
  now: number,
): OverlayTrader | null {
  if (!trader || typeof trader !== 'object') return null;
  const startsAt = toTimestamp(trader.activation);
  const endsAt = toTimestamp(trader.expiry);
  const name = trader.character?.trim() || fallbackName;
  const location = trader.location?.trim() || 'Localisation inconnue';

  if (startsAt !== null && now < startsAt) {
    return {
      key,
      name,
      location,
      status: 'upcoming',
      statusLabel: 'Arrive bientôt',
      remainingMs: startsAt - now,
      tone,
    };
  }
  if (endsAt !== null && now < endsAt) {
    return {
      key,
      name,
      location,
      status: 'active',
      statusLabel: 'En visite',
      remainingMs: endsAt - now,
      tone,
    };
  }
  return null;
}

/** Baro Ki'Teer et Varzia : uniquement en visite ou en approche. */
export function getOverlayTraders(world: Worldstate | undefined, now: number): OverlayTrader[] {
  const traders = [
    buildTrader('baro', "Baro Ki'Teer", 'gold', world?.voidTrader, now),
    buildTrader('varzia', 'Varzia', 'violet', world?.vaultTrader, now),
  ].filter((entry): entry is OverlayTrader => entry !== null);

  return traders.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    return a.remainingMs - b.remainingMs;
  });
}

export function countdownLabel(remainingMs: number): string {
  return remainingMs > 0 ? formatClock(remainingMs) : '0:00';
}

export function overlaySyncLabel(
  lastUpdated: number,
  now: number,
  isFetching: boolean,
  hasError: boolean,
): string {
  if (hasError) return 'Synchronisation partielle';
  if (isFetching) return 'Synchronisation…';
  if (!lastUpdated || lastUpdated <= 0) return 'En attente de données';
  return `Synchronisé ${formatRelative(new Date(lastUpdated).toISOString(), now)}`;
}
