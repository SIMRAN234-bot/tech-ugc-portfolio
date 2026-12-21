@echo off
title Publish Portfolio to GitHub & Netlify
cd /d "%~dp0"
echo [1/3] Exporting latest portfolio from SQLite database...
python publish.py
if errorlevel 1 (
  echo Export failed. Fix the error above and try again.
  pause
  exit /b 1
)
echo.
echo [2/3] Staging updated public/ site...
git add public netlify.toml publish.py publish-to-github.bat portfolio.html server.py
git commit -m "Publish updated portfolio"
echo.
echo [3/3] Pushing to GitHub (Netlify auto-deploys in ~15 seconds)...
git push
echo.
echo Done! Check your Netlify dashboard or live URL.
pause
