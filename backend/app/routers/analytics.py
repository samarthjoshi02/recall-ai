from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List
from fastapi import APIRouter, Depends
from app.core.auth import CurrentUser, get_current_user
from app.core.supabase import get_supabase_admin

router = APIRouter(prefix="/analytics", tags=["Dashboard & Analytics"])


@router.get("/dashboard")
async def get_dashboard(user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    today = date.today()
    now_iso = datetime.now(timezone.utc).isoformat()

    profile_resp = supabase.table("profiles").select("*").eq("id", user.id).limit(1).execute()
    profile = profile_resp.data[0] if profile_resp.data else {}

    books_resp = supabase.table("books").select("id, title, author, total_pages, current_page, progress_percent, cover_color, last_read_at, processing_status").eq("user_id", user.id).order("last_read_at", desc=True, nullsfirst=False).execute()
    books = books_resp.data or []

    sessions_resp = supabase.table("reading_sessions").select("pages_read, duration_seconds, started_at").eq("user_id", user.id).order("started_at", desc=True).limit(100).execute()
    sessions = sessions_resp.data or []

    total_pages_read = sum(int(s.get("pages_read") or 0) for s in sessions)
    total_minutes = round(sum(int(s.get("duration_seconds") or 0) for s in sessions) / 60, 1)

    today_str = today.isoformat()
    today_minutes = round(
        sum(int(s.get("duration_seconds") or 0) for s in sessions if str(s.get("started_at", "")).startswith(today_str)) / 60,
        1,
    )
    today_pages = sum(int(s.get("pages_read") or 0) for s in sessions if str(s.get("started_at", "")).startswith(today_str))

    quiz_resp = supabase.table("quiz_attempts").select("score_percent, weak_concepts, completed_at").eq("user_id", user.id).order("completed_at", desc=True).limit(20).execute()
    attempts = quiz_resp.data or []
    avg_quiz_score = round(sum(float(a.get("score_percent") or 0) for a in attempts) / len(attempts), 1) if attempts else 0.0

    weak_concepts: List[str] = []
    for a in attempts:
        for wc in (a.get("weak_concepts") or []):
            if wc not in weak_concepts:
                weak_concepts.append(wc)

    flashcards_resp = supabase.table("flashcards").select("id, mastery_status, concept, book_id").eq("user_id", user.id).execute()
    flashcards = flashcards_resp.data or []
    mastered_count = sum(1 for f in flashcards if f.get("mastery_status") == "mastered")
    weak_flashcards = [f for f in flashcards if f.get("mastery_status") == "weak"]

    due_resp = supabase.table("review_schedule").select("id", count="exact").eq("user_id", user.id).lte("next_review_at", now_iso).execute()
    flashcards_due = due_resp.count or 0

    teach_resp = supabase.table("teach_back_attempts").select("overall_score, concept_prompt, created_at").eq("user_id", user.id).order("created_at", desc=True).limit(10).execute()
    teach_attempts = teach_resp.data or []

    achievements_resp = supabase.table("achievements").select("*").eq("user_id", user.id).order("unlocked_at", desc=True).execute()

    # Build 7-day retention / activity trend
    trend: List[Dict[str, Any]] = []
    for offset in range(6, -1, -1):
        d = (today - timedelta(days=offset)).isoformat()
        mins = round(sum(int(s.get("duration_seconds") or 0) for s in sessions if str(s.get("started_at", "")).startswith(d)) / 60, 1)
        q_scores = [float(a.get("score_percent") or 0) for a in attempts if str(a.get("completed_at", "")).startswith(d)]
        trend.append(
            {
                "date": d,
                "label": (today - timedelta(days=offset)).strftime("%a"),
                "minutes": mins,
                "quiz_avg": round(sum(q_scores) / len(q_scores), 1) if q_scores else None,
            }
        )

    # Personalized revision recommendations
    recommendations: List[Dict[str, str]] = []
    if flashcards_due > 0:
        recommendations.append(
            {
                "type": "flashcards",
                "title": f"Review {flashcards_due} due flashcards",
                "subtitle": "Keep your memory curve strong in Memory Studio.",
            }
        )
    if weak_concepts:
        recommendations.append(
            {
                "type": "teach_back",
                "title": f"Explain '{weak_concepts[0]}' in Teach Me Back",
                "subtitle": "Strengthen concepts missed in recent quizzes.",
            }
        )
    if books and today_minutes < float(profile.get("daily_goal_minutes", 20)):
        recommendations.append(
            {
                "type": "read",
                "title": f"Continue '{books[0]['title']}'",
                "subtitle": f"Page {books[0].get('current_page', 1)} of {books[0].get('total_pages', 1)}",
            }
        )

    daily_challenges = [
        {
            "id": "read_goal",
            "title": f"Read for {profile.get('daily_goal_minutes', 20)} minutes",
            "progress": min(100, round((today_minutes / max(1, profile.get("daily_goal_minutes", 20))) * 100)),
            "completed": today_minutes >= profile.get("daily_goal_minutes", 20),
            "xp": 30,
        },
        {
            "id": "revise_cards",
            "title": "Clear your due flashcards",
            "progress": 100 if flashcards_due == 0 and len(flashcards) > 0 else 0,
            "completed": flashcards_due == 0 and len(flashcards) > 0,
            "xp": 25,
        },
        {
            "id": "teach_concept",
            "title": "Complete 1 Teach Me Back session",
            "progress": 100 if any(str(t.get("created_at", "")).startswith(today_str) for t in teach_attempts) else 0,
            "completed": any(str(t.get("created_at", "")).startswith(today_str) for t in teach_attempts),
            "xp": 40,
        },
    ]

    return {
        "profile": profile,
        "summary": {
            "total_books": len(books),
            "total_pages_read": total_pages_read,
            "total_reading_minutes": total_minutes,
            "today_minutes": today_minutes,
            "today_pages": today_pages,
            "daily_goal_minutes": profile.get("daily_goal_minutes", 20),
            "daily_goal_pages": profile.get("daily_goal_pages", 15),
            "current_streak": profile.get("current_streak", 0),
            "longest_streak": profile.get("longest_streak", 0),
            "xp_points": profile.get("xp_points", 0),
            "avg_quiz_score": avg_quiz_score,
            "flashcards_due": flashcards_due,
            "concepts_mastered": mastered_count,
            "weak_concepts": (weak_concepts + [w["concept"] for w in weak_flashcards])[:6],
        },
        "continue_reading": books[:3],
        "retention_trend": trend,
        "recommendations": recommendations,
        "daily_challenges": daily_challenges,
        "achievements": achievements_resp.data or [],
    }
