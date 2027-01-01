# Changelog

Pagewright follows semantic versioning.

## 1.0.0 (2027-01-01)

The first full release.

- The app is the same as 0.9.0, the release candidate. No new problems were reported in its week of everyday use.

## 0.9.0 (2026-12-25)

The release candidate for 1.0:

- The app is the same as 0.6.42. The new number says that everything planned for 1.0 is in.
- If a week of everyday use turns up no new problems, this becomes 1.0. If you find one, please report it at github.com/rathernotsay21/pagewright/issues.

## 0.6.42 (2026-12-24)

- Kindle books can be added, as MOBI or AZW3 (also `.azw`): with Add books, by dropping them on the window, from a library folder, or with Open With. They keep their chapters, cover and details.
- Books locked with Amazon's DRM still can't be read, and Pagewright says so when you add one. It also says when a file is in Amazon's newer KFX format, which it can't read either.

## 0.6.41 (2026-12-24)

- A new version shows in a card at the top of the Library, instead of a small note at the bottom. It is there each time you open Pagewright until you install it: it used to disappear if you quit before installing, until the next daily check.
- Later puts a new version off until the next day. Closing the note used to hide that version for good.
- After Not now, the Library asks about checking for new versions again in 30 days. It used to ask only once.
- Without a connection, the daily check tries again once an hour. It used to try over and over without a pause, which kept the processor busy.

## 0.6.40 (2026-12-23)

- A backup can be restored when the library file is damaged. Pagewright says so at the top of the window, and Settings › Your data › Restore puts the backup in its place. The damaged file is kept in the data folder as `library-damaged.sqlite3`. Restoring used to fail with "file is not a database".
- The tools from outside GitHub that build each release are fixed to exact versions, so a changed one can't slip into a release.

## 0.6.39 (2026-12-23)

Fixes from a check of the whole codebase:

- Saving a backup over Pagewright's own library file (`library.sqlite3` in the data folder) is refused. It used to go ahead, and could leave a library that wouldn't open the next time. Restoring from that file is refused too, since it isn't a backup.
- An EPUB whose contents list has a link with a stray "%" opens. It used to be called damaged.
- When Project Gutenberg answers a search with an error page, Free classics says so and asks again next time. It used to show no results for that search for a day.
- A message about something that went wrong goes away when you go to another section or open a book. It used to stay until you quit.

## 0.6.38 (2026-12-22)

Fixes from trying input methods, the Narrator screen reader and Windows 10:

- On Windows, pressing Alt, F10 or Shift+Alt (which switches keyboard languages) no longer freezes the page until the next key, or loses that key.
- UniKey, OpenKey and similar Vietnamese typing programs no longer cause false mistakes. They change a letter ("a" to "ă") by pressing Backspace themselves, and the plain letter used to count as a mistake.
- Chinese and Japanese punctuation can be typed with an input method: "。" and "，" used to count as mistakes where the book has them, or were skipped.
- The list of characters an input method offers opens under the line you're typing instead of over it, and the letters you've typed so far show above the line.
- When a page ends, screen readers read your speed, accuracy, time and mistakes, not only the button.

## 0.6.37 (2026-12-22)

- The note on Free classics is now just under the search box, where it shows before you download anything, and it's clearer for readers outside the US: some books may still be under copyright there, so check the laws where you live before downloading one, not only before sharing it.

## 0.6.36 (2026-12-22)

- Five titles no longer come with Pagewright, because they are, or may be, still under copyright in countries outside the US: _A Room with a View_, _The Art of War_, _Peter Pan_, _Grimms' Fairy Tales_ and Einstein's _Relativity_. If you already added one, it stays in your library with its progress.
- _The Great Gatsby_, _The Picture of Dorian Gray_, _The Enchanted April_, _The Blue Castle_ and _Meditations_ now come with Pagewright's own covers, because the artwork on the old ones may be protected too. The starter shelf has 26 books and four papers.

## 0.6.35 (2026-12-22)

- Pagewright is packaged for the Microsoft Store, where it's called Pagewright Typing because the short name was taken. The Store signs that copy, so Windows doesn't warn about it, and keeps it up to date, so it has no update check of its own. It keeps a library of its own: the README says how to bring yours over.
- What Pagewright keeps, and when it goes online, is written down in PRIVACY.md.

## 0.6.34 (2026-12-22)

- A book's page stays inside the window when a chapter has a very long name, as in A Room with a View and A Christmas Carol. The name is cut short with an ellipsis; it used to push the page counts and the Skip buttons off the right edge.
- Project Gutenberg's notes about its other editions of a book ("There are several editions of this ebook…") are no longer listed as a chapter. Books already on your shelf still list the note, skipped as before.

