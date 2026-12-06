/* ============================================================
   Локальная папка базы — File System Access API
   Работает в Chrome и Edge (Chromium). В Firefox/Safari API нет.

   Даёт администратору:
     • выбрать папку на диске
     • создать структуру базы
     • читать файлы из папки
     • записывать файлы (скачать базу на компьютер)
     • удалять файлы (папки не удаляются)

   Выбранная папка запоминается в IndexedDB, чтобы после
   перезагрузки страницы не выбирать её заново.
   ============================================================ */
(function (global) {
  'use strict';

  var DB_NAME = 'grs-fs';
  var STORE = 'handles';
  var KEY = 'root';
  var BACKUP_KEY = 'backup';

  /* ---------- поддержка API ---------- */
  function supported() {
    return typeof global.showDirectoryPicker === 'function';
  }

  /* ---------- IndexedDB: сохранение handle ---------- */
  function idb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function saveHandle(handle, key) {
    key = key || KEY;
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(handle, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function loadHandle(key) {
    key = key || KEY;
    return idb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(STORE, 'readonly');
        var req = tx.objectStore(STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
    });
  }

  function clearHandle(key) {
    key = key || KEY;
    return idb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      });
    });
  }

  /* ---------- выбор папки ---------- */
  function pickFolder(key, label) {
    if (!supported()) {
      return Promise.reject(new Error(
        'Браузер не поддерживает выбор папки. Откройте сайт в Chrome или Edge.'));
    }
    key = key || KEY;
    return global.showDirectoryPicker({
      mode: 'readwrite',
      id: 'grs-' + key,
      startIn: 'documents'
    }).then(function (handle) {
      return saveHandle(handle, key).then(function () { return handle; });
    });
  }

  /* ---------- проверка разрешения ---------- */
  function ensurePermission(handle, write) {
    if (!handle || !handle.queryPermission) return Promise.resolve(true);
    var opts = { mode: write ? 'readwrite' : 'read' };
    return handle.queryPermission(opts).then(function (state) {
      if (state === 'granted') return true;
      return handle.requestPermission(opts).then(function (s) {
        return s === 'granted';
      });
    });
  }

  /* ---------- структура базы ---------- */
  var STRUCTURE = [
    { dir: 'instructions', title: 'Инструкции по эксплуатации' },
    { dir: 'tk', title: 'Технологические карты' },
    { dir: 'acts', title: 'Акты проверки по ГРС' },
    { dir: 'regulations', title: 'Регламенты и ППР' },
    { dir: 'photos', title: 'Фотографии замечаний' }
  ];

  var README_TEXT = [
    'БАЗА ДОКУМЕНТОВ — Березанское ЛПУМГ',
    '=====================================',
    '',
    'Эта папка связана с сайтом базы.',
    '',
    'Что можно делать:',
    '  • добавлять файлы в любую папку',
    '  • заменять существующие файлы',
    '  • удалять файлы',
    '  • создавать вложенные папки',
    '',
    'ВАЖНО: не удаляйте сами папки — сайт ищет файлы по ним.',
    '',
    'Структура:',
    '  instructions/  — инструкции по эксплуатации (PDF)',
    '  tk/            — технологические карты (XLSX)',
    '  acts/          — акты проверки по ГРС (DOCX)',
    '  regulations/   — регламенты и графики ППР (XLSX)',
    '  photos/        — фотографии замечаний',
    '',
    'После правок откройте сайт, войдите как администратор',
    'и нажмите «Синхронизация с локальной папкой».',
    '',
    'Файлы в подпапках (например acts/Система А/акт.docx)',
    'тоже синхронизируются.',
    ''
  ].join('\r\n');

  /* ---------- создание структуры ---------- */
  function createStructure(root) {
    return STRUCTURE.reduce(function (chain, item) {
      return chain.then(function () {
        return root.getDirectoryHandle(item.dir, { create: true });
      });
    }, Promise.resolve()).then(function () {
      // README в корне
      return root.getFileHandle('ЧИТАТЬ.txt', { create: true }).then(function (fh) {
        return fh.createWritable().then(function (w) {
          return w.write(new Blob([README_TEXT], { type: 'text/plain;charset=utf-8' }))
            .then(function () { return w.close(); });
        });
      });
    });
  }

  /* ---------- запись файла по относительному пути ---------- */
  function writeFile(root, relPath, blob) {
    var parts = String(relPath).split('/').filter(Boolean);
    var fileName = parts.pop();
    if (!fileName) return Promise.reject(new Error('пустой путь'));

    var dirChain = parts.reduce(function (chain, name) {
      return chain.then(function (dir) {
        return dir.getDirectoryHandle(name, { create: true });
      });
    }, Promise.resolve(root));

    return dirChain.then(function (dir) {
      return dir.getFileHandle(fileName, { create: true });
    }).then(function (fh) {
      return fh.createWritable().then(function (w) {
        return w.write(blob).then(function () { return w.close(); });
      });
    });
  }

  /* ---------- чтение всех файлов ---------- */
  function readAll(root, onProgress) {
    var out = [];

    function walk(dir, prefix) {
      var entries = [];
      return dir.values().then(function (it) {
        var chain = Promise.resolve();
        var iterator = it;
        function next() {
          return iterator.next().then(function (res) {
            if (res.done) return entries;
            entries.push(res.value);
            return next();
          });
        }
        return next();
      }).then(function (list) {
        return list.reduce(function (chain, entry) {
          return chain.then(function () {
            if (entry.kind === 'directory') {
              return walk(entry, prefix + entry.name + '/');
            }
            var rel = prefix + entry.name;
            // служебные файлы не синхронизируем
            if (/^ЧИТАТЬ\.txt$/i.test(entry.name)) return null;
            if (/^\./.test(entry.name)) return null;
            if (/^~\$/.test(entry.name)) return null;

            return entry.getFile().then(function (file) {
              out.push({ path: rel, file: file, size: file.size });
              if (onProgress) onProgress(out.length, rel);
              return null;
            });
          });
        }, Promise.resolve());
      });
    }

    return walk(root, '').then(function () { return out; });
  }

  /* ---------- удаление файла ---------- */
  function removeFile(root, relPath) {
    var parts = String(relPath).split('/').filter(Boolean);
    var fileName = parts.pop();
    var dirChain = parts.reduce(function (chain, name) {
      return chain.then(function (dir) {
        return dir.getDirectoryHandle(name, { create: false });
      });
    }, Promise.resolve(root));

    return dirChain.then(function (dir) {
      return dir.removeEntry(fileName, { recursive: false });
    });
  }

  /* ---------- служебное ---------- */
  function folderName(handle) {
    return handle && handle.name ? handle.name : '';
  }

  global.LocalFS = {
    supported: supported,
    pickFolder: pickFolder,
    loadHandle: loadHandle,
    saveHandle: saveHandle,
    clearHandle: clearHandle,
    ensurePermission: ensurePermission,
    createStructure: createStructure,
    writeFile: writeFile,
    readAll: readAll,
    removeFile: removeFile,
    folderName: folderName,
    STRUCTURE: STRUCTURE,
    BACKUP_KEY: BACKUP_KEY
  };
})(window);
