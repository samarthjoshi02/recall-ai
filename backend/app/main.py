from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.core.logging import logger
from app.routers import analytics, auth, books, flashcards, health, quizzes, rag, teach_back, voice

settings = get_settings()

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="RECALL — AI-Powered Reading & Memory Companion Backend (FastAPI + Supabase + Sarvam AI)",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = "/api/v1"
app.include_router(health.router, prefix=API_PREFIX)
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(books.router, prefix=API_PREFIX)
app.include_router(rag.router, prefix=API_PREFIX)
app.include_router(quizzes.router, prefix=API_PREFIX)
app.include_router(flashcards.router, prefix=API_PREFIX)
app.include_router(teach_back.router, prefix=API_PREFIX)
app.include_router(voice.router, prefix=API_PREFIX)
app.include_router(analytics.router, prefix=API_PREFIX)


@app.on_event("startup")
async def on_startup():
    logger.info(f"Starting {settings.APP_NAME} ({settings.ENVIRONMENT})")


@app.get("/")
async def root():
    return {"name": settings.APP_NAME, "tagline": "Read it. Understand it. Remember it.", "docs": "/docs"}
