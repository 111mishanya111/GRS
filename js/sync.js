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
    /* создаёт снимок: документы + замечания + ТО + привязки */
    create: function (label) {
      var snapshot = {};
      return Documents.list().then(function (docs) {
        snapshot.documents = docs;
        return api('/rest/v1/notes?select=*');
      }).then(function (notes) {
        snapshot.notes = notes || [];
        return api('/rest/v1/to_records?select=*');
      }).then(function (to) {
        snapshot.to_records = to || [];
        return api('/rest/v1/bindings?select=*');
      }).then(function (bind) {
        snapshot.bindings = bind || [];
        snapshot.created_at = new Date().toISOString();

        var payload = JSON.stringify(snapshot);
        return api('/rest/v1/backups', {
          method: 'POST',
          body: JSON.stringify({
            label: label || ('Бэкап ' + new Date().toLocaleString('ru-RU')),
            kind: 'manual',
            payload: snapshot,
            files_count: (snapshot.documents || []).length,
            size_bytes: payload.length
          })
        });
      }).then(function (rows) {
        return rows && rows[0] ? rows[0] : null;
      });
    },

    list: function () {
      return api('/rest/v1/backups?select=id,label,kind,files_count,size_bytes,created_at' +
                 '&order=created_at.desc&limit=30')
        .then(function (rows) { return rows || []; });
    },

    get: function (id) {
      return api('/rest/v1/backups?id=eq.' + encodeURIComponent(id) + '&select=*')
        .then(function (rows) { return rows && rows[0] ? rows[0] : null; });
    },

    /* восстановление манифеста документов из снимка */
    restore: function (id) {
      return Backup.get(id).then(function (row) {
        if (!row) throw new Error('бэкап не найден');
        var snap = row.payload || {};

        var docs = snap.documents || [];
        var chain = Promise.resolve();

        // перезаписываем манифест документов
        chain = chain.then(function () {
          return api('/rest/v1/documents?path=neq.', { method: 'DELETE' })
            .catch(function () { return null; });
        });

        docs.forEach(function (d) {
          chain = chain.then(function () {
            return Documents.upsert({
              path: d.path,
              folder: d.folder,
              name: d.name,
              size_bytes: d.size_bytes,
              mime: d.mime,
              hash: d.hash,
              storage_path: d.storage_path,
              updated_at: d.updated_at
            }).catch(function () {});
          });
        });

        return chain.then(function () {
          return {
            documents: docs.length,
            notes: (snap.notes || []).length,
            to: (snap.to_records || []).length,
            bindings: (snap.bindings || []).length
          };
        });
      });
    },

    remove: function (id) {
      return api('/rest/v1/backups?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE'
      });
    }
  };

  global.DocSync = {
    documents: Documents,
    backup: Backup,
    sha256: sha256,
    guessMime: guessMime
  };
})(window);
