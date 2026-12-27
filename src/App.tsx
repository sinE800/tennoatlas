import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import type { TabId } from '@/lib/types';
import { listenForCloseRequest, minimizeMainWindow, quitApp, toggleOverlay } from '@/lib/desktop';
import { safeErrorMessage } from '@/lib/utils';
import DashboardPage from '@/features/dashboard/DashboardPage';
import WorldPage from '@/features/worldstate/WorldPage';
import { WorldRail } from '@/features/worldstate/WorldRail';
import FissuresPage from '@/features/fissures/FissuresPage';
import MarketPage from '@/features/market/MarketPage';
import ArsenalPage from '@/features/arsenal/ArsenalPage';
import InventoryPage from '@/features/inventory/InventoryPage';
import FoundryPage from '@/features/foundry/FoundryPage';
import ProgressPage from '@/features/progress/ProgressPage';
import SettingsPage from '@/features/settings/SettingsPage';
import { CloseDialog, type CloseChoice } from '@/components/layout/CloseDialog';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { Footer } from '@/components/layout/Footer';
import { MobileHeader } from '@/components/layout/MobileHeader';
import { MobileSidebar, Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { getNavItem } from '@/components/layout/navigation';
import { useHashRoute } from '@/components/layout/useHashRoute';

const PAGE_COMPONENTS: Record<TabId, ComponentType> = {
  dashboard: DashboardPage,
  world: WorldPage,
  fissures: FissuresPage,
  market: MarketPage,
  arsenal: ArsenalPage,
  inventory: InventoryPage,
  foundry: FoundryPage,
  progress: ProgressPage,
  settings: SettingsPage,
};

interface ToastState {
  message: string;
}

export default function App() {
  const tab = useHashRoute();
  const queryClient = useQueryClient();
  const isFetching = useIsFetching() > 0;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [closePromptOpen, setClosePromptOpen] = useState(false);
  const [closeBusy, setCloseBusy] = useState<CloseChoice | null>(null);
  const toastTimer = useRef<number | null>(null);

  const Page = PAGE_COMPONENTS[tab];
  const meta = getNavItem(tab);
  const showRail = tab !== 'settings';

  const showToast = useCallback((message: string) => {
    setToast({ message });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    document.title = `${meta.title} · TennoAtlas`;
  }, [meta.title]);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [tab]);

  // En mode bureau, la croix de la fenêtre demande s'il faut réduire ou quitter pour de bon.
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listenForCloseRequest(() => setClosePromptOpen(true))
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const handleMinimize = useCallback(async () => {
    if (closeBusy !== null) return;
    setCloseBusy('minimize');
    try {
      await minimizeMainWindow();
      setClosePromptOpen(false);
    } catch (error) {
      showToast(`Réduction impossible : ${safeErrorMessage(error)}`);
    } finally {
      setCloseBusy(null);
    }
  }, [closeBusy, showToast]);

  const handleQuit = useCallback(async () => {
    if (closeBusy !== null) return;
    setCloseBusy('quit');
    try {
      await quitApp();
    } catch (error) {
      setCloseBusy(null);
      showToast(`Fermeture impossible : ${safeErrorMessage(error)}`);
    }
  }, [closeBusy, showToast]);

  const handleCancelClose = useCallback(() => {
    if (closeBusy === null) setClosePromptOpen(false);
  }, [closeBusy]);

  const openMobile = useCallback(() => setMobileOpen(true), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  const handleRefresh = useCallback(() => {
    void queryClient.invalidateQueries();
  }, [queryClient]);

  const handleOverlay = useCallback(async () => {
    try {
      await toggleOverlay();
    } catch (error) {
      showToast(`Superposition indisponible : ${safeErrorMessage(error)}`);
    }
  }, [showToast]);

  const handleOverlayFromDrawer = useCallback(() => {
    setMobileOpen(false);
    void handleOverlay();
  }, [handleOverlay]);

  const focusMain = useCallback(() => {
    document.getElementById('contenu-principal')?.focus();
  }, []);

  return (
    <div className="relative min-h-screen text-slate-100">
      {/* Ambiance de fond : grille technique très discrète et halos froids/chauds. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[560px] bg-grid-faint opacity-45 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="absolute -left-44 top-1/4 h-[440px] w-[440px] rounded-full bg-ice-500/[0.055] blur-[120px]" />
        <div className="absolute -right-32 -top-28 h-[480px] w-[480px] rounded-full bg-gold-500/[0.07] blur-[130px]" />
        <div className="absolute bottom-[-12rem] left-1/3 h-[420px] w-[560px] rounded-full bg-violet-500/[0.045] blur-[140px]" />
      </div>

      <button
        type="button"
        onClick={focusMain}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:border focus:border-gold-200/50 focus:bg-gold-300 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-abyss-950 focus:shadow-xl"
      >
        Aller au contenu principal
      </button>

      <div className="relative z-10 flex min-h-screen">
        <Sidebar activeTab={tab} onToggleOverlay={handleOverlay} />
        <MobileSidebar
          open={mobileOpen}
          onClose={closeMobile}
          activeTab={tab}
          onToggleOverlay={handleOverlayFromDrawer}
        />

        <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[236px]">
          <MobileHeader drawerOpen={mobileOpen} onOpenMenu={openMobile} />

          <Topbar tab={tab} isFetching={isFetching} onRefresh={handleRefresh} onToggleOverlay={handleOverlay} />

          <div className="mx-auto flex w-full max-w-[1720px] flex-1 items-start gap-6 px-4 pb-2 pt-5 sm:px-6 lg:px-7 lg:pt-7">
            <div className="flex min-w-0 flex-1 flex-col">
              <main id="contenu-principal" tabIndex={-1} className="flex-1 outline-none">
                <ErrorBoundary resetKey={tab}>
                  <div key={tab} className="animate-rise">
                    <Page />
                  </div>
                </ErrorBoundary>
              </main>
              <Footer />
            </div>

            {showRail && (
              <aside
                aria-label="Cycles et événements en direct"
                className="scroll-thin sticky top-[92px] hidden max-h-[calc(100vh-112px)] w-[332px] shrink-0 self-start overflow-y-auto pb-4 pr-0.5 min-[1440px]:block"
              >
                <WorldRail />
              </aside>
            )}
          </div>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4"
        >
          <div className="pointer-events-auto flex max-w-md animate-rise items-start gap-2.5 rounded-2xl border border-coral-400/25 bg-[#150d14]/95 px-4 py-3 text-sm text-slate-100 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral-400" aria-hidden="true" />
            <p className="leading-snug">{toast.message}</p>
          </div>
        </div>
      )}

      <CloseDialog
        open={closePromptOpen}
        busy={closeBusy}
        onMinimize={() => void handleMinimize()}
        onQuit={() => void handleQuit()}
        onCancel={handleCancelClose}
      />
    </div>
  );
}
