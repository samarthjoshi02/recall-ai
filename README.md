# RECALL — AI-Powered Reading & Memory Companion

> **Read it. Understand it. Remember it.**  
> Built for the **Sarvam AI Year-End Hackathon** (*Read More Books* track).

RECALL transforms passive PDF reading into an active, multilingual learning loop powered by **Sarvam AI**, **Supabase (PostgreSQL + pgvector)**, **FastAPI**, and **React Native (Expo)**.

## Key Features
- **Smart Book Library & Reader:** Upload PDFs, auto-detect chapters with PyMuPDF, track reading timer/pages, save bookmarks, and listen to pages aloud.
- **Talk to Your Book (Grounded RAG):** Semantic search over `pgvector` (`embeddinggemma-2`) + `sarvam-105b` answers with verified page citations—never hallucinating unsupported facts.
- **AI Summary Engine:** Chapter-wise overviews, key concepts, simple explanations, real-life examples, and takeaways.
- **AI Quiz Engine:** Generate MCQ and short-answer quizzes by chapter and difficulty, track weak concepts, and earn XP.
- **Memory Studio:** AI-generated flashcards with adaptive spaced repetition (`Forgot`, `Hard`, `Good`, `Easy`) and FSRS-ready scheduling.
- **Teach Me Back (Signature Feature):** Explain concepts via text or voice; Sarvam AI grades accuracy, completeness, missing points, and misconceptions against book passages.
- **Sarvam AI Voice & Multilingual Companion:** Voice questions (`saaras:v4`), spoken explanations (`bulbul:v4-flash`), and translation (`mayura:v1`) across 11 Indian languages + English.
- **Reading Quest & Analytics:** Daily goals, streaks, XP, achievement badges, daily challenges, and 7-day retention trends.

## Repository Structure
```
Recall/
├── backend/          # FastAPI + PyMuPDF + Sarvam AI services + pytest
├── database/         # Supabase PostgreSQL + pgvector migrations & RLS
├── docs/             # Architecture, API reference, Demo & Deployment guide
├── mobile/           # Expo React Native + TypeScript + Expo Router app
└── README.md
```

## Quick Start

### 1. Database
Run [001_initial_schema.sql](file:///d:/Recall/database/migrations/001_initial_schema.sql) in your Supabase SQL Editor.

### 2. Backend
```bash
cd backend
cp .env.example .env   # Add SUPABASE_* and SARVAM_API_KEY
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Run tests:
```bash
pytest -v
```

### 3. Mobile (Expo)
```bash
cd mobile
cp .env.example .env   # Add EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SUPABASE_*
npm install
npx expo start --android
```

## Documentation
- [System Architecture](file:///d:/Recall/docs/ARCHITECTURE.md)
- [API Reference](file:///d:/Recall/docs/API.md)
- [Deployment & Hackathon Demo Guide](file:///d:/Recall/docs/DEMO_AND_SUBMISSION.md)
