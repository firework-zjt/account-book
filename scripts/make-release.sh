#!/bin/bash
# 生成发布压缩包到 dist/：macOS 应用 + Windows 免安装版
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DESKTOP="$HOME/Desktop"
DIST="$ROOT/dist"
mkdir -p "$DIST"

# macOS 应用：重新构建后压缩（构建机器需要安装 Node.js）
bash "$ROOT/desktop/build.sh"
rm -f "$DIST/AccountBook-macOS.zip"
ditto -c -k --sequesterRsrc --keepParent "$DESKTOP/账号小本.app" "$DIST/AccountBook-macOS.zip"

# Windows 免安装版：需要先把 Node win-x64 的 node.exe 放到 runtime/node.exe
if [ ! -f "$ROOT/runtime/node.exe" ]; then
  echo "缺少 runtime/node.exe：请从 https://nodejs.org 下载 Windows x64 版 zip，把其中的 node.exe 放到 runtime/ 目录后再运行。" >&2
  exit 1
fi

STAGING="$(mktemp -d)"
trap 'rm -rf "$STAGING"' EXIT
PKG="$STAGING/账号小本-Windows"
mkdir -p "$PKG/runtime"
cp "$ROOT/server.js" "$ROOT/start.bat" "$ROOT/账号小本.vbs" "$ROOT/README.md" "$PKG/"
cp -R "$ROOT/public" "$PKG/public"
cp "$ROOT/runtime/node.exe" "$ROOT/runtime/LICENSE-node.txt" "$PKG/runtime/"

python3 - "$STAGING" "$DIST/AccountBook-Windows.zip" <<'PY'
import os
import sys
import zipfile

root, out = sys.argv[1], sys.argv[2]
if os.path.exists(out):
    os.remove(out)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        filenames.sort()
        for name in filenames:
            full = os.path.join(dirpath, name)
            z.write(full, os.path.relpath(full, root))
PY

echo "已生成："
echo "  $DIST/AccountBook-macOS.zip"
echo "  $DIST/AccountBook-Windows.zip"
