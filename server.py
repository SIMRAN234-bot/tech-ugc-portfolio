"""
Persistent SQLite-backed server for Tech UGC Portfolio.

Stores ALL portfolio state, revision history, uploaded file metadata,
owner passcode hash, and active sessions in ./data/portfolio.db (SQLite WAL).
Uploaded binary files live in ./uploads/ and are served with byte-range
support for smooth video scrubbing across every browser.

Security model:
- Viewers only get GET /api/portfolio (published read-only content).
- ALL writes, Media Library listing, DB status, and Revision History endpoints
  require a valid owner Bearer token from POST /api/login (HTTP 401 otherwise).

Run with: python server.py
"""

from __future__ import annotations

import getpass
import hashlib
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.parse
import uuid
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
UPLOADS_DIR = ROOT_DIR / "uploads"
DB_FILE = DATA_DIR / "portfolio.db"

# Legacy JSON files (auto-migrated into SQLite once on startup if present)
LEGACY_PORTFOLIO_FILE = DATA_DIR / "portfolio-data.json"
LEGACY_AUTH_FILE = DATA_DIR / "auth.json"
LEGACY_SESSIONS_FILE = DATA_DIR / "sessions.json"

DEFAULT_PASSCODE = os.environ.get("OWNER_PASSCODE", "")
SALT = "ugc_server_salt_v1"
PBKDF2_ITERATIONS = 200_000
MAX_UPLOAD_BYTES = 250 * 1024 * 1024  # 250 MB
MAX_REVISIONS_KEPT = 40
FAILED_LOGINS: dict[str, list[float]] = {}
RATE_LIMIT_MAX_ATTEMPTS = 8
RATE_LIMIT_WINDOW_SEC = 300  # 5 minutes

ALLOWED_UPLOAD_EXTS = {
    # Images
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp",
    # Video & Audio
    ".mp4", ".webm", ".mov", ".m4v", ".ogv", ".mp3", ".wav", ".m4a", ".ogg",
    # Documents & Media Kits
    ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".txt", ".csv", ".zip", ".rtf",
}
SAFE_INLINE_EXTS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp",
    ".mp4", ".webm", ".mov", ".m4v", ".ogv", ".mp3", ".wav", ".m4a", ".ogg", ".pdf",
}

DB_LOCK = threading.Lock()

mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("video/mp4", ".m4v")
mimetypes.add_type("video/webm", ".webm")
mimetypes.add_type("video/quicktime", ".mov")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/avif", ".avif")

