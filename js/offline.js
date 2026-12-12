/* ============================================================
   АВТОНОМНАЯ РАБОТА
   • Офлайн-кэш данных (data.json, journals.json и др.)
   • Очередь отправки: если сеть недоступна — сохраняем локально
   • Вкладка «Данные на отправку» на главной
   ============================================================ */
(function (global) {
  'use strict';

  var KEY_QUEUE = 'grs_outbox';
  var KEY_CACHE = 'grs_data_cache';
  var KEY_CACHE_TS = 'grs_data_cache_ts';

  /* ---------------- офлайн-кэш ---------------- */

  function cacheGet(name) {
    try {
      var raw = localStorage.getItem(KEY_CACHE);
      if (!raw) return null;
      var all = JSON.parse(raw);
      return all[name] || null;
    } catch (e) {
      return null;
    }
  }

  function cacheSet(name, data) {
    try {
      var raw = localStorage.getItem(KEY_CACHE);
      var all = raw ? JSON.parse(raw) : {};
      all[name] = data;
      localStorage.setItem(KEY_CACHE, JSON.stringify(all));
      localStorage.setItem(KEY_CACHE_TS, new Date().toISOString());
    } catch (e) {
      // переполнение — чистим кэш
      try { localStorage.removeItem(KEY_CACHE); } catch (e2) {}
    }
  }

  function cacheDate() {
    try {
      var v = localStorage.getItem(KEY_CACHE_TS);
      return v ? new Date(v) : null;
    } catch (e) {
      return null;
    }
  }

  /* загрузка JSON с кэшированием */
  function loadJSON(url, cacheName) {
    var name = cacheName || url;

    return fetch(url, { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        cacheSet(name, data);
        return data;
      })
      .catch(function () {
        // нет сети — берём из кэша
        var cached = cacheGet(name);
        if (cached) return cached;
        throw new Error('нет данных и нет сети');
      });
  }

  /* ---------------- очередь отправки ---------------- */

  function readQueue() {
    try {
      var raw = localStorage.getItem(KEY_QUEUE);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function writeQueue(list) {
    try {
      localStorage.setItem(KEY_QUEUE, JSON.stringify(list));
    } catch (e) {}
  }

  function uid() {
    return 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* поставить в очередь */
  function enqueue(item) {
    var list = readQueue();
    list.unshift({
      id: uid(),
      type: item.type || 'note',
      title: item.title || 'Запись',
      payload: item.payload || {},
      url: item.url || '',
      method: item.method || 'POST',
      tries: 0,
      created: new Date().toISOString(),
      error: ''
    });
    writeQueue(list);
    notify();
    return list.length;
  }

  function remove(id) {
    var list = readQueue().filter(function (x) { return x.id !== id; });
    writeQueue(list);
    notify();
    return list.length;
  }

  function clear() {
    writeQueue([]);
    notify();
  }

  function count() {
    return readQueue().length;
  }

  /* ---------------- отправка ---------------- */

  function sendOne(item) {
    if (item.url) {
      return fetch(item.url, {
        method: item.method || 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.payload || {})
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json().catch(function () { return {}; });
      });
    }

    // отправка в Supabase через Api
    if (item.type === 'note' && global.Api && Api.notes) {
      return Api.notes.add(item.payload);
    }
    if (item.type === 'to' && global.Api && Api.to) {
      return Api.to.add(item.payload);
    }
    return Promise.reject(new Error('неизвестный тип'));
  }

  /* отправить всё, что в очереди */
  function flush() {
    var list = readQueue();
    if (!list.length) return Promise.resolve({ sent: 0, left: 0 });

    var sent = 0;
    var chain = Promise.resolve();

    list.forEach(function (item) {
      chain = chain.then(function () {
        return sendOne(item)
          .then(function () {
            sent++;
            remove(item.id);
          })
          .catch(function (e) {
            var cur = readQueue();
            cur.forEach(function (x) {
              if (x.id === item.id) {
                x.tries = (x.tries || 0) + 1;
                x.error = e.message || 'ошибка';
              }
            });
            writeQueue(cur);
          });
      });
    });

    return chain.then(function () {
      return { sent: sent, left: count() };
    });
  }

  /* ---------------- уведомления ---------------- */

  var listeners = [];

  function onChange(fn) {
    listeners.push(fn);
  }

  function notify() {
    var n = count();
    listeners.forEach(function (fn) {
      try { fn(n); } catch (e) {}
    });

    // обновляем значок в меню
    if (global.App && global.App.renderNav && global.Auth &&
        global.Auth.current && global.Auth.current()) {
      try { global.App.renderNav(); } catch (e) {}
    }
  }

  /* ---------------- онлайн-статус ---------------- */

  function isOnline() {
    return navigator.onLine !== false;
  }

  /* ---------------- экспорт ---------------- */

  global.Offline = {
    // кэш
    get: cacheGet,
    set: cacheSet,
    date: cacheDate,
    loadJSON: loadJSON,

    // очередь
    enqueue: enqueue,
    remove: remove,
    clear: clear,
    count: count,
    list: readQueue,
    flush: flush,
    onChange: onChange,
    notify: notify,
    isOnline: isOnline,
    syncSW: syncSW
  };

  /* ---------------- авто-отправка ---------------- */

  /* ---------------- service worker ---------------- */

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(function (reg) {
        if (reg.active) reg.active.postMessage('sync');
        // проверяем обновление SW
        reg.update().catch(function () {});
      })
      .catch(function () {});

    // новая версия SW активировалась — перезагружаем страницу один раз
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data === 'sw-updated') {
        var key = 'grs_sw_reloaded';
        var last = 0;
        try { last = parseInt(localStorage.getItem(key) || '0', 10); } catch (err) {}
        if (Date.now() - last > 10000) {
          try { localStorage.setItem(key, String(Date.now())); } catch (err) {}
          location.reload();
        }
      }
    });
  }

  global.addEventListener('load', registerSW);

  setTimeout(function () { if (isOnline()) syncSW(); }, 8000);

  /* фоновое обновление данных в SW */
  function syncSW() {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return;
    navigator.serviceWorker.controller.postMessage('sync');
  }

  global.addEventListener('online', function () {
    flush().then(function (r) {
      if (r.sent > 0 && global.App && App.toast) {
        App.toast('Отправлено записей: ' + r.sent, 'success');
      }
    });
  });

  // пробуем отправлять каждые 2 минуты
  setInterval(function () {
    if (isOnline() && count() > 0) {
      flush();
    }
  }, 2 * 60 * 1000);

})(window);
