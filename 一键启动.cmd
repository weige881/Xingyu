@echo off
setlocal
cd /d "%~dp0"
call run.cmd start %*
if errorlevel 1 pause
