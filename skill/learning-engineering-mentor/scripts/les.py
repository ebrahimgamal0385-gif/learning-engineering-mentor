#!/usr/bin/env python3
"""
les.py — Deterministic CLI for Learning Engineering Mentor (Phase 0.4)
Python 3.10+ standard library only. No shell=True, no network calls.
Exit codes:
  0 = success
  2 = usage / missing path / argument error
  3 = validation error (schema, evidence, history consistency, refs, unsafe link)
  4 = security error (secret/PII detected, forbidden file, path traversal)
  5 = concurrency error (lock timeout or optimistic concurrency conflict)
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import re
import shutil
import sys
import tempfile
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA_VERSION = "0.4.0"
DEFAULT_DOMAINS = [
    {"id": "architecture", "label": "المعمارية"},
    {"id": "frontend", "label": "الواجهات"},
    {"id": "data", "label": "البيانات"},
    {"id": "security", "label": "الأمان"},
    {"id": "testing", "label": "الاختبار"},
    {"id": "tooling", "label": "الأدوات"},
    {"id": "agents", "label": "الوكلاء"},
]

VALID_CONFIDENCE = {"verified", "observed", "inferred", "proposed", "needs-review", "missing"}
VALID_DECISION_STATUS = {"proposed", "accepted", "deprecated", "superseded"}
VALID_PROJECT_STATUS = {"active", "paused", "completed"}
VALID_LEARNING_STATUS = {"not-started", "introduced", "observed", "practiced", "demonstrated", "needs-review"}
VALID_NOTE_KINDS = {"problem_solution", "experiment", "review", "learning_question", "closure", "agent_workflow"}
NOTE_PREFIX_BY_KIND = {
    "problem_solution": "ps",
    "experiment": "exp",
    "review": "rev",
    "learning_question": "lq",
    "closure": "clo",
    "agent_workflow": "aw",
}
VALID_REVIEW_DIMENSIONS = {
    "organization", "architecture", "tech-debt", "tests", "docs", "security",
    "performance", "change-management", "ai-code-review", "agent-workflow", "risks",
}
VALID_FINDING_PRIORITIES = {"low", "medium", "high", "critical"}
VALID_EVIDENCE_TYPES = {"source-file", "official-documentation", "user-statement", "test-output"}

SLUG_RE = re.compile(r"^[a-z0-9-]+$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
UNSAFE_URL_RE = re.compile(r"^\s*(javascript|data|vbscript):", re.IGNORECASE)
# Mojibake markers: 4+ ASCII question marks in a row (e.g. "????") or the Unicode
# replacement character (U+FFFD). Real chess notation uses single '?'/'??' at most.
CORRUPTION_RE = re.compile(r"\?{4,}|\ufffd")


def find_text_corruption(value: Any, path: str = "") -> list[str]:
    """Return dotted paths of strings containing mojibake markers (4+ '?' or U+FFFD)."""
    hits: list[str] = []
    if isinstance(value, str):
        if CORRUPTION_RE.search(value):
            hits.append(path or "<root>")
    elif isinstance(value, dict):
        for k, v in value.items():
            hits.extend(find_text_corruption(v, f"{path}.{k}" if path else str(k)))
    elif isinstance(value, list):
        for i, v in enumerate(value):
            hits.extend(find_text_corruption(v, f"{path}[{i}]"))
    return hits


def check_text_corruption(rec: Any, rel: str, errors: list[str]) -> None:
    for hit in find_text_corruption(rec):
        errors.append(f"{rel}: suspicious text corruption at '{hit}' (4+ '?' or U+FFFD); re-enter the text as real UTF-8")

FORBIDDEN_FILENAMES = re.compile(r"^(\.env(\..+)?|.*\.(key|pem|p12|pfx))$", re.IGNORECASE)

SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("AWS_KEY", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("OPENAI_KEY", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b")),
    ("GITHUB_TOKEN", re.compile(r"\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b")),
    ("GOOGLE_API_KEY", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("JWT", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")),
    ("PRIVATE_KEY", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("DB_URI", re.compile(r"\b(?:postgres|postgresql|mysql|mongodb|redis)://[^:\s]+:[^@\s]+@[^\s\"']+")),
    ("EMAIL", re.compile(r"\b[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+\b")),
    ("PHONE", re.compile(r"(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)\d{3}[\s-]?\d{4}(?!\d)")),
]


class LesError(Exception):
    def __init__(self, code: int, message: str, detail: Any = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.detail = detail


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def today_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def ensure_within(home: Path, target: Path) -> Path:
    home_res = home.resolve()
    target_res = target.resolve()
    if not target_res.is_relative_to(home_res):
        raise LesError(4, f"Path traversal rejected: {target} escapes {home_res}")
    return target_res


def validate_safe_base_dir(path: Path, kind: str = "home") -> Path:
    """Reject drive roots, user's home dir, Windows system dirs, and unrelated non-empty dirs for init-home."""
    p = path.resolve()
    suggested = str(Path.home() / "LearningEngineeringHome")
    if p == p.parent or len(p.parts) <= 1:
        raise LesError(4, f"Unsafe {kind} path '{p}': filesystem/drive root is forbidden. Use a dedicated folder like '{suggested}'.")
    user_home = Path.home().resolve()
    if p == user_home:
        raise LesError(4, f"Unsafe {kind} path '{p}': user home directory is forbidden. Use a dedicated folder like '{suggested}'.")
    if os.name == "nt":
        sys_roots = [
            Path(os.environ.get("WINDIR", r"C:\Windows")).resolve(),
            Path(os.environ.get("ProgramFiles", r"C:\Program Files")).resolve(),
            Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")).resolve(),
            Path(os.environ.get("ProgramData", r"C:\ProgramData")).resolve(),
        ]
        for sr in sys_roots:
            if p == sr or p.is_relative_to(sr):
                raise LesError(4, f"Unsafe {kind} path '{p}': Windows system directory is forbidden. Use a dedicated folder like '{suggested}'.")
    if kind == "home" and p.exists():
        if not p.is_dir():
            raise LesError(2, f"Invalid home path '{p}': exists and is not a directory.")
        cfg_file = p / "system" / "config.json"
        if not cfg_file.exists():
            entries = list(p.iterdir())
            if entries:
                raise LesError(2, f"Refusing init-home on non-empty unrelated directory '{p}'. Use an empty or dedicated folder like '{suggested}'.")
    return p


def atomic_write_text(target: Path, content: str, backup: bool = False) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    if backup and target.exists():
        bak = target.with_name(target.name + ".bak")
        atomic_write_text(bak, target.read_text(encoding="utf-8"), backup=False)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, target)
    except Exception:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass
        raise


def atomic_write_json(target: Path, data: Any, backup: bool = False) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2, sort_keys=False) + "\n"
    atomic_write_text(target, text, backup=backup)


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        try:
            PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
            STILL_ACTIVE = 259
            handle = ctypes.windll.kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
            if not handle:
                return False
            try:
                exit_code = ctypes.c_ulong()
                ok = ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code))
                return bool(ok and exit_code.value == STILL_ACTIVE)
            finally:
                ctypes.windll.kernel32.CloseHandle(handle)
        except Exception:
            return True
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


