import {
  Biohazard,
  Crosshair,
  Flame,
  Gem,
  Moon,
  Orbit,
  Shield,
  Snowflake,
  Sparkles,
  Store,
  Sun,
  Swords,
  type LucideIcon,
} from 'lucide-react';
import type { BadgeTone } from '@/components/ui';
import type { Cycle, Fissure, VoidTrader, Worldstate } from '@/lib/types';
import { clamp, formatNumber, msUntil } from '@/lib/utils';

export type DashboardTone = BadgeTone;

export type CycleKey = 'cetus' | 'vallis' | 'cambion' | 'zariman' | 'earth' | 'duviri';

export const CYCLE_ORDER: readonly CycleKey[] = ['cetus', 'vallis', 'cambion', 'zariman', 'earth', 'duviri'];

export interface CycleDisplay {
  key: CycleKey;
  title: string;
  stateLabel: string;
  tone: DashboardTone;
  icon: LucideIcon;
  cycle?: Cycle;
}

const DUVIRI_STATES: Record<string, [label: string, tone: DashboardTone]> = {
  joy: ['Joie', 'gold'],
  anger: ['Colère', 'coral'],
  envy: ['Envie', 'mint'],
  sorrow: ['Chagrin', 'ice'],
  fear: ['Peur', 'violet'],
};

/** Normalise les cycles du worldstate en libellés français prêts à afficher. */
export function resolveCycle(key: CycleKey, ws: Worldstate | undefined): CycleDisplay {
  const raw = ws?.[`${key}Cycle`] as Cycle | undefined;
  const rawState = typeof raw?.state === 'string' ? raw.state.toLowerCase() : '';

  switch (key) {
    case 'cetus': {
      const available = Boolean(raw && (raw.isDay !== undefined || rawState === 'day' || rawState === 'night'));
      const day = raw?.isDay ?? rawState === 'day';
      return {
        key,
        title: 'Pluies de Cetus',
        stateLabel: available ? (day ? 'Jour' : 'Nuit') : 'Indisponible',
        tone: !available ? 'neutral' : day ? 'gold' : 'violet',
        icon: available ? (day ? Sun : Moon) : Orbit,
        cycle: raw,
      };
    }
    case 'vallis': {
      const available = Boolean(raw && (raw.isWarm !== undefined || rawState === 'warm' || rawState === 'cold'));
      const warm = raw?.isWarm ?? rawState === 'warm';
      return {
        key,
        title: 'Vallées d’Orbis',
        stateLabel: available ? (warm ? 'Chaud' : 'Froid') : 'Indisponible',
        tone: !available ? 'neutral' : warm ? 'coral' : 'ice',
        icon: available ? (warm ? Flame : Snowflake) : Orbit,
        cycle: raw,
      };
    }
    case 'cambion': {
      const available = rawState === 'fass' || rawState === 'vome';
      const fass = rawState === 'fass';
      return {
        key,
        title: 'Deimos · Cambion',
        stateLabel: available ? (fass ? 'Fass' : 'Vome') : 'Indisponible',
        tone: !available ? 'neutral' : fass ? 'gold' : 'violet',
        icon: available ? Biohazard : Orbit,
        cycle: raw,
      };
    }
    case 'zariman': {
      const available = Boolean(raw && (raw.isCorpus !== undefined || rawState === 'corpus' || rawState === 'grineer'));
      const corpus = raw?.isCorpus ?? rawState === 'corpus';
      return {
        key,
        title: 'Zariman',
        stateLabel: available ? (corpus ? 'Corpus' : 'Grineer') : 'Indisponible',
        tone: !available ? 'neutral' : corpus ? 'ice' : 'coral',
        icon: Orbit,
        cycle: raw,
      };
    }
    case 'earth': {
      const available = Boolean(raw && (raw.isDay !== undefined || rawState === 'day' || rawState === 'night'));
      const day = raw?.isDay ?? rawState === 'day';
      return {
        key,
        title: 'Cycle terrestre',
        stateLabel: available ? (day ? 'Jour' : 'Nuit') : 'Indisponible',
        tone: !available ? 'neutral' : day ? 'gold' : 'violet',
        icon: available ? (day ? Sun : Moon) : Orbit,
        cycle: raw,
      };
    }
    case 'duviri': {
      const known = Object.prototype.hasOwnProperty.call(DUVIRI_STATES, rawState) ? DUVIRI_STATES[rawState] : undefined;
      return {
        key,
        title: 'Duviri',
        stateLabel: known?.[0] ?? (rawState ? rawState.charAt(0).toUpperCase() + rawState.slice(1) : 'Indisponible'),
        tone: known?.[1] ?? 'neutral',
        icon: Sparkles,
        cycle: raw,
      };
    }
    default: {
      // Sécurité pour une clé inattendue : le cycle le plus neutre reste Earth.
      return {
        key,
        title: 'Cycle',
        stateLabel: 'Indisponible',
        tone: 'neutral',
        icon: Orbit,
        cycle: raw,
      };
    }
  }
}

