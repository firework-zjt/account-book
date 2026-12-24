@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" (
  set "NODE_EXE=%~dp0runtime\node.exe"
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo 未找到 Node.js，且缺少 runtime\node.exe，请重新复制完整文件夹。
    pause
    exit /b 1
  )
  set "NODE_EXE=node"
)
"%NODE_EXE%" "%~dp0server.js"
pause
