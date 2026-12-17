//! Progress through books: finished pages (as character ranges), the place to resume, skipped chapters.

use rusqlite::params;
use serde::{Deserialize, Serialize};

use crate::storage::{StorageError, Store};

/// A finished page, as the interface reports it.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageFinished {
    pub book_id: i64,
    pub chapter: i64,
    pub start: i64,
    pub end: i64,
    pub active_ms: i64,
    pub characters: i64,
    pub correct: i64,
    pub keystrokes: i64,
    pub mistakes: i64,
    pub wpm: f64,
    pub raw_wpm: f64,
    pub accuracy: f64,
    /// The book's share typed after this page, 0 to 1, worked out by the interface.
    pub progress: f64,
    /// Where to pick up next: the page after this one.
    pub resume_chapter: i64,
    pub resume_offset: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PageTyped {
    pub chapter: i64,
    pub start: i64,
    pub end: i64,
    pub finished_at: i64,
    pub active_ms: i64,
    pub wpm: f64,
    pub accuracy: f64,
    pub mistakes: i64,
}

/// A page part-way typed, as the interface saves it after each keystroke.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftSaved {
    pub book_id: i64,
    pub chapter: i64,
    pub start: i64,
    pub end: i64,
    /// Characters typed so far.
    pub typed: i64,
    pub active_ms: i64,
    pub wpm: f64,
    pub accuracy: f64,
    /// The interface's snapshot of the page, kept as it was sent.
    pub state: String,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Draft {
    pub chapter: i64,
    pub start: i64,
    pub end: i64,
    pub updated_at: i64,
    pub typed: i64,
    pub state: String,
}

/// A page in the Recent list, with its book's title.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecentPage {
    pub book_id: i64,
    pub book_title: String,
    pub chapter_title: String,
    pub chapter: i64,
    pub start: i64,
    pub finished_at: i64,
    pub active_ms: i64,
    pub wpm: f64,
    pub accuracy: f64,
    /// False for a page still being typed.
    pub finished: bool,
}

