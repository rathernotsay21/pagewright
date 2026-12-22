# Speed

How fast Pagewright should feel, and how to check it.

## Targets

Measured on the Linux app (WebKitGTK), with a big library: 300 books with covers, one of about
1,300 pages, and three years of practice.

| What                                       | Target         | 0.6.26   | 0.6.27   |
| ------------------------------------------ | -------------- | -------- | -------- |
| Launch to the Library, covers in place     | under 1 s      | 1.3 s    | 0.65 s   |
| Switching to the Library                   | under 0.2 s    | 0.25 s   | 0.1 s    |
| Switching to Stats                         | under 0.2 s    | 0.1 s    | 0.1 s    |
| Opening a book's page, or its page to type | under 0.2 s    | 0.13 s   | 0.13 s   |
| Turning a page                             | under 0.1 s    | 0.07 s   | 0.07 s   |
| A letter typed showing on screen           | the next frame | 16–40 ms | 16–40 ms |

With one book, launch takes about 0.4 s.

What changed in 0.6.27: the Library reads the covers of its first screen (48 books) before it
shows and the rest behind it, four at a time, instead of all of them first. It draws its cards
a screen at a time, after each paint, instead of all 300 at once.

## Importing and memory

Measured on 0.6.27 (Linux, under Xvfb), with 200 books in the library.

| What                                                  | Target       | Measured |
| ----------------------------------------------------- | ------------ | -------- |
| Importing a 3 MB EPUB that's all text (7M characters) | under 2 s    | 0.63 s   |
| Importing a 3 MB EPUB with pictures (1.8M characters) | under 2 s    | 0.41 s   |
| Importing _Little Women_                              | under 2 s    | 0.20 s   |
| Memory, Library open, all of the app's processes      | under 250 MB | 470 MB   |
| The same with one book                                |              | 266 MB   |

Memory misses its target. The app is three processes (its own and two of WebKitGTK's), and with
one book in the library they already use 266 MB, so the target can't be met on WebKitGTK. The
other 200 MB come from the cards and covers. Covers shrunk to 400 pixels wide would save about
50 MB, not enough to reach the target, and would add work at launch, so covers stay as they are. Memory is the
processes' proportional share (`Pss` in `/proc/<pid>/smaps`), 12 seconds after launch. Under
Xvfb it includes the software drawing libraries, so a computer with a graphics card may use less.

## Speed tests

`tests/speed/speed.spec.ts` times the same steps in Chromium on the browser preview, with
`?shelf=300&practice=years`, after the screen tests, one at a time. Each step has a budget well
above what a laptop measures, so only a real slowdown fails it:

```sh
npm run test:screens                                     # screens, then speed
npx playwright test --project speed --no-deps --trace off # speed alone
```

Each test records its timings as `speed` annotations, which the JSON and HTML reports show.

## Measuring the real app

Chromium is faster than WebKitGTK, so check changes that matter in the real app too. Under
Xvfb (`Xvfb :99 -screen 0 1400x900x24`, with openbox and a session D-Bus):

1. Build it: `npx tauri build --no-bundle`.
2. Fill a data folder (`~/.local/share/io.github.rathernotsay21.pagewright/library.sqlite3`)
   with a big library: copy one book with a cover 300 times into `books` and `chapters`, and
   add three years of `pages_typed` and `runs`.
3. Record the screen with `ffmpeg -f x11grab -framerate 60 -use_wallclock_as_timestamps 1
-i :99 -vf showinfo`, launch the app or press a key with `xdotool`, and find the first and
   last frames that change.
