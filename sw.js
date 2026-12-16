/* ============================================================
   SERVICE WORKER — автономная работа сайта
   • Оболочка кэшируется, но JS/CSS/HTML всегда берутся из сети
     (иначе после обновления остаётся старый код)
   • Тяжёлые ассеты (картинки, vendor, документы) — из кэша
   • Данные — сеть, при сбое кэш
   ============================================================ */

const CACHE = 'grs-v12';
const CACHE_DATA = 'grs-data-v12';

/* оболочка — кэшируем при установке */
const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './img/logo.jpg',
  './js/app.js',
  './js/views.js',
  './js/offline.js',
  './js/tophrase.js',
  './js/db.js',
  './js/auth.js',
  './js/storage.js'
];

/* ---------- установка ---------- */
self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) {
        return Promise.allSettled(
          SHELL.map(function (u) {
            return c.add(u).catch(function () {});
          })
        );
      })
      .then(function () { return self.skipWaiting(); })
  );
});

/* ---------- активация ---------- */
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE && k !== CACHE_DATA; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    }).then(function () {
      // сообщаем всем вкладкам, что можно обновиться
      return self.clients.matchAll({ type: 'window' });
    }).then(function (clients) {
      clients.forEach(function (c) {
        c.postMessage('sw-updated');
      });
    })
  );
});

/* ---------- перехват ---------- */
self.addEventListener('fetch', function (e) {
  var req = e.request;

  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  // API — не трогаем
  if (url.pathname.indexOf('/api/') === 0) return;

  var path = url.pathname.toLowerCase();

  // ---- JSON: сеть, при сбое кэш ----
  if (/\.json$/.test(path)) {
    e.respondWith(
      fetch(req)
        .then(function (r) {
          if (r.ok) {
            var copy = r.clone();
            caches.open(CACHE_DATA).then(function (c) { c.put(req, copy); });
          }
          return r;
        })
        .catch(function () {
          return caches.match(req).then(function (c) {
            return c || new Response('[]', {
              headers: { 'Content-Type': 'application/json' }
            });
          });
        })
    );
    return;
  }

  // ---- JS / CSS / HTML: СЕТЬ ПЕРВОЙ (чтобы обновления доходили) ----
  var isCode = /\.(js|css)$/.test(path) ||
               req.mode === 'navigate' ||
               /\.html$/.test(path);

  if (isCode) {
    e.respondWith(
      fetch(req)
        .then(function (r) {
          if (r.ok && url.origin === self.location.origin) {
            var copy = r.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return r;
        })
        .catch(function () {
          // нет сети — из кэша
          return caches.match(req).then(function (c) {
            if (c) return c;
            if (req.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return new Response('', { status: 503 });
          });
        })
    );
    return;
  }

  // ---- остальное (картинки, vendor, документы): кэш первой ----
  e.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) {
        fetch(req).then(function (r) {
          if (r.ok) {
            caches.open(CACHE).then(function (c) { c.put(req, r); });
          }
        }).catch(function () {});
        return cached;
      }

      return fetch(req).then(function (r) {
        if (r.ok && url.origin === self.location.origin) {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return r;
      }).catch(function () {
        return new Response('', { status: 503 });
      });
    })
  );
});

/* ---------- сообщения ---------- */
self.addEventListener('message', function (e) {
  if (e.data === 'sync') {
    caches.open(CACHE_DATA).then(function (c) {
      ['data.json', 'journals.json', 'created_acts.json',
       'ppr_schedule.json', 'formulars.json'].forEach(function (f) {
        fetch(f + '?t=' + Date.now())
          .then(function (r) {
            if (r.ok) c.put(f, r);
          }).catch(function () {});
      });
    });
  }

  if (e.data === 'clear') {
    caches.keys().then(function (keys) {
      keys.forEach(function (k) { caches.delete(k); });
    });
  }
});
