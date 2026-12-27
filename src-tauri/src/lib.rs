mod api;
mod overlay;

use api::{api_fetch, ApiState};
use overlay::{
    hide_overlay, open_external, set_overlay_click_through, show_overlay, toggle_overlay,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn overlay_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyO)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let api_state = match ApiState::new() {
        Ok(state) => state,
        Err(message) => {
            eprintln!("TennoScope : {message}");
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
                            eprintln!("TennoScope : {error}");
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
            open_external
        ])
        .setup(move |app| {
            // Un raccourci déjà pris par un autre logiciel ne doit pas empêcher le démarrage.
            if let Err(error) = app.global_shortcut().register(setup_shortcut) {
                eprintln!("TennoScope : raccourci global Ctrl+Shift+O indisponible ({error}).");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("TennoScope n'a pas pu démarrer");
}