impl Store {
    pub fn finish_page(&self, page: &PageFinished, now: i64) -> Result<(), StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO pages_typed (book_id, chapter, start, end, finished_at, active_ms, characters,
                correct, keystrokes, mistakes, wpm, raw_wpm, accuracy)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                page.book_id,
                page.chapter,
                page.start,
                page.end,
                now,
                page.active_ms,
                page.characters,
                page.correct,
                page.keystrokes,
                page.mistakes,
                page.wpm,
                page.raw_wpm,
                page.accuracy
            ],
        )?;
        transaction.execute(
            "DELETE FROM page_drafts WHERE book_id = ?1 AND chapter = ?2 AND start = ?3 AND end = ?4",
            params![page.book_id, page.chapter, page.start, page.end],
        )?;
        transaction.execute(
            "UPDATE books SET progress = ?2, resume_chapter = ?3, resume_offset = ?4, opened_at = ?5
             WHERE id = ?1",
            params![
                page.book_id,
                page.progress.clamp(0.0, 1.0),
                page.resume_chapter,
                page.resume_offset,
                now
            ],
        )?;
        transaction.commit()?;
        Ok(())
    }

    /// Pages finished since the book's progress was last reset, oldest first.
    pub fn pages_typed(&self, book_id: i64) -> Result<Vec<PageTyped>, StorageError> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "SELECT p.chapter, p.start, p.end, p.finished_at, p.active_ms, p.wpm, p.accuracy, p.mistakes
             FROM pages_typed p JOIN books b ON b.id = p.book_id
             WHERE p.book_id = ?1 AND p.finished_at > b.progress_reset_at
             ORDER BY p.finished_at, p.id",
        )?;
        let rows = statement.query_map([book_id], |row| {
            Ok(PageTyped {
                chapter: row.get(0)?,
                start: row.get(1)?,
                end: row.get(2)?,
                finished_at: row.get(3)?,
                active_ms: row.get(4)?,
                wpm: row.get(5)?,
                accuracy: row.get(6)?,
                mistakes: row.get(7)?,
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// The most recently typed pages across books still on the shelf, newest first: finished
    /// pages, and pages part-way typed.
    pub fn recent_pages(&self, limit: i64) -> Result<Vec<RecentPage>, StorageError> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "SELECT book_id, title, chapter_title, chapter, start, at, active_ms, wpm, accuracy, finished
             FROM (
                SELECT p.book_id, b.title, COALESCE(c.title, '') AS chapter_title, p.chapter, p.start,
                       p.finished_at AS at, p.active_ms, p.wpm, p.accuracy, 1 AS finished, p.id AS id
                FROM pages_typed p
                JOIN books b ON b.id = p.book_id
                LEFT JOIN chapters c ON c.book_id = p.book_id AND c.position = p.chapter
                WHERE b.removed_at IS NULL
                UNION ALL
                SELECT d.book_id, b.title, COALESCE(c.title, ''), d.chapter, d.start,
                       d.updated_at, d.active_ms, d.wpm, d.accuracy, 0, 0
                FROM page_drafts d
                JOIN books b ON b.id = d.book_id
                LEFT JOIN chapters c ON c.book_id = d.book_id AND c.position = d.chapter
                WHERE b.removed_at IS NULL
             )
             ORDER BY at DESC, id DESC
             LIMIT ?1",
        )?;
        let rows = statement.query_map([limit], |row| {
            Ok(RecentPage {
                book_id: row.get(0)?,
                book_title: row.get(1)?,
                chapter_title: row.get(2)?,
                chapter: row.get(3)?,
                start: row.get(4)?,
                finished_at: row.get(5)?,
                active_ms: row.get(6)?,
                wpm: row.get(7)?,
                accuracy: row.get(8)?,
                finished: row.get(9)?,
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Saves a page part-way typed and makes it the place to pick up from.
    pub fn save_draft(&self, draft: &DraftSaved, now: i64) -> Result<(), StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO page_drafts (book_id, chapter, start, end, updated_at, typed, active_ms, wpm,
                accuracy, state)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT (book_id, chapter, start, end) DO UPDATE SET
                updated_at = excluded.updated_at, typed = excluded.typed,
                active_ms = excluded.active_ms, wpm = excluded.wpm,
                accuracy = excluded.accuracy, state = excluded.state",
            params![
                draft.book_id,
                draft.chapter,
                draft.start,
                draft.end,
                now,
                draft.typed,
                draft.active_ms,
                draft.wpm,
                draft.accuracy,
                draft.state
            ],
        )?;
        transaction.execute(
            "UPDATE books SET resume_chapter = ?2, resume_offset = ?3, opened_at = ?4 WHERE id = ?1",
            params![draft.book_id, draft.chapter, draft.start, now],
        )?;
        transaction.commit()?;
        Ok(())
    }

    /// The book's pages part-way typed, newest first.
    pub fn drafts(&self, book_id: i64) -> Result<Vec<Draft>, StorageError> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "SELECT chapter, start, end, updated_at, typed, state FROM page_drafts
             WHERE book_id = ?1 ORDER BY updated_at DESC",
        )?;
        let rows = statement.query_map([book_id], |row| {
            Ok(Draft {
                chapter: row.get(0)?,
                start: row.get(1)?,
                end: row.get(2)?,
                updated_at: row.get(3)?,
                typed: row.get(4)?,
                state: row.get(5)?,
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Forgets a page part-way typed, as when it is restarted.
    pub fn clear_draft(
        &self,
        book_id: i64,
        chapter: i64,
        start: i64,
        end: i64,
    ) -> Result<(), StorageError> {
        self.connection()?.execute(
            "DELETE FROM page_drafts WHERE book_id = ?1 AND chapter = ?2 AND start = ?3 AND end = ?4",
            params![book_id, chapter, start, end],
        )?;
        Ok(())
    }

    /// Where to pick up: the start of the page being typed.
    pub fn set_resume(&self, book_id: i64, chapter: i64, offset: i64) -> Result<(), StorageError> {
        self.connection()?.execute(
            "UPDATE books SET resume_chapter = ?2, resume_offset = ?3 WHERE id = ?1",
            params![book_id, chapter, offset],
        )?;
        Ok(())
    }

    /// Starts the book over. Finished pages stay in the history for statistics; pages part-way
    /// typed are dropped.
    pub fn reset_progress(&self, book_id: i64, now: i64) -> Result<(), StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "UPDATE books SET progress_reset_at = ?2, progress = 0, resume_chapter = 0, resume_offset = 0
             WHERE id = ?1",
            params![book_id, now],
        )?;
        transaction.execute("DELETE FROM page_drafts WHERE book_id = ?1", [book_id])?;
        transaction.commit()?;
        Ok(())
    }

    pub fn set_chapter_skipped(
        &self,
        book_id: i64,
        chapter: i64,
        skipped: bool,
        progress: f64,
    ) -> Result<(), StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "UPDATE chapters SET skipped = ?3 WHERE book_id = ?1 AND position = ?2",
            params![book_id, chapter, skipped],
        )?;
        transaction.execute(
            "UPDATE books SET progress = ?2 WHERE id = ?1",
            params![book_id, progress.clamp(0.0, 1.0)],
        )?;
        transaction.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::books::{NewBook, NewChapter};

    fn add_book(store: &Store) -> i64 {
        let book = NewBook {
            hash: "h".into(),
            title: "Alice".into(),
            author: String::new(),
            language: String::new(),
            description: String::new(),
            format: "txt".into(),
            source_name: "alice.txt".into(),
            source_path: None,
            source_url: None,
            cover: None,
            cover_type: None,
            chapters: vec![
                NewChapter {
                    title: "One".into(),
                    skipped: false,
                    text: "One\n\nAlice was beginning".into(),
                },
                NewChapter {
                    title: "Two".into(),
                    skipped: false,
                    text: "Two\n\nCuriouser".into(),
                },
            ],
        };
        store.add_book(&book, 1).unwrap().id
    }

    fn finished(book_id: i64, start: i64, end: i64) -> PageFinished {
        PageFinished {
            book_id,
            chapter: 0,
            start,
            end,
            active_ms: 60_000,
            characters: end - start,
            correct: end - start,
            keystrokes: end - start,
            mistakes: 0,
            wpm: 40.0,
            raw_wpm: 41.0,
            accuracy: 1.0,
            progress: 0.5,
            resume_chapter: 1,
            resume_offset: 0,
        }
    }

    #[test]
    fn a_finished_page_moves_progress_and_the_resume_point() {
        let store = Store::in_memory();
        let id = add_book(&store);
        store.finish_page(&finished(id, 0, 24), 10).unwrap();
        let pages = store.pages_typed(id).unwrap();
        assert_eq!(pages.len(), 1);
        assert_eq!((pages[0].start, pages[0].end), (0, 24));
        let book = store.load_book(id).unwrap().unwrap();
        assert_eq!((book.resume_chapter, book.resume_offset), (1, 0));
        assert!((store.list_books().unwrap()[0].progress - 0.5).abs() < f64::EPSILON);
        let recent = store.recent_pages(10).unwrap();
        assert_eq!(recent[0].book_title, "Alice");
        assert_eq!(recent[0].chapter_title, "One");
    }

    #[test]
    fn resetting_hides_earlier_pages_from_progress_only() {
        let store = Store::in_memory();
        let id = add_book(&store);
        store.finish_page(&finished(id, 0, 24), 10).unwrap();
        store.reset_progress(id, 20).unwrap();
        assert!(store.pages_typed(id).unwrap().is_empty());
        assert_eq!(store.recent_pages(10).unwrap().len(), 1);
        let book = store.load_book(id).unwrap().unwrap();
        assert_eq!((book.resume_chapter, book.resume_offset), (0, 0));
        store.finish_page(&finished(id, 0, 24), 30).unwrap();
        assert_eq!(store.pages_typed(id).unwrap().len(), 1);
    }

    #[test]
    fn a_chapter_can_be_skipped_and_brought_back() {
        let store = Store::in_memory();
        let id = add_book(&store);
        store.set_chapter_skipped(id, 1, true, 0.0).unwrap();
        assert!(store.load_book(id).unwrap().unwrap().chapters[1].skipped);
        assert_eq!(store.list_books().unwrap()[0].chapters, 1);
        store.set_chapter_skipped(id, 1, false, 0.0).unwrap();
        assert!(!store.load_book(id).unwrap().unwrap().chapters[1].skipped);
    }

    #[test]
    fn removing_a_book_hides_its_pages_from_recent() {
        let store = Store::in_memory();
        let id = add_book(&store);
        store.finish_page(&finished(id, 0, 24), 10).unwrap();
        store.set_book_removed(id, Some(20)).unwrap();
        assert!(store.recent_pages(10).unwrap().is_empty());
    }

    fn draft(book_id: i64, typed: i64) -> DraftSaved {
        DraftSaved {
            book_id,
            chapter: 0,
            start: 0,
            end: 24,
            typed,
            active_ms: 5_000,
            wpm: 30.0,
            accuracy: 0.9,
            state: format!("{{\"cursor\":{typed}}}"),
        }
    }

    #[test]
    fn a_page_part_way_typed_is_kept_until_finished() {
        let store = Store::in_memory();
        let id = add_book(&store);
        store.save_draft(&draft(id, 3), 10).unwrap();
        store.save_draft(&draft(id, 7), 11).unwrap();
        let drafts = store.drafts(id).unwrap();
        assert_eq!(drafts.len(), 1);
        assert_eq!(
            (drafts[0].typed, drafts[0].state.as_str()),
            (7, "{\"cursor\":7}")
        );
        let recent = store.recent_pages(10).unwrap();
        assert_eq!(recent.len(), 1);
        assert!(!recent[0].finished);

        store.finish_page(&finished(id, 0, 24), 20).unwrap();
        assert!(store.drafts(id).unwrap().is_empty());
        let recent = store.recent_pages(10).unwrap();
        assert_eq!(recent.len(), 1);
        assert!(recent[0].finished);
    }

    #[test]
    fn restarting_or_resetting_drops_pages_part_way_typed() {
        let store = Store::in_memory();
        let id = add_book(&store);
        store.save_draft(&draft(id, 3), 10).unwrap();
        store.clear_draft(id, 0, 0, 24).unwrap();
        assert!(store.drafts(id).unwrap().is_empty());
        store.save_draft(&draft(id, 3), 11).unwrap();
        store.reset_progress(id, 12).unwrap();
        assert!(store.drafts(id).unwrap().is_empty());
    }
}
