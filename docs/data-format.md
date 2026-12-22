# Your library file

Everything Pagewright keeps is in one [SQLite](https://sqlite.org) file, `library.sqlite3`. A backup is a copy of that file under another name, with the same tables. No part of either is encrypted or compressed, so any SQLite tool can read them, with or without Pagewright.

Read a backup rather than the live file, and treat it as read-only: Pagewright checks a backup when restoring it, but can't tell if numbers inside were changed by hand.

For example, every page you've finished, as a spreadsheet:

```sh
sqlite3 -readonly -header -csv Pagewright-backup-file "
  SELECT b.title, datetime(p.finished_at / 1000, 'unixepoch', 'localtime') AS finished,
         round(p.wpm, 1) AS wpm, round(p.accuracy * 100, 1) AS accuracy
  FROM pages_typed p JOIN books b ON b.id = p.book_id
  ORDER BY p.finished_at" > pages.csv
```

## Conventions

- `PRAGMA user_version` is the version of the layout, 6 now. Pagewright upgrades an older file when it opens or restores it, and refuses a newer one.
- Times ending in `_at` are milliseconds since 1970 (UTC). `active_ms` is time spent typing, without pauses.
- `accuracy` and `progress` run from 0 to 1.
- `start`, `end` and `resume_offset` count characters from the beginning of a chapter's `text`, as JavaScript counts them (UTF-16 code units).

## Tables

| Table           | What each row is                                                                                                                                                                                                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `books`         | A book: title, author, language, description, cover picture, where it came from, and where you are in it. `hash` is the SHA-256 of the file it was added from, or for pasted text you named, of the text's own SHA-256, title and author. A removed book keeps its row, with `removed_at` set, so its stats count |
| `chapters`      | A chapter's `text`, with a blank line between paragraphs. `position` is its order in the book, and `skipped` is 1 when it's left out of your progress                                                                                                                                                             |
| `pages_typed`   | A finished page: the stretch of the chapter it covered, keystrokes, mistakes, speed and accuracy                                                                                                                                                                                                                  |
| `page_drafts`   | A page left part-way, so it opens at the same letter. `state` is JSON for the typing screen                                                                                                                                                                                                                       |
| `runs`          | A finished typing test (`kind` is `test`) or weak-words drill (`drill`), and how many `seconds` it was set for                                                                                                                                                                                                    |
| `key_stats`     | Running totals for one key: attempts, misses, and time taken                                                                                                                                                                                                                                                      |
| `pair_stats`    | The same for two letters in a row                                                                                                                                                                                                                                                                                 |
| `word_stats`    | A word you've missed, how often, and when last                                                                                                                                                                                                                                                                    |
| `achievements`  | An achievement you've earned, and when                                                                                                                                                                                                                                                                            |
| `settings`      | A setting and its value, as JSON                                                                                                                                                                                                                                                                                  |
| `catalog_cache` | Project Gutenberg's answers to recent searches, kept so the same search doesn't ask twice. Safe to lose                                                                                                                                                                                                           |

The exact columns are in [`src-tauri/src/storage.rs`](../src-tauri/src/storage.rs), as the list of steps that builds the file. A step that has been released never changes; new versions only add steps.
