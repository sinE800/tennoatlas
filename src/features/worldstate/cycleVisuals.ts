import {
  Biohazard,
  CircleDot,
  CloudMoon,
  CloudRain,
  CloudSun,
  Eye,
  Flame,
  Ghost,
  Moon,
  Orbit,
  PartyPopper,
  Snowflake,
  Sun,
  ThermometerSun,
  Worm,
  type LucideIcon,
} from 'lucide-react';
import type { BadgeTone } from '@/components/ui';
import type { CycleKind } from './worldHelpers';

export interface ToneStyle {
  badge: BadgeTone;
  iconWrap: string;
  bar: string;
  text: string;
  halo: string;
  border: string;
}

/** Classes Tailwind statiques par tonalité (scannées par le compilateur). */
export const TONE_STYLES: Record<BadgeTone, ToneStyle> = {
  neutral: {
    badge: 'neutral',
    iconWrap: 'border-white/10 bg-white/[0.05] text-slate-300',
    bar: 'bg-slate-400',
    text: 'text-slate-200',
    halo: 'from-slate-400/[0.08] via-transparent',
    border: 'border-white/[0.08]',
  },
  gold: {
    badge: 'gold',
    iconWrap: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
    bar: 'bg-gold-400',
    text: 'text-gold-300',
    halo: 'from-gold-400/[0.13] via-gold-400/[0.03]',
    border: 'border-gold-400/[0.14]',
  },
  ice: {
    badge: 'ice',
    iconWrap: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
    bar: 'bg-ice-400',
    text: 'text-ice-300',
    halo: 'from-ice-400/[0.13] via-ice-400/[0.03]',
    border: 'border-ice-400/[0.14]',
  },
  violet: {
    badge: 'violet',
    iconWrap: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
    bar: 'bg-violet-400',
    text: 'text-violet-300',
    halo: 'from-violet-400/[0.15] via-violet-400/[0.03]',
    border: 'border-violet-400/[0.15]',
  },
  mint: {
    badge: 'mint',
    iconWrap: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
    bar: 'bg-mint-400',
    text: 'text-mint-300',
    halo: 'from-mint-400/[0.12] via-mint-400/[0.03]',
    border: 'border-mint-400/[0.14]',
  },
  coral: {
    badge: 'coral',
    iconWrap: 'border-coral-400/25 bg-coral-400/10 text-coral-400',
    bar: 'bg-coral-400',
    text: 'text-coral-400',
    halo: 'from-coral-400/[0.12] via-coral-400/[0.03]',
    border: 'border-coral-400/[0.15]',
  },
  amber: {
    badge: 'amber',
    iconWrap: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
    bar: 'bg-amber-400',
    text: 'text-amber-300',
    halo: 'from-amber-400/[0.12] via-amber-400/[0.03]',
    border: 'border-amber-400/[0.15]',
  },
};

export interface CycleVisual {
  Icon: LucideIcon;
  tone: BadgeTone;
  style: ToneStyle;
}

const CYCLE_ICONS: Record<string, { Icon: LucideIcon; tone: BadgeTone }> = {
  'cetus:day': { Icon: Sun, tone: 'gold' },
  'cetus:night': { Icon: Moon, tone: 'violet' },

  'earth:day': { Icon: CloudSun, tone: 'gold' },
  'earth:night': { Icon: CloudMoon, tone: 'ice' },

  'vallis:warm': { Icon: ThermometerSun, tone: 'amber' },
  'vallis:cold': { Icon: Snowflake, tone: 'ice' },

  'cambion:fass': { Icon: Biohazard, tone: 'violet' },
  'cambion:vome': { Icon: Worm, tone: 'mint' },

  'zariman:corpus': { Icon: Orbit, tone: 'ice' },
  'zariman:grineer': { Icon: Orbit, tone: 'coral' },

  'duviri:joy': { Icon: PartyPopper, tone: 'gold' },
  'duviri:anger': { Icon: Flame, tone: 'coral' },
  'duviri:envy': { Icon: Eye, tone: 'mint' },
  'duviri:sorrow': { Icon: CloudRain, tone: 'ice' },
  'duviri:fear': { Icon: Ghost, tone: 'violet' },
};

export function getCycleVisual(kind: CycleKind, stateKey: string): CycleVisual {
  const match = CYCLE_ICONS[`${kind}:${stateKey}`] ?? { Icon: CircleDot, tone: 'neutral' as BadgeTone };
  return { ...match, style: TONE_STYLES[match.tone] };
}
