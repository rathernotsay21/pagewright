mod backup;
mod books;
mod classics;
mod copy;
mod files;
mod progress;
mod stats;
mod storage;

#[cfg(target_os = "macos")]
mod menu;

use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_window_state::StateFlags;

use backup::{BackupSummary, Restored};
use books::{Added, BookSummary, NewBook, StoredBook};
use files::{FileError, Opened};
use progress::{Draft, DraftSaved, PageFinished, PageTyped, RecentPage};
use stats::{Earned, RunFinished, Tally, Typed, WeakSpots};
use storage::{StorageError, Store};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    os: &'static str,
    version: String,
    updates_itself: bool,
}

#[tauri::command]
fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        os: if cfg!(target_os = "macos") {
            "macos"
        } else if cfg!(windows) {
            "windows"
        } else {
            "linux"
        },
        version: app.package_info().version.to_string(),
        updates_itself: !copy::from_store(),
    }
}

/// Milliseconds since 1970, the unit the interface uses for times.
fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            i64::try_from(elapsed.as_millis()).unwrap_or(i64::MAX)
        })
}

#[tauri::command]
fn settings_load(store: State<'_, Store>) -> Result<HashMap<String, String>, StorageError> {
    store.load_settings()
}

#[tauri::command]
fn setting_save(store: State<'_, Store>, key: String, value: String) -> Result<(), StorageError> {
    store.save_setting(&key, &value)
}

#[tauri::command]
fn book_add(store: State<'_, Store>, book: NewBook) -> Result<Added, StorageError> {
    store.add_book(&book, now())
}

#[tauri::command]
fn books_list(store: State<'_, Store>) -> Result<Vec<BookSummary>, StorageError> {
    store.list_books()
}

#[tauri::command]
fn book_load(store: State<'_, Store>, id: i64) -> Result<Option<StoredBook>, StorageError> {
    store.load_book(id)
}

/// Cover image bytes, sent raw rather than as JSON numbers.
#[tauri::command]
fn book_cover(store: State<'_, Store>, id: i64) -> Result<Response, StorageError> {
    Ok(Response::new(store.book_cover(id)?.unwrap_or_default()))
}

#[tauri::command]
fn book_remove(store: State<'_, Store>, id: i64) -> Result<(), StorageError> {
    store.set_book_removed(id, Some(now()))
}

#[tauri::command]
fn book_restore(store: State<'_, Store>, id: i64) -> Result<(), StorageError> {
    store.set_book_removed(id, None)
}

#[tauri::command]
fn book_opened(store: State<'_, Store>, id: i64) -> Result<(), StorageError> {
    store.mark_opened(id, now())
}

#[tauri::command]
fn stats_tally_add(store: State<'_, Store>, tally: Tally) -> Result<(), StorageError> {
    store.add_tally(&tally, now())
}

#[tauri::command]
fn stats_weak_spots(store: State<'_, Store>) -> Result<WeakSpots, StorageError> {
    store.weak_spots()
}

#[tauri::command]
fn stats_run_add(store: State<'_, Store>, run: RunFinished) -> Result<(), StorageError> {
    store.add_run(&run, now())
}

#[tauri::command]
fn stats_history(store: State<'_, Store>) -> Result<Vec<Typed>, StorageError> {
    store.history()
}

#[tauri::command]
fn stats_reset(store: State<'_, Store>) -> Result<(), StorageError> {
    store.reset_stats(now())
}

#[tauri::command]
fn achievements_list(store: State<'_, Store>) -> Result<Vec<Earned>, StorageError> {
    store.achievements()
}

#[tauri::command]
fn achievement_earn(store: State<'_, Store>, id: String) -> Result<bool, StorageError> {
    store.earn(&id, now())
}

#[tauri::command]
fn page_finished(store: State<'_, Store>, page: PageFinished) -> Result<(), StorageError> {
    store.finish_page(&page, now())
}

#[tauri::command]
fn pages_typed(store: State<'_, Store>, book_id: i64) -> Result<Vec<PageTyped>, StorageError> {
    store.pages_typed(book_id)
}

#[tauri::command]
fn pages_recent(store: State<'_, Store>, limit: i64) -> Result<Vec<RecentPage>, StorageError> {
    store.recent_pages(limit)
}