DEFAULT_PORTFOLIO: dict[str, Any] = {
    "brandName": "YourBrand",
    "brandSuffix": ".ugc",
    "creatorHandle": "@yourhandle",
    "year": "2026",
    "footerTagline": "Tech & AI Short-Form Creator",
    "glassShatterEnabled": False,
    "navCtaLabel": "Book a shoot",
    "heroBadge": "Tech & AI UGC Creator",
    "heroTitleLine1": "Tech videos",
    "heroTitleAccent": "people watch",
    "heroTitleLine2": "till the end.",
    "heroSubtitle": (
        "I craft crisp, honest vertical videos for software, gadgets, and AI apps — "
        "built to blend right into the feed while moving real clicks and downloads."
    ),
    "heroPrimaryCta": "Explore my reels ↗",
    "heroSecondaryCta": "Let's collaborate",
    "stats": [
        {"id": "st-1", "value": "10+", "label": "Sample reels"},
        {"id": "st-2", "value": "2.4K", "label": "Audience reach"},
        {"id": "st-3", "value": "6", "label": "Core formats"},
    ],
    "sphereImages": [],
    "liquidTextWord": "TECH UGC",
    "liquidTextCaption": "Drag across the word to pull liquid ink",
    "liquidTextColor": "#FFF4B8",
    "liquidTextAccent": "#D2042D",
    "liquidTextAutoplay": True,
    "aboutTitleStart": "Why brands pick",
    "aboutTitleAccent": "this creative style",
    "aboutSubtitle": (
        "Viewers skip polished commercials in half a second. I film sharp, "
        "conversational demos from a real user perspective so your product clicks "
        "immediately across TikTok, Reels, and Shorts."
    ),
    "aboutPhoto": {"url": "", "fileKey": "", "fileName": ""},
    "nicheTags": [
        "AI Tools", "Mobile Apps", "Productivity",
        "Study Tech", "Wearables & Gear", "Digital Wellness",
    ],
    "approachCards": [
        {"id": "ap-1", "title": "Scroll-stopping openers", "description": "Visual pattern interrupts and curiosity-first lines engineered for the crucial first two seconds."},
        {"id": "ap-2", "title": "Crystal-clear product demos", "description": "Clean screen recordings, overhead desk shots, and natural walkthroughs that show value without fluff."},
        {"id": "ap-3", "title": "Made to feel native", "description": "Edited with modern pacing, subtle captions, and creator-first framing so it never triggers ad blindness."},
        {"id": "ap-4", "title": "Built for action", "description": "Every script lands on a smooth next step — app installs, waitlist signups, saves, or promo redemptions."},
    ],
    "workTitleStart": "Selected",
    "workTitleAccent": "reel samples",
    "workSubtitle": (
        "Filter by product category or tap any vertical frame to preview with audio. "
        "Upload your own clips and cover images anytime from Owner Studio."
    ),
    "filterCategories": ["All", "AI Tools", "Productivity", "Study Tech", "Consumer Apps", "Wellness"],
    "reels": [
        {"id": "r-1", "title": "30-second AI workflow breakdown", "niche": "AI Tools", "format": "POV Screen Demo", "duration": "0:32", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-2", "title": "Prompt hack that saved an hour", "niche": "AI Tools", "format": "Talking Head + Demo", "duration": "0:28", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-3", "title": "Morning planning stack setup", "niche": "Productivity", "format": "Desk Overhead", "duration": "0:41", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-4", "title": "Why I ditched sticky notes", "niche": "Productivity", "format": "Problem / Solution", "duration": "0:24", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-5", "title": "Exam prep app speed test", "niche": "Study Tech", "format": "Tablet Walkthrough", "duration": "0:37", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-6", "title": "Good vs better note-taking flow", "niche": "Study Tech", "format": "Side-by-Side", "duration": "0:35", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-7", "title": "First impressions unboxing clip", "niche": "Consumer Apps", "format": "Handheld Review", "duration": "0:29", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-8", "title": "3 hidden features worth trying", "niche": "Consumer Apps", "format": "Fast Listicle", "duration": "0:19", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-9", "title": "Screen-time reset routine", "niche": "Wellness", "format": "Day-in-the-Life", "duration": "0:44", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
        {"id": "r-10", "title": "Honest weekly habit app check-in", "niche": "Wellness", "format": "Voiceover + B-Roll", "duration": "0:31", "video": {"url": "", "fileKey": ""}, "poster": {"url": "", "fileKey": ""}},
    ],
    "servicesTitleStart": "What we can",
    "servicesTitleAccent": "build together",
    "servicesSubtitle": "Flexible short-form packages tailored for launch campaigns, paid media testing, and always-on social feeds.",
    "services": [
        {"id": "sv-1", "title": "Organic Short-Form UGC", "description": "Natural, story-driven vertical clips crafted for TikTok, Instagram Reels, and YouTube Shorts.", "icon": "🎬"},
        {"id": "sv-2", "title": "Paid Social Ad Creatives", "description": "Performance-minded edits structured with crisp hooks, proof moments, and clear conversion cues.", "icon": "⚡"},
        {"id": "sv-3", "title": "Hook & Angle Packs", "description": "Multiple alternate opening hooks and endings paired with a core video so your media team can A/B test fast.", "icon": "🧩"},
        {"id": "sv-4", "title": "App & SaaS Walkthroughs", "description": "Clean mobile or desktop screen recordings paired with tight voiceovers that simplify complex features.", "icon": "📱"},
        {"id": "sv-5", "title": "Usage & Whitelisting", "description": "Extended paid usage rights and creator handle licensing when a winning ad is ready to scale.", "icon": "✨"},
        {"id": "sv-6", "title": "Raw Footage Vault", "description": "Unedited B-roll, alternate takes, and clean screen captures delivered neatly for your in-house editors.", "icon": "🗂️"},
    ],
    "formatsLabel": "Formats filmed",
    "formatsList": ["POV Screen Demos", "Talking Head Reviews", "Problem-to-Solution", "Side-by-Side Comparisons", "Rapid Listicles", "Voiceover + B-Roll"],
    "processTitleStart": "How a",
    "processTitleHighlight": "smooth shoot",
    "processTitleEnd": "runs",
    "processSteps": [
        {"id": "pr-1", "title": "Creative brief", "description": "Share your product link, goal, key features, and target audience."},
        {"id": "pr-2", "title": "Hooks & script", "description": "I pitch punchy angles and a concise talking-point outline for quick sign-off."},
        {"id": "pr-3", "title": "Film & capture", "description": "9:16 video filming, crisp lighting, clean audio, and sharp app recordings."},
        {"id": "pr-4", "title": "Edit & polish", "description": "Tight pacing, dynamic captions, sound cues, and native mobile formatting."},
        {"id": "pr-5", "title": "Deliver & refine", "description": "Final HD exports delivered ready to post, including one smooth revision pass."},
    ],
    "contactTitleStart": "Have a product",
    "contactTitleAccent": "worth showing off?",
    "contactSubtitle": "Currently open for UGC retainers, single launch sprints, and paid ad creative bundles. Send your brief or say hello directly.",
    "contactActions": [
        {"id": "ct-1", "label": "Send an Instagram DM", "sublabel": "@yourhandle", "url": "https://instagram.com"},
        {"id": "ct-2", "label": "Email for brand deals", "sublabel": "hello@yourbrand.ugc", "url": "mailto:hello@yourbrand.ugc"},
    ],
    "theme": {
        "primaryColor": "#d2042d",
        "primaryGlow": "#ff2a54",
        "secondaryColor": "#fff4b8",
        "cardSoftColor": "#fffbeb",
        "textColor": "#ffffff",
        "bgColor": "#000000",
        "displayFont": "Instrument Serif",
        "bodyFont": "Plus Jakarta Sans",
        "headingBold": False,
        "headingItalic": False,
        "bodyBold": False,
        "cardRadius": 24,
        "buttonRadius": 999,
        "borderWidth": 2,
        "showGrid": True,
        "gridColor": "#ffffff",
        "fontScale": 100,
    },
    "customSections": [],
}


def hash_passcode(code: str) -> str:
    """Strong salted PBKDF2-HMAC-SHA256 hash stored ONLY in backend SQLite DB."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", code.strip().encode("utf-8"), salt.encode("utf-8"), PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_passcode_hash(code: str, stored: str) -> tuple[bool, bool]:
    """Returns (is_valid, needs_upgrade_to_pbkdf2)."""
    candidate = code.strip()
    if stored.startswith("pbkdf2_sha256$"):
        parts = stored.split("$")
        if len(parts) != 4:
            return False, False
        iters = int(parts[1])
        salt = parts[2]
        expected_hex = parts[3]
        dk = hashlib.pbkdf2_hmac("sha256", candidate.encode("utf-8"), salt.encode("utf-8"), iters)
        return secrets.compare_digest(dk.hex(), expected_hex), False
    # Legacy SHA-256 verification (auto-upgrades to PBKDF2 on successful login)
    legacy = hashlib.sha256(f"{SALT}:{candidate}".encode("utf-8")).hexdigest()
    ok = secrets.compare_digest(legacy, stored)
    return ok, ok


def now_ts() -> int:
    return int(time.time())


def connect_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_FILE), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

    with DB_LOCK, connect_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS portfolio_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                data_json TEXT NOT NULL,
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS revisions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                revision INTEGER NOT NULL,
                summary TEXT NOT NULL,
                data_json TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS uploads (
                stored_name TEXT PRIMARY KEY,
                orig_name TEXT NOT NULL,
                url TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                ext TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                uploaded_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS auth (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                passcode_hash TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS change_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                revision INTEGER NOT NULL,
                action TEXT NOT NULL,
                field_path TEXT NOT NULL,
                field_label TEXT NOT NULL,
                old_value TEXT,
                new_value TEXT,
                created_at INTEGER NOT NULL
            );
            """
        )

        # Auto-migrate portfolio_state from legacy JSON if table is empty
        row = conn.execute("SELECT id FROM portfolio_state WHERE id = 1").fetchone()
        if not row:
            initial = DEFAULT_PORTFOLIO
            source_note = "Initial database seed"
            if LEGACY_PORTFOLIO_FILE.exists():
                try:
                    loaded = json.loads(LEGACY_PORTFOLIO_FILE.read_text(encoding="utf-8"))
                    if isinstance(loaded, dict):
                        initial = {**DEFAULT_PORTFOLIO, **loaded}
                        source_note = "Migrated from portfolio-data.json"
                except Exception:
                    pass
            js = json.dumps(initial, ensure_ascii=False)
            ts = now_ts()
            conn.execute(
                "INSERT INTO portfolio_state (id, data_json, revision, updated_at) VALUES (1, ?, 1, ?)",
                (js, ts),
            )
            conn.execute(
                "INSERT INTO revisions (revision, summary, data_json, created_at) VALUES (1, ?, ?, ?)",
                (source_note, js, ts),
            )

        # Auto-migrate auth passcode (no hardcoded password literal in source!)
        arow = conn.execute("SELECT id FROM auth WHERE id = 1").fetchone()
        if not arow:
            pw_hash = ""
            if LEGACY_AUTH_FILE.exists():
                try:
                    auth_json = json.loads(LEGACY_AUTH_FILE.read_text(encoding="utf-8"))
                    if auth_json.get("passcodeHash"):
                        pw_hash = str(auth_json["passcodeHash"])
                except Exception:
                    pass
            if not pw_hash:
                initial_pw = DEFAULT_PASSCODE
                if not initial_pw:
                    print("\n[First-time setup] No owner passcode found in database.")
                    initial_pw = getpass.getpass("Create your owner passcode (min 6 chars): ").strip()
                    while len(initial_pw) < 6:
                        initial_pw = getpass.getpass("Please enter at least 6 characters: ").strip()
                pw_hash = hash_passcode(initial_pw)
            conn.execute(
                "INSERT INTO auth (id, passcode_hash, updated_at) VALUES (1, ?, ?)",
                (pw_hash, now_ts()),
            )

        # Auto-migrate active sessions
        if LEGACY_SESSIONS_FILE.exists():
            try:
                sess = json.loads(LEGACY_SESSIONS_FILE.read_text(encoding="utf-8"))
                ts = now_ts()
                for tok in sess.get("tokens", []):
                    if isinstance(tok, str) and tok:
                        conn.execute(
                            "INSERT OR IGNORE INTO sessions (token, created_at) VALUES (?, ?)",
                            (tok, ts),
                        )
            except Exception:
                pass

        # Index any existing files in ./uploads/ not yet tracked in SQLite
        for p in UPLOADS_DIR.iterdir():
            if not p.is_file():
                continue
            exists = conn.execute(
                "SELECT 1 FROM uploads WHERE stored_name = ?", (p.name,)
            ).fetchone()
            if not exists:
                st = p.stat()
                ctype, _ = mimetypes.guess_type(str(p))
                conn.execute(
                    "INSERT INTO uploads (stored_name, orig_name, url, mime_type, ext, size_bytes, uploaded_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        p.name,
                        p.name,
                        f"/uploads/{p.name}",
                        ctype or "application/octet-stream",
                        p.suffix.lower(),
                        st.st_size,
                        int(st.st_mtime),
                    ),
                )
        conn.commit()


