import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './http';

/**
 * Passerelle bureau. En navigateur, la superposition s'ouvre dans une fenêtre popup.
 * Les commandes Tauri attendues sont documentées dans docs/ARCHITECTURE.md.
 */

export function isDesktop(): boolean {
  return isTauriRuntime();
}

export async function showOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('show_overlay');
    return;
  }
  window.open('/overlay.html', 'tennoatlas-overlay', 'popup=yes,width=420,height=780');
}

export async function hideOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('hide_overlay');
    return;
  }
  window.close();
}

export async function toggleOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('toggle_overlay');
    return;
  }
  await showOverlay();
}

export async function setOverlayClickThrough(enabled: boolean): Promise<void> {
  if (isDesktop()) {
    await invoke('set_overlay_click_through', { enabled });
  }
}

export async function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  if (isDesktop()) {
    await invoke('open_external', { url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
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
