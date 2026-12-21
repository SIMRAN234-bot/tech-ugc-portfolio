"""
Exports the latest saved portfolio from ./data/portfolio.db into a clean,
read-only static site inside ./public/ ready for Netlify Free deployment.

- Copies referenced IMAGES (<= 20 MB each) from ./uploads/ into ./public/images/
  and rewrites their URLs to ./images/<filename>.
- Skips huge local video files (warns clearly so you can paste Cloudinary /
  Cloudflare R2 / YouTube / Vimeo URLs inside Studio).
- NEVER includes passwords, hashes, sessions, database files, or admin UI.

Run with: python publish.py
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
UPLOADS_DIR = ROOT_DIR / "uploads"
DB_FILE = DATA_DIR / "portfolio.db"
PORTFOLIO_SRC = ROOT_DIR / "portfolio.html"
PUBLIC_DIR = ROOT_DIR / "public"
PUBLIC_IMAGES_DIR = PUBLIC_DIR / "images"

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"}
VIDEO_EXTS = {".mp4", ".webm", ".mov", ".m4v", ".ogv"}
MAX_IMAGE_BYTES = 20 * 1024 * 1024


def load_portfolio_from_db() -> dict[str, Any]:
    if not DB_FILE.exists():
        raise SystemExit("No data/portfolio.db found. Run python server.py and save at least once.")
    conn = sqlite3.connect(str(DB_FILE))
    try:
        row = conn.execute("SELECT data_json FROM portfolio_state WHERE id = 1").fetchone()
        if not row:
            raise SystemExit("portfolio_state table is empty.")
        return json.loads(row[0])
    finally:
        conn.close()


def rewrite_media_urls(obj: Any, copied: set[str], skipped_videos: list[str]) -> Any:
    if isinstance(obj, dict):
        return {k: rewrite_media_urls(v, copied, skipped_videos) for k, v in obj.items()}
    if isinstance(obj, list):
        return [rewrite_media_urls(v, copied, skipped_videos) for v in obj]
    if isinstance(obj, str) and obj.startswith("/uploads/"):
        fname = os.path.basename(obj[len("/uploads/"):])
        src = UPLOADS_DIR / fname
        if not src.exists():
            return obj
        ext = src.suffix.lower()
        size = src.stat().st_size
        if ext in IMAGE_EXTS and size <= MAX_IMAGE_BYTES:
            PUBLIC_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
            dest = PUBLIC_IMAGES_DIR / fname
            shutil.copy2(src, dest)
            copied.add(fname)
            return f"./images/{fname}"
        if ext in VIDEO_EXTS:
            mb = size / (1024 * 1024)
            skipped_videos.append(f"{fname} ({mb:.1f} MB)")
            return ""
    return obj


def build_public() -> None:
    print("Reading latest saved portfolio from data/portfolio.db ...")
    data = load_portfolio_from_db()

    # Clean public/ safely before rebuilding
    if PUBLIC_DIR.exists():
        shutil.rmtree(PUBLIC_DIR)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    copied_images: set[str] = set()
    skipped_videos: list[str] = []
    static_data = rewrite_media_urls(data, copied_images, skipped_videos)

    # Save data.json cleanly (zero secrets)
    data_json_str = json.dumps(static_data, ensure_ascii=False, indent=2)
    (PUBLIC_DIR / "data.json").write_text(data_json_str, encoding="utf-8")

    # Build read-only public/index.html with baked static data BEFORE main script runs!
    html = PORTFOLIO_SRC.read_text(encoding="utf-8")
    # Safe inline JSON embedding (prevents </script> injection)
    safe_inline_json = json.dumps(static_data, ensure_ascii=False).replace("</", "<\\/")
    boot_flag = (
        f"<script>\n"
        f"  window.__STATIC_PUBLISH__ = true;\n"
        f"  window.__PORTFOLIO_DATA__ = {safe_inline_json};\n"
        f"</script>\n"
    )
    marker = "</head>"
    if marker not in html:
        raise SystemExit("Could not find </head> in portfolio.html")
    static_html = html.replace(marker, boot_flag + marker, 1)
    # Remove any direct link to local /studio.html inside static output
    static_html = static_html.replace('href="/studio.html"', 'href="#"')
    (PUBLIC_DIR / "index.html").write_text(static_html, encoding="utf-8")

    print(f"Built ./public/index.html and ./public/data.json")
    print(f"Copied {len(copied_images)} image(s) into ./public/images/")
    if skipped_videos:
        print("\n[ACTION NEEDED] Local video files were NOT copied (too large for GitHub/Netlify Git):")
        for v in skipped_videos:
            print(f"  - {v}")
        print(
            "  Host those videos for free on Cloudinary (https://cloudinary.com) or Cloudflare R2,\n"
            "  paste their https:// video URLs inside Studio -> Reels & Sphere, save, and re-run publish.py."
        )
    else:
        print("All media ready for Netlify!")


if __name__ == "__main__":
    build_public()
