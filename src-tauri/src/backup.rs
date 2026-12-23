//! Backups: the whole library (books, covers, progress, stats and settings) in one SQLite file,
//! and restoring one in place of the library, keeping a copy of what it replaces.

use std::path::{Path, PathBuf};

use rusqlite::backup::Progress;
use rusqlite::{Connection, OpenFlags, OptionalExtension, MAIN_DB};
use serde::Serialize;

use crate::storage::{current_schema_version, open_library, set_up, Library, StorageError, Store};

/// What a backup holds, for the confirmation before a restore and the note after a backup.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSummary {
    pub books: i64,
    pub pages_typed: i64,
    /// When the backup file was written, in milliseconds since 1970, where the system says.
    pub made_at: Option<i64>,
}

/// What a restore did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restored {
    pub summary: BackupSummary,
    /// The name a damaged library was given in the data folder. It can't be put back with Undo.
    pub damaged_kept: Option<String>,
}

fn made_at(path: &Path) -> Option<i64> {
    let modified = std::fs::metadata(path).ok()?.modified().ok()?;
    let since = modified.duration_since(std::time::UNIX_EPOCH).ok()?;
    i64::try_from(since.as_millis()).ok()
}

fn summarize(connection: &Connection, path: &Path) -> Result<BackupSummary, StorageError> {
    Ok(BackupSummary {
        made_at: made_at(path),
        books: connection.query_row(
            "SELECT COUNT(*) FROM books WHERE removed_at IS NULL",
            [],
            |row| row.get(0),
        )?,
        pages_typed: connection
            .query_row("SELECT COUNT(*) FROM pages_typed", [], |row| row.get(0))?,
    })
}

fn not_a_backup() -> StorageError {
    StorageError::Failed("That file isn't a Pagewright backup.".into())
}

/// The file is written next to its final name and moved into place, so a backup that fails
/// halfway never leaves a broken file under the name chosen, or replaces a good one.
fn partial_path(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".partial");
    path.with_file_name(name)
}

/// Writes a compact, consistent copy of the open library to `path`, replacing any file there.
fn copy_into(connection: &Connection, path: &Path) -> Result<(), StorageError> {
    let partial = partial_path(path);
    let partial_name = partial
        .to_str()
        .ok_or_else(|| StorageError::Failed("Pagewright can't save to that folder.".into()))?;
    // VACUUM INTO refuses to write over a file, and a partial one may be left from a crash.
    let _ = std::fs::remove_file(&partial);
    connection
        .execute("VACUUM INTO ?1", [partial_name])
        .inspect_err(|_| {
            let _ = std::fs::remove_file(&partial);
        })?;
    std::fs::rename(&partial, path).map_err(|error| {
        let _ = std::fs::remove_file(&partial);
        StorageError::Failed(format!("The backup couldn't be saved: {error}"))
    })
}

fn with_ending(path: &Path, ending: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(ending);
    path.with_file_name(name)
}

/// Moves a closed library along with the log SQLite may have left beside it. All of it moves or
/// none does. The log goes first: SQLite would apply one left behind to the next library there.
fn move_library(from: &Path, to: &Path) -> std::io::Result<()> {
    let mut moved: Vec<(PathBuf, PathBuf)> = Vec::new();
    for ending in ["-wal", "-shm", ""] {
        let (part, target) = (with_ending(from, ending), with_ending(to, ending));
        match std::fs::rename(&part, &target) {
            Ok(()) => moved.push((part, target)),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound && !ending.is_empty() => {}
            Err(error) => {
                for (part, target) in moved.iter().rev() {
                    let _ = std::fs::rename(target, part);
                }
                return Err(error);
            }
        }
    }
    Ok(())
}

/// A name beside the library for a damaged one, never one that's taken.
fn damaged_name(library: &Path) -> String {
    let mut name = String::from("library-damaged.sqlite3");
    let mut count = 1;
    while library.with_file_name(&name).exists() {
        count += 1;
        name = format!("library-damaged-{count}.sqlite3");
    }
    name
}