#[tauri::command]
fn book_resume_set(
    store: State<'_, Store>,
    book_id: i64,
    chapter: i64,
    offset: i64,
) -> Result<(), StorageError> {
    store.set_resume(book_id, chapter, offset)
}

#[tauri::command]
fn page_draft_save(store: State<'_, Store>, draft: DraftSaved) -> Result<(), StorageError> {
    store.save_draft(&draft, now())
}

#[tauri::command]
fn page_drafts(store: State<'_, Store>, book_id: i64) -> Result<Vec<Draft>, StorageError> {
    store.drafts(book_id)
}

#[tauri::command]
fn page_draft_clear(
    store: State<'_, Store>,
    book_id: i64,
    chapter: i64,
    start: i64,
    end: i64,
) -> Result<(), StorageError> {
    store.clear_draft(book_id, chapter, start, end)
}

#[tauri::command]
fn book_progress_reset(store: State<'_, Store>, book_id: i64) -> Result<(), StorageError> {
    store.reset_progress(book_id, now())
}

#[tauri::command]
fn chapter_skipped_set(
    store: State<'_, Store>,
    book_id: i64,
    chapter: i64,
    skipped: bool,
    progress: f64,
) -> Result<(), StorageError> {
    store.set_chapter_skipped(book_id, chapter, skipped, progress)
}

#[tauri::command]
fn books_known_paths(store: State<'_, Store>) -> Result<Vec<String>, StorageError> {
    store.known_paths()
}

#[tauri::command]
async fn file_read(path: PathBuf) -> Result<Response, FileError> {
    tauri::async_runtime::spawn_blocking(move || files::read_book(&path))
        .await
        .map_err(|error| FileError::Failed(error.to_string()))?
        .map(Response::new)
}

/// A starter-shelf book's bundled file, or its cover art.
#[tauri::command]
async fn starter_read(app: AppHandle, name: String) -> Result<Response, FileError> {
    let folder = app
        .path()
        .resolve("classics", tauri::path::BaseDirectory::Resource)
        .map_err(|error| FileError::Failed(error.to_string()))?;
    let path = classics::starter_path(&folder, &name)?;
    tauri::async_runtime::spawn_blocking(move || {
        if name.ends_with(".jpg") {
            files::read_image(&path).map(|(bytes, _)| bytes)
        } else {
            files::read_book(&path)
        }
    })
    .await
    .map_err(|error| FileError::Failed(error.to_string()))?
    .map(Response::new)
}

#[tauri::command]
fn catalog_cached(
    store: State<'_, Store>,
    url: String,
    max_age_ms: i64,
) -> Result<Option<String>, StorageError> {
    store.cached(&url, max_age_ms, now())
}

#[tauri::command]
fn catalog_cache(store: State<'_, Store>, url: String, body: String) -> Result<(), StorageError> {
    store.cache(&url, &body, now())
}

#[tauri::command]
fn link_open(url: String) -> Result<(), FileError> {
    classics::open_link(&url)
}

#[tauri::command]
async fn folder_books(path: PathBuf) -> Result<Vec<String>, FileError> {
    let found = tauri::async_runtime::spawn_blocking(move || files::books_in(&path))
        .await
        .map_err(|error| FileError::Failed(error.to_string()))??;
    Ok(found
        .into_iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect())
}

#[tauri::command]
async fn book_cover_from_file(
    store: State<'_, Store>,
    book_id: i64,
    path: PathBuf,
) -> Result<(), FileError> {
    let (cover, kind) = tauri::async_runtime::spawn_blocking(move || files::read_image(&path))
        .await
        .map_err(|error| FileError::Failed(error.to_string()))??;
    store
        .set_cover(book_id, &cover, kind)
        .map_err(|error| FileError::Failed(error.to_string()))
}

#[tauri::command]
async fn file_reveal(path: PathBuf) -> Result<(), FileError> {
    tauri::async_runtime::spawn_blocking(move || files::reveal(&path))
        .await
        .map_err(|error| FileError::Failed(error.to_string()))?
}