def db_get_portfolio() -> tuple[dict[str, Any], int, int]:
    with DB_LOCK, connect_db() as conn:
        row = conn.execute(
            "SELECT data_json, revision, updated_at FROM portfolio_state WHERE id = 1"
        ).fetchone()
        if not row:
            return DEFAULT_PORTFOLIO, 1, now_ts()
        try:
            parsed = json.loads(row["data_json"])
            return {**DEFAULT_PORTFOLIO, **parsed}, int(row["revision"]), int(row["updated_at"])
        except Exception:
            return DEFAULT_PORTFOLIO, int(row["revision"]), int(row["updated_at"])


def _human_token(tok: str) -> str:
    """Turn camelCase keys like primaryColor or reels[0] into readable labels."""
    m = re.match(r"^([a-zA-Z0-9_]+)\[(\d+)\]$", tok)
    if m:
        base, idx = m.group(1), int(m.group(2)) + 1
        words = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", base).replace("_", " ").strip().title()
        return f"{words} #{idx}"
    return re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", tok).replace("_", " ").strip().title()


def human_label(path: str) -> str:
    parts = [p for p in path.split(".") if p]
    return " → ".join(_human_token(p) for p in parts) if parts else "Portfolio"


def format_diff_val(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, bool):
        return "ON" if val else "OFF"
    if isinstance(val, (int, float)):
        return str(val)
    if isinstance(val, str):
        return val if len(val) <= 300 else val[:297] + "..."
    try:
        s = json.dumps(val, ensure_ascii=False)
        return s if len(s) <= 300 else s[:297] + "..."
    except Exception:
        return str(val)


