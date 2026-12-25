import fitz
from fastapi.testclient import TestClient
from app.main import app
from app.services.pdf_service import extract_pdf_content
from app.services.sarvam_service import SarvamService
from app.services.srs_service import compute_next_review

client = TestClient(app)


def test_health_and_root():
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert root_resp.json()["tagline"] == "Read it. Understand it. Remember it."

    health_resp = client.get("/api/v1/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"


def test_protected_routes_require_auth():
    for path in ["/api/v1/books", "/api/v1/profile", "/api/v1/analytics/dashboard", "/api/v1/flashcards/due"]:
        resp = client.get(path)
        assert resp.status_code == 401


def test_pdf_extraction_and_chapter_detection():
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text((72, 72), "Chapter 1: Foundations of Memory\n\nSpaced repetition strengthens long-term recall. " * 6)
    p2 = doc.new_page()
    p2.insert_text((72, 72), "Active recall forces the brain to retrieve concepts from memory without cues. " * 6)
    p3 = doc.new_page()
    p3.insert_text((72, 72), "Chapter 2: The Feynman Technique\n\nTeaching a concept in simple words exposes gaps. " * 6)
    pdf_bytes = doc.tobytes()
    doc.close()

    extracted = extract_pdf_content(pdf_bytes, fallback_title="Memory Guide")
    assert extracted.total_pages == 3
    assert len(extracted.chapters) == 2
    assert extracted.chapters[0].start_page == 1
    assert extracted.chapters[1].start_page == 3
    assert len(extracted.chunks) >= 3
    assert all(c.page_number in (1, 2, 3) for c in extracted.chunks)


def test_srs_scheduler_progression():
    r1 = compute_next_review("good", ease_factor=2.5, interval_days=0, repetitions=0, lapses=0)
    assert r1.interval_days == 1.0
    assert r1.repetitions == 1
    assert r1.mastery_status == "learning"

    r2 = compute_next_review("good", ease_factor=r1.ease_factor, interval_days=r1.interval_days, repetitions=r1.repetitions, lapses=r1.lapses)
    assert r2.interval_days == 6.0
    assert r2.repetitions == 2

    r3 = compute_next_review("good", ease_factor=r2.ease_factor, interval_days=r2.interval_days, repetitions=r2.repetitions, lapses=r2.lapses)
    assert r3.interval_days == 15.0
    assert r3.mastery_status == "mastered"

    forgot = compute_next_review("forgot", ease_factor=2.5, interval_days=15.0, repetitions=3, lapses=0)
    assert forgot.repetitions == 0
    assert forgot.lapses == 1
    assert forgot.mastery_status == "weak"


def test_sarvam_json_extraction_and_translation_chunking():
    fenced = '```json\n{"chapter_summary": "Great summary", "key_concepts": []}\n```'
    parsed = SarvamService._extract_json(fenced)
    assert parsed["chapter_summary"] == "Great summary"

    long_text = "Sentence one is here. " * 60
    chunks = SarvamService._split_for_translation(long_text, max_len=300)
    assert len(chunks) > 1
    assert all(len(c) <= 300 for c in chunks)
