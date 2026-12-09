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
  assert(r.v === '1.1.0', 'version=' + r.v);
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

// ---- 3.0-5：原生常亮桥接 + 配置开关 ----
await t('native-keep-awake-bridge', async () => {
  // 模拟 Capacitor 8 原生环境：无 Plugins 全局，仅 nativePromise 桥接
  const r = await evaluate(`(async function(){
    var calls=[];
    window.Capacitor={
      getPlatform:function(){return 'android';},
      isNativePlatform:function(){return true;},
      nativePromise:function(p,m,o){calls.push(p+'.'+m);return Promise.resolve({});}
    };
    var on=await ZCDevice.keepScreenAwake(true);
    var off=await ZCDevice.keepScreenAwake(false);
    var backend=ZCDevice.keepAwakeBackend();
    var native=ZCDevice.isNative();
    var supported=ZCDevice.keepAwakeSupported();
    delete window.Capacitor;
    return {on:on,off:off,backend:backend,native:native,supported:supported,calls:calls.join(',')};
  })()`);
  assert(r.on === true && r.off === true, JSON.stringify(r));
  assert(r.backend === 'native', '未走原生后端: ' + r.backend);
  assert(r.native === true && r.supported === true, JSON.stringify(r));
  assert(r.calls === 'KeepAwake.keepAwake,KeepAwake.allowSleep', '方法名错误: ' + r.calls);
  return r.calls + ' backend=' + r.backend;
});

await t('native-plugin-missing-falls-back-to-web', async () => {
  // 原生桥接调用失败时应静默回退 Web Wake Lock，绝不抛异常
  const r = await evaluate(`(async function(){
    window.Capacitor={
      isNativePlatform:function(){return true;},
      nativePromise:function(){return Promise.reject(new Error('plugin not registered'));}
    };
    var ok=true, backend='';
    try { await ZCDevice.keepScreenAwake(true); backend=ZCDevice.keepAwakeBackend(); }
    catch(e){ ok=false; }
    delete window.Capacitor;
    return {ok:ok,backend:backend};
  })()`);
  assert(r.ok === true, '插件缺失时抛异常');
  assert(r.backend !== 'none', '未进入任何后端: ' + r.backend);
  return 'no-throw backend=' + r.backend;
});

await t('keep-awake-config-toggle-wired', async () => {
  const r = await evaluate(`(function(){
    var el=document.getElementById('cfgAwake');
    var hint=document.getElementById('cfgAwakeState');
    return {
      checkbox:!!el, hint:!!hint,
      defaultOff: ZC.state().settings.keepAwake === false,
      zcHook: typeof ZC.keepAwake === 'function',
      backendFn: typeof ZC.keepAwakeBackend === 'function'
    };
  })()`);
  assert(r.checkbox && r.hint, '配置面板缺少常亮开关或状态提示');
  assert(r.zcHook && r.backendFn, 'ZC 常亮接口未暴露');
  assert(r.defaultOff, '默认应为关闭');
  return 'checkbox+hint+hook+defaultOff';
});

await t('keep-awake-save-applies', async () => {
  const r = await evaluate(`(function(){
    ZC.openConfig();
    var el=document.getElementById('cfgAwake');
    el.checked=true;
    document.getElementById('cfgSave').click();
    var saved=ZC.state().settings.keepAwake;
    // 复位，避免污染后续测试
    ZC.setConfig({keepAwake:false});
    return {saved:saved, restored:ZC.state().settings.keepAwake};
  })()`);
  assert(r.saved === true, '保存未写入 settings.keepAwake');
  assert(r.restored === false, '复位失败');
  return '保存链路 true -> 复位 false';
});

await t('keep-awake-visibility-source', async () => {
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(path.join(ROOT, 'web', 'offline', 'app.js'), 'utf8');
  assert(/visibilitychange/.test(src), '缺少前后台切换释放常亮');
  assert(/applyKeepAwake/.test(src), '缺少 applyKeepAwake');
  return '前后台切换 + 启动/保存/复位均接线';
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
