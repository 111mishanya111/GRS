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

    localPromise = Promise.all([
      fetch('journals.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; }),
      fetch('formulars.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; })
    ]).then(function (res) {
      var journals = res[0] || [];
      var formulars = res[1] || [];

      localCache = [];

      journals.forEach(function (j, i) {
        localCache.push({
          id: 'local-j' + i,
          kind: j.kind || 'journal',
          system: j.system || '',
          grs: j.grs || '',
          title: j.title || j.name || '',
          file_path: j.file || '',
          storage_path: '',
          local: true,
          sort_order: j.sort || 10,
          extra: !!j.extra,
          // заполненный журнал из «Создано из сайта»
          filled: j.filled || '',
          filledKind: j.filledKind || '',
          filledPath: j.filledPath || j.filled || ''
        });
      });

      formulars.forEach(function (j, i) {
        localCache.push({
          id: 'local-f' + i,
          kind: 'formulary',
          system: j.system || '',
          grs: j.grs || '',
          title: j.title || j.name || '',
          file_path: j.file || '',
          storage_path: '',
          local: true,
          sort_order: 1,
          serials: (function () {
            var sl = j.serials || [];
            if (typeof sl === 'string') sl = sl.split(',').map(function (v) { return v.trim(); });
            return sl.length ? sl.join(', ') : (j.serialsText || '');
          })(),
          devices: j.devices || 0,
          filled: j.filled || '',
          filledPath: j.filled || '',
          filledKind: j.filledKind || (j.filled ? 'form' : ''),
          filledFiles: j.filledFiles || [],
          hidden: !!j.hidden
        });
      });

      return localCache;
    }).catch(function () {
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
      // скрытые (ведутся в общем журнале) не показываем
      if (j.hidden) return false;
      // журнал показывается, если он общий или относится к выбранной ГРС
      return !j.grs || !grs || j.grs === grs;
    }).sort(function (a, b) {
      // формуляры первыми
      if (a.kind !== b.kind) return a.kind === 'formulary' ? -1 : 1;
      return String(a.system).localeCompare(String(b.system), 'ru');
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
      var kindLabel = j.kind === 'formulary' ? 'Формуляр'
        : (j.kind === 'ppz' ? 'ППЗ' : 'Журнал');
      var kindCls = j.kind === 'formulary' ? 'tag-orange'
        : (j.kind === 'ppz' ? 'tag-red' : 'tag-green');

      var hasFile = !!(j.storage_path || j.file_path);
      var fileUrl = j.storage_path
        ? Api.files.url(j.storage_path)
        : (j.file_path || '');

      // просмотр как у формуляра СТГ-1 (HTML), скачивание — DOCX
      var fileCell;

      if (j.kind === 'formulary') {
        fileCell = '<button class="btn btn-xs btn-primary jr-form" ' +
          'data-grs="' + esc(j.grs) + '" data-sys="' + esc(j.system) + '" ' +
          'data-serial="' + esc(j.serials || '') + '" ' +
          'data-path="' + esc(j.filled || '') + '">Открыть</button>';
      } else if (String(j.system || '').toLowerCase()
                   .indexOf('газоанализ') >= 0) {
        // газоанализаторы — как формуляр СТГ-1
        fileCell = '<button class="btn btn-xs btn-primary jr-view" ' +
          'data-grs="' + esc(j.grs) + '" data-kind="gas" ' +
          'data-path="' + esc(j.filled || '') + '">Открыть</button>';
      } else if (j.kind === 'ppz' || j.kind === 'journal') {
        var kindId = j.kind === 'ppz' ? 'ppz'
          : (String(j.system || '').toLowerCase().indexOf('итсо') >= 0
              ? 'itso' : 'ops');

        fileCell = '<button class="btn btn-xs btn-primary jr-view" ' +
          'data-grs="' + esc(j.grs) + '" data-kind="' + kindId + '" ' +
          'data-path="' + esc(j.filled || '') + '">Открыть</button>';
      } else if (hasFile) {
        fileCell = '<a href="' + esc(fileUrl) + '" data-title="' + esc(j.title) +
          '">Открыть</a>';
      } else {
        fileCell = '<span style="color:var(--grey-500)">нет файла</span>';
      }

      // записи ТО, добавленные автоматически
      var autoCount = 0;
      if (j.kind === 'journal' && typeof App !== 'undefined' &&
          App.getJournalRecords) {
        var kindId = String(j.system || '').toLowerCase().indexOf('итсо') >= 0
          ? 'itso' : 'ops';
        autoCount = App.getJournalRecords(kindId).filter(function (r) {
          return r.grs === j.grs;
        }).length;
      }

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

      var titleCell = esc(j.title);
      if (autoCount) {
        titleCell += ' <span class="tag tag-green" style="font-size:10px">' +
          'ТО: ' + autoCount + '</span>';
      }
      if (j.kind === 'formulary' && j.serials) {
        titleCell += '<div style="font-size:10.5px;color:var(--grey-500);' +
          'margin-top:2px">зав. № ' + esc(j.serials) + '</div>';
      }

      html += '<tr data-id="' + esc(j.id) + '">' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td><span class="tag ' + kindCls + '">' + kindLabel + '</span></td>' +
        '<td>' + esc(j.system) + '</td>' +
        '<td>' + titleCell + '</td>' +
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

    // газоанализаторы — DOCX-просмотр документа
    Array.prototype.slice.call(box.querySelectorAll('.jr-filled'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          if (typeof App !== 'undefined' && App.openFilledJournal) {
            App.openFilledJournal(
              b.getAttribute('data-grs'),
              b.getAttribute('data-kind'),
              b.getAttribute('data-sys'),
              b.getAttribute('data-path'));
          }
        });
      });

    // журналы ОПС / ИТСО / ППЗ — просмотр как формуляр
    Array.prototype.slice.call(box.querySelectorAll('.jr-view'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          if (typeof App !== 'undefined' && App.openJournalView) {
            App.openJournalView(
              b.getAttribute('data-grs'),
              b.getAttribute('data-kind'),
              b.getAttribute('data-path'));
          }
        });
      });

    // формуляры — открываем из данных
    Array.prototype.slice.call(box.querySelectorAll('.jr-form')).forEach(function (b) {
      b.addEventListener('click', function () {
        var g = b.getAttribute('data-grs');
        var sys = b.getAttribute('data-sys');
        var path = b.getAttribute('data-path') || '';
        var serial = b.getAttribute('data-serial') || '';
        if (typeof App !== 'undefined' && App.openFormulary) {
          App.openFormulary(g, sys, path, serial);
        }
      });
    });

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
      html += '<table class="report-table to-report"><thead><tr>' +
        '<th style="width:4%">№</th>' +
        '<th style="width:10%">Дата</th>' +
        '<th style="width:11%">ГРС</th>' +
        '<th style="width:13%">Система</th>' +
        '<th style="width:12%">Вид ТО по графику</th>' +
        '<th style="width:26%">Содержание работ</th>' +
        '<th style="width:14%">Заключение о работоспособности</th>' +
        '<th style="width:10%">Кто проводил</th>' +
        '<th style="width:10%">Подпись</th>' +
        '</tr></thead><tbody>';

      rows.forEach(function (r, i) {
        html += '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td>' + esc(r.date) + '</td>' +
          '<td>' + esc(r.grs) + '</td>' +
          '<td>' + esc(r.system) + '</td>' +
          '<td>' + esc(reportKind(r.toKind, r)) + '</td>' +
          '<td>' + esc(r.note || r.works || defaultWorks(r.system)) + '</td>' +
          '<td>' + esc(r.conclusion || 'Система работоспособна') + '</td>' +
          '<td>' + esc(r.who) + '</td>' +
          '<td class="sign-cell"></td>' +
          '</tr>';
      });
      html += '</tbody></table>';
    }

    // подписи внизу
    var who = rows.length ? (rows[0].who || '') : '';
    var oper = rows.length ? (rows[0].operator || '') : '';

    html += '<div class="report-sign">' +
      '<table class="sign-table">' +
      '<tr>' +
      '<td class="sign-label">Провёл работы</td>' +
      '<td class="sign-value">' + esc(who || '____________________') + '</td>' +
      '<td class="sign-line">________________</td>' +
      '</tr>' +
      '<tr>' +
      '<td class="sign-label">Оператор ГРС</td>' +
      '<td class="sign-value">' + esc(oper || '____________________') + '</td>' +
      '<td class="sign-line">________________</td>' +
      '</tr>' +
      '<tr>' +
      '<td class="sign-label">Проверил</td>' +
      '<td class="sign-value">____________________</td>' +
      '<td class="sign-line">________________</td>' +
      '</tr>' +
      '</table>' +
      '<div class="report-date">Дата составления: ' +
      new Date().toLocaleDateString('ru-RU') + '</div>' +
      '</div></div>';

    return html;
  }

  /* вид ТО для отчёта: «Ежемесячное + ТО4, ТО6» */
  function reportKind(toKind, rec) {
    var kinds = [];

    if (toKind) {
      kinds = String(toKind).split(/[,\s]+/).filter(Boolean);
    }

    // не сохранено — считаем по дате и системе
    if (!kinds.length && rec && typeof ToPhrase !== 'undefined' &&
        ToPhrase.toKindFor) {
      var month = 1;
      var m = /^(\d{4})-(\d{2})/.exec(String(rec.date || ''));
      if (m) month = parseInt(m[2], 10);
      var ks = ToPhrase.toKindFor(rec.grs, rec.system, month);
      if (ks && ks.length) kinds = ks;
    }

    if (!kinds.length) return '—';

    if (typeof ToPhrase !== 'undefined' && ToPhrase.labelForReport) {
      return ToPhrase.labelForReport(kinds);
    }
    return kinds.join(', ');
  }

  /* содержание работ по системе */
  function defaultWorks(system) {
    var s = String(system || '').toLowerCase();
    if (s.indexOf('стм') >= 0 || s.indexOf('стг') >= 0 ||
        s.indexOf('огс') >= 0 || s.indexOf('соу') >= 0 ||
        s.indexOf('сгг') >= 0 || s.indexOf('сгоэс') >= 0) {
      return 'Внешний осмотр, проверка работоспособности, ' +
             'контроль срабатывания сигнализации';
    }
    if (s.indexOf('пожар') >= 0 || s.indexOf('итсо') >= 0) {
      return 'Проверка работоспособности шлейфов, ' +
             'контроль срабатывания извещателей';
    }
    return 'Проверка работоспособности системы автоматизации';
  }

  global.Journals = {
    load: load,
    reset: reset,
    table: table,
    bind: bind,
    buildReport: buildReport,
    openXlsxEditor: openXlsxEditor,
    loadLocal: loadLocal
  };
})(window);
