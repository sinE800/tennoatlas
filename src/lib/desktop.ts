import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './http';

/**
 * Passerelle bureau. En navigateur, la superposition s'ouvre dans une fenêtre popup.
 * Les commandes Tauri attendues sont documentées dans docs/ARCHITECTURE.md.
 */

let browserOverlay: Window | null = null;

export function isDesktop(): boolean {
  return isTauriRuntime();
}

export async function showOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('show_overlay');
    return;
  }
  const opened = window.open('/overlay.html', 'tennoatlas-overlay', 'popup=yes,width=420,height=780');
  if (!opened) {
    throw new Error(
      'Pop-up bloquée par le navigateur. Autorisez les pop-ups pour ce site ou ouvrez /overlay.html dans un nouvel onglet.',
    );
  }
  browserOverlay = opened;
}

export async function hideOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('hide_overlay');
    return;
  }
  window.close();
  await new Promise((resolve) => window.setTimeout(resolve, 150));
  if (!window.closed) {
    throw new Error('Cet onglet ne peut pas être fermé automatiquement. Fermez-le avec Ctrl+W.');
  }
}

export async function toggleOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('toggle_overlay');
    return;
  }
  if (browserOverlay && !browserOverlay.closed) {
    browserOverlay.close();
    browserOverlay = null;
    return;
  }
  await showOverlay();
}

export async function setOverlayClickThrough(enabled: boolean): Promise<void> {
  if (isDesktop()) {
    await invoke('set_overlay_click_through', { enabled });
  }
}

/**
 * Ouvre un lien externe (http/https uniquement). Ne rejette jamais :
 * retourne false si le navigateur a bloqué l'ouverture ou si la commande a échoué.
 */
export async function openExternal(url: string): Promise<boolean> {
  if (!/^https?:\/\//i.test(url)) return false;
  if (isDesktop()) {
    try {
      await invoke('open_external', { url });
      return true;
    } catch {
      return false;
    }
  }
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  return opened !== null;
}

/**
 * Intercepte la demande de fermeture de la fenêtre principale (croix, Alt+F4…).
 * Le gestionnaire décide ensuite de réduire la fenêtre ou de quitter l'application.
 */
export async function listenForCloseRequest(handler: () => void): Promise<() => void> {
  if (!isDesktop()) return () => undefined;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().onCloseRequested((event) => {
    event.preventDefault();
    handler();
  });
}

export async function minimizeMainWindow(): Promise<void> {
  if (isDesktop()) await invoke('minimize_main');
}

export async function quitApp(): Promise<void> {
  if (isDesktop()) await invoke('quit_app');
}
