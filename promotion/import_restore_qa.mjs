// V2.2 数据恢复专项 QA：通过真机 WebView CDP 验证校验/合并/覆盖/回滚。
// Usage: node promotion/import_restore_qa.mjs
import { execFileSync } from 'node:child_process';

const ADB = 'D:\\tmp\\workbuddy-data-cn\\2026-11-23-09-54-19\\flash-hermes\\platform-tools\\adb.exe';
const SERIAL = '192.168.1.66:5555';
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (a) => execFileSync(ADB, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

adb(['connect', SERIAL]);
adb(['-s', SERIAL, 'shell', 'am', 'force-stop', 'net.oxog.phonebox.deskpanel']);
await sleep(600);
adb(['-s', SERIAL, 'shell', 'monkey', '-p', 'net.oxog.phonebox.deskpanel', '-c', 'android.intent.category.LAUNCHER', '1']);
await sleep(3500);

const unix = adb(['-s', SERIAL, 'shell', 'cat /proc/net/unix']);
const m = unix.match(/@webview_devtools_remote_(\d+)/);
if (!m) throw new Error('未找到 WebView 调试通道');
adb(['-s', SERIAL, 'forward', 'tcp:' + PORT, 'localabstract:webview_devtools_remote_' + m[1]]);

async function wsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      const page = list.find((x) => x.type === 'page') || list[0];
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('CDP 未就绪');
}
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.rej(new Error(JSON.stringify(msg.error))) : p.res(msg.result); }
};
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('EVAL ' + JSON.stringify(r.exceptionDetails)); return r.result.value; };

await send('Runtime.enable');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')); };

// 0. 版本标识
const title = await ev('document.title');
check('版本标识 2.1 信息屏', /2\.1/.test(title), title);
check('导出/恢复入口存在', await ev("!!document.getElementById('aImport') && !!document.getElementById('aFile')"));

// 1. 校验：拒绝坏数据
const badV = await ev("window.ZC.validateImport({v:1,days:{},favs:{}})");
check('校验拒绝版本不匹配', !!badV, badV);
const badDate = await ev("window.ZC.validateImport({v:2,days:{'bad-key':{}},favs:{}})");
check('校验拒绝非法日期键', !!badDate, badDate);
const good = await ev("window.ZC.validateImport({v:2,days:{'2026-12-09':{rike:{},habits:{},sits:[],notes:[]}},favs:{quote:[],companion:[]}})");
check('校验接受合法数据', good === null, String(good));

// 2. 种子：写入一条当前记录
await ev(`(function(){
  var s = window.ZC.state();
  s.days['2026-12-01'] = {rike:{0:true},habits:{},sits:[{minutes:10}],notes:['原始记录']};
  localStorage.setItem(Object.keys(localStorage).find(k=>k.indexOf('zhuocheng')>=0 && k.indexOf('backup')<0) || 'zc', JSON.stringify(s));
  return true;
})()`);
const beforeDays = await ev("Object.keys(window.ZC.state().days).length");

// 3. 合并：导入含另一天的数据，验证并集
const mergePayload = JSON.stringify({ v: 2, days: {
  '2026-12-05': { rike: { 1: true }, habits: {}, sits: [], notes: ['导入记录'] }
}, favs: { quote: ['x'], companion: [] }, settings: {}, idx: {}, paused: {} });
await ev(`window.ZC.importData(${JSON.stringify(mergePayload)}, 'merge')`);
const afterMerge = await ev(`(function(){var d=window.ZC.state().days;return {count:Object.keys(d).length, has1:!!d['2026-12-01'], has5:!!d['2026-12-05'], note:d['2026-12-05']&&d['2026-12-05'].notes[0]}})()`);
check('合并保留原有天', afterMerge.has1, JSON.stringify(afterMerge));
check('合并加入新天', afterMerge.has5 && afterMerge.count === beforeDays + 1, JSON.stringify(afterMerge));
check('合并保留导入内容', afterMerge.note === '导入记录');

// 4. 覆盖：导入只有 1 天的数据，验证天数被替换
const coverPayload = JSON.stringify({ v: 2, days: {
  '2026-11-01': { rike: {}, habits: {}, sits: [], notes: ['覆盖后'] }
}, favs: { quote: [], companion: [] } });
await ev(`window.ZC.importData(${JSON.stringify(coverPayload)}, 'overwrite')`);
const afterCover = await ev(`(function(){var d=window.ZC.state().days,ks=Object.keys(d);return {keys:ks, has1101:!!d['2026-11-01'], has1201:!!d['2026-12-01'], has1205:!!d['2026-12-05'], note1101:d['2026-11-01']&&d['2026-11-01'].notes[0]}})()`);
// 覆盖后应只剩导入日 + 当天（today() 运行时自动创建），旧记录全部清除
check('覆盖替换数据集', afterCover.has1101 && !afterCover.has1201 && !afterCover.has1205 && afterCover.note1101 === '覆盖后' && afterCover.keys.length <= 2, JSON.stringify(afterCover));

// 5. 回滚：非法数据在导入前被拒，状态不变
const stateBeforeBad = await ev("JSON.stringify(window.ZC.state().days)");
await ev(`window.ZC.importData('{bad json', 'merge')`);
const stateAfterBad = await ev("JSON.stringify(window.ZC.state().days)");
check('坏数据不改动状态', stateBeforeBad === stateAfterBad);

// 6. 备份键存在
const backupExists = await ev(`(function(){var k=window.ZC.backupKey;return !!localStorage.getItem(k)})()`);
check('导入前自动备份', backupExists);

ws.close();
const failed = results.filter((r) => !r.ok);
console.log('\nSUMMARY ' + (results.length - failed.length) + '/' + results.length + ' PASS');
if (failed.length) process.exit(1);
