import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './http';

/**
 * Passerelle bureau. En navigateur, la superposition s'ouvre dans une fenêtre popup.
 * Les commandes Tauri attendues sont documentées dans docs/CONTRACTS.md.
 */

export function isDesktop(): boolean {
  return isTauriRuntime();
}

export async function showOverlay(): Promise<void> {
  if (isDesktop()) {
    await invoke('show_overlay');
    return;
  }
  window.open('/overlay.html', 'tennoscope-overlay', 'popup=yes,width=420,height=780');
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
