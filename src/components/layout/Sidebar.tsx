import { useEffect, useRef, type RefObject } from 'react';
import { ChevronRight, Gamepad2, MonitorUp, X } from 'lucide-react';
import type { TabId } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { BrandMark } from './BrandMark';
import { getNavItem, NAV_GROUPS, NAV_ITEMS, PLATFORM_LABELS, type NavItem } from './navigation';

interface NavListProps {
  activeTab: TabId;
  onNavigate?: () => void;
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  const isWorld = item.id === 'world';

  return (
    <a
      href={`#/${item.id}`}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={item.description}
      className={cn(
        'group relative flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[13px] font-medium transition-all duration-200',
        active
          ? 'border-gold-400/15 bg-gradient-to-r from-gold-400/[0.14] via-gold-400/[0.055] to-transparent text-gold-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.045)]'
          : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
      )}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute -left-3.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gold-400 shadow-[0_0_14px_rgba(229,183,108,0.85)]"
        />
      )}
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border transition-colors duration-200',
          active
            ? 'border-gold-400/25 bg-gold-400/10 text-gold-300'
            : 'border-white/[0.06] bg-white/[0.025] text-slate-400 group-hover:border-white/[0.1] group-hover:text-slate-200',
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {isWorld && (
        <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-mint-400/90">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" aria-hidden="true" />
          Live
        </span>
      )}
      {active && !isWorld && <ChevronRight className="h-3.5 w-3.5 text-gold-400/70" aria-hidden="true" />}
    </a>
  );
}

