/* ============================================================
   ФГИС Аршин — локальный индекс поверок
   • скачиваем файлы изменений вручную с сайта ФГИС
   • разбираем ZIP + CSV прямо в браузере
   • оставляем только поверки наших приборов
   • помним имя файла, чтобы не качать его снова
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------- колонки CSV ФГИС ---------- */
  var COL = {
    vri: 0,        // номер записи
    verifier: 1,   // поверитель
    registry: 2,   // номер в госреестре
    name: 3,       // наименование типа
    typeFull: 4,   // полное обозначение
    type: 5,       // тип СИ
    serial: 6,     // заводской номер
    date: 7,       // дата поверки
    valid: 8,      // действительна до
    cert: 9,       // номер свидетельства
    status: 10,
    created: 11,
    updated: 12,
    owner: 13,     // владелец (часто пусто)
    md5: 14,
    action: 15     // что изменилось
  };

  var SEP = ';';

  /* ---------- нормализация заводского номера ---------- */
  function normSerial(s) {
    if (s === null || s === undefined) return '';
    var t = String(s).trim().replace(/^["']|["']$/g, '');
    // убираем пробелы, дефисы в начале, приводим к нижнему регистру
    t = t.replace(/\s+/g, '').toLowerCase();
    // числа в экспоненциальной записи -> целое
    var m = /^(\d+)[.,]?(\d*)[eE]\+?(\d+)$/.exec(t);
    if (m) {
      var mant = m[1] + (m[2] || '');
      var exp = parseInt(m[3], 10);
      var zeros = exp - (m[2] || '').length;
      if (zeros >= 0 && zeros < 20) return mant + '0'.repeat(zeros);
    }
    return t;
  }

  /* ---------- разбор строки CSV с кавычками ---------- */
  function parseLine(line) {
    var out = [];
    var cur = '';
    var inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQ) {
        if (ch === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = false;
        } else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === SEP) { out.push(cur); cur = ''; }
        else cur += ch;
      }
    }
    out.push(cur);
    return out;
  }

  /* ---------- распаковка ZIP ---------- */
  function unzip(buffer) {
    return new Promise(function (resolve, reject) {
      if (typeof fflate === 'undefined') {
        return reject(new Error('Библиотека для ZIP не загружена'));
      }
      var bytes = new Uint8Array(buffer);
      fflate.unzip(bytes, function (err, files) {
        if (err) return reject(new Error('Не удалось распаковать: ' + err.message));
        var names = Object.keys(files);
        var csvName = names.filter(function (n) {
          return /\.csv$/i.test(n);
        })[0] || names[0];
        if (!csvName) return reject(new Error('В архиве нет CSV'));
        resolve({ name: csvName, data: files[csvName] });
      });
    });
  }

  /* ---------- декодирование UTF-8 ---------- */
  function decode(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8').decode(bytes);
    }
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  /* ---------- индекс серийников наших приборов ---------- */
  function buildDeviceIndex(devices) {
    var bySerial = {};
    (devices || []).forEach(function (d) {
      var s = normSerial(d.serial);
      if (!s) return;
      if (!bySerial[s]) bySerial[s] = [];
      bySerial[s].push(d);
    });
    return bySerial;
  }

  /* ---------- разбор CSV и отбор совпадений ---------- */
  function scanCsv(text, deviceIndex, onProgress) {
    var lines = text.split('\n');
    var total = lines.length;
    var matches = [];
    var seen = {};

    for (var i = 0; i < total; i++) {
      var line = lines[i];
      if (!line || line.length < 20) continue;

      var c = parseLine(line);
      var serial = normSerial(c[COL.serial]);
      if (!serial) continue;

      var found = deviceIndex[serial];
      if (!found) continue;

      // если несколько приборов с таким номером — уточняем по типу
      var picked = found;
      if (found.length > 1) {
        var type = String(c[COL.type] || '').toLowerCase();
        var narrowed = found.filter(function (d) {
          return String(d.type || '').toLowerCase().indexOf(type) >= 0 ||
                 type.indexOf(String(d.type || '').toLowerCase()) >= 0;
        });
        if (narrowed.length) picked = narrowed;
      }

      var rec = {
        serial: serial,
        type: (c[COL.type] || '').trim(),
        registry: (c[COL.registry] || '').trim(),
        verifier: (c[COL.verifier] || '').trim(),
        date: (c[COL.date] || '').trim(),
        valid: (c[COL.valid] || '').trim(),
        cert: (c[COL.cert] || '').trim(),
        vri_id: (c[COL.vri] || '').trim(),
        owner: (c[COL.owner] || '').trim()
      };

      picked.forEach(function (d) {
        var key = d.id + '|' + rec.vri_id;
        if (seen[key]) return;
        seen[key] = true;
        var r = {};
        Object.keys(rec).forEach(function (k) { r[k] = rec[k]; });
        r.device_id = d.id;
        matches.push(r);
      });

      if (onProgress && i % 5000 === 0) {
        onProgress(Math.round(i * 100 / total), matches.length);
      }
    }

    return { matches: matches, totalRows: total };
  }

  /* ---------- импорт файла ---------- */
  /* Возвращает { filename, kind, matches, totalRows } */
  function importFile(file, devices, onProgress) {
    var filename = file.name || 'unknown.csv.zip';
    var kind = /snapshot/i.test(filename) ? 'snapshot' : 'delta';

    function step(msg) {
      if (onProgress) onProgress(msg);
    }

    step('Читаю файл…');

    return file.arrayBuffer().then(function (buf) {
      if (/\.zip$/i.test(filename)) {
        step('Распаковываю архив…');
        return unzip(buf);
      }
      return { name: filename, data: new Uint8Array(buf) };
    }).then(function (res) {
      step('Разбираю CSV…');
      var text = decode(res.data);
      var deviceIndex = buildDeviceIndex(devices);
      var result = scanCsv(text, deviceIndex, function (pct, found) {
        step('Проверяю записи: ' + pct + '% · найдено ' + found);
      });
      return {
        filename: filename,
        csvName: res.name,
        kind: kind,
        matches: result.matches,
        totalRows: result.totalRows
      };
    });
  }

  /* ---------- состояние: какие файлы уже обработаны ---------- */
  function listFiles() {
    return Api.fgis.listFiles().catch(function () { return []; });
  }

  function isProcessed(filename, files) {
    return (files || []).some(function (f) { return f.filename === filename; });
  }

  /* ---------- сохранение результата ---------- */
  function saveResult(result) {
    var rows = result.matches || [];

    return Api.fgis.saveRecords(rows, result.filename).then(function (saved) {
      return Api.fgis.saveFile({
        filename: result.filename,
        kind: result.kind,
        records_count: rows.length,
        total_rows: result.totalRows,
        imported_by: (global.Auth && Auth.current && Auth.current()) || 'админ'
      }).then(function () {
        return { saved: saved, filename: result.filename };
      });
    });
  }

  /* ---------- поиск поверки прибора ---------- */
  function findByDevice(deviceId, records) {
    return (records || []).filter(function (r) { return r.device_id === deviceId; });
  }

  /* ---------- самая свежая запись ---------- */
  function latest(records) {
    if (!records || !records.length) return null;
    return records.slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    })[0];
  }

  /* ---------- ссылки на скачивание ---------- */
  var BASE = 'https://fgis.gost.ru/fundmetrology/exporter/poverki/';

  function exporterUrl() {
    return 'https://fgis.gost.ru/fundmetrology/cm/exporter';
  }

  function fileUrl(relativeUri) {
    return BASE + relativeUri;
  }

  /* ---------- получение манифеста ---------- */
  /* Пробуем напрямую; если CORS блокирует — вернём ошибку */
  function fetchManifest() {
    var url = BASE + 'manifest.json';
    return fetch(url, { mode: 'cors', cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .catch(function () {
        throw new Error('CORS: браузер не даёт прочитать манифест ФГИС. ' +
          'Скачайте файл вручную по ссылке.');
      });
  }

  /* ---------- выбор файлов с доступом к удалению ---------- */
  /* showOpenFilePicker возвращает handle — после обработки
     файл можно удалить с диска через handle.remove() */
  function pickZipFiles() {
    if (typeof global.showOpenFilePicker !== 'function') {
      return Promise.resolve({ files: [], supported: false });
    }
    return global.showOpenFilePicker({
      multiple: true,
      types: [{
        description: 'Файлы ФГИС',
        accept: {
          'application/zip': ['.zip'],
          'text/csv': ['.csv']
        }
      }]
    }).then(function (handles) {
      return Promise.all(handles.map(function (h) {
        return h.getFile().then(function (f) {
          return { file: f, handle: h, name: f.name, size: f.size };
        });
      }));
    }).then(function (entries) {
      return { files: entries, supported: true };
    });
  }

  /* ---------- удаление файла с диска ---------- */
  function removeFileEntry(entry) {
    if (!entry || !entry.handle || typeof entry.handle.remove !== 'function') {
      return Promise.resolve({ ok: false, reason: 'нет доступа к файлу' });
    }
    return entry.handle.remove()
      .then(function () { return { ok: true }; })
      .catch(function (e) {
        return { ok: false, reason: e && e.name === 'NotAllowedError'
          ? 'нет разрешения'
          : (e && e.message) || 'ошибка' };
      });
  }

  global.FgisLocal = {
    COL: COL,
    pickZipFiles: pickZipFiles,
    removeFileEntry: removeFileEntry,
    normSerial: normSerial,
    parseLine: parseLine,
    scanCsv: scanCsv,
    buildDeviceIndex: buildDeviceIndex,
    importFile: importFile,
    saveResult: saveResult,
    listFiles: listFiles,
    isProcessed: isProcessed,
    findByDevice: findByDevice,
    latest: latest,
    exporterUrl: exporterUrl,
    fileUrl: fileUrl,
    fetchManifest: fetchManifest
  };
})(window);