## 0.6.33 (2026-12-22)

- Pagewright is packaged for the Ubuntu store (the Snap Store). The store keeps that copy up to date, so it has no update check of its own. Books on a USB stick or another drive need a permission first: the README has the command.
- Show file in folder works on more Linux desktops: where the file manager can't be asked directly, Pagewright asks the desktop to do it.

## 0.6.32 (2026-12-22)

- Pagewright runs on Windows 10 and 11. The setup program installs it for your account without asking for an administrator, offers it in Open With for EPUB, PDF and TXT files without making it their default app, and new versions install themselves as on the Mac and Linux. It isn't signed yet, so Windows warns about it the first time: the README says what to click.
- Each release is installed, opened and uninstalled on Windows before it's published.

## 0.6.31 (2026-12-22)

- Any text can be a book now: copy an article, a poem or your own notes and paste it on the Library with Ctrl+V (⌘V on a Mac), or click Paste text. A window that looks like the page shows the text, asks for a title and author, and counts its pages. Add it to the library, or start typing right away. Without a title it's named after its first words.
- A poem, song or list in a TXT file, or pasted, keeps its line breaks even when its lines are all about as long as each other. They used to run together into one paragraph.

## 0.6.30 (2026-12-22)

- On the Mac, the installer's window shows what to do: drag Pagewright into Applications, then the three steps for opening it the first time, since macOS can't verify it yet.
- The Mac app's smallest icon, as Finder shows it in title bars and lists on a non-Retina screen, was coloured noise. It's the book again.

## 0.6.29 (2026-12-22)

- Project Gutenberg books import better, checked with 30 of them, from Pride and Prejudice to Don Quixote. When Gutenberg cuts a long book into files, the end of a chapter no longer turns into a section of its own under the next chapter's name. Picture placeholders are gone (The Count of Monte Cristo had you type "20009m" and the like more than 400 times), short poems keep their own section, a heading by itself no longer makes a one-line page, and more kinds of contents lists are skipped.
- Books already on your shelf keep the text they have. To get the better version of one, remove it, quit and reopen Pagewright, and add it again; if its chapters changed, its progress starts over.
- While a page is paused, the keyboard can't get stuck in the text anymore. Tabbing into it, or clicking it, used to leave Tab and Esc doing nothing.
- On Linux, the Orca screen reader now reads Settings and the other dialogs, which were silent before, and says when covers, chapters and other groups are a list, and how long it is.
- What's in the library file and its backups is documented in docs/data-format.md, for anyone who wants to read their own data with another program.
- Each release is now also tried on Ubuntu 26.04, Fedora 44 and Fedora 45 before it's published.

## 0.6.28 (2026-12-21)

- Restoring a backup made on another computer no longer brings along library folders this computer doesn't have, which Pagewright then said it couldn't open every time it started. Folders you already used here stay, even on a drive that isn't plugged in.
- Each release now opens the Mac app on a Mac before it's published, as it already did for Linux, so a version that doesn't open can't go out.
- Importing and memory are measured too, in docs/speed.md. A 3 MB book imports in well under a second.

## 0.6.27 (2026-12-21)

- A big library opens quickly. With 300 books, the Library used to wait for every cover before it showed (about 1.3 s on Linux); now it waits only for the first screen's covers and reads the rest behind them (about 0.65 s). Switching back to the Library is quicker too.
- Speed targets for launch, switching sections, opening books, turning pages and typing, with the numbers measured, are in docs/speed.md. Speed tests now fail when a target slips.
- Under the hood: the Stats screen and the app's main file are split into smaller parts. Nothing should look or work differently.

## 0.6.26 (2026-12-21)

- Accessibility. Every screen has a heading for screen readers, opening a book moves focus to its title, and Back returns it to the book's cover. Closing Settings or another dialog opened from the menu returns focus to the menu button.
- Stats reads better aloud: achievements say whether they're earned, personal bests read as "61 wpm", and the keyboard of weak spots names the keys you miss most, which before only showed when pointing at a key.
- With the system's Increase contrast setting on, the top bar no longer fades while you type, so your speed stays readable.
- Screen tests now check every screen, in each theme and in dark mode, against the WCAG 2.2 AA rules axe can test.

## 0.6.25 (2026-12-21)

