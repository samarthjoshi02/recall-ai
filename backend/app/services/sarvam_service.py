import json
import re
from typing import Any, Dict, List, Optional
import httpx
from fastapi import HTTPException, status
from app.core.config import get_settings
from app.core.logging import logger

SUPPORTED_LANGUAGES = [
    {"code": "en-IN", "name": "English (India)", "native": "English"},
    {"code": "hi-IN", "name": "Hindi", "native": "हिन्दी"},
    {"code": "bn-IN", "name": "Bengali", "native": "বাংলা"},
    {"code": "ta-IN", "name": "Tamil", "native": "தமிழ்"},
    {"code": "te-IN", "name": "Telugu", "native": "తెలుగు"},
    {"code": "mr-IN", "name": "Marathi", "native": "मराठी"},
    {"code": "gu-IN", "name": "Gujarati", "native": "ગુજરાતી"},
    {"code": "kn-IN", "name": "Kannada", "native": "ಕನ್ನಡ"},
    {"code": "ml-IN", "name": "Malayalam", "native": "മലയാളം"},
    {"code": "pa-IN", "name": "Punjabi", "native": "ਪੰਜਾਬੀ"},
    {"code": "od-IN", "name": "Odia", "native": "ଓଡ଼ିଆ"},
]


class SarvamService:
    """Client for Sarvam AI APIs (LLM, Embeddings, Saaras STT, Bulbul TTS, Mayura Translate)."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def _require_key(self) -> str:
        if not self.settings.SARVAM_API_KEY:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="SARVAM_API_KEY is not configured on the server.",
            )
        return self.settings.SARVAM_API_KEY

    async def chat_completion(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.3,
        max_tokens: int = 1600,
        model: Optional[str] = None,
    ) -> str:
        api_key = self._require_key()
        url = f"{self.settings.SARVAM_BASE_URL}/v2/chat/completions"
        payload = {
            "model": model or self.settings.SARVAM_LLM_MODEL,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=self.settings.HTTP_TIMEOUT_SECONDS) as client:
            resp = await client.post(url, json=payload, headers=headers)

        if resp.status_code >= 400:
            logger.error(f"Sarvam chat error {resp.status_code}: {resp.text[:400]}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Sarvam LLM request failed ({resp.status_code}).",
            )

        data = resp.json()
        try:
            msg = data["choices"][0]["message"]
            content = msg.get("content") or msg.get("reasoning_content") or ""
            return content.strip()
        except (KeyError, IndexError, TypeError) as exc:
            logger.error(f"Unexpected Sarvam chat response shape: {data}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Invalid response format from Sarvam LLM.",
            ) from exc

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        required_keys: Optional[List[str]] = None,
        temperature: float = 0.2,
        max_tokens: int = 2200,
    ) -> Dict[str, Any]:
        raw = await self.chat_completion(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=temperature,
            max_tokens=max_tokens,
        )
        parsed = self._extract_json(raw)
        if required_keys:
            missing = [k for k in required_keys if k not in parsed]
            if missing:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"AI output missing required fields: {', '.join(missing)}",
                )
        return parsed

    @staticmethod
    def _extract_json(raw: str) -> Dict[str, Any]:
        cleaned = raw.strip()
        fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
        if fence_match:
            cleaned = fence_match.group(1).strip()
        try:
            data = json.loads(cleaned)
            if not isinstance(data, dict):
                raise ValueError("Expected JSON object")
            return data
        except json.JSONDecodeError:
            obj_match = re.search(r"\{[\s\S]*\}", cleaned)
            if obj_match:
                try:
                    data = json.loads(obj_match.group(0))
                    if isinstance(data, dict):
                        return data
                except json.JSONDecodeError:
                    pass
            logger.error(f"Failed to parse AI JSON output: {raw[:400]}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="AI returned malformed JSON. Please retry.",
            )

    async def embed_texts(self, texts: List[str], is_query: bool = False) -> List[List[float]]:
        if not texts:
            return []
        api_key = self._require_key()
        url = f"{self.settings.SARVAM_BASE_URL}/v2/embeddings"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        all_embeddings: List[List[float]] = []
        batch_size = 16
        async with httpx.AsyncClient(timeout=self.settings.HTTP_TIMEOUT_SECONDS) as client:
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                prefixed = [
                    f"task: search result | query: {t}" if is_query else f"title: none | text: {t}"
                    for t in batch
                ]
                payload = {
                    "model": self.settings.SARVAM_EMBED_MODEL,
                    "input": prefixed,
                }
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code >= 400:
                    logger.error(f"Sarvam embeddings error {resp.status_code}: {resp.text[:400]}")
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"Sarvam Embeddings request failed ({resp.status_code}).",
                    )
                data = resp.json()
                items = sorted(data.get("data", []), key=lambda x: x.get("index", 0))
                all_embeddings.extend([item["embedding"] for item in items])
        return all_embeddings

    async def speech_to_text(
        self,
        audio_bytes: bytes,
        filename: str = "audio.m4a",
        language_code: str = "unknown",
        mode: str = "transcribe",
    ) -> Dict[str, Any]:
        api_key = self._require_key()
        url = f"{self.settings.SARVAM_BASE_URL}/speech-to-text"
        headers = {"api-subscription-key": api_key}
        files = {"file": (filename, audio_bytes, "application/octet-stream")}
        data = {
            "model": self.settings.SARVAM_STT_MODEL,
            "language_code": language_code,
            "mode": mode,
        }
        async with httpx.AsyncClient(timeout=self.settings.HTTP_TIMEOUT_SECONDS) as client:
            resp = await client.post(url, headers=headers, files=files, data=data)

        if resp.status_code >= 400:
            logger.error(f"Sarvam STT error {resp.status_code}: {resp.text[:400]}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Sarvam Speech-to-Text failed ({resp.status_code}).",
            )
        return resp.json()

    async def text_to_speech(
        self,
        text: str,
        target_language_code: str = "en-IN",
        speaker: Optional[str] = None,
        pace: float = 1.0,
    ) -> Dict[str, Any]:
        api_key = self._require_key()
        url = f"{self.settings.SARVAM_BASE_URL}/text-to-speech"
        headers = {
            "api-subscription-key": api_key,
            "Content-Type": "application/json",
        }
        clean_text = text.strip()[:2400]
        payload = {
            "text": clean_text,
            "target_language_code": target_language_code,
            "model": self.settings.SARVAM_TTS_MODEL,
            "speaker": speaker or self.settings.SARVAM_TTS_SPEAKER,
            "pace": pace,
            "speech_sample_rate": 24000,
        }
        async with httpx.AsyncClient(timeout=self.settings.HTTP_TIMEOUT_SECONDS) as client:
            resp = await client.post(url, headers=headers, json=payload)

        if resp.status_code >= 400:
            logger.error(f"Sarvam TTS error {resp.status_code}: {resp.text[:400]}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Sarvam Text-to-Speech failed ({resp.status_code}).",
            )
        return resp.json()

    async def translate_text(
        self,
        text: str,
        source_language_code: str = "en-IN",
        target_language_code: str = "hi-IN",
        mode: str = "formal",
    ) -> str:
        if source_language_code == target_language_code:
            return text
        api_key = self._require_key()
        url = f"{self.settings.SARVAM_BASE_URL}/translate"
        headers = {
            "api-subscription-key": api_key,
            "Content-Type": "application/json",
        }

        # Mayura limit is 1000 chars per request; chunk cleanly on sentence/whitespace boundaries
        chunks = self._split_for_translation(text, max_len=900)
        translated_parts: List[str] = []
        async with httpx.AsyncClient(timeout=self.settings.HTTP_TIMEOUT_SECONDS) as client:
            for chunk in chunks:
                payload = {
                    "input": chunk,
                    "source_language_code": source_language_code,
                    "target_language_code": target_language_code,
                    "model": self.settings.SARVAM_TRANSLATE_MODEL,
                    "mode": mode,
                }
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code >= 400:
                    logger.error(f"Sarvam Translate error {resp.status_code}: {resp.text[:400]}")
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"Sarvam Translation failed ({resp.status_code}).",
                    )
                data = resp.json()
                translated_parts.append(data.get("translated_text", chunk))
        return " ".join(translated_parts)

    @staticmethod
    def _split_for_translation(text: str, max_len: int = 900) -> List[str]:
        if len(text) <= max_len:
            return [text]
        parts: List[str] = []
        remaining = text.strip()
        while remaining:
            if len(remaining) <= max_len:
                parts.append(remaining)
                break
            cut = remaining.rfind(". ", 0, max_len)
            if cut == -1:
                cut = remaining.rfind(" ", 0, max_len)
            if cut == -1:
                cut = max_len
            else:
                cut += 1
            parts.append(remaining[:cut].strip())
            remaining = remaining[cut:].strip()
        return [p for p in parts if p]


sarvam_service = SarvamService()
