// Smart Presenter 개발 실행기
// 서버와 화면을 한꺼번에 켜고, 로컬 IP 기준 출력 주소를 보여 줍니다.
import { spawn } from 'node:child_process';
import os from 'node:os';

const PORT = Number(process.env.PORT || 42900);

function localIPv4() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

const ip = localIPv4();
const base = `http://${ip}:${PORT}`;

console.log('');
console.log('Smart Presenter 를 켭니다.');
console.log(`운영자 화면   ${base}/`);
console.log(`현장 메인     ${base}/out/main`);
console.log(`방송 자막     ${base}/out/broadcast`);
console.log(`무대 프롬프터 ${base}/out/prompter`);
console.log('');

const child = spawn(
  'npx',
  [
    'concurrently',
    '-n',
    'server,client',
    '-c',
    'cyan,magenta',
    'npm run dev -w server',
    'npm run dev -w client',
  ],
  { stdio: 'inherit', shell: false },
);

child.on('exit', (code) => process.exit(code ?? 0));
