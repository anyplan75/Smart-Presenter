// UTF-8이 아니면 한글 윈도우 파일에서 흔한 CP949(EUC-KR)로 읽습니다.

function looksBroken(text: string): boolean {
  if (!text) return false;
  const bad = (text.match(/\uFFFD/g) || []).length;
  return bad >= 2 || bad / Math.max(text.length, 1) > 0.02;
}

function decodeWith(label: string, buf: Buffer): string | null {
  try {
    return new TextDecoder(label, { fatal: label === 'utf-8' }).decode(buf);
  } catch {
    try {
      return new TextDecoder(label).decode(buf);
    } catch {
      return null;
    }
  }
}

export function decodeText(buf: Buffer): string {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  const utf8 = decodeWith('utf-8', buf);
  if (utf8 && !looksBroken(utf8)) return utf8;
  const cp949 = decodeWith('euc-kr', buf) || decodeWith('windows-949', buf);
  if (cp949 && !looksBroken(cp949)) return cp949;
  return utf8 || buf.toString('utf8');
}
