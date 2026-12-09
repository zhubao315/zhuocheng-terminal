/* 拙诚日课 · PWA 客户端增强（同源，零外部请求）
   职责：注册 SW（http(s) 环境，file:// 自动跳过）、安装引导、更新提示、离线状态。
   不碰业务数据与 localStorage 用户记录；所有 UI 动态创建，失败静默降级。
   作为独立脚本由 offline.html / index.html 引用，或经构建注入。 */
(function () {
  'use strict';
  // file://（APK WebView / 本地打开）下整体静默：信息屏保持安静，不弹任何提示条
  var isHttp = /^https?:$/.test(location.protocol);
  if (!isHttp) return;
  var deferredPrompt = null;
  var bar = null;

  function ensureBar() {
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'zcPwaBar';
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:60;' +
      'display:none;align-items:center;gap:10px;max-width:92vw;padding:9px 14px;border-radius:999px;' +
      'background:#1e2630;color:#e9e2d2;border:1px solid #2b3540;font-size:12px;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.28);font-family:system-ui,sans-serif';
    var msg = document.createElement('span');
    msg.id = 'zcPwaMsg';
    var btn = document.createElement('button');
    btn.id = 'zcPwaBtn';
    btn.type = 'button';
    btn.style.cssText = 'background:#d8a657;color:#12171c;border:0;border-radius:999px;' +
      'padding:5px 12px;font-size:12px;cursor:pointer;min-height:28px';
    btn.style.display = 'none';
    bar.appendChild(msg);
    bar.appendChild(btn);
    document.body.appendChild(bar);
    return bar;
  }
  function show(msg, btnText, onClick) {
    ensureBar();
    bar.querySelector('#zcPwaMsg').textContent = msg;
    var btn = bar.querySelector('#zcPwaBtn');
    if (btnText) {
      btn.textContent = btnText;
      btn.style.display = '';
      btn.onclick = function () { onClick && onClick(); };
    } else {
      btn.style.display = 'none';
    }
    bar.style.display = 'flex';
  }
  function hide() { if (bar) bar.style.display = 'none'; }

  // ---- 离线 / 在线状态 ----
  function netState() {
    if (!navigator.onLine) {
      show('离线模式 · 本地记录照常保存', null, null);
      setTimeout(hide, 3200);
    } else {
      hide();
    }
  }
  window.addEventListener('offline', netState);
  window.addEventListener('online', netState);

  // ---- 安装引导（Chrome / Edge beforeinstallprompt）----
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    // 只在非 standalone 时提示安装
    if (!window.matchMedia('(display-mode: standalone)').matches) {
      show('可安装到桌面，离线随时打开', '安装', function () {
        bar.style.display = 'none';
        if (deferredPrompt) {
          deferredPrompt.prompt();
          deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
        }
      });
      setTimeout(function () { if (deferredPrompt) hide(); }, 8000);
    }
  });

  // ---- 注册 SW（仅 http(s)，file:// / APK WebView 自动跳过）----
  if (isHttp && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./service-worker.js', { scope: './' })
        .then(function (reg) {
          // 首次安装完成不打扰；仅在检测到新版本时提示刷新
          if (reg.waiting) {
            show('发现新版本，点击刷新即可使用', '刷新', function () {
              if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              location.reload();
            });
          }
          reg.onupdatefound = function () {
            var nw = reg.installing;
            if (!nw) return;
            nw.onstatechange = function () {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                show('发现新版本，点击刷新即可使用', '刷新', function () { location.reload(); });
              }
            };
          };
        })
        .catch(function () { /* 注册失败静默降级：页面本身零网络依赖仍可用 */ });
    });
  }
})();
