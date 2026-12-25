# RECALL — Deployment & Hackathon Demo Guide

## 1. Supabase Setup
1. Create a new Supabase project.
2. Open the **SQL Editor** and run `database/migrations/001_initial_schema.sql`.
3. Verify `vector` extension is enabled and the `books` storage bucket exists.
4. Copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

## 2. Backend Deployment (Render)
1. Push repository to GitHub.
2. Create a new **Web Service** on Render pointing to `backend/` (or use `backend/render.yaml`).
3. Set environment variables:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SARVAM_API_KEY`
4. Verify `GET https://<your-render-url>/api/v1/health` returns `{"status": "ok"}`.

## 3. Android APK Build (Expo EAS)
1. `cd mobile`
2. Set `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `mobile/.env` (or EAS Secrets).
3. Run:
   ```bash
   npx eas login
   npx eas build --platform android --profile preview
   ```
4. Download and install the generated `.apk` on Android.

## 4. 3-Minute Hackathon Demo Script
1. **Onboarding & Dashboard (0:00–0:30):** Show the warm `#FFF9F1` + `#7657E8` UI, daily reading goal, streak, and 7-day activity chart.
2. **Smart Library & PDF Upload (0:30–1:00):** Upload a PDF book; show PyMuPDF chapter detection and Sarvam `embeddinggemma-2` indexing.
3. **Talk to Your Book + Sarvam Voice (1:00–1:45):** Ask a question by voice (Saaras STT), show grounded answer with exact `Page X` citations, play spoken explanation (Bulbul TTS), and translate to Hindi/regional language (Mayura).
4. **Teach Me Back (1:45–2:25):** Explain a concept in your own words; show Sarvam LLM accuracy/completeness scores, missing points, and source page references.
5. **Memory Studio & Quiz (2:25–3:00):** Flip an AI-generated flashcard, rate `Good` to trigger adaptive spaced repetition, and show XP + badge unlock in Reading Quest.
