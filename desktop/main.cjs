// 맥 본체: 서버를 켜고 운영자 화면과 출력 3종을 엽니다.
const { app, BrowserWindow, Menu, clipboard } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = process.env.SMART_PRESENTER_ROOT || path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);
const BASE = `http://127.0.0.1:${PORT}`;

let serverProc = null;
const windows = [];

function dataDir() {
  if (!app.isPackaged) return path.join(ROOT, 'data');
  return path.join(app.getPath('userData'), 'data');
}

function clientDist() {
  if (!app.isPackaged) return path.join(ROOT, 'client', 'dist');
  return path.join(process.resourcesPath, 'client', 'dist');
}

function serverEntry() {
  if (!app.isPackaged) return path.join(ROOT, 'server', 'dist', 'index.js');
  return path.join(process.resourcesPath, 'server', 'dist', 'index.js');
}

function waitForHealth(tries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (left) => {
      const req = http.get(`${BASE}/api/health`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) resolve();
        else if (left <= 0) reject(new Error('서버가 응답하지 않습니다.'));
        else setTimeout(() => attempt(left - 1), 250);
      });
      req.on('error', () => {
        if (left <= 0) reject(new Error('서버를 켜지 못했습니다.'));
        else setTimeout(() => attempt(left - 1), 250);
      });
    };
    attempt(tries);
  });
}

function startServer() {
  const data = dataDir();
  fs.mkdirSync(data, { recursive: true });
  const entry = serverEntry();
  // 맥 앱 안에서도 기존 Node 서버를 그대로 켭니다. 바깥 인터넷은 필요 없습니다.
  serverProc = spawn(process.env.SMART_PRESENTER_NODE || 'node', [entry], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      SMART_PRESENTER_ROOT: ROOT,
      SMART_PRESENTER_DATA: data,
      SMART_PRESENTER_CLIENT: clientDist(),
    },
    stdio: 'inherit',
  });
}

function openWindow(title, url, opts = {}) {
  const win = new BrowserWindow({
    width: opts.width || 1280,
    height: opts.height || 800,
    title,
    backgroundColor: '#000000',
    webPreferences: { sandbox: true },
  });
  win.loadURL(url);
  windows.push(win);
  return win;
}

function readLanAddress() {
  return new Promise((resolve) => {
    const req = http.get(`${BASE}/api/info`, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const info = JSON.parse(body);
          const host = info.host || '127.0.0.1';
          const port = info.port || PORT;
          resolve(`http://${host}:${port}`);
        } catch {
          resolve(BASE);
        }
      });
    });
    req.on('error', () => resolve(BASE));
  });
}

async function buildMenu() {
  // 실제 아이폰은 127.0.0.1 로 맥에 붙지 못하므로, 메뉴에 랜 주소를 보여 줍니다.
  const lan = await readLanAddress();
  const control = `${lan}/control`;
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Smart Presenter',
        submenu: [{ role: 'quit', label: '종료' }],
      },
      {
        label: '화면',
        submenu: [
          { label: '운영자', click: () => openWindow('운영자', `${BASE}/`) },
          { label: '현장', click: () => openWindow('현장', `${BASE}/out/main`, { width: 960, height: 540 }) },
          { label: '방송', click: () => openWindow('방송', `${BASE}/out/broadcast`, { width: 960, height: 540 }) },
          { label: '프롬프터', click: () => openWindow('프롬프터', `${BASE}/out/prompter`, { width: 960, height: 540 }) },
        ],
      },
      {
        label: '연결',
        submenu: [
          { label: `맥 주소 ${lan}`, enabled: false },
          {
            label: `조종 주소 복사 ${control}`,
            click: () => clipboard.writeText(control),
          },
        ],
      },
    ]),
  );
}

app.whenReady().then(async () => {
  try {
    await waitForHealth(2);
  } catch {
    startServer();
    await waitForHealth();
  }
  await buildMenu();
  openWindow('Smart Presenter 운영자', `${BASE}/`);
  openWindow('현장', `${BASE}/out/main`, { width: 960, height: 540 });
  openWindow('방송', `${BASE}/out/broadcast`, { width: 960, height: 540 });
  openWindow('프롬프터', `${BASE}/out/prompter`, { width: 960, height: 540 });
});

app.on('window-all-closed', () => {
  if (serverProc) serverProc.kill();
  app.quit();
});
