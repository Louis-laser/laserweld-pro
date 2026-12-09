// LaserWeld Pro Service Worker v2.1
// 离线时显示已缓存的内容；缓存为空且网络失败时显示降级提示页
// v2.1 (2026-12-09): 基于 v2.0 合并 —— 修正 banner 扩展名大小写、补 icon 缓存、
//                    导航网络优先防版本卡死、静态资源后台刷新、新版本自动接管
const CACHE_NAME = 'laserweld-pro-v2.1';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './data/params.js',
  './data/articles.js',
  './data/sub-factors.js',
  './favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './banners/banner-1.jpg',
  './banners/banner-2.JPG',
  './banners/banner-3.JPG'
];

const OFFLINE_PAGE =
  '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>LaserWeld Pro · 暂时无法连接</title>' +
  '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
  'font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;background:#0f172a;color:#e2e8f0}' +
  '.box{max-width:420px;padding:32px;text-align:center}.box h1{font-size:20px;margin:0 0 12px}' +
  '.box p{font-size:14px;line-height:1.8;color:#94a3b8;margin:0 0 20px}' +
  'a{display:inline-block;padding:10px 24px;border-radius:8px;background:#3b82f6;color:#fff;' +
  'text-decoration:none;font-size:14px}</style></head>' +
  '<body><div class="box"><h1>暂时无法连接网络</h1>' +
  '<p>当前网络环境无法访问本站（可能被网关或安全策略拦截）。<br>' +
  '请切换网络（如 4G/5G 或其他 WiFi）后重试，已缓存的页面稍后仍可离线查看。</p>' +
  '<a href="javascript:location.reload()">重新加载</a></div></body></html>';

function offlineResponse() {
  return new Response(OFFLINE_PAGE, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // 逐个缓存并容错：单个资源失败不影响整体安装
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(url => cache.add(url))
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // 跨域（API、支付等）不接管，避免影响功能
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 页面导航：网络优先，断网回退缓存首页，全无则显示降级页
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() =>
          caches.match('./index.html')
            .then(r => r || caches.match('./'))
            .then(r => r || offlineResponse())
        )
    );
    return;
  }

  // 静态资源：缓存优先 + 后台刷新
  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req)
        .then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || new Response('Service Unavailable', { status: 503 }));
      return cached || network;
    })
  );
});

// 页面请求立即接管新版本
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