function NavList({ activeTab, onNavigate }: NavListProps) {
  return (
    <nav aria-label="Navigation principale" className="scroll-thin flex-1 overflow-y-auto px-3.5 pb-3">
      {NAV_GROUPS.map((group, index) => {
        const items = group.ids
          .map((id) => NAV_ITEMS.find((item) => item.id === id))
          .filter((item): item is NavItem => Boolean(item));

        return (
          <div key={group.label} className={cn(index > 0 && 'mt-5')}>
            <p className="label-caps px-3 pb-2 text-[9px] !tracking-[0.18em] !text-slate-400">{group.label}</p>
            <div className="space-y-1">
              {items.map((item) => (
                <NavLink key={item.id} item={item} active={item.id === activeTab} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

interface SidebarContentProps extends NavListProps {
  onToggleOverlay: () => void;
  /** Espace à droite du logo pour le bouton de fermeture du tiroir mobile. */
  reserveCloseSpace?: boolean;
}

function SidebarContent({ activeTab, onNavigate, onToggleOverlay, reserveCloseSpace = false }: SidebarContentProps) {
  const displayName = useAppStore((state) => state.displayName);
  const platform = useAppStore((state) => state.platform);
  const initial = (displayName.trim().charAt(0) || 'T').toUpperCase();

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top_left,rgba(229,183,108,0.09),transparent_66%)]"
      />

      <a
        href="#/dashboard"
        onClick={onNavigate}
        className={cn(
          'relative flex items-center gap-3 rounded-xl px-5 pb-5 pt-6 focus-visible:ring-2 focus-visible:ring-ice-300/70',
          reserveCloseSpace && 'pr-14',
        )}
        aria-label="TennoAtlas — retour au pont de commandement"
      >
        <BrandMark size={40} className="shrink-0 drop-shadow-[0_12px_26px_rgba(229,183,108,0.18)]" />
        <span className="min-w-0">
          <span className="block font-display text-[17px] font-semibold leading-none tracking-tight text-slate-50">
            Tenno<span className="text-gradient-gold">Atlas</span>
          </span>
          <span className="mt-1.5 block text-[8.5px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            Compagnon Warframe
          </span>
        </span>
      </a>

      <div className="relative mx-4 mb-4 flex items-center gap-2.5 rounded-xl border border-white/[0.055] bg-white/[0.022] px-3 py-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-ice-400/20 bg-ice-400/[0.08] text-ice-300">
          <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-medium leading-tight text-slate-200">Système d’Origine</p>
          <p className="mt-0.5 text-[9.5px] leading-tight text-slate-400">Données communautaires en direct</p>
        </div>
        <span className="relative flex h-1.5 w-1.5" title="Flux de données actif">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-50" aria-hidden="true" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" aria-hidden="true" />
        </span>
      </div>

      <NavList activeTab={activeTab} onNavigate={onNavigate} />

      <div className="relative mt-auto space-y-2.5 border-t border-white/[0.06] px-3.5 pb-4 pt-3.5">
        <button
          type="button"
          onClick={onToggleOverlay}
          title="Afficher ou masquer la superposition (Ctrl+Maj+O sur bureau)"
          className="group flex w-full items-center gap-2.5 rounded-xl border border-gold-400/15 bg-gradient-to-r from-gold-400/[0.085] via-gold-400/[0.025] to-transparent px-2.5 py-2.5 text-left transition-all duration-200 hover:border-gold-400/30 hover:from-gold-400/[0.14]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-gold-400/20 bg-gold-400/10 text-gold-300 transition group-hover:bg-gold-400/15">
            <MonitorUp className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold leading-tight text-gold-100">Superposition</span>
            <span className="mt-0.5 block truncate text-[9.5px] leading-tight text-slate-400">HUD de jeu · Ctrl+Maj+O</span>
          </span>
          <ChevronRight
            className="h-3.5 w-3.5 shrink-0 text-gold-400/55 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-gold-300"
            aria-hidden="true"
          />
        </button>

        <a
          href="#/settings"
          onClick={onNavigate}
          title="Ouvrir votre profil et les paramètres"
          className="group flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5 transition-all duration-200 hover:border-white/[0.14] hover:bg-white/[0.05]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-gradient-to-br from-gold-300/90 to-gold-500/80 font-display text-sm font-bold text-abyss-950">
            {initial}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold leading-tight text-slate-100">{displayName}</span>
            <span className="mt-0.5 block truncate text-[10px] leading-tight text-slate-400">
              {PLATFORM_LABELS[platform]} · Profil local
            </span>
          </span>
          <ChevronRight
            className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-slate-300"
            aria-hidden="true"
          />
        </a>
      </div>
    </div>
  );
}

export interface SidebarProps {
  activeTab: TabId;
  onToggleOverlay: () => void;
}

/** Barre latérale fixe, affichée à partir de 1024 px. */
export function Sidebar({ activeTab, onToggleOverlay }: SidebarProps) {
  return (
    <aside
      aria-label="Barre latérale"
      className="fixed inset-y-0 left-0 z-40 hidden w-[236px] border-r border-white/[0.065] bg-[linear-gradient(180deg,rgba(8,14,25,0.97)_0%,rgba(5,9,16,0.985)_100%)] shadow-[24px_0_60px_-40px_rgba(0,0,0,0.9)] backdrop-blur-2xl lg:block"
    >
      <SidebarContent activeTab={activeTab} onToggleOverlay={onToggleOverlay} />
    </aside>
  );
}

export interface MobileSidebarProps {
  open: boolean;
  onClose: () => void;
  activeTab: TabId;
  onToggleOverlay: () => void;
}

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.offsetParent !== null || element === document.activeElement,
  );
}

/** Tiroir de navigation mobile avec piège de focus, fermeture Échap et verrouillage du défilement. */
export function MobileSidebar({ open, onClose, activeTab, onToggleOverlay }: MobileSidebarProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable(panelRef.current);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panelRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panelRef.current?.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    // Si la fenêtre passe en grand écran, le tiroir doit se fermer et libérer le défilement.
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const handleDesktop = () => {
      if (desktopQuery.matches) onClose();
    };
    desktopQuery.addEventListener('change', handleDesktop);

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      desktopQuery.removeEventListener('change', handleDesktop);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu de navigation">
      <button
        type="button"
        aria-label="Fermer le menu"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full animate-fade-in cursor-default bg-abyss-950/75 backdrop-blur-sm"
      />
      <aside
        ref={panelRef as RefObject<HTMLElement>}
        id="mobile-navigation"
        className="absolute inset-y-0 left-0 flex w-[292px] max-w-[88vw] animate-drawer flex-col border-r border-white/[0.09] bg-[linear-gradient(180deg,rgba(9,16,28,0.995)_0%,rgba(5,9,16,0.995)_100%)] shadow-[30px_0_80px_-20px_rgba(0,0,0,0.95)]"
      >
        <button
          ref={closeRef}
          type="button"
          aria-label="Fermer le menu"
          onClick={onClose}
          className="absolute right-3 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.045] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.09] hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <SidebarContent
          activeTab={activeTab}
          onToggleOverlay={onToggleOverlay}
          onNavigate={onClose}
          reserveCloseSpace
        />
      </aside>
    </div>
  );
}

export { getNavItem };
