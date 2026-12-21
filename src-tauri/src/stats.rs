//! Statistics: timed tests and drills, per-key and per-pair timing, missed words and achievements.
//! Totals, days, streaks and levels are worked out by the interface from `history`, because days
//! are counted in the reader's local time.

use rusqlite::params;
use serde::{Deserialize, Serialize};

use crate::storage::{StorageError, Store};

/// How often a key (or a pair of keys) was typed and missed, and how long it took.
#[derive(Debug, Clone, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct KeyTotals {
    pub attempts: i64,
    pub misses: i64,
    /// Time from the previous keystroke, summed over the attempts that were timed.
    pub timed_ms: f64,
    pub timed_attempts: i64,
}

/// What one finished page, test or drill adds to the weak-spot tables.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tally {
    pub keys: Vec<(String, KeyTotals)>,
    pub pairs: Vec<(String, KeyTotals)>,
    /// Words missed at least once, as typed on the page.
    pub missed_words: Vec<String>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WordMissed {
    pub word: String,
    pub misses: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeakSpots {
    pub keys: Vec<(String, KeyTotals)>,
    pub pairs: Vec<(String, KeyTotals)>,
    /// The most-missed words, most first.
    pub words: Vec<WordMissed>,
}

/// A timed test or a weak-words drill.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunFinished {
    /// "test" or "drill".
    pub kind: String,
    /// The length chosen, in seconds.
    pub seconds: i64,
    /// The book the passage came from, if any.
    pub book_id: Option<i64>,
    pub active_ms: i64,
    pub characters: i64,
    pub correct: i64,
    pub keystrokes: i64,
    pub mistakes: i64,
    pub wpm: f64,
    pub raw_wpm: f64,
    pub accuracy: f64,
}

/// One finished page or run, as the statistics screen needs it.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Typed {
    /// "page", "test" or "drill".
    pub kind: String,
    pub book_id: Option<i64>,
    /// For a page, its chapter; for a run, its length in seconds.
    pub detail: i64,
    pub finished_at: i64,
    pub active_ms: i64,
    pub characters: i64,
    pub correct: i64,
    pub wpm: f64,
    pub accuracy: f64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Earned {
    pub id: String,
    pub earned_at: i64,
}

const WORDS_KEPT: i64 = 40;

