@echo off
setlocal
cd /d "%~dp0"
call "%~dp0SIAPKAN_BUILD.bat"
if errorlevel 1 goto gagal
cargo tauri build --target x86_64-pc-windows-msvc --bundles nsis
if errorlevel 1 goto gagal
set "BUNDLE=%CARGO_TARGET_DIR%\x86_64-pc-windows-msvc\release\bundle\nsis"
if not exist "%BUNDLE%\*.exe" goto gagal
if not exist "%~dp0release\installer" mkdir "%~dp0release\installer"
copy /Y "%BUNDLE%\*.exe" "%~dp0release\installer\" >nul
if errorlevel 1 goto gagal
echo Installer tersedia di "%~dp0release\installer"
pause
exit /b 0
:gagal
echo Build installer belum berhasil. Kirim pesan error yang tampil.
pause
exit /b 1
