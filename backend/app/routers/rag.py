import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.auth import CurrentUser, get_current_user
from app.core.config import get_settings
from app.core.logging import logger
from app.core.supabase import get_supabase_admin
from app.schemas.models import ChatRequest, SummaryRequest
from app.services.gamification_service import award_xp_and_update_streak
from app.services.sarvam_service import sarvam_service

router = APIRouter(prefix="/rag", tags=["RAG & Summaries"])


async def retrieve_relevant_chunks(
    book_id: str,
    user_id: str,
    query_text: str,
    match_count: int = 6,
) -> List[Dict[str, Any]]:
    supabase = get_supabase_admin()
    settings = get_settings()

    if settings.SARVAM_API_KEY:
        try:
            query_vec = (await sarvam_service.embed_texts([query_text], is_query=True))[0]
            rpc_resp = supabase.rpc(
                "match_book_chunks",
                {
                    "query_embedding": query_vec,
                    "target_book_id": book_id,
                    "target_user_id": user_id,
                    "match_count": match_count,
                    "similarity_threshold": 0.15,
                },
            ).execute()
            if rpc_resp.data:
                return rpc_resp.data
        except Exception as exc:
            logger.warning(f"Vector search fallback to keyword search: {exc}")

    # Keyword fallback when embeddings are unavailable or threshold returns empty
    chunks_resp = (
        supabase.table("book_chunks")
        .select("id, book_id, chapter_id, chunk_index, page_number, content")
        .eq("book_id", book_id)
        .eq("user_id", user_id)
        .limit(80)
        .execute()
    )
    chunks = chunks_resp.data or []
    words = {w.lower() for w in query_text.split() if len(w) > 2}
    scored = []
    for ch in chunks:
        content_lower = (ch.get("content") or "").lower()
        score = sum(1 for w in words if w in content_lower)
        scored.append((score, ch))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:match_count]]


