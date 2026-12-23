//! The app's SQLite file. The interface reaches it only through the commands in `lib.rs`.

use std::collections::HashMap;
use std::ops::{Deref, DerefMut};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use rusqlite::{params, Connection, ErrorCode};
use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

/// Each entry upgrades the schema by one version; `PRAGMA user_version` records how many have run.
/// Never edit an entry that has shipped; add a new one.
const MIGRATIONS: &[&str] = &[
    "CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) STRICT;",
    // Books keep their text by chapter: paragraphs joined by a blank line, the form pages index into.
    // A removed book keeps its row (removed_at) so Undo can bring it back and folders don't re-add it.
    // At the next launch, once Undo is gone, its text, cover and drafts are cleared (books::clear_removed).
    "CREATE TABLE books (
        id INTEGER PRIMARY KEY,
        hash TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        author TEXT NOT NULL,
        language TEXT NOT NULL,
        description TEXT NOT NULL,
        format TEXT NOT NULL,
        source_name TEXT NOT NULL,
        source_path TEXT,
        cover BLOB,
        cover_type TEXT,
        added_at INTEGER NOT NULL,
        opened_at INTEGER,
        removed_at INTEGER
    ) STRICT;
    CREATE INDEX books_source_path ON books (source_path);
    CREATE TABLE chapters (
        book_id INTEGER NOT NULL REFERENCES books (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        title TEXT NOT NULL,
        skipped INTEGER NOT NULL,
        text TEXT NOT NULL,
        PRIMARY KEY (book_id, position)
    ) STRICT;",
    // Progress: every finished page is kept (its character range and numbers), and the book keeps
    // where to resume. Resetting progress hides earlier pages from progress but not from stats.
    // Books added by 0.3.0 left chapter headings out of the text; they start each chapter now.
    "ALTER TABLE books ADD COLUMN resume_chapter INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE books ADD COLUMN resume_offset INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE books ADD COLUMN progress_reset_at INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE books ADD COLUMN progress REAL NOT NULL DEFAULT 0;
    CREATE TABLE pages_typed (
        id INTEGER PRIMARY KEY,
        book_id INTEGER NOT NULL REFERENCES books (id) ON DELETE CASCADE,
        chapter INTEGER NOT NULL,
        start INTEGER NOT NULL,
        end INTEGER NOT NULL,
        finished_at INTEGER NOT NULL,
        active_ms INTEGER NOT NULL,
        characters INTEGER NOT NULL,
        correct INTEGER NOT NULL,
        keystrokes INTEGER NOT NULL,
        mistakes INTEGER NOT NULL,
        wpm REAL NOT NULL,
        raw_wpm REAL NOT NULL,
        accuracy REAL NOT NULL
    ) STRICT;
    CREATE INDEX pages_typed_book ON pages_typed (book_id, finished_at);
    CREATE INDEX pages_typed_finished ON pages_typed (finished_at);
    UPDATE chapters SET text = title || char(10) || char(10) || text
    WHERE skipped = 0
        AND title <> 'Front matter'
        AND title NOT GLOB 'Section [0-9]*'
        AND title NOT GLOB 'Pages [0-9]*'
        AND title <> (SELECT books.title FROM books WHERE books.id = chapters.book_id)
        AND substr(text, 1, length(title)) <> title;",
    // Pages part-way typed, one per page range, so each reopens at the exact letter. The state
    // is the interface's snapshot (JSON); the numbers beside it are for the Recent list.
    "CREATE TABLE page_drafts (
        book_id INTEGER NOT NULL REFERENCES books (id) ON DELETE CASCADE,
        chapter INTEGER NOT NULL,
        start INTEGER NOT NULL,
        end INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        typed INTEGER NOT NULL,
        active_ms INTEGER NOT NULL,
        wpm REAL NOT NULL,
        accuracy REAL NOT NULL,
        state TEXT NOT NULL,
        PRIMARY KEY (book_id, chapter, start, end)
    ) STRICT;
    CREATE INDEX page_drafts_updated ON page_drafts (updated_at);",
    // Statistics: timed tests and drills, running totals per key, letter pair and missed word,
    // and the achievements earned (each announced once).
    "CREATE TABLE runs (
        id INTEGER PRIMARY KEY,
        kind TEXT NOT NULL,
        seconds INTEGER NOT NULL,
        book_id INTEGER REFERENCES books (id) ON DELETE SET NULL,
        finished_at INTEGER NOT NULL,
        active_ms INTEGER NOT NULL,
        characters INTEGER NOT NULL,
        correct INTEGER NOT NULL,
        keystrokes INTEGER NOT NULL,
        mistakes INTEGER NOT NULL,
        wpm REAL NOT NULL,
        raw_wpm REAL NOT NULL,
        accuracy REAL NOT NULL
    ) STRICT;
    CREATE INDEX runs_finished ON runs (finished_at);
    CREATE TABLE key_stats (
        key TEXT PRIMARY KEY NOT NULL,
        attempts INTEGER NOT NULL,
        misses INTEGER NOT NULL,
        timed_ms REAL NOT NULL,
        timed_attempts INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE pair_stats (
        key TEXT PRIMARY KEY NOT NULL,
        attempts INTEGER NOT NULL,
        misses INTEGER NOT NULL,
        timed_ms REAL NOT NULL,
        timed_attempts INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE word_stats (
        word TEXT PRIMARY KEY NOT NULL,
        misses INTEGER NOT NULL,
        last_missed_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE achievements (id TEXT PRIMARY KEY NOT NULL, earned_at INTEGER NOT NULL) STRICT;",
    // Free classics: where a downloaded or bundled book came from (its catalog page), and the
    // Gutenberg catalog's answers, kept so browsing doesn't ask the same thing twice.
    "ALTER TABLE books ADD COLUMN source_url TEXT;
    CREATE TABLE catalog_cache (
        url TEXT PRIMARY KEY NOT NULL,
        body TEXT NOT NULL,
        fetched_at INTEGER NOT NULL
    ) STRICT;",
];

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum StorageError {
    /// The file can't be opened at all, so nothing will be saved this session.
    #[error("{0}")]
    Unavailable(String),
    /// What the file holds can't be read. Restoring a backup sets it aside and starts afresh.
    #[error("{0}")]
    Damaged(String),
    /// One read or write failed; the file itself is still usable.
    #[error("{0}")]
    Failed(String),
}

impl From<rusqlite::Error> for StorageError {
    fn from(error: rusqlite::Error) -> Self {
        match error.sqlite_error_code() {
            Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase) => {
                Self::Damaged(error.to_string())
            }
            _ => Self::Failed(error.to_string()),
        }
    }
}

/// Sent to the interface as `{ kind, message }` (see src/lib/platform/types.ts).
impl Serialize for StorageError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let kind = match self {
            Self::Unavailable(_) => "unavailable",
            Self::Damaged(_) => "damaged",
            Self::Failed(_) => "failed",
        };
        let mut state = serializer.serialize_struct("StorageError", 2)?;
        state.serialize_field("kind", kind)?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}