def compute_changes(old_obj: Any, new_obj: Any, prefix: str = "") -> list[dict[str, str]]:
    """Recursively compares old and new portfolio states to log every tiny change."""
    changes: list[dict[str, str]] = []
    if len(changes) >= 120:
        return changes

    if type(old_obj) is not type(new_obj):
        changes.append({
            "action": "modified",
            "field_path": prefix or "root",
            "field_label": human_label(prefix),
            "old_value": format_diff_val(old_obj),
            "new_value": format_diff_val(new_obj),
        })
        return changes

    if isinstance(new_obj, dict):
        keys = list(dict.fromkeys(list(old_obj.keys()) + list(new_obj.keys())))
        for k in keys:
            if k == "_meta":
                continue
            sub_path = f"{prefix}.{k}" if prefix else k
            if k not in old_obj:
                if new_obj[k] not in ("", None, [], {}):
                    changes.append({
                        "action": "added",
                        "field_path": sub_path,
                        "field_label": human_label(sub_path),
                        "old_value": "",
                        "new_value": format_diff_val(new_obj[k]),
                    })
            elif k not in new_obj:
                changes.append({
                    "action": "removed",
                    "field_path": sub_path,
                    "field_label": human_label(sub_path),
                    "old_value": format_diff_val(old_obj[k]),
                    "new_value": "",
                })
            else:
                changes.extend(compute_changes(old_obj[k], new_obj[k], sub_path))
            if len(changes) >= 120:
                break
        return changes

    if isinstance(new_obj, list):
        max_len = max(len(old_obj), len(new_obj))
        for i in range(max_len):
            item_path = f"{prefix}[{i}]"
            if i >= len(old_obj):
                item = new_obj[i]
                lbl_hint = item.get("title") or item.get("label") or item.get("type") or item.get("fileName") or "" if isinstance(item, dict) else ""
                changes.append({
                    "action": "added",
                    "field_path": item_path,
                    "field_label": human_label(item_path) + (f" ({lbl_hint})" if lbl_hint else ""),
                    "old_value": "",
                    "new_value": format_diff_val(item),
                })
            elif i >= len(new_obj):
                item = old_obj[i]
                lbl_hint = item.get("title") or item.get("label") or item.get("type") or item.get("fileName") or "" if isinstance(item, dict) else ""
                changes.append({
                    "action": "removed",
                    "field_path": item_path,
                    "field_label": human_label(item_path) + (f" ({lbl_hint})" if lbl_hint else ""),
                    "old_value": format_diff_val(item),
                    "new_value": "",
                })
            else:
                changes.extend(compute_changes(old_obj[i], new_obj[i], item_path))
            if len(changes) >= 120:
                break
        return changes

    if old_obj != new_obj:
        changes.append({
            "action": "modified",
            "field_path": prefix,
            "field_label": human_label(prefix),
            "old_value": format_diff_val(old_obj),
            "new_value": format_diff_val(new_obj),
        })
    return changes


