/* ============================================================
   Журналы и формуляры
   • таблица в разделе «Документация»
   • загрузка, замена, удаление
   • онлайн-редактирование XLSX и DOCX без скачивания
   • печать отчётов о ТО
   ============================================================ */
(function (global) {
  'use strict';

  var cache = null;
  var cachePromise = null;

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* Локальные журналы из journals.json (ОПС, ИТСО) —
     лежат в APK и на сайте, работают без интернета */
  var localCache = null;
  var localPromise = null;

  function loadLocal() {
    if (localCache) return Promise.resolve(localCache);
    if (localPromise) return localPromise;

    localPromise = fetch('journals.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (rows) {
        localCache = (rows || []).map(function (j, i) {
          return {
            id: 'local-' + i,
            kind: j.kind || 'journal',
            system: j.system || '',
            grs: j.grs || '',
            title: j.title || j.name || '',
            file_path: j.file || '',
            storage_path: '',
            local: true,
            sort_order: j.sort || 10,
            extra: !!j.extra
          };
        });
        return localCache;
      })
      .catch(function () {
        localCache = [];
        return localCache;
      });

    return localPromise;
  }

  function load(force) {
    if (!force && cache) return Promise.resolve(cache);
    if (!force && cachePromise) return cachePromise;

    cachePromise = Promise.all([
      Api.journals.list().catch(function () { return []; }),
      loadLocal()
    ]).then(function (res) {
      var cloud = res[0] || [];
      var local = res[1] || [];
      cache = local.concat(cloud);
      return cache;
    });

    return cachePromise;
  }

  function reset() {
    cache = null;
    cachePromise = null;
    localCache = null;
    localPromise = null;
  }

  /* ---------- список систем ---------- */
  var SYSTEMS = [
    'СТГ-1',
    'СТМ-10',
    'ОГС ПГП',
    'Пожарная сигнализация',
    'ИТСО',
    'Прочее'
  ];

  /* ---------- таблица журналов ---------- */
  function table(grs, isAdmin) {
    var rows = (cache || []).filter(function (j) {
      // журнал показывается, если он общий или относится к выбранной ГРС
      return !j.grs || !grs || j.grs === grs;
    });

    if (!rows.length) {
      return '<div class="empty">Журналы и формуляры не заведены. ' +
        (isAdmin ? 'Нажмите «Добавить журнал».' : '') + '</div>';
    }

    var html = '<div class="table-wrap"><table class="data">' +
      '<thead><tr><th class="num">№</th><th>Тип</th><th>Система</th>' +
      '<th>Название</th><th>ГРС</th><th>Файл</th>' +
      (isAdmin ? '<th>Действия</th>' : '') +
      '</tr></thead><tbody>';

    rows.forEach(function (j, i) {
      var kindLabel = j.kind === 'formulary' ? 'Формуляр' : 'Журнал';
      var kindCls = j.kind === 'formulary' ? 'tag-orange' : 'tag-green';

      var hasFile = !!(j.storage_path || j.file_path);
      var fileUrl = j.storage_path
        ? Api.files.url(j.storage_path)
        : (j.file_path || '');

      var fileCell = hasFile
        ? '<a href="' + esc(fileUrl) + '" data-title="' + esc(j.title) +
          '">Открыть</a>'
        : '<span style="color:var(--grey-500)">нет файла</span>';

      var actions = '';
      if (isAdmin && !j.local) {
        actions = '<td class="doc-actions">' +
          (hasFile
            ? '<button class="btn btn-xs btn-primary jr-edit" data-id="' + esc(j.id) + '">Редактировать</button> '
            : '') +
          '<button class="btn btn-xs btn-ghost jr-upload" data-id="' + esc(j.id) + '">' +
          (hasFile ? 'Заменить' : 'Загрузить') + '</button> ' +
          (hasFile
            ? '<button class="btn btn-xs btn-ghost jr-del" data-id="' + esc(j.id) + '">Удалить</button>'
            : '') +
          '</td>';
      } else if (isAdmin && j.local) {
        actions = '<td class="doc-actions">' +
          '<span style="font-size:10.5px;color:var(--grey-400)">из базы</span>' +
          '</td>';
      }

      html += '<tr data-id="' + esc(j.id) + '">' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td><span class="tag ' + kindCls + '">' + kindLabel + '</span></td>' +
        '<td>' + esc(j.system) + '</td>' +
        '<td>' + esc(j.title) + '</td>' +
        '<td>' + esc(j.grs || 'все ГРС') + '</td>' +
        '<td>' + fileCell + '</td>' +
        actions +
        '</tr>';
    });

    html += '</tbody></table></div>';
    return html;
  }

  /* ---------- обработчики ---------- */
  function bind(box, grs, onChange) {
    if (!box) return;

    Array.prototype.slice.call(box.querySelectorAll('.jr-upload')).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-id');
        var j = (cache || []).filter(function (x) { return x.id === id; })[0];
        if (!j) return;
        App.openJournalUpload(j, onChange);
      });
    });

    Array.prototype.slice.call(box.querySelectorAll('.jr-edit')).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-id');
        var j = (cache || []).filter(function (x) { return x.id === id; })[0];
        if (!j) return;
        App.openJournalEditor(j, onChange);
      });
    });

    Array.prototype.slice.call(box.querySelectorAll('.jr-del')).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-id');
        var j = (cache || []).filter(function (x) { return x.id === id; })[0];
        if (!j) return;
        if (!confirm('Удалить файл журнала?\n\n' + j.title +
                     '\n\nЗапись останется, файл можно загрузить снова.')) return;

        b.disabled = true;
        b.textContent = '…';

        var chain = Promise.resolve();
        if (j.storage_path) {
          chain = chain.then(function () {
            return Api.files.remove(j.storage_path).catch(function () {});
          });
        }
        chain.then(function () {
          return Api.journals.update(j.id, {
            storage_path: '', file_path: '', size_bytes: 0, mime: ''
          });
        }).then(function () {
          App.toast('Файл удалён', 'success');
          reset();
          if (typeof onChange === 'function') onChange();
        }).catch(function (e) {
          b.disabled = false;
          b.textContent = 'Удалить';
          App.toast('Ошибка: ' + e.message, 'error');
        });
      });
    });

    var addBtn = document.getElementById('jrAddBtn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        App.openJournalUpload(null, onChange, grs);
      });
    }
  }

  /* ---------- онлайн-редактор XLSX ---------- */
  /* Читает файл из Storage, открывает таблицу, сохраняет обратно */
  function openXlsxEditor(journal, onSaved) {
    if (typeof XLSX === 'undefined') {
      return Promise.reject(new Error('Библиотека для Excel не загружена'));
    }

    var url = Api.files.url(journal.storage_path);

    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('файл не найден в облаке (HTTP ' + r.status + ')');
      return r.arrayBuffer();
    }).then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array', cellStyles: true });
      return wb;
    });
  }

  /* ---------- печать отчёта о ТО ---------- */
  function buildReport(opts) {
    opts = opts || {};
    var grs = opts.grs || '';
    var system = opts.system || '';
    var records = opts.records || [];
    var title = opts.title || 'Отчёт о техническом обслуживании';

    var rows = records.filter(function (r) {
      if (grs && r.grs !== grs) return false;
      if (system && r.system !== system) return false;
      return true;
    });

    var html = '<div class="report">' +
      '<div class="report-head">' +
      '<div class="report-org">Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»</div>' +
      '<h1>' + esc(title) + '</h1>' +
      '<div class="report-sub">' +
      (grs ? 'ГРС: ' + esc(grs) : 'Все ГРС') +
      (system ? ' · Система: ' + esc(system) : '') +
      ' · записей: ' + rows.length +
      '</div></div>';

    if (!rows.length) {
      html += '<div class="empty">Записей за период нет</div>';
    } else {
      html += '<table class="report-table"><thead><tr>' +
        '<th>№</th><th>Дата</th><th>ГРС</th><th>Система</th>' +
        '<th>Кто провёл</th><th>Оператор</th><th>Примечание</th>' +
        '</tr></thead><tbody>';
      rows.forEach(function (r, i) {
        html += '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td>' + esc(r.date) + '</td>' +
          '<td>' + esc(r.grs) + '</td>' +
          '<td>' + esc(r.system) + '</td>' +
          '<td>' + esc(r.who) + '</td>' +
          '<td>' + esc(r.operator) + '</td>' +
          '<td>' + esc(r.note) + '</td>' +
          '</tr>';
      });
      html += '</tbody></table>';
    }

    html += '<div class="report-sign">' +
      '<div class="report-sign-item">Провёл: ____________________ / ________________</div>' +
      '<div class="report-sign-item">Проверил: __________________ / ________________</div>' +
      '<div class="report-date">Дата составления: ' +
      new Date().toLocaleDateString('ru-RU') + '</div>' +
      '</div></div>';

    return html;
  }

  global.Journals = {
    SYSTEMS: SYSTEMS,
    load: load,
    reset: reset,
    table: table,
    bind: bind,
    buildReport: buildReport,
    openXlsxEditor: openXlsxEditor
  };
})(window);