/// Where a restore keeps the library it replaced, so it can be undone.
fn kept_library(app: &AppHandle) -> Result<PathBuf, StorageError> {
    copy::data_folder(app)
        .map(|folder| folder.join("library-before-restore.sqlite3"))
        .map_err(|error| StorageError::Failed(error.to_string()))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LibraryFiles {
    /// The data file, for Show data folder.
    data_file: Option<PathBuf>,
    /// Whether a restore has kept the library it replaced, so Undo can bring it back.
    kept_library: bool,
}

#[tauri::command]
fn library_files(app: AppHandle) -> LibraryFiles {
    LibraryFiles {
        data_file: copy::data_folder(&app)
            .ok()
            .map(|folder| folder.join("library.sqlite3")),
        kept_library: kept_library(&app).is_ok_and(|path| path.exists()),
    }
}

#[tauri::command]
async fn library_back_up(
    store: State<'_, Store>,
    path: PathBuf,
) -> Result<BackupSummary, StorageError> {
    store.back_up(&path)
}

#[tauri::command]
async fn backup_inspect(
    store: State<'_, Store>,
    path: PathBuf,
) -> Result<BackupSummary, StorageError> {
    store.inspect_backup(&path)
}

#[tauri::command]
async fn library_restore(
    app: AppHandle,
    store: State<'_, Store>,
    path: PathBuf,
) -> Result<Restored, StorageError> {
    store.restore(&path, &kept_library(&app)?)
}

/// Puts back the library a restore replaced (and keeps the restored one, so this can be undone too).
#[tauri::command]
async fn library_restore_undo(
    app: AppHandle,
    store: State<'_, Store>,
) -> Result<Restored, StorageError> {
    let kept = kept_library(&app)?;
    store.restore(&kept, &kept)
}

#[tauri::command]
fn opened_files_take(opened: State<'_, Opened>) -> Vec<String> {
    opened.take()
}

/// Queues files the system handed over and tells the interface to come and take them.
fn receive_files(app: &AppHandle, paths: Vec<PathBuf>) {
    if app.state::<Opened>().push(paths) {
        if let Err(error) = app.emit("files-opened", ()) {
            eprintln!("Pagewright couldn't announce opened files: {error}");
        }
    }
}

/// Pastes the clipboard into the field in use, the way the system's own Paste does, for Paste text
/// in the menu. The webview does the pasting: Pagewright never reads the clipboard itself.
#[tauri::command]
fn paste(window: tauri::WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|webview| {
        #[cfg(target_os = "linux")]
        {
            use webkit2gtk::WebViewExt;
            webview.inner().execute_editing_command("Paste");
        }
        #[cfg(target_os = "macos")]
        {
            use objc2::{msg_send, runtime::AnyObject};
            // SAFETY: Tauri hands over its live WKWebView on the main thread, and paste: is one of
            // its public actions (NSText's), taking any sender or none.
            unsafe {
                let view: *mut AnyObject = webview.inner().cast();
                let _: () = msg_send![view, paste: std::ptr::null_mut::<AnyObject>()];
            }
        }
        // WebView2 has no paste of its own to call, but takes a key event that carries the
        // browser's paste command. Best effort, as on the page's side.
        #[cfg(windows)]
        {
            use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
            use windows::core::w;
            // SAFETY: Tauri hands over its live WebView2 controller on the main thread, and both
            // strings are constants.
            unsafe {
                let _ = webview.controller().CoreWebView2().and_then(|view| {
                    view.CallDevToolsProtocolMethod(
                        w!("Input.dispatchKeyEvent"),
                        w!(r#"{"type":"rawKeyDown","commands":["paste"]}"#),
                        &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                            |_, _| Ok(()),
                        )),
                    )
                });
            }
        }
    })
}

/// Tauri's Linux webview turns off input-method preedit, so Vietnamese, Chinese, Japanese and
/// Korean input methods keep the word being composed in a window of their own and the page hears
/// nothing until it's committed (often at Space). With preedit on, the page gets each step of the
/// word as it's composed and can light the letters as they're typed.
#[cfg(target_os = "linux")]
fn show_composing_text(app: &tauri::App) {
    use webkit2gtk::{InputMethodContextExt, WebViewExt};
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.with_webview(|webview| {
            if let Some(context) = webview.inner().input_method_context() {
                context.set_enable_preedit(true);
            }
        });
    }
}