/// Puts the backup at `from` in place of a library that can't be read, which is kept under the
/// name returned. The new library is finished first, so a failure leaves the old one where it was.
fn replace_damaged(
    library: &mut Library,
    path: &Path,
    from: &Path,
) -> Result<String, StorageError> {
    let fresh = path.with_file_name("library-restoring.sqlite3");
    let clear = || {
        for ending in ["-wal", "-shm", ""] {
            let _ = std::fs::remove_file(with_ending(&fresh, ending));
        }
    };
    clear();
    let made = Connection::open(&fresh)
        .map_err(StorageError::from)
        .and_then(|mut connection| {
            connection.restore(MAIN_DB, from, None::<fn(Progress)>)?;
            set_up(&mut connection)
        });
    if let Err(error) = made {
        clear();
        return Err(error);
    }
    // Closes the damaged file, if it was open: Windows doesn't move open files.
    *library = Err(StorageError::Unavailable(
        "The library is being replaced.".into(),
    ));
    let name = damaged_name(path);
    let kept = path.with_file_name(&name);
    let replaced = move_library(path, &kept).and_then(|()| {
        move_library(&fresh, path).inspect_err(|_| {
            let _ = move_library(&kept, path);
        })
    });
    *library = open_library(path);
    if let Err(error) = replaced {
        clear();
        return Err(StorageError::Failed(format!(
            "The damaged library couldn't be moved out of the way: {error}"
        )));
    }
    match library {
        Ok(_) => Ok(name),
        Err(error) => Err(error.clone()),
    }
}

fn setting(connection: &Connection, key: &str) -> Result<Option<String>, StorageError> {
    Ok(connection
        .query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
            row.get(0)
        })
        .optional()?)
}

/// The library folders setting; a value that can't be read counts as none.
fn library_folders(connection: &Connection) -> Result<Vec<String>, StorageError> {
    Ok(setting(connection, "libraryFolders")?
        .and_then(|json| serde_json::from_str(&json).ok())
        .unwrap_or_default())
}

/// Drops the library folders of a backup made on another computer, which would be reported as
/// missing at every start. A folder this library already used stays even when it's missing, since
/// it may be on a drive that isn't plugged in.
fn forget_missing_folders(
    connection: &Connection,
    folders_before: &[String],
) -> Result<(), StorageError> {
    let restored = library_folders(connection)?;
    let kept: Vec<&String> = restored
        .iter()
        .filter(|folder| folders_before.contains(folder) || Path::new(folder).is_dir())
        .collect();
    if kept.len() < restored.len() {
        let json = serde_json::to_string(&kept)
            .map_err(|error| StorageError::Failed(error.to_string()))?;
        connection.execute(
            "UPDATE settings SET value = ?1 WHERE key = 'libraryFolders'",
            [json],
        )?;
    }
    Ok(())
}

impl Store {
    /// Whether `path` is the library's own file, however it's written.
    fn is_library(&self, path: &Path) -> bool {
        let library = std::fs::canonicalize(&self.path).ok();
        library.is_some() && library == std::fs::canonicalize(path).ok()
    }

    pub fn back_up(&self, to: &Path) -> Result<BackupSummary, StorageError> {
        let connection = self.connection()?;
        // Moving a copy over the open file would leave SQLite writing to the file it replaced,
        // and the next launch would find a library that can't be read.
        if self.is_library(to) {
            return Err(StorageError::Failed(
                "That's the library Pagewright is using. Save the backup under another name."
                    .into(),
            ));
        }
        copy_into(&connection, to)?;
        summarize(&connection, to)
    }

