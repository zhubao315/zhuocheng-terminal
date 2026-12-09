// V2.2 任务 2.2-6：响应式基线审计（虚机模拟器 / 无头 Chrome 设备模拟）。
// 在 320/375/390/430px 四个宽度下，检查信息屏六栏目 + 完整模式各页：
//   1) 无横向滚动（documentElement.scrollWidth <= 视口宽 + 1）
//   2) 关键内容不被裁切（正文区 scrollHeight - clientHeight 在阈值内）
//   3) 顶部品牌、底部栏目条可见；配置面板可开可关
// 每个尺寸产出截图，便于目视回归。
//
// Usage: node promotion/responsive_qa.mjs
// 输出：promotion/responsive-qa/*.png + 控制台 JSON 报告
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, 'responsive-qa');
const URL = 'file:///' + path.join(ROOT, 'docs', 'offline.html').replace(/\\/g, '/');
const PORT = 9351;
const MODULES = ['quote', 'companion', 'rike', 'habit', 'sit', 'archive'];
const FULL_PAGES = ['overview', 'quote', 'companion', 'rike', 'habit', 'sit', 'archive'];
const WIDTHS = [320, 375, 390, 430];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await mkdir(OUT, { recursive: true });
// 每次用独立 profile 目录，避免与上一次残留的 Chrome 实例/锁文件冲突
const PROFILE = path.join(OUT, '.profile-' + Date.now());

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE,
  '--window-size=430,932', '--force-device-scale-factor=1', 'about:blank'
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
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail });
  return ok;
}

// 版本单一真源：产物注入的 ZC_VERSION 必须与 version.json 一致
const versionInPage = await evaluate("ZC.version");
const versionFile = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(ROOT, 'version.json'), 'utf8'));
check('version-app-match', versionInPage && versionInPage.app === versionFile.app, `page=${versionInPage && versionInPage.app} file=${versionFile.app}`);
check('version-schema-match', versionInPage && versionInPage.schema === versionFile.schema, `page=${versionInPage && versionInPage.schema} file=${versionFile.schema}`);

// 视口度量：横向滚动 + 指定元素的纵向溢出
async function metrics(exprSelector) {
  return evaluate(`(function(){
    var de=document.documentElement;
    var vw=window.innerWidth;
    var el=${exprSelector ? "document.querySelector(" + JSON.stringify(exprSelector) + ")" : "null"};
    return {
      vw:vw,
      scrollW:de.scrollWidth,
      bodyScrollW:document.body.scrollWidth,
      overflowX:de.scrollWidth - vw,
      elOverflowY: el ? (el.scrollHeight-el.clientHeight) : null,
      brand:!!document.querySelector('.screen-tag'),
      nav:!!document.getElementById('scNav')
    };
  })()`);
}

for (const w of WIDTHS) {
  // 竖屏手机视口（deviceScaleFactor=1，CSS 像素=物理像素）
  await send('Emulation.setDeviceMetricsOverride', {
    width: w, height: Math.round(w * 2.16), deviceScaleFactor: 1, mobile: true
  });
  await sleep(150);

  // ---- 信息屏模式：六栏目逐个 ----
  await evaluate("ZC.setConfig({mode:'screen',profile:'note2-portrait',safeTop:0,safeBottom:0,screenScale:1.15,screenModules:['quote','companion','rike','habit','sit','archive'],startModule:'quote'})");
  await sleep(250);
  for (const mod of MODULES) {
    await evaluate(`(function(){var o=ZC.config().order;var i=o.indexOf('${mod}');if(i>=0)ZC.screenGo(i);})()`);
    await sleep(180);
    const m = await metrics('#scBody');
    check(`screen-${w}-${mod}-noOverflowX`, m.overflowX <= 1, `overflowX=${m.overflowX}px`);
    check(`screen-${w}-${mod}-contentFits`, m.elOverflowY == null || m.elOverflowY <= 6, `bodyOverflowY=${m.elOverflowY}px`);
    await shot(`screen-${w}-${mod}`);
  }
  const brandInfo = await metrics(null);
  check(`screen-${w}-brandVisible`, brandInfo.brand, 'screen-tag 存在');

  // ---- 配置面板可开可关（回归 hidden 缺陷）----
  await evaluate("ZC.openConfig()");
  await sleep(150);
  const cfgOpen = await evaluate("!document.getElementById('cfgPanel').hidden");
  check(`config-${w}-open`, cfgOpen, 'cfgPanel.hidden=' + !cfgOpen);
  await shot(`config-${w}`);
  await evaluate("(function(){var b=document.getElementById('cfgClose');if(b)b.click();var m=document.getElementById('cfgMask');if(m)m.click();})()");
  await sleep(150);
  const cfgClosed = await evaluate("document.getElementById('cfgPanel').hidden");
  check(`config-${w}-close`, cfgClosed, 'cfgPanel.hidden=' + cfgClosed);

  // ---- 完整交互模式：七个页面 ----
  await evaluate("ZC.setConfig({mode:'full'})");
  await sleep(200);
  for (const pg of FULL_PAGES) {
    await evaluate("ZC.show('" + pg + "')");
    await sleep(140);
    const m = await metrics('#main');
    check(`full-${w}-${pg}-noOverflowX`, m.overflowX <= 1, `overflowX=${m.overflowX}px`);
    if (pg === 'overview' || pg === 'rike' || pg === 'archive') await shot(`full-${w}-${pg}`);
  }
}

const failed = checks.filter((c) => !c.ok);
const report = {
  generatedAt: new Date().toISOString(),
  widths: WIDTHS,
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
process.exit(failed.length || errors.length ? 1 : 0);
