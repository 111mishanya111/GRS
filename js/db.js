/* ============================================================
   Синхронизация с Supabase
   Работает через REST API (fetch) — без внешних библиотек.
   Если ключи не заданы — приложение работает на localStorage.
   ============================================================ */
(function (global) {
  'use strict';

  var cfg = {
    url: '',
    key: '',
    bucket: 'photos'
  };

  function loadConfig() {
    // URL и ключ — из config.js (публичные)
    if (global.SUPABASE_CONFIG) {
      if (global.SUPABASE_CONFIG.url) {
        cfg.url = String(global.SUPABASE_CONFIG.url).replace(/\/+$/, '');
      }
      if (global.SUPABASE_CONFIG.key) {
        cfg.key = String(global.SUPABASE_CONFIG.key).trim();
      }
      if (global.SUPABASE_CONFIG.bucket) {
        cfg.bucket = global.SUPABASE_CONFIG.bucket;
      }
    }
    // переопределение из localStorage (если админ ввёл другой ключ)
    var saved = Store.getSupabase();
    if (saved) {
      if (saved.url) cfg.url = String(saved.url).replace(/\/+$/, '');
      if (saved.key) cfg.key = String(saved.key).trim();
    }
    return cfg;
  }

  function configured() {
    // ленивая подгрузка: если конфиг ещё не читали — читаем сейчас
    if (!cfg.url || !cfg.key) {
      try { loadConfig(); } catch (e) { /* Store может быть недоступен */ }
    }
    return !!(cfg.url && cfg.key);
  }

  /* ---------- базовый запрос ---------- */
  function api(path, opts) {
    opts = opts || {};
    var headers = {
      'apikey': cfg.key,
      'Authorization': 'Bearer ' + cfg.key
    };
    if (opts.body && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      headers['Prefer'] = opts.prefer || 'return=representation';
    }
    if (opts.headers) {
      Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    }

    var ctrl = null;
    var timer = null;

    try {
      if (typeof AbortController !== 'undefined') {
        ctrl = new AbortController();
        timer = setTimeout(function () { ctrl.abort(); }, 4000);
      }
    } catch (e) {}

    var init = {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body
    };

    if (ctrl) init.signal = ctrl.signal;

    return fetch(cfg.url + path, init).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) {
        return r.text().then(function (t) {
          throw new Error('Supabase ' + r.status + ': ' + t.slice(0, 200));
        });
      }
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('application/json') === -1) return null;
      return r.json();
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }

  /* ============================================================
     ЗАМЕЧАНИЯ
     ============================================================ */
  var Notes = {
    list: function () {
      if (!configured()) return Promise.resolve(Store.getNotes());
      return api('/rest/v1/notes?select=*&order=created_at.desc')
        .then(function (rows) {
          return (rows || []).map(fromDb);
        });
    },

    add: function (note) {
      if (!configured()) {
        var saved = Store.addNote(note);
        return Promise.resolve(saved);
      }
      var row = {
        grs: note.grs,
        note_date: note.date || new Date().toISOString().slice(0, 10),
        text: note.text,
        author: note.author,
        photo_path: note.photoPath || null,
        status: 'open'
      };
      return api('/rest/v1/notes', { method: 'POST', body: JSON.stringify(row) })
        .then(function (rows) { return fromDb(rows[0]); });
    },

    close: function (id, closedBy, photoPath) {
      if (!configured()) {
        return Promise.resolve(Store.updateNote(id, {
          status: 'closed',
          closedDate: new Date().toISOString(),
          closedBy: closedBy
        }));
      }
      return api('/rest/v1/notes?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'closed',
          closed_date: new Date().toISOString(),
          closed_by: closedBy,
          photo_path: null
        })
      }).then(function (rows) {
        // фото удаляем после успешного снятия — история остаётся текстовой
        if (photoPath) {
          Photos.remove(photoPath).catch(function (e) {
            console.warn('фото не удалено:', e.message);
          });
        }
        return rows && rows[0] ? fromDb(rows[0]) : null;
      });
    },

    remove: function (id) {
      if (!configured()) return Promise.resolve(Store.deleteNote(id));
      return api('/rest/v1/notes?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
    }
  };

  function fromDb(r) {
    return {
      id: r.id,
      grs: r.grs,
      date: r.note_date,
      text: r.text,
      author: r.author,
      photoPath: r.photo_path,
      photo: r.photo_path ? photoUrl(r.photo_path) : '',
      status: r.status,
      closedDate: r.closed_date,
      closedBy: r.closed_by,
      created: r.created_at
    };
  }

  /* ============================================================
     ФОТО
     ============================================================ */
  function photoUrl(path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    if (!configured()) return '';
    return cfg.url + '/storage/v1/object/public/' + cfg.bucket + '/' + encodePath(path);
  }

  /* Кодирует путь посегментно: слэши остаются слэшами,
     кириллица и пробелы — в %XX. */
  function encodePath(path) {
    return String(path).split('/').map(function (seg) {
      return encodeURIComponent(seg);
    }).join('/');
  }

  /* Транслитерация — чтобы имена папок были ASCII и не ломали URL. */
  var TRANSLIT = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z',
    'и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r',
    'с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'c','ч':'ch','ш':'sh','щ':'sch',
    'ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
    'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Е':'E','Ё':'E','Ж':'Zh','З':'Z',
    'И':'I','Й':'Y','К':'K','Л':'L','М':'M','Н':'N','О':'O','П':'P','Р':'R',
    'С':'S','Т':'T','У':'U','Ф':'F','Х':'H','Ц':'C','Ч':'Ch','Ш':'Sh','Щ':'Sch',
    'Ъ':'','Ы':'Y','Ь':'','Э':'E','Ю':'Yu','Я':'Ya'
  };

  function slugify(str) {
    var s = String(str || '');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      out += (TRANSLIT[ch] !== undefined ? TRANSLIT[ch] : ch);
    }
    out = out.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/_+/g, '_');
    out = out.replace(/^_|_$/g, '');
    return out || 'obshie';
  }

  var Photos = {
    upload: function (file, grs) {
      if (!configured()) {
        return Promise.reject(new Error('Supabase не настроен'));
      }
      var ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      if (!/^(jpg|jpeg|png|webp|gif|bmp|heic)$/.test(ext)) ext = 'jpg';

      var folder = slugify(grs);
      var name = Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      var path = folder + '/' + name;

      var fd = new FormData();
      fd.append('file', file);

      return fetch(cfg.url + '/storage/v1/object/' + cfg.bucket + '/' + encodePath(path), {
        method: 'POST',
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key,
          'x-upsert': 'false'
        },
        body: fd
      }).then(function (r) {
        if (!r.ok) {
          return r.text().then(function (t) {
            throw new Error('Загрузка фото: ' + r.status + ' ' + t.slice(0, 150));
          });
        }
        return { path: path, url: photoUrl(path) };
      });
    },

    remove: function (path) {
      if (!configured() || !path) return Promise.resolve(true);
      if (/^https?:\/\//i.test(path)) {
        var m = path.split('/object/public/' + cfg.bucket + '/');
        if (m.length < 2) return Promise.resolve(true);
        path = decodeURIComponent(m[1]);
      }
      return fetch(cfg.url + '/storage/v1/object/' + cfg.bucket + '/' + encodePath(path), {
        method: 'DELETE',
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key
        }
      }).then(function (r) { return r.ok; });
    }
  };

  /* ============================================================
     ТЕХНИЧЕСКОЕ ОБСЛУЖИВАНИЕ
     ============================================================ */
  /* доп.данные ТО, которых нет в БД — в localStorage */
  function toExtraKey(r) {
    return [r.grs, r.system, r.work_date].join('|');
  }

  function extra(r) {
    try {
      var raw = localStorage.getItem('grs_to_extra');
      if (!raw) return null;
      var map = JSON.parse(raw);
      return map[toExtraKey(r)] || null;
    } catch (e) { return null; }
  }

  /* облачный запрос с ограничением по времени */
  function apiTimeout(path, opts, ms) {
    var limit = ms || 4000;

    return new Promise(function (resolve, reject) {
      var done = false;

      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error('таймаут сети'));
      }, limit);

      api(path, opts).then(function (r) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(r);
      }).catch(function (e) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  var TO = {
    /* локальные записи + облачные (облако не блокирует) */
    list: function () {
      var local = Store.getTO() || [];

      if (!configured()) return Promise.resolve(local);

      return new Promise(function (resolve) {
        var settled = false;

        function finish(arr) {
          if (settled) return;
          settled = true;
          resolve(arr);
        }

        // если облако молчит — не ждём дольше секунды
        var timer = setTimeout(function () { finish(local); }, 900);

        apiTimeout('/rest/v1/to_records?select=*&order=work_date.desc')
          .then(function (rows) {
            clearTimeout(timer);

            var cloud = (rows || []).map(function (r) {
              return {
                id: r.id,
                grs: r.grs,
                system: r.system,
                date: r.work_date,
                who: r.who,
                operator: r.operator,
                note: r.note,
                toKind: (extra(r) || {}).toKind || '',
                works: (extra(r) || {}).works || '',
                conclusion: (extra(r) || {}).conclusion || '',
                created: r.created_at,
                cloud: true
              };
            });

            // объединяем без дублей (ГРС + система + дата)
            var seen = {};
            var out = [];

            function push(x) {
              var k = [x.grs, x.system, x.date].join('|');
              if (seen[k]) return;
              seen[k] = 1;
              out.push(x);
            }

            cloud.forEach(push);
            local.forEach(push);

            finish(out);
          })
          .catch(function () {
            clearTimeout(timer);
            finish(local);
          });
      });
    },

    add: function (rec) {
      // всегда сохраняем локально — работает без интернета
      var saved = Store.addTO(rec);

      if (!configured()) return Promise.resolve(saved);

      return apiTimeout('/rest/v1/to_records', {
        method: 'POST',
        body: JSON.stringify({
          grs: rec.grs,
          system: rec.system,
          work_date: rec.date || new Date().toISOString().slice(0, 10),
          who: rec.who,
          operator: rec.operator || null,
          note: rec.note || null
        })
      }, 5000)
        .then(function (rows) {
          var row = rows && rows[0] ? rows[0] : null;

          // если облако вернуло свой id — обновляем локальную запись,
          // чтобы удаление по id находило её и локально
          if (row && row.id && row.id !== saved.id) {
            var arr = Store.getTO();

            arr.forEach(function (x) {
              if (x.id === saved.id) x.id = row.id;
            });

            Store.saveTO(arr);
          }

          return row || saved;
        })
        .catch(function () { return saved; });
    },

    remove: function (id) {
      Store.removeTO(id);

      if (!configured()) return Promise.resolve(true);
      if (!id) return Promise.resolve(true);

      return apiTimeout('/rest/v1/to_records?id=eq.' +
                        encodeURIComponent(id), {
        method: 'DELETE'
      }, 5000)
        .then(function () { return true; })
        .catch(function () { return true; });
    }
  };

  /* ============================================================
     ПРИВЯЗКА
     ============================================================ */
  var Bindings = {
    list: function () {
      if (!configured()) return Promise.resolve(Store.getBindings());
      return api('/rest/v1/bindings?select=*')
        .then(function (rows) {
          return (rows || []).map(function (r) {
            return { id: r.id, grs: r.grs, file: r.file_name, added: r.created_at };
          });
        });
    },

    add: function (grs, file) {
      if (!configured()) return Promise.resolve(Store.addBinding(grs, file));
      return api('/rest/v1/bindings', {
        method: 'POST',
        body: JSON.stringify({ grs: grs, file_name: file })
      }).then(function () { return true; })
        .catch(function () { return false; });
    },

    remove: function (grs, file) {
      if (!configured()) {
        return Promise.resolve(Store.removeBinding(grs, file));
      }
      return api('/rest/v1/bindings?grs=eq.' + encodeURIComponent(grs) +
                 '&file_name=eq.' + encodeURIComponent(file), {
        method: 'DELETE'
      }).then(function () { return true; })
        .catch(function () { return false; });
    }
  };

  /* ============================================================
     ПРИБОРЫ (поверка) — редактирование администратором
     ============================================================ */
  var DEVICE_FIELDS = [
    'name', 'serial', 'type', 'resp', 'comment', 'object', 'grs',
    'gosreestr', 'date', 'valid', 'cert', 'card', 'card_reestr',
    'match', 'card_type', 'verifier', 'owner', 'year', 'note'
  ];

  function toDeviceRow(d) {
    var row = { id: d.id, edited: true, deleted: false,
                updated_at: new Date().toISOString() };
    DEVICE_FIELDS.forEach(function (k) {
      row[k] = d[k] == null ? '' : String(d[k]);
    });
    return row;
  }

  var Devices = {
    /* все записи, включая помеченные удалёнными */
    list: function () {
      if (!configured()) return Promise.resolve([]);
      return api('/rest/v1/devices?select=*&order=name.asc')
        .then(function (rows) { return rows || []; })
        .catch(function () { return []; });
    },

    add: function (d) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      var row = toDeviceRow(d);
      return api('/rest/v1/devices', {
        method: 'POST',
        body: JSON.stringify(row)
      }).then(function (rows) { return rows && rows[0] ? rows[0] : row; });
    },

    update: function (id, patch) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      /* PATCH отправляет ТОЛЬКО переданные поля —
         иначе незаполненные затрут существующие данные */
      var row = { updated_at: new Date().toISOString(), edited: true };
      Object.keys(patch || {}).forEach(function (k) {
        if (k === 'id' || k === 'deleted' || k === 'edited') return;
        row[k] = patch[k] == null ? '' : String(patch[k]);
      });
      return api('/rest/v1/devices?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify(row)
      }).then(function (rows) { return rows && rows[0] ? rows[0] : row; });
    },

    /* мягкое удаление: помечаем deleted, чтобы вернуть можно было */
    remove: function (id) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return api('/rest/v1/devices?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ deleted: true, updated_at: new Date().toISOString() })
      }).then(function () { return true; });
    },

    restore: function (id) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return api('/rest/v1/devices?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ deleted: false, updated_at: new Date().toISOString() })
      }).then(function () { return true; });
    },

    /* полная замена: загрузить весь список из data.json */
    seed: function (list, onProgress) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      var done = 0;
      var chunk = 100;
      var chunks = [];
      for (var i = 0; i < list.length; i += chunk) {
        chunks.push(list.slice(i, i + chunk));
      }

      return chunks.reduce(function (chain, part) {
        return chain.then(function () {
          var rows = part.map(function (d) {
            var row = toDeviceRow(d);
            row.edited = false;   // из data.json, не менялось на сайте
            return row;
          });
          return api('/rest/v1/devices?on_conflict=id', {
            method: 'POST',
            prefer: 'return=minimal,resolution=merge-duplicates',
            body: JSON.stringify(rows)
          }).then(function () {
            done += part.length;
            if (onProgress) onProgress(done, list.length);
          });
        });
      }, Promise.resolve()).then(function () { return done; });
    }
  };

  /* ============================================================
     ФАЙЛЫ ДОКУМЕНТОВ — загрузка, замена, удаление
     ============================================================ */
  var DocFiles = {
    bucket: 'docs',

    upload: function (path, file, onProgress) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      var fd = new FormData();
      fd.append('file', file, file.name);

      return fetch(cfg.url + '/storage/v1/object/' + DocFiles.bucket + '/' +
                   encodePath(path), {
        method: 'POST',
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key,
          'x-upsert': 'true'
        },
        body: fd
      }).then(function (r) {
        if (!r.ok) {
          return r.text().then(function (t) {
            throw new Error('загрузка ' + r.status + ': ' + t.slice(0, 150));
          });
        }
        return true;
      });
    },

    remove: function (path) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return fetch(cfg.url + '/storage/v1/object/' + DocFiles.bucket + '/' +
                   encodePath(path), {
        method: 'DELETE',
        headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key }
      }).then(function (r) { return r.ok; });
    },

    url: function (path) {
      if (!configured()) return '';
      return cfg.url + '/storage/v1/object/public/' + DocFiles.bucket + '/' +
             encodePath(path);
    }
  };

  /* ============================================================
     ЖУРНАЛЫ И ФОРМУЛЯРЫ
     ============================================================ */
  var Journals = {
    list: function () {
      if (!configured()) return Promise.resolve([]);
      return api('/rest/v1/journals?select=*&order=sort_order.asc,title.asc')
        .then(function (rows) { return rows || []; })
        .catch(function () { return []; });
    },

    add: function (j) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      var row = {
        kind: j.kind || 'journal',
        system: j.system || '',
        grs: j.grs || '',
        title: j.title || '',
        file_path: j.file_path || '',
        storage_path: j.storage_path || '',
        size_bytes: j.size_bytes || 0,
        mime: j.mime || '',
        notes: j.notes || '',
        sort_order: j.sort_order || 100,
        updated_at: new Date().toISOString()
      };
      return api('/rest/v1/journals', {
        method: 'POST',
        body: JSON.stringify(row)
      }).then(function (rows) { return rows && rows[0] ? rows[0] : row; });
    },

    update: function (id, patch) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      patch.updated_at = new Date().toISOString();
      return api('/rest/v1/journals?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify(patch)
      }).then(function (rows) { return rows && rows[0] ? rows[0] : patch; });
    },

    remove: function (id) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return api('/rest/v1/journals?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE'
      }).then(function () { return true; });
    }
  };

  /* ============================================================
     ПРОВЕРКИ ФГИС АРШИН
     ============================================================ */
  var Fgis = {
    list: function () {
      if (!configured()) return Promise.resolve([]);
      return api('/rest/v1/fgis_checks?select=*')
        .then(function (rows) { return rows || []; })
        .catch(function () { return []; });
    },

    save: function (check) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      var row = {
        device_id: check.device_id,
        status: check.status || 'unknown',
        found_type: check.found_type || '',
        found_serial: check.found_serial || '',
        found_owner: check.found_owner || '',
        found_date: check.found_date || '',
        found_valid: check.found_valid || '',
        found_cert: check.found_cert || '',
        found_gosreestr: check.found_gosreestr || '',
        message: check.message || '',
        checked_at: new Date().toISOString()
      };
      return api('/rest/v1/fgis_checks?on_conflict=device_id', {
        method: 'POST',
        prefer: 'return=representation,resolution=merge-duplicates',
        body: JSON.stringify(row)
      }).then(function (rows) { return rows && rows[0] ? rows[0] : row; });
    },

    remove: function (deviceId) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return api('/rest/v1/fgis_checks?device_id=eq.' + encodeURIComponent(deviceId), {
        method: 'DELETE'
      }).then(function () { return true; });
    },

    /* ссылка на поиск в ФГИС по типу и номеру */
    searchUrl: function (type, serial, owner) {
      var q = [];
      if (serial) q.push(encodeURIComponent(serial));
      if (type) q.push(encodeURIComponent(type));
      // публичный поиск по результатам поверки
      return 'https://fgis.gost.ru/fundmetrology/cm/results?q=' +
             encodeURIComponent([serial, type].filter(Boolean).join(' '));
    },

    /* прямая ссылка на карточку по свидетельству */
    certUrl: function (cert) {
      if (!cert) return '';
      var m = /([0-9]{6,})/.exec(String(cert));
      if (!m) return '';
      return 'https://fgis.gost.ru/fundmetrology/cm/results/1-' + m[1];
    },

    /* ---------- локальный индекс ---------- */

    /* скачанные файлы */
    listFiles: function () {
      if (!configured()) return Promise.resolve([]);
      return api('/rest/v1/fgis_files?select=*&order=imported_at.desc')
        .then(function (rows) { return rows || []; })
        .catch(function () { return []; });
    },

    saveFile: function (f) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return api('/rest/v1/fgis_files?on_conflict=filename', {
        method: 'POST',
        prefer: 'return=representation,resolution=merge-duplicates',
        body: JSON.stringify({
          filename: f.filename,
          kind: f.kind || 'delta',
          records_count: f.records_count || 0,
          total_rows: f.total_rows || 0,
          imported_by: f.imported_by || ''
        })
      }).then(function (rows) { return rows && rows[0] ? rows[0] : f; });
    },

    removeFile: function (filename) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      return Promise.all([
        api('/rest/v1/fgis_files?filename=eq.' + encodeURIComponent(filename), {
          method: 'DELETE'
        }),
        api('/rest/v1/fgis_records?source_file=eq.' + encodeURIComponent(filename), {
          method: 'DELETE'
        })
      ]).then(function () { return true; });
    },

    /* найденные поверки */
    listRecords: function () {
      if (!configured()) return Promise.resolve([]);
      return api('/rest/v1/fgis_records?select=*&order=date.desc')
        .then(function (rows) { return rows || []; })
        .catch(function () { return []; });
    },

    recordsOfDevice: function (deviceId) {
      if (!configured()) return Promise.resolve([]);
      return api('/rest/v1/fgis_records?device_id=eq.' +
                 encodeURIComponent(deviceId) + '&order=date.desc')
        .then(function (rows) { return rows || []; })
        .catch(function () { return []; });
    },

    /* пакетное сохранение найденных записей */
    saveRecords: function (rows, sourceFile) {
      if (!configured()) return Promise.reject(new Error('Supabase не настроен'));
      if (!rows || !rows.length) return Promise.resolve(0);

      var chunk = 200;
      var parts = [];
      for (var i = 0; i < rows.length; i += chunk) {
        parts.push(rows.slice(i, i + chunk));
      }

      var done = 0;
      return parts.reduce(function (chain, part) {
        return chain.then(function () {
          var payload = part.map(function (r) {
            return {
              device_id: r.device_id || '',
              serial: r.serial || '',
              type: r.type || '',
              registry: r.registry || '',
              verifier: r.verifier || '',
              date: r.date || '',
              valid: r.valid || '',
              cert: r.cert || '',
              vri_id: r.vri_id || '',
              source_file: sourceFile || '',
              updated_at: new Date().toISOString()
            };
          });
          return api('/rest/v1/fgis_records', {
            method: 'POST',
            prefer: 'return=minimal',
            body: JSON.stringify(payload)
          }).then(function () { done += part.length; });
        });
      }, Promise.resolve()).then(function () { return done; });
    }
  };

  /* ============================================================
     ПРОВЕРКА ПОДКЛЮЧЕНИЯ
     ============================================================ */
  function test() {
    if (!configured()) {
      return Promise.resolve({ ok: false, error: 'Ключи не заданы' });
    }
    return api('/rest/v1/notes?select=id&limit=1')
      .then(function () { return { ok: true }; })
      .catch(function (e) { return { ok: false, error: e.message }; });
  }

  global.Api = {
    loadConfig: loadConfig,
    configured: configured,
    test: test,
    notes: Notes,
    photos: Photos,
    to: TO,
    bindings: Bindings,
    devices: Devices,
    files: DocFiles,
    journals: Journals,
    fgis: Fgis,
    photoUrl: photoUrl
  };

  // читаем конфиг сразу при загрузке модуля
  try { loadConfig(); } catch (e) { console.warn('конфиг Supabase:', e.message); }
})(window);
