#!/bin/zsh
# 맥 앱을 Mac App Distribution 신원과 App Store 프로파일로 서명합니다. 인증서 내용은 출력하지 않습니다.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="${1:-$ROOT/release/mas-arm64/Smart Presenter.app}"
PROFILE="$ROOT/build/mas/Smart_Presenter_Mac_App_Store.provisionprofile"
APP_ENT="$ROOT/desktop/entitlements/mas.plist"
CHILD_ENT="$ROOT/desktop/entitlements/mas.inherit.plist"
IDENTITY="3rd Party Mac Developer Application: JUN CHO (ZJYZ656BL8)"

if [[ ! -d "$APP" ]]; then
  echo "맥 앱 묶음이 없습니다." >&2
  exit 1
fi
if [[ ! -f "$PROFILE" ]]; then
  echo "맥 App Store 프로파일이 없습니다." >&2
  exit 1
fi

cp "$PROFILE" "$APP/Contents/embedded.provisionprofile"

python3 - "$APP" "$IDENTITY" "$CHILD_ENT" <<'PY'
import os, subprocess, sys
from pathlib import Path

app = Path(sys.argv[1])
identity = sys.argv[2]
entitlements = sys.argv[3]

def is_macho(path: Path) -> bool:
    try:
        out = subprocess.check_output(["file", "-b", str(path)], text=True, stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        return False
    return "Mach-O" in out

files = []
for dirpath, dirnames, filenames in os.walk(app):
    for name in filenames:
        path = Path(dirpath) / name
        if path.is_symlink() or not path.is_file():
            continue
        if is_macho(path):
            files.append(path)

files.sort(key=lambda p: len(str(p)), reverse=True)
for path in files:
    subprocess.check_call([
        "codesign", "--force", "--timestamp", "--options", "runtime",
        "--entitlements", entitlements, "--sign", identity, str(path),
    ])
print(f"앱 내부 서명 파일 수: {len(files)}")
PY

for helper in "$APP"/Contents/Frameworks/*.app; do
  [[ -d "$helper" ]] || continue
  codesign --force --timestamp --options runtime --entitlements "$CHILD_ENT" --sign "$IDENTITY" "$helper"
done

codesign --force --timestamp --options runtime --entitlements "$APP_ENT" --sign "$IDENTITY" "$APP"
codesign --verify --deep --strict "$APP"
echo "맥 앱을 Mac App Distribution 신원으로 서명했습니다."
