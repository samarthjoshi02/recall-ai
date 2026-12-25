from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    preferred_language: Optional[str] = None
    daily_goal_minutes: Optional[int] = Field(default=None, ge=5, le=480)
    daily_goal_pages: Optional[int] = Field(default=None, ge=1, le=500)
    reading_interests: Optional[List[str]] = None
    onboarding_completed: Optional[bool] = None


class ReadingProgressUpdate(BaseModel):
    current_page: int = Field(..., ge=1)
    duration_seconds: int = Field(default=0, ge=0, le=86400)
    pages_read: int = Field(default=1, ge=0, le=1000)


class BookmarkCreate(BaseModel):
    page_number: int = Field(..., ge=1)
    chapter_id: Optional[str] = None
    kind: Literal["bookmark", "highlight"] = "bookmark"
    highlight_text: Optional[str] = None
    note: Optional[str] = None
    color: str = "#FFAD65"


class ChatRequest(BaseModel):
    book_id: str
    question: str = Field(..., min_length=1, max_length=2000)
    conversation_id: Optional[str] = None
    language: Optional[str] = None
    chapter_id: Optional[str] = None


class SummaryRequest(BaseModel):
    book_id: str
    chapter_id: str
    language: Optional[str] = None


class QuizGenerateRequest(BaseModel):
    book_id: str
    chapter_id: Optional[str] = None
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    num_questions: int = Field(default=5, ge=3, le=10)


class QuizAnswerItem(BaseModel):
    question_id: str
    user_answer: str


class QuizSubmitRequest(BaseModel):
    answers: List[QuizAnswerItem]


class FlashcardGenerateRequest(BaseModel):
    book_id: str
    chapter_id: Optional[str] = None
    count: int = Field(default=8, ge=3, le=20)


class FlashcardReviewRequest(BaseModel):
    rating: Literal["forgot", "hard", "good", "easy"]


class TeachBackEvaluateRequest(BaseModel):
    book_id: str
    chapter_id: Optional[str] = None
    concept_prompt: str = Field(..., min_length=2, max_length=500)
    user_explanation: str = Field(..., min_length=10, max_length=5000)
    input_mode: Literal["text", "voice"] = "text"


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    target_language_code: str = "en-IN"
    speaker: Optional[str] = None
    pace: float = Field(default=1.0, ge=0.5, le=2.0)


class TranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)
    source_language_code: str = "en-IN"
    target_language_code: str = "hi-IN"
    mode: Literal["formal", "modern-colloquial", "classic-colloquial", "code-mixed"] = "formal"
