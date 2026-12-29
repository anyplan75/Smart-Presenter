import fs from 'node:fs';
import path from 'node:path';
import { BIBLE_DIR, MEDIA_DIR } from '../paths.js';
import { resolvedLibraryPaths } from './config.js';

// 저작권 있는 전문이 아니라, 검색 시험용으로 직접 쓴 짧은 문장입니다.
const SAMPLE_JOHN = `{
  "name": "시험용 요한복음",
  "books": [
    {
      "name": "요한복음",
      "abbr": ["요", "요한"],
      "chapters": [
        {
          "chapter": 3,
          "verses": [
            { "verse": 16, "text": "시험용 문장입니다. 하나님이 세상을 이처럼 사랑하셨다는 뜻을 짧게 적었습니다." },
            { "verse": 17, "text": "시험용 문장입니다. 아들을 보내신 것은 세상을 심판하려 함이 아닙니다." },
            { "verse": 18, "text": "시험용 문장입니다. 믿는 사람은 심판을 받지 않는다는 뜻을 짧게 적었습니다." }
          ]
        }
      ]
    }
  ]
}
`;

const SAMPLE_PSALM = `시편 23:1
시험용 문장입니다. 여호와는 나의 목자시니 부족함이 없습니다.

시편 23:2
시험용 문장입니다. 나를 푸른 풀밭에 누이십니다.

시편 23:3
시험용 문장입니다. 내 영혼을 소생시키십니다.
`;

const HYMN_305 = `[1절]
시험용 찬송입니다. 305장 첫 줄을 짧게 적었습니다.

[후렴]
시험용 찬송입니다. 함께 마음을 모읍니다.
`;

const HYMN_NEW = `[1절]
시험용 새찬송입니다. 410장 첫 줄을 짧게 적었습니다.

[2절]
시험용 새찬송입니다. 다음 장을 이어서 부릅니다.
`;

const SONG_A = `[1절]
주님 앞에 나와
마음을 모읍니다

[후렴]
함께 노래하며
이름을 높입니다
`;

const SONG_B = `[1절]
작은 빛으로
길을 비춥니다

[후렴]
함께 걸어가며
감사를 드립니다
`;

function writeIfMissing(file: string, body: string | Buffer): void {
  if (!fs.existsSync(file)) fs.writeFileSync(file, body);
}

export function ensureLibrarySamples(): void {
  const paths = resolvedLibraryPaths();
  fs.mkdirSync(paths.bibles, { recursive: true });
  fs.mkdirSync(paths.hymns, { recursive: true });
  fs.mkdirSync(paths.songs, { recursive: true });
  fs.mkdirSync(BIBLE_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });

  writeIfMissing(path.join(paths.bibles, '요한복음.json'), SAMPLE_JOHN);
  writeIfMissing(path.join(paths.bibles, '시편.txt'), SAMPLE_PSALM);
  writeIfMissing(path.join(paths.hymns, '305장.txt'), HYMN_305);
  writeIfMissing(path.join(paths.hymns, '새찬송가 410.txt'), HYMN_NEW);
  writeIfMissing(path.join(paths.songs, '샘플 찬양.txt'), SONG_A);
  writeIfMissing(path.join(paths.songs, '작은 빛.txt'), SONG_B);

  const png = path.join(MEDIA_DIR, 'sample.png');
  if (!fs.existsSync(png)) {
    // 1x1 남색 PNG. 배경 격자 시험용입니다.
    const buf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    fs.writeFileSync(png, buf);
  }
}
