import uuid
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.auth import CurrentUser, get_current_user
from app.core.supabase import get_supabase_admin
from app.schemas.models import QuizGenerateRequest, QuizSubmitRequest
from app.services.gamification_service import award_xp_and_update_streak
from app.services.sarvam_service import sarvam_service

router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_quiz(payload: QuizGenerateRequest, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    book_resp = supabase.table("books").select("id, title").eq("id", payload.book_id).eq("user_id", user.id).limit(1).execute()
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")
    book_title = book_resp.data[0]["title"]

    source_text = ""
    quiz_title = f"{book_title} Quiz"
    if payload.chapter_id:
        ch_resp = (
            supabase.table("chapters")
            .select("title, content_text, start_page, end_page")
            .eq("id", payload.chapter_id)
            .eq("book_id", payload.book_id)
            .eq("user_id", user.id)
            .limit(1)
            .execute()
        )
        if not ch_resp.data:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")
        ch = ch_resp.data[0]
        source_text = (ch.get("content_text") or "")[:12000]
        quiz_title = f"{ch['title']} ({payload.difficulty.title()})"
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
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No text available in this book/chapter to generate a quiz.")

    system_prompt = (
        "You are RECALL's AI Quiz Engine. Generate a quiz strictly grounded in the provided book text.\n"
        "Return ONLY valid JSON with key 'questions', an array of objects, each having:\n"
        "- id (string like 'q1')\n"
        "- type ('mcq' or 'short_answer', include mostly mcq and 1-2 short_answer)\n"
        "- concept (short concept name)\n"
        "- question (string)\n"
        "- options (array of 4 strings for 'mcq', empty array [] for 'short_answer')\n"
        "- correct_answer (exact option text for 'mcq', or concise reference answer for 'short_answer')\n"
        "- explanation (string explaining why, citing page number if present)\n"
        "- page_reference (integer page number or null)"
    )
    user_prompt = (
        f"Difficulty: {payload.difficulty}\n"
        f"Number of questions: {payload.num_questions}\n\n"
        f"Source Text:\n{source_text}"
    )
    result = await sarvam_service.generate_json(system_prompt=system_prompt, user_prompt=user_prompt, required_keys=["questions"])
    questions = result.get("questions", [])
    if not isinstance(questions, list) or not questions:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Failed to generate valid quiz questions.")

    for i, q in enumerate(questions):
        q.setdefault("id", f"q{i+1}")
        q.setdefault("type", "mcq")
        q.setdefault("options", [])
        q.setdefault("concept", "General")
        q.setdefault("explanation", "")

    quiz_row = {
        "id": str(uuid.uuid4()),
        "user_id": user.id,
        "book_id": payload.book_id,
        "chapter_id": payload.chapter_id,
        "title": quiz_title,
        "difficulty": payload.difficulty,
        "questions": questions,
    }
    created = supabase.table("quizzes").insert(quiz_row).execute()
    return created.data[0]


@router.post("/{quiz_id}/submit")
async def submit_quiz(quiz_id: str, payload: QuizSubmitRequest, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    quiz_resp = supabase.table("quizzes").select("*").eq("id", quiz_id).eq("user_id", user.id).limit(1).execute()
    if not quiz_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")

    quiz = quiz_resp.data[0]
    questions: List[Dict[str, Any]] = quiz.get("questions") or []
    answer_map = {a.question_id: a.user_answer.strip() for a in payload.answers}

    graded_answers = []
    correct_count = 0
    weak_concepts = []

    for q in questions:
        qid = str(q.get("id"))
        user_ans = answer_map.get(qid, "")
        correct_ans = str(q.get("correct_answer", "")).strip()
        is_correct = False

        if q.get("type") == "mcq":
            is_correct = user_ans.lower() == correct_ans.lower()
        else:
            if user_ans:
                try:
                    eval_res = await sarvam_service.generate_json(
                        system_prompt="Grade a short-answer response. Return JSON with 'is_correct' (boolean) and 'note' (short feedback string).",
                        user_prompt=f"Question: {q.get('question')}\nReference Answer: {correct_ans}\nStudent Answer: {user_ans}",
                        required_keys=["is_correct"],
                    )
                    is_correct = bool(eval_res.get("is_correct"))
                except Exception:
                    is_correct = correct_ans.lower() in user_ans.lower()

        if is_correct:
            correct_count += 1
        else:
            concept = q.get("concept") or "General"
            if concept not in weak_concepts:
                weak_concepts.append(concept)

        graded_answers.append(
            {
                "question_id": qid,
                "question": q.get("question"),
                "user_answer": user_ans,
                "correct_answer": correct_ans,
                "is_correct": is_correct,
                "explanation": q.get("explanation", ""),
                "concept": q.get("concept", "General"),
            }
        )

    total = max(1, len(questions))
    score_percent = round((correct_count / total) * 100.0, 2)
    xp = 15 + correct_count * 10
    badges = ["quiz_ace"] if score_percent >= 80.0 else []

    attempt_row = {
        "id": str(uuid.uuid4()),
        "quiz_id": quiz_id,
        "user_id": user.id,
        "book_id": quiz["book_id"],
        "answers": graded_answers,
        "score_percent": score_percent,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "weak_concepts": weak_concepts,
        "feedback_summary": f"Scored {correct_count}/{len(questions)} ({score_percent}%).",
        "xp_earned": xp,
    }
    supabase.table("quiz_attempts").insert(attempt_row).execute()
    gamification = award_xp_and_update_streak(supabase, user.id, xp_delta=xp, badge_keys=badges)

    return {"attempt": attempt_row, "gamification": gamification}


@router.get("/book/{book_id}")
async def list_book_quizzes(book_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    quizzes = (
        supabase.table("quizzes")
        .select("*")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("created_at", desc=True)
        .execute()
    )
    attempts = (
        supabase.table("quiz_attempts")
        .select("*")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("completed_at", desc=True)
        .execute()
    )
    return {"quizzes": quizzes.data or [], "attempts": attempts.data or []}
