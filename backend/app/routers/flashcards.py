import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.auth import CurrentUser, get_current_user
from app.core.supabase import get_supabase_admin
from app.schemas.models import FlashcardGenerateRequest, FlashcardReviewRequest
from app.services.gamification_service import award_xp_and_update_streak
from app.services.sarvam_service import sarvam_service
from app.services.srs_service import compute_next_review

router = APIRouter(prefix="/flashcards", tags=["Memory Studio & Flashcards"])


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_flashcards(payload: FlashcardGenerateRequest, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("id, title").eq("id", payload.book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    source_text = ""
    if payload.chapter_id:
        ch_resp = (
            supabase.table("chapters")
            .select("content_text")
            .eq("id", payload.chapter_id)
            .eq("book_id", payload.book_id)
            .eq("user_id", user.id)
            .limit(1)
            .execute()
        )
        if not ch_resp.data:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")
        source_text = (ch_resp.data[0].get("content_text") or "")[:12000]
    else:
        chunks_resp = (
            supabase.table("book_chunks")
            .select("page_number, content")
            .eq("book_id", payload.book_id)
            .eq("user_id", user.id)
            .order("chunk_index")
            .limit(14)
            .execute()
        )
        source_text = "\n\n".join(f"[Page {c['page_number']}] {c['content']}" for c in (chunks_resp.data or []))[:12000]

    if not source_text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No text available to create flashcards.")

    system_prompt = (
        "You are RECALL's Memory Studio AI. Create concise, high-retention Q&A flashcards grounded in the book text.\n"
        "Return ONLY valid JSON with key 'flashcards', an array of objects with:\n"
        "- concept (short topic label)\n"
        "- front_question (clear question)\n"
        "- back_answer (concise, memorable answer)\n"
        "- page_reference (integer page number or null)"
    )
    res = await sarvam_service.generate_json(
        system_prompt=system_prompt,
        user_prompt=f"Create {payload.count} flashcards from:\n\n{source_text}",
        required_keys=["flashcards"],
    )
    cards = res.get("flashcards", [])
    if not isinstance(cards, list) or not cards:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Failed to generate flashcards.")

    now_iso = datetime.now(timezone.utc).isoformat()
    card_rows = []
    schedule_rows = []
    for c in cards:
        cid = str(uuid.uuid4())
        card_rows.append(
            {
                "id": cid,
                "user_id": user.id,
                "book_id": payload.book_id,
                "chapter_id": payload.chapter_id,
                "concept": str(c.get("concept", "Concept"))[:120],
                "front_question": str(c.get("front_question", "")).strip(),
                "back_answer": str(c.get("back_answer", "")).strip(),
                "page_reference": c.get("page_reference"),
                "mastery_status": "new",
            }
        )
        schedule_rows.append(
            {
                "flashcard_id": cid,
                "user_id": user.id,
                "next_review_at": now_iso,
            }
        )

    supabase.table("flashcards").insert(card_rows).execute()
    supabase.table("review_schedule").insert(schedule_rows).execute()
    award_xp_and_update_streak(supabase, user.id, xp_delta=15)
    return {"flashcards": card_rows, "count": len(card_rows)}


@router.get("/due")
async def get_due_flashcards(user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    now_iso = datetime.now(timezone.utc).isoformat()

    sched_resp = (
        supabase.table("review_schedule")
        .select("*, flashcards(*, books(title, cover_color))")
        .eq("user_id", user.id)
        .lte("next_review_at", now_iso)
        .order("next_review_at")
        .limit(40)
        .execute()
    )

    all_cards_resp = (
        supabase.table("flashcards")
        .select("id, mastery_status, concept")
        .eq("user_id", user.id)
        .execute()
    )
    all_cards = all_cards_resp.data or []
    counts = {"new": 0, "learning": 0, "weak": 0, "mastered": 0}
    for c in all_cards:
        st = c.get("mastery_status", "new")
        if st in counts:
            counts[st] += 1

    due_items = []
    for row in sched_resp.data or []:
        fc = row.get("flashcards")
        if fc:
            due_items.append(
                {
                    **fc,
                    "schedule": {
                        "ease_factor": row["ease_factor"],
                        "interval_days": row["interval_days"],
                        "repetitions": row["repetitions"],
                        "lapses": row["lapses"],
                        "next_review_at": row["next_review_at"],
                    },
                }
            )

    return {"due_flashcards": due_items, "due_count": len(due_items), "stats": counts, "total_count": len(all_cards)}


@router.get("/book/{book_id}")
async def get_book_flashcards(book_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    resp = (
        supabase.table("flashcards")
        .select("*, review_schedule(*)")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("created_at", desc=True)
        .execute()
    )
    return {"flashcards": resp.data or []}


@router.post("/{flashcard_id}/review")
async def review_flashcard(
    flashcard_id: str,
    payload: FlashcardReviewRequest,
    user: CurrentUser = Depends(get_current_user),
):
    supabase = get_supabase_admin()
    sched_resp = (
        supabase.table("review_schedule")
        .select("*")
        .eq("flashcard_id", flashcard_id)
        .eq("user_id", user.id)
        .limit(1)
        .execute()
    )
    if not sched_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flashcard schedule not found.")

    sched = sched_resp.data[0]
    now = datetime.now(timezone.utc)
    updated_srs = compute_next_review(
        rating=payload.rating,
        ease_factor=sched["ease_factor"],
        interval_days=sched["interval_days"],
        repetitions=sched["repetitions"],
        lapses=sched["lapses"],
        stability=sched["stability"],
        difficulty_score=sched["difficulty_score"],
        now=now,
    )

    supabase.table("review_schedule").update(
        {
            "ease_factor": updated_srs.ease_factor,
            "interval_days": updated_srs.interval_days,
            "repetitions": updated_srs.repetitions,
            "lapses": updated_srs.lapses,
            "stability": updated_srs.stability,
            "difficulty_score": updated_srs.difficulty_score,
            "last_rating": payload.rating,
            "next_review_at": updated_srs.next_review_at.isoformat(),
            "last_reviewed_at": now.isoformat(),
        }
    ).eq("flashcard_id", flashcard_id).eq("user_id", user.id).execute()

    supabase.table("flashcards").update({"mastery_status": updated_srs.mastery_status}).eq("id", flashcard_id).eq("user_id", user.id).execute()

    total_reviewed = (
        supabase.table("review_schedule")
        .select("id", count="exact")
        .eq("user_id", user.id)
        .not_.is_("last_reviewed_at", "null")
        .execute()
    )
    badges = ["memory_builder"] if (total_reviewed.count or 0) >= 10 else []
    gamification = award_xp_and_update_streak(supabase, user.id, xp_delta=8, badge_keys=badges)

    return {
        "flashcard_id": flashcard_id,
        "mastery_status": updated_srs.mastery_status,
        "interval_days": updated_srs.interval_days,
        "next_review_at": updated_srs.next_review_at.isoformat(),
        "gamification": gamification,
    }