    /// Checks that `path` is a backup this version can restore, and says what is in it.
    pub fn inspect_backup(&self, path: &Path) -> Result<BackupSummary, StorageError> {
        if self.is_library(path) {
            return Err(StorageError::Failed(
                "That's the library Pagewright is using, not a backup of it.".into(),
            ));
        }
        let connection = Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )
        .map_err(|_| not_a_backup())?;
        let check: String = connection
            .query_row("PRAGMA quick_check", [], |row| row.get(0))
            .map_err(|_| not_a_backup())?;
        if check != "ok" {
            return Err(StorageError::Failed(
                "That backup is damaged, so it can't be restored.".into(),
            ));
        }
        let version: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
        if version > current_schema_version() {
            return Err(StorageError::Failed(
                "That backup was made by a newer version of Pagewright. Update the app to restore it."
                    .into(),
            ));
        }
        summarize(&connection, path).map_err(|_| not_a_backup())
    }

    /// Replaces the library with the backup at `from`, after copying the library as it is now to
    /// `keep_current_at`. Restoring from that copy is the undo; it may be the same path as `from`.
    /// A library too damaged to copy is set aside as it is instead.
    pub fn restore(&self, from: &Path, keep_current_at: &Path) -> Result<Restored, StorageError> {
        let summary = self.inspect_backup(from)?;
        let mut library = self.library()?;
        // The copy goes to its partial name first: `from` may be the copy kept last time.
        let kept = partial_path(keep_current_at);
        let copied = match &*library {
            Ok(connection) => copy_into(connection, &kept),
            Err(error) => Err(error.clone()),
        };
        if let Err(StorageError::Damaged(_)) = copied {
            let name = replace_damaged(&mut library, &self.path, from)?;
            return Ok(Restored {
                summary,
                damaged_kept: Some(name),
            });
        }
        copied?;
        let connection = library.as_mut().map_err(|error| error.clone())?;
        let last_backup = setting(connection, "lastBackupAt")?;
        let folders_before = library_folders(connection)?;
        // The backup API copies every page in one write transaction, so a failure leaves the
        // library as it was.
        connection.restore(MAIN_DB, from, None::<fn(Progress)>)?;
        set_up(connection)?;
        // A backup can't hold the time it was made, so the library keeps its own last backup time
        // where that is later.
        if let Some(last_backup) = last_backup {
            connection.execute(
                "INSERT INTO settings (key, value) VALUES ('lastBackupAt', ?1)
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value
                 WHERE CAST(excluded.value AS INTEGER) > CAST(settings.value AS INTEGER)",
                [last_backup],
            )?;
        }
        // Undo puts the library back exactly as it was; only a backup can come from elsewhere.
        if from != keep_current_at {
            forget_missing_folders(connection, &folders_before)?;
        }
        std::fs::rename(&kept, keep_current_at).map_err(|error| {
            StorageError::Failed(format!(
                "The backup was restored, but the copy of your old library couldn't be kept: {error}"
            ))
        })?;
        Ok(Restored {
            summary,
            damaged_kept: None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let path =
                std::env::temp_dir().join(format!("pagewright-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&path);
            std::fs::create_dir_all(&path).unwrap();
            Self(path)
        }
        fn join(&self, name: &str) -> PathBuf {
            self.0.join(name)
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn add_book(store: &Store, hash: &str) {
        store
            .connection()
            .unwrap()
            .execute(
                "INSERT INTO books (hash, title, author, language, description, format, source_name, added_at)
                 VALUES (?1, 'Alice', '', 'en', '', 'txt', 'alice.txt', 1)",
                [hash],
            )
            .unwrap();
    }

    fn titles(store: &Store) -> i64 {
        store
            .connection()
            .unwrap()
            .query_row("SELECT COUNT(*) FROM books", [], |row| row.get(0))
            .unwrap()
    }

    #[test]
    fn a_backup_restores_the_library_and_the_old_one_can_come_back() {
        let folder = Folder::new("backup");
        let store = Store::open(&folder.join("library.sqlite3"));
        add_book(&store, "a");
        store.save_setting("theme", "\"ink\"").unwrap();
        let backup = folder.join("backup.sqlite3");
        let made = store.back_up(&backup).unwrap();
        assert_eq!((made.books, made.pages_typed), (1, 0));
        assert!(made.made_at.is_some());

        add_book(&store, "b");
        store.save_setting("theme", "\"sepia\"").unwrap();
        let kept = folder.join("library-before-restore.sqlite3");
        assert_eq!(store.restore(&backup, &kept).unwrap().summary.books, 1);
        assert_eq!(titles(&store), 1);
        assert_eq!(store.load_settings().unwrap()["theme"], "\"ink\"");

        // Undo: restoring the kept copy, which also keeps the restored library in its place.
        assert_eq!(store.restore(&kept, &kept).unwrap().summary.books, 2);
        assert_eq!(titles(&store), 2);
        assert_eq!(store.load_settings().unwrap()["theme"], "\"sepia\"");
        assert_eq!(store.inspect_backup(&kept).unwrap().books, 1);
        assert!(!partial_path(&kept).exists());
    }

    #[test]
    fn restoring_keeps_the_time_of_the_last_backup() {
        let folder = Folder::new("last-backup");
        let store = Store::open(&folder.join("library.sqlite3"));
        let backup = folder.join("backup.sqlite3");
        store.back_up(&backup).unwrap();
        // The app notes the time once the backup is written, so the backup itself lacks it.
        store.save_setting("lastBackupAt", "1800000000000").unwrap();
        store
            .restore(&backup, &folder.join("library-before-restore.sqlite3"))
            .unwrap();
        assert_eq!(
            store.load_settings().unwrap()["lastBackupAt"],
            "1800000000000"
        );
    }

    #[test]
    fn restoring_forgets_folders_that_are_only_on_the_other_computer() {
        let folder = Folder::new("backup-folders");
        let here = folder.join("here");
        std::fs::create_dir_all(&here).unwrap();
        let here = here.to_str().unwrap();
        let as_setting = |folders: &[&str]| serde_json::to_string(folders).unwrap();

        // The other computer's library, with a folder both computers have and one only it has.
        let other = Store::open(&folder.join("other.sqlite3"));
        let from_other = as_setting(&["/Users/other/Books", "/unplugged/Books", here]);
        other.save_setting("libraryFolders", &from_other).unwrap();
        let backup = folder.join("backup.sqlite3");
        other.back_up(&backup).unwrap();

        // This library already used a folder on a drive that isn't plugged in now.
        let store = Store::open(&folder.join("library.sqlite3"));
        let before = as_setting(&["/unplugged/Books", "/unplugged/Papers"]);
        store.save_setting("libraryFolders", &before).unwrap();
        let kept = folder.join("library-before-restore.sqlite3");
        store.restore(&backup, &kept).unwrap();
        assert_eq!(
            store.load_settings().unwrap()["libraryFolders"],
            as_setting(&["/unplugged/Books", here])
        );

        // Undo brings every folder back, plugged in or not.
        store.restore(&kept, &kept).unwrap();
        assert_eq!(store.load_settings().unwrap()["libraryFolders"], before);
    }

    #[test]
    fn a_backup_replaces_a_file_of_the_same_name() {
        let folder = Folder::new("backup-replace");
        let store = Store::open(&folder.join("library.sqlite3"));
        let backup = folder.join("backup.sqlite3");
        store.back_up(&backup).unwrap();
        add_book(&store, "a");
        assert_eq!(store.back_up(&backup).unwrap().books, 1);
        assert_eq!(store.inspect_backup(&backup).unwrap().books, 1);
    }

    #[test]
    fn files_that_are_not_backups_are_refused_and_the_library_is_untouched() {
        let folder = Folder::new("backup-refused");
        let store = Store::open(&folder.join("library.sqlite3"));
        add_book(&store, "a");
        let kept = folder.join("kept.sqlite3");

        let text = folder.join("notes.txt");
        std::fs::write(
            &text,
            "Not a database, just some words that go on for a while.",
        )
        .unwrap();
        let other = folder.join("other.sqlite3");
        Connection::open(&other)
            .unwrap()
            .execute_batch("CREATE TABLE notes (text TEXT)")
            .unwrap();
        for file in [&text, &other, &folder.join("missing.sqlite3")] {
            assert_eq!(
                store.inspect_backup(file).unwrap_err().to_string(),
                "That file isn't a Pagewright backup.",
                "{}",
                file.display()
            );
            assert!(store.restore(file, &kept).is_err());
        }
        assert_eq!(titles(&store), 1);
        assert!(!kept.exists());
    }

    #[test]
    fn the_library_itself_is_never_a_backup() {
        let folder = Folder::new("backup-itself");
        let library = folder.join("library.sqlite3");
        let store = Store::open(&library);
        add_book(&store, "a");
        let kept = folder.join("kept.sqlite3");

        // Written another way, it's still the same file.
        std::fs::create_dir(folder.join("other")).unwrap();
        for path in [&library, &folder.join("other/../library.sqlite3")] {
            for error in [
                store.back_up(path).unwrap_err(),
                store.restore(path, &kept).unwrap_err(),
            ] {
                let error = error.to_string();
                assert!(error.contains("the library Pagewright is using"), "{error}");
            }
        }
        assert!(!kept.exists());

        // What is typed next still reaches the file the app opens next time.
        add_book(&store, "b");
        drop(store);
        assert_eq!(titles(&Store::open(&library)), 2);
    }

    #[test]
    fn a_backup_replaces_a_library_that_cannot_be_opened_and_keeps_it() {
        let folder = Folder::new("backup-damaged");
        let backup = folder.join("backup.sqlite3");
        let other = Store::open(&folder.join("other.sqlite3"));
        add_book(&other, "a");
        other.back_up(&backup).unwrap();

        let library = folder.join("library.sqlite3");
        let log = folder.join("library.sqlite3-wal");
        for (name, noise) in [("library-damaged", 7), ("library-damaged-2", 8)] {
            let _ = std::fs::remove_file(&library);
            std::fs::write(&library, vec![noise; 9000]).unwrap();
            let store = Store::open(&library);
            std::fs::write(&log, "what the log held").unwrap();
            assert!(matches!(
                store.load_settings(),
                Err(StorageError::Damaged(_))
            ));

            let kept = folder.join("kept.sqlite3");
            let restored = store.restore(&backup, &kept).unwrap();
            assert_eq!(restored.summary.books, 1);
            assert_eq!(restored.damaged_kept, Some(format!("{name}.sqlite3")));
            assert_eq!(
                std::fs::read(folder.join(&format!("{name}.sqlite3"))).unwrap(),
                vec![noise; 9000]
            );
            assert_eq!(
                std::fs::read_to_string(folder.join(&format!("{name}.sqlite3-wal"))).unwrap(),
                "what the log held"
            );
            // Nothing readable was replaced, so there is nothing for Undo.
            assert!(!kept.exists());
            assert!(!folder.join("library-restoring.sqlite3").exists());

            // The store works right away, and again at the next launch.
            assert_eq!(titles(&store), 1);
            add_book(&store, "b");
            drop(store);
            assert_eq!(titles(&Store::open(&library)), 2);
        }
    }

    #[test]
    fn a_backup_replaces_a_library_damaged_further_in() {
        let folder = Folder::new("backup-damaged-inside");
        let library = folder.join("library.sqlite3");
        let store = Store::open(&library);
        for n in 0..400 {
            add_book(&store, &format!("{n}"));
        }
        let backup = folder.join("backup.sqlite3");
        store.back_up(&backup).unwrap();
        drop(store);
        // The first page, with the layout, is fine, so the library opens; the rest is noise.
        let mut bytes = std::fs::read(&library).unwrap();
        bytes[4096..].fill(7);
        std::fs::write(&library, &bytes).unwrap();

        let store = Store::open(&library);
        let kept = folder.join("kept.sqlite3");
        let restored = store.restore(&backup, &kept).unwrap();
        assert!(restored.damaged_kept.is_some());
        assert!(!partial_path(&partial_path(&kept)).exists());
        assert_eq!(titles(&store), 400);
    }

    #[test]
    fn a_library_from_a_newer_pagewright_is_never_set_aside() {
        let folder = Folder::new("backup-newer-library");
        let backup = folder.join("backup.sqlite3");
        let library = folder.join("library.sqlite3");
        let store = Store::open(&library);
        store.back_up(&backup).unwrap();
        store
            .connection()
            .unwrap()
            .pragma_update(None, "user_version", current_schema_version() + 1)
            .unwrap();
        drop(store);
        let error = Store::open(&library)
            .restore(&backup, &folder.join("kept.sqlite3"))
            .unwrap_err();
        assert!(error.to_string().contains("newer version"), "{error}");
        assert!(!folder.join("library-damaged.sqlite3").exists());
    }

    #[test]
    fn a_backup_from_a_newer_pagewright_is_refused() {
        let folder = Folder::new("backup-newer");
        let store = Store::open(&folder.join("library.sqlite3"));
        let backup = folder.join("backup.sqlite3");
        store.back_up(&backup).unwrap();
        Connection::open(&backup)
            .unwrap()
            .pragma_update(None, "user_version", current_schema_version() + 1)
            .unwrap();
        assert!(store
            .inspect_backup(&backup)
            .unwrap_err()
            .to_string()
            .contains("newer version"));
    }
}
