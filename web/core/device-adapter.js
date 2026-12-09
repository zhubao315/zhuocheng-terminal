/* 拙诚日课 · DeviceAdapter 能力抽象层（V3.0 / 3.0-2）
   目标：一套 Web Core，Web 与 Capacitor 原生壳共用；业务代码只调 ZCDevice，不感知平台。

   五个能力：
     getPlatform()                    -> 'web' | 'android' | 'ios'
     keepScreenAwake(on)              -> Promise<boolean>  前台常亮，退出自动恢复
     exportFile(name, text, mime)     -> Promise<boolean>  导出文本到文件
     importFile()                     -> Promise<string|null>  选择并读取文本文件
     shareFile(name, text, mime)      -> Promise<boolean>  系统分享（Web Share）

   实现策略：
     - Web 降级：Wake Lock API / Blob 下载 / input[file]+FileReader / navigator.share
     - 原生：检测 window.Capacitor，调用对应插件；插件未安装时自动回退 Web 实现
     - 所有方法失败静默降级，返回 boolean/string，绝不抛异常打断业务

   约束：无外部依赖、无网络请求、兼容旧 Android WebView（Promise 可用即可）。
*/
(function (global) {
  'use strict';

  function cap() { return global.Capacitor || null; }

  function getPlatform() {
    var c = cap();
    if (c && c.getPlatform) {
      try {
        var p = c.getPlatform();
        if (p === 'android' || p === 'ios') return p;
      } catch (e) { /* 忽略，回退 UA 检测 */ }
    }
    var ua = (global.navigator && navigator.userAgent) || '';
    if (/Android/i.test(ua)) return 'android';
    if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
    return 'web';
  }

  // ---- 常亮：Web 用 Wake Lock；原生插件存在则优先用原生 ----
  var wakeLock = null;
  function keepScreenAwake(on) {
    try {
      var c = cap();
      if (c && c.Plugins && c.Plugins.KeepAwake) {
        var p = c.Plugins.KeepAwake;
        if (on) return Promise.resolve(p.keepAwake && p.keepAwake()).then(function () { return true; }).catch(function () { return false; });
        return Promise.resolve(p.allowSleep && p.allowSleep()).then(function () { return true; }).catch(function () { return false; });
      }
    } catch (e) { /* 回退 Web */ }

    try {
      if (!('wakeLock' in navigator)) return Promise.resolve(false);
      if (on) {
        if (wakeLock) return Promise.resolve(true);
        return navigator.wakeLock.request('screen').then(function (lock) {
          wakeLock = lock;
          if (lock.addEventListener) lock.addEventListener('release', function () { wakeLock = null; });
          return true;
        }).catch(function () { return false; });
      }
      if (wakeLock) {
        try { wakeLock.release(); } catch (e) {}
        wakeLock = null;
      }
      return Promise.resolve(true);
    } catch (e) { return Promise.resolve(false); }
  }

  // ---- 导出文件：Blob + <a download>；原生插件优先 ----
  function exportFile(name, text, mime) {
    try {
      var c = cap();
      if (c && c.Plugins && c.Plugins.Filesystem) {
        // 预留：原生插件可直接写文件系统；当前统一走 Web 下载，避免双份数据副本。
        // 未来在此处接入 Filesystem.writeFile + Share.share。
      }
    } catch (e) { /* 回退 Web */ }

    try {
      var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name || 'export.txt';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
      return Promise.resolve(true);
    } catch (e) { return Promise.resolve(false); }
  }

  // ---- 导入文件：动态创建 input[file]，读取为文本 ----
  function importFile(accept) {
    return new Promise(function (resolve) {
      try {
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = accept || '.json,.md,.txt,application/json,text/*';
        input.style.display = 'none';
        var settled = false;
        function done(v) {
          if (settled) return;
          settled = true;
          if (input.parentNode) input.parentNode.removeChild(input);
          resolve(v);
        }
        input.onchange = function () {
          var f = input.files && input.files[0];
          if (!f) return done(null);
          var reader = new FileReader();
          reader.onload = function (ev) { done(String(ev.target.result || '')); };
          reader.onerror = function () { done(null); };
          reader.readAsText(f, 'utf-8');
        };
        input.oncancel = function () { done(null); };
        document.body.appendChild(input);
        input.click();
      } catch (e) { resolve(null); }
    });
  }

  // ---- 系统分享：navigator.share 优先，失败回退导出 ----
  function shareFile(name, text, mime) {
    try {
      if (global.navigator && navigator.share) {
        return navigator.share({ title: name || '拙诚日课', text: text }).then(function () { return true; }).catch(function () {
          return exportFile(name, text, mime);
        });
      }
    } catch (e) { /* 回退导出 */ }
    return exportFile(name, text, mime);
  }

  var api = {
    version: '1.0.0',
    getPlatform: getPlatform,
    keepScreenAwake: keepScreenAwake,
    exportFile: exportFile,
    importFile: importFile,
    shareFile: shareFile
  };

  global.ZCDevice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
