import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.auth import CurrentUser, get_current_user
from app.core.supabase import get_supabase_admin
from app.routers.rag import retrieve_relevant_chunks
from app.schemas.models import TeachBackEvaluateRequest
from app.services.gamification_service import award_xp_and_update_streak
from app.services.sarvam_service import sarvam_service

router = APIRouter(prefix="/teach-back", tags=["Teach Me Back"])


@router.post("/evaluate")
async def evaluate_teach_back(
    payload: TeachBackEvaluateRequest,
    user: CurrentUser = Depends(get_current_user),
):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("id, title").eq("id", payload.book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

    passages = await retrieve_relevant_chunks(
        payload.book_id,
        user.id,
        f"{payload.concept_prompt} {payload.user_explanation[:300]}",
        match_count=5,
    )
    if not passages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No book passages found to compare against. Ensure the book is processed.",
        )

    context_text = "\n\n".join(f"[Page {p['page_number']}] {p['content']}" for p in passages)
    supporting_pages = sorted({int(p["page_number"]) for p in passages if p.get("page_number")})

    system_prompt = (
        "You are RECALL's Teach Me Back (Feynman Technique) evaluator.\n"
        "Compare the reader's explanation against the book passages and return ONLY valid JSON with:\n"
        "- accuracy_score (integer 0-100)\n"
        "- completeness_score (integer 0-100)\n"
        "- overall_score (integer 0-100)\n"
        "- strengths (array of 2-4 concise strings)\n"
        "- missing_points (array of 1-4 concise strings of key points omitted)\n"
        "- misconceptions (array of strings for any inaccuracies, empty [] if none)\n"
        "- suggestions (string: constructive, encouraging advice referencing relevant page numbers)\n"
        "Never invent facts outside the provided book passages."
    )
    user_prompt = (
        f"Concept: {payload.concept_prompt}\n\n"
        f"Reader's Explanation:\n{payload.user_explanation}\n\n"
        f"Reference Book Passages:\n{context_text}"
    )
    evaluation = await sarvam_service.generate_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        required_keys=["accuracy_score", "completeness_score", "overall_score", "strengths", "missing_points", "misconceptions", "suggestions"],
    )

    overall = max(0, min(100, int(evaluation.get("overall_score", 0))))
    xp = 20 + overall // 5
    badges = ["feynman_master"] if overall >= 80 else []

    row = {
        "id": str(uuid.uuid4()),
        "user_id": user.id,
        "book_id": payload.book_id,
        "chapter_id": payload.chapter_id,
        "concept_prompt": payload.concept_prompt,
        "user_explanation": payload.user_explanation,
        "input_mode": payload.input_mode,
        "accuracy_score": max(0, min(100, int(evaluation.get("accuracy_score", 0)))),
        "completeness_score": max(0, min(100, int(evaluation.get("completeness_score", 0)))),
        "overall_score": overall,
        "strengths": evaluation.get("strengths") or [],
        "missing_points": evaluation.get("missing_points") or [],
        "misconceptions": evaluation.get("misconceptions") or [],
        "suggestions": str(evaluation.get("suggestions") or ""),
        "supporting_pages": supporting_pages,
        "xp_earned": xp,
    }
    supabase.table("teach_back_attempts").insert(row).execute()
    gamification = award_xp_and_update_streak(supabase, user.id, xp_delta=xp, badge_keys=badges)

    return {"evaluation": row, "gamification": gamification}


@router.get("/history/{book_id}")
async def teach_back_history(book_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    resp = (
        supabase.table("teach_back_attempts")
        .select("*")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("created_at", desc=True)
        .limit(20)
        .execute()
    )
    return {"attempts": resp.data or []}
