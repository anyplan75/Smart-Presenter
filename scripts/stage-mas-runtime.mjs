// 맥 App Store 묶음에 넣을 서버 실행 모듈만 모읍니다. 개발 도구와 다른 운영체제용 파일은 넣지 않습니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverPkg = JSON.parse(fs.readFileSync(path.join(root, 'server', 'package.json'), 'utf8'));
const destRoot = path.join(root, 'build', 'mas-runtime', 'node_modules');

function spawnClone(from, to) {
  const result = spawnSync('cp', ['-cR', from, to], { stdio: 'inherit' });
  return result.status === 0;
}

function packageDir(name, start) {
  let current = start;
  while (true) {
    const candidate = path.join(current, 'node_modules', name);
    if (fs.existsSync(candidate)) return candidate;
    if (current === root || path.dirname(current) === current) break;
    current = path.dirname(current);
  }
  const fallback = path.join(root, 'node_modules', name);
  return fs.existsSync(fallback) ? fallback : null;
}

function dependencyNames(dir) {
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return [];
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const names = Object.keys(pkg.dependencies || {});
  for (const name of Object.keys(pkg.optionalDependencies || {})) {
    if (packageDir(name, dir)) names.push(name);
  }
  return names;
}

const seen = new Set();
const queue = Object.keys(serverPkg.dependencies || {}).map((name) => [name, path.join(root, 'server')]);
while (queue.length) {
  const [name, start] = queue.pop();
  const dir = packageDir(name, start);
  if (!dir || seen.has(dir)) continue;
  seen.add(dir);
  for (const dep of dependencyNames(dir)) queue.push([dep, dir]);
}

fs.rmSync(path.join(root, 'build', 'mas-runtime'), { recursive: true, force: true });
fs.mkdirSync(destRoot, { recursive: true });

for (const dir of seen) {
  const relative = path.relative(path.join(root, 'node_modules'), dir);
  if (relative.startsWith('..')) {
    throw new Error(`서버 모듈 위치가 예상과 다릅니다: ${relative}`);
  }
  const dest = path.join(destRoot, relative);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  // 디스크가 부족하므로 같은 볼륨에서는 복제로 모읍니다. 서명할 때 실제 파일로 바뀝니다.
  const cloned = spawnClone(dir, dest);
  if (!cloned) fs.cpSync(dir, dest, { recursive: true });
}

// 이 맥은 arm64만 씁니다. 다른 운영체제용 분석기는 묶음에서 뺍니다.
const ffprobeBin = path.join(destRoot, 'ffprobe-static', 'bin');
for (const platform of ['linux', 'win32']) {
  fs.rmSync(path.join(ffprobeBin, platform), { recursive: true, force: true });
}
fs.rmSync(path.join(ffprobeBin, 'darwin', 'x64'), { recursive: true, force: true });

console.log(`맥 묶음용 서버 모듈 ${seen.size}개를 준비했습니다.`);
