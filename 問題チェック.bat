@echo off
rem Double-click this file to open the question check screen (runs tools\start.ps1 -Check).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start.ps1" -Check
