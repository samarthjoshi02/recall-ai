from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

ReviewRating = Literal["forgot", "hard", "good", "easy"]


@dataclass
class SRSUpdate:
    ease_factor: float
    interval_days: float
    repetitions: int
    lapses: int
    stability: float
    difficulty_score: float
    next_review_at: datetime
    mastery_status: Literal["new", "learning", "weak", "mastered"]


def compute_next_review(
    rating: ReviewRating,
    ease_factor: float = 2.50,
    interval_days: float = 0.0,
    repetitions: int = 0,
    lapses: int = 0,
    stability: float = 1.0,
    difficulty_score: float = 5.0,
    now: datetime | None = None,
) -> SRSUpdate:
    """
    Adaptive Spaced Repetition scheduler (SM-2 core with FSRS-ready stability & difficulty).
    Configurable intervals:
      - forgot: reset repetitions, 10 minutes (0.007 days)
      - hard: 12 hours on first pass or 1.2x current interval
      - good: 1 day -> 6 days -> interval * ease_factor
      - easy: 4 days on first pass or interval * ease_factor * 1.3
    """
    current_time = now or datetime.now(timezone.utc)
    ef = float(ease_factor)
    interval = float(interval_days)
    reps = int(repetitions)
    lapse_count = int(lapses)
    stab = float(stability)
    diff = float(difficulty_score)

    if rating == "forgot":
        reps = 0
        lapse_count += 1
        interval = 0.007  # ~10 minutes
        ef = max(1.30, ef - 0.20)
        stab = max(0.5, stab * 0.5)
        diff = min(10.0, diff + 1.2)
        mastery = "weak"
    elif rating == "hard":
        if reps == 0:
            interval = 0.5  # 12 hours
        else:
            interval = max(1.0, round(interval * 1.2, 2))
        reps += 1
        ef = max(1.30, ef - 0.15)
        stab = round(max(1.0, stab * 1.15), 2)
        diff = min(10.0, diff + 0.4)
        mastery = "weak" if lapse_count >= 2 else "learning"
    elif rating == "good":
        if reps == 0:
            interval = 1.0
        elif reps == 1:
            interval = 6.0
        else:
            interval = round(interval * ef, 2)
        reps += 1
        stab = round(max(1.0, interval), 2)
        diff = max(1.0, diff - 0.2)
        mastery = "mastered" if reps >= 3 and interval >= 14.0 else "learning"
    elif rating == "easy":
        if reps == 0:
            interval = 4.0
        elif reps == 1:
            interval = 10.0
        else:
            interval = round(interval * ef * 1.3, 2)
        reps += 1
        ef = min(3.00, ef + 0.15)
        stab = round(max(2.0, interval * 1.2), 2)
        diff = max(1.0, diff - 0.5)
        mastery = "mastered" if reps >= 2 and interval >= 10.0 else "learning"
    else:
        raise ValueError(f"Unsupported review rating: {rating}")

    next_review = current_time + timedelta(days=interval)
    return SRSUpdate(
        ease_factor=round(ef, 2),
        interval_days=round(interval, 2),
        repetitions=reps,
        lapses=lapse_count,
        stability=round(stab, 2),
        difficulty_score=round(diff, 2),
        next_review_at=next_review,
        mastery_status=mastery,
    )
