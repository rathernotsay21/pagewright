//! Free classics: the bundled starter shelf, the catalog cache and links to a book's source.

use std::path::{Path, PathBuf};
use std::process::Command;

use rusqlite::{params, OptionalExtension};

use crate::files::FileError;
use crate::storage::{StorageError, Store};

/// Catalog answers older than this are dropped when anything new is cached.
const KEPT_MS: i64 = 30 * 24 * 60 * 60 * 1000;

/// Sites a book's source link may open: where the bundled and downloaded books come from.
const LINK_HOSTS: &[&str] = &[
    "www.gutenberg.org",
    "bitcoin.org",
    "nsf-gov-resources.nsf.gov",
];

impl Store {
    /// A cached catalog answer no older than `max_age_ms`.
    pub fn cached(
        &self,
        url: &str,
        max_age_ms: i64,
        now: i64,
    ) -> Result<Option<String>, StorageError> {
        let connection = self.connection()?;
        Ok(connection
            .query_row(
                "SELECT body FROM catalog_cache WHERE url = ?1 AND fetched_at >= ?2",
                params![url, now - max_age_ms],
                |row| row.get(0),
            )
            .optional()?)
    }

    pub fn cache(&self, url: &str, body: &str, now: i64) -> Result<(), StorageError> {
        let connection = self.connection()?;
        connection.execute(
            "DELETE FROM catalog_cache WHERE fetched_at < ?1",
            [now - KEPT_MS],
        )?;
        connection.execute(
            "INSERT INTO catalog_cache (url, body, fetched_at) VALUES (?1, ?2, ?3)
             ON CONFLICT (url) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at",
            params![url, body, now],
        )?;
        Ok(())
    }
}

/// The bundled file for a starter-shelf book, or its cover art (a JPEG). Names are plain (letters, digits and dashes,
/// then an extension), so nothing outside the classics folder can be named.
pub fn starter_path(folder: &Path, name: &str) -> Result<PathBuf, FileError> {
    let (stem, extension) = name.rsplit_once('.').ok_or(FileError::Missing)?;
    let plain = !stem.is_empty()
        && stem
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-');
    if !plain || !matches!(extension, "epub" | "txt" | "pdf" | "jpg") {
        return Err(FileError::Missing);
    }
    Ok(folder.join(name))
}

/// Whether a link may be opened: https on one of the source sites.
pub fn link_allowed(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("https://") else {
        return false;
    };
    let host = rest.split(['/', '?', '#']).next().unwrap_or_default();
    LINK_HOSTS.contains(&host)
}

/// Opens a source link in the default browser.
pub fn open_link(url: &str) -> Result<(), FileError> {
    if !link_allowed(url) {
        return Err(FileError::Failed("That link can't be opened.".into()));
    }
    let mut command = if cfg!(target_os = "macos") {
        Command::new("open")
    } else if cfg!(windows) {
        let mut command = Command::new("rundll32");
        command.arg("url.dll,FileProtocolHandler");
        command
    } else {
        Command::new("xdg-open")
    };
    command
        .arg(url)
        .spawn()
        .map_err(|error| FileError::Failed(error.to_string()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_catalog_answers_for_a_while() {
        let store = Store::in_memory();
        let url = "https://www.gutenberg.org/ebooks/search.opds/?query=alice";
        store.cache(url, "<feed/>", 1_000).unwrap();
        assert_eq!(
            store.cached(url, 500, 1_400).unwrap().as_deref(),
            Some("<feed/>")
        );
        assert_eq!(store.cached(url, 500, 1_600).unwrap(), None);
        store.cache(url, "<feed>new</feed>", 2_000).unwrap();
        assert_eq!(
            store.cached(url, 500, 2_100).unwrap().as_deref(),
            Some("<feed>new</feed>")
        );
        store
            .cache("https://www.gutenberg.org/other", "x", 2_000 + KEPT_MS + 1)
            .unwrap();
        assert_eq!(
            store
                .cached(url, i64::MAX / 2, 2_000 + KEPT_MS + 1)
                .unwrap(),
            None
        );
    }

    #[test]
    fn names_only_files_in_the_classics_folder() {
        let folder = Path::new("/app/classics");
        assert_eq!(
            starter_path(folder, "pride-and-prejudice.epub").unwrap(),
            folder.join("pride-and-prejudice.epub")
        );
        assert_eq!(
            starter_path(folder, "emma-cover.jpg").unwrap(),
            folder.join("emma-cover.jpg")
        );
        for name in [
            "../emma-cover.jpg",
            "emma.png",
            "../secret.epub",
            "a/b.epub",
            "Alice.epub",
            "alice.exe",
            ".epub",
            "alice",
        ] {
            assert!(starter_path(folder, name).is_err(), "{name}");
        }
    }

    #[test]
    fn opens_only_source_links() {
        assert!(link_allowed("https://www.gutenberg.org/ebooks/1342"));
        assert!(link_allowed("https://bitcoin.org/bitcoin.pdf"));
        for url in [
            "http://www.gutenberg.org/ebooks/1342",
            "https://www.gutenberg.org.evil.com/",
            "https://evil.com/?https://www.gutenberg.org/",
            "file:///etc/passwd",
            "https://user@www.gutenberg.org/",
        ] {
            assert!(!link_allowed(url), "{url}");
        }
    }
}