impl Store {
    /// Adds a finished page's, test's or drill's keys, pairs and missed words to the totals.
    pub fn add_tally(&self, tally: &Tally, now: i64) -> Result<(), StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        for (table, rows) in [("key_stats", &tally.keys), ("pair_stats", &tally.pairs)] {
            let mut statement = transaction.prepare(&format!(
                "INSERT INTO {table} (key, attempts, misses, timed_ms, timed_attempts)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT (key) DO UPDATE SET
                    attempts = attempts + excluded.attempts,
                    misses = misses + excluded.misses,
                    timed_ms = timed_ms + excluded.timed_ms,
                    timed_attempts = timed_attempts + excluded.timed_attempts"
            ))?;
            for (key, totals) in rows {
                statement.execute(params![
                    key,
                    totals.attempts,
                    totals.misses,
                    totals.timed_ms,
                    totals.timed_attempts
                ])?;
            }
        }
        {
            let mut statement = transaction.prepare(
                "INSERT INTO word_stats (word, misses, last_missed_at) VALUES (?1, 1, ?2)
                 ON CONFLICT (word) DO UPDATE SET misses = misses + 1, last_missed_at = ?2",
            )?;
            for word in &tally.missed_words {
                statement.execute(params![word, now])?;
            }
        }
        transaction.commit()?;
        Ok(())
    }

    pub fn weak_spots(&self) -> Result<WeakSpots, StorageError> {
        let connection = self.connection()?;
        let totals = |table: &str| -> Result<Vec<(String, KeyTotals)>, StorageError> {
            let mut statement = connection.prepare(&format!(
                "SELECT key, attempts, misses, timed_ms, timed_attempts FROM {table} ORDER BY key"
            ))?;
            let rows = statement.query_map([], |row| {
                Ok((
                    row.get(0)?,
                    KeyTotals {
                        attempts: row.get(1)?,
                        misses: row.get(2)?,
                        timed_ms: row.get(3)?,
                        timed_attempts: row.get(4)?,
                    },
                ))
            })?;
            Ok(rows.collect::<Result<_, _>>()?)
        };
        let keys = totals("key_stats")?;
        let pairs = totals("pair_stats")?;
        let mut statement = connection.prepare(
            "SELECT word, misses FROM word_stats
             ORDER BY misses DESC, last_missed_at DESC, word LIMIT ?1",
        )?;
        let words = statement
            .query_map([WORDS_KEPT], |row| {
                Ok(WordMissed {
                    word: row.get(0)?,
                    misses: row.get(1)?,
                })
            })?
            .collect::<Result<_, _>>()?;
        Ok(WeakSpots { keys, pairs, words })
    }

    pub fn add_run(&self, run: &RunFinished, now: i64) -> Result<(), StorageError> {
        self.connection()?.execute(
            "INSERT INTO runs (kind, seconds, book_id, finished_at, active_ms, characters, correct,
                keystrokes, mistakes, wpm, raw_wpm, accuracy)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                run.kind,
                run.seconds,
                run.book_id,
                now,
                run.active_ms,
                run.characters,
                run.correct,
                run.keystrokes,
                run.mistakes,
                run.wpm,
                run.raw_wpm,
                run.accuracy
            ],
        )?;
        Ok(())
    }

    /// Every finished page, test and drill since statistics were last reset, oldest first.
    /// Resetting a book's progress keeps its pages here: statistics count everything typed.
    pub fn history(&self) -> Result<Vec<Typed>, StorageError> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "SELECT 'page', book_id, chapter, finished_at, active_ms, characters, correct, wpm,
                accuracy, id
             FROM pages_typed
             WHERE finished_at >= (SELECT COALESCE(MAX(CAST(value AS INTEGER)), 0)
                                   FROM settings WHERE key = 'statsResetAt')
             UNION ALL
             SELECT kind, book_id, seconds, finished_at, active_ms, characters, correct, wpm,
                accuracy, id
             FROM runs
             ORDER BY 4, 10",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(Typed {
                kind: row.get(0)?,
                book_id: row.get(1)?,
                detail: row.get(2)?,
                finished_at: row.get(3)?,
                active_ms: row.get(4)?,
                characters: row.get(5)?,
                correct: row.get(6)?,
                wpm: row.get(7)?,
                accuracy: row.get(8)?,
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn achievements(&self) -> Result<Vec<Earned>, StorageError> {
        let connection = self.connection()?;
        let mut statement =
            connection.prepare("SELECT id, earned_at FROM achievements ORDER BY earned_at, id")?;
        let rows = statement.query_map([], |row| {
            Ok(Earned {
                id: row.get(0)?,
                earned_at: row.get(1)?,
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Starts statistics over: tests, drills, letter, pair and word tallies and achievements are
    /// deleted, and pages finished before `now` stop counting. The pages themselves stay, so every
    /// book keeps its progress.
    pub fn reset_stats(&self, now: i64) -> Result<(), StorageError> {
        let mut connection = self.connection()?;
        let transaction = connection.transaction()?;
        transaction.execute_batch(
            "DELETE FROM runs;
             DELETE FROM key_stats;
             DELETE FROM pair_stats;
             DELETE FROM word_stats;
             DELETE FROM achievements;",
        )?;
        transaction.execute(
            "INSERT INTO settings (key, value) VALUES ('statsResetAt', ?1)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            [now.to_string()],
        )?;
        transaction.commit()?;
        Ok(())
    }

    /// Records an achievement once. Returns true the first time, so it is announced only then.
    pub fn earn(&self, id: &str, now: i64) -> Result<bool, StorageError> {
        let added = self.connection()?.execute(
            "INSERT OR IGNORE INTO achievements (id, earned_at) VALUES (?1, ?2)",
            params![id, now],
        )?;
        Ok(added == 1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn totals(attempts: i64, misses: i64, timed_ms: f64) -> KeyTotals {
        KeyTotals {
            attempts,
            misses,
            timed_ms,
            timed_attempts: attempts,
        }
    }

    fn run(kind: &str, wpm: f64) -> RunFinished {
        RunFinished {
            kind: kind.into(),
            seconds: 60,
            book_id: None,
            active_ms: 60_000,
            characters: 300,
            correct: 290,
            keystrokes: 310,
            mistakes: 20,
            wpm,
            raw_wpm: wpm + 2.0,
            accuracy: 0.94,
        }
    }

    #[test]
    fn tallies_add_up_across_pages() {
        let store = Store::in_memory();
        let tally = Tally {
            keys: vec![("e".into(), totals(10, 1, 1500.0))],
            pairs: vec![("th".into(), totals(4, 0, 800.0))],
            missed_words: vec!["rabbit".into(), "hole".into()],
        };
        store.add_tally(&tally, 1).unwrap();
        store.add_tally(&tally, 2).unwrap();
        let spots = store.weak_spots().unwrap();
        assert_eq!(spots.keys, vec![("e".into(), totals(20, 2, 3000.0))]);
        assert_eq!(spots.pairs, vec![("th".into(), totals(8, 0, 1600.0))]);
        assert_eq!(
            spots.words,
            vec![
                WordMissed {
                    word: "hole".into(),
                    misses: 2
                },
                WordMissed {
                    word: "rabbit".into(),
                    misses: 2
                }
            ]
        );
    }

    #[test]
    fn resetting_stats_starts_them_over_and_leaves_books_alone() {
        let store = Store::in_memory();
        store
            .connection()
            .unwrap()
            .execute_batch(
                "INSERT INTO books (id, hash, title, author, language, description, format,
                    source_name, added_at, progress)
                 VALUES (1, 'h', 'Alice', '', 'en', '', 'txt', 'a.txt', 1, 0.5);
                 INSERT INTO pages_typed (book_id, chapter, start, end, finished_at, active_ms,
                    characters, correct, keystrokes, mistakes, wpm, raw_wpm, accuracy)
                 VALUES (1, 1, 0, 900, 10, 60000, 900, 890, 910, 10, 45, 46, 0.99);",
            )
            .unwrap();
        store.add_run(&run("test", 50.0), 20).unwrap();
        let tally = Tally {
            keys: vec![("e".into(), totals(10, 1, 1500.0))],
            pairs: vec![("th".into(), totals(4, 0, 800.0))],
            missed_words: vec!["rabbit".into()],
        };
        store.add_tally(&tally, 20).unwrap();
        store.earn("first-page", 20).unwrap();
        assert_eq!(store.history().unwrap().len(), 2);

        store.reset_stats(30).unwrap();
        assert!(store.history().unwrap().is_empty());
        assert!(store.achievements().unwrap().is_empty());
        let spots = store.weak_spots().unwrap();
        assert!(spots.keys.is_empty() && spots.pairs.is_empty() && spots.words.is_empty());
        // The book keeps its page, so its progress is unchanged.
        assert_eq!(store.pages_typed(1).unwrap().len(), 1);

        // What is typed afterwards counts.
        store.add_run(&run("drill", 40.0), 40).unwrap();
        assert_eq!(store.history().unwrap().len(), 1);
    }

    #[test]
    fn history_holds_pages_tests_and_drills_in_order() {
        let store = Store::in_memory();
        store.add_run(&run("test", 50.0), 20).unwrap();
        store.add_run(&run("drill", 40.0), 10).unwrap();
        let history = store.history().unwrap();
        assert_eq!(
            history
                .iter()
                .map(|typed| typed.kind.as_str())
                .collect::<Vec<_>>(),
            ["drill", "test"]
        );
        assert_eq!(history[1].detail, 60);
        assert_eq!(history[1].wpm, 50.0);
    }

    #[test]
    fn an_achievement_is_earned_once() {
        let store = Store::in_memory();
        assert!(store.earn("first-page", 5).unwrap());
        assert!(!store.earn("first-page", 9).unwrap());
        assert_eq!(
            store.achievements().unwrap(),
            vec![Earned {
                id: "first-page".into(),
                earned_at: 5
            }]
        );
    }
}
