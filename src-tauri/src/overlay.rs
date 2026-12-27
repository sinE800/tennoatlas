//! Commandes de la fenêtre de superposition et ouverture de liens externes.

use reqwest::Url;
use tauri::{AppHandle, Manager, Runtime, WebviewWindow};

const OVERLAY_LABEL: &str = "overlay";

fn overlay_window<R: Runtime>(app: &AppHandle<R>) -> Result<WebviewWindow<R>, String> {
    app.get_webview_window(OVERLAY_LABEL)
        .ok_or_else(|| "Fenêtre de superposition introuvable.".to_string())
}

/// Bascule la superposition (utilisé par le raccourci global et la commande `toggle_overlay`).
pub fn toggle_overlay_window<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let window = overlay_window(app)?;
    let visible = window.is_visible().unwrap_or(false);
    if visible {
        window
            .hide()
            .map_err(|_| "Impossible de masquer la superposition.".to_string())
    } else {
        window
            .show()
            .map_err(|_| "Impossible d'afficher la superposition.".to_string())?;
        let _ = window.set_always_on_top(true);
        Ok(())
    }
}

#[tauri::command]
pub fn show_overlay(app: AppHandle) -> Result<(), String> {
    let window = overlay_window(&app)?;
    window
        .show()
        .map_err(|_| "Impossible d'afficher la superposition.".to_string())?;
    let _ = window.set_always_on_top(true);
    Ok(())
}

#[tauri::command]
pub fn hide_overlay(app: AppHandle) -> Result<(), String> {
    overlay_window(&app)?
        .hide()
        .map_err(|_| "Impossible de masquer la superposition.".to_string())
}

#[tauri::command]
pub fn toggle_overlay(app: AppHandle) -> Result<(), String> {
    toggle_overlay_window(&app)
}

/// Active ou désactive le clic à travers. L'état est conservé quand la fenêtre est masquée :
/// les Paramètres de la fenêtre principale peuvent le désactiver à tout moment.
#[tauri::command]
pub fn set_overlay_click_through(app: AppHandle, enabled: bool) -> Result<(), String> {
    overlay_window(&app)?
        .set_ignore_cursor_events(enabled)
        .map_err(|_| "Impossible de modifier le clic à travers de la superposition.".to_string())
}

#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    let parsed = Url::parse(url.trim()).map_err(|_| "Lien invalide.".to_string())?;
    match parsed.scheme() {
        "http" | "https" => {}
        _ => return Err("Seuls les liens HTTP et HTTPS sont autorisés.".to_string()),
    }
    if parsed.host_str().is_none() {
        return Err("Le lien ne contient aucun hôte.".to_string());
    }
    open::that_detached(parsed.as_str())
        .map_err(|_| "Impossible d'ouvrir le navigateur par défaut.".to_string())
}
