$ErrorActionPreference = "Stop"
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== [1/3] Synthesizing 18x8 pixel cursors & compiling Windows ANI/CUR/INF ===" -ForegroundColor Cyan
node (Join-Path $dir "build_cursors.js")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== [2/3] Building native Windows one-click EXE installer ===" -ForegroundColor Cyan
powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dir "build_installer.ps1")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== [3/3] Rendering animated preview GIFs & HTML playground ===" -ForegroundColor Cyan
powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dir "render_preview_bg.ps1")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node (Join-Path $dir "build_previews.js")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== ALL DONE! ===" -ForegroundColor Green