def db_log_event(action: str, field_path: str, field_label: str, old_val: str = "", new_val: str = "", revision: int = 0) -> None:
    ts = now_ts()
    with DB_LOCK, connect_db() as conn:
        if revision <= 0:
            cur = conn.execute("SELECT revision FROM portfolio_state WHERE id = 1").fetchone()
            revision = int(cur["revision"]) if cur else 1
        conn.execute(
            "INSERT INTO change_log (revision, action, field_path, field_label, old_value, new_value, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (revision, action, field_path, field_label, old_val, new_val, ts),
        )
        conn.execute(
            "DELETE FROM change_log WHERE id NOT IN (SELECT id FROM change_log ORDER BY id DESC LIMIT 300)"
        )
        conn.commit()


def db_save_portfolio(payload: dict[str, Any], summary: str = "") -> tuple[int, int]:
    merged = {**DEFAULT_PORTFOLIO, **payload}
    js = json.dumps(merged, ensure_ascii=False)
    ts = now_ts()
    with DB_LOCK, connect_db() as conn:
        cur = conn.execute("SELECT data_json, revision FROM portfolio_state WHERE id = 1").fetchone()
        next_rev = (int(cur["revision"]) + 1) if cur else 1
        old_data = DEFAULT_PORTFOLIO
        if cur:
            try:
                old_data = {**DEFAULT_PORTFOLIO, **json.loads(cur["data_json"])}
            except Exception:
                old_data = DEFAULT_PORTFOLIO

        diffs = compute_changes(old_data, merged)
        if not summary:
            if not diffs:
                summary = "No field changes detected"
            elif len(diffs) <= 2:
                summary = "; ".join(f"{d['field_label']} ({d['action']})" for d in diffs)
            else:
                summary = f"{diffs[0]['field_label']}, {diffs[1]['field_label']} + {len(diffs) - 2} more"

        conn.execute(
            "UPDATE portfolio_state SET data_json = ?, revision = ?, updated_at = ? WHERE id = 1",
            (js, next_rev, ts),
        )
        conn.execute(
            "INSERT INTO revisions (revision, summary, data_json, created_at) VALUES (?, ?, ?, ?)",
            (next_rev, summary, js, ts),
        )
        for d in diffs:
            conn.execute(
                "INSERT INTO change_log (revision, action, field_path, field_label, old_value, new_value, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (next_rev, d["action"], d["field_path"], d["field_label"], d["old_value"], d["new_value"], ts),
            )
        conn.execute(
            "DELETE FROM revisions WHERE id NOT IN ("
            "  SELECT id FROM revisions ORDER BY id DESC LIMIT ?"
            ")",
            (MAX_REVISIONS_KEPT,),
        )
        conn.execute(
            "DELETE FROM change_log WHERE id NOT IN (SELECT id FROM change_log ORDER BY id DESC LIMIT 300)"
        )
        conn.commit()
    return next_rev, ts


def db_status_for_owner() -> dict[str, Any]:
    with DB_LOCK, connect_db() as conn:
        st = conn.execute(
            "SELECT revision, updated_at FROM portfolio_state WHERE id = 1"
        ).fetchone()
        rev_count = conn.execute("SELECT COUNT(*) AS c FROM revisions").fetchone()["c"]
        up_count = conn.execute("SELECT COUNT(*) AS c FROM uploads").fetchone()["c"]
        change_count = conn.execute("SELECT COUNT(*) AS c FROM change_log").fetchone()["c"]
        counts_by_rev = {
            int(r["revision"]): int(r["c"])
            for r in conn.execute(
                "SELECT revision, COUNT(*) AS c FROM change_log GROUP BY revision"
            ).fetchall()
        }
        revs = [
            {
                "id": int(r["id"]),
                "revision": int(r["revision"]),
                "summary": r["summary"],
                "changeCount": counts_by_rev.get(int(r["revision"]), 0),
                "createdAt": int(r["created_at"]),
            }
            for r in conn.execute(
                "SELECT id, revision, summary, created_at FROM revisions ORDER BY id DESC LIMIT 20"
            ).fetchall()
        ]
        changes = [
            {
                "id": int(c["id"]),
                "revision": int(c["revision"]),
                "action": c["action"],
                "fieldPath": c["field_path"],
                "fieldLabel": c["field_label"],
                "oldValue": c["old_value"] or "",
                "newValue": c["new_value"] or "",
                "createdAt": int(c["created_at"]),
            }
            for c in conn.execute(
                "SELECT id, revision, action, field_path, field_label, old_value, new_value, created_at "
                "FROM change_log ORDER BY id DESC LIMIT 120"
            ).fetchall()
        ]
    db_size = DB_FILE.stat().st_size if DB_FILE.exists() else 0
    return {
        "engine": "SQLite (WAL)",
        "dbFile": "data/portfolio.db",
        "revision": int(st["revision"]) if st else 1,
        "updatedAt": int(st["updated_at"]) if st else now_ts(),
        "totalRevisions": int(rev_count),
        "totalChanges": int(change_count),
        "totalUploads": int(up_count),
        "dbSizeBytes": db_size,
        "revisions": revs,
        "changes": changes,
    }