- Automatic updates. The Library asks once whether Pagewright may check for new versions; it's off until you say yes. With it on, Pagewright asks GitHub once a day, and nothing else is sent.
- When a new version is out, a note at the bottom offers it (never while you type). Install… shows what changed, then downloads it, checks its signature, installs it and restarts. On Linux, your computer asks for your password first.
- Settings has an Updates section with the switch, and Check now beside Done.
- 0.6.25 itself installs by hand, like the versions before it. Later versions can install themselves.

## 0.6.24 (2026-12-21)

- New Settings window (menu: Settings…, Ctrl+, or ⌘, on a Mac). It gathers library folders, the starter shelf and dark mode in one place, along with your data.
- Back up your library to a file, and restore one later. Restoring asks first, keeps a copy of the library it replaces, and offers Undo; Settings can switch back to that copy later too. Settings remembers your latest backup through a restore.
- Show data folder opens the folder where Pagewright keeps its file.
- Reset statistics starts the practice calendar, streak, personal bests, weak spots and achievements over. Books and your place in each stay.

## 0.6.23 (2026-12-21)

- Under the hood: Svelte 5.63, with the parts of the interface it now calls outdated rewritten. Nothing should look or work differently.

## 0.6.22 (2026-12-21)

- Removing a book now really removes it: the next time Pagewright starts, the book's text, cover and half-typed pages are deleted from its data file and overwritten, not just hidden. Pages you typed from it still count in your stats, and adding the same file again brings the book back with its progress.
- Linux: the release check now also installs Pagewright on Ubuntu 22.04, which the release notes list.

## 0.6.21 (2026-12-20)

- Cover art no longer flashes. Free classics reads its covers once at launch, so the tab opens with them in place instead of showing made-up covers, then blank cards, then the art. A cover still on its way shows a plain card and fades in.
- At launch the Library shows all at once, covers and Continue card included, instead of filling in and then jumping down.

## 0.6.20 (2026-12-20)

- Linux: the mouse wheel scrolls again. 0.6.19's drawing change now takes effect at launch, which keeps the resize fix without stopping the wheel.

## 0.6.19 (2026-12-20)

- Linux: making the window shorter no longer leaves a band sliding under the title bar. The page is drawn without the GPU, so every frame stays in step.

## 0.6.18 (2026-12-20)

- Linux: while the window is resized, the strip the system shows before the page repaints now matches the page's color.

## 0.6.17 (2026-12-20)

- A new look: the section bar has icon tabs with a tile that glides to the chosen one, and the library, book pages, classics, tests and stats wear Terracotta on paper, with matching colors in the Stats calendar, keyboard and charts.
- Paper is now the default typing theme.
- Dark mode, in the menu (View › Dark Mode on a Mac), turns the app Terracotta dark and the typing theme Ink, and back to Paper when turned off.

## 0.6.16 (2026-12-20)

- Typing with an input method (Vietnamese Telex or VNI, Korean, Chinese pinyin, Japanese) lights each letter as it's typed, instead of waiting for Space to commit the word. Letters still being composed are underlined; a wrong one shows at once; a Chinese input method's passing guesses aren't marked as mistakes; pinyin or kana that can't be matched to the page yet shows beside the caret.
- Linux: the input method's composing text now reaches the page (Tauri's webview had turned it off).
- Speed and key timings count from the first key of a composed word, not from when it was committed.

## 0.6.15 (2026-12-20)

The first release with installers attached on GitHub, for every change in the test builds below.

- New: a Fedora installer (`.rpm`), alongside the Mac `.dmg` and the Debian, Ubuntu and Pop!\_OS `.deb`.
- The Library folders dialog keeps long folder paths inside its edges.

## Earlier test builds

### 0.6.14: Centered totals, plainer achievement wording (test build)

- The totals under the practice calendar are centered, without the "All time" label.
- Achievement descriptions are reworded to read more plainly, such as "Hit your daily goal seven days running" and "Complete a drill of the words you miss most."

### 0.6.13: Totals join the practice calendar (test build)

- Words typed, Pages, Books finished and Time practiced now sit at the bottom of the practice calendar card, under "All time", instead of in a card of their own.

### 0.6.12: Stats page order and a tidier Weak spots card (test build)

- The practice calendar is now at the top of Stats, and Weak spots comes right after Achievements.
- Most-missed words has its own card next to Daily goal and Streak, in place of the Level card. Each word shows how many times you missed it; click one to practice it, or use "Practice weak words" for the one-minute drill.
- Weak spots is laid out evenly: the keyboard on the left, and the slowest letter pairs on the right with a bar for how slow each one is.

### 0.6.11: A clearer Stats page (test build)

