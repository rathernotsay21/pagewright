// Without this, Windows opens a console window beside the app.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

fn main() {
    // With WebKitGTK's GPU drawing on, shrinking the window's height leaves the top of the page a
    // few frames behind, so a band under the title bar grows and shrinks over the toolbar. It has
    // to be off before the webview starts: switching it off afterwards stops the scroll wheel.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_COMPOSITING_MODE").is_none() {
        std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
    }
    pagewright_lib::run();
}
