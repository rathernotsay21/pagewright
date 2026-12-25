//! Book files on disk: reading one the person chose, finding books in a folder, and files
//! opened with Pagewright from the file manager or Finder.

use std::path::{Path, PathBuf};
#[cfg(not(windows))]
use std::process::Command;
use std::sync::Mutex;

use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

/// Pagewright reads these; everything else is left alone. `formats` in book.ts lists the same ones.
const BOOK_EXTENSIONS: &[&str] = &["epub", "mobi", "azw3", "azw", "pdf", "txt"];
/// Big enough for any illustrated EPUB or long PDF, small enough to refuse a disk image by mistake.
const LARGEST_FILE: u64 = 300 * 1024 * 1024;
const DEEPEST_FOLDER: usize = 6;
const MOST_FILES: usize = 5000;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FileError {
    #[error("The file isn't there any more.")]
    Missing,
    #[error("Pagewright isn't allowed to read that file.")]
    Denied,
    #[error("That file is too large to be a book.")]
    TooLarge,
    #[error("Pagewright doesn't read that kind of file.")]
    NotABook,
    #[error(
        "That file isn't a picture Pagewright can use. Choose a JPEG, PNG, GIF or WebP image."
    )]
    NotAnImage,
    #[error("{0}")]
    Failed(String),
}

impl From<std::io::Error> for FileError {
    fn from(error: std::io::Error) -> Self {
        match error.kind() {
            std::io::ErrorKind::NotFound => Self::Missing,
            std::io::ErrorKind::PermissionDenied => Self::Denied,
            _ => Self::Failed(error.to_string()),
        }
    }
}

/// Sent to the interface as `{ kind, message }`.
impl Serialize for FileError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let kind = match self {
            Self::Missing => "missing",
            Self::Denied => "denied",
            Self::TooLarge => "too-large",
            Self::NotABook => "not-a-book",
            Self::NotAnImage => "not-an-image",
            Self::Failed(_) => "failed",
        };
        let mut state = serializer.serialize_struct("FileError", 2)?;
        state.serialize_field("kind", kind)?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}

pub fn is_book(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| BOOK_EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str()))
}

pub fn read_book(path: &Path) -> Result<Vec<u8>, FileError> {
    if !is_book(path) {
        return Err(FileError::NotABook);
    }
    if std::fs::metadata(path)?.len() > LARGEST_FILE {
        return Err(FileError::TooLarge);
    }
    Ok(std::fs::read(path)?)
}

/// Covers larger than this are almost certainly not covers.
const LARGEST_COVER: u64 = 20 * 1024 * 1024;

/// The image type of a cover picture, from its first bytes.
pub fn image_type(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("image/jpeg")
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("image/png")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("image/gif")
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}

/// Reads a picture to use as a cover, with its type.
pub fn read_image(path: &Path) -> Result<(Vec<u8>, &'static str), FileError> {
    if std::fs::metadata(path)?.len() > LARGEST_COVER {
        return Err(FileError::Failed(
            "That picture is too large. Choose one under 20 MB.".into(),
        ));
    }
    let bytes = std::fs::read(path)?;
    let kind = image_type(&bytes).ok_or(FileError::NotAnImage)?;
    Ok((bytes, kind))
}

