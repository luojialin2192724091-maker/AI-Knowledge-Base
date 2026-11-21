@echo off
chcp 65001 >nul
title AI 通用知识库启动器
echo 正在启动 AI 通用知识库桌面客户端...
cd /d "%~dp0"
start "" "AI_Knowledge_Base.exe"
exit
