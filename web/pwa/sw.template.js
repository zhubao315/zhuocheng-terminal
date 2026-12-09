/* 拙诚日课 · PWA Service Worker 模板（构建期注入版本，勿手改产物）
   原则：应用壳 Cache First；语料随 offline.html 内嵌、按版本换缓存；
   用户数据永远只在 localStorage，SW 不缓存、不代理、不上传任何个人记录。
   作用域限定为站点子路径（GitHub Pages: /zhuocheng-terminal/），不使用根目录请求。 */
'use strict';

var CACHE_VERSION = '/*__SW_VERSION__*/';
var CACHE_NAME = 'zc-shell-' + CACHE_VERSION;
var SHELL = [
  './',
  './index.html',
  './offline.html',
  './preview.html',
  './manifest.webmanifest',
  './icons/app-192.png',
  './icons/app-512.png',
  './icons/app-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-32.png',
  './icons/favicon.ico',
  './screens/01-quote.png',
  './screens/07-config.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // 逐个 add，单个资源失败不影响整体安装（如营销页视频不在 shell 内）
      return Promise.all(SHELL.map(function (u) {
        return cache.add(new Request(u, { cache: 'reload' })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('zc-shell-') === 0 && k !== CACHE_NAME) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // 仅处理同源、本子路径内的资源；跨域（含埋点 CDN）一律不接管，保持页面原行为
  if (url.origin !== self.location.origin) return;
  // scope 是完整 URL，必须取 pathname 后比较；直接拿 pathname 比完整 URL 永远不匹配，
  // 会导致 SW 从不 respondWith，在线时被网络掩盖、离线时白屏。
  var scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.indexOf(scopePath) !== 0) return;
  // 用户数据相关键永不经过 SW（localStorage 不走网络，这里只是防御式排除）
  if (/localStorage|\/api\/|\/data\//.test(url.pathname)) return;

  e.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      // 应用壳 Cache First：命中即用（离线快），后台更新；未命中走网络回退缓存
      return cached || network;
    })
  );
});

// 主线程可通过 postMessage 查询当前缓存版本 / 请求跳过等待（更新提示用）
self.addEventListener('message', function (e) {
  if (!e.data) return;
  if (e.data.type === 'SKIP_WAITING') { self.skipWaiting(); return; }
  if (e.data.type === 'ZC_VERSION' && e.source) {
    e.source.postMessage({ type: 'ZC_VERSION', cache: CACHE_NAME });
  }
});