- Achievements now sit near the top, above the speed chart, as a compact grid with a count of how many you've earned. Achievements you haven't earned yet show how close you are, such as "13 of 30 days" or "Best 97% of 98%".
- Speed and accuracy share one chart with two tabs. Each tab shows your 7-day average and how much it has moved over the 90 days, so both numbers are visible without switching.
- Pointing at a chart (or using the arrow keys on it) shows a line at that day with its numbers, instead of needing to land exactly on a dot.
- The Streak card shows the last 7 days as dots, so you can see which days met your goal.
- Each section sits in its own card. The practice calendar says how many days you typed in the past year, and "Practice weak words" moved to the top of the Weak spots card.

### Testing

- The screen tests run against a ready-built development copy of the app (`vite preview`) instead of the dev server, whose first-load compiling pushed some tests past their time limit in CI.

### 0.6.10: Per-book themes, Alice on first launch, self-closing Added panel (test build)

- Themes now color only the typing screen. The library, book pages, Recent, Free classics and Stats always stay in Ink.
- Each book remembers its own theme and font: choose Terminal while typing one book and it stays Terminal, while other books keep the default. The sample page, typing tests and drills use the default theme and font.
- A first launch puts Alice’s Adventures in Wonderland on the shelf, so there is a book to open right away. It happens once; a removed Alice doesn't come back.
- After books are added, the "Added 1 book" panel closes on its own after 4 seconds; Done still closes it at once. It stays open while the pointer is over it, and waits for Done when some files couldn't be added, so the reasons can be read.

### 0.6.9: Shorter About box (test build)

- About Pagewright shows only the version and a one-line description. The font and free-classics credits moved to CREDITS.md in the repository.

### 0.6.8: Recent lists each book once (test build)

- Recent shows one row per book, newest first, with the stats of its latest page and how much of the book is typed. A page only just opened no longer blanks the numbers; the latest page with enough typing to measure is shown instead.

### 0.6.7: Every theme picks a font (test build)

- Choosing Ink, Paper, Sepia or Slate now sets the Font menu to Instrument Sans, as Terminal sets it to JetBrains Mono. You can still change the font afterwards.

### 0.6.6: Themes in the main settings list (test build)

- The five themes now sit right under Caret in the typing settings, with no Themes sub-menu to open. The "Look" heading at the top of the panel is gone.
- Choosing Terminal now sets the Font menu to JetBrains Mono instead of overriding it, so you can pick another font and keep Terminal's colors.

### 0.6.5: Themes (test build)

- Typing settings have a Themes menu with five themes: Ink (the dark default), Paper, Sepia, Slate (soft blue-gray) and Terminal (green on black, typed in JetBrains Mono). Choosing Ink brings back the default.
- The app now starts in Ink and keeps the theme you choose, instead of following the system's light or dark mode.

### 0.6.4: Simpler typing settings (test build)

- The typing settings show only font, text size, page length and caret at first. Everything else (smooth caret, live stats, how mistakes show, and the typing rules) is under Advanced, one click away.

### 0.6.3: Typing settings close on a click away (test build)

- While typing, clicking anywhere outside the typing settings panel closes it, as the menu does in the library.

### 0.6.2: Cover art on the starter shelf (test build)

- The starter shelf shows each classic's cover art: the first-edition covers and illustrations from Project Gutenberg's editions, also kept when you add the book. _The Gift of the Magi_ and four of the papers, whose Gutenberg covers are only a placeholder or missing, get Pagewright's generated cover.

### 0.6.1: New app icon (test build)

- New app icon: an open book with a typing cursor, on a navy tile. The Mac version follows Apple's icon grid; Linux gets every standard size from 16 to 512 pixels, so menus and docks stay sharp.
- The icon's source files live in `design/icons/`.

### 0.6.0: Free classics (test build)

- Free classics (Ctrl+3, ⌘3 on a Mac) has a starter shelf of 30 classics and five papers that come with Pagewright: add any of them in one click, no connection needed. Hide the shelf if you don't want it.
- Papers: the Bitcoin white paper, Vannevar Bush's _Science, the Endless Frontier_, Darwin and Wallace's 1858 paper, Einstein's _Relativity_ and _The Federalist Papers_.
- Search Project Gutenberg's 75,000 free books by title or author, in any of 11 languages, with covers. Click Add to download a book into your library; books already on your shelf show Open instead.
- Results come 25 at a time; scrolling to the end loads the next 25. Searches are remembered for a day, so repeating one costs nothing.
- Book info names where a free book came from, with a link to its page.
- Project Gutenberg's license text, transcriber's notes and title pages are left out of the typing text of any Gutenberg book, including ones you add yourself, and a part's name on a page of its own is typed with the chapter after it.
- A big symbol in a PDF's formula is no longer taken for a chapter heading.
- About lists where the free classics come from.

