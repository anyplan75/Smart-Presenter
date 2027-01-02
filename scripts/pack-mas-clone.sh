#!/bin/zsh
# 디스크를 아끼려고 맥 App Store 묶음을 APFS 복제로 만듭니다. 서명 전에 실제 파일로 바뀝니다.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="${1:-1.0}"
BUILD_VERSION="${2:-1}"
APP="$ROOT/release/mas-arm64/Smart Presenter.app"
ELECTRON_DIR="$ROOT/build/mas-electron"
ELECTRON_APP="$ELECTRON_DIR/Electron.app"
RUNTIME="$ROOT/build/mas-runtime/node_modules"
PROFILE="$ROOT/build/mas/Smart_Presenter_Mac_App_Store.provisionprofile"
ELECTRON_VERSION="$(node -p "require('$ROOT/node_modules/electron/package.json').version")"

if [[ ! -d "$ELECTRON_APP" ]]; then
  mkdir -p "$ELECTRON_DIR"
  curl -L --fail --retry 4 --retry-delay 4 \
    -o "$ELECTRON_DIR/electron-mas-arm64.zip" \
    "https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-mas-arm64.zip"
  ditto -x -k "$ELECTRON_DIR/electron-mas-arm64.zip" "$ELECTRON_DIR"
fi
if [[ ! -d "$ELECTRON_APP" ]]; then
  echo "Mac App Store용 Electron 앱이 없습니다." >&2
  exit 1
fi
if [[ -d "$ELECTRON_APP/Contents/Frameworks/Squirrel.framework" ]]; then
  echo "일반 Electron 빌드는 Mac App Store 샌드박스에서 실행되지 않습니다." >&2
  exit 1
fi
if [[ ! -d "$RUNTIME" ]]; then
  echo "맥 묶음용 서버 모듈이 없습니다." >&2
  exit 1
fi
if [[ ! -f "$PROFILE" ]]; then
  echo "맥 App Store 프로파일이 없습니다." >&2
  exit 1
fi

rm -rf "$ROOT/release"
mkdir -p "$ROOT/release/mas-arm64"
cp -cR "$ELECTRON_APP" "$APP"

mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/Smart Presenter"

rename_helper() {
  local from="$1"
  local to="$2"
  local bundle_id="$3"
  local src="$APP/Contents/Frameworks/${from}.app"
  local dest="$APP/Contents/Frameworks/${to}.app"
  mv "$src" "$dest"
  mv "$dest/Contents/MacOS/$from" "$dest/Contents/MacOS/$to"
  /usr/libexec/PlistBuddy -c "Set :CFBundleName $to" "$dest/Contents/Info.plist"
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $bundle_id" "$dest/Contents/Info.plist"
  /usr/libexec/PlistBuddy -c "Delete :CFBundleExecutable" "$dest/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleExecutable string $to" "$dest/Contents/Info.plist"
}

rename_helper "Electron Helper" "Smart Presenter Helper" "com.anyplan75.smartpresenter.mac.helper"
rename_helper "Electron Helper (GPU)" "Smart Presenter Helper (GPU)" "com.anyplan75.smartpresenter.mac.helper.GPU"
rename_helper "Electron Helper (Plugin)" "Smart Presenter Helper (Plugin)" "com.anyplan75.smartpresenter.mac.helper.Plugin"
rename_helper "Electron Helper (Renderer)" "Smart Presenter Helper (Renderer)" "com.anyplan75.smartpresenter.mac.helper.Renderer"

PLIST="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier com.anyplan75.smartpresenter.mac" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleName Smart Presenter" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName Smart Presenter" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleExecutable Smart Presenter" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD_VERSION" "$PLIST"
/usr/libexec/PlistBuddy -c "Delete :ElectronTeamID" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :ElectronTeamID string ZJYZ656BL8" "$PLIST"
/usr/libexec/PlistBuddy -c "Delete :ITSAppUsesNonExemptEncryption" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :ITSAppUsesNonExemptEncryption bool false" "$PLIST"
/usr/libexec/PlistBuddy -c "Delete :NSLocalNetworkUsageDescription" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :NSLocalNetworkUsageDescription string 같은 와이파이의 아이폰·아이패드가 맥 본체에 붙어 송출을 조종합니다." "$PLIST"
/usr/libexec/PlistBuddy -c "Delete :LSApplicationCategoryType" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :LSApplicationCategoryType string public.app-category.music" "$PLIST"

rm -f "$APP/Contents/Resources/default_app.asar"
STAGE="$ROOT/build/mas-asar"
rm -rf "$STAGE"
mkdir -p "$STAGE"
cp "$ROOT/desktop/main.cjs" "$STAGE/main.cjs"
python3 - "$ROOT/package.json" "$STAGE/package.json" "$VERSION" <<'PY'
import json, sys
from pathlib import Path
src, dest, version = sys.argv[1:4]
pkg = json.loads(Path(src).read_text())
out = {
    "name": pkg["name"],
    "version": version,
    "main": "desktop/main.cjs",
    "private": True,
}
Path(dest).write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
PY
mkdir -p "$STAGE/desktop"
mv "$STAGE/main.cjs" "$STAGE/desktop/main.cjs"
npx asar pack "$STAGE" "$APP/Contents/Resources/app.asar"
rm -rf "$STAGE"

# 샌드박스는 앱 바깥 package.json 읽기를 막습니다. 서버 모듈 탐색이 묶음 안에서 끝나게 합니다.
cat > "$APP/Contents/Resources/package.json" <<'EOF'
{
  "name": "smart-presenter-resources",
  "private": true,
  "type": "module"
}
EOF

mkdir -p "$APP/Contents/Resources/server" "$APP/Contents/Resources/client"
cp -cR "$ROOT/server/dist" "$APP/Contents/Resources/server/dist"
cp "$ROOT/server/package.json" "$APP/Contents/Resources/server/package.json"
cp -cR "$ROOT/client/dist" "$APP/Contents/Resources/client/dist"
cp -cR "$RUNTIME" "$APP/Contents/Resources/node_modules"
cp "$PROFILE" "$APP/Contents/embedded.provisionprofile"

echo "맥 App Store 묶음을 복제로 만들었습니다."
