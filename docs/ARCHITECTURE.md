# RECALL — System Architecture

## Overview
RECALL (**Read it. Understand it. Remember it.**) is a mobile-first AI reading and memory companion built with **React Native (Expo)**, **FastAPI**, **Supabase (PostgreSQL + pgvector + Auth + Storage)**, **PyMuPDF**, and **Sarvam AI**.

## High-Level Architecture

```mermaid
flowchart TD
    User["Android / iOS Reader (Expo React Native)"] -->|JWT Auth| SupaAuth["Supabase Auth"]
    User -->|REST + Multipart| FastAPI["FastAPI Backend (Render)"]
    FastAPI -->|Verify JWT & CRUD| SupaDB["Supabase PostgreSQL + pgvector"]
    FastAPI -->|Store PDFs| SupaStorage["Supabase Storage (books bucket)"]
    FastAPI -->|Extract Pages & Chapters| PyMuPDF["PyMuPDF Engine"]
    FastAPI -->|Chat, Quiz, Summary, Teach-Back| SarvamLLM["Sarvam LLM (sarvam-105b)"]
    FastAPI -->|768-dim Embeddings| SarvamEmbed["Sarvam Embeddings (embeddinggemma-2)"]
    FastAPI -->|Voice Questions| SarvamSTT["Sarvam Saaras (saaras:v4)"]
    FastAPI -->|Spoken Answers| SarvamTTS["Sarvam Bulbul (bulbul:v4-flash)"]
    FastAPI -->|Multilingual Translation| SarvamTranslate["Sarvam Mayura (mayura:v1)"]
```

## Sarvam AI Stack
| Capability | Sarvam Endpoint | Model ID | Usage in RECALL |
| :--- | :--- | :--- | :--- |
| Conversational RAG & Reasoning | `POST /v2/chat/completions` | `sarvam-105b` | Talk to Your Book, Summaries, Quizzes, Teach Me Back evaluation |
| Vector Embeddings | `POST /v2/embeddings` | `embeddinggemma-2` | 768-dim unit vectors stored in `pgvector` HNSW index |
| Speech-to-Text | `POST /speech-to-text` | `saaras:v4` | Voice questions & Teach Me Back spoken explanations |
| Text-to-Speech | `POST /text-to-speech` | `bulbul:v4-flash` | Read-aloud book pages, chat answers, and chapter summaries |
| Multilingual Translation | `POST /translate` | `mayura:v1` | Translate answers across 11 Indian languages |

## Database Schema (Supabase PostgreSQL + pgvector)
14 tables with Row Level Security (`auth.uid() = user_id`):
- `profiles`, `books`, `chapters`, `book_chunks` (`vector(768)` + HNSW index)
- `reading_sessions`, `bookmarks`, `conversations`, `messages`
- `quizzes`, `quiz_attempts`, `flashcards`, `review_schedule`
- `teach_back_attempts`, `achievements`
