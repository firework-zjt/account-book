#!/bin/bash
# 构建 macOS 应用包，输出到桌面的「账号小本.app」
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="账号小本"
APP="$HOME/Desktop/$APP_NAME.app"
EXECUTABLE="AccountBook"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$ROOT/desktop/Info.plist" "$APP/Contents/Info.plist"

swiftc "$ROOT/desktop/main.swift" \
  -o "$APP/Contents/MacOS/$EXECUTABLE" \
  -framework Cocoa -framework WebKit \
  -O

ICONSET="$ROOT/desktop/AppIcon.iconset"
rm -rf "$ICONSET"
mkdir -p "$ICONSET"
SRC="$ROOT/desktop/icon.png"
make_icon() { sips -z "$2" "$2" "$SRC" --out "$ICONSET/$1" >/dev/null; }
make_icon icon_16x16.png 16
make_icon icon_16x16@2x.png 32
make_icon icon_32x32.png 32
make_icon icon_32x32@2x.png 64
make_icon icon_128x128.png 128
make_icon icon_128x128@2x.png 256
make_icon icon_256x256.png 256
make_icon icon_256x256@2x.png 512
make_icon icon_512x512.png 512
make_icon icon_512x512@2x.png 1024
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"
rm -rf "$ICONSET"

mkdir -p "$APP/Contents/Resources/app"
cp "$ROOT/server.js" "$APP/Contents/Resources/app/server.js"
cp -R "$ROOT/public" "$APP/Contents/Resources/app/public"

NODE_BIN="$(command -v node || true)"
if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ]; then
  mkdir -p "$APP/Contents/Resources/runtime"
  cp "$NODE_BIN" "$APP/Contents/Resources/runtime/node"
  chmod +x "$APP/Contents/Resources/runtime/node"
else
  echo "警告：未找到 node，应用将依赖系统 Node.js" >&2
fi

codesign --force --sign - "$APP" >/dev/null 2>&1 || true
echo "已生成：$APP"
