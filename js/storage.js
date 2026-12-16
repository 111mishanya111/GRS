/* ============================================================
   Хранилище — localStorage
   ============================================================ */
(function (global) {
  'use strict';

  var PREFIX = 'grs_';

  var DEFAULT_PASSWORDS = {
    Admin: '88888888',
    User: '1234',
    Operator: '0000',
    RemoveNote: '1234'
  };

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(PREFIX + key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      if (e.name === 'QuotaExceededError' || e.code === 22) {
        console.error('localStorage переполнен');
      }
      return false;
    }
  }

  function remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch (e) {}
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  var Store = {
    uid: uid,

    /* ---------- пароли ---------- */
    getPasswords: function () {
      var p = read('passwords', null);
      if (!p) { write('passwords', DEFAULT_PASSWORDS); return Object.assign({}, DEFAULT_PASSWORDS); }
      // дополняем недостающие ключи
      var out = Object.assign({}, DEFAULT_PASSWORDS, p);
      return out;
    },

    setPassword: function (role, value) {
      var p = Store.getPasswords();
      p[role] = String(value);
      return write('passwords', p);
    },

    resetPasswords: function () {
      write('passwords', DEFAULT_PASSWORDS);
      return Object.assign({}, DEFAULT_PASSWORDS);
    },

    /* ---------- сессия ---------- */
    getRole: function () { return read('role', ''); },
    setRole: function (r) { write('role', r); },
    clearRole: function () { remove('role'); },

    /* ---------- Яндекс Диск ---------- */
    getDiskUrl: function () { return read('diskUrl', ''); },
    setDiskUrl: function (url) { write('diskUrl', String(url || '').trim()); },

    /* ---------- Supabase ---------- */
    getSupabase: function () { return read('supabase', null); },

    setSupabase: function (url, key) {
      return write('supabase', {
        url: String(url || '').trim(),
        key: String(key || '').trim()
      });
    },

    clearSupabase: function () { remove('supabase'); },

    /* ---------- замечания ---------- */
    getNotes: function () { return read('notes', []); },

    saveNotes: function (arr) { return write('notes', arr); },

    addNote: function (note) {
      var arr = Store.getNotes();
      note.id = note.id || uid();
      note.created = note.created || new Date().toISOString();
      note.status = note.status || 'open';
      arr.push(note);
      var ok = Store.saveNotes(arr);
      return ok ? note : null;
    },

    updateNote: function (id, patch) {
      var arr = Store.getNotes();
      var i = arr.findIndex(function (n) { return n.id === id; });
      if (i < 0) return null;
      arr[i] = Object.assign({}, arr[i], patch);
      Store.saveNotes(arr);
      return arr[i];
    },

    deleteNote: function (id) {
      var arr = Store.getNotes().filter(function (n) { return n.id !== id; });
      return Store.saveNotes(arr);
    },

    /* ---------- ТО ---------- */
    getTO: function () { return read('to', []); },

    addTO: function (rec) {
      var arr = Store.getTO();
      rec.id = rec.id || uid();
      rec.created = rec.created || new Date().toISOString();
      arr.push(rec);
      Store.saveTO(arr);
      return rec;
    },

    saveTO: function (arr) { return write('to', arr); },

    removeTO: function (id) {
      var arr = Store.getTO().filter(function (r) { return r.id !== id; });
      Store.saveTO(arr);
      return true;
    },

    /* ---------- привязка сканов ---------- */
    getBindings: function () { return read('bindings', []); },

    addBinding: function (grs, file) {
      var arr = Store.getBindings();
      var exists = arr.some(function (b) { return b.grs === grs && b.file === file; });
      if (exists) return false;
      arr.push({ grs: grs, file: file, added: new Date().toISOString() });
      write('bindings', arr);
      return true;
    },

    removeBinding: function (grs, file) {
      var arr = Store.getBindings().filter(function (b) {
        return !(b.grs === grs && b.file === file);
      });
      return write('bindings', arr);
    },

    /* ---------- служебное ---------- */
    exportAll: function () {
      return {
        passwords: Store.getPasswords(),
        notes: Store.getNotes(),
        to: Store.getTO(),
        bindings: Store.getBindings(),
        exported: new Date().toISOString()
      };
    },

    importAll: function (obj) {
      if (!obj || typeof obj !== 'object') return false;
      if (obj.passwords) write('passwords', obj.passwords);
      if (Array.isArray(obj.notes)) write('notes', obj.notes);
      if (Array.isArray(obj.to)) write('to', obj.to);
      if (Array.isArray(obj.bindings)) write('bindings', obj.bindings);
      return true;
    },

    clearAll: function () {
      ['passwords', 'role', 'notes', 'to', 'bindings'].forEach(remove);
    }
  };

  global.Store = Store;

  /* ---------- правки приборов (перемещение между ГРС) ---------- */
  var DEV_KEY = 'grs_dev_overrides';
  var GRSS_KEY = 'grs_extra_grs';

  Store.deviceOverrides = function () {
    try {
      return JSON.parse(localStorage.getItem(DEV_KEY) || '{}');
    } catch (e) { return {}; }
  };

  Store.setDeviceOverrides = function (map) {
    try { localStorage.setItem(DEV_KEY, JSON.stringify(map || {})); }
    catch (e) {}
  };

  Store.applyDeviceOverride = function (id, patch) {
    var map = Store.deviceOverrides();
    var key = String(id || '');
    if (!key) return map;
    map[key] = Object.assign({}, map[key] || {}, patch || {});
    Store.setDeviceOverrides(map);
    return map;
  };

  /* ---------- дополнительные ГРС ---------- */
  Store.extraGrs = function () {
    try {
      return JSON.parse(localStorage.getItem(GRSS_KEY) || '[]');
    } catch (e) { return []; }
  };

  var HIDDEN_KEY = 'grs_hidden_grs';

  Store.hiddenGrs = function () {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
    } catch (e) { return []; }
  };

  Store.hideGrs = function (name) {
    var n = String(name || '').trim();
    var list = Store.hiddenGrs();
    if (list.indexOf(n) < 0) list.push(n);
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(list)); }
    catch (e) {}
    return list;
  };

  Store.unhideGrs = function (name) {
    var n = String(name || '').trim();
    var list = Store.hiddenGrs().filter(function (x) { return x !== n; });
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(list)); }
    catch (e) {}
    return list;
  };

  Store.removeGrs = function (name) {
    var n = String(name || '').trim();
    var list = Store.extraGrs().filter(function (x) { return x !== n; });
    try { localStorage.setItem(GRSS_KEY, JSON.stringify(list)); }
    catch (e) {}
    return list;
  };

  Store.addGrs = function (name) {
    var n = String(name || '').trim();
    if (!n) return Store.extraGrs();

    var list = Store.extraGrs();
    if (list.indexOf(n) < 0) list.push(n);

    try { localStorage.setItem(GRSS_KEY, JSON.stringify(list)); }
    catch (e) {}

    return list;
  };

})(window);
