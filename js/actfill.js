/* ============================================================
   Заполнение актов проверки по ИНДИВИДУАЛЬНЫМ шаблонам.

   • У каждой ГРС и системы свой шаблон (своя форма акта)
   • Индекс шаблонов: act_templates.json
   • В шаблоне метки вида {{GRS}}
   • Замена прямо в document.xml — форматирование сохраняется
   ============================================================ */
(function (global) {
  'use strict';

  var MONTHS_NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
                    'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

  var indexCache = null;
  var indexPromise = null;

  /* ---------- индекс шаблонов ---------- */
  function loadIndex() {
    if (indexCache) return Promise.resolve(indexCache);
    if (indexPromise) return indexPromise;

    indexPromise = fetch('act_templates.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('act_templates.json: HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        indexCache = data || {};
        return indexCache;
      })
      .catch(function () {
        indexCache = {};
        return indexCache;
      });

    return indexPromise;
  }

  function keyOf(grs, system) {
    return grs + '|' + system;
  }

  /* ---------- шаблон для ГРС + системы ---------- */
  function templateFor(grs, system) {
    if (!indexCache) return null;
    var rec = indexCache[keyOf(grs, system)];
    return rec ? rec.file : null;
  }

  /* ---------- есть ли акт для этой ГРС+системы ---------- */
  function hasTemplate(grs, system) {
    return !!templateFor(grs, system);
  }

  /* ---------- список систем, у которых есть акт ---------- */
  function systemsFor(grs) {
    if (!indexCache) return [];
    var out = [];
    Object.keys(indexCache).forEach(function (k) {
      var parts = k.split('|');
      if (parts[0] === grs) out.push(parts[1]);
    });
    return out;
  }

  /* ---------- список ГРС, у которых есть акты ---------- */
  function grsList() {
    if (!indexCache) return [];
    var seen = {};
    Object.keys(indexCache).forEach(function (k) {
      seen[k.split('|')[0]] = 1;
    });
    return Object.keys(seen).sort(function (a, b) {
      return a.localeCompare(b, 'ru');
    });
  }

  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* ---------- значения ---------- */
  function buildValues(opts) {
    var m = opts.month;
    var y = opts.year;
    var day = opts.day || '____';
    var monthName = MONTHS_NOM[m - 1];
    var yearShort = String(y).slice(2);

    return {
      '{{MONTH_NUM}}': String(m),
      '{{GRS}}': opts.grs || '',
      '{{OBJECT}}': opts.object || '',
      '{{INV}}': opts.inv || '',
      '{{DATE_ACT}}': '«' + day + '» ' + monthName + ' 20' + yearShort + ' г.',
      '{{RESP}}': opts.resp || '',
      '{{WORKER}}': opts.worker || '',
      '{{OPERATOR}}': opts.operator || '',
      '{{PROTO_NUM}}': String(m),
      '{{PROTO_DATE}}': day + '.' + String(m).padStart(2, '0') + '.' + y,
      '{{DATE_WORK}}': day + '.' + String(m).padStart(2, '0') + '.' + y,
      '{{TIME_END}}': opts.timeEnd || '',
      '{{REMARKS}}': opts.remarks || 'Нет замечаний',
      '{{RESP_FIO}}': opts.respFio || '',
      '{{WORKER_FIO}}': opts.workerFio || '',
      '{{OPERATOR_FIO}}': opts.operatorFio || ''
    };
  }

  /* ---------- заполнение ---------- */
  function fill(templateUrl, opts) {
    if (typeof fflate === 'undefined') {
      return Promise.reject(new Error('Библиотека ZIP не загружена'));
    }

    // индекс может быть ещё не загружен — подгружаем
    if (!indexCache) {
      return loadIndex().then(function () {
        var url = templateUrl;
        if (!url && opts && opts.grs && opts.system) {
          url = templateFor(opts.grs, opts.system);
        }
        if (!url) {
          throw new Error('нет акта для ' + (opts && opts.grs) + ' / ' +
                          (opts && opts.system));
        }
        return fill(url, opts);
      });
    }

    if (!templateUrl) {
      return Promise.reject(new Error('шаблон не найден'));
    }

    var values = buildValues(opts);

    return fetch(templateUrl, { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('шаблон не найден: HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) {
        return new Promise(function (resolve, reject) {
          fflate.unzip(new Uint8Array(buf), function (err, files) {
            if (err) return reject(new Error('распаковка: ' + err.message));

            var docXml = files['word/document.xml'];
            if (!docXml) return reject(new Error('в шаблоне нет document.xml'));

            var text = new TextDecoder('utf-8').decode(docXml);

            Object.keys(values).forEach(function (ph) {
              text = text.split(ph).join(escXml(values[ph]));
            });

            // в индивидуальных формах часть полей может отсутствовать —
            // просто убираем оставшиеся метки
            text = text.replace(/\{\{[A-Z_]+\}\}/g, '');

            files['word/document.xml'] = new TextEncoder().encode(text);

            fflate.zip(files, { level: 6 }, function (e2, zipped) {
              if (e2) return reject(new Error('упаковка: ' + e2.message));
              resolve(new Blob([zipped], {
                type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              }));
            });
          });
        });
      });
  }

  /* ---------- имя файла ---------- */
  function fileName(opts) {
    var m = MONTHS_NOM[opts.month - 1];
    // с заглавной — как в папках «Создано из сайта»
    m = m.charAt(0).toUpperCase() + m.slice(1);
    var base = 'Акт ' + opts.systemShort + ' ' + opts.grs + ' ' +
               opts.year + ' ' + m;
    return base.replace(/[<>:"/\\|?*]/g, '') + '.docx';
  }

  global.ActFill = {
    MONTHS: MONTHS_NOM,
    loadIndex: loadIndex,
    templateFor: templateFor,
    hasTemplate: hasTemplate,
    systemsFor: systemsFor,
    grsList: grsList,
    fill: fill,
    fileName: fileName,
    buildValues: buildValues,
    keyOf: keyOf
  };
})(window);
