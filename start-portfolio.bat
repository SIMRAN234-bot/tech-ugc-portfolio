@echo off
title Tech UGC Portfolio Server
cd /d "%~dp0"
echo Starting Tech UGC Portfolio backend server...
echo Viewer Link: http://127.0.0.1:8080/portfolio.html
echo Owner Link:  http://127.0.0.1:8080/portfolio.html?owner=1
echo Full Studio: http://127.0.0.1:8080/studio.html
echo.
python server.py
pause
