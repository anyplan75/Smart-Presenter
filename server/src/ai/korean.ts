const DIGIT: Record<string, number> = {
  영: 0,
  공: 0,
  일: 1,
  이: 2,
  삼: 3,
  사: 4,
  오: 5,
  육: 6,
  륙: 6,
  칠: 7,
  팔: 8,
  구: 9,
};

// "십육", "이십삼"처럼 한글 수를 숫자로 바꿉니다.
export function parseKoreanNumber(raw: string): number | null {
  const text = raw.replace(/\s/g, '');
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text);
  if (![...text].every((ch) => ch in DIGIT || ch === '십' || ch === '백')) return null;

  let total = 0;
  let current = 0;
  for (const ch of text) {
    if (ch === '백') {
      total += (current || 1) * 100;
      current = 0;
      continue;
    }
    if (ch === '십') {
      total += (current || 1) * 10;
      current = 0;
      continue;
    }
    current = DIGIT[ch] ?? 0;
  }
  return total + current;
}

// 장·절 앞의 한글 숫자만 아라비아 숫자로 바꿉니다.
export function normalizeKoreanNumbers(text: string): string {
  return text.replace(/([영공일이삼사오육륙칠팔구십백]+)\s*(장|절)/g, (all, num: string, unit: string) => {
    const value = parseKoreanNumber(num);
    return value == null ? all : `${value}${unit}`;
  }).replace(/([영공일이삼사오육륙칠팔구십백]+)\s*절?\s*에서\s*([영공일이삼사오육륙칠팔구십백\d]+)\s*절/g, (all, from: string, to: string) => {
    const start = parseKoreanNumber(from);
    const end = parseKoreanNumber(to);
    if (start == null || end == null) return all;
    return `${start}절에서 ${end}절`;
  });
}
