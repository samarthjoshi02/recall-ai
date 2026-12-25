# RECALL — Backend API Reference

Base URL: `/api/v1`  
Authentication: `Authorization: Bearer <supabase_access_token>` (required on all routes except `/health`).

## Health & Profile
- `GET /health` — Service health and configuration check (`sarvam_configured`, `supabase_configured`).
- `GET /profile` — Get current user profile (auto-provisions if missing).
- `PATCH /profile` — Update name, daily reading goals, preferred language, interests, onboarding status.

## Smart Book Library & Reader
- `GET /books?q=&status=` — List, search, and filter user's uploaded books.
- `POST /books/upload` — Upload PDF (`multipart/form-data`), extract pages & chapters with PyMuPDF, generate Sarvam `embeddinggemma-2` vectors, store in Supabase Storage & `pgvector`.
- `GET /books/{book_id}` — Get book metadata, detected chapters, and bookmarks.
- `GET /books/{book_id}/pages/{page_number}` — Get extracted text for a specific page.
- `POST /books/{book_id}/progress` — Save reading position, session duration, pages read, and award XP/streak.
- `GET /books/{book_id}/bookmarks` | `POST /books/{book_id}/bookmarks` | `DELETE /books/{book_id}/bookmarks/{bookmark_id}`
- `DELETE /books/{book_id}` — Delete book, chunks, and PDF from Supabase Storage.

## Talk to Your Book & Summaries
- `POST /rag/chat` — Semantic search (`match_book_chunks`) + grounded Sarvam LLM response with page citations.
- `GET /rag/conversations/{book_id}` — List book conversations.
- `GET /rag/messages/{conversation_id}` — Fetch conversation message history.
- `POST /rag/summary` — Generate & cache chapter summary, key concepts, simple explanation, real-life examples, and takeaways.

## AI Quiz Engine
- `POST /quizzes/generate` — Generate 3–10 MCQ and short-answer questions from a book or chapter.
- `POST /quizzes/{quiz_id}/submit` — Grade answers, identify weak concepts, award XP and `Quiz Ace` badge.
- `GET /quizzes/book/{book_id}` — List quizzes and past attempts for a book.

## Memory Studio (Spaced Repetition)
- `POST /flashcards/generate` — Generate AI Q&A flashcards from a book or chapter.
- `GET /flashcards/due` — Fetch due flashcards (`next_review_at <= now`) and mastery breakdown.
- `GET /flashcards/book/{book_id}` — List all flashcards for a book.
- `POST /flashcards/{flashcard_id}/review` — Rate (`forgot`, `hard`, `good`, `easy`) and schedule next review.

## Teach Me Back
- `POST /teach-back/evaluate` — Compare user's text/voice explanation against book passages (accuracy, completeness, missing points, misconceptions, suggestions).
- `GET /teach-back/history/{book_id}` — Retrieve past Teach Me Back evaluations.

## Sarvam Voice & Multilingual
- `GET /voice/languages` — List 11 supported Indian languages + English.
- `POST /voice/stt` — Speech-to-Text via Sarvam Saaras (`saaras:v4`).
- `POST /voice/tts` — Text-to-Speech via Sarvam Bulbul (`bulbul:v4-flash`), returning base64 WAV audio.
- `POST /voice/translate` — Translate text via Sarvam Mayura (`mayura:v1`).

## Dashboard & Analytics
- `GET /analytics/dashboard` — Aggregated reading stats, 7-day trend, due cards, weak concepts, daily challenges, recommendations, and badges.
