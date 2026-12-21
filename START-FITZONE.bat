@echo off
title FITZONE Gym & Fitness Club Server
cd /d "%~dp0"
echo Starting FITZONE server on http://127.0.0.1:3000 ...
start "" http://127.0.0.1:3000/
node server\server.js
pause
