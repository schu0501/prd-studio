@echo off
chcp 65001 >nul
cd /d "%~dp0"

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