class WorkspaceLock:
    """File-based exclusive lock with stale-lock recovery."""

    def __init__(self, home: Path, name: str = "workspace", timeout: float = 10.0, stale_after: float = 30.0) -> None:
        self.locks_dir = ensure_within(home, home / "system" / ".locks")
        self.lock_path = ensure_within(home, self.locks_dir / f"{name}.lock")
        self.timeout = timeout
        self.stale_after = stale_after
        self.acquired = False

    def __enter__(self) -> "WorkspaceLock":
        self.locks_dir.mkdir(parents=True, exist_ok=True)
        deadline = time.monotonic() + self.timeout
        while True:
            try:
                fd = os.open(str(self.lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                try:
                    payload = json.dumps({"pid": os.getpid(), "created_at": time.time()}).encode("utf-8")
                    os.write(fd, payload)
                finally:
                    os.close(fd)
                self.acquired = True
                return self
            except FileExistsError:
                # Check if existing lock is stale or dead
                try:
                    info = json.loads(self.lock_path.read_text(encoding="utf-8"))
                    pid = int(info.get("pid", -1))
                    created = float(info.get("created_at", 0.0))
                    if (time.time() - created > self.stale_after) or (pid > 0 and not is_pid_alive(pid)):
                        try:
                            self.lock_path.unlink()
                            continue
                        except OSError:
                            pass
                except Exception:
                    # Corrupt lock file older than 2s
                    try:
                        if time.time() - self.lock_path.stat().st_mtime > 2.0:
                            self.lock_path.unlink()
                            continue
                    except OSError:
                        pass
                if time.monotonic() >= deadline:
                    raise LesError(5, f"Lock timeout waiting for {self.lock_path.name}")
                time.sleep(0.04)

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        if self.acquired and self.lock_path.exists():
            try:
                self.lock_path.unlink()
            except OSError:
                pass


def load_config(home: Path) -> dict[str, Any]:
    cfg_path = ensure_within(home, home / "system" / "config.json")
    if not cfg_path.exists():
        raise LesError(2, f"Missing config.json at {cfg_path}. Run init-home first.")
    return read_json(cfg_path)


def write_record_optimistic(
    home: Path,
    target: Path,
    data: dict[str, Any],
    expected_revision: int | None = None,
    expected_updated_at: str | None = None,
) -> dict[str, Any]:
    """Write a JSON record under workspace lock with optimistic concurrency check."""
    ensure_within(home, target)
    cfg = load_config(home)
    timeout = float(cfg.get("lock_timeout_seconds", 10.0))
    stale = float(cfg.get("stale_lock_seconds", 30.0))

    with WorkspaceLock(home, "workspace", timeout=timeout, stale_after=stale):
        if target.exists():
            existing = read_json(target)
            cur_rev = existing.get("revision")
            cur_upd = existing.get("updated_at")
            conflict = False
            if expected_revision is not None and cur_rev != expected_revision:
                conflict = True
            if expected_updated_at is not None and cur_upd != expected_updated_at:
                conflict = True
            if conflict:
                conflicts_dir = ensure_within(home, home / "inbox" / "needs-review" / "conflicts")
                conflicts_dir.mkdir(parents=True, exist_ok=True)
                ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
                rec_id = str(data.get("id") or target.stem).replace(":", "_")
                conflict_path = ensure_within(home, conflicts_dir / f"{rec_id}.{ts}.{os.getpid()}.conflict.json")
                atomic_write_json(conflict_path, {
                    "conflict_detected_at": utc_now_iso(),
                    "target": str(target),
                    "expected_revision": expected_revision,
                    "actual_revision": cur_rev,
                    "expected_updated_at": expected_updated_at,
                    "actual_updated_at": cur_upd,
                    "incoming": data,
                })
                raise LesError(5, f"Optimistic concurrency conflict on {target.name}", {
                    "conflict_file": str(conflict_path),
                    "expected_revision": expected_revision,
                    "actual_revision": cur_rev,
                })
            data["revision"] = int(cur_rev or 0) + 1
        else:
            data["revision"] = int(data.get("revision") or 1)
        data["updated_at"] = utc_now_iso()
        atomic_write_json(target, data)
    return data


def scan_text_secrets(text: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    for label, pat in SECRET_PATTERNS:
        for m in pat.finditer(text):
            val = m.group(0)
            masked = val[:4] + "…" + val[-2:] if len(val) > 8 else "***"
            findings.append({"type": label, "sample": masked})
    return findings


def redact_text_secrets(text: str) -> tuple[str, int]:
    total = 0
    out = text
    for label, pat in SECRET_PATTERNS:
        out, n = pat.subn(f"[REDACTED:{label}]", out)
        total += n
    return out, total


def scan_home_secrets(home: Path, redact: bool = False) -> dict[str, Any]:
    home_res = home.resolve()
    findings: list[dict[str, Any]] = []
    forbidden_files: list[str] = []
    redacted_files = 0

    scan_roots = [
        home_res / "projects",
        home_res / "central-library",
        home_res / "learning-progress",
        home_res / "inbox",
    ]
    for root in scan_roots:
        if not root.exists():
            continue
        for p in sorted(root.rglob("*")):
            if not p.is_file():
                continue
            ensure_within(home_res, p)
            if FORBIDDEN_FILENAMES.match(p.name):
                forbidden_files.append(str(p.relative_to(home_res)))
                continue
            if p.suffix.lower() not in {".json", ".md", ".txt"}:
                continue
            txt = p.read_text(encoding="utf-8", errors="replace")
            hits = scan_text_secrets(txt)
            if hits:
                findings.append({"file": str(p.relative_to(home_res)), "matches": hits})
                if redact:
                    new_txt, n = redact_text_secrets(txt)
                    if n > 0:
                        atomic_write_text(p, new_txt)
                        redacted_files += 1

    ok = len(findings) == 0 and len(forbidden_files) == 0
    return {
        "ok": ok if not redact else len(forbidden_files) == 0,
        "findings": findings,
        "forbidden_files": forbidden_files,
        "redacted_files": redacted_files,
    }


def _check_safe_link(val: Any, context: str, errors: list[str]) -> None:
    if isinstance(val, str) and UNSAFE_URL_RE.match(val):
        errors.append(f"{context}: unsafe URL scheme rejected ({val[:30]})")


def validate_home(home: Path) -> dict[str, Any]:
    home_res = home.resolve()
    errors: list[str] = []
    warnings: list[str] = []

    cfg_path = ensure_within(home_res, home_res / "system" / "config.json")
    if not cfg_path.exists():
        errors.append("Missing system/config.json")
        return {"ok": False, "errors": errors, "warnings": warnings, "counts": {}}
    try:
        cfg = read_json(cfg_path)
        for k in ("schema_version", "learning_home", "language", "domains"):
            if k not in cfg:
                errors.append(f"config.json missing required key: {k}")
    except Exception as e:
        errors.append(f"Invalid config.json: {e}")

    projects: dict[str, dict[str, Any]] = {}
    lessons: list[dict[str, Any]] = []
    concepts: list[dict[str, Any]] = []
    decisions: list[dict[str, Any]] = []
    notes: list[dict[str, Any]] = []
    central_items: list[dict[str, Any]] = []
    graphs: dict[str, dict[str, Any]] = {}
    seen_ids: dict[str, str] = {}

    def register_id(rec_id: str, rel: str) -> None:
        if rec_id in seen_ids:
            errors.append(f"Duplicate id '{rec_id}' in {rel} (already in {seen_ids[rec_id]})")
        else:
            seen_ids[rec_id] = rel

    projects_dir = home_res / "projects"
    if projects_dir.exists():
        for pdir in sorted(projects_dir.iterdir()):
            if not pdir.is_dir():
                continue
            ensure_within(home_res, pdir)
            slug = pdir.name
            pj = pdir / "project.json"
            if not pj.exists():
                errors.append(f"projects/{slug}: missing project.json")
                continue
            try:
                p = read_json(pj)
            except Exception as e:
                errors.append(f"projects/{slug}/project.json: invalid JSON ({e})")
                continue
            check_text_corruption(p, f"projects/{slug}/project.json", errors)
            for req in ("schema_version", "id", "slug", "name", "tagline", "status", "domainIds", "summary", "updated_at"):
                if req not in p or p[req] in (None, ""):
                    errors.append(f"projects/{slug}/project.json: missing '{req}'")
            if p.get("slug") != slug:
                errors.append(f"projects/{slug}/project.json: slug mismatch '{p.get('slug')}'")
            if p.get("status") not in VALID_PROJECT_STATUS:
                errors.append(f"projects/{slug}/project.json: invalid status '{p.get('status')}'")
            if p.get("joinedAt") and not DATE_RE.match(str(p["joinedAt"])):
                errors.append(f"projects/{slug}/project.json: invalid joinedAt date")
            if p.get("color") and not COLOR_RE.match(str(p["color"])):
                errors.append(f"projects/{slug}/project.json: invalid hex color")
            if p.get("id"):
                register_id(p["id"], f"projects/{slug}/project.json")
            projects[slug] = p

            # Lessons
            ldir = pdir / "lessons"
            if ldir.exists():
                for lf in sorted(ldir.glob("*.json")):
                    rel = str(lf.relative_to(home_res))
                    try:
                        l = read_json(lf)
                    except Exception as e:
                        errors.append(f"{rel}: invalid JSON ({e})")
                        continue
                    for req in ("schema_version", "id", "slug", "projectSlug", "domainIds", "title", "summary", "confidence", "whyItMatters", "updated_at"):
                        if req not in l or l[req] in (None, "") or (req == "domainIds" and not l[req]):
                            errors.append(f"{rel}: missing '{req}'")
                    check_text_corruption(l, rel, errors)
                    if "learningStatus" in l or "learningStatusLabel" in l:
                        errors.append(f"{rel}: learningStatus MUST NOT be stored inside lesson (use learning-progress.json)")
                    if l.get("confidence") not in VALID_CONFIDENCE:
                        errors.append(f"{rel}: invalid confidence '{l.get('confidence')}'")
                    if l.get("confidence") == "verified" and not l.get("evidence"):
                        errors.append(f"{rel}: confidence='verified' requires non-empty evidence[]")
                    if l.get("projectSlug") != slug:
                        errors.append(f"{rel}: projectSlug '{l.get('projectSlug')}' != '{slug}'")
                    if l.get("id"):
                        register_id(l["id"], rel)
                    lessons.append(l)

            # Concepts
            cdir = pdir / "concepts"
            if cdir.exists():
                for cf in sorted(cdir.glob("*.json")):
                    rel = str(cf.relative_to(home_res))
                    try:
                        c = read_json(cf)
                    except Exception as e:
                        errors.append(f"{rel}: invalid JSON ({e})")
                        continue
                    for req in ("schema_version", "id", "slug", "kind", "projectSlug", "domainIds", "title", "confidence", "roleInProject", "definition", "updated_at"):
                        if req not in c or c[req] in (None, "") or (req == "domainIds" and not c[req]):
                            errors.append(f"{rel}: missing '{req}'")
                    check_text_corruption(c, rel, errors)
                    if "learningStatus" in c or "learningStatusLabel" in c:
                        errors.append(f"{rel}: learningStatus MUST NOT be stored inside concept (use learning-progress.json)")
                    if c.get("confidence") not in VALID_CONFIDENCE:
                        errors.append(f"{rel}: invalid confidence '{c.get('confidence')}'")
                    if c.get("confidence") == "verified" and not c.get("evidence"):
                        errors.append(f"{rel}: confidence='verified' requires non-empty evidence[]")
                    if c.get("projectSlug") != slug:
                        errors.append(f"{rel}: projectSlug '{c.get('projectSlug')}' != '{slug}'")
                    if c.get("id"):
                        register_id(c["id"], rel)
                    concepts.append(c)

            # Decisions
            ddir = pdir / "decisions"
            if ddir.exists():
                for df in sorted(ddir.glob("*.json")):
                    rel = str(df.relative_to(home_res))
                    try:
                        d = read_json(df)
                    except Exception as e:
                        errors.append(f"{rel}: invalid JSON ({e})")
                        continue
                    for req in ("schema_version", "id", "projectSlug", "domainIds", "title", "status", "confidence", "reversible", "context", "chosenOption", "rationale", "updated_at"):
                        if req not in d or d[req] is None or (isinstance(d[req], str) and not d[req].strip()) or (req == "domainIds" and not d[req]):
                            errors.append(f"{rel}: missing '{req}'")
                    check_text_corruption(d, rel, errors)
                    if d.get("status") not in VALID_DECISION_STATUS:
                        errors.append(f"{rel}: invalid decision status '{d.get('status')}'")
                    if d.get("confidence") not in VALID_CONFIDENCE:
                        errors.append(f"{rel}: invalid confidence '{d.get('confidence')}'")
                    if d.get("confidence") == "verified" and not d.get("evidence"):
                        errors.append(f"{rel}: decision confidence='verified' requires non-empty evidence[] (accepted status alone is insufficient)")
                    if d.get("status") == "proposed" and d.get("confidence") == "verified":
                        errors.append(f"{rel}: proposed decision cannot have confidence='verified'")
                    if d.get("projectSlug") != slug:
                        errors.append(f"{rel}: projectSlug '{d.get('projectSlug')}' != '{slug}'")
                    if d.get("id"):
                        register_id(d["id"], rel)
                    decisions.append(d)

            # Notes
            ndir = pdir / "notes"
            if ndir.exists():
                for nf in sorted(ndir.glob("*.json")):
                    rel = str(nf.relative_to(home_res))
                    try:
                        n = read_json(nf)
                    except Exception as e:
                        errors.append(f"{rel}: invalid JSON ({e})")
                        continue
                    for req in ("schema_version", "id", "kind", "kindLabel", "projectSlug", "domainIds", "confidence", "title", "summary", "updated_at"):
                        if req not in n or n[req] in (None, "") or (req == "domainIds" and not n[req]):
                            errors.append(f"{rel}: missing '{req}'")
                    check_text_corruption(n, rel, errors)
                    _validate_note_details(n, rel, errors, warnings)
                    if n.get("confidence") not in VALID_CONFIDENCE:
                        errors.append(f"{rel}: invalid confidence '{n.get('confidence')}'")
                    if n.get("confidence") == "verified" and not n.get("evidence"):
                        errors.append(f"{rel}: note confidence='verified' requires non-empty evidence[]")
                    _check_safe_link(n.get("link"), rel, errors)
                    if n.get("id"):
                        register_id(n["id"], rel)
                    notes.append(n)

            # Graph
            gf = pdir / "graph-edges.json"
            if gf.exists():
                rel = str(gf.relative_to(home_res))
                try:
                    g = read_json(gf)
                    check_text_corruption(g, rel, errors)
                    for node in g.get("nodes", []):
                        _check_safe_link(node.get("link"), f"{rel} node {node.get('id')}", errors)
                    graphs[slug] = g
                except Exception as e:
                    errors.append(f"{rel}: invalid JSON ({e})")

    # Central library
    cl_dir = home_res / "central-library" / "items"
    if cl_dir.exists():
        for cf in sorted(cl_dir.glob("*.json")):
            rel = str(cf.relative_to(home_res))
            try:
                item = read_json(cf)
            except Exception as e:
                errors.append(f"{rel}: invalid JSON ({e})")
                continue
            for req in ("schema_version", "id", "title", "domainIds", "sourceProject", "sourceProjectName", "category", "confidence", "reviewStatus", "summary", "reuseRationale", "link", "updated_at"):
                if req not in item or item[req] in (None, "") or (req == "domainIds" and not item[req]):
                    errors.append(f"{rel}: missing '{req}'")
            check_text_corruption(item, rel, errors)
            _validate_central_governance(item, rel, errors, known_projects=set(projects.keys()))
            _check_safe_link(item.get("link"), rel, errors)
            if item.get("id"):
                register_id(item["id"], rel)
            central_items.append(item)

    # Learning progress
    lp_file = home_res / "learning-progress" / "learning-progress.json"
    lp_records: list[dict[str, Any]] = []
    if lp_file.exists():
        try:
            raw_lp = read_json(lp_file)
            lp_records = raw_lp if isinstance(raw_lp, list) else raw_lp.get("items", [])
        except Exception as e:
            errors.append(f"learning-progress.json: invalid JSON ({e})")
        seen_pairs: set[tuple[str, str]] = set()
        for idx, lp in enumerate(lp_records):
            ctx = f"learning-progress[{idx}] ({lp.get('id', '?')})"
            check_text_corruption(lp, ctx, errors)
            for req in ("schema_version", "id", "conceptId", "title", "projectSlug", "domainIds", "status", "history", "updated_at"):
                if req not in lp or lp[req] is None or (isinstance(lp[req], str) and not lp[req].strip()):
                    errors.append(f"{ctx}: missing '{req}'")
            st = lp.get("status")
            if st not in VALID_LEARNING_STATUS:
                errors.append(f"{ctx}: invalid status '{st}'")
            if lp.get("projectSlug") and lp["projectSlug"] not in projects:
                errors.append(f"{ctx}: unknown projectSlug '{lp['projectSlug']}'")
            pair = (str(lp.get("conceptId", "")), str(lp.get("projectSlug", "")))
            if pair in seen_pairs:
                errors.append(f"{ctx}: duplicate (conceptId, projectSlug) pair {pair}")
            seen_pairs.add(pair)
            _check_safe_link(lp.get("link"), ctx, errors)

            hist = lp.get("history")
            if not isinstance(hist, list):
                errors.append(f"{ctx}: history must be a list")
                hist = []
            has_user_demo = False
            latest_practiced = None
            latest_reviewed = None
            sorted_hist: list[dict[str, Any]] = []
            for hidx, ev in enumerate(hist):
                hctx = f"{ctx}.history[{hidx}]"
                at = ev.get("at", "")
                if not DATE_RE.match(str(at)):
                    errors.append(f"{hctx}: invalid date '{at}'")
                etype = ev.get("type")
                if etype not in {"introduced", "observed", "practiced", "demonstrated", "needs-review"}:
                    errors.append(f"{hctx}: invalid event type '{etype}'")
                actor = ev.get("actor")
                if actor not in {"agent", "user"}:
                    errors.append(f"{hctx}: invalid actor '{actor}'")
                if not ev.get("text"):
                    errors.append(f"{hctx}: missing text")
                if etype == "demonstrated":
                    if actor != "user" or not ev.get("evidence"):
                        errors.append(f"{hctx}: demonstrated event requires actor='user' and non-empty evidence")
                    else:
                        has_user_demo = True
                if etype == "practiced" and (latest_practiced is None or at > latest_practiced):
                    latest_practiced = at
                if etype in {"demonstrated", "needs-review"} and (latest_reviewed is None or at > latest_reviewed):
                    latest_reviewed = at
                sorted_hist.append(ev)

            if st == "demonstrated" and not (has_user_demo or (not hist and lp.get("userEvidence"))):
                errors.append(f"{ctx}: status='demonstrated' rejected without user evidence")
            if sorted_hist:
                latest_ev = max(sorted_hist, key=lambda e: str(e.get("at", "")))
                if latest_ev.get("type") != st:
                    errors.append(f"{ctx}: status='{st}' conflicts with latest history event '{latest_ev.get('type')}'")
                if lp.get("lastPracticedAt") and latest_practiced and lp["lastPracticedAt"] != latest_practiced:
                    errors.append(f"{ctx}: lastPracticedAt '{lp['lastPracticedAt']}' != latest practiced event '{latest_practiced}'")
                if lp.get("lastReviewedAt") and latest_reviewed and lp["lastReviewedAt"] != latest_reviewed:
                    errors.append(f"{ctx}: lastReviewedAt '{lp['lastReviewedAt']}' != latest review event '{latest_reviewed}'")

    # Cross-reference checks
    all_decision_ids = {d.get("id") for d in decisions}
    all_lesson_ids = {l.get("id") for l in lessons}
    for c in concepts:
        if c.get("decisionId") and c["decisionId"] not in all_decision_ids:
            errors.append(f"concept {c.get('id')}: broken decisionId '{c['decisionId']}'")
        for lid in c.get("relatedLessons", []):
            if lid not in all_lesson_ids:
                errors.append(f"concept {c.get('id')}: broken relatedLesson '{lid}'")

    # Secret scan gate
    sec = scan_home_secrets(home_res, redact=False)
    if not sec["ok"]:
        for f in sec["forbidden_files"]:
            errors.append(f"Security: forbidden secret file '{f}'")
        for f in sec["findings"]:
            types = ", ".join(sorted({m["type"] for m in f["matches"]}))
            errors.append(f"Security: secret/PII ({types}) found in {f['file']}")

    # Inspect inbox drafts & conflicts (surfaced clearly without breaking valid committed library)
    drafts_report: list[dict[str, Any]] = []
    drafts_dir = home_res / "inbox" / "needs-review" / "drafts"
    if drafts_dir.exists():
        for df in sorted(drafts_dir.glob("*.json")):
            rel = str(df.relative_to(home_res))
            try:
                d_obj = read_json(df)
                d_kind, d_errs = validate_single_record(d_obj, rel, known_projects=set(projects.keys()))
            except Exception as e:
                d_kind, d_errs = "unknown", [f"{rel}: invalid JSON ({e})"]
            drafts_report.append({"file": rel, "kind": d_kind, "ok": len(d_errs) == 0, "errors": d_errs})
            if d_errs:
                warnings.append(f"Draft '{rel}' incomplete/invalid: {'; '.join(d_errs[:3])}")

    conflicts_report: list[str] = []
    conflicts_dir = home_res / "inbox" / "needs-review" / "conflicts"
    if conflicts_dir.exists():
        for cf in sorted(conflicts_dir.glob("*.conflict.json")):
            rel = str(cf.relative_to(home_res))
            conflicts_report.append(rel)
            warnings.append(f"Unresolved concurrency conflict: {rel}")

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "security_ok": sec["ok"],
        "drafts": drafts_report,
        "conflicts": conflicts_report,
        "counts": {
            "projects": len(projects),
            "lessons": len(lessons),
            "concepts": len(concepts),
            "decisions": len(decisions),
            "notes": len(notes),
            "central_items": len(central_items),
            "learning_progress": len(lp_records),
            "graphs": len(graphs),
            "drafts": len(drafts_report),
            "conflicts": len(conflicts_report),
        },
    }


def collect_dataset(home: Path) -> dict[str, Any]:
    home_res = home.resolve()
    cfg = load_config(home_res)
    projects: list[dict[str, Any]] = []
    lessons: list[dict[str, Any]] = []
    concepts: list[dict[str, Any]] = []
    decisions: list[dict[str, Any]] = []
    notes: list[dict[str, Any]] = []
    project_maps: dict[str, Any] = {}

    projects_dir = home_res / "projects"
    if projects_dir.exists():
        for pdir in sorted(projects_dir.iterdir()):
            if not pdir.is_dir():
                continue
            pj = pdir / "project.json"
            if pj.exists():
                projects.append(read_json(pj))
            for sub, bucket in [("lessons", lessons), ("concepts", concepts), ("decisions", decisions), ("notes", notes)]:
                sdir = pdir / sub
                if sdir.exists():
                    for f in sorted(sdir.glob("*.json")):
                        bucket.append(read_json(f))
            gf = pdir / "graph-edges.json"
            if gf.exists():
                g = read_json(gf)
                if g.get("nodes"):
                    project_maps[pdir.name] = g

    projects.sort(key=lambda p: (p.get("joinedAt") or "9999-99-99", p.get("slug", "")))

    central: list[dict[str, Any]] = []
    cl_dir = home_res / "central-library" / "items"
    if cl_dir.exists():
        for f in sorted(cl_dir.glob("*.json")):
            central.append(read_json(f))

    cmap_file = home_res / "central-library" / "concept-map.json"
    concept_map = read_json(cmap_file) if cmap_file.exists() else None
    if concept_map and not concept_map.get("nodes"):
        concept_map = None

    lp_file = home_res / "learning-progress" / "learning-progress.json"
    lp_items: list[dict[str, Any]] = []
    if lp_file.exists():
        raw_lp = read_json(lp_file)
        lp_items = raw_lp if isinstance(raw_lp, list) else raw_lp.get("items", [])

    return {
        "meta": {
            "dataContractNote": "بيانات مشتقة حتميًا من سجلات JSON عبر les.py build-site.",
            "generatedAt": today_iso(),
            "schemaVersion": SCHEMA_VERSION,
        },
        "domains": cfg.get("domains", DEFAULT_DOMAINS),
        "projects": projects,
        "lessons": lessons,
        "concepts": concepts,
        "decisions": decisions,
        "learningProgress": lp_items,
        "projectNotes": notes,
        "centralLibrary": central,
        "graphs": {
            "projectMaps": project_maps,
            "conceptMap": concept_map,
        },
    }


def norm_ar(s: str) -> str:
    s = (s or "").lower()
    s = re.sub(r"[\u064b-\u065f\u0670]", "", s)
    s = re.sub(r"[أإآ]", "ا", s)
    s = s.replace("ة", "ه").replace("ى", "ي")
    return s


def build_indexes(home: Path) -> dict[str, Any]:
    home_res = home.resolve()
    cfg = load_config(home_res)
    ds = collect_dataset(home_res)
    catalog: list[dict[str, Any]] = []

    def add_entry(eid: str, title: str, kind: str, scope: str, domains: list[str], summary: str, confidence: str, path_hint: str) -> None:
        catalog.append({
            "id": eid,
            "title": title,
            "type": kind,
            "scope": scope,
            "domainIds": domains,
            "summary": summary,
            "confidence": confidence,
            "path": path_hint,
        })

    for l in ds["lessons"]:
        add_entry(l["id"], l["title"], "lesson", l["projectSlug"], l.get("domainIds", []), l.get("summary", ""), l.get("confidence", "missing"), f"projects/{l['projectSlug']}/lessons/{l['slug']}.json")
    for c in ds["concepts"]:
        add_entry(c["id"], c["title"], "concept", c["projectSlug"], c.get("domainIds", []), c.get("definition", ""), c.get("confidence", "missing"), f"projects/{c['projectSlug']}/concepts/{c['slug']}.json")
    for d in ds["decisions"]:
        add_entry(d["id"], d["title"], "decision", d["projectSlug"], d.get("domainIds", []), d.get("rationale", ""), d.get("confidence", "missing"), f"projects/{d['projectSlug']}/decisions/{d['id'].split(':')[-1]}.json")
    for n in ds["projectNotes"]:
        add_entry(n["id"], n["title"], n["kind"], n["projectSlug"], n.get("domainIds", []), n.get("summary", ""), n.get("confidence", "missing"), f"projects/{n['projectSlug']}/notes/{n['id'].replace(':', '_')}.json")
    for ci in ds["centralLibrary"]:
        add_entry(ci["id"], ci["title"], "library", "central", ci.get("domainIds", []), ci.get("summary", ""), ci.get("confidence", "missing"), f"central-library/items/{ci['id'].replace(':', '_')}.json")

    catalog.sort(key=lambda x: (x["scope"], x["type"], x["id"]))
    idx_dir = ensure_within(home_res, home_res / "system" / "indexes")
    with WorkspaceLock(home_res, "workspace", float(cfg.get("lock_timeout_seconds", 10.0)), float(cfg.get("stale_lock_seconds", 30.0))):
        atomic_write_json(idx_dir / "catalog.json", {"generated_at": utc_now_iso(), "count": len(catalog), "items": catalog}, backup=True)
    return {"ok": True, "count": len(catalog), "index_file": str(idx_dir / "catalog.json")}


def _validate_note_details(rec: dict[str, Any], rel: str, errors: list[str], warnings: list[str] | None = None) -> None:
    kind = rec.get("kind")
    if kind not in VALID_NOTE_KINDS:
        errors.append(f"{rel}: invalid note kind '{kind}'")
        return
    expected_prefix = NOTE_PREFIX_BY_KIND[kind] + ":"
    rid = str(rec.get("id", ""))
    if rid and not rid.startswith(expected_prefix):
        errors.append(f"{rel}: id '{rid}' must start with '{expected_prefix}' for kind '{kind}'")

    if kind == "review":
        findings = rec.get("findings")
        if findings is None:
            if warnings is not None:
                warnings.append(f"{rel}: legacy review without structured findings[] (recommended to upgrade)")
        elif not isinstance(findings, list):
            errors.append(f"{rel}: findings must be a list")
        else:
            if not findings and warnings is not None:
                warnings.append(f"{rel}: review has empty findings[]")
            for idx, f in enumerate(findings):
                if not isinstance(f, dict):
                    errors.append(f"{rel}.findings[{idx}]: must be an object")
                    continue
                for req in ("problem", "location", "evidence", "impact", "recommendation", "verification"):
                    val = f.get(req)
                    if not isinstance(val, str) or not val.strip():
                        errors.append(f"{rel}.findings[{idx}]: missing or empty '{req}'")
                if f.get("priority") not in VALID_FINDING_PRIORITIES:
                    errors.append(f"{rel}.findings[{idx}]: invalid priority '{f.get('priority')}'")
                if f.get("dimension") and f["dimension"] not in VALID_REVIEW_DIMENSIONS:
                    errors.append(f"{rel}.findings[{idx}]: invalid dimension '{f['dimension']}'")
    elif kind == "closure":
        for req in ("goal", "executed"):
            val = rec.get(req)
            if not isinstance(val, str) or not val.strip():
                errors.append(f"{rel}: closure missing non-empty '{req}'")
        if rec.get("outcome") not in {"completed", "paused", "stopped"}:
            errors.append(f"{rel}: closure outcome must be completed|paused|stopped")
    elif kind == "agent_workflow":
        for req in ("workflowStage", "patternOrFailure", "guardrailOrPrompt", "observableImpact"):
            val = rec.get(req)
            if not isinstance(val, str) or not val.strip():
                errors.append(f"{rel}: agent_workflow missing non-empty '{req}'")
        if not isinstance(rec.get("evidence"), list):
            errors.append(f"{rel}: agent_workflow requires evidence[] list")
    elif kind == "experiment":
        if "hypothesis" not in rec:
            if warnings is not None:
                warnings.append(f"{rel}: legacy experiment without 'hypothesis' (recommended)")
        elif not isinstance(rec.get("hypothesis"), str) or not rec["hypothesis"].strip():
            errors.append(f"{rel}: experiment 'hypothesis' must be non-empty")
        if rec.get("outcome") not in {"passed", "failed", "inconclusive"}:
            errors.append(f"{rel}: experiment outcome must be passed|failed|inconclusive")
    elif kind == "learning_question":
        if not isinstance(rec.get("question"), str) or not rec["question"].strip():
            errors.append(f"{rel}: learning_question missing non-empty 'question'")


def _validate_central_governance(item: dict[str, Any], rel: str, errors: list[str], known_projects: set[str] | None = None) -> None:
    if item.get("confidence") == "verified" and not item.get("evidence"):
        errors.append(f"{rel}: confidence='verified' requires non-empty evidence[]")
    if known_projects is not None:
        sp = item.get("sourceProject")
        if sp and sp not in known_projects:
            errors.append(f"{rel}: sourceProject '{sp}' does not exist in projects/")
    if item.get("reviewStatus") == "approved":
        if not item.get("evidence"):
            errors.append(f"{rel}: approved central item requires non-empty evidence[]")
        if item.get("confidence") in {"missing", "proposed"}:
            errors.append(f"{rel}: approved central item cannot have confidence '{item.get('confidence')}'")
        if not isinstance(item.get("approvedBy"), str) or not item["approvedBy"].strip():
            errors.append(f"{rel}: approved central item requires non-empty 'approvedBy'")
        if not item.get("approvedAt") or not DATE_RE.match(str(item["approvedAt"])):
            errors.append(f"{rel}: approved central item requires valid YYYY-MM-DD 'approvedAt'")


def validate_single_record(rec: Any, rel: str, known_projects: set[str] | None = None) -> tuple[str, list[str]]:
    """Infer record kind and validate schema + evidence + history rules for one record."""
    errors: list[str] = []
    if not isinstance(rec, dict):
        return "unknown", [f"{rel}: record must be a JSON object"]
    check_text_corruption(rec, rel, errors)

    rid = str(rec.get("id", ""))
    if "nodes" in rec and "edges" in rec:
        kind = "graph-edges"
        for req in ("schema_version", "title", "nodes", "edges"):
            if req not in rec or rec[req] is None:
                errors.append(f"{rel}: missing '{req}'")
        for node in rec.get("nodes", []):
            _check_safe_link(node.get("link"), f"{rel} node {node.get('id')}", errors)
    elif rid.startswith("proj:") or ("slug" in rec and "tagline" in rec and "projectSlug" not in rec):
        kind = "project"
        for req in ("schema_version", "id", "slug", "name", "tagline", "status", "domainIds", "summary"):
            if req not in rec or rec[req] in (None, ""):
                errors.append(f"{rel}: missing '{req}'")
        if rec.get("status") not in VALID_PROJECT_STATUS:
            errors.append(f"{rel}: invalid status '{rec.get('status')}'")
        if rec.get("joinedAt") and not DATE_RE.match(str(rec["joinedAt"])):
            errors.append(f"{rel}: invalid joinedAt date")
        if rec.get("color") and not COLOR_RE.match(str(rec["color"])):
            errors.append(f"{rel}: invalid hex color")
    elif rid.startswith("lesson:") or "whyItMatters" in rec:
        kind = "lesson"
        for req in ("schema_version", "id", "slug", "projectSlug", "domainIds", "title", "summary", "confidence", "whyItMatters"):
            if req not in rec or rec[req] in (None, "") or (req == "domainIds" and not rec[req]):
                errors.append(f"{rel}: missing '{req}'")
        if "learningStatus" in rec or "learningStatusLabel" in rec:
            errors.append(f"{rel}: learningStatus MUST NOT be stored inside lesson")
        if rec.get("confidence") not in VALID_CONFIDENCE:
            errors.append(f"{rel}: invalid confidence '{rec.get('confidence')}'")
        if rec.get("confidence") == "verified" and not rec.get("evidence"):
            errors.append(f"{rel}: confidence='verified' requires non-empty evidence[]")
    elif rid.startswith(("concept:", "tech:")) or "roleInProject" in rec:
        kind = "concept"
        for req in ("schema_version", "id", "slug", "kind", "projectSlug", "domainIds", "title", "confidence", "roleInProject", "definition"):
            if req not in rec or rec[req] in (None, "") or (req == "domainIds" and not rec[req]):
                errors.append(f"{rel}: missing '{req}'")
        if "learningStatus" in rec or "learningStatusLabel" in rec:
            errors.append(f"{rel}: learningStatus MUST NOT be stored inside concept")
        if rec.get("confidence") not in VALID_CONFIDENCE:
            errors.append(f"{rel}: invalid confidence '{rec.get('confidence')}'")
        if rec.get("confidence") == "verified" and not rec.get("evidence"):
            errors.append(f"{rel}: confidence='verified' requires non-empty evidence[]")
    elif rid.startswith("adr:") or "chosenOption" in rec:
        kind = "decision"
        for req in ("schema_version", "id", "projectSlug", "domainIds", "title", "status", "confidence", "reversible", "context", "chosenOption", "rationale"):
            if req not in rec or rec[req] is None or (isinstance(req_val := rec[req], str) and not req_val.strip()) or (req == "domainIds" and not rec[req]):
                errors.append(f"{rel}: missing '{req}'")
        if rec.get("status") not in VALID_DECISION_STATUS:
            errors.append(f"{rel}: invalid decision status '{rec.get('status')}'")
        if rec.get("confidence") not in VALID_CONFIDENCE:
            errors.append(f"{rel}: invalid confidence '{rec.get('confidence')}'")
        if rec.get("confidence") == "verified" and not rec.get("evidence"):
            errors.append(f"{rel}: decision confidence='verified' requires non-empty evidence[]")
        if rec.get("status") == "proposed" and rec.get("confidence") == "verified":
            errors.append(f"{rel}: proposed decision cannot have confidence='verified'")
    elif rid.startswith(("ps:", "exp:", "rev:", "lq:", "clo:", "aw:")) or rec.get("kind") in VALID_NOTE_KINDS:
        kind = "project-note"
        for req in ("schema_version", "id", "kind", "kindLabel", "projectSlug", "domainIds", "confidence", "title", "summary"):
            if req not in rec or rec[req] in (None, "") or (req == "domainIds" and not rec[req]):
                errors.append(f"{rel}: missing '{req}'")
        _validate_note_details(rec, rel, errors)
        if rec.get("confidence") not in VALID_CONFIDENCE:
            errors.append(f"{rel}: invalid confidence '{rec.get('confidence')}'")
        if rec.get("confidence") == "verified" and not rec.get("evidence"):
            errors.append(f"{rel}: note confidence='verified' requires non-empty evidence[]")
        _check_safe_link(rec.get("link"), rel, errors)
    elif rid.startswith("central:") or "reuseRationale" in rec:
        kind = "central-library-item"
        for req in ("schema_version", "id", "title", "domainIds", "sourceProject", "sourceProjectName", "category", "confidence", "reviewStatus", "summary", "reuseRationale", "link"):
            if req not in rec or rec[req] in (None, "") or (req == "domainIds" and not rec[req]):
                errors.append(f"{rel}: missing '{req}'")
        _validate_central_governance(rec, rel, errors, known_projects=known_projects)
        _check_safe_link(rec.get("link"), rel, errors)
    elif rid.startswith("lp:") or ("conceptId" in rec and "history" in rec):
        kind = "learning-progress"
        for req in ("schema_version", "id", "conceptId", "title", "projectSlug", "domainIds", "status", "history"):
            if req not in rec or rec[req] is None or (isinstance(rec[req], str) and not rec[req].strip()):
                errors.append(f"{rel}: missing '{req}'")
        if rec.get("status") not in VALID_LEARNING_STATUS:
            errors.append(f"{rel}: invalid status '{rec.get('status')}'")
        _check_safe_link(rec.get("link"), rel, errors)
        hist = rec.get("history") if isinstance(rec.get("history"), list) else []
        has_user_demo = False
        for hidx, ev in enumerate(hist):
            if not DATE_RE.match(str(ev.get("at", ""))):
                errors.append(f"{rel}.history[{hidx}]: invalid date")
            if ev.get("type") == "demonstrated":
                if ev.get("actor") != "user" or not ev.get("evidence"):
                    errors.append(f"{rel}.history[{hidx}]: demonstrated requires actor='user' and evidence")
                else:
                    has_user_demo = True
        if rec.get("status") == "demonstrated" and not (has_user_demo or (not hist and rec.get("userEvidence"))):
            errors.append(f"{rel}: status='demonstrated' rejected without user evidence")
        if hist:
            latest_ev = max(hist, key=lambda e: str(e.get("at", "")))
            if latest_ev.get("type") != rec.get("status"):
                errors.append(f"{rel}: status='{rec.get('status')}' conflicts with latest history event '{latest_ev.get('type')}'")
    else:
        return "unknown", [f"{rel}: unable to infer record kind"]

    if known_projects is not None and kind in {"lesson", "concept", "decision", "project-note", "learning-progress"}:
        pslug = rec.get("projectSlug")
        if pslug and pslug not in known_projects:
            errors.append(f"{rel}: unknown projectSlug '{pslug}'")
    return kind, errors


def _find_existing_by_id(directory: Path, rec_id: str) -> Path | None:
    if not directory.exists() or not rec_id:
        return None
    for f in sorted(directory.glob("*.json")):
        try:
            if read_json(f).get("id") == rec_id:
                return f
        except Exception:
            continue
    return None


def resolve_record_target(home: Path, rec: dict[str, Any], kind: str, explicit_target: str | None = None) -> Path:
    home_res = home.resolve()
    if explicit_target:
        p = Path(explicit_target)
        return ensure_within(home_res, p if p.is_absolute() else home_res / p)

    rid = str(rec.get("id", ""))
    pslug = str(rec.get("projectSlug", ""))
    if kind == "project":
        slug = str(rec.get("slug") or rid.split(":")[-1])
        return ensure_within(home_res, home_res / "projects" / slug / "project.json")
    if kind == "lesson":
        sdir = ensure_within(home_res, home_res / "projects" / pslug / "lessons")
        return _find_existing_by_id(sdir, rid) or ensure_within(home_res, sdir / f"{rec.get('slug') or rid.split(':')[-1]}.json")
    if kind == "concept":
        sdir = ensure_within(home_res, home_res / "projects" / pslug / "concepts")
        return _find_existing_by_id(sdir, rid) or ensure_within(home_res, sdir / f"{rec.get('slug') or rid.split(':')[-1]}.json")
    if kind == "decision":
        sdir = ensure_within(home_res, home_res / "projects" / pslug / "decisions")
        return _find_existing_by_id(sdir, rid) or ensure_within(home_res, sdir / f"{rid.split(':')[-1]}.json")
    if kind == "project-note":
        sdir = ensure_within(home_res, home_res / "projects" / pslug / "notes")
        return _find_existing_by_id(sdir, rid) or ensure_within(home_res, sdir / f"{rid.replace(':', '_')}.json")
    if kind == "central-library-item":
        sdir = ensure_within(home_res, home_res / "central-library" / "items")
        return _find_existing_by_id(sdir, rid) or ensure_within(home_res, sdir / f"{rid.replace(':', '_')}.json")
    if kind == "graph-edges":
        if rec.get("projectSlug"):
            return ensure_within(home_res, home_res / "projects" / str(rec["projectSlug"]) / "graph-edges.json")
        return ensure_within(home_res, home_res / "central-library" / "concept-map.json")
    if kind == "learning-progress":
        return ensure_within(home_res, home_res / "learning-progress" / "learning-progress.json")
    raise LesError(2, f"Cannot determine target path for kind '{kind}'")


def cmd_init_home(args: argparse.Namespace) -> dict[str, Any]:
    home = validate_safe_base_dir(Path(args.home), kind="home")
    for rel in [
        "system/.locks",
        "system/indexes",
        "projects",
        "central-library/items",
        "learning-progress",
        "inbox/needs-review/drafts",
        "inbox/needs-review/conflicts",
        "site",
    ]:
        (home / rel).mkdir(parents=True, exist_ok=True)
    cfg_path = home / "system" / "config.json"
    if not cfg_path.exists():
        atomic_write_json(cfg_path, {
            "schema_version": SCHEMA_VERSION,
            "learning_home": str(home),
            "language": "ar-EG",
            "domains": DEFAULT_DOMAINS,
            "site_output_dir": str(home / "site"),
            "lock_timeout_seconds": 10.0,
            "stale_lock_seconds": 30.0,
            "created_at": utc_now_iso(),
            "updated_at": utc_now_iso(),
        })
    lp_path = home / "learning-progress" / "learning-progress.json"
    if not lp_path.exists():
        atomic_write_json(lp_path, [])
    cmap_path = home / "central-library" / "concept-map.json"
    if not cmap_path.exists():
        atomic_write_json(cmap_path, {
            "schema_version": SCHEMA_VERSION,
            "projectSlug": None,
            "title": "خريطة المفاهيم العابرة للمشاريع",
            "description": "تربط المفاهيم الهندسية ومتطلباتها المسبقة والدروس المعممة.",
            "nodes": [],
            "edges": [],
            "updated_at": utc_now_iso(),
            "revision": 1,
        })
    build_indexes(home)
    return {"ok": True, "learning_home": str(home)}


def cmd_init_project(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    load_config(home)
    slug = args.slug.strip()
    if not SLUG_RE.match(slug):
        raise LesError(2, f"Invalid project slug '{slug}' (use lowercase a-z, 0-9, -)")
    pdir = ensure_within(home, home / "projects" / slug)
    for sub in ("lessons", "concepts", "decisions", "notes"):
        (pdir / sub).mkdir(parents=True, exist_ok=True)
    pj = pdir / "project.json"
    if pj.exists() and not args.force:
        raise LesError(2, f"Project '{slug}' already exists")
    domains = [d.strip() for d in (args.domains or "architecture").split(",") if d.strip()]
    data = {
        "schema_version": SCHEMA_VERSION,
        "id": f"proj:{slug}",
        "slug": slug,
        "name": args.name or slug,
        "tagline": args.tagline or "مشروع هندسي",
        "status": args.status or "active",
        "joinedAt": args.joined_at or today_iso(),
        "updated_at": utc_now_iso(),
        "color": args.color or None,
        "domainIds": domains,
        "summary": args.summary or f"ملخص مشروع {args.name or slug}.",
        "stack": [s.strip() for s in (args.stack or "").split(",") if s.strip()],
        "handover": None,
        "revision": 1,
    }
    write_record_optimistic(home, pj, data)
    gf = pdir / "graph-edges.json"
    if not gf.exists():
        write_record_optimistic(home, gf, {
            "schema_version": SCHEMA_VERSION,
            "projectSlug": slug,
            "title": f"خريطة معرفة المشروع ({args.name or slug})",
            "description": "تربط مكونات المشروع بالتقنيات والقرارات والدروس.",
            "nodes": [],
            "edges": [],
            "updated_at": utc_now_iso(),
            "revision": 1,
        })
    build_indexes(home)
    return {"ok": True, "project": slug, "path": str(pj)}


def cmd_new(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    load_config(home)
    skill_dir = Path(__file__).resolve().parent.parent
    tpl_map = {
        "lesson": "lesson.json",
        "concept": "concept.json",
        "decision": "decision.json",
        "project-note": "project-note.json",
        "project-review": "project-review.json",
        "project-closure": "project-closure.json",
        "experiment": "experiment.json",
        "learning-question": "learning-question.json",
        "agent-workflow": "agent-workflow.json",
        "central": "central-library-item.json",
        "learning-progress": "learning-progress.json",
    }
    if args.type not in tpl_map:
        raise LesError(2, f"Unsupported --type '{args.type}'")
    tpl_path = skill_dir / "templates" / tpl_map[args.type]
    raw = tpl_path.read_text(encoding="utf-8")
    key = args.key.strip()
    if not SLUG_RE.match(key):
        raise LesError(2, f"Invalid --key '{key}'")
    proj = (args.project or "").strip()
    if args.type in {"lesson", "concept", "decision", "project-note", "project-review", "project-closure", "experiment", "learning-question", "agent-workflow"} and not proj:
        raise LesError(2, f"--project is required for type '{args.type}'")
    rendered = (
        raw.replace("{{slug}}", proj or key)
        .replace("{{projectSlug}}", proj)
        .replace("{{key}}", key)
        .replace("{{title}}", args.title or key)
        .replace("{{englishTerm}}", args.english_term or key)
        .replace("{{conceptId}}", args.concept_id or f"concept:{key}")
        .replace("{{date}}", today_iso())
        .replace("{{timestamp}}", utc_now_iso())
    )
    data = json.loads(rendered)
    if args.commit and args.type == "learning-progress":
        raise LesError(
            2,
            "learning-progress records are stored inside learning-progress/learning-progress.json; "
            "create a draft without --commit then run 'promote', or use 'save --file'.",
        )
    if args.commit and args.type == "central":
        if not proj:
            raise LesError(2, "--project is required for 'central' with --commit (it sets sourceProject/sourceProjectName)")
        target = ensure_within(home, home / "central-library" / "items" / f"central_{key}.json")
        if target.exists() and not args.force:
            raise LesError(2, f"Record already exists at {target}. Use --force with --expected-revision to overwrite.")
        exp_rev = args.expected_revision if (target.exists() and args.force) else None
        write_record_optimistic(home, target, data, expected_revision=exp_rev)
        build_indexes(home)
    elif args.commit and proj:
        subdir_map = {
            "lesson": f"projects/{proj}/lessons/{key}.json",
            "concept": f"projects/{proj}/concepts/{key}.json",
            "decision": f"projects/{proj}/decisions/{key}.json",
            "project-note": f"projects/{proj}/notes/{key}.json",
            "project-review": f"projects/{proj}/notes/{key}.json",
            "project-closure": f"projects/{proj}/notes/{key}.json",
            "experiment": f"projects/{proj}/notes/{key}.json",
            "learning-question": f"projects/{proj}/notes/{key}.json",
            "agent-workflow": f"projects/{proj}/notes/{key}.json",
        }
        target = ensure_within(home, home / subdir_map[args.type])
        if target.exists() and not args.force:
            raise LesError(2, f"Record already exists at {target}. Use --force with --expected-revision to overwrite.")
        exp_rev = args.expected_revision if (target.exists() and args.force) else None
        write_record_optimistic(home, target, data, expected_revision=exp_rev)
        build_indexes(home)
    else:
        target = ensure_within(home, home / "inbox" / "needs-review" / "drafts" / f"{args.type}_{proj or 'global'}_{key}.json")
        if target.exists() and not args.force:
            raise LesError(2, f"Draft already exists at {target}. Use --force with --expected-revision to overwrite.")
        exp_rev = args.expected_revision if (target.exists() and args.force) else None
        write_record_optimistic(home, target, data, expected_revision=exp_rev)
    return {"ok": True, "type": args.type, "path": str(target), "draft": not args.commit}


def _save_learning_progress_entry(home: Path, lp_path: Path, data: dict[str, Any], expected_revision: int | None) -> dict[str, Any]:
    cfg = load_config(home)
    timeout = float(cfg.get("lock_timeout_seconds", 10.0))
    stale = float(cfg.get("stale_lock_seconds", 30.0))
    with WorkspaceLock(home, "workspace", timeout=timeout, stale_after=stale):
        items = read_json(lp_path) if lp_path.exists() else []
        if not isinstance(items, list):
            items = items.get("items", [])
        match_idx = None
        for i, item in enumerate(items):
            if item.get("id") == data.get("id") or (item.get("conceptId") == data.get("conceptId") and item.get("projectSlug") == data.get("projectSlug")):
                match_idx = i
                break
        if match_idx is not None:
            existing = items[match_idx]
            cur_rev = existing.get("revision")
            exp = expected_revision if expected_revision is not None else data.get("revision")
            if exp is None or cur_rev != exp:
                conflicts_dir = ensure_within(home, home / "inbox" / "needs-review" / "conflicts")
                conflicts_dir.mkdir(parents=True, exist_ok=True)
                ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
                rec_id = str(data.get("id") or "lp").replace(":", "_")
                conflict_path = ensure_within(home, conflicts_dir / f"{rec_id}.{ts}.{os.getpid()}.conflict.json")
                atomic_write_json(conflict_path, {
                    "conflict_detected_at": utc_now_iso(),
                    "target": str(lp_path),
                    "expected_revision": exp,
                    "actual_revision": cur_rev,
                    "incoming": data,
                })
                raise LesError(5, f"Optimistic concurrency conflict on learning-progress '{data.get('id')}'", {
                    "conflict_file": str(conflict_path),
                    "expected_revision": exp,
                    "actual_revision": cur_rev,
                })
            data["revision"] = int(cur_rev or 0) + 1
            data["updated_at"] = utc_now_iso()
            items[match_idx] = data
        else:
            data["revision"] = int(data.get("revision") or 1)
            data["updated_at"] = utc_now_iso()
            items.append(data)
        atomic_write_json(lp_path, items, backup=True)
    return data


def cmd_save(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    load_config(home)
    src = Path(args.file).resolve()
    if not src.exists() or not src.is_file():
        raise LesError(2, f"Source record file not found: {src}")
    raw_txt = src.read_text(encoding="utf-8")
    sec_hits = scan_text_secrets(raw_txt)
    if sec_hits:
        raise LesError(4, "Security: secret/PII detected in record; redact before saving", sec_hits)
    try:
        rec = json.loads(raw_txt)
    except Exception as e:
        raise LesError(3, f"Invalid JSON in {src}: {e}")

    projects_dir = home / "projects"
    known_projects = {p.name for p in projects_dir.iterdir() if p.is_dir()} if projects_dir.exists() else set()
    kind, errs = validate_single_record(rec, src.name, known_projects=known_projects)
    if errs:
        raise LesError(3, f"Record validation failed ({kind})", errs)

    target = resolve_record_target(home, rec, kind, explicit_target=getattr(args, "target", None))
    exp_rev = getattr(args, "expected_revision", None)
    if kind == "learning-progress":
        saved = _save_learning_progress_entry(home, target, rec, exp_rev)
    else:
        if target.exists():
            if exp_rev is None:
                exp_rev = rec.get("revision")
            if exp_rev is None:
                raise LesError(5, f"Updating existing record '{target.name}' requires 'revision' or --expected-revision")
        saved = write_record_optimistic(home, target, rec, expected_revision=exp_rev)
    build_indexes(home)
    return {"ok": True, "kind": kind, "path": str(target), "revision": saved.get("revision")}


def cmd_promote(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    load_config(home)
    src = ensure_within(home, Path(args.file))
    if not src.exists() or not src.is_file():
        raise LesError(2, f"Draft file not found: {src}")
    save_res = cmd_save(args)
    removed = False
    inbox_dir = ensure_within(home, home / "inbox" / "needs-review")
    if src.is_relative_to(inbox_dir) and src != Path(save_res["path"]).resolve():
        src.unlink()
        removed = True
    return {
        "ok": True,
        "kind": save_res["kind"],
        "promoted_to": save_res["path"],
        "revision": save_res["revision"],
        "removed_draft": removed,
    }


def cmd_retrieve(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    idx_path = ensure_within(home, home / "system" / "indexes" / "catalog.json")
    if not idx_path.exists():
        build_indexes(home)
    cat = read_json(idx_path)
    items = cat.get("items", [])
    tokens = [norm_ar(t) for t in (args.query or "").split() if t.strip()]
    top_k = max(1, min(50, int(args.top_k or 10)))

    scored: list[tuple[int, dict[str, Any]]] = []
    for it in items:
        if args.project and it.get("scope") != args.project:
            continue
        if args.domain and args.domain not in it.get("domainIds", []):
            continue
        if args.type and it.get("type") != args.type:
            continue
        if not tokens:
            scored.append((1, it))
            continue
        title_n = norm_ar(it.get("title", ""))
        sum_n = norm_ar(it.get("summary", ""))
        id_n = norm_ar(it.get("id", ""))
        hay = f"{title_n} {sum_n} {id_n}"
        if all(t in hay for t in tokens):
            score = 0
            for t in tokens:
                if t in title_n:
                    score += 6
                if t in id_n:
                    score += 4
                if t in sum_n:
                    score += 2
            scored.append((score, it))

    scored.sort(key=lambda pair: (-pair[0], pair[1].get("id", "")))
    results = [pair[1] for pair in scored[:top_k]]
    return {
        "ok": True,
        "query": args.query or "",
        "top_k": top_k,
        "total_matched": len(scored),
        "returned": len(results),
        "items": results,
    }


def cmd_build_site(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    val = validate_home(home)
    if not val["ok"]:
        raise LesError(3 if val.get("security_ok", True) else 4, "Cannot build site: validation/security failed", val)

    cfg = load_config(home)
    out_dir = validate_safe_base_dir(Path(args.out) if args.out else Path(cfg.get("site_output_dir", home / "site")), kind="site-output")
    skill_dir = Path(__file__).resolve().parent.parent
    tpl_dir = skill_dir / "assets" / "site-template"
    if not tpl_dir.exists():
        raise LesError(2, f"Missing site-template at {tpl_dir}")

    ds = collect_dataset(home)
    template_data_js = (tpl_dir / "assets" / "data" / "encyclopedia-data.js").read_text(encoding="utf-8")
    marker = "window.__LES_DECISION_CONFIDENCE__"
    idx = template_data_js.find(marker)
    if idx == -1:
        raise LesError(2, "Invalid site-template encyclopedia-data.js helper block")
    helpers_tail = template_data_js[idx:]
    generated_js = (
        "/* Generated deterministically by les.py build-site from JSON records. */\n"
        "window.__LES_DATA__ = " + json.dumps(ds, ensure_ascii=False, indent=2) + ";\n\n" + helpers_tail
    )

    out_dir.parent.mkdir(parents=True, exist_ok=True)
    stage_dir = Path(tempfile.mkdtemp(prefix=f".{out_dir.name}.stage.", dir=str(out_dir.parent)))
    try:
        shutil.copytree(tpl_dir, stage_dir, dirs_exist_ok=True)
        atomic_write_text(stage_dir / "assets" / "data" / "encyclopedia-data.js", generated_js)
        with WorkspaceLock(home, "site-build", float(cfg.get("lock_timeout_seconds", 10.0)), float(cfg.get("stale_lock_seconds", 30.0))):
            if out_dir.exists():
                old_dir = out_dir.with_name(f".{out_dir.name}.old.{os.getpid()}")
                if old_dir.exists():
                    shutil.rmtree(old_dir)
                os.replace(out_dir, old_dir)
                try:
                    os.replace(stage_dir, out_dir)
                except Exception:
                    os.replace(old_dir, out_dir)
                    raise
                shutil.rmtree(old_dir, ignore_errors=True)
            else:
                os.replace(stage_dir, out_dir)
    except Exception:
        if stage_dir.exists():
            shutil.rmtree(stage_dir, ignore_errors=True)
        raise

    return {
        "ok": True,
        "out": str(out_dir),
        "entry": str(out_dir / "index.html"),
        "counts": val["counts"],
    }


def cmd_backup(args: argparse.Namespace) -> dict[str, Any]:
    home = Path(args.home).resolve()
    load_config(home)
    out_zip = Path(args.out).resolve()
    if out_zip.is_relative_to(home):
        raise LesError(4, f"Backup zip '{out_zip}' must not be placed inside Learning Home '{home}'")
    if out_zip.exists() and not args.force:
        raise LesError(2, f"Backup file already exists at {out_zip}. Use --force to overwrite.")
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{out_zip.name}.", suffix=".tmp", dir=str(out_zip.parent))
    os.close(fd)
    tmp_zip = Path(tmp_name)
    files_count = 0
    try:
        with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for p in sorted(home.rglob("*")):
                if not p.is_file():
                    continue
                rel = p.relative_to(home)
                if rel.parts[:2] == ("system", ".locks") or p.name.endswith(".tmp"):
                    continue
                zf.write(p, arcname=rel.as_posix())
                files_count += 1
        os.replace(tmp_zip, out_zip)
    except Exception:
        if tmp_zip.exists():
            try:
                tmp_zip.unlink()
            except OSError:
                pass
        raise
    return {"ok": True, "home": str(home), "backup": str(out_zip), "files_count": files_count}


def cmd_restore(args: argparse.Namespace) -> dict[str, Any]:
    bak_zip = Path(args.backup).resolve()
    if not bak_zip.exists() or not bak_zip.is_file():
        raise LesError(2, f"Backup zip not found: {bak_zip}")
    new_home = validate_safe_base_dir(Path(args.home), kind="site-output")
    if new_home.exists():
        if not new_home.is_dir():
            raise LesError(2, f"Target path exists and is not a directory: {new_home}")
        if any(new_home.iterdir()) and not args.force:
            raise LesError(2, f"Refusing restore into non-empty directory '{new_home}'. Pass --force to overwrite.")
    new_home.mkdir(parents=True, exist_ok=True)

    restored_files = 0
    with zipfile.ZipFile(bak_zip, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            target = ensure_within(new_home, new_home / info.filename)
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, "r") as src_f:
                data = src_f.read()
            fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
            tmp_path = Path(tmp_name)
            try:
                with os.fdopen(fd, "wb") as dst_f:
                    dst_f.write(data)
                    dst_f.flush()
                    os.fsync(dst_f.fileno())
                os.replace(tmp_path, target)
            except Exception:
                if tmp_path.exists():
                    tmp_path.unlink(missing_ok=True)
                raise
            restored_files += 1

    cfg_path = new_home / "system" / "config.json"
    if cfg_path.exists():
        cfg = read_json(cfg_path)
        cfg["learning_home"] = str(new_home)
        cfg["site_output_dir"] = str(new_home / "site")
        cfg["updated_at"] = utc_now_iso()
        atomic_write_json(cfg_path, cfg)

    val = validate_home(new_home)
    if not val["ok"]:
        raise LesError(3 if val.get("security_ok", True) else 4, "Restored home failed validation", val)
    return {"ok": True, "home": str(new_home), "restored_files": restored_files, "validation_ok": val["ok"], "counts": val["counts"]}


def cmd_doctor(args: argparse.Namespace) -> dict[str, Any]:
    skill_dir = Path(__file__).resolve().parent.parent
    checks = {
        "python_version": sys.version.split()[0],
        "skill_md": (skill_dir / "SKILL.md").exists(),
        "schemas_count": len(list((skill_dir / "schemas").glob("*.schema.json"))),
        "templates_count": len(list((skill_dir / "templates").glob("*.json"))),
        "site_template_pages": len(list((skill_dir / "assets" / "site-template").glob("*.html"))),
    }
    ok = checks["skill_md"] and checks["schemas_count"] >= 9 and checks["templates_count"] >= 12 and checks["site_template_pages"] == 9
    if args.home:
        val = validate_home(Path(args.home).resolve())
        checks["home_valid"] = val["ok"]
        checks["home_counts"] = val["counts"]
        ok = ok and val["ok"]
    return {"ok": ok, "checks": checks}


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="les.py", description="Learning Engineering Mentor CLI")
    p.add_argument("--json", action="store_true", help="Output JSON")
    sub = p.add_subparsers(dest="cmd", required=True)

    for name in ("init-home", "validate", "index"):
        sp = sub.add_parser(name)
        sp.add_argument("--home", required=True)
        sp.add_argument("--json", action="store_true", dest="sub_json")

    sp_ip = sub.add_parser("init-project")
    sp_ip.add_argument("--home", required=True)
    sp_ip.add_argument("--slug", required=True)
    sp_ip.add_argument("--name")
    sp_ip.add_argument("--tagline")
    sp_ip.add_argument("--status", default="active")
    sp_ip.add_argument("--joined-at")
    sp_ip.add_argument("--color")
    sp_ip.add_argument("--domains")
    sp_ip.add_argument("--summary")
    sp_ip.add_argument("--stack")
    sp_ip.add_argument("--force", action="store_true")
    sp_ip.add_argument("--json", action="store_true", dest="sub_json")

    sp_new = sub.add_parser("new", help="Create a draft record in inbox/needs-review/drafts/")
    sp_new.add_argument("--home", required=True)
    sp_new.add_argument("--type", required=True)
    sp_new.add_argument("--project")
    sp_new.add_argument("--key", required=True, help="Lowercase slug [a-z0-9-]+ without prefix (e.g. rl-01, not lp:rl-01)")
    sp_new.add_argument("--title")
    sp_new.add_argument("--english-term")
    sp_new.add_argument("--concept-id")
    sp_new.add_argument("--commit", action="store_true")
    sp_new.add_argument("--force", action="store_true")
    sp_new.add_argument("--expected-revision", type=int)
    sp_new.add_argument("--json", action="store_true", dest="sub_json")

    sp_save = sub.add_parser("save", help="Save or update a committed record with mandatory revision check")
    sp_save.add_argument("--home", required=True)
    sp_save.add_argument("--file", required=True)
    sp_save.add_argument("--target")
    sp_save.add_argument("--expected-revision", type=int)
    sp_save.add_argument("--json", action="store_true", dest="sub_json")

    sp_prom = sub.add_parser("promote", help="Validate and promote a draft from inbox/needs-review/drafts/ (removes draft on success)")
    sp_prom.add_argument("--home", required=True)
    sp_prom.add_argument("--file", required=True)
    sp_prom.add_argument("--expected-revision", type=int)
    sp_prom.add_argument("--json", action="store_true", dest="sub_json")

    sp_sc = sub.add_parser("scan-secrets")
    sp_sc.add_argument("--home", required=True)
    sp_sc.add_argument("--redact", action="store_true")
    sp_sc.add_argument("--json", action="store_true", dest="sub_json")

    sp_ret = sub.add_parser("retrieve")
    sp_ret.add_argument("--home", required=True)
    sp_ret.add_argument("--query", default="")
    sp_ret.add_argument("--project")
    sp_ret.add_argument("--domain")
    sp_ret.add_argument("--type")
    sp_ret.add_argument("--top-k", type=int, default=10)
    sp_ret.add_argument("--json", action="store_true", dest="sub_json")

    sp_bs = sub.add_parser("build-site")
    sp_bs.add_argument("--home", required=True)
    sp_bs.add_argument("--out")
    sp_bs.add_argument("--json", action="store_true", dest="sub_json")

    sp_bak = sub.add_parser("backup", help="Create a zip backup of Learning Home (excluding locks and temp files)")
    sp_bak.add_argument("--home", required=True)
    sp_bak.add_argument("--out", required=True)
    sp_bak.add_argument("--force", action="store_true")
    sp_bak.add_argument("--json", action="store_true", dest="sub_json")

    sp_res = sub.add_parser("restore", help="Restore Learning Home from a zip backup into a new directory")
    sp_res.add_argument("--backup", required=True)
    sp_res.add_argument("--home", required=True)
    sp_res.add_argument("--force", action="store_true")
    sp_res.add_argument("--json", action="store_true", dest="sub_json")

    sp_doc = sub.add_parser("doctor", help="Check skill package health (pass --home only for an initialized Learning Home)")
    sp_doc.add_argument("--home")
    sp_doc.add_argument("--json", action="store_true", dest="sub_json")

    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    want_json = bool(getattr(args, "json", False) or getattr(args, "sub_json", False))

    try:
        if args.cmd == "init-home":
            res = cmd_init_home(args)
        elif args.cmd == "init-project":
            res = cmd_init_project(args)
        elif args.cmd == "new":
            res = cmd_new(args)
        elif args.cmd == "save":
            res = cmd_save(args)
        elif args.cmd == "promote":
            res = cmd_promote(args)
        elif args.cmd == "validate":
            res = validate_home(Path(args.home).resolve())
            if not res["ok"]:
                code = 4 if not res.get("security_ok", True) else 3
                raise LesError(code, "Validation failed", res)
        elif args.cmd == "scan-secrets":
            res = scan_home_secrets(Path(args.home).resolve(), redact=args.redact)
            if not res["ok"]:
                raise LesError(4, "Secrets/PII or forbidden files detected", res)
        elif args.cmd == "retrieve":
            res = cmd_retrieve(args)
        elif args.cmd == "index":
            res = build_indexes(Path(args.home).resolve())
        elif args.cmd == "build-site":
            res = cmd_build_site(args)
        elif args.cmd == "backup":
            res = cmd_backup(args)
        elif args.cmd == "restore":
            res = cmd_restore(args)
        elif args.cmd == "doctor":
            res = cmd_doctor(args)
            if not res["ok"]:
                raise LesError(3, "Doctor checks failed", res)
        else:
            raise LesError(2, f"Unknown command: {args.cmd}")

        if want_json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            print(json.dumps(res, ensure_ascii=False))
        return 0

    except LesError as e:
        out = {"ok": False, "error": e.message, "code": e.code, "detail": e.detail}
        print(json.dumps(out, ensure_ascii=False, indent=2) if want_json else f"ERROR ({e.code}): {e.message}", file=sys.stderr if not want_json else sys.stdout)
        return e.code


if __name__ == "__main__":
    raise SystemExit(main())
