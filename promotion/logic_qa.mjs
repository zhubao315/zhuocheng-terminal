// V2.2 任务 2.2-5：前端核心逻辑单元测试（虚机模拟器 / 无头 Chrome CDP）。
// 在真实浏览器环境里通过 ZC 接口验证：选句、日期、统计、迁移、导入导出。
// 不依赖真机；与 responsive_qa.mjs 共用 CDP 启动模式。
//
// Usage: node promotion/logic_qa.mjs
// 退出码：0 全通过；1 有失败。
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, 'logic-qa');
const URL = 'file:///' + path.join(ROOT, 'docs', 'offline.html').replace(/\\/g, '/');
const PORT = 9361;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await mkdir(OUT, { recursive: true });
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

// ---- 数据规模与内嵌语料 ----
await t('corpus-999-quotes', async () => {
  const n = await evaluate("ZC_DATA.quotes.length");
  assert(n === 999, 'quotes=' + n);
  return n;
});
await t('corpus-999-companions', async () => {
  const n = await evaluate("ZC_DATA.companions.length");
  assert(n === 999, 'companions=' + n);
  return n;
});

// ---- 选句：advance/step 后索引始终在合法范围且确实变化 ----
await t('advance-keeps-index-in-range', async () => {
  const r = await evaluate(`(function(){
    ZC.setConfig({mode:'full'});
    var before=ZC.state().idx.quote;
    ZC.advance('quote',true);
    var after=ZC.state().idx.quote;
    return {before:before,after:after,len:ZC_DATA.quotes.length};
  })()`);
  assert(r.after >= 0 && r.after < r.len, 'index out of range: ' + r.after);
  assert(r.after !== r.before, 'advance did not change index');
  return `${r.before}->${r.after}/${r.len}`;
});
await t('advance-repeated-stays-in-range', async () => {
  const r = await evaluate(`(function(){
    ZC.state().idx.quote = ZC_DATA.quotes.length - 1;
    for(var i=0;i<10;i++){ ZC.advance('quote',true); if(ZC.state().idx.quote<0||ZC.state().idx.quote>=ZC_DATA.quotes.length) return -1; }
    return ZC.state().idx.quote;
  })()`);
  assert(r >= 0, 'advance produced out-of-range index');
  return 'final index=' + r;
});

// ---- 日期：本地日期键格式与跨月位移 ----
await t('date-key-format', async () => {
  const r = await evaluate("ZC.state().today");
  assert(/^\d{4}-\d{2}-\d{2}$/.test(r), 'bad date key: ' + r);
  return r;
});

// ---- 日课打卡：打开条目写入 days，取消回滚 ----
await t('rike-check-toggle', async () => {
  const r = await evaluate(`(function(){
    ZC.setConfig({mode:'screen',screenModules:['rike'],startModule:'rike'});
    var k=ZC.state().today;
    var before=ZC.state().days[k].rike[0]||false;
    function findItem(){return [].slice.call(document.querySelectorAll('[data-i]')).filter(function(e){return e.getAttribute('data-i')==='0';})[0];}
    var item=findItem();
    if(!item) return {err:'no item'};
    item.click();
    var after=ZC.state().days[k].rike[0]||false;
    // 打卡后 renderScreen 重建 DOM，必须重新查询（真实用户点的也是新渲染的元素）
    item=findItem();
    if(!item) return {err:'no item after rerender'};
    item.click();
    var restored=ZC.state().days[k].rike[0]||false;
    return {before:before,after:after,restored:restored};
  })()`);
  assert(!r.err, r.err);
  assert(r.after === !r.before, 'toggle did not flip: ' + JSON.stringify(r));
  assert(r.restored === r.before, 'second toggle did not restore: ' + JSON.stringify(r));
  return JSON.stringify(r);
});

// ---- 导入校验：坏数据被拒绝、合法数据通过 ----
await t('validate-rejects-bad', async () => {
  const r = await evaluate("ZC.validateImport({v:9,days:{},favs:{}})");
  assert(r && /版本/.test(r), 'should reject wrong version: ' + r);
  return r;
});
await t('validate-rejects-bad-date-key', async () => {
  const r = await evaluate("ZC.validateImport({v:2,days:{'bad-key':{}},favs:{}})");
  assert(r && /日期/.test(r), 'should reject bad date key: ' + r);
  return r;
});
await t('validate-accepts-good', async () => {
  const r = await evaluate("ZC.validateImport({v:2,days:{'2026-01-01':{rike:{},habits:{},sits:[],notes:[]}},favs:{quote:[],companion:[]}})");
  assert(r == null, 'should accept good data: ' + r);
  return 'ok';
});

// ---- 导入覆盖：备份存在、数据逐字段一致 ----
await t('import-overwrite-and-backup', async () => {
  const r = await evaluate(`(function(){
    var backupKey=ZC.backupKey;
    localStorage.removeItem(backupKey);
    var payload={v:2,days:{'2020-01-01':{rike:{'0':true},habits:{},sits:[],notes:[]}},favs:{quote:['x'],companion:[]}};
    ZC.importData(JSON.stringify(payload),'overwrite');
    var s=ZC.state();
    return {hasBackup:!!localStorage.getItem(backupKey),hasDay:!!s.days['2020-01-01'],fav:s.favs.quote.indexOf('x')>=0};
  })()`);
  assert(r.hasBackup, 'no backup created before import');
  assert(r.hasDay, 'imported day missing');
  assert(r.fav, 'imported fav missing');
  return JSON.stringify(r);
});

// ---- 导入合并：按日期并集，不丢任一侧 ----
await t('import-merge-union', async () => {
  const r = await evaluate(`(function(){
    var payload={v:2,days:{'2021-02-02':{rike:{'1':true},habits:{},sits:[],notes:['n']}},favs:{quote:['y'],companion:[]}};
    ZC.importData(JSON.stringify(payload),'merge');
    var s=ZC.state();
    return {old:!!s.days['2020-01-01'],fresh:!!s.days['2021-02-02'],note:(s.days['2021-02-02'].notes||[]).indexOf('n')>=0};
  })()`);
  assert(r.old && r.fresh, 'merge lost a side: ' + JSON.stringify(r));
  assert(r.note, 'merged note missing');
  return JSON.stringify(r);
});

// ---- 回滚：坏 JSON 不改变状态 ----
await t('import-bad-json-rollback', async () => {
  const r = await evaluate(`(function(){
    var before=Object.keys(ZC.state().days).length;
    ZC.importData('{bad json','overwrite');
    var after=Object.keys(ZC.state().days).length;
    return {before:before,after:after};
  })()`);
  assert(r.before === r.after, 'state changed on bad import: ' + JSON.stringify(r));
  return JSON.stringify(r);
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
