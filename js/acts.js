/* ============================================================
   Акты проверки по ГРС
   • Просмотр — встроенный просмотрщик (Word/PDF)
   • Заполнить АКТ — создание DOCX по шаблону
   • Печать — выбор систем и месяца, несколько сразу
   ============================================================ */
(function (global) {
  'use strict';

  var MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
                'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

  var MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
                    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  // системы актов
  var ACT_SYSTEMS = [
    { id: 'pga', folder: 'Автоматика безопасности узлов предотвращения гидратообразования',
      title: 'Автоматика безопасности ПГА', short: 'ПГА' },
    { id: 'das', folder: 'Система аварийной дистанционной сигнализации',
      title: 'Система аварийной дистанционной сигнализации', short: 'УСГ-4/УДКС' },
    { id: 'stg', folder: 'Стационарная система контроля загазованности на базе СТГ-1',
      title: 'Стационарная система контроля загазованности на базе СТГ-1', short: 'СТГ-1' },
    { id: 'stm', folder: 'Стационарная система контроля загазованности СТМ, ОГС ПГП',
      title: 'Стационарная система контроля загазованности СТМ, ОГС ПГП', short: 'СТМ/ОГС' }
  ];

  // короткое имя → система в графике ППР
  var SYSTEM_IN_PPR = {
    'ПГА': 'гидратообразования',
    'УСГ-4/УДКС': 'дистанционной',
    'СТГ-1': 'СТГ-1',
    'СТМ/ОГС': 'СТМ-10',
    'СГОЭС': 'СГОЭС'
  };

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- приборы ГРС для системы ---------- */
  function devicesFor(grs, systemShort) {
    var map = {
      'ПГА': ['МП4', 'МП-4', 'БРКП', 'КЗУ', 'РИП', 'SKAT', 'КЭГ', 'НМП', 'ТНМП', 'ТКП'],
      'УСГ-4/УДКС': ['УСГ', 'УДКС'],
      'СТГ-1': ['СТГ-1', 'СТГ1', 'СОУ', 'СГГ'],
      'СТМ/ОГС': ['СТМ10', 'СТМ-10', 'ОГС-ПГП', 'СГОЭС']
    };

    var keys = map[systemShort] || [];
    var out = [];

    (DB.poverka || []).forEach(function (d) {
      var obj = String(d.object || '');
      if (obj.indexOf(grs) < 0) return;
      var t = String(d.type || '');
      for (var i = 0; i < keys.length; i++) {
        if (t.indexOf(keys[i]) >= 0) {
          out.push(d);
          return;
        }
      }
    });

    return out;
  }

  /* ---------- HTML акта для печати ---------- */
  function actHtml(opts) {
    var grs = opts.grs;
    var sys = opts.system;
    var month = opts.month;      // 1-12
    var year = opts.year;
    var who = opts.who || '';
    var operator = opts.operator || '';
    var devices = opts.devices || [];
    var toKind = opts.toKind || '';
    var actNo = opts.actNo || '';

    var dateStr = '«____» ' + MONTHS_GEN[month - 1] + ' ' + year + ' г.';

    var rows = devices.map(function (d, i) {
      return '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + esc(d.name) + '</td>' +
        '<td>1 шт.</td>' +
        '<td>' + esc(d.serial || 'б/н') + '</td>' +
        '<td>' + esc(d.gosreestr || '') + '</td>' +
        '</tr>';
    }).join('');

    return '<div class="act-page">' +
      '<div class="act-head">' +
        '<div class="act-org">Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»</div>' +
        '<div class="act-no">Акт № ' + esc(actNo) + '</div>' +
        '<h1>проверки ' + esc(sys.title) + '</h1>' +
        '<div class="act-grs">ГРС ' + esc(grs) + '</div>' +
        '<div class="act-date">' + dateStr + '</div>' +
      '</div>' +

      '<div class="act-section">' +
        '<div class="act-label">Объект</div>' +
        '<div class="act-value">ГРС ' + esc(grs) + '</div>' +
      '</div>' +

      '<div class="act-section">' +
        '<div class="act-label">Вид технического обслуживания</div>' +
        '<div class="act-value">' + esc(toKind || 'по графику ТО и ППР') + '</div>' +
      '</div>' +

      '<div class="act-section">' +
        '<div class="act-label">Составлен комиссией</div>' +
        '<table class="act-commission">' +
        '<tr><td>Исполнитель работ</td><td>' + esc(who || '________________') + '</td></tr>' +
        '<tr><td>Оператор ГРС</td><td>' + esc(operator || '________________') + '</td></tr>' +
        '</table>' +
      '</div>' +

      '<p class="act-text">Мы, нижеподписавшиеся, составили настоящий акт о том, ' +
      'что была произведена проверка следующих систем автоматизации на объекте ' +
      '<strong>ГРС ' + esc(grs) + '</strong>:</p>' +

      '<table class="act-table">' +
      '<thead><tr>' +
      '<th style="width:6%">№</th><th style="width:42%">Наименование оборудования</th>' +
      '<th style="width:12%">Кол-во</th><th style="width:20%">Зав. №</th>' +
      '<th style="width:20%">Госреестр</th>' +
      '</tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" style="text-align:center;color:#777">' +
        'приборы не найдены в базе</td></tr>') +
      '</tbody></table>' +

      '<p class="act-text">Проверка выполнена в полном объёме согласно руководящим ' +
      'документам. Регламент технического обслуживания СИиА ГРС ' + esc(grs) +
      ' Березанского ЛПУМГ.</p>' +

      '<div class="act-section">' +
        '<div class="act-label">По результатам проверки</div>' +
        '<div class="act-value">признать готовыми к эксплуатации представленные ' +
        'системы автоматизации</div>' +
      '</div>' +

      '<div class="act-section">' +
        '<div class="act-label">Замечания</div>' +
        '<div class="act-value" style="border-bottom:1px solid #999;height:28px"></div>' +
      '</div>' +

      '<table class="act-sign">' +
      '<tr><td>Исполнитель работ</td><td>' + esc(who || '____________') +
      '</td><td>____________</td></tr>' +
      '<tr><td>Оператор ГРС</td><td>' + esc(operator || '____________') +
      '</td><td>____________</td></tr>' +
      '</table>' +

      '<div class="act-foot">Дата составления: ' +
      new Date().toLocaleDateString('ru-RU') + '</div>' +
      '</div>';
  }

  /* ---------- создание DOCX ---------- */
  function buildDocx(opts) {
    if (typeof docx === 'undefined') {
      throw new Error('Библиотека для Word не загружена');
    }

    var D = docx;
    var grs = opts.grs;
    var sys = opts.system;
    var month = opts.month;
    var year = opts.year;
    var who = opts.who || '';
    var operator = opts.operator || '';
    var devices = opts.devices || [];
    var toKind = opts.toKind || '';

    var dateStr = '«____» ' + MONTHS_GEN[month - 1] + ' ' + year + ' г.';

    var children = [];

    // заголовок
    children.push(new D.Paragraph({
      alignment: D.AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new D.TextRun({
        text: 'Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»',
        size: 18, color: '555555'
      })]
    }));

    children.push(new D.Paragraph({
      alignment: D.AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new D.TextRun({
        text: 'АКТ',
        bold: true, size: 32, color: '004C97'
      })]
    }));

    children.push(new D.Paragraph({
      alignment: D.AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new D.TextRun({
        text: 'проверки ' + sys.title,
        bold: true, size: 24
      })]
    }));

    children.push(new D.Paragraph({
      alignment: D.AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new D.TextRun({
        text: 'ГРС ' + grs,
        bold: true, size: 26
      })]
    }));

    children.push(new D.Paragraph({
      alignment: D.AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [new D.TextRun({ text: dateStr, size: 22 })]
    }));

    // вид ТО
    children.push(new D.Paragraph({
      spacing: { after: 200 },
      children: [
        new D.TextRun({ text: 'Вид технического обслуживания: ', bold: true, size: 22 }),
        new D.TextRun({ text: toKind || 'по графику ТО и ППР', size: 22 })
      ]
    }));

    // комиссия
    children.push(new D.Paragraph({
      spacing: { before: 200, after: 100 },
      children: [new D.TextRun({ text: 'Составлен комиссией:', bold: true, size: 22 })]
    }));

    children.push(new D.Paragraph({
      spacing: { after: 60 },
      children: [
        new D.TextRun({ text: 'Исполнитель работ: ', size: 22 }),
        new D.TextRun({ text: who || '________________', size: 22 })
      ]
    }));

    children.push(new D.Paragraph({
      spacing: { after: 200 },
      children: [
        new D.TextRun({ text: 'Оператор ГРС: ', size: 22 }),
        new D.TextRun({ text: operator || '________________', size: 22 })
      ]
    }));

    // текст
    children.push(new D.Paragraph({
      spacing: { before: 200, after: 200 },
      children: [new D.TextRun({
        text: 'Мы, нижеподписавшиеся, составили настоящий акт о том, что была ' +
              'произведена проверка следующих систем автоматизации на объекте ' +
              'ГРС ' + grs + ':',
        size: 22
      })]
    }));

    // таблица приборов
    var rows = [];

    rows.push(new D.TableRow({
      tableHeader: true,
      children: [
        new D.TableCell({ children: [p('№', true)], width: { size: 6, type: D.WidthType.PERCENTAGE } }),
        new D.TableCell({ children: [p('Наименование оборудования', true)], width: { size: 42, type: D.WidthType.PERCENTAGE } }),
        new D.TableCell({ children: [p('Кол-во', true)], width: { size: 12, type: D.WidthType.PERCENTAGE } }),
        new D.TableCell({ children: [p('Зав. №', true)], width: { size: 20, type: D.WidthType.PERCENTAGE } }),
        new D.TableCell({ children: [p('Госреестр', true)], width: { size: 20, type: D.WidthType.PERCENTAGE } })
      ]
    }));

    if (devices.length) {
      devices.forEach(function (d, i) {
        rows.push(new D.TableRow({
          children: [
            new D.TableCell({ children: [p(String(i + 1))] }),
            new D.TableCell({ children: [p(d.name || '')] }),
            new D.TableCell({ children: [p('1 шт.')] }),
            new D.TableCell({ children: [p(d.serial || 'б/н')] }),
            new D.TableCell({ children: [p(d.gosreestr || '')] })
          ]
        }));
      });
    } else {
      rows.push(new D.TableRow({
        children: [new D.TableCell({
          columnSpan: 5,
          children: [p('приборы не найдены в базе')]
        })]
      }));
    }

    children.push(new D.Table({
      width: { size: 100, type: D.WidthType.PERCENTAGE },
      rows: rows
    }));

    // регламент
    children.push(new D.Paragraph({
      spacing: { before: 300, after: 200 },
      children: [new D.TextRun({
        text: 'Проверка выполнена в полном объёме согласно руководящим документам. ' +
              'Регламент технического обслуживания СИиА ГРС ' + grs +
              ' Березанского ЛПУМГ.',
        size: 22
      })]
    }));

    children.push(new D.Paragraph({
      spacing: { after: 200 },
      children: [
        new D.TextRun({ text: 'По результатам проверки: ', bold: true, size: 22 }),
        new D.TextRun({ text: 'признать готовыми к эксплуатации представленные ' +
                              'системы автоматизации.', size: 22 })
      ]
    }));

    children.push(new D.Paragraph({
      spacing: { after: 60 },
      children: [new D.TextRun({ text: 'Замечания: _______________________________', size: 22 })]
    }));

    // подписи
    children.push(new D.Paragraph({
      spacing: { before: 400, after: 60 },
      children: [
        new D.TextRun({ text: 'Исполнитель работ: ', size: 22 }),
        new D.TextRun({ text: (who || '________________') + '   _______________', size: 22 })
      ]
    }));

    children.push(new D.Paragraph({
      spacing: { after: 60 },
      children: [
        new D.TextRun({ text: 'Оператор ГРС: ', size: 22 }),
        new D.TextRun({ text: (operator || '________________') + '   _______________', size: 22 })
      ]
    }));

    children.push(new D.Paragraph({
      spacing: { before: 300 },
      children: [new D.TextRun({
        text: 'Дата составления: ' + new Date().toLocaleDateString('ru-RU'),
        size: 18, color: '777777'
      })]
    }));

    var doc = new D.Document({
      sections: [{
        properties: {
          page: {
            margin: { top: 1000, right: 900, bottom: 900, left: 1200 }
          }
        },
        children: children
      }]
    });

    return doc;

    function p(text, bold) {
      return new D.Paragraph({
        children: [new D.TextRun({ text: String(text || ''), size: 18, bold: !!bold })]
      });
    }
  }

  /* ---------- имя файла акта ---------- */
  function actFileName(opts) {
    var sys = opts.system;
    var month = MONTHS[opts.month - 1];
    var base = 'Акт ' + sys.short + ' ' + opts.grs + ' ' + opts.year + ' ' + month;
    return base.replace(/[<>:"/\\|?*]/g, '') + '.docx';
  }

  global.Acts = {
    SYSTEMS: ACT_SYSTEMS,
    SYSTEM_IN_PPR: SYSTEM_IN_PPR,
    MONTHS: MONTHS,
    devicesFor: devicesFor,
    actHtml: actHtml,
    buildDocx: buildDocx,
    actFileName: actFileName
  };
})(window);
