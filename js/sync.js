/* ============================================================
   Синхронизация документов и бэкап сайта

   Документы: локальная папка → Supabase Storage (корзина docs)
              + манифест в таблице documents
   Бэкап:     снимок манифеста + замечаний + ТО + привязок
              в таблицу backups, восстановление из снимка
   ============================================================ */
(function (global) {
  'use strict';

  function cfg() {
    var c = global.SUPABASE_CONFIG || {};
    return {
      url: String(c.url || '').replace(/\/+$/, ''),
      key: String(c.key || '').trim(),
      bucket: 'docs'
    };
  }

  function encodePath(path) {
    return String(path).split('/').map(function (s) {
      return encodeURIComponent(s);
    }).join('/');
  }

  function api(path, opts) {
    opts = opts || {};
    var c = cfg();
    var headers = {
      'apikey': c.key,
      'Authorization': 'Bearer ' + c.key
    };
    if (opts.body && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      headers['Prefer'] = opts.prefer || 'return=representation';
    }
    if (opts.headers) {
      Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    }
    return fetch(c.url + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          throw new Error('HTTP ' + r.status + ': ' + t.slice(0, 200));
        });
      }
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('application/json') === -1) return null;
      return r.json();
    });
  }

  /* ---------- SHA-256 файла ---------- */
  function sha256(file) {
    return file.arrayBuffer().then(function (buf) {
      return crypto.subtle.digest('SHA-256', buf);
    }).then(function (hash) {
      var arr = new Uint8Array(hash);
      var s = '';
      for (var i = 0; i < arr.length; i++) {
        s += arr[i].toString(16).padStart(2, '0');
      }
      return s;
    });
  }

  /* ============================================================
     ДОКУМЕНТЫ
     ============================================================ */
  var Documents = {
    /* манифест с сервера */
    list: function () {
      return api('/rest/v1/documents?select=*&order=folder.asc,name.asc')
        .then(function (rows) { return rows || []; });
    },

    /* публичный адрес файла */
    publicUrl: function (storagePath) {
      var c = cfg();
      if (!c.url) return '';
      return c.url + '/storage/v1/object/public/' + c.bucket + '/' +
             encodePath(storagePath);
    },

    /* загрузка одного файла в Storage */
    upload: function (storagePath, file) {
      var c = cfg();
      var fd = new FormData();
      fd.append('file', file, file.name);
      return fetch(c.url + '/storage/v1/object/' + c.bucket + '/' +
                   encodePath(storagePath), {
        method: 'POST',
        headers: {
          'apikey': c.key,
          'Authorization': 'Bearer ' + c.key,
          'x-upsert': 'true'
        },
        body: fd
      }).then(function (r) {
        if (!r.ok) {
          return r.text().then(function (t) {
            throw new Error('загрузка ' + r.status + ': ' + t.slice(0, 120));
          });
        }
        return true;
      });
    },

    /* запись строки манифеста */
    upsert: function (row) {
      return api('/rest/v1/documents?on_conflict=path', {
        method: 'POST',
        prefer: 'return=representation,resolution=merge-duplicates',
        body: JSON.stringify(row)
      });
    },

    remove: function (path) {
      return api('/rest/v1/documents?path=eq.' + encodeURIComponent(path), {
        method: 'DELETE'
      });
    },

    /* удаление файла из Storage */
    deleteFile: function (storagePath) {
      var c = cfg();
      return fetch(c.url + '/storage/v1/object/' + c.bucket + '/' +
                   encodePath(storagePath), {
        method: 'DELETE',
        headers: { 'apikey': c.key, 'Authorization': 'Bearer ' + c.key }
      }).then(function (r) { return r.ok; });
    },

    /* ---------- синхронизация ---------- */
    /* files: [{ path, file, size }] из LocalFS.readAll */
    sync: function (files, onProgress) {
      var c = cfg();
      if (!c.url || !c.key) {
        return Promise.reject(new Error('Supabase не настроен'));
      }

      var stats = { added: 0, updated: 0, skipped: 0, removed: 0, errors: [] };
      var existing = {};

      return Documents.list().then(function (rows) {
        rows.forEach(function (r) { existing[r.path] = r; });

        var chain = Promise.resolve();
        var localPaths = {};

        files.forEach(function (item, idx) {
          chain = chain.then(function () {
            var rel = item.path;
            localPaths[rel] = true;
            var folder = rel.indexOf('/') > 0 ? rel.split('/')[0] : 'root';
            var name = rel.split('/').pop();

            if (onProgress) onProgress(idx + 1, files.length, rel, 'проверка');

            return sha256(item.file).then(function (hash) {
              var prev = existing[rel];
              if (prev && prev.hash === hash && prev.size_bytes === item.size) {
                stats.skipped++;
                return null;
              }
              if (onProgress) onProgress(idx + 1, files.length, rel, 'загрузка');

              var storagePath = rel;
              return Documents.upload(storagePath, item.file).then(function () {
                return Documents.upsert({
                  path: rel,
                  folder: folder,
                  name: name,
                  size_bytes: item.size,
                  mime: item.file.type || guessMime(name),
                  hash: hash,
                  storage_path: storagePath,
                  updated_at: new Date().toISOString()
                });
              }).then(function () {
                if (prev) stats.updated++; else stats.added++;
              });
            }).catch(function (e) {
              stats.errors.push(rel + ': ' + e.message);
            });
          });
        });

        return chain.then(function () {
          // файлы, которых больше нет в локальной папке — убираем с сервера
          var gone = Object.keys(existing).filter(function (p) { return !localPaths[p]; });
          return gone.reduce(function (ch, p) {
            return ch.then(function () {
              if (onProgress) onProgress(0, 0, p, 'удаление');
              return Documents.deleteFile(existing[p].storage_path)
                .then(function () { return Documents.remove(p); })
                .then(function () { stats.removed++; })
                .catch(function () {});
            });
          }, Promise.resolve());
        });
      }).then(function () { return stats; });
    }
  };

  function guessMime(name) {
    var ext = String(name).split('.').pop().toLowerCase();
    var map = {
      pdf: 'application/pdf',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      xls: 'application/vnd.ms-excel',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      doc: 'application/msword',
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
      txt: 'text/plain', csv: 'text/csv', zip: 'application/zip'
    };
    return map[ext] || 'application/octet-stream';
  }

  /* ============================================================
     БЭКАП
     ============================================================ */
  var Backup = {
    /* ---------- что можно сохранить ---------- */
    PARTS: [
      { id: 'documents', title: 'Документы', desc: 'список файлов, пути и хеши' },
      { id: 'files',     title: 'Файлы документов', desc: 'PDF, XLSX, DOCX — содержимое' },
      { id: 'notes',     title: 'Замечания', desc: 'с фотографиями' },
      { id: 'to',        title: 'Записи ТО', desc: 'журнал технического обслуживания' },
      { id: 'bindings',  title: 'Привязки сканов', desc: 'связи документов с ГРС' },
      { id: 'settings',  title: 'Пароли и настройки', desc: 'роли, ключи доступа' }
    ],

    /* ---------- снимок выбранных данных ---------- */
    snapshot: function (parts, onProgress) {
      parts = parts || {};
      var snap = { created_at: new Date().toISOString(), parts: Object.keys(parts) };
      var chain = Promise.resolve();

      if (parts.documents) {
        chain = chain.then(function () {
          if (onProgress) onProgress('Читаю список документов…');
          return Documents.list();
        }).then(function (docs) {
          snap.documents = docs || [];
        });
      }

      if (parts.notes) {
        chain = chain.then(function () {
          if (onProgress) onProgress('Читаю замечания…');
          return api('/rest/v1/notes?select=*');
        }).then(function (rows) {
          snap.notes = rows || [];
        });
      }

      if (parts.to) {
        chain = chain.then(function () {
          if (onProgress) onProgress('Читаю записи ТО…');
          return api('/rest/v1/to_records?select=*');
        }).then(function (rows) {
          snap.to_records = rows || [];
        });
      }

      if (parts.bindings) {
        chain = chain.then(function () {
          if (onProgress) onProgress('Читаю привязки…');
          return api('/rest/v1/bindings?select=*');
        }).then(function (rows) {
          snap.bindings = rows || [];
        });
      }

      if (parts.settings) {
        chain = chain.then(function () {
          if (onProgress) onProgress('Читаю настройки…');
          snap.settings = {
            passwords: Store.getPasswords(),
            disk: Store.getDiskUrl ? Store.getDiskUrl() : '',
            supabase: Store.getSupabase()
          };
        });
      }

      return chain.then(function () { return snap; });
    },

    /* ---------- создание бэкапа ---------- */
    /* opts: { parts:{...}, folder: handle|null, label } */
    create: function (opts, onProgress) {
      opts = opts || {};
      var parts = opts.parts || { documents: true, notes: true, to: true, bindings: true };

      var snap = null;
      var folder = opts.folder || null;

      return Backup.snapshot(parts, onProgress).then(function (s) {
        snap = s;

        // 1. файлы документов в локальную папку
        if (folder && parts.files) {
          return Backup.saveFiles(folder, s.documents || [], onProgress)
            .then(function (n) {
              snap.files_saved = n;
              return n;
            });
        }
        return 0;
      }).then(function (savedFiles) {
        // 2. JSON-снимок в локальную папку
        var json = JSON.stringify(snap, null, 2);
        var name = 'backup-' + stamp() + '.json';

        if (folder) {
          if (onProgress) onProgress('Сохраняю снимок в папку…');
          return LocalFS.writeFile(folder, name,
            new Blob([json], { type: 'application/json' }))
            .then(function () { return { name: name, size: json.length }; });
        }
        return { name: name, size: json.length };
      }).then(function (file) {
        // 3. запись в облако
        if (onProgress) onProgress('Записываю бэкап на сервер…');
        return api('/rest/v1/backups', {
          method: 'POST',
          body: JSON.stringify({
            label: opts.label || ('Бэкап ' + new Date().toLocaleString('ru-RU')),
            kind: opts.kind || 'manual',
            payload: snap,
            files_count: (snap.documents || []).length,
            size_bytes: file.size
          })
        }).then(function (rows) {
          return {
            row: rows && rows[0] ? rows[0] : null,
            file: file,
            savedFiles: snap.files_saved || 0,
            savedToFolder: !!folder
          };
        });
      });
    },

    /* скачивание файлов документов в папку */
    saveFiles: function (folder, docs, onProgress) {
      if (!docs.length) return Promise.resolve(0);

      var done = 0, failed = 0;
      return docs.reduce(function (chain, d) {
        return chain.then(function () {
          var url = Documents.publicUrl(d.storage_path);
          return fetch(url).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.blob();
          }).then(function (blob) {
            return LocalFS.writeFile(folder, 'files/' + d.path, blob);
          }).then(function () {
            done++;
            if (onProgress) {
              onProgress('Файлы: ' + done + ' из ' + docs.length + ' — ' + d.name,
                         done * 100 / docs.length);
            }
          }).catch(function () { failed++; });
        });
      }, Promise.resolve()).then(function () { return done; });
    },

    list: function () {
      return api('/rest/v1/backups?select=id,label,kind,files_count,size_bytes,created_at' +
                 '&order=created_at.desc&limit=50')
        .then(function (rows) { return rows || []; });
    },

    get: function (id) {
      return api('/rest/v1/backups?id=eq.' + encodeURIComponent(id) + '&select=*')
        .then(function (rows) { return rows && rows[0] ? rows[0] : null; });
    },

    /* восстановление */
    restore: function (id) {
      return Backup.get(id).then(function (row) {
        if (!row) throw new Error('бэкап не найден');
        var snap = row.payload || {};
        var result = { documents: 0, notes: 0, to: 0, bindings: 0, settings: false };
        var chain = Promise.resolve();

        // документы
        if (snap.documents) {
          chain = chain.then(function () {
            return api('/rest/v1/documents?path=neq.', { method: 'DELETE' })
              .catch(function () { return null; });
          });
          (snap.documents || []).forEach(function (d) {
            chain = chain.then(function () {
              return Documents.upsert({
                path: d.path, folder: d.folder, name: d.name,
                size_bytes: d.size_bytes, mime: d.mime, hash: d.hash,
                storage_path: d.storage_path, updated_at: d.updated_at
              }).then(function () { result.documents++; }).catch(function () {});
            });
          });
        }

        // замечания
        if (snap.notes) {
          chain = chain.then(function () {
            return api('/rest/v1/notes?id=neq.', { method: 'DELETE' }).catch(function () {});
          });
          (snap.notes || []).forEach(function (n) {
            chain = chain.then(function () {
              return api('/rest/v1/notes', {
                method: 'POST',
                body: JSON.stringify({
                  grs: n.grs, note_date: n.note_date, text: n.text,
                  author: n.author, photo_path: n.photo_path,
                  status: n.status, closed_date: n.closed_date,
                  closed_by: n.closed_by
                })
              }).then(function () { result.notes++; }).catch(function () {});
            });
          });
        }

        // ТО
        if (snap.to_records) {
          chain = chain.then(function () {
            return api('/rest/v1/to_records?id=neq.', { method: 'DELETE' }).catch(function () {});
          });
          (snap.to_records || []).forEach(function (t) {
            chain = chain.then(function () {
              return api('/rest/v1/to_records', {
                method: 'POST',
                body: JSON.stringify({
                  grs: t.grs, system: t.system, work_date: t.work_date,
                  who: t.who, operator: t.operator, note: t.note
                })
              }).then(function () { result.to++; }).catch(function () {});
            });
          });
        }

        // привязки
        if (snap.bindings) {
          chain = chain.then(function () {
            return api('/rest/v1/bindings?id=neq.', { method: 'DELETE' }).catch(function () {});
          });
          (snap.bindings || []).forEach(function (b) {
            chain = chain.then(function () {
              return api('/rest/v1/bindings', {
                method: 'POST',
                body: JSON.stringify({ grs: b.grs, file_name: b.file_name })
              }).then(function () { result.bindings++; }).catch(function () {});
            });
          });
        }

        // настройки
        if (snap.settings && snap.settings.passwords) {
          chain = chain.then(function () {
            Object.keys(snap.settings.passwords).forEach(function (k) {
              Store.setPassword(k, snap.settings.passwords[k]);
            });
            result.settings = true;
          });
        }

        return chain.then(function () { return result; });
      });
    },

    remove: function (id) {
      return api('/rest/v1/backups?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE'
      });
    }
  };

  function stamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
           '-' + p(d.getHours()) + p(d.getMinutes());
  }

  global.DocSync = {
    documents: Documents,
    backup: Backup,
    sha256: sha256,
    guessMime: guessMime
  };
})(window);
