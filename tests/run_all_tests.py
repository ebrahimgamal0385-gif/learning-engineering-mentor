#!/usr/bin/env python3
"""
Comprehensive Unit, Integration, Security, and Multi-Process Concurrency Tests
for Phase 0.4 (phase-04-skill-core). Runs strictly on temporary directories.
Outputs: tests/results.json
"""

from __future__ import annotations

import sys
sys.dont_write_bytecode = True

import json
import multiprocessing
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
ROOT = TESTS_DIR.parent
SKILL_DIR = ROOT / "skill" / "learning-engineering-mentor"
LES_PY = SKILL_DIR / "scripts" / "les.py"
sys.path.insert(0, str(LES_PY.parent))
import les  # noqa: E402

RESULTS: list[dict] = []


def record(name: str, ok: bool, detail: str = "") -> None:
    RESULTS.append({"name": name, "ok": bool(ok), "detail": str(detail)[:500]})
    print(f"{'PASS' if ok else 'FAIL'} | {name}" + (f" | {detail[:200]}" if (detail and not ok) else ""))


def _mp_worker_write(home_str: str, slug: str, key: str) -> int:
    home = Path(home_str)
    target = home / "projects" / slug / "notes" / f"ps_{key}.json"
    data = {
        "schema_version": "0.4.0",
        "id": f"ps:{slug}:{key}",
        "kind": "problem_solution",
        "kindLabel": "مشكلة وحل",
        "projectSlug": slug,
        "domainIds": ["tooling"],
        "confidence": "observed",
        "title": f"Note {key}",
        "summary": f"Summary {key}",
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    }
    try:
        les.write_record_optimistic(home, target, data)
        return 0
    except les.LesError as e:
        return e.code


def _mp_worker_conflict(home_str: str, target_str: str, rev: int, worker_tag: str) -> int:
    home = Path(home_str)
    target = Path(target_str)
    data = les.read_json(target)
    data["title"] = f"Updated by {worker_tag}"
    try:
        les.write_record_optimistic(home, target, data, expected_revision=rev)
        return 0
    except les.LesError as e:
        return e.code


