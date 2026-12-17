"""Extracts each bundled classic's cover art into src-tauri/classics/<name>-cover.jpg.

The covers come from inside Project Gutenberg's own EPUBs, which are bundled unchanged, so they
carry the same terms: scans of public-domain first editions, or art the transcriber placed in the
public domain. Books whose EPUB cover is only Gutenberg's generated placeholder are left out
(PLACEHOLDERS) and get Pagewright's own generated cover instead.

Run from the repository root after changing the shelf: python3 scripts/starter-covers.py
Needs Pillow.
"""

import io
import posixpath
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from PIL import Image

FOLDER = Path("src-tauri/classics")
# Twice the widest shelf card, so covers stay sharp on high-resolution screens.
BOX = (360, 540)
PLACEHOLDERS = {"the-federalist-papers", "the-gift-of-the-magi"}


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


def main() -> int:
    for old in FOLDER.glob("*-cover.jpg"):
        old.unlink()
    for epub in sorted(FOLDER.glob("*.epub")):
        if epub.stem in PLACEHOLDERS:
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
