// V2.5 任务 2.5-6：平板布局 QA（虚机模拟器 / 无头 Chrome 设备模拟）。
// 覆盖 iPad 竖屏 820×1180、横屏 1194×834、iPad mini 768×1024：
//   1) 信息屏六栏目无横向滚动、内容不裁切
//   2) 顶部品牌 / 底部栏目条可见、配置面板可开可关
//   3) 完整模式七页无横向溢出
// 额外验证：CSS 含 iOS safe-area-inset 叠加（刘海屏不被遮挡）。
// 每个尺寸产出截图，便于目视回归。
//
// Usage: node promotion/tablet_qa.mjs
// 输出：promotion/tablet-qa/*.png + report.json
import { spawn } from 'node:child_process';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, 'tablet-qa');
const URL = 'file:///' + path.join(ROOT, 'docs', 'offline.html').replace(/\\/g, '/');
const PORT = 9381;
const MODULES = ['quote', 'companion', 'rike', 'habit', 'sit', 'archive'];
const FULL_PAGES = ['overview', 'quote', 'companion', 'rike', 'habit', 'sit', 'archive'];
const DEVICES = [
  { name: 'ipad-portrait', w: 820, h: 1180 },
  { name: 'ipad-landscape', w: 1194, h: 834 },
  { name: 'ipad-mini-portrait', w: 768, h: 1024 }
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await mkdir(OUT, { recursive: true });
const PROFILE = path.join(OUT, '.profile-' + Date.now());
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE,
  '--window-size=1194,1180', '--force-device-scale-factor=1', 'about:blank'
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
const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    errors.push('EXCEPTION: ' + (d.text || '') + ' | ' + ((d.exception && d.exception.description) || ''));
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
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: URL });
await sleep(1200);

const checks = [];
function check(name, ok, detail) { checks.push({ name, ok: !!ok, detail }); return ok; }

// 版本一致性
const versionInPage = await evaluate("ZC.version");
const versionFile = JSON.parse(await readFile(path.join(ROOT, 'version.json'), 'utf8'));
check('version-app-match', versionInPage && versionInPage.app === versionFile.app, `page=${versionInPage && versionInPage.app} file=${versionFile.app}`);

// iOS safe-area-inset 叠加（静态检查产物 CSS，确保刘海屏不被遮挡）
const css = await readFile(path.join(ROOT, 'docs', 'offline.html'), 'utf8');
check('ios-safe-top', /env\(safe-area-inset-top,0px\)/.test(css), 'screen padding 含 safe-area-inset-top');
check('ios-safe-bottom', /env\(safe-area-inset-bottom,0px\)/.test(css), 'screen padding 含 safe-area-inset-bottom');
check('ios-viewport-fit', /viewport-fit=cover/.test(css), 'viewport-fit=cover 存在');
check('ios-standalone-meta', /apple-mobile-web-app-capable/.test(css), 'standalone meta 存在');

async function metrics(sel) {
  return evaluate(`(function(){
    var de=document.documentElement, vw=window.innerWidth;
    var el=${sel ? "document.querySelector(" + JSON.stringify(sel) + ")" : "null"};
    return {
      vw:vw, scrollW:de.scrollWidth, overflowX:de.scrollWidth-vw,
      elOverflowY: el ? (el.scrollHeight-el.clientHeight) : null,
      brand:!!document.querySelector('.screen-tag'),
      nav:!!document.getElementById('scNav'),
      scale:getComputedStyle(document.documentElement).getPropertyValue('--screen-scale').trim()
    };
  })()`);
}

for (const dev of DEVICES) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: dev.w, height: dev.h, deviceScaleFactor: 1, mobile: false
  });
  await sleep(200);

  // 信息屏：平板预设
  await evaluate("ZC.setConfig({mode:'screen',profile:'tablet',safeTop:12,safeBottom:12,screenScale:1.25,screenModules:['quote','companion','rike','habit','sit','archive'],startModule:'quote'})");
  await sleep(300);
  for (const mod of MODULES) {
    await evaluate(`(function(){var o=ZC.config().order;var i=o.indexOf('${mod}');if(i>=0)ZC.screenGo(i);})()`);
    await sleep(180);
    const m = await metrics('#scBody');
    check(`screen-${dev.name}-${mod}-noOverflowX`, m.overflowX <= 1, `overflowX=${m.overflowX}px`);
    check(`screen-${dev.name}-${mod}-contentFits`, m.elOverflowY == null || m.elOverflowY <= 8, `bodyOverflowY=${m.elOverflowY}px`);
    await shot(`screen-${dev.name}-${mod}`);
  }
  const brandInfo = await metrics(null);
  check(`screen-${dev.name}-brandVisible`, brandInfo.brand, 'screen-tag 存在');
  check(`screen-${dev.name}-navVisible`, brandInfo.nav, 'scNav 存在');

  // 配置面板
  await evaluate("ZC.openConfig()");
  await sleep(150);
  const cfgOpen = await evaluate("!document.getElementById('cfgPanel').hidden");
  check(`config-${dev.name}-open`, cfgOpen, 'cfgPanel 可打开');
  await shot(`config-${dev.name}`);
  await evaluate("(function(){var b=document.getElementById('cfgClose');if(b)b.click();var m=document.getElementById('cfgMask');if(m)m.click();})()");
  await sleep(150);
  const cfgClosed = await evaluate("document.getElementById('cfgPanel').hidden");
  check(`config-${dev.name}-close`, cfgClosed, 'cfgPanel 可关闭');

  // 完整模式
  await evaluate("ZC.setConfig({mode:'full'})");
  await sleep(200);
  for (const pg of FULL_PAGES) {
    await evaluate("ZC.show('" + pg + "')");
    await sleep(140);
    const m = await metrics('#main');
    check(`full-${dev.name}-${pg}-noOverflowX`, m.overflowX <= 1, `overflowX=${m.overflowX}px`);
    if (pg === 'overview' || pg === 'rike' || pg === 'archive') await shot(`full-${dev.name}-${pg}`);
  }
}

const failed = checks.filter((c) => !c.ok);
const report = {
  generatedAt: new Date().toISOString(),
  devices: DEVICES,
  total: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  failures: failed,
  jsErrors: errors
};
console.log(JSON.stringify(report, null, 2));
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
ws.close();
chrome.kill();
process.exit(failed.length ? 1 : 0);
