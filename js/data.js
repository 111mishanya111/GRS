/* ============================================================
   Данные — загрузка data.json и индексы для быстрого поиска
   ============================================================ */
(function (global) {
  'use strict';

  var DB = {
    raw: null,
    grs: [],
    systems: {},
    poverka: [],
    spravochnik: [],
    to: [],
    zamechania: [],
    svyazi: [],
    akty: [],
    instructions: { grs: [], items: [] },
    instrFiles: {},
    scans: [],
    autoBound: [],
    tkFiles: [],
    meta: {},

    // индексы
    byId: {},           // стабильный id -> прибор (для QR)
    bySerial: {},       // зав. номер -> прибор (первый найденный)
    byGosreestr: {},    // госреестр -> [приборы]
    byGrs: {},          // ГРС -> [приборы]
    filesByGrs: {},     // ГРС -> [файлы]
    actsByGrs: {},      // ГРС -> [акты]
    instrByGrs: {},     // ГРС -> [инструкции]
    tkByGrs: {},        // ГРС -> [ТК]
  };

  function normGrs(objectStr) {
    // "ГРС Тихорецк, Краснодарский край..." -> "Тихорецк"
    if (!objectStr) return '';
    var m = /^ГРС\s+([^,]+)/i.exec(objectStr);
    return m ? m[1].trim() : '';
  }

  /* Подмешивает правки из Supabase к данным data.json.
     Правила:
       • запись из Supabase с тем же id — заменяет data.json
       • deleted = true — прибор скрывается
       • новая запись (id нет в data.json) — добавляется */
  function mergeDevices(rows) {
    var base = DB.raw.poverka || [];
    var byId = {};
    base.forEach(function (p) { byId[String(p.id)] = p; });

    var added = 0, edited = 0, removed = 0;
    var result = base.slice();

    rows.forEach(function (r) {
      var id = String(r.id || '').trim();
      if (!id) return;

      if (r.deleted) {
        result = result.filter(function (p) { return String(p.id) !== id; });
        removed++;
        return;
      }

      var clean = {};
      Object.keys(r).forEach(function (k) {
        if (k === 'deleted' || k === 'edited' || k === 'updated_at') return;
        clean[k] = r[k] == null ? '' : r[k];
      });

      if (byId[id]) {
        // замена полей существующего прибора
        var idx = result.findIndex(function (p) { return String(p.id) === id; });
        if (idx >= 0) {
          result[idx] = Object.assign({}, result[idx], clean);
          edited++;
        }
      } else {
        result.push(clean);
        added++;
      }
    });

    DB.raw.poverka = result;
    DB.deviceStats = { added: added, edited: edited, removed: removed };
    return DB.deviceStats;
  }

  function buildIndexes() {
    var d = DB.raw;
    if (!d) return;

    DB.grs = d.grs || [];
    DB.systems = d.systems || {};
    DB.poverka = d.poverka || [];
    DB.spravochnik = d.spravochnik || [];
    DB.to = d.to || [];
    DB.zamechania = d.zamechania || [];
    DB.svyazi = d.svyazi || [];
    DB.akty = d.akty || [];
    DB.instructions = d.instructions || { grs: [], items: [] };
    DB.instrFiles = d.instrFiles || {};
    DB.tkFiles = d.tkFiles || [];
    DB.scans = d.scans || [];
    DB.autoBound = d.autoBound || [];
    DB.meta = d.meta || {};

    // ---- правки приборов (перемещение между ГРС) ----
    if (typeof Store !== 'undefined' && Store.deviceOverrides) {
      var ov = Store.deviceOverrides();

      DB.poverka.forEach(function (p) {
        var o = ov[String(p.id || '')];
        if (!o) return;
        Object.keys(o).forEach(function (k) {
          p[k] = o[k];
        });
        if (o.grs) p._grs = o.grs;
      });
    }

    // ---- дополнительные ГРС ----
    if (typeof Store !== 'undefined' && Store.extraGrs) {
      Store.extraGrs().forEach(function (g) {
        if (DB.grs.indexOf(g) < 0) DB.grs.push(g);
      });
    }

    // ---- скрытые ГРС (удалены пользователем) ----
    if (typeof Store !== 'undefined' && Store.hiddenGrs) {
      var hidden = Store.hiddenGrs();
      DB.grs = DB.grs.filter(function (g) {
        return hidden.indexOf(g) < 0;
      });
    }


    DB.byId = {};
    DB.bySerial = {};
    DB.byGosreestr = {};
    DB.byGrs = {};
    DB.filesByGrs = {};
    DB.actsByGrs = {};
    DB.instrByGrs = {};
    DB.tkByGrs = {};

    // приборы
    DB.poverka.forEach(function (p) {
      var id = String(p.id || '').trim();
      if (id) DB.byId[id] = p;

      var serial = String(p.serial || '').trim();
      if (serial) {
        if (!DB.bySerial[serial]) DB.bySerial[serial] = p;
      }
      var gr = String(p.gosreestr || '').trim();
      if (gr) {
        if (!DB.byGosreestr[gr]) DB.byGosreestr[gr] = [];
        DB.byGosreestr[gr].push(p);
      }
      var g = normGrs(p.object);
      p._grs = g;
      if (g) {
        if (!DB.byGrs[g]) DB.byGrs[g] = [];
        DB.byGrs[g].push(p);
      }
    });

    // файлы
    DB.svyazi.forEach(function (s) {
      if (!DB.filesByGrs[s.grs]) DB.filesByGrs[s.grs] = [];
      DB.filesByGrs[s.grs].push(s.file);
    });

    // акты
    DB.akty.forEach(function (a) {
      if (!DB.actsByGrs[a.grs]) DB.actsByGrs[a.grs] = [];
      DB.actsByGrs[a.grs].push(a);
    });

    // инструкции
    DB.instructions.items.forEach(function (it) {
      it.grs.forEach(function (g) {
        if (!DB.instrByGrs[g]) DB.instrByGrs[g] = [];
        DB.instrByGrs[g].push(it.name);
      });
    });

    // ТК
    DB.spravochnik.forEach(function (s) {
      if (!DB.tkByGrs[s.grs]) DB.tkByGrs[s.grs] = [];
      var exists = DB.tkByGrs[s.grs].some(function (x) { return x.num === s.num; });
      if (!exists) DB.tkByGrs[s.grs].push(s);
    });
  }

  function load() {
    return fetch('data.json', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        DB.raw = json;
        buildIndexes();

        // правки приборов из Supabase — в фоне, без ожидания
        if (typeof Api !== 'undefined' && Api.configured && Api.configured()) {
          Api.devices.list().then(function (rows) {
            if (rows && rows.length) {
              mergeDevices(rows);
              buildIndexes();

              // перерисовываем открытую страницу
              try {
                if (typeof App !== 'undefined' && App.render) App.render();
              } catch (e) {}
            }
          }).catch(function () {});
        }

        return DB;
      });
  }

  /* ---------- поиск ---------- */
  function findDevice(id) {
    var key = String(id || '').trim();
    if (!key) return null;

    // 1. точное совпадение со стабильным id
    if (DB.byId[key]) return DB.byId[key];

    // 2. по заводскому номеру
    if (DB.bySerial[key]) return DB.bySerial[key];

    // 3. старый формат "номер~ТИП" -> пробуем номер
    var tilde = key.indexOf('~');
    if (tilde > 0) {
      var serial = key.slice(0, tilde);
      if (DB.bySerial[serial]) return DB.bySerial[serial];
    }

    // 4. старый формат "номер-2" (суффикс коллизии) -> пробуем номер
    var m = /^(.+)-(\d+)$/.exec(key);
    if (m) {
      if (DB.bySerial[m[1]]) return DB.bySerial[m[1]];
      // и как id
      if (DB.byId[m[1]]) return DB.byId[m[1]];
    }

    // 5. поиск по префиксу id (если тип изменился)
    var pref = key.split('~')[0];
    var found = DB.poverka.filter(function (p) {
      return String(p.id || '').split('~')[0] === pref;
    });
    if (found.length) return found[0];

    return null;
  }

  function findDeviceByGosreestr(gr) {
    var arr = DB.byGosreestr[String(gr).trim()];
    return arr && arr.length ? arr[0] : null;
  }

  function devicesOfGrs(grs) {
    return DB.byGrs[grs] || [];
  }

  /* ---------- сроки поверки ---------- */
  function parseDate(str) {
    if (!str) return null;
    var m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(str).trim());
    if (!m) return null;
    var d = new Date(+m[3], +m[2] - 1, +m[1]);
    return isNaN(d.getTime()) ? null : d;
  }

  function daysLeft(validStr) {
    var d = parseDate(validStr);
    if (!d) return null;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((d - today) / 86400000);
  }

  function validStatus(validStr) {
    var n = daysLeft(validStr);
    if (n === null) return { key: 'none', label: '—', cls: 'tag-grey' };
    if (n < 0) return { key: 'expired', label: 'просрочено ' + Math.abs(n) + ' дн.', cls: 'tag-red' };
    if (n <= 60) return { key: 'soon', label: 'осталось ' + n + ' дн.', cls: 'tag-orange' };
    return { key: 'ok', label: 'в порядке', cls: 'tag-green' };
  }

  function matchStatus(m) {
    var s = String(m || '').trim().toLowerCase();
    if (s === 'совпадает') return { label: 'совпадает', cls: 'tag-green' };
    if (s === 'не совпадает') return { label: 'не совпадает', cls: 'tag-yellow' };
    if (s === 'нет поверки') return { label: 'нет поверки', cls: 'tag-red' };
    if (s === 'не подлежит поверке') return { label: 'не подлежит', cls: 'tag-grey' };
    return { label: m || '—', cls: 'tag-grey' };
  }

  global.DB = DB;
  global.DataLoader = {
    load: load,
    findDevice: findDevice,
    findDeviceByGosreestr: findDeviceByGosreestr,
    devicesOfGrs: devicesOfGrs,
    parseDate: parseDate,
    daysLeft: daysLeft,
    validStatus: validStatus,
    matchStatus: matchStatus,
    normGrs: normGrs,
    mergeDevices: mergeDevices
  };
})(window);