### 0.5.1: Shorter pages (test build)

- Pages are shorter, so the page arrows show without scrolling: standard is about 900 characters (was 1,400), short about 500 (was 800) and long about 1,600 (was 2,500).
- Finished pages and your place in each book are kept. A page you had part-typed starts fresh, because its edges moved.

### 0.5.0: Stats and motivation (test build)

- A Stats section (Ctrl+5, ⌘5 on a Mac): words typed, pages, tests, time practiced, current and best streak, and your level.
- Speed and accuracy charts for the last 90 days, with a 7-day average line, and a year calendar of the days you practiced.
- Personal bests overall, per test length and per book.
- Weak spots: a keyboard colored by how often each key is missed, the slowest letter pairs and the most-missed words. Practice weak words builds a one-minute drill from those words and words in your own books.
- A daily goal (one page unless you change it) keeps the streak going. Days follow your computer's clock.
- Ten achievements with their own badges. Each is announced once, in a small note in the corner, never while you're typing a page.
- Typing test: 30 seconds, 1, 2 or 5 minutes on a random passage from your books, with the same results card and a history chart for each length.
- Click a missed word on any results card to practice it.

### 0.4.1: Book menu (test build)

- Right-click a book (or press the menu key or Shift+F10 on it) for its own menu: Continue or Start typing, Reset progress (asks first), Show file in folder, Change cover and Remove from library.
- The webview's own right-click menu (Save image as, Reload and so on) is turned off across the app. The search box keeps cut, copy and paste.
- Change cover takes a JPEG, PNG, GIF or WebP picture, up to 20 MB, and stores it with the book.

### 0.4.0: Books and progress (test build)

- Each book has its own page: cover, author, average speed and accuracy, chapters and pages done, a progress bar and the description.
- Chapters list their pages and how many are typed. Click a chapter to start at its first untyped page, or open its grid of page squares to jump to any page.
- Skip any chapter, or include one that was skipped (such as front matter).
- Continue, Reset progress (asks first) and Book info (the file and when it was added).
- Progress is saved as you type: every letter is kept, so a page you leave reopens at the exact letter, even after quitting. Finished pages survive changing the page length.
- The library shows a progress line on each cover and a Continue strip for the book you opened last.
- Recent lists the pages you've typed, by day, including pages still in progress.
- Text size moves into the typing settings; the Linux menu keeps only what applies to the library.
- The results card compares each page with your average for the book.
- Chapter headings are now typed as the start of each chapter, including in books added with 0.3.0.

### 0.3.0: Import and library (test build)

- Add EPUB, PDF and TXT books with Add books (Ctrl+O, ⌘O on a Mac), by dropping them on the window, or with Open With from the file manager.
- Books appear on a shelf of covers; books without a cover get a typographic one.
- Find books by title or author (Ctrl+F, ⌘F on a Mac).
- Remove a book with the × on its cover, or Delete; Undo brings it back.
- Library folders: new books in them are added each time Pagewright starts.
- Adding a book that is already on the shelf opens it instead of making a copy.
- Click a book to type it from the first page. Page length (short, standard or long) is in the typing settings.
- Books with DRM, scanned PDFs and files that aren't books get a plain explanation.

### 0.2.1: Backspace fix (test build)

- Backspace now works in the Linux app; Ctrl+Backspace (Option+Backspace on a Mac) deletes the word.

### 0.2.0: Typing (test build)

- Type a sample page: the opening of Alice's Adventures in Wonderland.
- Three ways to handle mistakes: move on, fix each word, or stop until right.
- Caret styles (line, block, underline or none), with smooth movement.
- Live speed and accuracy, updated per word, line or page, or hidden.
- The clock pauses when you stop typing; Escape pauses on purpose.
- A results card for each page: speed, accuracy, time, mistakes and missed words.
- OpenDyslexic as a reading font.
- Settings for accents, capitals, punctuation and the new-paragraph key.

### 0.1.0: Foundations (test build)

- The Pagewright window on Mac and Pop!_OS, with a toolbar for Library, Recent, Free classics and Typing test.
- The Mac menu bar, and a menu button with the same commands on Pop!_OS.
- Paper, Sepia and Ink themes that follow the system's light or dark setting.
- Settings saved on your computer and kept between launches.
- Keyboard shortcuts, listed under Help or in the menu.
