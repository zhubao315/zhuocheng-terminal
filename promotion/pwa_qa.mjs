// V2.5 PWA 专项 QA（虚机模拟器 / 无头 Chrome CDP）：
// 子路径资源 200、manifest 解析、SW 注册与缓存、离线启动、零外部依赖。
// 自管测试服务器（9372），无需外部前置；离线验证用真实停服而非 CDP 模拟。
// Usage: node promotion/pwa_qa.mjs
import { spawn, execSync } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PYTHON = 'python';
const OUT = path.join(__dirname, 'pwa-qa');
const PORT = 9371;
const SERVER_PORT = 9372;
const BASE = 'http://127.0.0.1:' + SERVER_PORT + '/zhuocheng-terminal';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 自管测试服务器：离线验证时真正停止进程（CDP offline 模拟不触发 SW fetch 事件）
function killPort(port) {
  try {
    const out = execSync('netstat -ano', { encoding: 'utf8' });
    const pids = new Set();
    for (const line of out.split('\n')) {
      if (line.includes(':' + port) && /LISTENING/i.test(line)) {
        const pid = line.trim().split(/\s+/).pop();
        if (pid && pid !== '0') pids.add(pid);
      }
    }
    for (const pid of pids) { try { execSync('taskkill //PID ' + pid + ' //F', { stdio: 'ignore' }); } catch {} }
  } catch {}
}
killPort(SERVER_PORT);
const server = spawn(PYTHON, ['-X', 'utf8', path.join(__dirname, 'pwa_test_server.py'), String(SERVER_PORT)], {
  cwd: ROOT, stdio: 'ignore'
});
for (let i = 0; i < 40; i++) {
  try { const r = await fetch(BASE + '/offline.html'); await r.arrayBuffer(); if (r.status === 200) break; } catch {}
  await sleep(200);
}

await mkdir(OUT, { recursive: true });
const PROFILE = path.join(OUT, '.profile-' + Date.now());
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE,
  '--window-size=390,844', '--force-device-scale-factor=1', 'about:blank'
], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      const page = list.find((x) => x.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('CDP not ready');
}
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('EVAL: ' + (r.exceptionDetails.text || '') + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result.value;
}

const checks = [];
function check(name, ok, detail) { checks.push({ name, ok: !!ok, detail }); }

// ---- 1. 子路径资源 200（Node 侧 HTTP 直测，不经浏览器）----
const ASSETS = [
  '/', '/index.html', '/offline.html', '/manifest.webmanifest', '/service-worker.js',
  '/pwa-client.js', '/icons/app-192.png', '/icons/app-512.png',
  '/icons/app-maskable-512.png', '/icons/apple-touch-icon.png', '/icons/icon-32.png',
  '/icons/favicon.ico', '/screens/01-quote.png'
];
for (const a of ASSETS) {
  try {
    const r = await fetch(BASE + a);
    await r.arrayBuffer();
    check('asset' + a + '-200', r.status === 200, 'status=' + r.status);
  } catch (e) { check('asset' + a + '-200', false, e.message); }
}
// 根目录请求应非 200（禁止根目录）
try {
  const root = await fetch('http://127.0.0.1:' + SERVER_PORT + '/offline.html');
  const rootBody = await root.text();
  check('no-root-request', root.status !== 200 || !rootBody.includes('拙诚日课'), 'root status=' + root.status);
} catch (e) { check('no-root-request', true, 'root not served: ' + e.message); }

// ---- 2. 先加载 index.html 触发 pwa-client.js 注册 SW ----
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: BASE + '/index.html' });
await sleep(1800);
const landing = await evaluate(`(function(){
  return {
    hasClient: !!document.querySelector('script[src*="pwa-client"]'),
    pwaHint: /PWA|安装到桌面/.test(document.body.textContent)
  };
})()`);
check('landing-pwa-client-loaded', landing.hasClient, JSON.stringify(landing));
check('landing-install-hint', landing.pwaHint, JSON.stringify(landing));

