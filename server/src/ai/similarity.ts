// 공백을 빼고 두 글자씩 잘라 비슷한 정도를 잽니다.
export function compact(text: string): string {
  return text.replace(/\s/g, '');
}

function bigrams(text: string): string[] {
  const value = compact(text);
  if (value.length < 2) return value ? [value] : [];
  const list: string[] = [];
  for (let i = 0; i < value.length - 1; i += 1) list.push(value.slice(i, i + 2));
  return list;
}

function dice(a: string, b: string): number {
  const left = bigrams(a);
  const right = bigrams(b);
  if (left.length === 0 && right.length === 0) return 1;
  if (left.length === 0 || right.length === 0) return 0;
  const bag = new Map<string, number>();
  for (const item of left) bag.set(item, (bag.get(item) || 0) + 1);
  let hit = 0;
  for (const item of right) {
    const count = bag.get(item) || 0;
    if (count > 0) {
      hit += 1;
      bag.set(item, count - 1);
    }
  }
  return (2 * hit) / (left.length + right.length);
}

function editRatio(a: string, b: string): number {
  const left = compact(a);
  const right = compact(b);
  if (!left && !right) return 1;
  const rows = left.length + 1;
  const cols = right.length + 1;
  const grid: number[] = Array.from({ length: rows * cols }, () => 0);
  for (let i = 0; i < rows; i += 1) grid[i * cols] = i;
  for (let j = 0; j < cols; j += 1) grid[j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      grid[i * cols + j] = Math.min(
        grid[(i - 1) * cols + j] + 1,
        grid[i * cols + j - 1] + 1,
        grid[(i - 1) * cols + j - 1] + cost,
      );
    }
  }
  const dist = grid[left.length * cols + right.length];
  return 1 - dist / Math.max(left.length, right.length, 1);
}

export function similarity(a: string, b: string): number {
  return Math.max(dice(a, b), editRatio(a, b));
}

export function lastLine(text: string): string {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return lines[lines.length - 1] || text;
}

export function frontPart(text: string): string {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return lines[0] || text;
}
