/* ============================================================
   АКТЫ В БРАУЗЕРЕ / ПРИЛОЖЕНИИ
   • Когда нет локального сервера (интернет-сайт, приложение),
     акты сохраняются в IndexedDB устройства
   • Их видно в списке «Печать актов в PDF»
   • «Обновить» перечитывает их
   ============================================================ */
(function (global) {
  'use strict';

  var DB_NAME = 'grs_acts';
  var DB_VER = 1;
  var STORE = 'files';

  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error('нет IndexedDB'));
        return;
      }

      var req = indexedDB.open(DB_NAME, DB_VER);

      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          var st = db.createObjectStore(STORE, { keyPath: 'id' });
          st.createIndex('grs', 'grs', { unique: false });
        }
      };

      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });

    return dbPromise;
  }

  function tx(mode) {
    return openDB().then(function (db) {
      return db.transaction(STORE, mode).objectStore(STORE);
    });
  }

  /* список актов */
  function list() {
    return tx('readonly').then(function (store) {
      return new Promise(function (resolve, reject) {
        var req = store.getAll();

        req.onsuccess = function () {
          var rows = (req.result || []).map(function (x) {
            return {
              grs: x.grs,
              system: x.system,
              month: x.month,
              year: x.year,
              file: x.file,
              how: 'устройство',
              device: true,
              id: x.id
            };
          });
          resolve(rows);
        };

        req.onerror = function () { resolve([]); };
      });
    }).catch(function () { return []; });
  }

  /* сохранить файл */
  function save(blob, meta) {
    return tx('readwrite').then(function (store) {
      return new Promise(function (resolve, reject) {
        var id = [meta.year, meta.grs, meta.month, meta.file].join('|');

        var rec = {
          id: id,
          grs: meta.grs,
          system: meta.system || '',
          month: meta.month,
          year: meta.year,
          file: meta.file,
          blob: blob,
          created: new Date().toISOString()
        };

        var req = store.put(rec);

        req.onsuccess = function () { resolve(rec); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* получить файл */
  function get(meta) {
    return tx('readonly').then(function (store) {
      return new Promise(function (resolve) {
        var id = [meta.year, meta.grs, meta.month, meta.file].join('|');
        var req = store.get(id);

        req.onsuccess = function () {
          resolve(req.result ? req.result.blob : null);
        };
        req.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  /* удалить */
  function remove(meta) {
    return tx('readwrite').then(function (store) {
      return new Promise(function (resolve) {
        var id = [meta.year, meta.grs, meta.month, meta.file].join('|');
        var req = store.delete(id);

        req.onsuccess = function () { resolve(true); };
        req.onerror = function () { resolve(false); };
      });
    }).catch(function () { return false; });
  }

  function count() {
    return list().then(function (rows) { return rows.length; });
  }

  global.ActsCloud = {
    list: list,
    save: save,
    get: get,
    remove: remove,
    count: count
  };

})(window);
