from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from app.core.auth import CurrentUser, get_current_user
from app.schemas.models import TTSRequest, TranslateRequest
from app.services.sarvam_service import SUPPORTED_LANGUAGES, sarvam_service

router = APIRouter(prefix="/voice", tags=["Sarvam Voice & Multilingual"])


@router.get("/languages")
async def get_languages():
    return {"languages": SUPPORTED_LANGUAGES}


@router.post("/stt")
async def speech_to_text(
    file: UploadFile = File(...),
    language_code: str = Form(default="unknown"),
    mode: str = Form(default="transcribe"),
    user: CurrentUser = Depends(get_current_user),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty audio file.")
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Audio file too large (max 10MB).")

    result = await sarvam_service.speech_to_text(
        audio_bytes=audio_bytes,
        filename=file.filename or "recording.m4a",
        language_code=language_code,
        mode=mode,
    )
    return {
        "transcript": result.get("transcript", ""),
        "language_code": result.get("language_code", language_code),
    }


@router.post("/tts")
async def text_to_speech(payload: TTSRequest, user: CurrentUser = Depends(get_current_user)):
    result = await sarvam_service.text_to_speech(
        text=payload.text,
        target_language_code=payload.target_language_code,
        speaker=payload.speaker,
        pace=payload.pace,
    )
    audios = result.get("audios") or []
    return {
        "audio_base64": audios[0] if audios else None,
        "format": "wav",
        "language_code": payload.target_language_code,
    }


@router.post("/translate")
async def translate_text(payload: TranslateRequest, user: CurrentUser = Depends(get_current_user)):
    translated = await sarvam_service.translate_text(
        text=payload.text,
        source_language_code=payload.source_language_code,
        target_language_code=payload.target_language_code,
        mode=payload.mode,
    )
    return {
        "translated_text": translated,
        "source_language_code": payload.source_language_code,
        "target_language_code": payload.target_language_code,
    }
