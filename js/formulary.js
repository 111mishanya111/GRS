/* ============================================================
   Формуляры по ГРС — формируются из данных
   • Приборы берутся из реестра поверки
   • Записи ТО — из журнала ТО
   • Убранная запись ТО исчезает и из формуляра
   ============================================================ */
(function (global) {
  'use strict';

  var MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
                'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- приборы системы на ГРС ---------- */
  function devicesOf(grs, system) {
    var map = {
      'СТМ-10': ['СТМ10', 'СТМ-10'],
      'СТГ-1': ['СТГ-1', 'СТГ1'],
      'ОГС-ПГП': ['ОГС-ПГП', 'ОГС'],
      'СГОЭС': ['СГОЭС'],
      'СОУ-1': ['СОУ1', 'СОУ'],
      'СГГ-6М': ['СГГ-6М', 'СГГ']
    };
    var keys = map[system] || [system];
    var out = [];

    (DB.poverka || []).forEach(function (d) {
      var obj = String(d.object || '');
      if (obj.indexOf(grs) < 0) return;
      var t = String(d.type || '');
      for (var i = 0; i < keys.length; i++) {
        // нечёткое: «ОГС-ПГП/М» содержит «ОГС-ПГП»
        if (t.indexOf(keys[i]) >= 0) { out.push(d); return; }
      }
    });

    return out;
  }

  /* ---------- записи ТО этой системы ---------- */
  function toRecords(grs, system, records) {
    return (records || []).filter(function (r) {
      if (r.grs !== grs) return false;
      // система может называться по-разному
      var s = String(r.system || '');
      return s.indexOf(system) >= 0 || s === system;
    }).sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date));
    });
  }

  /* ---------- HTML формуляра ---------- */
  function html(grs, system, opts) {
    opts = opts || {};
    var devices = opts.devices || devicesOf(grs, system);
    var records = opts.records || [];
    var serials = devices.map(function (d) { return d.serial; }).filter(Boolean);

    var isStm = system === 'СТМ-10';

    var h = '<div class="form-page">' +

      '<div class="form-head">' +
      '<div class="form-org">Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»</div>' +
      '<h1>' + (isStm ? 'ФОРМУЛЯР' : 'ЖУРНАЛ') + '</h1>' +
      '<div class="form-sub">' + (isStm
        ? 'Системы сигнализации загазованности на базе СТМ-10'
        : 'учёта и проверки газоанализаторов (газоиндикаторов)') + '</div>' +
      '<div class="form-grs">ГРС ' + esc(grs) + '</div>' +
      '<div class="form-year">' + new Date().getFullYear() + ' г.</div>' +
      '</div>';

    // состав
    h += '<div class="form-section">' +
      '<div class="form-label">Состав системы</div>' +
      '<table class="form-table"><thead><tr>' +
      '<th style="width:6%">№</th><th style="width:38%">Наименование</th>' +
      '<th style="width:16%">Тип</th><th style="width:20%">Зав. №</th>' +
      '<th style="width:20%">Госреестр</th>' +
      '</tr></thead><tbody>';

    if (devices.length) {
      devices.forEach(function (d, i) {
        h += '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td>' + esc(d.name) + '</td>' +
          '<td>' + esc(d.type) + '</td>' +
          '<td class="mono">' + esc(d.serial) + '</td>' +
          '<td>' + esc(d.gosreestr) + '</td>' +
          '</tr>';
      });
    } else {
      h += '<tr><td colspan="5" style="text-align:center;color:#888">' +
        'приборы не найдены в реестре</td></tr>';
    }

    h += '</tbody></table>';

    h += '<div class="form-serial">Заводские номера: <strong>' +
      (serials.length ? esc(serials.join(', ')) : '—') + '</strong></div>';

    h += '</div>';

    // таблица ТО
    h += '<div class="form-section">' +
      '<div class="form-label">' + (isStm ? 'Таблица 7.1. Учёт технического обслуживания'
                                          : 'Учёт проверок') + '</div>' +
      '<table class="form-table"><thead><tr>' +
      '<th style="width:6%">№</th>' +
      '<th style="width:16%">Дата</th>' +
      '<th style="width:26%">Вид ТО</th>' +
      '<th style="width:28%">Результат</th>' +
      '<th style="width:24%">Кто провёл</th>' +
      '</tr></thead><tbody>';

    if (records.length) {
      records.forEach(function (r, i) {
        var kind = '';
        var m = /согласно\s+(ТО\d)/i.exec(String(r.note || ''));
        if (m) kind = m[1];
        else {
          // по графику
          if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindByKey) {
            var mo = 1;
            var mm = /^(\d{4})-(\d{2})/.exec(String(r.date));
            if (mm) mo = parseInt(mm[2], 10);
            var pprKey = (typeof Acts !== 'undefined' && Acts.SYSTEM_IN_PPR[system])
              ? Acts.SYSTEM_IN_PPR[system] : system;
            var k = ToPhrase.toKindByKey(grs, pprKey, mo);
            if (k) kind = k;
          }
        }

        h += '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td>' + esc(fmtDate(r.date)) + '</td>' +
          '<td>' + esc(kind ? ToPhrase.TO_LABEL[kind] || kind : '—') + '</td>' +
          '<td>замечаний нет, система в работе</td>' +
          '<td>' + esc(r.who || '') + '</td>' +
          '</tr>';
      });
    } else {
      h += '<tr><td colspan="5" style="text-align:center;color:#888">' +
        'записей о ТО нет</td></tr>';
    }

    h += '</tbody></table></div>';

    // таблица 8.1 для СТМ-10
    if (isStm) {
      h += '<div class="form-section">' +
        '<div class="form-label">Таблица 8.1. Периодический контроль</div>' +
        '<table class="form-table"><thead><tr>' +
        '<th style="width:44%">Проверяемая характеристика</th>' +
        '<th style="width:14%">Номинал</th>' +
        '<th style="width:14%">Отклонение</th>' +
        '<th style="width:14%">Факт</th>' +
        '<th style="width:14%">Замерил</th>' +
        '</tr></thead><tbody>';

      var measures = [
        ['Пределы допускаемого значения основной абсолютной погрешности, % НКПР', '±5', '5%'],
        ['Время срабатывания сигнализации, с, не более', '15', 'менее 15 сек']
      ];

      measures.forEach(function (m) {
        h += '<tr>' +
          '<td>' + esc(m[0]) + '</td>' +
          '<td>' + esc(m[1]) + '</td>' +
          '<td>—</td>' +
          '<td><strong>' + esc(m[2]) + '</strong></td>' +
          '<td>' + esc(records.length ? (records[records.length - 1].who || '') : '') +
          '</td></tr>';
      });

      h += '</tbody></table></div>';
    }

    h += '<div class="form-foot">Сформирован: ' +
      new Date().toLocaleString('ru-RU') + '</div>';

    h += '</div>';

    return h;
  }

  function fmtDate(s) {
    if (!s) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (m) return m[3] + '.' + m[2] + '.' + m[1];
    return String(s);
  }

  global.Formulary = {
    devicesOf: devicesOf,
    toRecords: toRecords,
    html: html,
    fmtDate: fmtDate
  };
})(window);