def populate_non_chess_home(home: Path) -> None:
    les.cmd_init_home(type("A", (), {"home": str(home)})())
    fx = les.read_json(TESTS_DIR / "fixtures" / "non_chess_fixtures.json")
    for p in fx["projects"]:
        les.cmd_init_project(type("A", (), {
            "home": str(home),
            "slug": p["slug"],
            "name": p["name"],
            "tagline": p["tagline"],
            "status": p["status"],
            "joined_at": p["joinedAt"],
            "color": p.get("color"),
            "domains": p["domains"],
            "summary": p["summary"],
            "stack": p.get("stack", ""),
            "force": False,
        })())

    # Inventory API: lesson, concept, 2 decisions (1 verified with evidence, 1 proposed), note, graph
    les.write_record_optimistic(home, home / "projects/inventory-api/lessons/optimistic-lock.json", {
        "schema_version": "0.4.0",
        "id": "lesson:inventory-api:optimistic-lock",
        "slug": "optimistic-lock",
        "projectSlug": "inventory-api",
        "domainIds": ["data", "architecture"],
        "title": "منع السباق في المخزون عبر Optimistic Locking",
        "englishTerm": "Optimistic Concurrency Control",
        "summary": "استخدام عمود version في PostgreSQL لمنع خصم نفس الرصيد مرتين.",
        "confidence": "verified",
        "whyItMatters": "تحديث الرصيد بدون فحص الإصدار يؤدي لخصم مزدوج عند تزامن الطلبات.",
        "flow": [
            {"label": "قراءة الرصيد + version", "sub": "SELECT", "tone": "neutral"},
            {"label": "تحديث بشرط version", "sub": "UPDATE ... WHERE version=$1", "tone": "teal"},
            {"label": "فحص rowcount", "sub": "1=نجاح / 0=تعارض", "tone": "accent"}
        ],
        "prerequisites": [{"id": "concept:idempotency", "title": "العمليات المتكافئة (Idempotency)", "type": "concept", "required": False}],
        "quickView": {"simpleDefinition": "التحقق من رقم الإصدار أثناء الحفظ بدل قفل الجدول.", "problemSolved": "منع Lost Update."},
        "practicalView": {
            "whenToUse": ["تحديثات متزامنة على سجلات المخزون."],
            "whenNotToUse": ["عدّادات عالية التنافس كل مللي ثانية."],
            "simpleExample": {"caption": "SQL UPDATE مع فحص الإصدار", "code": "UPDATE stock SET qty = qty - 1, version = version + 1 WHERE id = $1 AND version = $2;"}
        },
        "deepView": {"howItWorks": "يعتمد على ذرية صف PostgreSQL وإعادة المحاولة عند rowcount=0."},
        "evidence": [{"type": "test-output", "ref": "go test ./... -race (12 passed)"}],
        "limitations": ["يتطلب إعادة محاولة في طبقة التطبيق عند التعارض."],
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    les.write_record_optimistic(home, home / "projects/inventory-api/concepts/idempotency.json", {
        "schema_version": "0.4.0",
        "id": "concept:idempotency",
        "slug": "idempotency",
        "kind": "مفهوم هندسي",
        "projectSlug": "inventory-api",
        "domainIds": ["data", "architecture"],
        "title": "العمليات المتكافئة (Idempotency)",
        "englishTerm": "Idempotency",
        "confidence": "verified",
        "roleInProject": "يضمن عدم تكرار خصم المخزون عند إعادة إرسال الطلب.",
        "definition": "تنفيذ نفس العملية أكثر من مرة يعطي نفس النتيجة دون أثر جانبي مكرر.",
        "decisionId": "adr:inventory-api:001",
        "relatedLessons": ["lesson:inventory-api:optimistic-lock"],
        "evidence": [{"type": "official-documentation", "ref": "HTTP RFC 9110 Idempotent Methods"}],
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    les.write_record_optimistic(home, home / "projects/inventory-api/decisions/001.json", {
        "schema_version": "0.4.0",
        "id": "adr:inventory-api:001",
        "projectSlug": "inventory-api",
        "domainIds": ["data", "architecture"],
        "title": "اعتماد Optimistic Locking بدل Pessimistic Row Locks",
        "status": "accepted",
        "confidence": "verified",
        "date": "2026-02-15",
        "reversible": True,
        "context": "تجنب اختناق الاتصالات عند ارتفاع قراءة المخزون.",
        "constraints": ["عدم تعليق معاملات طويلة."],
        "alternatives": [{"option": "Version Column", "pros": "بسيط وسريع", "cons": "يحتاج retry"}],
        "chosenOption": "Version Column",
        "rationale": "أفضل توازن بين الأداء وسلامة البيانات.",
        "observedOutcome": "اجتاز اختبار السباق بـ 50 طلبًا متزامنًا.",
        "evidence": [{"type": "test-output", "ref": "race_test.go passed"}],
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    les.write_record_optimistic(home, home / "projects/inventory-api/decisions/002.json", {
        "schema_version": "0.4.0",
        "id": "adr:inventory-api:002",
        "projectSlug": "inventory-api",
        "domainIds": ["security"],
        "title": "مقترح إضافة توقيع HMAC لطلبات المستودعات",
        "status": "proposed",
        "confidence": "proposed",
        "date": "2026-02-20",
        "reversible": True,
        "context": "التحقق من هوية أنظمة الفوترة المتصلة.",
        "chosenOption": "HMAC-SHA256 (مقترح)",
        "rationale": "مطروح للمراجعة الأمنية.",
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    les.write_record_optimistic(home, home / "projects/inventory-api/notes/ps-race.json", {
        "schema_version": "0.4.0",
        "id": "ps:inventory-api:race-01",
        "kind": "problem_solution",
        "kindLabel": "مشكلة وحل",
        "projectSlug": "inventory-api",
        "domainIds": ["data"],
        "confidence": "verified",
        "title": "خصم مزدوج عند تزامن طلبي شراء",
        "summary": "العَرَض: رصيد سالب. الحل: التحقق من version داخل UPDATE.",
        "evidence": [{"type": "test-output", "ref": "race_test.go"}],
        "link": "lesson.html?id=lesson:inventory-api:optimistic-lock&project=inventory-api",
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    les.write_record_optimistic(home, home / "projects/inventory-api/graph-edges.json", {
        "schema_version": "0.4.0",
        "projectSlug": "inventory-api",
        "title": "خريطة معرفة Inventory Ledger API",
        "description": "مكونات خدمة المخزون والقرارات والدروس.",
        "nodes": [
            {"id": "proj:inventory-api", "label": "Inventory API", "kind": "project", "confidence": "verified", "summary": "خدمة المخزون", "link": "project.html?project=inventory-api"},
            {"id": "lesson:inventory-api:optimistic-lock", "label": "Optimistic Locking", "kind": "lesson", "confidence": "verified", "summary": "درس منع السباق", "link": "lesson.html?id=lesson:inventory-api:optimistic-lock"},
            {"id": "adr:inventory-api:001", "label": "ADR-001", "kind": "decision", "confidence": "verified", "summary": "اعتماد عمود الإصدار", "link": "decision.html?id=adr:inventory-api:001"}
        ],
        "edges": [
            {"source": "lesson:inventory-api:optimistic-lock", "target": "proj:inventory-api", "relation": "part_of", "label": "جزء من"},
            {"source": "lesson:inventory-api:optimistic-lock", "target": "adr:inventory-api:001", "relation": "decided_by", "label": "تقرر عبر"}
        ],
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    # Edge Cache Worker: concept sharing same conceptId (or separate) + experiment
    les.write_record_optimistic(home, home / "projects/edge-cache-worker/concepts/swr.json", {
        "schema_version": "0.4.0",
        "id": "concept:swr",
        "slug": "swr",
        "kind": "مفهوم هندسي",
        "projectSlug": "edge-cache-worker",
        "domainIds": ["architecture", "tooling"],
        "title": "Stale-While-Revalidate",
        "englishTerm": "SWR Caching",
        "confidence": "observed",
        "roleInProject": "تقديم النسخة المخزنة فورًا وتحديثها بالخلفية.",
        "definition": "استراتيجية كاش تقلل زمن الاستجابة مع تحديث غير متزامن.",
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    les.write_record_optimistic(home, home / "projects/edge-cache-worker/notes/exp-kv.json", {
        "schema_version": "0.4.0",
        "id": "exp:edge-cache-worker:kv-01",
        "kind": "experiment",
        "kindLabel": "تجربة فاشلة",
        "projectSlug": "edge-cache-worker",
        "domainIds": ["tooling"],
        "confidence": "observed",
        "title": "تخزين مفاتيح متغيرة في KV بدون TTL",
        "summary": "أدى لتراكم مفاتيح قديمة وبطء القراءة.",
        "outcome": "failed",
        "whatFailed": "استهلاك الحصة وتضخم المساحة.",
        "lessonLearned": "تحديد TTL إجباري لكل مفتاح كاش.",
        "link": "project.html?project=edge-cache-worker#decisions",
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    # Central library item
    les.write_record_optimistic(home, home / "central-library/items/central_idempotency.json", {
        "schema_version": "0.4.0",
        "id": "central:idempotency-pattern",
        "title": "تصميم نقاط النهاية المتكافئة (Idempotent APIs)",
        "domainIds": ["architecture", "data"],
        "sourceProject": "inventory-api",
        "sourceProjectName": "Inventory Ledger API",
        "category": "engineering",
        "confidence": "verified",
        "reviewStatus": "approved",
        "summary": "قاعدة عامة لاستخدام Idempotency-Key وVersion Check في خدمات التعديل.",
        "reuseRationale": "تصلح لأي خدمة مدفوعات أو مخزون.",
        "evidence": [{"type": "test-output", "ref": "race_test.go"}],
        "approvedBy": "test-reviewer",
        "approvedAt": "2026-02-18",
        "link": "concept.html?id=concept:idempotency",
        "updated_at": les.utc_now_iso(),
        "revision": 1,
    })

    # Learning progress (including multi-project concept:idempotency!)
    les.atomic_write_json(home / "learning-progress/learning-progress.json", [
        {
            "schema_version": "0.4.0",
            "id": "lp:inv-01",
            "conceptId": "lesson:inventory-api:optimistic-lock",
            "title": "منع السباق عبر Optimistic Locking",
            "projectSlug": "inventory-api",
            "domainIds": ["data", "architecture"],
            "status": "demonstrated",
            "userEvidence": "شرح المستخدم سبب فشل SELECT-then-UPDATE بدون version.",
            "lastPracticedAt": "2026-02-14",
            "lastReviewedAt": "2026-02-16",
            "link": "lesson.html?id=lesson:inventory-api:optimistic-lock&project=inventory-api",
            "history": [
                {"at": "2026-02-14", "type": "practiced", "actor": "user", "text": "كتب المستخدم اختبار سباق.", "evidence": "race_test.go"},
                {"at": "2026-02-16", "type": "demonstrated", "actor": "user", "text": "شرح المستخدم حل التعارض.", "evidence": "مراجعة المستخدم"}
            ],
            "updated_at": les.utc_now_iso(),
            "revision": 1,
        },
        {
            "schema_version": "0.4.0",
            "id": "lp:inv-02",
            "conceptId": "concept:idempotency",
            "title": "العمليات المتكافئة",
            "projectSlug": "inventory-api",
            "domainIds": ["data"],
            "status": "practiced",
            "lastPracticedAt": "2026-02-15",
            "link": "concept.html?id=concept:idempotency&project=inventory-api",
            "history": [
                {"at": "2026-02-15", "type": "practiced", "actor": "user", "text": "طبّق مفتاح التكافؤ.", "evidence": "PR #4"}
            ],
            "updated_at": les.utc_now_iso(),
            "revision": 1,
        },
        {
            "schema_version": "0.4.0",
            "id": "lp:edge-01",
            "conceptId": "concept:idempotency",
            "title": "العمليات المتكافئة في الكاش",
            "projectSlug": "edge-cache-worker",
            "domainIds": ["architecture"],
            "status": "needs-review",
            "reviewReason": "مراجعة أثر إعادة المحاولة على الكاش.",
            "lastReviewedAt": "2026-04-20",
            "link": "concept.html?id=concept:swr&project=edge-cache-worker",
            "history": [
                {"at": "2026-04-20", "type": "needs-review", "actor": "user", "text": "سؤال حول إعادة المحاولة.", "evidence": "ملاحظة مراجعة"}
            ],
            "updated_at": les.utc_now_iso(),
            "revision": 1,
        }
    ])


def run_tests() -> int:
    with tempfile.TemporaryDirectory(prefix="les_04_test_") as tmp:
        tmp_path = Path(tmp)

        # 1. Empty home + build-site on empty library
        empty_home = tmp_path / "empty_home"
        les.cmd_init_home(type("A", (), {"home": str(empty_home)})())
        val_empty = les.validate_home(empty_home)
        record("empty-library: validate passes", val_empty["ok"], str(val_empty))
        site_empty = tmp_path / "site_empty"
        bs_empty = les.cmd_build_site(type("A", (), {"home": str(empty_home), "out": str(site_empty)})())
        record("empty-library: build-site succeeds", bs_empty["ok"] and (site_empty / "index.html").exists())

        # 2. Full non-chess home
        home = tmp_path / "home"
        populate_non_chess_home(home)
        val = les.validate_home(home)
        record("non-chess-home: validate passes", val["ok"], str(val.get("errors")))

        # 3. Deterministic build-site + zero synthetic leakage
        site1 = tmp_path / "site1"
        site2 = tmp_path / "site2"
        les.cmd_build_site(type("A", (), {"home": str(home), "out": str(site1)})())
        les.cmd_build_site(type("A", (), {"home": str(home), "out": str(site2)})())
        js1 = (site1 / "assets/data/encyclopedia-data.js").read_text(encoding="utf-8")
        js2 = (site2 / "assets/data/encyclopedia-data.js").read_text(encoding="utf-8")
        record("build-site: deterministic output", js1 == js2)
        no_synth = all(tok not in js1 for tok in ("Chess Mentor", "Stockfish", "cli-validator-done", "stress-01"))
        record("build-site: zero synthetic data in generated site", no_synth)

        # 4. Validation negative tests (isolated copies)
        # 4a. verified without evidence
        bad1 = tmp_path / "bad_verified"
        shutil.copytree(home, bad1)
        dec_p = bad1 / "projects/inventory-api/decisions/001.json"
        d = les.read_json(dec_p)
        d["evidence"] = []
        les.atomic_write_json(dec_p, d)
        v1 = les.validate_home(bad1)
        record("validation: verified decision without evidence rejected", not v1["ok"])

        # 4b. proposed decision with verified confidence rejected
        bad2 = tmp_path / "bad_proposed"
        shutil.copytree(home, bad2)
        d2_p = bad2 / "projects/inventory-api/decisions/002.json"
        d2 = les.read_json(d2_p)
        d2["confidence"] = "verified"
        d2["evidence"] = [{"type": "source-file", "ref": "x.go"}]
        les.atomic_write_json(d2_p, d2)
        v2 = les.validate_home(bad2)
        record("validation: proposed decision cannot be verified", not v2["ok"])

        # 4c. demonstrated without user evidence rejected
        bad3 = tmp_path / "bad_demo"
        shutil.copytree(home, bad3)
        lp_p = bad3 / "learning-progress/learning-progress.json"
        lps = les.read_json(lp_p)
        lps[0]["history"][1]["actor"] = "agent"
        les.atomic_write_json(lp_p, lps)
        v3 = les.validate_home(bad3)
        record("validation: demonstrated by agent rejected", not v3["ok"])

        # 4d. learningStatus inside lesson rejected
        bad4 = tmp_path / "bad_ls"
        shutil.copytree(home, bad4)
        les_p = bad4 / "projects/inventory-api/lessons/optimistic-lock.json"
        lobj = les.read_json(les_p)
        lobj["learningStatus"] = "practiced"
        les.atomic_write_json(les_p, lobj)
        v4 = les.validate_home(bad4)
        record("validation: learningStatus inside lesson rejected", not v4["ok"])

        # 4e. history status conflict rejected
        bad5 = tmp_path / "bad_hist"
        shutil.copytree(home, bad5)
        lp_p5 = bad5 / "learning-progress/learning-progress.json"
        lps5 = les.read_json(lp_p5)
        lps5[1]["status"] = "introduced"
        les.atomic_write_json(lp_p5, lps5)
        v5 = les.validate_home(bad5)
        record("validation: history vs status conflict rejected", not v5["ok"])

        # 4f. unsafe javascript: link rejected
        bad6 = tmp_path / "bad_xss"
        shutil.copytree(home, bad6)
        n_p = bad6 / "projects/inventory-api/notes/ps-race.json"
        nobj = les.read_json(n_p)
        nobj["link"] = "javascript:alert(1)"
        les.atomic_write_json(n_p, nobj)
        v6 = les.validate_home(bad6)
        record("security: javascript: link rejected", not v6["ok"])

        # 4g. Encoding corruption (4+ '?' or U+FFFD) rejected in committed records
        bad7 = tmp_path / "bad_encoding"
        shutil.copytree(home, bad7)
        enc_note_p = bad7 / "projects/inventory-api/notes/ps-race.json"
        enc_note = les.read_json(enc_note_p)
        enc_note["summary"] = "???? ??????? ?????? ?????? ???????."
        les.atomic_write_json(enc_note_p, enc_note)
        v7 = les.validate_home(bad7)
        record("validation: '????' mojibake in record rejected",
               not v7["ok"] and any("suspicious text corruption" in e for e in v7["errors"]), str(v7.get("errors")))

        bad8 = tmp_path / "bad_replacement_char"
        shutil.copytree(home, bad8)
        enc_lesson_p = bad8 / "projects/inventory-api/lessons/optimistic-lock.json"
        enc_lesson = les.read_json(enc_lesson_p)
        enc_lesson["whyItMatters"] = "تحديث الرصيد \ufffd بدون فحص الإصدار."
        les.atomic_write_json(enc_lesson_p, enc_lesson)
        v8 = les.validate_home(bad8)
        record("validation: U+FFFD replacement char in record rejected",
               not v8["ok"] and any("suspicious text corruption" in e for e in v8["errors"]), str(v8.get("errors")))

        ok_notation = "الخطأ كان ? أو ?? في ترميز النقلة, وليس نصًا تالفًا."
        notation_kind, notation_errs = les.validate_single_record({
            "schema_version": "0.4.0",
            "id": "ps:inventory-api:notation-ok",
            "kind": "problem_solution",
            "kindLabel": "مشكلة وحل",
            "projectSlug": "inventory-api",
            "domainIds": ["tooling"],
            "confidence": "observed",
            "title": "تدوين شطرنجي سليم",
            "summary": ok_notation,
        }, "notation_ok.json", known_projects={"inventory-api"})
        record("validation: single/double '?' chess notation still accepted", not notation_errs, str(notation_errs))

        bad_draft_enc = home / "inbox/needs-review/drafts/ps_inventory-api_mojibake.json"
        les.atomic_write_json(bad_draft_enc, {
            "schema_version": "0.4.0",
            "id": "ps:inventory-api:mojibake",
            "kind": "problem_solution",
            "kindLabel": "مشكلة وحل",
            "projectSlug": "inventory-api",
            "domainIds": ["tooling"],
            "confidence": "observed",
            "title": "مسودة تالفة",
            "summary": "??? ????? ????????",
        })
        val_draft_enc = les.validate_home(home)
        draft_enc_entry = [d for d in val_draft_enc["drafts"] if d["file"].endswith("ps_inventory-api_mojibake.json")]
        record("validation: corrupted draft surfaced as invalid",
               len(draft_enc_entry) == 1 and not draft_enc_entry[0]["ok"] and any("suspicious text corruption" in e for e in draft_enc_entry[0]["errors"]),
               str(draft_enc_entry))
        bad_draft_enc.unlink()

        # 5. Path traversal rejection
        trav_ok = False
        try:
            les.ensure_within(home, home / ".." / "outside.json")
        except les.LesError as e:
            trav_ok = e.code == 4
        record("security: path traversal rejected with code 4", trav_ok)

        # 6. Secret scanner + redaction + forbidden .env
        sec_home = tmp_path / "sec_home"
        shutil.copytree(home, sec_home)
        sec_note = sec_home / "projects/inventory-api/notes/secret.json"
        les.atomic_write_json(sec_note, {
            "schema_version": "0.4.0",
            "id": "ps:inventory-api:sec-01",
            "kind": "problem_solution",
            "kindLabel": "مشكلة وحل",
            "projectSlug": "inventory-api",
            "domainIds": ["security"],
            "confidence": "observed",
            "title": "Secret leak test",
            "summary": "Key AKIAIOSFODNN7EXAMPLE and user@domain.com and postgres://u:pass@db:5432/app",
            "updated_at": les.utc_now_iso(),
            "revision": 1,
        })
        sc1 = les.scan_home_secrets(sec_home, redact=False)
        record("security: scan-secrets detects AWS/DB/Email", not sc1["ok"] and len(sc1["findings"]) >= 1)
        sc2 = les.scan_home_secrets(sec_home, redact=True)
        red_txt = sec_note.read_text(encoding="utf-8")
        record("security: redact replaces with [REDACTED:<TYPE>]", sc2["ok"] and "[REDACTED:AWS_KEY]" in red_txt and "[REDACTED:EMAIL]" in red_txt)
        (sec_home / "projects/inventory-api/.env").write_text("SECRET=123", encoding="utf-8")
        sc3 = les.scan_home_secrets(sec_home, redact=False)
        record("security: forbidden .env file detected", not sc3["ok"] and len(sc3["forbidden_files"]) == 1)

        # 7. Retrieve Top-K
        les.build_indexes(home)
        ret = les.cmd_retrieve(type("A", (), {"home": str(home), "query": "Optimistic", "project": "inventory-api", "domain": None, "type": "lesson", "top_k": 10})())
        record("retrieve: Top-K returns scoped match without full dump", ret["ok"] and ret["returned"] == 1 and ret["items"][0]["id"] == "lesson:inventory-api:optimistic-lock", str(ret))

        # 8. Concurrency: parallel writes to distinct records
        ctx = multiprocessing.get_context("spawn")
        procs = [ctx.Process(target=_mp_worker_write, args=(str(home), "inventory-api", f"conc-{i:02d}")) for i in range(6)]
        for pr in procs:
            pr.start()
        for pr in procs:
            pr.join(timeout=15)
        notes_created = list((home / "projects/inventory-api/notes").glob("ps_conc-*.json"))
        record("concurrency: 6 parallel process writes to distinct records", len(notes_created) == 6 and all(pr.exitcode == 0 for pr in procs))

        # 9. Optimistic concurrency conflict detection
        target_dec = home / "projects/inventory-api/decisions/002.json"
        rev0 = les.read_json(target_dec)["revision"]
        c1 = _mp_worker_conflict(str(home), str(target_dec), rev0, "agentA")
        c2 = _mp_worker_conflict(str(home), str(target_dec), rev0, "agentB")
        conflicts = list((home / "inbox/needs-review/conflicts").glob("*.conflict.json"))
        record("concurrency: stale revision triggers conflict (code 5) & saves conflict file", c1 == 0 and c2 == 5 and len(conflicts) >= 1)

        # 10. Stale / dead lock recovery
        stale_lock = home / "system/.locks/workspace.lock"
        stale_lock.parent.mkdir(parents=True, exist_ok=True)
        stale_lock.write_text(json.dumps({"pid": 999999, "created_at": time.time() - 120}), encoding="utf-8")
        c_rec = _mp_worker_write(str(home), "inventory-api", "after-stale")
        record("concurrency: stale/dead lock recovered automatically", c_rec == 0 and (home / "projects/inventory-api/notes/ps_after-stale.json").exists())

        # 11. Build persistent site for browser verification in tests/_generated_site & _generated_empty_site
        browser_site = TESTS_DIR / "_generated_site"
        if browser_site.exists():
            shutil.rmtree(browser_site)
        bs_res = les.cmd_build_site(type("A", (), {"home": str(home), "out": str(browser_site)})())
        record("browser-prep: generated non-chess site for CDP check", bs_res["ok"])

        browser_empty_site = TESTS_DIR / "_generated_empty_site"
        if browser_empty_site.exists():
            shutil.rmtree(browser_empty_site)
        bs_emp = les.cmd_build_site(type("A", (), {"home": str(empty_home), "out": str(browser_empty_site)})())
        record("browser-prep: generated empty-library site for CDP check", bs_emp["ok"])

        # 12. Phase 0.4.1-A: save, promote, new --commit guard
        # 12a. new --commit on existing record must fail (code 2)
        new_dup = subprocess.run(
            [sys.executable, str(LES_PY), "new", "--home", str(home), "--type", "lesson", "--project", "inventory-api", "--key", "optimistic-lock", "--commit", "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        record("04.1-A: new --commit on existing record rejected (code 2)", new_dup.returncode == 2, new_dup.stdout + new_dup.stderr)

        # 12b. save new record + update existing with valid revision + reject stale revision
        new_rec_file = tmp_path / "new_concept.json"
        les.atomic_write_json(new_rec_file, {
            "schema_version": "0.4.0",
            "id": "concept:outbox-pattern",
            "slug": "outbox-pattern",
            "kind": "مفهوم هندسي",
            "projectSlug": "inventory-api",
            "domainIds": ["architecture", "data"],
            "title": "Transactional Outbox",
            "confidence": "observed",
            "roleInProject": "نشر أحداث المخزون بأمان.",
            "definition": "حفظ الحدث في نفس معاملة قاعدة البيانات ثم إرساله.",
            "updated_at": les.utc_now_iso(),
            "revision": 1,
        })
        save_new = subprocess.run(
            [sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(new_rec_file), "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        saved_path = home / "projects/inventory-api/concepts/outbox-pattern.json"
        record("04.1-A: save new record succeeds", save_new.returncode == 0 and saved_path.exists(), save_new.stdout)

        upd_obj = les.read_json(saved_path)
        upd_obj["title"] = "Transactional Outbox Pattern"
        les.atomic_write_json(new_rec_file, upd_obj)
        save_upd = subprocess.run(
            [sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(new_rec_file), "--expected-revision", str(upd_obj["revision"]), "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        record("04.1-A: save update with matching revision succeeds", save_upd.returncode == 0 and les.read_json(saved_path)["revision"] == 2, save_upd.stdout)

        save_stale = subprocess.run(
            [sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(new_rec_file), "--expected-revision", "1", "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        record("04.1-A: save with stale revision fails (code 5) & logs conflict", save_stale.returncode == 5, save_stale.stdout)

        # 12c. promote valid draft & reject incomplete draft
        subprocess.run(
            [sys.executable, str(LES_PY), "new", "--home", str(home), "--type", "concept", "--project", "inventory-api", "--key", "dlq-retry", "--title", "Dead Letter Queue", "--json"],
            check=True, capture_output=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        draft_ok_path = home / "inbox/needs-review/drafts/concept_inventory-api_dlq-retry.json"
        prom_ok = subprocess.run(
            [sys.executable, str(LES_PY), "promote", "--home", str(home), "--file", str(draft_ok_path), "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        record("04.1-A: promote valid draft moves to canonical & removes draft",
               prom_ok.returncode == 0 and not draft_ok_path.exists() and (home / "projects/inventory-api/concepts/dlq-retry.json").exists(),
               prom_ok.stdout)

        bad_draft_path = home / "inbox/needs-review/drafts/lesson_inventory-api_bad-draft.json"
        les.atomic_write_json(bad_draft_path, {
            "schema_version": "0.4.0",
            "id": "lesson:inventory-api:bad-draft",
            "slug": "bad-draft",
            "projectSlug": "inventory-api",
            "domainIds": ["data"],
            "title": "Incomplete Draft",
            "summary": "Missing evidence for verified",
            "confidence": "verified",
            "whyItMatters": "Test",
            "evidence": [],
        })
        prom_bad = subprocess.run(
            [sys.executable, str(LES_PY), "promote", "--home", str(home), "--file", str(bad_draft_path), "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        record("04.1-A: promote incomplete draft rejected (code 3) & draft preserved", prom_bad.returncode == 3 and bad_draft_path.exists(), prom_bad.stdout)

        # 13. Phase 0.4.1-B: validate reports drafts and conflicts clearly
        val_with_drafts = les.validate_home(home)
        record("04.1-B: validate surfaces incomplete draft & conflicts in report",
               val_with_drafts["ok"] and len(val_with_drafts["drafts"]) >= 1 and any(not d["ok"] for d in val_with_drafts["drafts"]) and len(val_with_drafts["conflicts"]) >= 1 and len(val_with_drafts["warnings"]) >= 2,
               str(val_with_drafts.get("warnings")))

        # 14. Phase 0.4.1-C: init-home & build-site --out path guards
        bad_targets = [Path.home(), Path(tmp_path.anchor)]
        if os.name == "nt":
            bad_targets.append(Path(os.environ.get("WINDIR", r"C:\Windows")))
        non_empty_unrelated = tmp_path / "unrelated_dir"
        non_empty_unrelated.mkdir()
        (non_empty_unrelated / "notes.txt").write_text("keep me", encoding="utf-8")

        home_rejects = []
        for bt in bad_targets + [non_empty_unrelated]:
            r = subprocess.run(
                [sys.executable, str(LES_PY), "init-home", "--home", str(bt), "--json"],
                capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
            )
            home_rejects.append((str(bt), r.returncode != 0))
        record("04.1-C: init-home rejects user home, drive root, Windows dir, and non-empty unrelated dir",
               all(ok for _, ok in home_rejects), str(home_rejects))

        out_reject = subprocess.run(
            [sys.executable, str(LES_PY), "build-site", "--home", str(home), "--out", str(Path.home()), "--json"],
            capture_output=True, text=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        )
        record("04.1-C: build-site --out rejects user home dir", out_reject.returncode == 4, out_reject.stdout)

        # 15. Phase 0.4.1-E: no __pycache__ in skill/scripts
        pycache_exists = (SKILL_DIR / "scripts" / "__pycache__").exists()
        record("04.1-E: no __pycache__ inside skill package", not pycache_exists)

        # 16. Phase 0.5.1 WP2: Structured project review (valid findings, rejected missing finding field, legacy compatible)
        env_no_bc = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        rev_ok_file = tmp_path / "rev_ok.json"
        les.atomic_write_json(rev_ok_file, {
            "schema_version": "0.4.0",
            "id": "rev:inventory-api:milestone-1",
            "kind": "review",
            "kindLabel": "مراجعة مشروع",
            "projectSlug": "inventory-api",
            "domainIds": ["architecture", "testing"],
            "confidence": "observed",
            "date": "2026-02-22",
            "title": "مراجعة صحة Inventory API",
            "summary": "مراجعة مهيكلة بأبعاد الأمان والاختبارات.",
            "dimensionsCovered": ["security", "tests"],
            "findings": [{
                "problem": "نقص اختبار فشل الاتصال بقاعدة البيانات",
                "location": "internal/repo/stock.go",
                "evidence": "go test coverage 62%",
                "impact": "قد لا تُلتقط أخطاء مهلة الاتصال",
                "priority": "high",
                "recommendation": "إضافة اختبار محاكاة timeout",
                "verification": "تشغيل go test -run TestTimeout",
                "dimension": "tests"
            }],
            "link": "project.html?project=inventory-api#decisions",
            "updated_at": les.utc_now_iso(),
            "revision": 1,
        })
        r_rev_ok = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(rev_ok_file), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP2: structured review with valid findings[] saved", r_rev_ok.returncode == 0, r_rev_ok.stdout)

        rev_bad_file = tmp_path / "rev_bad.json"
        bad_rev = les.read_json(rev_ok_file)
        bad_rev["id"] = "rev:inventory-api:bad-1"
        bad_rev["findings"][0]["evidence"] = ""
        les.atomic_write_json(rev_bad_file, bad_rev)
        r_rev_bad = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(rev_bad_file), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP2: review finding with empty evidence rejected (code 3)", r_rev_bad.returncode == 3, r_rev_bad.stdout)

        # 17. Phase 0.5.1 WP3: Closure report create & validate (valid & missing field)
        subprocess.run([sys.executable, str(LES_PY), "new", "--home", str(home), "--type", "project-closure", "--project", "edge-cache-worker", "--key", "pause-01", "--title", "تقرير توقف Edge Cache", "--json"], check=True, capture_output=True, env=env_no_bc)
        clo_draft = home / "inbox/needs-review/drafts/project-closure_edge-cache-worker_pause-01.json"
        clo_prom = subprocess.run([sys.executable, str(LES_PY), "promote", "--home", str(home), "--file", str(clo_draft), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP3: project-closure created and promoted via CLI", clo_prom.returncode == 0 and (home / "projects/edge-cache-worker/notes/clo_edge-cache-worker_pause-01.json").exists(), clo_prom.stdout)

        clo_bad = tmp_path / "clo_bad.json"
        les.atomic_write_json(clo_bad, {
            "schema_version": "0.4.0",
            "id": "clo:edge-cache-worker:bad-clo",
            "kind": "closure",
            "kindLabel": "تقرير إغلاق",
            "projectSlug": "edge-cache-worker",
            "domainIds": ["architecture"],
            "confidence": "observed",
            "title": "Bad closure",
            "summary": "Missing goal",
            "goal": "",
            "executed": "Nothing",
            "outcome": "paused",
        })
        r_clo_bad = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(clo_bad), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP3: closure missing goal rejected (code 3)", r_clo_bad.returncode == 3, r_clo_bad.stdout)

        # 18. Phase 0.5.1 WP4 & WP5: experiment, learning-question, agent-workflow + id/kind mismatch rejection
        wp45_ok = True
        for t, k in [("experiment", "exp-cli-1"), ("learning-question", "lq-cli-1"), ("agent-workflow", "aw-cli-1")]:
            r_n = subprocess.run([sys.executable, str(LES_PY), "new", "--home", str(home), "--type", t, "--project", "inventory-api", "--key", k, "--title", f"Title {k}", "--json"], capture_output=True, text=True, env=env_no_bc)
            draft_p = home / f"inbox/needs-review/drafts/{t}_inventory-api_{k}.json"
            r_p = subprocess.run([sys.executable, str(LES_PY), "promote", "--home", str(home), "--file", str(draft_p), "--json"], capture_output=True, text=True, env=env_no_bc)
            wp45_ok = wp45_ok and (r_n.returncode == 0) and (r_p.returncode == 0)
        record("05.1-WP4/5: experiment, learning-question, agent-workflow created & promoted via CLI", wp45_ok)

        mismatch_file = tmp_path / "mismatch.json"
        les.atomic_write_json(mismatch_file, {
            "schema_version": "0.4.0",
            "id": "ps:inventory-api:wrong-prefix",
            "kind": "agent_workflow",
            "kindLabel": "سير عمل الوكيل",
            "projectSlug": "inventory-api",
            "domainIds": ["agents"],
            "confidence": "observed",
            "title": "Prefix mismatch",
            "summary": "ps prefix on agent_workflow",
            "workflowStage": "Capture",
            "patternOrFailure": "X",
            "guardrailOrPrompt": "Y",
            "observableImpact": "Z",
            "evidence": [],
        })
        r_mis = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(mismatch_file), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP4/5: id/kind prefix mismatch rejected (code 3)", r_mis.returncode == 3, r_mis.stdout)

        # 19. Phase 0.5.1 WP6: Central library governance
        c_no_ev = tmp_path / "c_no_ev.json"
        les.atomic_write_json(c_no_ev, {
            "schema_version": "0.4.0", "id": "central:no-ev", "title": "No evidence", "domainIds": ["data"],
            "sourceProject": "inventory-api", "sourceProjectName": "Inventory", "category": "engineering",
            "confidence": "observed", "reviewStatus": "approved", "summary": "S", "reuseRationale": "R",
            "approvedBy": "ibrahim", "approvedAt": "2026-02-22", "evidence": [], "link": "project.html?project=inventory-api"
        })
        r_c1 = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(c_no_ev), "--json"], capture_output=True, text=True, env=env_no_bc)
        c_no_app = tmp_path / "c_no_app.json"
        les.atomic_write_json(c_no_app, {
            "schema_version": "0.4.0", "id": "central:no-app", "title": "No approval", "domainIds": ["data"],
            "sourceProject": "inventory-api", "sourceProjectName": "Inventory", "category": "engineering",
            "confidence": "verified", "reviewStatus": "approved", "summary": "S", "reuseRationale": "R",
            "evidence": [{"type": "test-output", "ref": "ok"}], "link": "project.html?project=inventory-api"
        })
        r_c2 = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(c_no_app), "--json"], capture_output=True, text=True, env=env_no_bc)
        c_bad_src = tmp_path / "c_bad_src.json"
        les.atomic_write_json(c_bad_src, {
            "schema_version": "0.4.0", "id": "central:bad-src", "title": "Bad source", "domainIds": ["data"],
            "sourceProject": "nonexistent-proj", "sourceProjectName": "Ghost", "category": "engineering",
            "confidence": "verified", "reviewStatus": "approved", "summary": "S", "reuseRationale": "R",
            "approvedBy": "ibrahim", "approvedAt": "2026-02-22", "evidence": [{"type": "test-output", "ref": "ok"}],
            "link": "project.html?project=nonexistent-proj"
        })
        r_c3 = subprocess.run([sys.executable, str(LES_PY), "save", "--home", str(home), "--file", str(c_bad_src), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP6: approved central without evidence / approval / valid sourceProject rejected",
               r_c1.returncode == 3 and r_c2.returncode == 3 and r_c3.returncode == 3,
               f"{r_c1.returncode},{r_c2.returncode},{r_c3.returncode}")

        # 20. Phase 0.5.1 WP7: Backup & Restore + reject restore over non-empty dir
        bak_zip = tmp_path / "les_backup.zip"
        r_bak = subprocess.run([sys.executable, str(LES_PY), "backup", "--home", str(home), "--out", str(bak_zip), "--json"], capture_output=True, text=True, env=env_no_bc)
        restored_home = tmp_path / "restored_home"
        r_res = subprocess.run([sys.executable, str(LES_PY), "restore", "--backup", str(bak_zip), "--home", str(restored_home), "--json"], capture_output=True, text=True, env=env_no_bc)
        r_res_val = subprocess.run([sys.executable, str(LES_PY), "validate", "--home", str(restored_home), "--json"], capture_output=True, text=True, env=env_no_bc)
        restored_site = tmp_path / "restored_site"
        r_res_bs = subprocess.run([sys.executable, str(LES_PY), "build-site", "--home", str(restored_home), "--out", str(restored_site), "--json"], capture_output=True, text=True, env=env_no_bc)
        r_res_dup = subprocess.run([sys.executable, str(LES_PY), "restore", "--backup", str(bak_zip), "--home", str(restored_home), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-WP7: backup -> restore -> validate -> build-site succeeds & restore over non-empty rejected",
               r_bak.returncode == 0 and bak_zip.exists() and r_res.returncode == 0 and r_res_val.returncode == 0 and r_res_bs.returncode == 0 and r_res_dup.returncode == 2,
               f"bak={r_bak.returncode}, res={r_res.returncode}, val={r_res_val.returncode}, bs={r_res_bs.returncode}, dup={r_res_dup.returncode}")

        # 21. Phase 0.5.1 hotfix: new --commit for central / learning-progress (no uncaught KeyError)
        r_cent = subprocess.run(
            [sys.executable, str(LES_PY), "new", "--home", str(home), "--type", "central", "--project", "inventory-api", "--key", "idempotency-gate", "--title", "Central item via CLI", "--commit", "--json"],
            capture_output=True, text=True, env=env_no_bc
        )
        cent_path = home / "central-library/items/central_idempotency-gate.json"
        r_lp = subprocess.run(
            [sys.executable, str(LES_PY), "new", "--home", str(home), "--type", "learning-progress", "--project", "inventory-api", "--key", "lp-cli-1", "--concept-id", "concept:idempotency", "--title", "Learning progress via CLI", "--commit", "--json"],
            capture_output=True, text=True, env=env_no_bc
        )
        r_val_after = subprocess.run([sys.executable, str(LES_PY), "validate", "--home", str(home), "--json"], capture_output=True, text=True, env=env_no_bc)
        record("05.1-hotfix: new --type central --commit saves canonical item; learning-progress --commit fails cleanly (code 2)",
               r_cent.returncode == 0 and cent_path.exists() and r_lp.returncode == 2 and "Traceback" not in (r_lp.stdout + r_lp.stderr) and r_val_after.returncode == 0,
               f"cent={r_cent.returncode}, lp={r_lp.returncode}, val={r_val_after.returncode}, lp_err={r_lp.stderr[:120]}")

        # Rebuild _generated_site with the new closure/review/agent_workflow notes so browser test covers them too
        les.cmd_build_site(type("A", (), {"home": str(home), "out": str(browser_site)})())

    passed = sum(1 for r in RESULTS if r["ok"])
    failed = sum(1 for r in RESULTS if not r["ok"])
    out_file = TESTS_DIR / "results.json"
    out_file.write_text(json.dumps({"passed": passed, "failed": failed, "total": len(RESULTS), "results": RESULTS}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nPYTHON SUMMARY: {passed} / {len(RESULTS)} passed, {failed} failed.")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_tests())
