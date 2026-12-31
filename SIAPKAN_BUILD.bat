@echo off
cd /d "%~dp0"
if exist "C:\Program Files\Rust stable MSVC 1.101\bin\cargo.exe" (
  set "PATH=C:\Program Files\Rust stable MSVC 1.101\bin;%PATH%"
  set "RUSTUP_TOOLCHAIN=C:\Program Files\Rust stable MSVC 1.101"
)
set "CARGO_TARGET_DIR=%~dp0src-tauri\target"
where cargo >nul 2>&1
if errorlevel 1 (
  echo Rust/Cargo belum ditemukan. Lihat README.md.
  exit /b 1
)
cargo tauri --version
if errorlevel 1 (
  echo Tauri CLI belum tersedia. Jalankan: cargo install tauri-cli --version "^2" --locked
  exit /b 1
)
exit /b 0
