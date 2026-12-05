@echo off
chcp 65001 >nul
powershell -NoProfile -Command "try { Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:5178/api/system/shutdown' -TimeoutSec 3 | Out-Null; Write-Host '[PRD Studio] 本地后台服务已停止。' } catch { Write-Host '[PRD Studio] 本地后台服务未在运行。' }"
timeout /t 2 /nobreak >nul
