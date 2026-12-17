mod storage;

#[cfg(target_os = "macos")]
mod menu;

use std::collections::HashMap;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_window_state::StateFlags;

use storage::{StorageError, Store};

#[derive(Serialize)]
struct AppInfo {
    os: &'static str,
    version: String,
}

#[tauri::command]
fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        os: if cfg!(target_os = "macos") {
            "macos"
        } else {
            "linux"
        },
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
fn settings_load(store: State<'_, Store>) -> Result<HashMap<String, String>, StorageError> {
    store.load_settings()
}

#[tauri::command]
fn setting_save(store: State<'_, Store>, key: String, value: String) -> Result<(), StorageError> {
    store.save_setting(&key, &value)
}

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(
            // Size and place only: restoring visibility or decorations would fight the window config.
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .setup(|app| {
            let folder = app.path().app_data_dir()?;
            app.manage(Store::open(&folder.join("library.sqlite3")));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            settings_load,
            setting_save
        ]);

    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu::build).on_menu_event(menu::forward);

    builder
        .run(tauri::generate_context!())
        .expect("Pagewright couldn't start");
}