def sanitize_ext(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    return ext if ext in ALLOWED_UPLOAD_EXTS else ""


class PortfolioHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        print(f"[server] {self.address_string()} - {fmt % args}")

    def send_json(self, status: int, data: Any) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.end_headers()
        self.wfile.write(body)

    def read_body_bytes(self, max_bytes: int = MAX_UPLOAD_BYTES) -> bytes | None:
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            return b""
        try:
            length = int(raw_len)
        except ValueError:
            return None
        if length < 0 or length > max_bytes:
            return None
        return self.rfile.read(length)

    def get_bearer_token(self) -> str:
        auth = self.headers.get("Authorization", "")
        return auth[7:].strip() if auth.startswith("Bearer ") else ""

    def is_authenticated(self) -> bool:
        token = self.get_bearer_token()
        if not token:
            return False
        with DB_LOCK, connect_db() as conn:
            row = conn.execute("SELECT 1 FROM sessions WHERE token = ?", (token,)).fetchone()
            return row is not None

    def require_auth(self) -> bool:
        if self.is_authenticated():
            return True
        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Owner authentication required."})
        return False

    def serve_file_with_range(
        self, file_path: Path, cache_control: str = "no-cache", download: bool = False
    ) -> None:
        if not file_path.exists() or not file_path.is_file():
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            return

        total_size = file_path.stat().st_size
        ctype, _ = mimetypes.guess_type(str(file_path))
        if not ctype:
            ctype = "application/octet-stream"
        disp = f'attachment; filename="{file_path.name}"' if download else None

        range_header = self.headers.get("Range")
        if range_header:
            m = re.match(r"bytes=(\d*)-(\d*)", range_header)
            if m:
                start_s, end_s = m.groups()
                start = int(start_s) if start_s else 0
                end = int(end_s) if end_s else total_size - 1
                end = min(end, total_size - 1)
                if start >= total_size or start > end:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Content-Range", f"bytes */{total_size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                chunk_len = end - start + 1
                self.send_response(HTTPStatus.PARTIAL_CONTENT)
                self.send_header("Content-Type", ctype)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{total_size}")
                self.send_header("Content-Length", str(chunk_len))
                self.send_header("Cache-Control", cache_control)
                if disp:
                    self.send_header("Content-Disposition", disp)
                self.end_headers()
                with file_path.open("rb") as fh:
                    fh.seek(start)
                    remaining = chunk_len
                    while remaining > 0:
                        buf = fh.read(min(65536, remaining))
                        if not buf:
                            break
                        self.wfile.write(buf)
                        remaining -= len(buf)
                return

        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(total_size))
        self.send_header("Cache-Control", cache_control)
        if disp:
            self.send_header("Content-Disposition", disp)
        self.end_headers()
        with file_path.open("rb") as fh:
            while True:
                buf = fh.read(65536)
                if not buf:
                    break
                self.wfile.write(buf)

    # ── GET ────────────────────────────────────────────────────────────────────

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self.send_json(HTTPStatus.OK, {"ok": True, "engine": "sqlite"})
            return

        # Public read-only published content (NO database internals leaked!)
        if path == "/api/portfolio":
            data, _, _ = db_get_portfolio()
            self.send_json(HTTPStatus.OK, data)
            return

        # Public opaque change token so open viewer tabs auto-update live when owner saves
        if path == "/api/version":
            _, rev, updated_at = db_get_portfolio()
            token = hashlib.sha1(f"{rev}:{updated_at}".encode("utf-8")).hexdigest()[:12]
            self.send_json(HTTPStatus.OK, {"v": token})
            return

        if path == "/api/session":
            self.send_json(HTTPStatus.OK, {"authenticated": self.is_authenticated()})
            return

        # Owner-only Database Status & Revision History
        if path == "/api/db/status":
            if not self.require_auth():
                return
            self.send_json(HTTPStatus.OK, db_status_for_owner())
            return

        # Owner-only Media Library metadata from SQLite
        if path == "/api/uploads":
            if not self.require_auth():
                return
            with DB_LOCK, connect_db() as conn:
                rows = conn.execute(
                    "SELECT stored_name, orig_name, url, mime_type, ext, size_bytes, uploaded_at "
                    "FROM uploads ORDER BY uploaded_at DESC"
                ).fetchall()
            files = [
                {
                    "name": r["stored_name"],
                    "origName": r["orig_name"],
                    "url": r["url"],
                    "mime": r["mime_type"],
                    "ext": r["ext"],
                    "size": int(r["size_bytes"]),
                    "modified": int(r["uploaded_at"]),
                }
                for r in rows
            ]
            self.send_json(HTTPStatus.OK, {"files": files})
            return

        if path.startswith("/uploads/"):
            fname = os.path.basename(urllib.parse.unquote(path[len("/uploads/"):]))
            target = (UPLOADS_DIR / fname).resolve()
            if UPLOADS_DIR.resolve() not in target.parents:
                self.send_json(HTTPStatus.FORBIDDEN, {"error": "Forbidden"})
                return
            is_download = target.suffix.lower() not in SAFE_INLINE_EXTS
            self.serve_file_with_range(target, cache_control="public, max-age=86400", download=is_download)
            return

        if path in ("/", "/portfolio.html"):
            self.serve_file_with_range(ROOT_DIR / "portfolio.html", cache_control="no-store")
            return
        if path in ("/studio", "/studio.html"):
            self.serve_file_with_range(ROOT_DIR / "studio.html", cache_control="no-store")
            return

        # Block direct access to ./data/, DB files, and server.py
        rel = urllib.parse.unquote(path.lstrip("/"))
        target = (ROOT_DIR / rel).resolve()
        if (
            ROOT_DIR.resolve() in target.parents
            and DATA_DIR.resolve() not in target.parents
            and target.suffix.lower() not in (".db", ".db-wal", ".db-shm", ".sqlite")
            and target.name not in ("server.py", "auth.json", "sessions.json", "portfolio-data.json")
            and target.is_file()
        ):
            self.serve_file_with_range(target)
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    # ── POST ───────────────────────────────────────────────────────────────────

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/login":
            ip = self.client_address[0]
            now = time.time()
            with DB_LOCK:
                recent = [t for t in FAILED_LOGINS.get(ip, []) if now - t < RATE_LIMIT_WINDOW_SEC]
                FAILED_LOGINS[ip] = recent
                if len(recent) >= RATE_LIMIT_MAX_ATTEMPTS:
                    self.send_json(HTTPStatus.TOO_MANY_REQUESTS, {"error": "Too many failed attempts. Please wait a few minutes."})
                    return

            raw = self.read_body_bytes(1024 * 64)
            if raw is None:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid request"})
                return
            try:
                body = json.loads(raw.decode("utf-8"))
                passcode = str(body.get("passcode", ""))
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON"})
                return

            with DB_LOCK, connect_db() as conn:
                arow = conn.execute("SELECT passcode_hash FROM auth WHERE id = 1").fetchone()
                expected = arow["passcode_hash"] if arow else hash_passcode(DEFAULT_PASSCODE)
                ok, needs_upgrade = verify_passcode_hash(passcode, expected)
                if ok:
                    FAILED_LOGINS.pop(ip, None)
                    if needs_upgrade:
                        conn.execute(
                            "UPDATE auth SET passcode_hash = ?, updated_at = ? WHERE id = 1",
                            (hash_passcode(passcode), now_ts()),
                        )
                    token = secrets.token_urlsafe(32)
                    conn.execute(
                        "INSERT INTO sessions (token, created_at) VALUES (?, ?)",
                        (token, now_ts()),
                    )
                    conn.commit()
                    self.send_json(HTTPStatus.OK, {"token": token})
                    return
                FAILED_LOGINS.setdefault(ip, []).append(now)
            self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Incorrect passcode."})
            return

        if path == "/api/logout":
            token = self.get_bearer_token()
            if token:
                with DB_LOCK, connect_db() as conn:
                    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    conn.commit()
            self.send_json(HTTPStatus.OK, {"ok": True})
            return

        if path == "/api/passcode":
            if not self.require_auth():
                return
            raw = self.read_body_bytes(1024 * 16)
            if raw is None:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid request"})
                return
            try:
                body = json.loads(raw.decode("utf-8"))
                new_code = str(body.get("passcode", "")).strip()
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON"})
                return
            if len(new_code) < 4:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Passcode must be at least 4 characters."})
                return
            with DB_LOCK, connect_db() as conn:
                conn.execute(
                    "UPDATE auth SET passcode_hash = ?, updated_at = ? WHERE id = 1",
                    (hash_passcode(new_code), now_ts()),
                )
                conn.commit()
            db_log_event("security", "auth.passcode", "Owner Passcode", "••••••", "Updated (hidden)")
            self.send_json(HTTPStatus.OK, {"ok": True})
            return

        if path == "/api/db/restore":
            if not self.require_auth():
                return
            raw = self.read_body_bytes(1024 * 16)
            if raw is None:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid request"})
                return
            try:
                body = json.loads(raw.decode("utf-8"))
                rev_id = int(body.get("revisionId", 0))
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON"})
                return
            with DB_LOCK, connect_db() as conn:
                row = conn.execute(
                    "SELECT revision, data_json FROM revisions WHERE id = ?", (rev_id,)
                ).fetchone()
                if not row:
                    self.send_json(HTTPStatus.NOT_FOUND, {"error": "Revision not found"})
                    return
                restored_data = {**DEFAULT_PORTFOLIO, **json.loads(row["data_json"])}
                restored_from = int(row["revision"])
            new_rev, ts = db_save_portfolio(restored_data, summary=f"Restored from Rev #{restored_from}")
            self.send_json(HTTPStatus.OK, {"ok": True, "revision": new_rev, "updatedAt": ts, "data": restored_data})
            return

        if path == "/api/upload":
            if not self.require_auth():
                return
            orig_name = os.path.basename(urllib.parse.unquote(self.headers.get("X-Filename", "upload.bin")))
            ext = sanitize_ext(orig_name)
            if not ext:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Unsupported file type."})
                return
            raw = self.read_body_bytes(MAX_UPLOAD_BYTES)
            if raw is None or len(raw) == 0:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Empty or oversized file (max 250 MB)."})
                return
            saved_name = f"{uuid.uuid4().hex}{ext}"
            dest = UPLOADS_DIR / saved_name
            dest.write_bytes(raw)
            ctype, _ = mimetypes.guess_type(orig_name)
            mime = ctype or self.headers.get("Content-Type") or "application/octet-stream"
            url = f"/uploads/{saved_name}"
            with DB_LOCK, connect_db() as conn:
                conn.execute(
                    "INSERT INTO uploads (stored_name, orig_name, url, mime_type, ext, size_bytes, uploaded_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (saved_name, orig_name, url, mime, ext, len(raw), now_ts()),
                )
                conn.commit()
            db_log_event("uploaded", f"uploads.{saved_name}", f"Uploaded File ({orig_name})", "", f"{url} ({max(1, len(raw)//1024)} KB)")
            self.send_json(
                HTTPStatus.OK,
                {"url": url, "fileKey": "", "fileName": orig_name, "storedName": saved_name},
            )
            return

        if path == "/api/reset":
            if not self.require_auth():
                return
            new_rev, ts = db_save_portfolio(DEFAULT_PORTFOLIO, summary="Reset to defaults")
            self.send_json(HTTPStatus.OK, {**DEFAULT_PORTFOLIO, "_meta": {"revision": new_rev, "updatedAt": ts}})
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    # ── PUT ────────────────────────────────────────────────────────────────────

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/api/portfolio":
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            return
        if not self.require_auth():
            return
        raw = self.read_body_bytes(10 * 1024 * 1024)
        if raw is None:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid or oversized payload."})
            return
        try:
            payload = json.loads(raw.decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Payload must be a JSON object")
        except Exception:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body."})
            return

        # Strip optional client meta field before storing
        payload.pop("_meta", None)
        rev, ts = db_save_portfolio(payload)
        self.send_json(HTTPStatus.OK, {"ok": True, "revision": rev, "updatedAt": ts})

    # ── DELETE ─────────────────────────────────────────────────────────────────

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/upload/"):
            if not self.require_auth():
                return
            fname = os.path.basename(urllib.parse.unquote(parsed.path[len("/api/upload/"):]))
            target = (UPLOADS_DIR / fname).resolve()
            if UPLOADS_DIR.resolve() not in target.parents:
                self.send_json(HTTPStatus.FORBIDDEN, {"error": "Forbidden"})
                return
            if target.exists() and target.is_file():
                try:
                    target.unlink()
                except OSError:
                    pass
            with DB_LOCK, connect_db() as conn:
                conn.execute("DELETE FROM uploads WHERE stored_name = ?", (fname,))
                conn.commit()
            db_log_event("removed", f"uploads.{fname}", f"Deleted File ({fname})", f"/uploads/{fname}", "")
            self.send_json(HTTPStatus.OK, {"ok": True})
            return
        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})


def main() -> None:
    init_db()
    host = "127.0.0.1"
    port = int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer((host, port), PortfolioHandler)
    print(f"Tech UGC Portfolio (SQLite DB) running at http://{host}:{port}/portfolio.html")
    print(f"Full-Page Studio: http://{host}:{port}/studio.html")
    print(f"SQLite Database:  {DB_FILE}")
    print(f"Uploads Folder:   {UPLOADS_DIR}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
