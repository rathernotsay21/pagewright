"""Extracts each bundled classic's cover art into src-tauri/classics/<name>-cover.jpg.

The covers come from inside Project Gutenberg's own EPUBs, so they carry the same terms: scans of
public-domain first editions, or art the transcriber placed in the public domain. Books whose EPUB cover is only Gutenberg's generated placeholder are left out
(PLACEHOLDERS) and get Pagewright's own generated cover instead. So do books whose cover art may
still be under copyright outside the US (UNCLEARED): their cover is taken out of the EPUB as well,
which is the only change made to a bundled EPUB.

Run from the repository root after changing the shelf: python3 scripts/starter-covers.py
Needs Pillow.
"""

import io
import posixpath
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from PIL import Image

FOLDER = Path("src-tauri/classics")
# Twice the widest shelf card, so covers stay sharp on high-resolution screens.
BOX = (360, 540)
PLACEHOLDERS = {"the-federalist-papers", "the-gift-of-the-magi"}
# Gatsby's painter, Francis Cugat, died in 1981. The others are signed by artists who couldn't be
# identified, or (Dorian Gray) come from an edition that couldn't be.
UNCLEARED = {
    "meditations",
    "the-blue-castle",
    "the-enchanted-april",
    "the-great-gatsby",
    "the-picture-of-dorian-gray",
}


def cover_path(book: zipfile.ZipFile) -> str | None:
    container = ElementTree.fromstring(book.read("META-INF/container.xml"))
    opf = next(e.get("full-path") for e in container.iter() if e.tag.endswith("rootfile"))
    package = ElementTree.fromstring(book.read(opf))
    items = {e.get("id"): e for e in package.iter() if e.tag.endswith("item")}
    item = next((e for e in items.values() if "cover-image" in (e.get("properties") or "")), None)
    if item is None:
        meta = next(
            (e for e in package.iter() if e.tag.endswith("meta") and e.get("name") == "cover"), None
        )
        item = items.get(meta.get("content")) if meta is not None else None
    if item is None:
        return None
    return posixpath.normpath(posixpath.join(posixpath.dirname(opf), item.get("href")))


def remove_cover(epub: Path) -> None:
    """Rewrites an EPUB without its cover image and the page that shows it."""
    with zipfile.ZipFile(epub) as book:
        image = cover_path(book)
        if image is None:
            return
        entries = [(info, book.read(info)) for info in book.infolist()]
    name = posixpath.basename(image)
    # Every page also names the cover as its icon.
    icon = re.compile(rb'\s*<link href="' + re.escape(name.encode()) + rb'"[^>]*/>')
    entries = [
        (info, icon.sub(b"", data) if info.filename.endswith("html") else data)
        for info, data in entries
    ]
    pages = {
        posixpath.basename(info.filename)
        for info, data in entries
        if info.filename.endswith("html") and name.encode() in data
    }
    if pages != {"wrap0000.html"}:
        raise SystemExit(f"{epub.name}: the cover is also shown in {sorted(pages)}")
    with zipfile.ZipFile(epub, "w") as book:
        for info, data in entries:
            if posixpath.basename(info.filename) in {name, *pages}:
                continue
            if info.filename.endswith(".opf"):
                package = data.decode("utf-8")
                for gone in (
                    r'<meta name="cover"[^>]*/>',
                    r"<!--Image:[^>]*-->",
                    rf'<item href="{re.escape(name)}"[^>]*/>',
                    r'<item href="wrap0000\.html"[^>]*/>',
                    r'<itemref idref="coverpage-wrapper"[^>]*/>',
                    r'<reference type="cover"[^>]*/>',
                ):
                    package, count = re.subn(rf"\s*{gone}", "", package)
                    if count != 1:
                        raise SystemExit(f"{epub.name}: {count} matches for {gone}")
                data = package.encode("utf-8")
            book.writestr(info, data)
    print(f"{epub.name}: cover taken out")


def main() -> int:
    for old in FOLDER.glob("*-cover.jpg"):
        old.unlink()
    for epub in sorted(FOLDER.glob("*.epub")):
        if epub.stem in PLACEHOLDERS:
            continue
        if epub.stem in UNCLEARED:
            remove_cover(epub)
            continue
        with zipfile.ZipFile(epub) as book:
            path = cover_path(book)
            if path is None:
                continue
            image = Image.open(io.BytesIO(book.read(path))).convert("RGB")
        image.thumbnail(BOX, Image.Resampling.LANCZOS)
        out = FOLDER / f"{epub.stem}-cover.jpg"
        image.save(out, "JPEG", quality=82, optimize=True, progressive=True)
        print(f"{out.name}: {image.width}x{image.height}, {out.stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
