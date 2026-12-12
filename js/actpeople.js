/* ============================================================
   Данные для актов
   • Руководитель, Ответственный, Исполнитель работ, Оператор ГРС
   • Для каждого — список людей (должность + ФИО)
   • Можно добавлять и удалять
   • Первый в списке — основной (подставляется в акт)
   ============================================================ */
(function (global) {
  'use strict';

  var KEY = 'grs_act_people_v2';

  var ROLES = [
    { id: 'head', name: 'Руководитель',
      hint: 'Утверждает акт' },
    { id: 'resp', name: 'Ответственный',
      hint: 'Вед. инженер по АСУ П — первая подпись' },
    { id: 'worker', name: 'Исполнитель работ',
      hint: 'Приборист — проводит работы' },
    { id: 'operator', name: 'Оператор ГРС',
      hint: 'Оператор станции — третья подпись', grs: true },
    { id: 'ppz', name: 'ППЗ (пожарная сигнализация)',
      hint: 'Кто проводит ТО систем ППЗ — Мухин или Манюшко' }
  ];

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- чтение ---------- */
  function read() {
    var data = {};
    try {
      var raw = localStorage.getItem(KEY);
      data = raw ? JSON.parse(raw) : {};
    } catch (e) {
      data = {};
    }

    // миграция со старого формата
    if (!data || typeof data !== 'object') data = {};

    ROLES.forEach(function (r) {
      if (!Array.isArray(data[r.id])) {
        data[r.id] = [];
      }
      // нормализуем записи (пустые НЕ удаляем — их только что добавили)
      data[r.id] = data[r.id].filter(function (p) {
        return p && typeof p === 'object';
      }).map(function (p) {
        return {
          id: p.id || uid(),
          pos: String(p.pos || '').trim(),
          fio: String(p.fio || '').trim(),
          grs: String(p.grs || '').trim()
        };
      });
    });

    return data;
  }

  function write(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {}
    return data;
  }

  /* ---------- все данные ---------- */
  function all() {
    return read();
  }

  /* ---------- список людей роли ---------- */
  function list(roleId) {
    return read()[roleId] || [];
  }

  /* ---------- основной человек роли ---------- */
  function main(roleId, grs) {
    var arr = list(roleId);
    var filled = arr.filter(function (p) { return p.pos || p.fio; });

    if (roleId === 'operator' && grs) {
      var forGrs = filled.filter(function (p) {
        return !p.grs || p.grs === grs;
      });
      if (forGrs.length) filled = forGrs;
    }

    return filled.length ? filled[0] : null;
  }

  /* ---------- добавить человека ---------- */
  function add(roleId, pos, fio, grs) {
    var d = read();
    if (!d[roleId]) d[roleId] = [];
    d[roleId].push({
      id: uid(),
      pos: String(pos || '').trim(),
      fio: String(fio || '').trim(),
      grs: String(grs || '').trim()
    });
    return write(d);
  }

  /* ---------- изменить ---------- */
  function update(roleId, personId, pos, fio, grs) {
    var d = read();
    (d[roleId] || []).forEach(function (p) {
      if (p.id === personId) {
        p.pos = String(pos || '').trim();
        p.fio = String(fio || '').trim();
        if (grs !== undefined) p.grs = String(grs || '').trim();
      }
    });
    return write(d);
  }

  /* ---------- удалить ---------- */
  function remove(roleId, personId) {
    var d = read();
    d[roleId] = (d[roleId] || []).filter(function (p) {
      return p.id !== personId;
    });
    return write(d);
  }

  /* ---------- сделать основным ---------- */
  function makeMain(roleId, personId) {
    var d = read();
    var arr = d[roleId] || [];
    var idx = -1;
    arr.forEach(function (p, i) { if (p.id === personId) idx = i; });
    if (idx > 0) {
      var moved = arr.splice(idx, 1)[0];
      arr.unshift(moved);
      d[roleId] = arr;
      write(d);
    }
    return d;
  }

  /* ---------- «Должность ФИО» ---------- */
  function fullOf(p) {
    if (!p) return '';
    return [p.pos, p.fio].filter(Boolean).join(' ');
  }

  function full(roleId) {
    return fullOf(main(roleId));
  }

  /* ---------- ФИО для подписи ---------- */
  function fioShortOf(p) {
    if (!p) return '';
    if (p.fio) return p.fio;
    var parts = String(p.pos || '').split(/\s+/).filter(Boolean);
    return parts.length > 2 ? parts.slice(-2).join(' ') : '';
  }

  function fioShort(roleId) {
    return fioShortOf(main(roleId));
  }

  /* ---------- варианты для выпадающего списка ---------- */
  /* список для выбора; для оператора можно ограничить ГРС */
  function options(roleId, grs) {
    var arr = list(roleId).filter(function (p) {
      return p.pos || p.fio;
    });

    // оператор привязан к ГРС
    if (roleId === 'operator' && grs) {
      var forGrs = arr.filter(function (p) {
        return !p.grs || p.grs === grs;
      });
      if (forGrs.length) arr = forGrs;
    }

    return arr.map(function (p, i) {
      return {
        id: p.id,
        value: fullOf(p),
        label: fullOf(p) + (p.grs ? ' (' + p.grs + ')' : ''),
        grs: p.grs || '',
        main: i === 0
      };
    }).filter(function (o) { return o.value; });
  }

  /* операторы конкретной ГРС */
  function operatorsFor(grs) {
    return list('operator').filter(function (p) {
      return p.grs === grs;
    });
  }

  /* ---------- значения для шаблона акта ---------- */
  function forTemplate(overrides) {
    overrides = overrides || {};
    var grs = overrides.grs || '';
    var resp = overrides.resp || main('resp');
    var worker = overrides.worker || main('worker');
    var operator = overrides.operator || main('operator', grs);

    return {
      resp: fullOf(resp),
      worker: fullOf(worker),
      operator: fullOf(operator),
      respFio: fioShortOf(resp),
      workerFio: fioShortOf(worker),
      operatorFio: fioShortOf(operator)
    };
  }

  /* ---------- есть ли заполненные ---------- */
  function isReady() {
    function has(role) {
      return list(role).some(function (p) { return p.pos || p.fio; });
    }
    return has('resp') && has('worker');
  }

  global.ActPeople = {
    ROLES: ROLES,
    all: all,
    list: list,
    main: main,
    add: add,
    update: update,
    remove: remove,
    makeMain: makeMain,
    full: full,
    fullOf: fullOf,
    fioShort: fioShort,
    fioShortOf: fioShortOf,
    options: options,
    operatorsFor: operatorsFor,
    forTemplate: forTemplate,
    isReady: isReady,
    KEY: KEY
  };
})(window);
