import { Gamepad2, MonitorUp, RefreshCw } from 'lucide-react';
import type { TabId } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/ui';
import { getNavItem, PLATFORM_LABELS, PLATFORM_SHORT } from './navigation';

export interface TopbarProps {
  tab: TabId;
  isFetching: boolean;
  onRefresh: () => void;
  onToggleOverlay: () => void;
}

/** Barre supérieure : identité de la section, état de synchronisation et actions globales. */
export function Topbar({ tab, isFetching, onRefresh, onToggleOverlay }: TopbarProps) {
  const platform = useAppStore((state) => state.platform);
  const item = getNavItem(tab);
  const Icon = item.icon;

  return (
    <header className="relative z-20 border-b border-white/[0.055] bg-abyss-950/55 backdrop-blur-xl lg:sticky lg:top-0">
      <div className="mx-auto flex min-h-[68px] w-full max-w-[1720px] items-center gap-3 px-4 py-3 sm:px-6 lg:min-h-[72px] lg:px-7">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/[0.07] text-gold-300 sm:flex">
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="hidden text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500 xl:inline">
                TennoScope /
              </span>
              <h1 className="truncate font-display text-[19px] font-semibold tracking-tight text-slate-50 sm:text-[21px]">
                {item.title}
              </h1>
            </div>
            <p className="mt-0.5 hidden truncate text-xs leading-relaxed text-slate-400 md:block">
              {item.description}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            className="mr-1 hidden items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-medium text-slate-400 lg:inline-flex"
            title="Les données se synchronisent automatiquement selon l’intervalle choisi dans Paramètres."
            aria-live="polite"
          >
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span
                className={cn(
                  'absolute inline-flex h-full w-full rounded-full opacity-60',
                  isFetching ? 'animate-ping bg-gold-400' : 'animate-pulse bg-mint-400',
                )}
              />
              <span
                className={cn(
                  'relative inline-flex h-1.5 w-1.5 rounded-full',
                  isFetching ? 'bg-gold-400' : 'bg-mint-400',
                )}
              />
            </span>
            {isFetching ? 'Synchronisation…' : 'Données en direct'}
          </span>

          <a
            href="#/settings"
            title={`Plateforme active : ${PLATFORM_LABELS[platform]} — modifiable dans Paramètres`}
            className="hidden h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300 transition hover:border-ice-400/30 hover:bg-white/[0.06] hover:text-ice-200 sm:inline-flex"
          >
            <Gamepad2 className="h-3.5 w-3.5 text-ice-300" aria-hidden="true" />
            {PLATFORM_SHORT[platform]}
          </a>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isFetching}
            aria-label="Rafraîchir toutes les données"
            title={isFetching ? 'Synchronisation en cours…' : 'Rafraîchir toutes les données'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.035] text-slate-300 transition hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-white active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60 sm:h-9 sm:w-9"
          >
            <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} aria-hidden="true" />
          </button>

          <Button
            variant="primary"
            size="md"
            onClick={onToggleOverlay}
            icon={<MonitorUp className="h-4 w-4" aria-hidden="true" />}
            aria-label="Afficher la superposition"
            title="Afficher la superposition (Ctrl+Maj+O sur bureau)"
            className="h-10 px-3 max-sm:w-10 max-sm:px-0 sm:h-9"
          >
            <span className="hidden sm:inline">Superposition</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