/// The open library, or why it isn't open.
pub(crate) type Library = Result<Connection, StorageError>;

pub struct Store {
    pub(crate) path: PathBuf,
    library: Mutex<Library>,
}

/// The library held open for one command. Made only by `Store::connection`, which checks it's open.
pub(crate) struct Opened<'a>(MutexGuard<'a, Library>);

impl Deref for Opened<'_> {
    type Target = Connection;
    fn deref(&self) -> &Connection {
        self.0.as_ref().expect("the library is open")
    }
}

impl DerefMut for Opened<'_> {
    fn deref_mut(&mut self) -> &mut Connection {
        self.0.as_mut().expect("the library is open")
    }
}

impl Store {
    pub fn open(path: &Path) -> Self {
        Self {
            path: path.to_path_buf(),
            library: Mutex::new(open_library(path)),
        }
    }

    #[cfg(test)]
    pub(crate) fn in_memory() -> Self {
        Self {
            path: PathBuf::new(),
            library: Mutex::new(
                Connection::open_in_memory()
                    .map_err(StorageError::from)
                    .and_then(prepare),
            ),
        }
    }

    /// The library, open or not, for a restore, which can replace one that can't be read.
    pub(crate) fn library(&self) -> Result<MutexGuard<'_, Library>, StorageError> {
        self.library
            .lock()
            .map_err(|_| StorageError::Failed("The data file is busy.".into()))
    }

    pub(crate) fn connection(&self) -> Result<Opened<'_>, StorageError> {
        let library = self.library()?;
        match &*library {
            Ok(_) => Ok(Opened(library)),
            Err(error) => Err(error.clone()),
        }
    }

    pub fn load_settings(&self) -> Result<HashMap<String, String>, StorageError> {
        let connection = self.connection()?;
        let mut statement = connection.prepare("SELECT key, value FROM settings")?;
        let rows = statement.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn save_setting(&self, key: &str, value: &str) -> Result<(), StorageError> {
        self.connection()?.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }
}

pub(crate) fn open_library(path: &Path) -> Library {
    path.parent()
        .map_or(Ok(()), std::fs::create_dir_all)
        .map_err(|error| {
            StorageError::Unavailable(format!("The data folder couldn't be created: {error}"))
        })?;
    let connection = Connection::open(path).map_err(|error| {
        StorageError::Unavailable(format!("The data file couldn't be opened: {error}"))
    })?;
    prepare(connection)
}

fn prepare(mut connection: Connection) -> Result<Connection, StorageError> {
    set_up(&mut connection)?;
    Ok(connection)
}

