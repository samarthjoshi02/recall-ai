from datetime import date, timedelta
from typing import Any, Dict, List
from supabase import Client
from app.core.logging import logger

BADGE_CATALOG = {
    "first_book": ("First Chapter", "Uploaded your first book to RECALL", "book-open", 50),
    "streak_3": ("3-Day Spark", "Read or revised 3 days in a row", "flame", 75),
    "streak_7": ("Weekly Scholar", "Maintained a 7-day learning streak", "award", 150),
    "quiz_ace": ("Quiz Ace", "Scored 80% or higher on a book quiz", "check-circle", 100),
    "feynman_master": ("Feynman Master", "Scored 80+ on Teach Me Back", "mic", 120),
    "memory_builder": ("Memory Builder", "Reviewed 10+ flashcards in Memory Studio", "layers", 80),
}


def award_xp_and_update_streak(
    supabase: Client,
    user_id: str,
    xp_delta: int,
    badge_keys: List[str] | None = None,
) -> Dict[str, Any]:
    """Increment XP, update daily streak, and unlock any earned achievement badges."""
    today = date.today()
    profile_resp = (
        supabase.table("profiles")
        .select("xp_points, current_streak, longest_streak, last_active_date")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if not profile_resp.data:
        return {"xp_points": 0, "current_streak": 0, "newly_unlocked": []}

    profile = profile_resp.data[0]
    new_xp = int(profile.get("xp_points", 0)) + max(0, xp_delta)
    cur_streak = int(profile.get("current_streak", 0))
    longest = int(profile.get("longest_streak", 0))
    last_active_raw = profile.get("last_active_date")

    if last_active_raw:
        last_date = date.fromisoformat(str(last_active_raw)[:10])
        if last_date == today:
            pass
        elif last_date == today - timedelta(days=1):
            cur_streak += 1
        else:
            cur_streak = 1
    else:
        cur_streak = 1

    longest = max(longest, cur_streak)

    unlocked_now: List[str] = []
    candidate_badges = list(badge_keys or [])
    if cur_streak >= 3:
        candidate_badges.append("streak_3")
    if cur_streak >= 7:
        candidate_badges.append("streak_7")

    for key in set(candidate_badges):
        if key not in BADGE_CATALOG:
            continue
        title, desc, icon, bonus = BADGE_CATALOG[key]
        try:
            existing = (
                supabase.table("achievements")
                .select("id")
                .eq("user_id", user_id)
                .eq("badge_key", key)
                .limit(1)
                .execute()
            )
            if not existing.data:
                supabase.table("achievements").insert(
                    {
                        "user_id": user_id,
                        "badge_key": key,
                        "title": title,
                        "description": desc,
                        "icon_name": icon,
                        "xp_bonus": bonus,
                    }
                ).execute()
                new_xp += bonus
                unlocked_now.append(title)
        except Exception as exc:
            logger.warning(f"Badge unlock skipped ({key}): {exc}")

    supabase.table("profiles").update(
        {
            "xp_points": new_xp,
            "current_streak": cur_streak,
            "longest_streak": longest,
            "last_active_date": today.isoformat(),
        }
    ).eq("id", user_id).execute()

    return {
        "xp_points": new_xp,
        "current_streak": cur_streak,
        "longest_streak": longest,
        "newly_unlocked": unlocked_now,
    }
