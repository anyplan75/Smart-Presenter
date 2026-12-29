export type BulletinKind = 'hymn' | 'bible' | 'song' | 'sermon' | 'notice' | 'media' | 'benediction' | 'other';

export interface BulletinLine {
  raw: string;
  kind: BulletinKind;
  title: string;
  query: string;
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
    return { raw, kind, title, query: title || raw };
  });
}