/// Shows a file selected in File Explorer. Asks through the shell, which says when it couldn't:
/// `explorer /select` reports failure even when it worked.
#[cfg(windows)]
pub fn reveal(path: &Path) -> Result<(), FileError> {
    use windows::core::HSTRING;
    use windows::Win32::System::Com::{
        CoInitializeEx, CoTaskMemFree, CoUninitialize, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{ILCreateFromPathW, SHOpenFolderAndSelectItems};
    if !path.exists() {
        return Err(FileError::Missing);
    }
    // SAFETY: COM is started for this thread and stopped again only if it started here, and the
    // item list is checked, used and freed before that.
    unsafe {
        let started = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        let item = ILCreateFromPathW(&HSTRING::from(path));
        let shown = if item.is_null() {
            Err(FileError::Missing)
        } else {
            let shown = SHOpenFolderAndSelectItems(item, None, 0)
                .map_err(|error| FileError::Failed(error.message()));
            CoTaskMemFree(Some(item.cast()));
            shown
        };
        if started {
            CoUninitialize();
        }
        shown
    }
}

/// Shows a file in the system's file manager, selected where the file manager allows.
#[cfg(not(windows))]
pub fn reveal(path: &Path) -> Result<(), FileError> {
    if !path.exists() {
        return Err(FileError::Missing);
    }
    let failed = |error: std::io::Error| FileError::Failed(error.to_string());
    if cfg!(target_os = "macos") {
        let status = Command::new("open")
            .arg("-R")
            .arg(path)
            .status()
            .map_err(failed)?;
        return if status.success() {
            Ok(())
        } else {
            Err(FileError::Failed("Finder couldn't show the file.".into()))
        };
    }
    // The freedesktop file-manager interface selects the file. Not every file manager has it and a
    // snap may not call it, so ask the desktop portal next, then just open the folder.
    let uri = url_of(path);
    let selected = Command::new("gdbus")
        .args([
            "call",
            "--session",
            "--dest",
            "org.freedesktop.FileManager1",
            "--object-path",
            "/org/freedesktop/FileManager1",
            "--method",
            "org.freedesktop.FileManager1.ShowItems",
        ])
        .arg(format!("['{uri}']"))
        .arg("")
        .output()
        .is_ok_and(|output| output.status.success());
    #[cfg(target_os = "linux")]
    let selected = selected || reveal_by_portal(path).is_ok();
    if selected {
        return Ok(());
    }
    let folder = path.parent().unwrap_or(path);
    Command::new("xdg-open")
        .arg(folder)
        .spawn()
        .map_err(failed)?;
    Ok(())
}

/// Asks the desktop portal, which sandboxed apps may use, to show the file. It takes the file
/// already open, as proof that the app can read it.
#[cfg(target_os = "linux")]
fn reveal_by_portal(path: &Path) -> Result<(), Box<dyn std::error::Error>> {
    use std::collections::HashMap;
    use zbus::zvariant::{Fd, Value};
    let file = std::fs::File::open(path)?;
    zbus::blocking::Connection::session()?.call_method(
        Some("org.freedesktop.portal.Desktop"),
        "/org/freedesktop/portal/desktop",
        Some("org.freedesktop.portal.OpenURI"),
        "OpenDirectory",
        &("", Fd::from(&file), HashMap::<&str, Value>::new()),
    )?;
    Ok(())
}

/// A `file://` URL, with the characters that would break a URL or the GVariant string escaped.
#[cfg(not(windows))]
fn url_of(path: &Path) -> String {
    let mut url = String::from("file://");
    for byte in path.to_string_lossy().bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'/' | b'-' | b'_' | b'.' | b'~' => {
                url.push(char::from(byte));
            }
            _ => url.push_str(&format!("%{byte:02X}")),
        }
    }
    url
}

/// Book files in a folder and its subfolders, skipping hidden ones, in a stable order.
pub fn books_in(folder: &Path) -> Result<Vec<PathBuf>, FileError> {
    let mut found = Vec::new();
    walk(folder, 0, &mut found)?;
    found.sort();
    Ok(found)
}

/// Hidden by a dot at the start of its name or, on Windows, by its hidden attribute, which also
/// covers system folders such as a drive's recycle bin.
fn is_hidden(entry: &std::fs::DirEntry) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
        if entry
            .metadata()
            .is_ok_and(|data| data.file_attributes() & FILE_ATTRIBUTE_HIDDEN != 0)
        {
            return true;
        }
    }
    entry.file_name().to_string_lossy().starts_with('.')
}

fn walk(folder: &Path, depth: usize, found: &mut Vec<PathBuf>) -> Result<(), FileError> {
    for entry in std::fs::read_dir(folder)? {
        if found.len() >= MOST_FILES {
            return Ok(());
        }
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        let hidden = is_hidden(&entry);
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if hidden {
            continue;
        }
        if kind.is_dir() && depth < DEEPEST_FOLDER {
            // An unreadable subfolder shouldn't hide the books in the rest of the folder.
            let _ = walk(&path, depth + 1, found);
        } else if kind.is_file() && is_book(&path) {
            found.push(path);
        }
    }
    Ok(())
}

/// Files handed to Pagewright by the system (Open With, a file dropped on the Dock icon, launch
/// arguments), kept until the interface asks for them, since they can arrive before it is ready.
#[derive(Default)]
pub struct Opened(Mutex<Vec<String>>);

impl Opened {
    pub fn push(&self, paths: impl IntoIterator<Item = PathBuf>) -> bool {
        let books: Vec<String> = paths
            .into_iter()
            .filter(|path| is_book(path) && path.is_file())
            .map(|path| path.to_string_lossy().into_owned())
            .collect();
        if books.is_empty() {
            return false;
        }
        if let Ok(mut queue) = self.0.lock() {
            queue.extend(books);
        }
        true
    }

    pub fn take(&self) -> Vec<String> {
        self.0
            .lock()
            .map(|mut queue| std::mem::take(&mut *queue))
            .unwrap_or_default()
    }
}

