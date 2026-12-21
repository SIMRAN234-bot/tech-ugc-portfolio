# Tech UGC Portfolio

An interactive Tech & AI UGC Creator Portfolio with a pure-black **KineticGrid** canvas, interactive 3D **Globe Image Sphere**, WebGL2 **Liquid Text** band, one-click viewer copy buttons for emails/handles, and a private **Full-Page Visual Studio** backed by a persistent **SQLite** database with field-by-field Before → After change logging.

## Quick Start (Zero Node Install Needed)

1. Run the backend server (Windows: double-click `start-portfolio.bat`, or run):
   ```powershell
   python server.py
   ```
   To set your own initial owner passcode before first launch:
   ```powershell
   $env:OWNER_PASSCODE="your-strong-passcode"
   python server.py
   ```
2. Open:
   - **Live Viewer Portfolio (read-only + live auto-sync):** `http://127.0.0.1:8080/portfolio.html`
   - **Full-Page Visual Studio (owner login):** `http://127.0.0.1:8080/studio.html`
   - **Quick Owner Drawer:** `http://127.0.0.1:8080/portfolio.html?owner=1`

## Features
- **Interactive Background & Components:** Pure-black `KineticGrid`, 56-tile draggable 3D `GlobeImageSphere`, and WebGL2 SDF `LiquidText`.
- **Viewer Experience:** Strictly read-only, live auto-sync across browsers via `BroadcastChannel` + `GET /api/version`, category reel filtering, and one-click **Copy** buttons for emails and social handles.
- **Owner Visual Studio (`studio.html`):**
  - **Sections & Builder:** Insert custom sections anywhere between built-in sections with 12 component types (`Text`, `Number`, `Image`, `Video`, `File/PDF`, `Shape`, `Copy/Button`, `Card` with **nested inner boxes**, `FAQ`, `Quote`, `Checklist`, `Spacer`).
  - **Independent Styling:** Separate Color, Font (14 Google Fonts), Size, Highlight marker, Style (`Simple` / `Bold` / `Italic` / `B+I`), and Underline controls for section titles/subtitles, cards (`Title`, `Subtitle`, `Content`), and inner boxes.
  - **Design & Theme:** 6 palette presets, custom colors, grid line color/toggle, card radius, border thickness, and button shapes.
  - **Media Library:** Real disk uploads to `./uploads/` (images, videos with byte-range seeking, audio, PDFs/media kits, docs, ZIPs).
  - **Database & Change Log (`data/portfolio.db`):** Owner-only SQLite (WAL) persistence with automatic `change_log` recording exact Before → After diffs and 1-click revision restore.
- **Security:** Passcode is never stored in frontend code. Authentication uses salted **PBKDF2-HMAC-SHA256** (`200,000` iterations) strictly on the backend with rate limiting.

## React / shadcn / TypeScript Source (`src/`)
The full shadcn + Tailwind CSS + TypeScript project structure is also included under `src/` (`src/components/ui/kinetic-grid.tsx`, `globe-image-sphere.tsx`, `liquid-text.tsx`). With Node.js installed:
```powershell
npm install
npm run dev
```

## Note on Private Data & Media
`.gitignore` intentionally excludes `data/` (SQLite database, password hash, session tokens) and large files inside `uploads/` so secrets and large MP4 videos are never committed to GitHub.
