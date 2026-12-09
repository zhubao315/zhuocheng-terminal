// V3.0 任务 3.0-1：Capacitor 工程骨架 QA（虚机模拟器 / 无头 Chrome CDP）。
// 验证 apps/mobile/www/index.html（Capacitor 入口）与 docs/offline.html 是同一份 Web Core：
//   1) 字节一致（sync_capacitor_www.py 的单一真源门禁）
//   2) 在浏览器中功能一致（ZC 可用、语料 999/999、DeviceAdapter 暴露、六栏目渲染）
//   3) Capacitor 配置文件正确（appId / webDir / 插件）
//   4) Android Gradle 工程已生成（cap add android 产物）
//
// Usage: node promotion/capacitor_shell_qa.mjs
// 退出码：0 全通过；1 有失败。
import { spawn } from 'node:child_process';
import { writeFile, mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, 'shell-qa');
const SHELL = path.join(ROOT, 'apps', 'mobile', 'www', 'index.html');
const URL = 'file:///' + SHELL.replace(/\\/g, '/');
const PORT = 9401;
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

await t('www-is-single-web-core', async () => {
  const a = await readFile(path.join(ROOT, 'docs', 'offline.html'));
  const b = await readFile(SHELL);
  assert(a.equals(b), 'www/index.html 与 docs/offline.html 不一致');
  return b.length + ' bytes identical';
});

await t('capacitor-config-valid', async () => {
  const cfg = JSON.parse(await readFile(path.join(ROOT, 'apps', 'mobile', 'capacitor.config.json'), 'utf8'));
  assert(cfg.appId === 'daily.zhuocheng.app', 'appId=' + cfg.appId);
  assert(cfg.webDir === 'www', 'webDir=' + cfg.webDir);
  assert(cfg.appName === '拙诚日课', 'appName=' + cfg.appName);
  return cfg.appId + ' / ' + cfg.webDir;
});

await t('android-project-generated', async () => {
  const p = path.join(ROOT, 'apps', 'mobile', 'android', 'app', 'build.gradle');
  const s = await stat(p);
  assert(s.size > 0, 'build.gradle 为空');
  const gradle = await readFile(p, 'utf8');
  assert(/applicationId "daily\.zhuocheng\.app"/.test(gradle), 'applicationId 未设置');
  return 'Gradle 工程存在';
});

await t('shell-app-alive', async () => {
  const r = await evaluate("(function(){return {zc:typeof ZC!=='undefined',q:(typeof ZC_DATA!=='undefined')?ZC_DATA.quotes.length:0,dev:!!window.ZCDevice};})()");
  assert(r.zc && r.q === 999 && r.dev, JSON.stringify(r));
  return 'ZC + 999 金句 + DeviceAdapter';
});

await t('shell-six-modules', async () => {
  const r = await evaluate("(function(){return ZC.config().order.join(',');})()");
  assert(r === 'quote,companion,rike,habit,sit,archive', r);
  return r;
});

await t('shell-zero-external-deps', async () => {
  const html = await readFile(SHELL, 'utf8');
  const bad = /posthog|us\.i\.posthog|fetch\(|XMLHttpRequest|https?:\/\//.test(html);
  assert(!bad, '壳内产物含外部依赖');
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
