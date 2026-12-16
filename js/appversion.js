/* ============================================================
   Проверка обновлений приложения
   • Сравнивает локальную версию с version.json на сайте
   • Показывает карточку версии на главной
   • Кнопка «Проверить обновление»
   ============================================================ */
(function (global) {
  'use strict';

  var VERSION_URL = 'https://111mishanya111.github.io/GRS/version.json';
  var KEY_CHECKED = 'grs_update_checked';

  var checking = false;

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function local() {
    return global.APP_VERSION || { code: 0, name: '?', date: '', notes: '' };
  }

  /* ---------- проверка обновления ---------- */
  function check() {
    if (checking) return Promise.resolve(null);
    checking = true;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      checking = false;
      return Promise.resolve({ status: 'offline' });
    }

    return fetch(VERSION_URL, { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (remote) {
        checking = false;
        try {
          localStorage.setItem(KEY_CHECKED, new Date().toISOString());
        } catch (e) {}

        var cur = local();
        var result = {
          status: 'ok',
          remote: remote,
          local: cur,
          newer: (remote.code || 0) > (cur.code || 0)
        };
        return result;
      })
      .catch(function (e) {
        checking = false;
        return { status: 'error', message: e.message };
      });
  }

  /* ---------- карточка версии ---------- */
  function cardHtml() {
    var v = local();
    var isApp = global.Capacitor && global.Capacitor.isNativePlatform &&
                global.Capacitor.isNativePlatform();

    return '<div class="ver-card">' +
      '<div class="ver-left">' +
        '<div class="ver-title">Версия приложения</div>' +
        '<div class="ver-num">' + esc(v.name) + ' <span class="ver-code">(' +
        esc(v.code) + ')</span></div>' +
        '<div class="ver-date">от ' + esc(fmtDate(v.date)) + '</div>' +
      '</div>' +
      '<div class="ver-right">' +
        '<button class="ver-btn" id="verCheck">Проверить обновление</button>' +
        // в приложении скачивать нечего — только на сайте
        (isApp ? '' :
          '<a class="ver-btn ver-download" href="download.html">' +
          'Скачать приложение</a>') +
      '</div>' +
      '</div>' +
      '<div id="verResult" class="ver-result"></div>';
  }

  function fmtDate(s) {
    if (!s) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) return s;
    return m[3] + '.' + m[2] + '.' + m[1];
  }

  /* ---------- привязка кнопки ---------- */
  function bind(root) {
    if (!root) return;
    var btn = root.querySelector('#verCheck');
    if (!btn) return;

    btn.addEventListener('click', function () {
      var box = root.querySelector('#verResult');
      btn.disabled = true;
      btn.textContent = 'Проверяю…';
      if (box) box.innerHTML = '<div class="ver-hint">Связываюсь с сайтом…</div>';

      check().then(function (res) {
        btn.disabled = false;
        btn.textContent = 'Проверить обновление';

        if (!box) return;

        if (!res || res.status === 'offline') {
          box.innerHTML = '<div class="ver-msg ver-off">Нет интернета — ' +
            'проверка недоступна</div>';
          return;
        }

        if (res.status === 'error') {
          box.innerHTML = '<div class="ver-msg ver-err">Не удалось проверить: ' +
            esc(res.message) + '</div>';
          return;
        }

        if (res.newer) {
          var rel = res.remote.release || '';
          var dl = res.remote.download || '';
          var hasChunks = (res.remote.chunks || []).length > 0;

          box.innerHTML =
            '<div class="ver-msg ver-new">' +
            '<strong>Доступна версия ' + esc(res.remote.name) + '</strong>' +
            (res.remote.notes ? '<div class="ver-notes">' +
              esc(res.remote.notes) + '</div>' : '') +
            '<div class="ver-actions">' +
            '<button class="ver-dl" id="verDownload">' +
            'Скачать обновление</button>' +
            '</div>' +
            '<div id="verDlInfo" class="ver-notes" style="margin-top:8px"></div>' +
            '</div>';

          var dlBtn = document.getElementById('verDownload');
          if (dlBtn) {
            dlBtn.addEventListener('click', function () {
              var info = document.getElementById('verDlInfo');

              var isApp = global.Capacitor &&
                          global.Capacitor.isNativePlatform &&
                          global.Capacitor.isNativePlatform();

              var url = dl || rel;
              if (!url && hasChunks) url = res.remote.chunks[0];

              if (!url) {
                if (info) info.textContent = 'Ссылка на обновление не найдена';
                return;
              }

              function showHint() {
                if (!info) return;
                info.innerHTML =
                  'Откройте ссылку в браузере телефона и скачайте APK:<br>' +
                  '<span style="font-size:11px;word-break:break-all;' +
                  'color:#004C97">' + esc(url) + '</span><br>' +
                  'Установите поверх старой версии — настройки сохранятся.';
              }

              if (!isApp) {
                window.open(url, '_blank', 'noopener');
                showHint();
                return;
              }

              // в приложении — через системное «Поделиться»
              var P = global.Capacitor && global.Capacitor.Plugins;

              if (P && P.Browser && P.Browser.open) {
                P.Browser.open({ url: url }).catch(function () { showHint(); });
                showHint();
                return;
              }

              if (P && P.Share && P.Share.share) {
                P.Share.share({
                  title: 'Обновление База ЛПУМГ ' + res.remote.name,
                  text: 'Скачайте и установите APK поверх старой версии',
                  url: url,
                  dialogTitle: 'Скачать обновление'
                }).then(function () {
                  showHint();
                }).catch(function () { showHint(); });
                return;
              }

              // последний вариант — показать ссылку
              showHint();
            });
          }
        } else {
          box.innerHTML = '<div class="ver-msg ver-ok">У вас актуальная версия ' +
            esc(res.local.name) + '</div>';
        }
      });
    });
  }

  /* ============================================================
     АВТООБНОВЛЕНИЕ В ФОНЕ
     ============================================================ */
  var AUTO_KEY = 'grs_auto_update';       // последняя автоустановка
  var CHECK_MS = 6 * 60 * 60 * 1000;      // раз в 6 часов

  function isApp() {
    return !!(global.Capacitor && global.Capacitor.isNativePlatform &&
              global.Capacitor.isNativePlatform());
  }

  /* скачать APK и передать установщику */
  function downloadAndInstall(url, name) {
    return new Promise(function (resolve, reject) {
      if (!url) return reject(new Error('нет ссылки'));

      var P = (global.Capacitor && global.Capacitor.Plugins) || {};

      // 1. системный браузер — скачает и предложит установить
      if (P.Browser && P.Browser.open) {
        return P.Browser.open({ url: url })
          .then(function () { resolve('browser'); })
          .catch(function () { reject(new Error('браузер')); });
      }

      // 2. «Поделиться» — файл уйдёт в загрузки
      if (P.Share && P.Share.share) {
        return P.Share.share({
          title: 'Обновление База ЛПУМГ',
          text: 'Скачайте APK и установите поверх старой версии',
          url: url
        }).then(function () { resolve('share'); })
          .catch(function () { reject(new Error('отмена')); });
      }

      // 3. запасной путь — открыть ссылку
      try {
        global.open(url, '_blank', 'noopener');
        resolve('window');
      } catch (e) {
        reject(e);
      }
    });
  }

  /* тихая проверка + автоустановка */
  function autoCheck(opts) {
    opts = opts || {};
    if (!isApp()) return Promise.resolve(null);

    return check().then(function (res) {
      if (!res || !res.newer) return res;

      var ver = String(res.remote && res.remote.name || '');
      var last = '';

      try { last = localStorage.getItem(AUTO_KEY) || ''; } catch (e) {}

      // эту версию уже предлагали
      if (last === ver && !opts.force) return res;

      var url = (res.remote && (res.remote.download || res.remote.release)) || '';
      if (!url && res.remote && (res.remote.chunks || []).length) {
        url = res.remote.chunks[0];
      }

      if (!url) return res;

      try { localStorage.setItem(AUTO_KEY, ver); } catch (e) {}

      if (global.App && App.toast) {
        App.toast('Скачиваю обновление ' + ver, 'success');
      }

      downloadAndInstall(url, ver).catch(function () {
        // не смогли автоматически — покажем кнопку в «Безопасности»
        if (global.App && App.toast) {
          App.toast('Обновление ' + ver + ' — откройте «Безопасность»',
                    'error');
        }
      });

      return res;
    }).catch(function () { return null; });
  }

  /* запуск фоновой проверки */
  function startAuto() {
    if (!isApp()) return;

    // первая проверка через 10 секунд после старта
    setTimeout(function () { autoCheck(); }, 10000);

    // далее каждые 6 часов
    setInterval(function () { autoCheck(); }, CHECK_MS);

    // при возврате в приложение
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) autoCheck();
    });
  }

  global.AppVersion = {
    local: local,
    check: check,
    cardHtml: cardHtml,
    bind: bind,
    autoCheck: autoCheck,
    startAuto: startAuto,
    downloadAndInstall: downloadAndInstall
  };
})(window);
