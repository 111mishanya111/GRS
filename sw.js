/* ============================================================
   SERVICE WORKER — автономная работа сайта
   • Кэширует оболочку приложения
   • Отдаёт из кэша при отсутствии сети
   • Данные подтягивает в фоне
   ============================================================ */

const CACHE = 'grs-v1';
const CACHE_DATA = 'grs-data-v1';

/* оболочка — кэшируем при установке */
const SHELL = [
  './',
  './index.html',
  './download.html',
  './css/style.css',
  './img/logo.jpg',
  './js/config.js',
  './js/version.js',
  './js/qr.js',
  './js/storage.js',
  './js/data.js',
  './js/db.js',
  './js/fs.js',
  './js/sync.js',
  './js/tasks.js',
  './js/docview.js',
  './js/syncbg.js',
  './js/appversion.js',
  './js/tophrase.js',
  './js/journals.js',
  './js/formulary.js',
  './js/acts.js',
  './js/actpeople.js',
  './js/actfill.js',
  './js/actpdf.js',
  './js/docxrender.js',
  './js/fgis.js',
  './js/auth.js',
  './js/offline.js',
  './js/views.js',
  './js/app.js'
];

/* ---------- установка ---------- */
self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) {
        return Promise.allSettled(
          SHELL.map(function (u) {
            return c.add(u).catch(function () { /* пропускаем */ });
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
    }).then(function () { return self.clients.claim(); })
  );
});

/* ---------- перехват ---------- */
self.addEventListener('fetch', function (e) {
  var req = e.request;

  // только GET
  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  // API — не кэшируем
  if (url.pathname.indexOf('/api/') === 0) return;

  // JSON-данные — сеть, при сбое кэш
  if (/\.json$/i.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then(function (r) {
          if (r.ok) {
            var copy = r.clone();
            caches.open(CACHE_DATA).then(function (c) {
              c.put(req, copy);
            });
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

  // навигация — сеть, при сбое index.html
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).catch(function () {
        return caches.match('./index.html').then(function (c) {
          return c || caches.match('./');
        });
      })
    );
    return;
  }

  // остальное — кэш, при отсутствии сеть
  e.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) {
        // обновляем в фоне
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
      });
    })
  );
});

/* ---------- фоновое обновление ---------- */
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
});
