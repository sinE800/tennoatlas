import {
  Backpack,
  Gem,
  Globe,
  Hammer,
  LayoutDashboard,
  Package,
  Settings,
  Store,
  Swords,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { Platform, TabId } from '@/lib/types';

export interface NavItem {
  id: TabId;
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  ids: TabId[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Pont',
    title: 'Pont de commandement',
    description: 'Votre cockpit : progression, priorités et monde en direct.',
    icon: LayoutDashboard,
  },
  {
    id: 'inventory',
    label: 'Inventaire',
    title: 'Inventaire',
    description: 'Équipement possédé, ressources, composants et reliques importées.',
    icon: Backpack,
  },
  {
    id: 'foundry',
    label: 'Forge',
    title: 'Forge & Fabrication',
    description: 'Objectifs de fabrication, composants manquants et chronomètres locaux.',
    icon: Hammer,
  },
  {
    id: 'progress',
    label: 'Progression',
    title: 'Progression & Statistiques',
    description: 'Rang de maîtrise estimé, complétion du codex et statistiques de compte.',
    icon: TrendingUp,
  },
  {
    id: 'world',
    label: 'Monde',
    title: 'Monde en direct',
    description: 'Cycles, missions à haut risque, voyageurs et activités du système d’Origine.',
    icon: Globe,
  },
  {
    id: 'fissures',
    label: 'Fissures',
    title: 'Fissures du Néant',
    description: 'Toutes les fissures actives, triées par expiration.',
    icon: Gem,
  },
  {
    id: 'market',
    label: 'Marché',
    title: 'Marché',
    description: 'Carnet d’ordres en direct, prix conseillés et objets suivis.',
    icon: Store,
  },
  {
    id: 'arsenal',
    label: 'Arsenal',
    title: 'Arsenal & Codex',
    description: 'Warframes, armes, statistiques et suivi local de maîtrise.',
    icon: Swords,
  },
  {
    id: 'relics',
    label: 'Reliques',
    title: 'Reliques & AlecaFrame',
    description: 'Inventaire importé, chances de butin et valeur attendue en ducats.',
    icon: Package,
  },
  {
    id: 'settings',
    label: 'Paramètres',
    title: 'Paramètres',
    description: 'Profil, superposition, API et données locales.',
    icon: Settings,
  },
];

export const NAV_GROUPS: NavGroup[] = [
  { label: 'Pilotage', ids: ['dashboard'] },
  { label: 'Progression', ids: ['inventory', 'foundry', 'progress'] },
  { label: 'Exploration', ids: ['world', 'fissures', 'market', 'arsenal', 'relics'] },
  { label: 'Système', ids: ['settings'] },
];

export const TAB_IDS: TabId[] = NAV_ITEMS.map((item) => item.id);

export function isTabId(value: string): value is TabId {
  return (TAB_IDS as string[]).includes(value);
}

export function getNavItem(id: TabId): NavItem {
  return NAV_ITEMS.find((item) => item.id === id) ?? NAV_ITEMS[0];
}

export const PLATFORM_LABELS: Record<Platform, string> = {
  pc: 'PC',
  ps4: 'PlayStation',
  xb1: 'Xbox',
  swi: 'Nintendo Switch',
};

export const PLATFORM_SHORT: Record<Platform, string> = {
  pc: 'PC',
  ps4: 'PSN',
  xb1: 'Xbox',
  swi: 'Switch',
};
