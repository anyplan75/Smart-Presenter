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

echo "== 맥 App Store 묶음 =="
npx electron-builder --mac mas --arm64 --publish never \
  -c.appId="$BUNDLE_ID" \
  -c.extraMetadata.version="$VERSION" \
  -c.buildVersion="$BUILD_VERSION" \
  -c.mas.provisioningProfile="$PROFILE" \
  2>&1 | redact_log

PKG="$(find "$ROOT/release" -maxdepth 2 -name '*.pkg' -print -quit)"
if [[ -z "$PKG" ]]; then
  echo "맥 설치 묶음을 만들지 못했습니다." >&2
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
