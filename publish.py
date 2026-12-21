"""
Exports the latest saved portfolio from ./data/portfolio.db into ./public/
configured for **Netlify Functions + GitHub Auto-Commit**.

- Copies referenced IMAGES (<= 20 MB each) from ./uploads/ into ./public/images/
  and rewrites their URLs to ./images/<filename>.
- Ships BOTH public/index.html (live portfolio with backend-protected Owner Login)
  AND public/studio.html (Full-Page Visual Studio accessible online with passcode).
- Writes public/data.json (auto-committed directly to GitHub on every online Save).
- NEVER includes passwords, hashes, tokens, database files, or server.py.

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
STUDIO_SRC = ROOT_DIR / "studio.html"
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

    if PUBLIC_DIR.exists():
        shutil.rmtree(PUBLIC_DIR)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    copied_images: set[str] = set()
    skipped_videos: list[str] = []
    cloud_data = rewrite_media_urls(data, copied_images, skipped_videos)

    # Write public/data.json (auto-committed by Netlify Functions on every Save!)
    (PUBLIC_DIR / "data.json").write_text(
        json.dumps(cloud_data, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # Build public/index.html in Cloud Mode (always loads fresh ./data.json + Netlify Function login)
    html = PORTFOLIO_SRC.read_text(encoding="utf-8")
    cloud_flag = "<script>\n  window.__CLOUD_MODE__ = true;\n</script>\n"
    cloud_html = html.replace("</head>", cloud_flag + "</head>", 1)
    # Keep studio link relative so it works cleanly on Netlify
    cloud_html = cloud_html.replace('href="/studio.html"', 'href="./studio.html"')
    (PUBLIC_DIR / "index.html").write_text(cloud_html, encoding="utf-8")

    # Ship public/studio.html for online editing from phone or any laptop
    studio_html = STUDIO_SRC.read_text(encoding="utf-8")
    studio_html = studio_html.replace('src="/portfolio.html?preview=1"', 'src="./index.html?preview=1"')
    studio_html = studio_html.replace('href="/portfolio.html"', 'href="./index.html"')
    (PUBLIC_DIR / "studio.html").write_text(studio_html, encoding="utf-8")

    print("Built ./public/index.html, ./public/studio.html, and ./public/data.json")
    print(f"Copied {len(copied_images)} image(s) into ./public/images/")
    if skipped_videos:
        print("\n[NOTE] Large local .mp4 videos were NOT copied (GitHub blocks >100 MB):")
        for v in skipped_videos:
            print(f"  - {v}")
        print("  Upload them to Cloudinary Free (https://cloudinary.com) and paste their https:// URLs in Studio.")


if __name__ == "__main__":
    build_public()
