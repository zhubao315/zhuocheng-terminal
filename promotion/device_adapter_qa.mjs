// V3.0 任务 3.0-2：DeviceAdapter 能力抽象层 QA（虚机模拟器 / 无头 Chrome CDP）。
// 验证 Web 降级五能力：getPlatform / keepScreenAwake / exportFile / importFile / shareFile，
// 以及 ZC.device() 暴露、导出/导入优先走 DeviceAdapter 的接线。
// 不依赖真机；与 logic_qa.mjs 共用 CDP 启动模式。
//
// Usage: node promotion/device_adapter_qa.mjs
// 退出码：0 全通过；1 有失败。
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, 'device-qa');
const URL = 'file:///' + path.join(ROOT, 'docs', 'offline.html').replace(/\\/g, '/');
const PORT = 9391;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: URL });
await sleep(1200);

const results = [];
async function t(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail == null ? '' : String(detail) });
  } catch (e) {
    results.push({ name, ok: false, detail: e.message });
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

await t('device-exposed', async () => {
  const r = await evaluate("(function(){return {zc:!!(window.ZC&&ZC.device),d:!!window.ZCDevice,v:window.ZCDevice&&ZCDevice.version};})()");
  assert(r.zc && r.d, 'ZC.device / ZCDevice 缺失');
  assert(r.v === '1.0.0', 'version=' + r.v);
  return 'version=' + r.v;
});

await t('get-platform-web', async () => {
  const r = await evaluate("ZCDevice.getPlatform()");
  assert(r === 'web' || r === 'android' || r === 'ios', '未知平台=' + r);
  return r;
});

await t('five-capabilities-present', async () => {
  const r = await evaluate("(function(){var d=ZCDevice;return ['getPlatform','keepScreenAwake','exportFile','importFile','shareFile'].map(function(k){return k+':'+(typeof d[k]);}).join(',');})()");
  assert(!/undefined/.test(r), r);
  return r;
});

await t('keep-awake-no-throw', async () => {
  const r = await evaluate("(async function(){try{var a=await ZCDevice.keepScreenAwake(true);var b=await ZCDevice.keepScreenAwake(false);return 'on='+a+',off='+b;}catch(e){return 'THROW:'+e.message;}})()");
  assert(!/THROW/.test(r), r);
  return r;
});

await t('export-file-returns-bool', async () => {
  const r = await evaluate("(async function(){var ok=await ZCDevice.exportFile('qa.txt','hello','text/plain');return typeof ok+':'+ok;})()");
  assert(/^boolean:/.test(r), r);
  return r;
});

await t('import-file-returns-promise', async () => {
  // 不触发真实文件选择（headless 无交互），仅验证接口返回 Promise 且不抛错
  const r = await evaluate("(function(){try{var p=ZCDevice.importFile();var isP=!!(p&&typeof p.then==='function');if(p&&p.cancel)p.cancel();return isP?'promise':'not-promise';}catch(e){return 'THROW:'+e.message;}})()");
  assert(r === 'promise', r);
  return r;
});

await t('share-file-falls-back', async () => {
  // headless 下 navigator.share 通常不存在，应回退到 exportFile 并返回布尔
  const r = await evaluate("(async function(){try{var ok=await ZCDevice.shareFile('qa.txt','hello','text/plain');return typeof ok+':'+ok;}catch(e){return 'THROW:'+e.message;}})()");
  assert(/^boolean:/.test(r), r);
  return r;
});

await t('app-exports-via-adapter', async () => {
  // 静态检查：app.js 中导出/导入已优先调用 ZCDevice
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(path.join(ROOT, 'web', 'offline', 'app.js'), 'utf8');
  assert(/ZCDevice\.exportFile/.test(src), '导出未接 DeviceAdapter');
  assert(/ZCDevice\.importFile/.test(src), '导入未接 DeviceAdapter');
  return '导出/导入均已接线';
});

await t('zero-external-deps', async () => {
  const fs = await import('node:fs/promises');
  const html = await fs.readFile(path.join(ROOT, 'docs', 'offline.html'), 'utf8');
  const bad = /posthog|us\.i\.posthog|fetch\(|XMLHttpRequest|https?:\/\//.test(html);
  assert(!bad, '产物含外部依赖');
  return '零外部依赖';
});

const failed = results.filter((r) => !r.ok);
const report = {
  generatedAt: new Date().toISOString(),
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  failures: failed,
  results
};
console.log(JSON.stringify(report, null, 2));
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
ws.close();
chrome.kill();
process.exit(failed.length ? 1 : 0);