/// Command-line arguments that name files: plain paths, or file:// URLs from some file managers.
pub fn paths_from_args(args: impl IntoIterator<Item = String>, cwd: &Path) -> Vec<PathBuf> {
    args.into_iter()
        .filter(|arg| !arg.starts_with('-'))
        .map(|arg| {
            let plain = arg
                .strip_prefix("file://")
                .map_or(arg.clone(), percent_decode);
            let path = PathBuf::from(plain);
            if path.is_absolute() {
                path
            } else {
                cwd.join(path)
            }
        })
        .collect()
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[index + 1..index + 3]).ok();
            if let Some(byte) = hex.and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
                out.push(byte);
                index += 3;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let path =
            std::env::temp_dir().join(format!("pagewright-files-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&path);
        std::fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn finds_books_in_subfolders_but_not_hidden_ones() {
        let root = folder("scan");
        std::fs::create_dir_all(root.join("Fiction/Old")).unwrap();
        std::fs::create_dir_all(root.join(".trash")).unwrap();
        for file in [
            "a.epub",
            "Fiction/b.PDF",
            "Fiction/e.azw3",
            "Fiction/Old/c.txt",
            "notes.docx",
            ".trash/d.epub",
            ".hidden.epub",
        ] {
            std::fs::write(root.join(file), b"x").unwrap();
        }
        let found: Vec<String> = books_in(&root)
            .unwrap()
            .iter()
            .map(|path| {
                path.strip_prefix(&root)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/")
            })
            .collect();
        assert_eq!(
            found,
            vec![
                "Fiction/Old/c.txt",
                "Fiction/b.PDF",
                "Fiction/e.azw3",
                "a.epub"
            ]
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn reads_only_books() {
        let root = folder("read");
        std::fs::write(root.join("a.txt"), b"hello").unwrap();
        std::fs::write(root.join("a.sh"), b"rm").unwrap();
        assert_eq!(read_book(&root.join("a.txt")).unwrap(), b"hello");
        assert_eq!(read_book(&root.join("a.sh")), Err(FileError::NotABook));
        assert_eq!(read_book(&root.join("gone.txt")), Err(FileError::Missing));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn opened_files_wait_until_taken() {
        let root = folder("opened");
        std::fs::write(root.join("a.epub"), b"x").unwrap();
        let opened = Opened::default();
        assert!(!opened.push([root.join("missing.epub"), root.join("notes.docx")]));
        assert!(opened.push([root.join("a.epub")]));
        assert_eq!(
            opened.take(),
            vec![root.join("a.epub").to_string_lossy().into_owned()]
        );
        assert!(opened.take().is_empty());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn arguments_become_paths() {
        let cwd = Path::new(r"C:\Users\Jo");
        assert_eq!(
            paths_from_args(
                [
                    "--flag".into(),
                    r"Books\a.epub".into(),
                    r"D:\My Books\b 100%25.pdf".into()
                ],
                cwd
            ),
            vec![
                PathBuf::from(r"C:\Users\Jo\Books\a.epub"),
                PathBuf::from(r"D:\My Books\b 100%25.pdf")
            ]
        );
    }

    #[cfg(not(windows))]
    #[test]
    fn arguments_become_paths() {
        let cwd = Path::new("/home/jo");
        assert_eq!(
            paths_from_args(
                [
                    "--flag".into(),
                    "Books/a.epub".into(),
                    "file:///tmp/My%20Book.pdf".into(),
                    "/abs.txt".into()
                ],
                cwd
            ),
            vec![
                PathBuf::from("/home/jo/Books/a.epub"),
                PathBuf::from("/tmp/My Book.pdf"),
                PathBuf::from("/abs.txt")
            ]
        );
    }

    #[test]
    fn file_errors_reach_the_interface_as_kind_and_message() {
        let json = serde_json::to_string(&FileError::TooLarge).unwrap();
        assert_eq!(
            json,
            r#"{"kind":"too-large","message":"That file is too large to be a book."}"#
        );
    }

    #[test]
    fn covers_must_be_pictures() {
        assert_eq!(image_type(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("image/jpeg"));
        assert_eq!(image_type(b"\x89PNG\r\n\x1a\nrest"), Some("image/png"));
        assert_eq!(image_type(b"RIFF\0\0\0\0WEBPVP8 "), Some("image/webp"));
        assert_eq!(image_type(b"%PDF-1.7"), None);
    }

    #[cfg(not(windows))]
    #[test]
    fn file_urls_escape_what_would_break_them() {
        assert_eq!(
            url_of(Path::new("/home/jen/Books/It's a book.epub")),
            "file:///home/jen/Books/It%27s%20a%20book.epub"
        );
    }
}
