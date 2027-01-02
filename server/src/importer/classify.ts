export type BulletinKind = 'hymn' | 'bible' | 'song' | 'sermon' | 'notice' | 'media' | 'benediction' | 'other';

export interface BulletinLine {
  raw: string;
  kind: BulletinKind;
  title: string;
  query: string;
  likelyHeader: boolean;
}

// 식순 문서 맨 위의 학교 이름, <식 순> 같은 머리말인지 봅니다.
export function looksLikeHeader(line: string): boolean {
  const raw = line.trim();
  const compact = raw.replace(/\s/g, '');
  if (!compact) return false;
  if (/^<.+>$/.test(raw) || /^〈.+〉$/.test(raw)) return true;
  if (/^(식순|식차|순서|프로그램|큐시트)$/.test(compact)) return true;
  if (/(고등학교|중학교|초등학교|대학교|유치원|학원)$/.test(compact)) return true;
  if (/^\d{4}[.\-/년]\d{1,2}[.\-/월]\d{1,2}일?$/.test(compact)) return true;
  return false;
}

const RULES: { kind: BulletinKind; pattern: RegExp }[] = [
  { kind: 'hymn', pattern: /(찬송|새찬송)/ },
  { kind: 'bible', pattern: /(성경\s*봉독|성경봉독|봉독|성경)/ },
  { kind: 'song', pattern: /(찬양|특송)/ },
  { kind: 'sermon', pattern: /(설교|말씀)/ },
  { kind: 'notice', pattern: /(광고|알림|소식)/ },
  { kind: 'media', pattern: /(영상|동영상|미디어)/ },
  { kind: 'benediction', pattern: /(축도)/ },
];

function stripOrder(line: string): string {
  return line.replace(/^\s*(\d+[\).\:]|[-*•]|\[\d+\])\s*/, '').trim();
}

export function classifyBulletin(text: string): BulletinLine[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => stripOrder(line))
    .filter((line) => line && !/^[=-]{3,}$/.test(line));

  return lines.map((raw) => {
    const found = RULES.find((rule) => rule.pattern.test(raw));
    const kind = found?.kind || 'other';
    const title = raw.replace(/^(찬송가?|새찬송가?|성경\s*봉독|성경봉독|봉독|찬양|특송|설교|광고|영상|축도)\s*[:：\-]?\s*/, '').trim() || raw;
    return { raw, kind, title, query: title || raw, likelyHeader: looksLikeHeader(raw) };
  });
}