/** Avancement du cycle entre activation et expiration, borné à [0, 100]. */
export function cycleProgress(cycle: Cycle | undefined, now: number): number {
  const start = cycle?.activation ? new Date(cycle.activation).getTime() : Number.NaN;
  const end = cycle?.expiry ? new Date(cycle.expiry).getTime() : Number.NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return clamp(((now - start) / (end - start)) * 100, 0, 100);
}

const MISSION_TYPES_FR: Record<string, string> = {
  extermination: 'Extermination',
  defense: 'Défense',
  sabotage: 'Sabotage',
  survival: 'Survie',
  capture: 'Capture',
  rescue: 'Sauvetage',
  spy: 'Espionnage',
  interception: 'Interception',
  'mobile defense': 'Défense mobile',
  disruption: 'Disruption',
  hijack: 'Détournement',
  assassination: 'Assassinat',
  excavation: 'Excavation',
  alchemy: 'Alchimie',
  ascension: 'Ascension',
  skirmish: 'Escarmouche',
  'void flood': 'Déluge du Néant',
  'void cascade': 'Cascade du Néant',
  'void armageddon': 'Armageddon du Néant',
  'void survival': 'Survie du Néant',
  'conjunction survival': 'Survie de conjonction',
  'mirror defense': 'Défense miroir',
  'defense (kuva)': 'Défense Kuva',
  'lua survival': 'Survie Lua',
  'lua disruption': 'Disruption Lua',
  'sanctuary onslaught': 'Massacre du Sanctuaire',
  'elite sanctuary onslaught': 'Massacre du Sanctuaire d’Élite',
  orowyrm: 'Orowyrm',
  undercroft: 'Crypte',
  'the circuit': 'Le Circuit',
  'duviri experience': 'Expérience Duviri',
};

export function translateMissionType(type: string | null | undefined): string {
  if (!type) return 'Mission';
  const key = type.trim().toLowerCase();
  return MISSION_TYPES_FR[key] ?? type;
}

const ENEMIES_FR: Record<string, string> = {
  corrupted: 'Corrompus',
  infested: 'Infestés',
  'infested corpus': 'Corpus infesté',
  'infested grineer': 'Grineer infesté',
  crossfire: 'Tirs croisés',
  sentient: 'Sentients',
  sentients: 'Sentients',
  murmur: 'Murmures',
  'the murmur': 'Murmures',
  scaldra: 'Scaldra',
  techrot: 'Techrot',
  narmer: 'Narmer',
};

export function translateEnemy(enemy: string | null | undefined): string {
  if (!enemy) return '';
  const key = enemy.trim().toLowerCase();
  return ENEMIES_FR[key] ?? enemy;
}

const FISSURE_TIER_TONES: Record<string, DashboardTone> = {
  lith: 'gold',
  meso: 'ice',
  neo: 'violet',
  axi: 'coral',
  requiem: 'mint',
  omnia: 'amber',
};

export function fissureTierTone(tier: string): DashboardTone {
  return FISSURE_TIER_TONES[tier.trim().toLowerCase()] ?? 'neutral';
}

/** Fissures encore ouvertes, triées par fermeture la plus proche. */
export function activeFissures(ws: Worldstate | undefined, now: number): Fissure[] {
  return (ws?.fissures ?? [])
    .filter(
      (fissure) =>
        Boolean(fissure?.id && fissure.expiry && fissure.node && fissure.missionType && fissure.tier) &&
        msUntil(fissure.expiry, now) > 0,
    )
    .sort((a, b) => {
      const delta = new Date(a.expiry).getTime() - new Date(b.expiry).getTime();
      return delta !== 0 ? delta : a.node.localeCompare(b.node, 'fr');
    });
}

export interface PriorityItem {
  id: string;
  title: string;
  subtitle: string;
  tone: DashboardTone;
  icon: LucideIcon;
  expiresAt?: string;
  countdownLabel?: string;
  statusLabel?: string;
  badge?: string;
}

/** Date ISO valide et réaliste (écarte les dates sentinelles comme +275760). */
function validTimestamp(iso: string | undefined | null): number | null {
  if (!iso) return null;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return null;
  const year = new Date(ts).getUTCFullYear();
  if (year < 2000 || year > 2100) return null;
  return ts;
}

function isFuture(iso: string | undefined | null, now: number): boolean {
  const ts = validTimestamp(iso);
  return ts !== null && ts > now;
}

function missionCount(entry: { variants?: unknown[]; missions?: unknown[] } | null | undefined): number {
  return entry?.variants?.length || entry?.missions?.length || 0;
}

function pluralObjet(count: number): string {
  return `${formatNumber(count)} objet${count > 1 ? 's' : ''}`;
}