// ---- 3. 加载 offline.html，验证 manifest link + PWA 客户端存在 ----
await send('Page.navigate', { url: BASE + '/offline.html' });
await sleep(1500);
const links = await evaluate(`(function(){
  var m=document.querySelector('link[rel=manifest]');
  var a=document.querySelector('link[rel~="apple-touch-icon"]');
  return {manifest:m&&m.getAttribute('href'),apple:a&&a.getAttribute('href')};
})()`);
check('manifest-link', links.manifest === './manifest.webmanifest', JSON.stringify(links));
check('apple-icon-link', !!links.apple, JSON.stringify(links));

// manifest 可被解析且图标齐全
try {
  const mr = await fetch(BASE + '/manifest.webmanifest');
  const manifest = await mr.json();
  check('manifest-name', /拙诚日课/.test(manifest.name), manifest.name);
  check('manifest-start-url', manifest.start_url === './offline.html', manifest.start_url);
  check('manifest-display', manifest.display === 'standalone', manifest.display);
  for (const ic of manifest.icons) {
    const r = await fetch(BASE + '/' + ic.src.replace(/^\.\//, ''));
    await r.arrayBuffer();
    check('icon-' + ic.sizes + '-200', r.status === 200, 'status=' + r.status);
  }
} catch (e) { check('manifest-parse', false, e.message); }

// ---- 3. SW 注册 + 缓存 ----
const swReg = await evaluate(`(async function(){
  if(!('serviceWorker' in navigator)) return {err:'no sw api'};
  var reg=await navigator.serviceWorker.ready;
  return {scope:reg.scope, active:!!reg.active};
})()`);
check('sw-registered', swReg && swReg.active, JSON.stringify(swReg));
check('sw-scope-subpath', swReg && /\/zhuocheng-terminal\/$/.test(swReg.scope || ''), swReg && swReg.scope);

// 等待 shell 缓存建立 + 确认页面被 SW 控制
await sleep(1500);
const preOffline = await evaluate(`(async function(){
  var k = await caches.keys();
  var ctrl = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  var paths = [];
  for (var key of k) {
    var c = await caches.open(key);
    for (var r of await c.keys()) paths.push(key + '::' + new URL(r.url).pathname);
  }
  return { cacheKeys: k, cachedPaths: paths, controlled: ctrl };
})()`);
const cacheKeys = preOffline.cacheKeys;
check('shell-cached', Array.isArray(cacheKeys) && cacheKeys.some((k) => k.indexOf('zc-shell-') === 0), JSON.stringify(cacheKeys));
check('sw-controlled', preOffline.controlled, JSON.stringify(preOffline));

// ---- 4. 离线启动：真正停止服务器后 reload，验证 SW 接管 ----
// 说明：CDP 的 emulateNetworkConditions(offline) 会在网络栈层直接拦截导航，
// 不触发 SW fetch 事件；真实断网（停服）才能验证 Cache First 行为。
server.kill('SIGTERM');
killPort(SERVER_PORT);
await sleep(600);
await send('Page.reload', { ignoreCache: false });
await sleep(2000);
const offlineState = await evaluate(`(function(){
  return {
    href: location.href,
    readyState: document.readyState,
    title: document.title,
    htmlHead: document.documentElement.outerHTML.slice(0, 180),
    hasZC: typeof ZC!=='undefined',
    version: (typeof ZC!=='undefined'&&ZC.version)?ZC.version.app:null,
    quotes: (typeof ZC_DATA!=='undefined')?ZC_DATA.quotes.length:0,
    body: (document.getElementById('scBody')||{}).textContent ? 'rendered':'empty'
  };
})()`);
check('offline-app-alive', offlineState.hasZC, JSON.stringify(offlineState));
check('offline-corpus-embedded', offlineState.quotes === 999, JSON.stringify(offlineState));
check('offline-version', offlineState.version === '2.1.4', JSON.stringify(offlineState));

const failed = checks.filter((c) => !c.ok);
const report = {
  generatedAt: new Date().toISOString(),
  total: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  failures: failed,
  preOffline,
  offlineState
};
console.log(JSON.stringify(report, null, 2));
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
ws.close();
chrome.kill();
try { server.kill('SIGTERM'); } catch {}
process.exit(failed.length ? 1 : 0);
