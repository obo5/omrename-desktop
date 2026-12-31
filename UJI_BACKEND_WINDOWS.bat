@echo off
setlocal
cd /d "%~dp0"
call "%~dp0SIAPKAN_BUILD.bat"
if errorlevel 1 goto gagal
cargo test --manifest-path "%~dp0src-tauri\Cargo.toml" --target x86_64-pc-windows-msvc
if errorlevel 1 goto gagal
echo Pengujian backend berhasil.
pause
exit /b 0
:gagal
echo Pengujian belum berhasil.
pause
exit /b 1
