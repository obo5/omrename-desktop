@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0release\OMRENAME.exe" (
  call "%~dp0BUAT_EXE_WINDOWS.bat" auto
  if errorlevel 1 exit /b 1
)
if not exist "%~dp0release\OMRENAME.exe" exit /b 1
start "" "%~dp0release\OMRENAME.exe"
