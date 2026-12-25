import re
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from app.core.auth import CurrentUser, get_current_user
from app.core.config import get_settings
from app.core.logging import logger
from app.core.supabase import get_supabase_admin
from app.schemas.models import BookmarkCreate, ReadingProgressUpdate
from app.services.gamification_service import award_xp_and_update_streak
from app.services.pdf_service import extract_pdf_content
from app.services.sarvam_service import sarvam_service

router = APIRouter(prefix="/books", tags=["Books"])

COVER_PALETTE = ["#7657E8", "#FFAD65", "#56B493", "#E86A92", "#4B83F2", "#8A63D2"]


@router.get("")
async def list_books(
    q: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    user: CurrentUser = Depends(get_current_user),
):
    supabase = get_supabase_admin()
    query = (
        supabase.table("books")
        .select("*")
        .eq("user_id", user.id)
        .order("last_read_at", desc=True, nullsfirst=False)
        .order("created_at", desc=True)
    )
    if status_filter:
        query = query.eq("processing_status", status_filter)
    resp = query.execute()
    books = resp.data or []
    if q:
        needle = q.strip().lower()
        books = [
            b
            for b in books
            if needle in (b.get("title") or "").lower()
            or needle in (b.get("author") or "").lower()
            or any(needle in t.lower() for t in (b.get("tags") or []))
        ]
    return {"books": books}


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_book(
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    author: Optional[str] = Form(default=None),
    language: str = Form(default="en-IN"),
    user: CurrentUser = Depends(get_current_user),
):
    settings = get_settings()
    filename = file.filename or "book.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only PDF files are supported.")

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(pdf_bytes) > settings.max_pdf_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"PDF exceeds maximum allowed size of {settings.MAX_PDF_SIZE_MB} MB.",
        )
    if not pdf_bytes.lstrip().startswith(b"%PDF"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid PDF file header.")

    fallback_title = re.sub(r"\.pdf$", "", filename, flags=re.IGNORECASE).replace("_", " ").strip()
    try:
        extracted = extract_pdf_content(pdf_bytes, fallback_title=fallback_title or "Untitled Book")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    book_id = str(uuid.uuid4())
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", filename)
    storage_path = f"{user.id}/{book_id}/{safe_name}"
    supabase = get_supabase_admin()

    try:
        supabase.storage.from_(settings.SUPABASE_STORAGE_BUCKET).upload(
            path=storage_path,
            file=pdf_bytes,
            file_options={"content-type": "application/pdf"},
        )
    except Exception as exc:
        logger.error(f"Storage upload failed: {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to store PDF in Supabase Storage.",
        ) from exc

    cover_color = COVER_PALETTE[hash(book_id) % len(COVER_PALETTE)]
    book_record = {
        "id": book_id,
        "user_id": user.id,
        "title": (title or "").strip() or extracted.title,
        "author": (author or "").strip() or extracted.author,
        "cover_color": cover_color,
        "file_path": storage_path,
        "file_name": filename,
        "file_size_bytes": len(pdf_bytes),
        "total_pages": extracted.total_pages,
        "current_page": 1,
        "progress_percent": round(100.0 / max(1, extracted.total_pages), 2),
        "language": language,
        "processing_status": "processing",
    }
    supabase.table("books").insert(book_record).execute()

    # Insert chapters
    chapter_rows = [
        {
            "id": str(uuid.uuid4()),
            "book_id": book_id,
            "user_id": user.id,
            "chapter_number": ch.chapter_number,
            "title": ch.title,
            "start_page": ch.start_page,
            "end_page": ch.end_page,
            "content_text": ch.content_text[:60000],
        }
        for ch in extracted.chapters
    ]
    if chapter_rows:
        supabase.table("chapters").insert(chapter_rows).execute()
    ch_num_to_id = {c["chapter_number"]: c["id"] for c in chapter_rows}

    # Generate Sarvam embeddings for RAG chunks
    processing_warning = None
    embeddings = None
    if settings.SARVAM_API_KEY and extracted.chunks:
        try:
            embeddings = await sarvam_service.embed_texts(
                [c.content for c in extracted.chunks],
                is_query=False,
            )
        except Exception as exc:
            logger.warning(f"Embedding generation failed for book {book_id}: {exc}")
            processing_warning = "Book indexed without vector embeddings (check Sarvam API key)."

    chunk_rows = []
    for idx, ch_obj in enumerate(extracted.chunks):
        emb = embeddings[idx] if embeddings and idx < len(embeddings) else None
        chunk_rows.append(
            {
                "id": str(uuid.uuid4()),
                "book_id": book_id,
                "chapter_id": ch_num_to_id.get(ch_obj.chapter_number),
                "user_id": user.id,
                "chunk_index": ch_obj.chunk_index,
                "page_number": ch_obj.page_number,
                "content": ch_obj.content,
                "token_estimate": ch_obj.token_estimate,
                "embedding": emb,
            }
        )

    for i in range(0, len(chunk_rows), 50):
        supabase.table("book_chunks").insert(chunk_rows[i : i + 50]).execute()

    final_update = {
        "processing_status": "ready",
        "processing_error": processing_warning,
    }
    updated_book = supabase.table("books").update(final_update).eq("id", book_id).execute()
    gamification = award_xp_and_update_streak(supabase, user.id, xp_delta=30, badge_keys=["first_book"])

    return {
        "book": updated_book.data[0] if updated_book.data else book_record,
        "chapters_count": len(chapter_rows),
        "chunks_count": len(chunk_rows),
        "gamification": gamification,
    }


@router.get("/{book_id}")
async def get_book(book_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("*").eq("id", book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chapters_resp = (
        supabase.table("chapters")
        .select("id, book_id, chapter_number, title, start_page, end_page, summary_json")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("chapter_number")
        .execute()
    )
    bookmarks_resp = (
        supabase.table("bookmarks")
        .select("*")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("page_number")
        .execute()
    )
    return {
        "book": book_resp.data[0],
        "chapters": chapters_resp.data or [],
        "bookmarks": bookmarks_resp.data or [],
    }


@router.get("/{book_id}/pages/{page_number}")
async def get_book_page(book_id: str, page_number: int, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("id, title, total_pages").eq("id", book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    chunks_resp = (
        supabase.table("book_chunks")
        .select("chunk_index, page_number, chapter_id, content")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .eq("page_number", page_number)
        .order("chunk_index")
        .execute()
    )
    text = "\n\n".join(c["content"] for c in (chunks_resp.data or []))
    return {
        "book_id": book_id,
        "page_number": page_number,
        "total_pages": book_resp.data[0]["total_pages"],
        "text": text or f"No extractable text on page {page_number}.",
    }


@router.post("/{book_id}/progress")
async def update_reading_progress(
    book_id: str,
    payload: ReadingProgressUpdate,
    user: CurrentUser = Depends(get_current_user),
):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("*").eq("id", book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    book = book_resp.data[0]
    total_pages = max(1, int(book.get("total_pages") or 1))
    clamped_page = min(payload.current_page, total_pages)
    progress = round((clamped_page / total_pages) * 100.0, 2)

    updated = (
        supabase.table("books")
        .update(
            {
                "current_page": clamped_page,
                "progress_percent": progress,
                "last_read_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .eq("id", book_id)
        .eq("user_id", user.id)
        .execute()
    )

    xp = max(5, payload.pages_read * 4 + payload.duration_seconds // 60)
    if payload.duration_seconds > 0 or payload.pages_read > 0:
        supabase.table("reading_sessions").insert(
            {
                "user_id": user.id,
                "book_id": book_id,
                "start_page": max(1, clamped_page - payload.pages_read),
                "end_page": clamped_page,
                "pages_read": payload.pages_read,
                "duration_seconds": payload.duration_seconds,
                "xp_earned": xp,
            }
        ).execute()

    gamification = award_xp_and_update_streak(supabase, user.id, xp_delta=xp)
    return {"book": updated.data[0], "gamification": gamification}


@router.get("/{book_id}/bookmarks")
async def list_bookmarks(book_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    resp = (
        supabase.table("bookmarks")
        .select("*")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("page_number")
        .execute()
    )
    return {"bookmarks": resp.data or []}


@router.post("/{book_id}/bookmarks", status_code=status.HTTP_201_CREATED)
async def create_bookmark(book_id: str, payload: BookmarkCreate, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("id").eq("id", book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    row = {
        "user_id": user.id,
        "book_id": book_id,
        "chapter_id": payload.chapter_id,
        "page_number": payload.page_number,
        "kind": payload.kind,
        "highlight_text": payload.highlight_text,
        "note": payload.note,
        "color": payload.color,
    }
    resp = supabase.table("bookmarks").insert(row).execute()
    return resp.data[0]


@router.delete("/{book_id}/bookmarks/{bookmark_id}")
async def delete_bookmark(book_id: str, bookmark_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    supabase.table("bookmarks").delete().eq("id", bookmark_id).eq("book_id", book_id).eq("user_id", user.id).execute()
    return {"deleted": True}


@router.delete("/{book_id}")
async def delete_book(book_id: str, user: CurrentUser = Depends(get_current_user)):
    settings = get_settings()
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("id, file_path").eq("id", book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    file_path = book_resp.data[0].get("file_path")
    if file_path:
        try:
            supabase.storage.from_(settings.SUPABASE_STORAGE_BUCKET).remove([file_path])
        except Exception as exc:
            logger.warning(f"Failed to remove storage object {file_path}: {exc}")

    supabase.table("books").delete().eq("id", book_id).eq("user_id", user.id).execute()
    return {"deleted": True, "book_id": book_id}
