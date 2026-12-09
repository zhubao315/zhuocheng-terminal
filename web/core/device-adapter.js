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

  // ---- 常亮 ----
  // Capacitor 6+（含 8）使用 ESM registerPlugin，window.Capacitor.Plugins 全局已不存在；
  // 原生方法由 native-bridge 注入的 Capacitor.nativePromise(plugin, method, opts) 实际调用。
  // 因此单文件 Web Core 无需打包 ESM，直接走该桥接即可真正驱动原生 KeepAwake 插件。
  // 插件缺失 / 调用失败 / 非原生环境时，静默回退 Web Wake Lock API。
  var wakeLock = null;
  var awakeBackend = 'none'; // 'native' | 'web' | 'unsupported' | 'none'

  function nativeKeepAwake(on) {
    var c = cap();
    if (!c) return null;
    var method = on ? 'keepAwake' : 'allowSleep';
    // Capacitor 6+：nativePromise 桥接
    if (typeof c.nativePromise === 'function' && (!c.isNativePlatform || c.isNativePlatform())) {
      return Promise.resolve(c.nativePromise('KeepAwake', method, {}))
        .then(function () { awakeBackend = 'native'; return true; })
        .catch(function () { return null; }); // 插件未注册 -> 回退 Web
    }
    // Capacitor 5 及更早：全局 Plugins
    if (c.Plugins && c.Plugins.KeepAwake) {
      var p = c.Plugins.KeepAwake;
      return Promise.resolve(p[method] && p[method]())
        .then(function () { awakeBackend = 'native'; return true; })
        .catch(function () { return null; });
    }
    return null;
  }

  function webKeepAwake(on) {
    try {
      if (!global.navigator || !('wakeLock' in navigator)) {
        awakeBackend = 'unsupported';
        return Promise.resolve(false);
      }
      if (on) {
        if (wakeLock) { awakeBackend = 'web'; return Promise.resolve(true); }
        return navigator.wakeLock.request('screen').then(function (lock) {
          wakeLock = lock;
          if (lock.addEventListener) lock.addEventListener('release', function () { wakeLock = null; });
          awakeBackend = 'web';
          return true;
        }).catch(function () { awakeBackend = 'unsupported'; return false; });
      }
      if (wakeLock) {
        try { wakeLock.release(); } catch (e) {}
        wakeLock = null;
      }
      awakeBackend = 'web';
      return Promise.resolve(true);
    } catch (e) { awakeBackend = 'unsupported'; return Promise.resolve(false); }
  }

  function keepScreenAwake(on) {
    var n = null;
    try { n = nativeKeepAwake(on); } catch (e) { n = null; }
    if (n && typeof n.then === 'function') {
      return n.then(function (ok) {
        if (ok === true) return true;
        return webKeepAwake(on);
      });
    }
    return webKeepAwake(on);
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
    version: '1.1.0',
    getPlatform: getPlatform,
    // 3.0-5：供 UI 与 QA 读取原生/降级状态
    isNative: function () {
      var c = cap();
      return !!(c && c.isNativePlatform && c.isNativePlatform());
    },
    keepAwakeBackend: function () { return awakeBackend; },
    keepAwakeSupported: function () {
      var c = cap();
      if (c && (typeof c.nativePromise === 'function' || (c.Plugins && c.Plugins.KeepAwake))) return true;
      return !!(global.navigator && 'wakeLock' in navigator);
    },
    keepScreenAwake: keepScreenAwake,
    exportFile: exportFile,
    importFile: importFile,
    shareFile: shareFile
  };

  global.ZCDevice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
