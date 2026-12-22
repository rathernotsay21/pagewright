//! Books on the shelf: saved once per file (by hash), listed, opened, removed with Undo.

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::storage::{StorageError, Store};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewChapter {
    pub title: String,
    pub skipped: bool,
    pub text: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewBook {
    pub hash: String,
    pub title: String,
    pub author: String,
    pub language: String,
    pub description: String,
    pub format: String,
    pub source_name: String,
    pub source_path: Option<String>,
    /// The catalog page of a book from Free classics.
    pub source_url: Option<String>,
    pub cover: Option<Vec<u8>>,
    pub cover_type: Option<String>,
    pub chapters: Vec<NewChapter>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Added {
    pub id: i64,
    /// The same file was already on the shelf (or removed from it); that book is returned instead.
    pub existing: bool,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BookSummary {
    pub id: i64,
    pub title: String,
    pub author: String,
    pub format: String,
    pub has_cover: bool,
    pub added_at: i64,
    pub opened_at: Option<i64>,
    pub chapters: i64,
    pub characters: i64,
    /// Share of the book typed, 0 to 1.
    pub progress: f64,
    /// Where the book's file is, when it came from one.
    pub source_path: Option<String>,
    /// The catalog page of a book from Free classics.
    pub source_url: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StoredChapter {
    pub title: String,
    pub skipped: bool,
    pub text: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StoredBook {
    pub id: i64,
    pub title: String,
    pub author: String,
    pub language: String,
    pub description: String,
    pub format: String,
    pub source_name: String,
    pub source_path: Option<String>,
    pub source_url: Option<String>,
    pub added_at: i64,
    pub resume_chapter: i64,
    pub resume_offset: i64,
    pub chapters: Vec<StoredChapter>,
}

fn insert_chapters(
    connection: &Connection,
    id: i64,
    chapters: &[NewChapter],
) -> Result<(), StorageError> {
    let mut insert = connection.prepare(
        "INSERT INTO chapters (book_id, position, title, skipped, text) VALUES (?1, ?2, ?3, ?4, ?5)",
    )?;
    for (position, chapter) in chapters.iter().enumerate() {
        let position = i64::try_from(position).unwrap_or(i64::MAX);
        insert.execute(params![
            id,
            position,
            chapter.title,
            chapter.skipped,
            chapter.text
        ])?;
    }
    Ok(())
}

/// Whether every page typed since the last reset still starts and ends between words, as pages do.
/// In a book whose chapters are split another way now, those places fall anywhere.
fn pages_fit(
    connection: &Connection,
    id: i64,
    chapters: &[NewChapter],
) -> Result<bool, StorageError> {
    let mut statement = connection.prepare(
        "SELECT p.chapter, p.start, p.end FROM pages_typed p JOIN books b ON b.id = p.book_id
         WHERE b.id = ?1 AND p.finished_at > b.progress_reset_at ORDER BY p.chapter",
    )?;
    let pages = statement
        .query_map([id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect::<Result<Vec<(i64, i64, i64)>, _>>()?;
    let mut current: Option<(i64, Vec<u16>)> = None;
    for (position, start, end) in pages {
        if current.as_ref().map(|(loaded, _)| *loaded) != Some(position) {
            let Some(chapter) = usize::try_from(position)
                .ok()
                .and_then(|index| chapters.get(index))
            else {
                return Ok(false);
            };
            // Places in the text are counted the way the interface counts them: in UTF-16.
            current = Some((position, chapter.text.encode_utf16().collect()));
        }
        let text = current.as_ref().map_or(&[][..], |(_, text)| text);
        let (Ok(start), Ok(end)) = (usize::try_from(start), usize::try_from(end)) else {
            return Ok(false);
        };
        let gap = |at: usize| {
            text.get(at).map_or(true, |unit| {
                char::from_u32(u32::from(*unit)).is_some_and(char::is_whitespace)
            })
        };
        let whole = start < end
            && end <= text.len()
            && (start == 0 || gap(start - 1))
            && !gap(start)
            && !gap(end - 1)
            && gap(end);
        if !whole {
            return Ok(false);
        }
    }
    Ok(true)
}

/// Clears what removed books still hold: their text, cover, description and half-typed pages.
/// Runs at launch, when Undo is no longer offered. The row stays, with title, author and hash,
/// so the pages typed from it still count in stats and its id is never handed to another book.
/// Returns whether anything was cleared.
pub(crate) fn clear_removed(connection: &mut Connection) -> Result<bool, StorageError> {
    let transaction = connection.transaction()?;
    let chapters = transaction.execute(
        "DELETE FROM chapters WHERE book_id IN (SELECT id FROM books WHERE removed_at IS NOT NULL)",
        [],
    )?;
    let drafts = transaction.execute(
        "DELETE FROM page_drafts WHERE book_id IN (SELECT id FROM books WHERE removed_at IS NOT NULL)",
        [],
    )?;
    let covers = transaction.execute(
        "UPDATE books SET cover = NULL, cover_type = NULL, description = ''
         WHERE removed_at IS NOT NULL AND (cover IS NOT NULL OR description <> '')",
        [],
    )?;
    transaction.commit()?;
    Ok(chapters + drafts + covers > 0)
}

impl Store {
    /// Saves a book, or returns the one already saved from the same file (restoring it if removed).
    pub fn add_book(&self, book: &NewBook, now: i64) -> Result<Added, StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        let existing: Option<i64> = transaction
            .query_row(
                "SELECT id FROM books WHERE hash = ?1",
                [&book.hash],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(id) = existing {
            transaction.execute(
                "UPDATE books SET removed_at = NULL, source_path = COALESCE(?2, source_path),
                    source_url = COALESCE(?3, source_url) WHERE id = ?1",
                params![id, book.source_path, book.source_url],
            )?;
            // A book removed in an earlier session had its text cleared: this copy brings it
            // back, and its typing history (kept by id) lines up again because the file is the
            // same. Unless this version splits it into other chapters: then the book starts over.
            let cleared: bool = transaction.query_row(
                "SELECT NOT EXISTS (SELECT 1 FROM chapters WHERE book_id = ?1)",
                [id],
                |row| row.get(0),
            )?;
            if cleared {
                transaction.execute(
                    "UPDATE books SET description = ?2, cover = ?3, cover_type = ?4 WHERE id = ?1",
                    params![id, book.description, book.cover, book.cover_type],
                )?;
                insert_chapters(&transaction, id, &book.chapters)?;
                if !pages_fit(&transaction, id, &book.chapters)? {
                    transaction.execute(
                        "UPDATE books SET progress_reset_at = ?2, progress = 0, resume_chapter = 0,
                            resume_offset = 0 WHERE id = ?1",
                        params![id, now],
                    )?;
                }
            }
            transaction.commit()?;
            return Ok(Added { id, existing: true });
        }
        transaction.execute(
            "INSERT INTO books (hash, title, author, language, description, format, source_name,
                source_path, cover, cover_type, added_at, source_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                book.hash,
                book.title,
                book.author,
                book.language,
                book.description,
                book.format,
                book.source_name,
                book.source_path,
                book.cover,
                book.cover_type,
                now,
                book.source_url
            ],
        )?;
        let id = transaction.last_insert_rowid();
        insert_chapters(&transaction, id, &book.chapters)?;
        transaction.commit()?;
        Ok(Added {
            id,
            existing: false,
        })
    }

    /// The shelf, most recently opened (or added) first.
    pub fn list_books(&self) -> Result<Vec<BookSummary>, StorageError> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "SELECT b.id, b.title, b.author, b.format, b.cover IS NOT NULL, b.added_at, b.opened_at,
                    COUNT(c.position) FILTER (WHERE c.skipped = 0),
                    COALESCE(SUM(LENGTH(c.text)) FILTER (WHERE c.skipped = 0), 0), b.progress,
                    b.source_path, b.source_url
             FROM books b LEFT JOIN chapters c ON c.book_id = b.id
             WHERE b.removed_at IS NULL
             GROUP BY b.id
             ORDER BY COALESCE(b.opened_at, b.added_at) DESC, b.id DESC",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(BookSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                author: row.get(2)?,
                format: row.get(3)?,
                has_cover: row.get(4)?,
                added_at: row.get(5)?,
                opened_at: row.get(6)?,
                chapters: row.get(7)?,
                characters: row.get(8)?,
                progress: row.get(9)?,
                source_path: row.get(10)?,
                source_url: row.get(11)?,
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn load_book(&self, id: i64) -> Result<Option<StoredBook>, StorageError> {
        let connection = self.connection()?;
        let book = connection
            .query_row(
                "SELECT id, title, author, language, description, format, source_name, source_path,
                        added_at, resume_chapter, resume_offset, source_url
                 FROM books WHERE id = ?1 AND removed_at IS NULL",
                [id],
                |row| {
                    Ok(StoredBook {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        author: row.get(2)?,
                        language: row.get(3)?,
                        description: row.get(4)?,
                        format: row.get(5)?,
                        source_name: row.get(6)?,
                        source_path: row.get(7)?,
                        added_at: row.get(8)?,
                        resume_chapter: row.get(9)?,
                        resume_offset: row.get(10)?,
                        source_url: row.get(11)?,
                        chapters: Vec::new(),
                    })
                },
            )
            .optional()?;
        let Some(mut book) = book else {
            return Ok(None);
        };
        let mut statement = connection.prepare(
            "SELECT title, skipped, text FROM chapters WHERE book_id = ?1 ORDER BY position",
        )?;
        let chapters = statement.query_map([id], |row| {
            Ok(StoredChapter {
                title: row.get(0)?,
                skipped: row.get(1)?,
                text: row.get(2)?,
            })
        })?;
        book.chapters = chapters.collect::<Result<_, _>>()?;
        Ok(Some(book))
    }

    /// Replaces a book's cover with a picture the person chose.
    pub fn set_cover(&self, id: i64, cover: &[u8], cover_type: &str) -> Result<(), StorageError> {
        self.connection()?.execute(
            "UPDATE books SET cover = ?2, cover_type = ?3 WHERE id = ?1",
            rusqlite::params![id, cover, cover_type],
        )?;
        Ok(())
    }

    pub fn book_cover(&self, id: i64) -> Result<Option<Vec<u8>>, StorageError> {
        Ok(self
            .connection()?
            .query_row("SELECT cover FROM books WHERE id = ?1", [id], |row| {
                row.get(0)
            })
            .optional()?
            .flatten())
    }

    pub fn set_book_removed(&self, id: i64, removed_at: Option<i64>) -> Result<(), StorageError> {
        self.connection()?.execute(
            "UPDATE books SET removed_at = ?2 WHERE id = ?1",
            params![id, removed_at],
        )?;
        Ok(())
    }

    pub fn mark_opened(&self, id: i64, now: i64) -> Result<(), StorageError> {
        self.connection()?.execute(
            "UPDATE books SET opened_at = ?2 WHERE id = ?1",
            params![id, now],
        )?;
        Ok(())
    }

    /// Every file path a book came from, removed books included, so folder scans skip them.
    pub fn known_paths(&self) -> Result<Vec<String>, StorageError> {
        let connection = self.connection()?;
        let mut statement =
            connection.prepare("SELECT source_path FROM books WHERE source_path IS NOT NULL")?;
        let rows = statement.query_map([], |row| row.get(0))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn book(hash: &str, path: Option<&str>) -> NewBook {
        NewBook {
            hash: hash.into(),
            title: "Alice".into(),
            author: "Lewis Carroll".into(),
            language: "en".into(),
            description: String::new(),
            format: "epub".into(),
            source_name: "alice.epub".into(),
            source_path: path.map(Into::into),
            source_url: None,
            cover: Some(vec![1, 2, 3]),
            cover_type: Some("image/jpeg".into()),
            chapters: vec![
                NewChapter {
                    title: "Contents".into(),
                    skipped: true,
                    text: "I. One".into(),
                },
                NewChapter {
                    title: "One".into(),
                    skipped: false,
                    text: "Alice was\n\nbeginning".into(),
                },
            ],
        }
    }

    #[test]
    fn a_book_round_trips() {
        let store = Store::in_memory();
        let added = store
            .add_book(&book("h1", Some("/books/alice.epub")), 100)
            .unwrap();
        assert_eq!(
            added,
            Added {
                id: 1,
                existing: false
            }
        );
        let loaded = store.load_book(1).unwrap().unwrap();
        assert_eq!(loaded.title, "Alice");
        assert_eq!(loaded.chapters.len(), 2);
        assert_eq!(loaded.chapters[1].text, "Alice was\n\nbeginning");
        assert!(loaded.chapters[0].skipped);
        assert_eq!(store.book_cover(1).unwrap(), Some(vec![1, 2, 3]));
        let shelf = store.list_books().unwrap();
        assert_eq!(shelf.len(), 1);
        assert_eq!(shelf[0].chapters, 1);
        assert_eq!(shelf[0].characters, 20);
    }

    #[test]
    fn the_same_file_twice_is_one_book() {
        let store = Store::in_memory();
        store.add_book(&book("h1", None), 100).unwrap();
        let again = store
            .add_book(&book("h1", Some("/new/place.epub")), 200)
            .unwrap();
        assert_eq!(
            again,
            Added {
                id: 1,
                existing: true
            }
        );
        assert_eq!(store.list_books().unwrap().len(), 1);
        assert_eq!(
            store.known_paths().unwrap(),
            vec!["/new/place.epub".to_string()]
        );
    }

    #[test]
    fn removing_hides_and_undo_restores() {
        let store = Store::in_memory();
        store.add_book(&book("h1", Some("/a.epub")), 100).unwrap();
        store.set_book_removed(1, Some(150)).unwrap();
        assert!(store.list_books().unwrap().is_empty());
        assert!(store.load_book(1).unwrap().is_none());
        // Still known, so a library folder scan doesn't bring it back.
        assert_eq!(store.known_paths().unwrap(), vec!["/a.epub".to_string()]);
        store.set_book_removed(1, None).unwrap();
        assert_eq!(store.list_books().unwrap().len(), 1);
        // Importing a removed book's file again brings it back too.
        store.set_book_removed(1, Some(160)).unwrap();
        assert!(store.add_book(&book("h1", None), 170).unwrap().existing);
        assert_eq!(store.list_books().unwrap().len(), 1);
    }

    #[test]
    fn a_removed_book_is_cleared_at_the_next_launch_and_comes_back_whole() {
        let store = Store::in_memory();
        store.add_book(&book("h1", Some("/a.epub")), 100).unwrap();
        {
            let connection = store.connection().unwrap();
            connection
                .execute(
                    "INSERT INTO pages_typed (book_id, chapter, start, end, finished_at, active_ms,
                        characters, correct, keystrokes, mistakes, wpm, raw_wpm, accuracy)
                     VALUES (1, 1, 0, 9, 120, 1000, 9, 9, 9, 0, 50, 50, 1)",
                    [],
                )
                .unwrap();
            connection
                .execute(
                    "INSERT INTO page_drafts (book_id, chapter, start, end, updated_at, typed,
                        active_ms, wpm, accuracy, state)
                     VALUES (1, 1, 10, 20, 130, 3, 500, 40, 1, '{}')",
                    [],
                )
                .unwrap();
        }
        store.set_book_removed(1, Some(150)).unwrap();
        // What the next launch does, once Undo is gone.
        assert!(clear_removed(&mut store.connection().unwrap()).unwrap());
        let count = |sql: &str| -> i64 {
            store
                .connection()
                .unwrap()
                .query_row(sql, [], |row| row.get(0))
                .unwrap()
        };
        assert_eq!(count("SELECT COUNT(*) FROM chapters"), 0);
        assert_eq!(count("SELECT COUNT(*) FROM page_drafts"), 0);
        assert_eq!(store.book_cover(1).unwrap(), None);
        // Its typed pages still count in stats, and folders still skip its file.
        assert_eq!(count("SELECT COUNT(*) FROM pages_typed"), 1);
        assert_eq!(store.known_paths().unwrap(), vec!["/a.epub".to_string()]);

        // Adding the same file again restores the text and cover under the same id.
        let added = store.add_book(&book("h1", None), 200).unwrap();
        assert_eq!(
            added,
            Added {
                id: 1,
                existing: true
            }
        );
        let loaded = store.load_book(1).unwrap().unwrap();
        assert_eq!(loaded.chapters.len(), 2);
        assert_eq!(store.book_cover(1).unwrap(), Some(vec![1, 2, 3]));
        assert_eq!(count("SELECT COUNT(*) FROM pages_typed"), 1);
    }

    #[test]
    fn a_book_added_again_with_other_chapters_starts_over() {
        // Offsets are in UTF-16, where 𝒜 takes two places.
        let typed = |chapters: Vec<NewChapter>| {
            let store = Store::in_memory();
            let mut first = book("h1", None);
            first.chapters[1].text = "𝒜lice was beginning\n\nto get tired".into();
            store.add_book(&first, 100).unwrap();
            store
                .connection()
                .unwrap()
                .execute_batch(
                    "INSERT INTO pages_typed (book_id, chapter, start, end, finished_at, active_ms,
                        characters, correct, keystrokes, mistakes, wpm, raw_wpm, accuracy)
                     VALUES (1, 1, 0, 20, 120, 1000, 9, 9, 9, 0, 50, 50, 1),
                        (1, 1, 22, 34, 130, 1000, 9, 9, 9, 0, 50, 50, 1);
                     UPDATE books SET progress = 1, resume_chapter = 1, resume_offset = 22;",
                )
                .unwrap();
            store.set_book_removed(1, Some(150)).unwrap();
            assert!(clear_removed(&mut store.connection().unwrap()).unwrap());
            store.add_book(&NewBook { chapters, ..first }, 200).unwrap();
            let connection = store.connection().unwrap();
            connection
                .query_row(
                    "SELECT progress, resume_offset, progress_reset_at FROM books",
                    [],
                    |row| Ok((row.get::<_, f64>(0)?, row.get(1)?, row.get(2)?)),
                )
                .unwrap()
        };
        let chapter = |text: &str| NewChapter {
            title: "One".into(),
            skipped: false,
            text: text.into(),
        };
        let same = "𝒜lice was beginning\n\nto get tired";
        let kept: (f64, i64, i64) = (1.0, 22, 0);
        let over: (f64, i64, i64) = (0.0, 0, 200);
        assert_eq!(typed(vec![chapter("I."), chapter(same)]), kept);
        // The chapter moved, its text changed, or it's gone.
        assert_eq!(
            typed(vec![
                chapter(same),
                chapter("Down the rabbit-hole, all alone.")
            ]),
            over
        );
        assert_eq!(
            typed(vec![chapter("I."), chapter(&format!("One. {same}"))]),
            over
        );
        assert_eq!(typed(vec![chapter(same)]), over);
    }

    #[test]
    fn clearing_leaves_books_on_the_shelf_alone() {
        let store = Store::in_memory();
        store.add_book(&book("h1", None), 100).unwrap();
        assert!(!clear_removed(&mut store.connection().unwrap()).unwrap());
        assert_eq!(store.load_book(1).unwrap().unwrap().chapters.len(), 2);
        assert_eq!(store.book_cover(1).unwrap(), Some(vec![1, 2, 3]));
    }

    #[test]
    fn a_removed_books_text_is_gone_from_the_data_file_once_the_app_starts() {
        let folder =
            std::env::temp_dir().join(format!("pagewright-clear-test-{}", std::process::id()));
        let path = folder.join("library.sqlite3");
        let marker = "Second to the right, and straight on till morning. ";
        let mut removed = book("h1", None);
        removed.chapters[1].text = marker.repeat(400);
        {
            let store = Store::open(&path);
            store.add_book(&removed, 100).unwrap();
            store.set_book_removed(1, Some(150)).unwrap();
        }
        // The next launch: the app keeps its connection open, so nothing else checkpoints.
        let running = Store::open(&path);
        for file in ["library.sqlite3", "library.sqlite3-wal"] {
            let bytes = std::fs::read(folder.join(file)).unwrap_or_default();
            let text = String::from_utf8_lossy(&bytes);
            assert!(!text.contains("straight on till morning"), "{file}");
        }
        // Windows won't delete a file that's still open.
        drop(running);
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn the_shelf_lists_recently_opened_first() {
        let store = Store::in_memory();
        store.add_book(&book("h1", None), 100).unwrap();
        store.add_book(&book("h2", None), 200).unwrap();
        assert_eq!(store.list_books().unwrap()[0].id, 2);
        store.mark_opened(1, 300).unwrap();
        assert_eq!(store.list_books().unwrap()[0].id, 1);
    }

    #[test]
    fn removing_a_book_row_removes_its_chapters() {
        let store = Store::in_memory();
        store.add_book(&book("h1", None), 100).unwrap();
        let connection = store.connection().unwrap();
        connection
            .execute("DELETE FROM books WHERE id = 1", [])
            .unwrap();
        let left: i64 = connection
            .query_row("SELECT COUNT(*) FROM chapters", [], |row| row.get(0))
            .unwrap();
        assert_eq!(left, 0);
    }
}