function buildTraderPriority(
  trader: VoidTrader | null | undefined,
  kind: 'baro' | 'varzia',
  now: number,
): PriorityItem | null {
  if (!trader || typeof trader.expiry !== 'string') return null;
  const end = validTimestamp(trader.expiry);
  if (end === null || end <= now) return null;

  const activation = typeof trader.activation === 'string' ? trader.activation : undefined;
  const start = validTimestamp(activation);
  const upcoming = start !== null && start > now;

  const meta =
    kind === 'baro'
      ? {
          id: 'baro',
          title: "Baro Ki'Teer",
          fallbackLocation: 'Relais Tenno',
          icon: Store,
          activeTone: 'mint' as DashboardTone,
          upcomingTone: 'amber' as DashboardTone,
        }
      : {
          id: 'varzia',
          title: 'Varzia',
          fallbackLocation: "Bazar de Maroo",
          icon: Gem,
          activeTone: 'gold' as DashboardTone,
          upcomingTone: 'amber' as DashboardTone,
        };

  const location = trader.location?.trim() || meta.fallbackLocation;
  const inventoryCount = trader.inventory?.length ?? 0;

  return {
    id: meta.id,
    title: meta.title,
    subtitle: `${location} · ${upcoming ? 'Arrive bientôt' : 'En visite'}`,
    tone: upcoming ? meta.upcomingTone : meta.activeTone,
    icon: meta.icon,
    expiresAt: upcoming ? activation : trader.expiry,
    countdownLabel: upcoming ? 'Arrive dans' : 'Repart dans',
    statusLabel: upcoming ? 'Arrive bientôt' : 'En visite',
    badge: inventoryCount > 0 ? pluralObjet(inventoryCount) : undefined,
  };
}

/**
 * Construit la liste des priorités actives à partir du worldstate.
 * Les éléments expirés ou non pertinents (ex. arbitrage inactif) sont écartés.
 */
export function buildPriorities(ws: Worldstate | undefined, now: number): PriorityItem[] {
  if (!ws) return [];
  const items: PriorityItem[] = [];

  const sortie = ws.sortie;
  if (sortie && isFuture(sortie.expiry, now)) {
    const count = missionCount(sortie);
    items.push({
      id: 'sortie',
      title: 'Sortie',
      subtitle: [sortie.boss, sortie.faction].filter(Boolean).join(' · ') || 'Trois missions à enchaîner',
      tone: 'gold',
      icon: Crosshair,
      expiresAt: sortie.expiry,
      countdownLabel: 'Se termine dans',
      badge: count > 0 ? `${formatNumber(count)} missions` : undefined,
    });
  }

  const archon = ws.archonHunt;
  if (archon && isFuture(archon.expiry, now)) {
    const count = missionCount(archon);
    items.push({
      id: 'archon',
      title: 'Chasse Archon',
      subtitle: [archon.boss, archon.faction].filter(Boolean).join(' · ') || 'Exécuteur de l’Archonte',
      tone: 'coral',
      icon: Flame,
      expiresAt: archon.expiry,
      countdownLabel: 'Se termine dans',
      badge: count > 0 ? `${formatNumber(count)} missions` : undefined,
    });
  }

  const arbitration = ws.arbitration;
  if (
    arbitration &&
    !arbitration.expired &&
    arbitration.node &&
    arbitration.type &&
    arbitration.type !== 'Unknown' &&
    !/^SolNode\d+$/i.test(arbitration.node)
  ) {
    const expiryTs = validTimestamp(arbitration.expiry);
    // Sans expiration exploitable (date sentinelle), on n’affiche pas « En cours » pour toujours.
    const stillRunning = expiryTs !== null && expiryTs > now;
    if (stillRunning) {
      items.push({
        id: 'arbitration',
        title: 'Arbitrage',
        subtitle: `${translateMissionType(arbitration.type)} · ${arbitration.node}${arbitration.enemy ? ` · ${translateEnemy(arbitration.enemy)}` : ''}`,
        tone: 'violet',
        icon: Shield,
        expiresAt: expiryTs !== null ? arbitration.expiry : undefined,
        countdownLabel: 'Se termine dans',
        statusLabel: 'En cours',
      });
    }
  }

  const steelPath = ws.steelPath;
  if (steelPath?.currentReward?.name) {
    const expiryTs = validTimestamp(steelPath.expiry);
    if (expiryTs !== null && expiryTs > now) {
      const reward = steelPath.currentReward;
      items.push({
        id: 'steel-path',
        title: 'Voie de l’Acier',
        subtitle: `${reward.name} · ${formatNumber(reward.cost)} Essence Acier`,
        tone: 'gold',
        icon: Swords,
        expiresAt: expiryTs !== null ? steelPath.expiry : undefined,
        countdownLabel: 'Rotation dans',
        statusLabel: 'Hebdomadaire',
      });
    }
  }

  const baro = buildTraderPriority(ws.voidTrader, 'baro', now);
  if (baro) items.push(baro);
  const varzia = buildTraderPriority(ws.vaultTrader, 'varzia', now);
  if (varzia) items.push(varzia);

  return items;
}
