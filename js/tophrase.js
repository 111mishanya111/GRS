/* ============================================================
   Фразы ТОиППР по графику ТО и ППР
   • Загружает ppr_schedule.json
   • Для ГРС + система + месяц возвращает вид ТО (ТО3/ТО4/ТО5/ТО6)
   • Формирует фразу для журнала ТО
   ============================================================ */
(function (global) {
  'use strict';

  var cache = null;
  var promise = null;

  // как системы называются в графике ППР
  var SYSTEM_IN_PPR = {
    // ПГА
    'ПГА': 'гидратообразования',
    'Автоматика безопасности узлов предотвращения гидратообразования':
      'гидратообразования',

    // газоаналитика
    'СТМ-10': 'СТМ-10',
    'СТМ10': 'СТМ-10',
    'Стационарная система контроля загазованности на базе СТМ-10': 'СТМ-10',
    'СТГ-1': 'СТГ-1',
    'СТГ1': 'СТГ-1',
    'Стационарная система контроля загазованности на базе СТГ-1': 'СТГ-1',
    'Стационарная система контроля загазованности на базе СТГ-1 базе приборов УДКС-4615 Р':
      'СТГ-1',
    'ОГС ПГП': 'ОГС-ПГП',
    'ОГС-ПГП': 'ОГС-ПГП',
    'ОГС-ПГП/М': 'ОГС-ПГП',
    'Стационарная система контроля загазованности на базе ОГС-ПГП и УП ПГП':
      'ОГС-ПГП',
    'Стационарная система контроля загазованности на базе ОГС-ПГП и ШКУЗ ПГП':
      'ОГС-ПГП',
    'СГОЭС': 'СГОЭС',
    'Стационарная система контроля загазованности на базе СГОЭС': 'СГОЭС',
    'СОУ-1': 'СТГ-1',
    'СОУ1': 'СТГ-1',
    'СГГ-6М': 'СТГ-1',

    // дистанционная сигнализация
    'УСГ-4/УДКС': 'дистанционной',
    'Система аварийной дистанционной сигнализации и защиты на ГРС на базе приборов УСГ-4':
      'дистанционной',
    'Система аварийной дистанционной сигнализации и защиты на ГРС на базе приборов УДКС-4615 Р':
      'дистанционной',
    'Система аварийной дистанционной сигнализации и защиты на ГРС на базе приборов УДКС-4615Р':
      'дистанционной',
    'Система аварийной дистанционной сигнализации и защиты на ГРС на базе приборов УСГ-4, УДКС-4615 Р':
      'дистанционной',
    'Система аварийной дистанционной сигнализации и защиты на ГРС на базе приборов УСГ-4, УДКС-4615Р':
      'дистанционной',

    // пожарная и ИТСО
    'Пожарная сигнализация': 'пожарной',
    'ИТСО': 'пожарной',
    'Автоматическая пожарная сигнализация на базе ППКОП Сигнал-20 М': 'пожарной',
    'Автоматическая пожарная сигнализация, ИТСО на базе ППКОП Сигнал-20 М':
      'пожарной',
    'Инженерно-технические системы охраны ГРС': 'пожарной',

    // узлы учёта
    'Узлы учета расхода газа': 'узлах учета',
    'СИ и А на узлах учета газа': 'узлах учета',

    // локальная автоматика и телеметрия
    'Средства локальной автоматики ГРС': 'локальной автоматики',
    'Телеметрия ГРС': 'локальной автоматики'
  };


  var GRS_ALIASES = {
    'Е. Борисовская': 'Еремизино-Борисовская',
    'Ловленская': 'Ловлинская',
    'Б.Глина': 'Белая Глина'
  };

  var TO_PRIORITY = { 'ТО6': 6, 'ТО5': 5, 'ТО4': 4, 'ТО3': 3 };

  var TO_LABEL = {
    'ТО3': 'ежемесячное ТО3',
    'ТО4': 'ежеквартальное ТО4',
    'ТО5': 'полугодовое ТО5',
    'ТО6': 'годовое ТО6'
  };

  /* короткая подпись: «Ежемесячное + ТО4, ТО6» */
  var TO_SHORT = {
    'ТО3': 'Ежемесячное',
    'ТО4': 'Ежеквартальное',
    'ТО5': 'Полугодовое',
    'ТО6': 'Годовое'
  };

  function normGrs(n) {
    return GRS_ALIASES[n] || n;
  }

  function load() {
    if (cache) return Promise.resolve(cache);
    if (promise) return promise;

    promise = fetch('ppr_schedule.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        cache = data;
        return cache;
      })
      .catch(function () {
        cache = {};
        return cache;
      });

    return promise;
  }

  /* вид ТО для системы в конкретном месяце */
  /* ---------------- правки графика ---------------- */

  var KEY_EDITS = 'grs_ppr_edits';

  function editsKey(grs, system, month) {
    return grs + '||' + system + '||' + month;
  }

  function readEdits() {
    try {
      var raw = localStorage.getItem(KEY_EDITS);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function writeEdits(map) {
    try {
      localStorage.setItem(KEY_EDITS, JSON.stringify(map));
    } catch (e) {}
  }

  /* задать виды ТО для ГРС+системы+месяца */
  function setMonths(grs, system, month, kinds) {
    var map = readEdits();
    var k = editsKey(grs, system, month);

    if (!kinds || !kinds.length) {
      delete map[k];
    } else {
      map[k] = kinds.slice().sort();
    }

    writeEdits(map);
    return map[k] || [];
  }

  /* есть ли правка */
  function getMonths(grs, system, month) {
    var map = readEdits();
    var k = editsKey(grs, system, month);
    return map[k] || null;
  }

  /* все правки */
  function allEdits() {
    return readEdits();
  }

  /* сбросить все правки */
  function resetEdits() {
    try { localStorage.removeItem(KEY_EDITS); } catch (e) {}
  }

  /* сколько правок */
  function editsCount() {
    return Object.keys(readEdits()).length;
  }

  function toKindFor(grs, system, month) {
    // правка пользователя важнее графика
    var ed = getMonths(grs, system, month);
    if (ed) return ed.slice();

    if (!cache) return null;

    var target = null;
    for (var sheet in cache) {
      if (normGrs(sheet) === grs) {
        target = cache[sheet];
        break;
      }
    }
    if (!target) return null;

    var key = SYSTEM_IN_PPR[system] || system;

    var sysinfo = null;
    for (var i = 0; i < target.systems.length; i++) {
      if (target.systems[i].name.indexOf(key) >= 0) {
        sysinfo = target.systems[i];
        break;
      }
    }

    // не нашли — пробуем по частям названия
    if (!sysinfo) {
      var low = String(system).toLowerCase();
      var guess = null;
      if (low.indexOf('пожар') >= 0 || low.indexOf('итсо') >= 0 ||
          low.indexOf('сигнал') >= 0) guess = 'пожарной';
      else if (low.indexOf('гидрат') >= 0) guess = 'гидратообразования';
      else if (low.indexOf('дистанц') >= 0) guess = 'дистанционной';
      else if (low.indexOf('стг') >= 0) guess = 'СТГ-1';
      else if (low.indexOf('стм') >= 0) guess = 'СТМ-10';
      else if (low.indexOf('огс') >= 0) guess = 'ОГС-ПГП';

      if (guess) {
        for (var j = 0; j < target.systems.length; j++) {
          if (target.systems[j].name.indexOf(guess) >= 0) {
            sysinfo = target.systems[j];
            break;
          }
        }
      }
    }

    if (!sysinfo) return null;

    // ТО3 идёт каждый месяц, плюс те ТО, что попадают в этот месяц
    var found = [];
    sysinfo.items.forEach(function (item) {
      if (item.months.indexOf(month) < 0) return;
      if (found.indexOf(item.kind) < 0) found.push(item.kind);
    });

    if (!found.length) return null;

    // сортируем по возрастанию: ТО3, ТО4, ТО5, ТО6
    found.sort(function (a, b) {
      return (TO_PRIORITY[a] || 0) - (TO_PRIORITY[b] || 0);
    });

    return found;
  }

  /* полная фраза для журнала */
  function phrase(grs, system, dateStr) {
    var month = 1;
    if (dateStr) {
      var m = /^(\d{4})-(\d{2})/.exec(dateStr);
      if (m) month = parseInt(m[2], 10);
      else {
        m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(dateStr);
        if (m) month = parseInt(m[2], 10);
      }
    }

    var kinds = toKindFor(grs, system, month);

    if (!kinds || !kinds.length) {
      return 'ТОиППР "' + system + '" выполнено';
    }

    // «ТО3, ТО6» — в июле месячное и годовое
    return 'ТОиППР "' + system + '" выполнено согласно ' + kinds.join(', ');
  }

  /* список систем ГРС с видом ТО на месяц */
  function systemsFor(grs, month) {
    if (!cache) return [];

    var target = null;
    for (var sheet in cache) {
      if (normGrs(sheet) === grs) {
        target = cache[sheet];
        break;
      }
    }
    if (!target) return [];

    return target.systems.map(function (s) {
      var found = [];
      s.items.forEach(function (item) {
        if (item.months.indexOf(month) < 0) return;
        if (found.indexOf(item.kind) < 0) found.push(item.kind);
      });
      found.sort(function (a, b) {
        return (TO_PRIORITY[a] || 0) - (TO_PRIORITY[b] || 0);
      });
      return {
        name: s.name,
        kinds: found,
        label: found.length ? found.join(', ') : null
      };
    });
  }

  /* «Ежемесячное + ТО4, ТО6» — для отчёта */
  function labelForReport(kinds) {
    if (!kinds || !kinds.length) return '—';
    var parts = [];
    kinds.forEach(function (k) {
      parts.push(TO_SHORT[k] || k);
    });
    // «Ежемесячное, Ежеквартальное, Годовое»
    return parts.join(', ');
  }

  function ready() {
    return load();
  }

  /* вид ТО по ключу из графика (например «гидратообразования») */
  function toKindByKey(grs, pprKey, month) {
    if (!cache) return null;

    var target = null;
    for (var sheet in cache) {
      if (normGrs(sheet) === grs) { target = cache[sheet]; break; }
    }
    if (!target) return null;

    var sysinfo = null;
    for (var i = 0; i < target.systems.length; i++) {
      if (target.systems[i].name.indexOf(pprKey) >= 0) {
        sysinfo = target.systems[i];
        break;
      }
    }
    if (!sysinfo) return null;

    var found = [];
    sysinfo.items.forEach(function (item) {
      if (item.months.indexOf(month) < 0) return;
      if (found.indexOf(item.kind) < 0) found.push(item.kind);
    });

    if (!found.length) return null;

    found.sort(function (a, b) {
      return (TO_PRIORITY[a] || 0) - (TO_PRIORITY[b] || 0);
    });

    return found;
  }

  global.ToPhrase = {
    load: load,
    ready: ready,
    phrase: phrase,
    toKindFor: toKindFor,
    toKindByKey: toKindByKey,
    systemsFor: systemsFor,
    TO_LABEL: TO_LABEL,
    TO_SHORT: TO_SHORT,
    labelForReport: labelForReport,
    data: function () { return cache; },
    setMonths: setMonths,
    getMonths: getMonths,
    allEdits: allEdits,
    resetEdits: resetEdits,
    editsCount: editsCount
  };
})(window);
