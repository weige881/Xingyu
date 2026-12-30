@echo off
setlocal
cd /d "%~dp0"
if exist ".runtime\python.exe" goto portable
if not exist ".venv\Scripts\python.exe" (
  where uv.exe >nul 2>&1 || goto missing
  uv.exe sync --frozen || goto missing
)
if not exist "dist\assets\site.js" (
  where pnpm.cmd >nul 2>&1 || goto missing
  call pnpm.cmd install --frozen-lockfile || goto missing
  call pnpm.cmd build || goto missing
)
".venv\Scripts\python.exe" -I -B -X utf8 launcher.py %*
exit /b %ERRORLEVEL%
:portable
".runtime\python.exe" -I -B -X utf8 launcher.py %*
exit /b %ERRORLEVEL%
:missing
echo Missing runtime or build. Extract the entire Windows package or see README.md.
exit /b 1
