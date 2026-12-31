@echo off
setlocal
cd /d "%~dp0"
if exist "C:\Program Files\Rust stable MSVC 1.101\bin\cargo.exe" (
  set "PATH=C:\Program Files\Rust stable MSVC 1.101\bin;%PATH%"
  set "RUSTUP_TOOLCHAIN=C:\Program Files\Rust stable MSVC 1.101"
)
where cargo >nul 2>nul
if errorlevel 1 (
  echo Rust/Cargo belum ditemukan. Lihat README.md.
  pause
  exit /b 1
)
cargo tauri dev
if errorlevel 1 pause
