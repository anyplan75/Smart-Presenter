#!/bin/zsh
# 맥 본체 앱을 Mac App Store 묶음으로 만들어 TestFlight에 올립니다. 비밀 값은 화면에 찍지 않습니다.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BUNDLE_ID="com.anyplan75.smartpresenter.mac"
VERSION="1.0"
BUILD_VERSION="${MAS_BUILD_VERSION:-1}"

KEY_DIR="${HOME}/.appstoreconnect/private_keys"
META_FILE="$(find "$KEY_DIR" -maxdepth 1 -name '*.txt' -print -quit)"
if [[ -z "$META_FILE" ]]; then
  echo "App Store Connect 열쇠 폴더에 이름 파일이 없습니다." >&2
  exit 1
fi

eval "$(python3 - "$META_FILE" <<'PY'
import shlex, sys
from pathlib import Path
vals = {}
for line in Path(sys.argv[1]).read_text().splitlines():
    if "=" not in line or line.strip().startswith("#"):
        continue
    key, value = line.split("=", 1)
    vals[key.strip()] = value.strip().strip('"').strip("'")
need = ("ASC_KEY_ID", "ASC_ISSUER_ID")
missing = [name for name in need if not vals.get(name)]
if missing:
    sys.stderr.write("열쇠 이름 파일에 필요한 항목이 없습니다.\n")
    sys.exit(1)
print(f"ASC_KEY_ID={shlex.quote(vals['ASC_KEY_ID'])}")
print(f"ASC_ISSUER_ID={shlex.quote(vals['ASC_ISSUER_ID'])}")
PY
)"

redact_log() {
  python3 -c 'import sys,re
text=sys.stdin.read()
text=re.sub(r"AuthKey_[A-Za-z0-9]+\.p8","AuthKey_[redacted].p8",text)
text=re.sub(r"identifier:\s*[A-Za-z0-9]+","identifier: [redacted]",text)
text=re.sub(r"issuer:\s*[0-9a-fA-F-]{8,}","issuer: [redacted]",text)
text=re.sub(r"(authenticationKeyID\s+)\S+",r"\1[redacted]",text)
text=re.sub(r"(authenticationKeyIssuerID\s+)\S+",r"\1[redacted]",text)
text=re.sub(r"(apiKey\s+)\S+",r"\1[redacted]",text)
text=re.sub(r"(apiIssuer\s+)\S+",r"\1[redacted]",text)
sys.stdout.write(text)'
}

PROFILE="$ROOT/build/mas/Smart_Presenter_Mac_App_Store.provisionprofile"
if [[ ! -f "$PROFILE" ]]; then
  echo "맥 App Store 프로파일이 없습니다." >&2
  exit 1
fi

echo "== 맥 본체 화면과 서버 빌드 =="
npm run build

echo "== 맥 묶음용 서버 모듈 =="
node "$ROOT/scripts/stage-mas-runtime.mjs"

echo "== 맥 App Store 묶음 =="
# electron-builder는 파일을 통째로 복사해 디스크가 부족해집니다. 복제로 묶은 뒤 직접 서명합니다.
zsh "$ROOT/scripts/pack-mas-clone.sh" "$VERSION" "$BUILD_VERSION"
rm -rf "$ROOT/build/mas-runtime"

APP="$ROOT/release/mas-arm64/Smart Presenter.app"
zsh "$ROOT/scripts/sign-mas-app.sh" "$APP"

if [[ ! -f "$APP/Contents/embedded.provisionprofile" ]]; then
  echo "맥 App Store 프로파일이 앱 안에 들어가지 않았습니다." >&2
  exit 1
fi

SIGN_INFO="$(codesign -dv --verbose=2 "$APP" 2>&1 || true)"
if [[ "$SIGN_INFO" != *"3rd Party Mac Developer Application"* ]]; then
  echo "맥 앱이 Mac App Distribution 신원으로 서명되지 않았습니다." >&2
  exit 1
fi
if [[ "$SIGN_INFO" == *"Developer ID Application"* ]]; then
  echo "맥 앱이 Developer ID로 서명되어 있습니다." >&2
  exit 1
fi
echo "맥 앱 서명과 프로파일을 확인했습니다."

PKG="$ROOT/release/Smart_Presenter_${VERSION}_${BUILD_VERSION}.pkg"
productbuild --component "$APP" /Applications \
  --sign "3rd Party Mac Developer Installer: JUN CHO (ZJYZ656BL8)" \
  "$PKG"

PKG_SIGN="$(pkgutil --check-signature "$PKG" 2>&1 || true)"
if [[ "$PKG_SIGN" != *"3rd Party Mac Developer Installer"* ]]; then
  echo "맥 설치 묶음이 Mac App Store 설치 신원으로 서명되지 않았습니다." >&2
  exit 1
fi

echo "== TestFlight 업로드 =="
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcrun altool --upload-app \
  --type macos \
  --file "$PKG" \
  --apiKey "$ASC_KEY_ID" \
  --apiIssuer "$ASC_ISSUER_ID" \
  2>&1 | redact_log

echo "업로드 요청을 보냈습니다. 번들: ${BUNDLE_ID} 빌드: ${BUILD_VERSION}"

echo "== 처리 상태 확인 =="
python3 - "$BUNDLE_ID" "$BUILD_VERSION" "$ASC_KEY_ID" "$ASC_ISSUER_ID" <<'PY'
import json, sys, time, urllib.request
from pathlib import Path
import jwt

bundle, build_version, key_id, issuer = sys.argv[1:5]
key_path = Path.home() / ".appstoreconnect" / "private_keys" / f"AuthKey_{key_id}.p8"
private = key_path.read_text()

def token():
    now = int(time.time())
    return jwt.encode(
        {"iss": issuer, "iat": now, "exp": now + 600, "aud": "appstoreconnect-v1"},
        private,
        algorithm="ES256",
        headers={"kid": key_id},
    )

def get(url):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token()}"})
    with urllib.request.urlopen(req) as res:
        return json.load(res)

app = None
for _ in range(20):
    apps = get(f"https://api.appstoreconnect.apple.com/v1/apps?filter[bundleId]={bundle}&limit=1")
    if apps.get("data"):
        app = apps["data"][0]
        break
    time.sleep(15)
if app is None:
    print("App Store Connect에서 맥 앱을 찾지 못했습니다.")
    sys.exit(1)

name = app["attributes"].get("name")
app_id = app["id"]
state = None
version = None
for _ in range(40):
    builds = get(
        "https://api.appstoreconnect.apple.com/v1/builds"
        f"?filter[app]={app_id}&filter[version]={build_version}&limit=5&sort=-uploadedDate"
    )
    if builds.get("data"):
        attrs = builds["data"][0]["attributes"]
        state = attrs.get("processingState")
        version = attrs.get("version")
        print(f"앱 {name} 빌드 {version} 처리 상태 {state}")
        if state in ("VALID", "INVALID", "FAILED"):
            break
    else:
        print(f"앱 {name} 빌드 {build_version} 처리 대기")
    time.sleep(30)
else:
    print("처리 완료를 확인하지 못했습니다.")
    sys.exit(1)

if state != "VALID":
    sys.exit(1)
PY
