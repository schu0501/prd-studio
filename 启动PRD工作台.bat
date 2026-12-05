@echo off
chcp 65001 >nul
cd /d "%~dp0"

powershell -NoProfile -Command "try { $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 5178); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
  echo [PRD Studio] 检测到工作台已在 http://127.0.0.1:5178 运行，正在为你打开浏览器...
  start http://127.0.0.1:5178
  exit /b 0
)

if not exist "node_modules" (
  echo [PRD Studio] 首次运行，正在安装依赖，请稍候...
  call npm install
  if errorlevel 1 (
    echo [PRD Studio] 依赖安装失败，请检查 Node.js 与网络环境。
    pause
    exit /b 1
  )
)

echo [PRD Studio] 正在启动本地可视化工作台: http://127.0.0.1:5178
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:5178"
call npm run dev
pause