/// Readies a connection to the data file: at launch, and again after a backup is restored into it.
pub(crate) fn set_up(connection: &mut Connection) -> Result<(), StorageError> {
    connection.pragma_update(None, "journal_mode", "WAL")?;
    connection.pragma_update(None, "foreign_keys", true)?;
    // Deleted text is overwritten, not just unlinked, so a removed book can't be read back
    // out of the file.
    connection.pragma_update(None, "secure_delete", true)?;
    migrate(connection)?;
    if crate::books::clear_removed(connection)? {
        // The overwrite sits in the write-ahead log until a checkpoint, and the old pages stay in
        // the main file until then. Copy it over now rather than at some later checkpoint.
        connection.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()))?;
    }
    Ok(())
}

fn migrate(connection: &mut Connection) -> Result<(), StorageError> {
    let version: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let applied = usize::try_from(version).unwrap_or(usize::MAX);
    if applied > MIGRATIONS.len() {
        return Err(StorageError::Unavailable(
            "The data file was saved by a newer version of Pagewright. Update the app to open it."
                .into(),
        ));
    }
    let transaction = connection.transaction()?;
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(applied) {
        transaction.execute_batch(sql)?;
        transaction.pragma_update(None, "user_version", schema_version(index + 1))?;
    }
    transaction.commit()?;
    Ok(())
}

/// The schema this build writes: a data file or backup above it came from a newer Pagewright.
pub(crate) fn current_schema_version() -> i64 {
    schema_version(MIGRATIONS.len())
}

fn schema_version(count: usize) -> i64 {
    i64::try_from(count).expect("fewer migrations than i64::MAX")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_store_runs_every_migration() {
        let store = Store::in_memory();
        let connection = store.connection().unwrap();
        let version: i64 = connection
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, schema_version(MIGRATIONS.len()));
    }

    #[test]
    fn settings_round_trip_and_overwrite() {
        let store = Store::in_memory();
        assert!(store.load_settings().unwrap().is_empty());
        store.save_setting("theme", "\"ink\"").unwrap();
        store.save_setting("theme", "\"sepia\"").unwrap();
        store.save_setting("readingSize", "24").unwrap();
        let settings = store.load_settings().unwrap();
        assert_eq!(settings.len(), 2);
        assert_eq!(settings["theme"], "\"sepia\"");
        assert_eq!(settings["readingSize"], "24");
    }

    #[test]
    fn reopening_a_file_keeps_its_data() {
        let folder = std::env::temp_dir().join(format!("pagewright-test-{}", std::process::id()));
        let path = folder.join("nested").join("library.sqlite3");
        Store::open(&path).save_setting("theme", "\"ink\"").unwrap();
        let reopened = Store::open(&path);
        assert_eq!(reopened.load_settings().unwrap()["theme"], "\"ink\"");
        // Windows won't delete a file that's still open.
        drop(reopened);
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn books_from_0_3_start_their_chapters_with_the_heading() {
        let mut connection = Connection::open_in_memory().unwrap();
        connection.execute_batch(MIGRATIONS[0]).unwrap();
        connection.execute_batch(MIGRATIONS[1]).unwrap();
        connection
            .pragma_update(None, "user_version", schema_version(2))
            .unwrap();
        connection
            .execute_batch(
                "INSERT INTO books (id, hash, title, author, language, description, format, source_name, added_at)
                 VALUES (1, 'h', 'Alice', '', '', '', 'txt', 'a.txt', 1);
                 INSERT INTO chapters VALUES (1, 0, 'Front matter', 1, 'Title page');
                 INSERT INTO chapters VALUES (1, 1, 'CHAPTER I. Down the Rabbit-Hole', 0, 'Alice was');
                 INSERT INTO chapters VALUES (1, 2, 'Section 3', 0, 'More');
                 INSERT INTO chapters VALUES (1, 3, 'Two', 0, 'Two\n\nAlready there');",
            )
            .unwrap();
        migrate(&mut connection).unwrap();
        let texts: Vec<String> = connection
            .prepare("SELECT text FROM chapters ORDER BY position")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            texts,
            [
                "Title page",
                "CHAPTER I. Down the Rabbit-Hole\n\nAlice was",
                "More",
                "Two\n\nAlready there"
            ]
        );
    }

    #[test]
    fn a_file_from_a_newer_version_is_refused() {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "user_version", schema_version(MIGRATIONS.len() + 1))
            .unwrap();
        assert!(matches!(
            migrate(&mut connection),
            Err(StorageError::Unavailable(_))
        ));
    }

    #[test]
    fn an_unopened_store_reports_why() {
        let store = Store {
            path: PathBuf::new(),
            library: Mutex::new(Err(StorageError::Unavailable("no disk".into()))),
        };
        assert_eq!(
            store.save_setting("theme", "\"ink\""),
            Err(StorageError::Unavailable("no disk".into()))
        );
    }

    #[test]
    fn errors_reach_the_interface_as_kind_and_message() {
        let json = serde_json::to_string(&StorageError::Failed("disk full".into())).unwrap();
        assert_eq!(json, r#"{"kind":"failed","message":"disk full"}"#);
    }
}
