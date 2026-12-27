import { Menu } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { BrandMark } from './BrandMark';
import { PLATFORM_SHORT } from './navigation';

export interface MobileHeaderProps {
  drawerOpen: boolean;
  onOpenMenu: () => void;
}

/** En-tête compact mobile : menu, marque et plateforme active. */
export function MobileHeader({ drawerOpen, onOpenMenu }: MobileHeaderProps) {
  const platform = useAppStore((state) => state.platform);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/[0.06] bg-abyss-950/85 px-3.5 backdrop-blur-2xl lg:hidden">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Ouvrir le menu de navigation"
        aria-haspopup="dialog"
        aria-expanded={drawerOpen}
        aria-controls={drawerOpen ? 'mobile-navigation' : undefined}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-slate-200 transition hover:border-white/20 hover:bg-white/[0.08] active:scale-[0.97]"
      >
        <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>

      <a
        href="#/dashboard"
        className="flex min-w-0 items-center gap-2.5"
        aria-label="TennoAtlas — retour au pont de commandement"
      >
        <BrandMark size={30} className="shrink-0" />
        <span className="truncate font-display text-[16px] font-semibold tracking-tight text-slate-50">
          Tenno<span className="text-gradient-gold">Atlas</span>
        </span>
      </a>

      <a
        href="#/settings"
        title="Plateforme active — modifier dans Paramètres"
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300 transition hover:border-ice-400/30 hover:text-ice-200"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-ice-400" aria-hidden="true" />
        {PLATFORM_SHORT[platform]}
      </a>
    </header>
  );
}
