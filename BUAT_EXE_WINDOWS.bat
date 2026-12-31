@echo off
setlocal
cd /d "%~dp0"
call "%~dp0SIAPKAN_BUILD.bat"
if errorlevel 1 goto gagal
echo Membangun OMRENAME desktop Windows x64...
cargo tauri build --no-bundle --target x86_64-pc-windows-msvc
if errorlevel 1 goto gagal
set "BIN=%CARGO_TARGET_DIR%\x86_64-pc-windows-msvc\release\omrename.exe"
if not exist "%BIN%" goto gagal
if not exist "%~dp0release" mkdir "%~dp0release"
copy /Y "%BIN%" "%~dp0release\OMRENAME.exe" >nul
if errorlevel 1 goto gagal
echo.
echo EXE berhasil dibuat: "%~dp0release\OMRENAME.exe"
if /i "%~1" neq "auto" pause
exit /b 0
:gagal
echo.
echo Build belum berhasil. Kirim pesan error pada jendela ini.
pause
exit /b 1
