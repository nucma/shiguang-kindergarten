#!/usr/bin/env bash
# Shiguang classroom big-screen desktop build (offline, local-only).
#
# WHY THESE PATHS: MinGW-W64's dlltool/ld cannot reliably handle non-ASCII paths.
# This project folder is named "幼儿积分" (Chinese). Source code may live there,
# but the toolchain and build cache must be on an ASCII path. We keep them one
# level up, under F:/0Project (English), next to the project folder — NOT on D:
# and NOT inside the Chinese-named folder. Verified 2026-12-11: build exit 0.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"          # .../幼儿积分
PARENT="$(dirname "$ROOT")"                            # F:/0Project  (ASCII)

TOOLCHAIN="$PARENT/.build-cache/rust-toolchain"        # ASCII path
TARGET_DIR="$PARENT/.shiguang-target"                  # ASCII path

export RUSTUP_HOME="$TOOLCHAIN/.rustup"
export CARGO_HOME="$TOOLCHAIN/.cargo"
export CARGO_TARGET_DIR="$TARGET_DIR"

MINGW="/c/Users/Admin/AppData/Local/Microsoft/WinGet/Packages/BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe/mingw64/bin"
export PATH="$RUSTUP_HOME/toolchains/stable-x86_64-pc-windows-gnu/bin:$MINGW:$PATH"

echo "Project    : $ROOT"
echo "RUSTUP_HOME: $RUSTUP_HOME"
echo "CARGO_HOME : $CARGO_HOME"
echo "TARGET_DIR : $TARGET_DIR"
echo "EXE        : $TARGET_DIR/release/shiguang-classroom-desktop.exe"

cd "$SCRIPT_DIR/src-tauri"
exec "$CARGO_HOME/bin/cargo.exe" +stable-x86_64-pc-windows-gnu build --release --features custom-protocol
