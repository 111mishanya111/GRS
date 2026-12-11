/* ============================================================
   Фоновая синхронизация
   • Проверяет наличие интернета
   • При появлении связи подтягивает свежие данные с сервера
   • Работает по таймеру и при возврате сети
   • Хранит дату/время последней успешной синхронизации
   ============================================================ */
(function (global) {
  'use strict';

  var KEY_LAST = 'grs_last_sync';
  var KEY_STATE = 'grs_sync_state';

  var INTERVAL_MS = 5 * 60 * 1000;   // каждые 5 минут
  var RETRY_MS = 60 * 1000;          // повтор через минуту при ошибке

  var running = false;
  var timer = null;
  var listeners = [];

  function now() {
    return new Date();
  }

  function fmt(d) {
    if (!d) return '';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() +
           ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  /* ---------- состояние ---------- */
  function getLast() {
    try {
      var v = localStorage.getItem(KEY_LAST);
      return v ? new Date(v) : null;
    } catch (e) {
      return null;
    }
  }

  function setLast(d) {
    try {
      localStorage.setItem(KEY_LAST, d.toISOString());
    } catch (e) {}
  }

  function getState() {
    try {
      var raw = localStorage.getItem(KEY_STATE);
      return raw ? JSON.parse(raw) : { status: 'idle', message: '', at: null };
    } catch (e) {
      return { status: 'idle', message: '', at: null };
    }
  }

  function setState(st) {
    try {
      localStorage.setItem(KEY_STATE, JSON.stringify(st));
    } catch (e) {}
    listeners.forEach(function (fn) {
      try { fn(st, getLast()); } catch (e) {}
    });
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (x) { return x !== fn; });
    };
  }

  /* ---------- проверка сети ---------- */
  function isOnline() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return true;
  }

  /* ---------- сама синхронизация ---------- */
  function syncAll(silent) {
    if (running) return Promise.resolve(getState());

    if (!isOnline()) {
      setState({
        status: 'offline',
        message: 'Нет интернета — работаем с данными устройства',
        at: now().toISOString()
      });
      return Promise.resolve(getState());
    }

    if (typeof Api === 'undefined' || !Api.configured || !Api.configured()) {
      setState({
        status: 'noconfig',
        message: 'Сервер не настроен',
        at: now().toISOString()
      });
      return Promise.resolve(getState());
    }

    running = true;
    setState({
      status: 'running',
      message: 'Синхронизация…',
      at: now().toISOString()
    });

    var result = {
      devices: 0, notes: 0, to: 0, bindings: 0,
      journals: 0, documents: 0, fgis: 0
    };

    var tasks = [];

    // приборы (правки из Supabase)
    tasks.push(
      Api.devices.list().then(function (rows) {
        if (rows && rows.length && global.DataLoader && DataLoader.mergeDevices) {
          DataLoader.mergeDevices(rows);
          result.devices = rows.length;
        }
      }).catch(function () {})
    );

    // замечания
    tasks.push(
      Api.notes.list().then(function (rows) {
        result.notes = (rows || []).length;
      }).catch(function () {})
    );

    // записи ТО
    tasks.push(
      Api.to.list().then(function (rows) {
        result.to = (rows || []).length;
      }).catch(function () {})
    );

    // привязки
    tasks.push(
      Api.bindings.list().then(function (rows) {
        result.bindings = (rows || []).length;
      }).catch(function () {})
    );

    // журналы
    tasks.push(
      Api.journals.list().then(function (rows) {
        result.journals = (rows || []).length;
        if (global.Journals && Journals.reset) Journals.reset();
      }).catch(function () {})
    );

    // документы (манифест)
    if (typeof DocSync !== 'undefined' && DocSync.documents) {
      tasks.push(
        DocSync.documents.list().then(function (rows) {
          result.documents = (rows || []).length;
        }).catch(function () {})
      );
    }

    // индекс ФГИС
    tasks.push(
      Api.fgis.listRecords().then(function (rows) {
        result.fgis = (rows || []).length;
      }).catch(function () {})
    );

    return Promise.all(tasks).then(function () {
      running = false;
      var d = now();
      setLast(d);

      var total = result.devices + result.notes + result.to +
                  result.bindings + result.journals + result.documents + result.fgis;

      setState({
        status: 'ok',
        message: 'Синхронизация с сайтом выполнена успешно',
        at: d.toISOString(),
        detail: result,
        total: total
      });

      // перерисовываем страницу, сохраняя выбор пользователя
      if (typeof App !== 'undefined' && App.currentTab) {
        var modal = document.getElementById('modal');
        var modalOpen = modal && !modal.classList.contains('hidden');

        // если пользователь что-то выбрал — не трогаем страницу,
        // иначе сбросится выбор ГРС
        var hasSelection = !!(document.getElementById('docsGrs') &&
                             document.getElementById('docsGrs').value) ||
                          !!(document.getElementById('siGrs') &&
                             document.getElementById('siGrs').value) ||
                          !!(document.getElementById('povGrs') &&
                             document.getElementById('povGrs').value) ||
                          !!(document.getElementById('journalGrs') &&
                             document.getElementById('journalGrs').value);

        var tabs = ['poverka', 'notes', 'tojournal', 'si', 'docs'];
        if (!modalOpen && !hasSelection && tabs.indexOf(App.currentTab) >= 0) {
          try { App.render(); } catch (e) {}
        }
      }

      schedule(INTERVAL_MS);
      return getState();

    }).catch(function (e) {
      running = false;
      setState({
        status: 'error',
        message: 'Ошибка синхронизации: ' + (e && e.message ? e.message : e),
        at: now().toISOString()
      });
      schedule(RETRY_MS);
      return getState();
    });
  }

  /* ---------- планировщик ---------- */
  function schedule(ms) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () {
      if (isOnline()) syncAll(true);
      else schedule(RETRY_MS);
    }, ms);
  }

  function start() {
    // при возврате сети — сразу синхронизация
    global.addEventListener('online', function () {
      syncAll(true);
    });

    global.addEventListener('offline', function () {
      setState({
        status: 'offline',
        message: 'Нет интернета — работаем с данными устройства',
        at: now().toISOString()
      });
    });

    // первый запуск через 3 секунды после загрузки
    setTimeout(function () {
      syncAll(true);
    }, 3000);

    schedule(INTERVAL_MS);
  }

  /* ---------- HTML-блок статуса для главной ---------- */
  function statusHtml() {
    var st = getState();
    var last = getLast();

    var cls, icon, title, sub;

    if (st.status === 'ok') {
      cls = 'sync-ok';
      icon = '✓';
      title = 'Синхронизация с сайтом выполнена успешно';
      sub = fmt(last);
    } else if (st.status === 'running') {
      cls = 'sync-run';
      icon = '↻';
      title = 'Синхронизация…';
      sub = 'подождите';
    } else if (st.status === 'offline') {
      cls = 'sync-off';
      icon = '!';
      title = 'Нет интернета';
      sub = last ? 'Последняя синхронизация: ' + fmt(last) : 'Данные с устройства';
    } else if (st.status === 'error') {
      cls = 'sync-err';
      icon = '✕';
      title = 'Ошибка синхронизации';
      sub = (st.message || '') + (last ? ' · ' + fmt(last) : '');
    } else if (st.status === 'noconfig') {
      cls = 'sync-off';
      icon = '—';
      title = 'Сервер не настроен';
      sub = 'Работаем с данными устройства';
    } else {
      cls = 'sync-idle';
      icon = '…';
      title = last ? 'Последняя синхронизация' : 'Синхронизация ещё не выполнялась';
      sub = last ? fmt(last) : 'нажмите «Обновить»';
    }

    var detail = '';
    if (st.status === 'ok' && st.detail) {
      var d = st.detail;
      var parts = [];
      if (d.devices) parts.push('приборы ' + d.devices);
      if (d.notes) parts.push('замечания ' + d.notes);
      if (d.to) parts.push('ТО ' + d.to);
      if (d.journals) parts.push('журналы ' + d.journals);
      if (d.documents) parts.push('документы ' + d.documents);
      if (d.fgis) parts.push('ФГИС ' + d.fgis);
      if (parts.length) detail = parts.join(' · ');
    }

    return '<div class="sync-card ' + cls + '">' +
      '<div class="sync-icon">' + icon + '</div>' +
      '<div class="sync-body">' +
        '<div class="sync-title">' + esc(title) + '</div>' +
        '<div class="sync-sub">' + esc(sub) + '</div>' +
        (detail ? '<div class="sync-detail">' + esc(detail) + '</div>' : '') +
      '</div>' +
      '<button class="sync-btn" id="syncNow" title="Обновить сейчас">' +
      'Обновить</button>' +
      '</div>';
  }

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bindButtons(root) {
    if (!root) return;
    var btn = root.querySelector('#syncNow');
    if (btn) {
      btn.addEventListener('click', function () {
        btn.disabled = true;
        btn.textContent = '…';
        syncAll(false).then(function () {
          btn.disabled = false;
          btn.textContent = 'Обновить';
          var box = root.querySelector('.sync-card');
          if (box) {
            var wrap = document.createElement('div');
            wrap.innerHTML = statusHtml();
            box.parentNode.replaceChild(wrap.firstChild, box);
            bindButtons(root);
          }
        });
      });
    }
  }

  global.SyncBG = {
    start: start,
    sync: syncAll,
    isOnline: isOnline,
    getLast: getLast,
    fmt: fmt,
    getState: getState,
    onChange: onChange,
    statusHtml: statusHtml,
    bindButtons: bindButtons
  };
})(window);
