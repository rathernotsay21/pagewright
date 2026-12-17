"""Builds the PDF fixtures from alice-gutenberg.txt (public domain).

Run with reportlab and Pillow installed:  python make-pdfs.py
The PDFs are committed; this script records how they were made.
"""
import io
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

HERE = Path(__file__).parent
FONT, BOLD = 'Times-Roman', 'Times-Bold'


def chapters():
    text = (HERE / 'alice-gutenberg.txt').read_text().replace('\r\n', '\n')
    body = text.split('*** START OF THIS PROJECT GUTENBERG EBOOK')[1].split('*** END OF')[0]
    parts = re.split(r'\n(CHAPTER [IVX]+\. .+)\n', body)
    found = []
    for heading, chunk in zip(parts[1::2], parts[2::2]):
        paragraphs = [' '.join(p.split()) for p in chunk.split('\n\n') if p.strip()]
        found.append((heading, paragraphs))
    return found


def wrap(text, width, size, hyphenate):
    """Greedy line breaking; long words that don't fit are hyphenated, as typesetters do."""
    lines, line = [], ''
    for word in text.split(' '):
        candidate = f'{line} {word}'.strip()
        if stringWidth(candidate, FONT, size) <= width:
            line = candidate
            continue
        if hyphenate and len(word) >= 8 and word.isalpha():
            for cut in range(len(word) - 3, 3, -1):
                head = f'{line} {word[:cut]}-'.strip()
                if stringWidth(head, FONT, size) <= width:
                    lines.append(head)
                    line = word[cut:]
                    break
            else:
                lines.append(line)
                line = word
        else:
            lines.append(line)
            line = word
    lines.append(line)
    return lines


def single_column():
    path = HERE / 'alice-two-chapters.pdf'
    pdf = canvas.Canvas(str(path), pagesize=letter)
    pdf.setTitle("Alice's Adventures in Wonderland")
    pdf.setAuthor('Lewis Carroll')
    width, height = letter
    left, right, top, bottom, size, leading = 72, width - 72, height - 90, 80, 12, 15
    page = 1
    y = top

    def furniture():
        pdf.setFont(FONT, 9)
        pdf.drawCentredString(width / 2, height - 50, "ALICE'S ADVENTURES IN WONDERLAND")
        pdf.drawCentredString(width / 2, 45, str(page))

    def new_page():
        nonlocal page, y
        pdf.showPage()
        page += 1
        y = top
        furniture()

    furniture()
    for number, (heading, paragraphs) in enumerate(chapters()[:2]):
        if number:
            new_page()
        key = f'ch{number}'
        pdf.bookmarkPage(key)
        pdf.addOutlineEntry(heading, key, level=0)
        pdf.setFont(BOLD, 16)
        pdf.drawString(left, y, heading)
        y -= 36
        for paragraph in paragraphs:
            for index, line in enumerate(wrap(paragraph, right - left - 18, size, True)):
                if y < bottom:
                    new_page()
                pdf.setFont(FONT, size)
                pdf.drawString(left + (18 if index == 0 else 0), y, line)
                y -= leading
    pdf.save()


def two_column():
    path = HERE / 'two-column.pdf'
    pdf = canvas.Canvas(str(path), pagesize=letter)
    width, height = letter
    gutter, margin, size, leading = 24, 54, 10, 12.5
    column = (width - 2 * margin - gutter) / 2
    columns = [margin, margin + column + gutter]
    top, bottom = height - 72, 60
    col, y = 0, top
    for heading, paragraphs in chapters()[2:4]:
        if y < top - 60:
            y -= 18
        pdf.setFont(BOLD, 13)
        if y < bottom + 40:
            col, y = col + 1, top
        if col == 2:
            pdf.showPage()
            col, y = 0, top
        pdf.drawString(columns[col], y, heading)
        y -= 24
        for paragraph in paragraphs:
            for line in wrap(paragraph, column, size, False):
                if y < bottom:
                    col, y = col + 1, top
                    if col == 2:
                        pdf.showPage()
                        col = 0
                pdf.setFont(FONT, size)
                pdf.drawString(columns[col], y, line)
                y -= leading
            y -= 6
    pdf.save()


def scanned():
    """Pages that are only pictures of text, as a scanner makes them."""
    path = HERE / 'scanned.pdf'
    pdf = canvas.Canvas(str(path), pagesize=letter)
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', 22)
    _, paragraphs = chapters()[0]
    for page in range(3):
        image = Image.new('L', (850, 1100), 255)
        draw = ImageDraw.Draw(image)
        y = 80
        for paragraph in paragraphs[page * 3 : page * 3 + 3]:
            for line in wrap(paragraph, 470, 12, False):
                draw.text((80, y), line, fill=0, font=font)
                y += 30
            y += 20
        buffer = io.BytesIO()
        image.save(buffer, format='PNG')
        pdf.drawImage(ImageReader(io.BytesIO(buffer.getvalue())), 0, 0, *letter)
        pdf.showPage()
    pdf.save()


single_column()
two_column()
scanned()
