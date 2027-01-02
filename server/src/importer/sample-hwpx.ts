import fs from 'node:fs';
import path from 'node:path';
import { htmlToHwpx } from '@ssabrojs/hwpxjs';
import { DATA } from '../paths.js';

const SAMPLE_DIR = path.join(DATA, 'samples');
export const SAMPLE_HWPX = path.join(SAMPLE_DIR, '시험용주보.hwpx');

// 저작권 있는 주보가 아니라, 표 추출 시험용으로 직접 쓴 짧은 순서입니다.
const SAMPLE_HTML = `
<p>시험용 주보</p>
<table>
  <tr><td>찬송</td><td>305장</td></tr>
  <tr><td>성경봉독</td><td>요 3:16-18</td></tr>
  <tr><td>찬양</td><td>샘플 찬양</td></tr>
  <tr><td>설교</td><td>시험 설교</td></tr>
  <tr><td>광고</td><td>시험 광고</td></tr>
  <tr><td>축도</td><td>시험 축도</td></tr>
</table>
`;

export async function ensureSampleHwpx(): Promise<string> {
  fs.mkdirSync(SAMPLE_DIR, { recursive: true });
  if (!fs.existsSync(SAMPLE_HWPX)) {
    const bytes = await htmlToHwpx(SAMPLE_HTML, { title: '시험용 주보', creator: 'Smart Presenter' });
    fs.writeFileSync(SAMPLE_HWPX, Buffer.from(bytes));
  }
  return SAMPLE_HWPX;
}
