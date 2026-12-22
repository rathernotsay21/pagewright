//! Which copy of Pagewright this is: one that updates itself, or one a store installed and keeps
//! up to date.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

/// Whether this copy runs from its snap. The path is compared too, because programs started from
/// another snap (a terminal, say) inherit that one's `SNAP`.
fn in_snap() -> bool {
    std::env::var_os("SNAP").is_some_and(|snap| {
        !snap.is_empty() && std::env::current_exe().is_ok_and(|program| program.starts_with(snap))
    })
}

/// Whether this copy runs from its Microsoft Store package. The path is compared here too, because
/// programs started from another packaged app can run as part of that package.
#[cfg(windows)]
fn in_package() -> bool {
    use windows::ApplicationModel::Package;
    // Fails outside a package.
    let folder = Package::Current()
        .and_then(|package| package.InstalledLocation())
        .and_then(|location| location.Path());
    folder.is_ok_and(|folder| {
        std::env::current_exe().is_ok_and(|program| {
            program
                .to_string_lossy()
                .to_lowercase()
                .starts_with(&folder.to_string_lossy().to_lowercase())
        })
    })
}

#[cfg(not(windows))]
fn in_package() -> bool {
    false
}

/// Whether a store keeps this copy up to date.
pub fn from_store() -> bool {
    in_snap() || in_package()
}

/// Where the library is kept.
///
/// The Microsoft Store's copy uses its package's own folder. In the usual one, Windows would let a
/// packaged app change files the setup program's copy left there but quietly put new ones
/// elsewhere, which would part the library from SQLite's journal beside it.
pub fn data_folder(app: &AppHandle) -> tauri::Result<PathBuf> {
    #[cfg(windows)]
    if in_package() {
        return package_folder(windows::Storage::ApplicationData::LocalFolder);
    }
    app.path().app_data_dir()
}

/// Where the Microsoft Store's copy keeps its web view's files, apart from the setup program's
/// copy's for the same reason. None for other copies, which use Tauri's folder.
#[cfg(windows)]
pub fn webview_folder() -> tauri::Result<Option<PathBuf>> {
    in_package()
        .then(|| package_folder(windows::Storage::ApplicationData::LocalCacheFolder))
        .transpose()
}

#[cfg(windows)]
fn package_folder(
    which: fn(
        &windows::Storage::ApplicationData,
    ) -> windows::core::Result<windows::Storage::StorageFolder>,
) -> tauri::Result<PathBuf> {
    let path = windows::Storage::ApplicationData::Current()
        .and_then(|data| which(&data))
        .and_then(|folder| folder.Path())
        .map_err(std::io::Error::from)?;
    Ok(PathBuf::from(path.to_os_string()))
}