@router.post("/chat")
async def talk_to_book(payload: ChatRequest, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    book_resp = (
        supabase.table("books")
        .select("id, title, author, language")
        .eq("id", payload.book_id)
        .eq("user_id", user.id)
        .limit(1)
        .execute()
    )
    if not book_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")
    book = book_resp.data[0]
    target_lang = payload.language or book.get("language") or "en-IN"

    # Ensure conversation exists
    conv_id = payload.conversation_id
    if not conv_id:
        conv_id = str(uuid.uuid4())
        supabase.table("conversations").insert(
            {
                "id": conv_id,
                "user_id": user.id,
                "book_id": payload.book_id,
                "title": payload.question[:60],
                "language": target_lang,
            }
        ).execute()

    # Fetch recent messages for follow-up context
    history_resp = (
        supabase.table("messages")
        .select("role, content")
        .eq("conversation_id", conv_id)
        .eq("user_id", user.id)
        .order("created_at", desc=True)
        .limit(6)
        .execute()
    )
    history = list(reversed(history_resp.data or []))

    passages = await retrieve_relevant_chunks(payload.book_id, user.id, payload.question, match_count=6)
    if not passages:
        answer_text = (
            "I could not find relevant passages in this book to answer your question. "
            "Please make sure the book has finished processing or try rephrasing your question."
        )
        citations = []
    else:
        context_block = "\n\n".join(
            f"[Page {p['page_number']}] {p['content']}" for p in passages
        )
        system_prompt = (
            f"You are RECALL, an accurate reading companion for the book '{book['title']}' by {book['author']}.\n"
            "STRICT GROUNDING RULES:\n"
            "1. Answer ONLY using the provided book passages below.\n"
            "2. Cite supporting page numbers inline like (Page 12) whenever stating facts from the book.\n"
            "3. Never invent citations, page numbers, or facts not present in the passages.\n"
            "4. If the answer cannot be found in the provided passages, clearly state: "
            "'I cannot find this information in the provided book passages.'\n"
            "5. Explain clearly with simple language and relatable examples when appropriate.\n"
            f"6. Respond in language code '{target_lang}'."
        )
        messages = [{"role": "system", "content": system_prompt}]
        for h in history:
            messages.append({"role": h["role"], "content": h["content"]})
        messages.append(
            {
                "role": "user",
                "content": f"Book Passages:\n{context_block}\n\nReader Question: {payload.question}",
            }
        )

        answer_text = await sarvam_service.chat_completion(messages=messages, temperature=0.25, max_tokens=1200)
        citations = [
            {
                "page_number": p["page_number"],
                "excerpt": (p["content"] or "")[:220].strip() + "...",
            }
            for p in passages[:4]
        ]

    # Save user and assistant messages
    supabase.table("messages").insert(
        [
            {
                "conversation_id": conv_id,
                "user_id": user.id,
                "role": "user",
                "content": payload.question,
                "citations": [],
            },
            {
                "conversation_id": conv_id,
                "user_id": user.id,
                "role": "assistant",
                "content": answer_text,
                "citations": citations,
            },
        ]
    ).execute()

    award_xp_and_update_streak(supabase, user.id, xp_delta=10)

    return {
        "conversation_id": conv_id,
        "answer": answer_text,
        "citations": citations,
        "language": target_lang,
    }


@router.get("/conversations/{book_id}")
async def list_conversations(book_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    resp = (
        supabase.table("conversations")
        .select("*")
        .eq("book_id", book_id)
        .eq("user_id", user.id)
        .order("updated_at", desc=True)
        .execute()
    )
    return {"conversations": resp.data or []}


@router.get("/messages/{conversation_id}")
async def list_messages(conversation_id: str, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    resp = (
        supabase.table("messages")
        .select("*")
        .eq("conversation_id", conversation_id)
        .eq("user_id", user.id)
        .order("created_at")
        .execute()
    )
    return {"messages": resp.data or []}


@router.post("/summary")
async def generate_chapter_summary(payload: SummaryRequest, user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    ch_resp = (
        supabase.table("chapters")
        .select("*")
        .eq("id", payload.chapter_id)
        .eq("book_id", payload.book_id)
        .eq("user_id", user.id)
        .limit(1)
        .execute()
    )
    if not ch_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    chapter = ch_resp.data[0]
    if chapter.get("summary_json") and not payload.language:
        return {"chapter_id": chapter["id"], "title": chapter["title"], "summary": chapter["summary_json"], "cached": True}

    content_excerpt = (chapter.get("content_text") or "")[:14000]
    if not content_excerpt.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Chapter has no text to summarize.")

    lang_note = f"Write all values in language '{payload.language}'." if payload.language else "Write in clear English."
    system_prompt = (
        "You are RECALL's AI Summary Engine. Return ONLY valid JSON with keys:\n"
        "- chapter_summary (string: concise 3-5 sentence overview)\n"
        "- key_concepts (array of 3-6 objects with 'concept' and 'explanation')\n"
        "- simple_explanation (string: ELI5-style intuitive explanation)\n"
        "- real_life_examples (array of 2-3 strings)\n"
        "- important_takeaways (array of 3-5 strings)\n"
        f"{lang_note} Ground everything strictly in the provided chapter text."
    )
    summary_json = await sarvam_service.generate_json(
        system_prompt=system_prompt,
        user_prompt=f"Chapter: {chapter['title']} (Pages {chapter['start_page']}-{chapter['end_page']})\n\n{content_excerpt}",
        required_keys=["chapter_summary", "key_concepts", "simple_explanation", "real_life_examples", "important_takeaways"],
    )

    if not payload.language:
        supabase.table("chapters").update({"summary_json": summary_json}).eq("id", chapter["id"]).execute()

    award_xp_and_update_streak(supabase, user.id, xp_delta=15)
    return {"chapter_id": chapter["id"], "title": chapter["title"], "summary": summary_json, "cached": False}
