mod api;
mod overlay;

use api::{api_fetch, ApiState};
use overlay::{
    hide_overlay, open_external, set_overlay_click_through, show_overlay, toggle_overlay,
};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn overlay_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyO)
}

/// Réduit la fenêtre principale dans la barre des tâches.
#[tauri::command]
fn minimize_main(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Fenêtre principale introuvable.".to_string())?;
    window
        .minimize()
        .map_err(|_| "Impossible de réduire la fenêtre.".to_string())
}

/// Quitte l'application pour de bon (fenêtre principale et superposition).
#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let api_state = match ApiState::new() {
        Ok(state) => state,
        Err(message) => {
            eprintln!("TennoAtlas : {message}");
            return;
        }
    };

    let handler_shortcut = overlay_shortcut();
    let setup_shortcut = overlay_shortcut();

    tauri::Builder::default()
        .manage(api_state)
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &handler_shortcut && event.state() == ShortcutState::Pressed {
                        if let Err(error) = overlay::toggle_overlay_window(app) {
                            eprintln!("TennoAtlas : {error}");
                        }
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            api_fetch,
            show_overlay,
            hide_overlay,
            toggle_overlay,
            set_overlay_click_through,
            open_external,
            minimize_main,
            quit_app
        ])
        .setup(move |app| {
            // Un raccourci déjà pris par un autre logiciel ne doit pas empêcher le démarrage.
            if let Err(error) = app.global_shortcut().register(setup_shortcut) {
                eprintln!("TennoAtlas : raccourci global Ctrl+Maj+O indisponible ({error}).");
            }
            // Alt+F4 ou fermeture demandée sur la superposition : la masquer au lieu de la détruire.
            if let Some(overlay_window) = app.get_webview_window("overlay") {
                let handle = overlay_window.clone();
                overlay_window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = handle.hide();
                    }
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("TennoAtlas n'a pas pu démarrer");
}
