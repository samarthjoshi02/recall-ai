import re
from dataclasses import dataclass
from typing import List, Optional, Tuple
import fitz  # PyMuPDF


@dataclass
class ExtractedPage:
    page_number: int
    text: str


@dataclass
class DetectedChapter:
    chapter_number: int
    title: str
    start_page: int
    end_page: int
    content_text: str


@dataclass
class ExtractedChunk:
    chunk_index: int
    page_number: int
    chapter_number: int
    content: str
    token_estimate: int


@dataclass
class ExtractedPDF:
    title: str
    author: str
    total_pages: int
    pages: List[ExtractedPage]
    chapters: List[DetectedChapter]
    chunks: List[ExtractedChunk]


CHAPTER_HEADING_RE = re.compile(
    r"^(?:chapter|ch\.?|section|unit|part)\s+(?:\d+|[ivxlcdm]+)\b[:.\-\s]*(.*)$",
    re.IGNORECASE,
)


def extract_pdf_content(pdf_bytes: bytes, fallback_title: str = "Untitled Book") -> ExtractedPDF:
    """Extract pages, detect chapters, and build overlapping page-grounded chunks via PyMuPDF."""
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError(f"Invalid or corrupted PDF file: {exc}") from exc

    if doc.page_count == 0:
        raise ValueError("Uploaded PDF has 0 pages.")

    metadata = doc.metadata or {}
    title = (metadata.get("title") or "").strip() or fallback_title
    author = (metadata.get("author") or "").strip() or "Unknown Author"

    pages: List[ExtractedPage] = []
    for idx in range(doc.page_count):
        page = doc.load_page(idx)
        raw_text = page.get_text("text") or ""
        clean_text = re.sub(r"\n{3,}", "\n\n", raw_text).strip()
        pages.append(ExtractedPage(page_number=idx + 1, text=clean_text))

    if not any(p.text for p in pages):
        raise ValueError("No extractable text found in PDF (scanned image-only PDFs are not supported yet).")

    toc = doc.get_toc(simple=True) or []
    chapters = _detect_chapters(pages, toc)
    chunks = _build_chunks(pages, chapters)
    total_pages = doc.page_count
    doc.close()

    return ExtractedPDF(
        title=title,
        author=author,
        total_pages=total_pages,
        pages=pages,
        chapters=chapters,
        chunks=chunks,
    )


def _detect_chapters(pages: List[ExtractedPage], toc: list) -> List[DetectedChapter]:
    total_pages = len(pages)
    boundaries: List[Tuple[int, str]] = []

    # 1. Try PDF Table of Contents (top-level entries)
    top_toc = [item for item in toc if len(item) >= 3 and item[0] == 1 and 1 <= item[2] <= total_pages]
    if len(top_toc) >= 2:
        seen_pages = set()
        for _, ch_title, start_pg in top_toc:
            if start_pg not in seen_pages:
                seen_pages.add(start_pg)
                boundaries.append((start_pg, ch_title.strip()[:120] or f"Chapter {len(boundaries)+1}"))

    # 2. Fallback: scan top lines of each page for chapter headings
    if len(boundaries) < 2:
        boundaries = []
        for page in pages:
            lines = [ln.strip() for ln in page.text.splitlines()[:8] if ln.strip()]
            for line in lines:
                if len(line) <= 90 and CHAPTER_HEADING_RE.match(line):
                    boundaries.append((page.page_number, line))
                    break

    # 3. Fallback: group into 10-page sections if no chapter headings detected
    if not boundaries:
        step = max(5, min(12, total_pages))
        for start in range(1, total_pages + 1, step):
            end = min(total_pages, start + step - 1)
            idx = len(boundaries) + 1
            boundaries.append((start, f"Section {idx} (Pages {start}-{end})"))

    boundaries.sort(key=lambda b: b[0])
    chapters: List[DetectedChapter] = []
    for i, (start_pg, ch_title) in enumerate(boundaries):
        end_pg = boundaries[i + 1][0] - 1 if i + 1 < len(boundaries) else total_pages
        if end_pg < start_pg:
            end_pg = start_pg
        ch_text = "\n\n".join(
            f"[Page {p.page_number}]\n{p.text}"
            for p in pages[start_pg - 1 : end_pg]
            if p.text
        )
        chapters.append(
            DetectedChapter(
                chapter_number=i + 1,
                title=ch_title,
                start_page=start_pg,
                end_page=end_pg,
                content_text=ch_text,
            )
        )
    return chapters


def _build_chunks(
    pages: List[ExtractedPage],
    chapters: List[DetectedChapter],
    chunk_size: int = 1100,
    overlap: int = 180,
) -> List[ExtractedChunk]:
    chunks: List[ExtractedChunk] = []
    chunk_idx = 0

    def find_chapter_num(page_num: int) -> int:
        for ch in chapters:
            if ch.start_page <= page_num <= ch.end_page:
                return ch.chapter_number
        return 1

    for page in pages:
        text = page.text
        if not text:
            continue
        ch_num = find_chapter_num(page.page_number)
        start = 0
        while start < len(text):
            end = min(len(text), start + chunk_size)
            if end < len(text):
                space_idx = text.rfind(" ", start + chunk_size // 2, end)
                if space_idx > start:
                    end = space_idx
            piece = text[start:end].strip()
            if len(piece) >= 40:
                chunks.append(
                    ExtractedChunk(
                        chunk_index=chunk_idx,
                        page_number=page.page_number,
                        chapter_number=ch_num,
                        content=piece,
                        token_estimate=max(1, len(piece) // 4),
                    )
                )
                chunk_idx += 1
            if end >= len(text):
                break
            start = max(end - overlap, start + 1)

    return chunks