/// Opens the window with the browser's own shortcuts off. The Windows webview would otherwise act
/// on F5 (reload), Ctrl+P (print), F7 and the like; the config file has no setting for it, so the
/// window isn't made from the config alone (`create` is false in tauri.windows.conf.json).
#[cfg(windows)]
fn open_window(app: &tauri::App) -> tauri::Result<()> {
    let folder = copy::webview_folder()?;
    for config in &app.config().app.windows {
        let mut window = tauri::WebviewWindowBuilder::from_config(app.handle(), config)?
            .browser_accelerator_keys(false);
        if let Some(folder) = &folder {
            window = window.data_directory(folder.clone());
        }
        let window = window.build()?;
        ignore_menu_keys(&window)?;
    }
    Ok(())
}

/// Keeps the window answering after Alt, F10 or Shift+Alt (which switches the keyboard language).
/// Windows takes Alt or F10 on its own as a request for the menu bar and waits for the next key to
/// pick from it. Pagewright's window has no menu bar, so the page would stop and that key be lost.
/// Alt+Space, which opens the window's own menu, still works.
#[cfg(windows)]
fn ignore_menu_keys(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::Shell::{DefSubclassProc, SetWindowSubclass};
    use windows::Win32::UI::WindowsAndMessaging::{SC_KEYMENU, WM_SYSCOMMAND};

    unsafe extern "system" fn handle(
        window: HWND,
        message: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _id: usize,
        _data: usize,
    ) -> LRESULT {
        // The low four bits are Windows' own. `lparam` is the letter pressed with Alt, 0 for none.
        if message == WM_SYSCOMMAND && wparam.0 & 0xFFF0 == SC_KEYMENU as usize && lparam.0 == 0 {
            return LRESULT(0);
        }
        // SAFETY: passes on the message exactly as Windows delivered it.
        unsafe { DefSubclassProc(window, message, wparam, lparam) }
    }

    // SAFETY: the window was just built on this thread, and Windows drops the handler with it.
    // Without the handler the window still works, so a refusal isn't worth stopping for.
    let _ = unsafe { SetWindowSubclass(window.hwnd()?, Some(handle), 1, 0) };
    Ok(())
}

pub fn run() {
    let builder = tauri::Builder::default()
        // First, so a second launch (Open With while running) hands its files to this window instead.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            receive_files(
                app,
                files::paths_from_args(args.into_iter().skip(1), &PathBuf::from(cwd)),
            );
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            // Size and place only: restoring visibility or decorations would fight the window config.
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_http::init())
        // Updates: the check, download and signature check, then a restart into the new version.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(Opened::default())
        .setup(|app| {
            let folder = copy::data_folder(app.handle())?;
            app.manage(Store::open(&folder.join("library.sqlite3")));
            let cwd = std::env::current_dir().unwrap_or_default();
            app.state::<Opened>()
                .push(files::paths_from_args(std::env::args().skip(1), &cwd));
            #[cfg(target_os = "linux")]
            show_composing_text(app);
            #[cfg(windows)]
            open_window(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            settings_load,
            setting_save,
            book_add,
            books_list,
            book_load,
            book_cover,
            book_remove,
            book_restore,
            book_opened,
            books_known_paths,
            page_finished,
            pages_typed,
            pages_recent,
            book_resume_set,
            page_draft_save,
            page_drafts,
            page_draft_clear,
            book_progress_reset,
            chapter_skipped_set,
            file_read,
            starter_read,
            catalog_cached,
            catalog_cache,
            link_open,
            folder_books,
            book_cover_from_file,
            file_reveal,
            library_files,
            library_back_up,
            backup_inspect,
            library_restore,
            library_restore_undo,
            stats_tally_add,
            stats_weak_spots,
            stats_run_add,
            stats_history,
            stats_reset,
            achievements_list,
            achievement_earn,
            opened_files_take,
            paste
        ]);

    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu::build).on_menu_event(menu::forward);

    builder
        .build(tauri::generate_context!())
        .expect("Pagewright couldn't start")
        .run(|app, event| {
            // Finder's Open With and files dropped on the Dock icon arrive here on a Mac.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = &event {
                let paths = urls
                    .iter()
                    .filter_map(|url| url.to_file_path().ok())
                    .collect();
                receive_files(app, paths);
            }
            let _ = (app, event);
        });
}
