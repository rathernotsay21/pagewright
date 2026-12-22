//! The macOS menu bar. Linux has no menu bar inside the window; the toolbar's menu button offers the same commands.

use tauri::menu::{Menu, MenuEvent, MenuItem, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Runtime};

/// Must match `commands` in src/lib/app/commands.ts.
const COMMANDS: &[&str] = &[
    "import-books",
    "paste-text",
    "add-library-folder",
    "find",
    "show-library",
    "show-recent",
    "show-classics",
    "show-test",
    "show-stats",
    "text-bigger",
    "text-smaller",
    "text-reset",
    "toggle-dark-mode",
    "toggle-fullscreen",
    "previous-page",
    "next-page",
    "restart-page",
    "show-settings",
    "show-shortcuts",
    "show-about",
    "quit",
];

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let item = |id: &str, text: &str, accelerator: Option<&str>| -> tauri::Result<MenuItem<R>> {
        let builder = MenuItemBuilder::with_id(id, text);
        match accelerator {
            Some(keys) => builder.accelerator(keys),
            None => builder,
        }
        .build(app)
    };

    let app_menu = SubmenuBuilder::new(app, "Pagewright")
        .item(&item("show-about", "About Pagewright", None)?)
        .separator()
        .item(&item("show-settings", "Settings…", Some("CmdOrCtrl+,"))?)
        .separator()
        .services()
        .separator()
        .hide()
        .hide_others()
        .show_all()
        .separator()
        .quit()
        .build()?;

    let file = SubmenuBuilder::new(app, "File")
        .item(&item("import-books", "Add Books…", Some("CmdOrCtrl+O"))?)
        // No shortcut shown: ⌘V is Edit › Paste, which does the same on the Library.
        .item(&item("paste-text", "Paste Text…", None)?)
        .item(&item("add-library-folder", "Add Library Folder…", None)?)
        .separator()
        .close_window()
        .build()?;

    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .separator()
        .item(&item("find", "Find", Some("CmdOrCtrl+F"))?)
        .build()?;

    let view = SubmenuBuilder::new(app, "View")
        .item(&item("show-library", "Library", Some("CmdOrCtrl+1"))?)
        .item(&item("show-recent", "Recent", Some("CmdOrCtrl+2"))?)
        .item(&item(
            "show-classics",
            "Free Classics",
            Some("CmdOrCtrl+3"),
        )?)
        .item(&item("show-test", "Typing Test", Some("CmdOrCtrl+4"))?)
        .item(&item("show-stats", "Stats", Some("CmdOrCtrl+5"))?)
        .separator()
        .item(&item(
            "text-bigger",
            "Make Text Bigger",
            Some("CmdOrCtrl+="),
        )?)
        .item(&item(
            "text-smaller",
            "Make Text Smaller",
            Some("CmdOrCtrl+-"),
        )?)
        .item(&item("text-reset", "Actual Size", Some("CmdOrCtrl+0"))?)
        .separator()
        .item(&item(
            "previous-page",
            "Previous Page",
            Some("CmdOrCtrl+["),
        )?)
        .item(&item("next-page", "Next Page", Some("CmdOrCtrl+]"))?)
        .item(&item("restart-page", "Restart Page", Some("CmdOrCtrl+R"))?)
        .separator()
        .item(&item("toggle-dark-mode", "Dark Mode", None)?)
        // The system's own item: it handles ⌃⌘F and switches its title to Exit Full Screen.
        .fullscreen()
        .build()?;

    let window = SubmenuBuilder::new(app, "Window")
        .minimize()
        .maximize()
        .separator()
        .close_window()
        .build()?;
    window.set_as_windows_menu_for_nsapp()?;

    let help = SubmenuBuilder::new(app, "Help")
        .item(&item(
            "show-shortcuts",
            "Keyboard Shortcuts",
            Some("CmdOrCtrl+/"),
        )?)
        .build()?;
    help.set_as_help_menu_for_nsapp()?;

    Menu::with_items(app, &[&app_menu, &file, &edit, &view, &window, &help])
}

/// Passes the app's own menu commands to the interface; the system handles its predefined items.
pub fn forward<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    let id = event.id().as_ref();
    if !COMMANDS.contains(&id) {
        return;
    }
    if let Err(error) = app.emit("menu-command", id) {
        eprintln!("Pagewright couldn't deliver the menu command {id}: {error}");
    }
}
