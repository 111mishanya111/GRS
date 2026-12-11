/* ============================================================
   Отображение страниц
   ============================================================ */
(function (global) {
  'use strict';

  var V = {};

  /* ---------- ссылки на хранилище документов ---------- */
  var DOCS_REPO_URL = 'https://github.com/111mishanya111/GRS/tree/main/docs';
  var DOCS_UPLOAD_URL = 'https://github.com/111mishanya111/GRS/upload/main/docs';

  /* ---------- утилиты ---------- */
  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function el(html) {
    var d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstElementChild;
  }

  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    var dd = String(d.getDate()).padStart(2, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '.' + mm + '.' + d.getFullYear();
  }

  function grsOptions(selected, allLabel) {
    var h = '';
    if (allLabel) {
      h += '<option value=""' + (!selected ? ' selected' : '') + '>' + esc(allLabel) + '</option>';
    }
    DB.grs.forEach(function (g) {
      h += '<option value="' + esc(g) + '"' + (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>';
    });
    return h;
  }

  function pageHead(title, sub, actions) {
    return '<div class="page-head">' +
      '<div><div class="page-title">' + esc(title) + '</div>' +
      (sub ? '<div class="page-sub">' + esc(sub) + '</div>' : '') + '</div>' +
      (actions ? '<div class="page-actions">' + actions + '</div>' : '') +
      '</div>';
  }

  function emptyState(text) {
    return '<div class="empty"><div class="empty-icon">⌕</div>' + esc(text) + '</div>';
  }

  /* ============================================================
     ГЛАВНАЯ
     ============================================================ */
  V.home = function () {
    var role = Auth.current();
    var c = DB.meta.counts || {};

    var sections = [
      { id: 'to', name: 'Техническое обслуживание', desc: 'Учёт ТО по системам автоматизации ГРС' },
      { id: 'docs', name: 'Документация по эксплуатации', desc: 'Технологические карты, регламенты, ППР, сканы' },
      { id: 'poverka', name: 'Поверка приборов', desc: 'Реестр поверок средств измерений' },
      { id: 'bind', name: 'Привязка сканов', desc: 'Связать загруженные сканы с ГРС' },
      { id: 'notes', name: 'Замечания', desc: 'Замечания по ГРС с фотографиями' },
      { id: 'si', name: 'СИ на ГРС', desc: 'Приборы по ГРС, карточки и QR-коды' },
      { id: 'passwords', name: 'Пароли и доступы', desc: 'Управление паролями и правами доступа' }
    ];

    var grid = sections.map(function (s) {
      var allowed = Auth.can(s.id);
      return '<div class="section-card' + (allowed ? '' : ' locked') + '"' +
        (allowed ? ' data-goto="' + s.id + '"' : '') + '>' +
        '<div class="section-name">' + esc(s.name) + '</div>' +
        '<div class="section-desc">' + esc(s.desc) + '</div>' +
        '</div>';
    }).join('');

    // админу — ссылка на хранилище документов, где их можно менять
    var adminDocs = '';
    if (Auth.isAdmin()) {
      adminDocs =
        '<div class="card" id="adminDocsCard">' +
        '<div class="card-head">' +
        '<div class="card-title">База документов — локальная папка</div>' +
        '<span class="tag tag-orange">только админ</span>' +
        '</div><div class="card-body">' +
        '<p style="font-size:12.5px;color:var(--grey-700);line-height:1.6;margin-bottom:16px">' +
        'Выберите папку на компьютере — сайт создаст в ней структуру базы. ' +
        'Дальше меняйте файлы прямо на диске: заменяйте, добавляйте, удаляйте. ' +
        'Когда закончите — нажмите «Синхронизация», и всё уйдёт на сервер.' +
        '</p>' +
        '<div id="adminFolderState" style="margin-bottom:14px"></div>' +
        '<div class="page-actions" style="margin-bottom:14px">' +
        '<button class="btn btn-primary" id="btnPickFolder">Указать локальную папку</button>' +
        '<button class="btn btn-accent" id="btnSync" disabled>Синхронизация с локальной папкой</button>' +
        '<button class="btn btn-ghost" id="btnDownloadBase" disabled>Скачать базу в папку</button>' +
        '</div>' +
        '<div id="adminProgress"></div>' +
        '</div></div>';
    }

    return '<div class="page-head"><div>' +
      '<div class="page-title">БЕРЕЗАНСКОЕ ЛПУМГ</div>' +
      '<div class="page-sub">Единая база: техническое обслуживание, документация, поверка приборов</div>' +
      '</div></div>' +

      '<div class="card"><div class="card-head"><div class="card-title">Сводка</div></div>' +
      '<div class="card-body">' +
      '<div id="syncStatusBox">' +
      (typeof SyncBG !== 'undefined' ? SyncBG.statusHtml() : '') +
      '</div>' +
      '<div class="section-grid">' +
      statCard('ГРС', c.grs || DB.grs.length) +
      statCard('Приборов', c.poverka || DB.poverka.length) +
      statCard('Документов', c.svyazi || 0) +
      statCard('Актов', c.akty || 0) +
      '</div></div></div>' +

      adminDocs +

      '<div class="card"><div class="card-head"><div class="card-title">РАЗДЕЛЫ</div>' +
      (role ? '<span class="role-badge ' + role.cls + '">' + esc(role.title) + '</span>' : '') +
      '</div><div class="card-body"><div class="section-grid">' + grid + '</div></div></div>' +

      '<div class="card"><div class="card-head"><div class="card-title">Как работать</div></div>' +
      '<div class="card-body" style="font-size:12.5px;line-height:1.9;color:var(--grey-700)">' +
      '• Кнопка с домиком в шапке возвращает на главную.<br>' +
      '• ТО: выберите ГРС, отметьте системы галочками, заполните данные, нажмите «Провести ТО».<br>' +
      '• Журнал ТО: выберите «Все ГРС» или конкретную ГРС.<br>' +
      '• Документация: выберите ГРС — появятся ссылки на регламент, ППР и привязанные сканы.<br>' +
      '• СИ на ГРС: отметьте приборы галочками — можно распечатать QR-коды.<br>' +
      '• Замечания: добавьте фото, снятие — по паролю.<br>' +
      '• Печать любого раздела — Ctrl+P.' +
      '</div></div>' +

      '<div class="card"><div class="card-head"><div class="card-title">Версия приложения</div>' +
      '<span class="tag tag-grey">обновление</span></div>' +
      '<div class="card-body">' +
      (typeof AppVersion !== 'undefined' ? AppVersion.cardHtml() : '') +
      '</div></div>';
  };

  function statCard(label, value) {
    return '<div class="section-card" style="cursor:default;border-left-color:var(--accent)">' +
      '<div class="section-name" style="font-size:26px;color:var(--blue)">' + esc(value) + '</div>' +
      '<div class="section-desc">' + esc(label) + '</div></div>';
  }

  /* ============================================================
     ПАНЕЛЬ АДМИНИСТРАТОРА: локальная папка, синхронизация, бэкап
     ============================================================ */
  var fsHandle = null;

  V.afterHome = function () {
    // карточка синхронизации — видна всем ролям
    var syncBox = document.getElementById('syncStatusBox');
    if (syncBox && typeof SyncBG !== 'undefined') {
      SyncBG.bindButtons(syncBox);
    }

    // карточка версии
    if (typeof AppVersion !== 'undefined') {
      var verBox = document.querySelector('.ver-card');
      if (verBox && verBox.parentNode) AppVersion.bind(verBox.parentNode);
    }

    if (!Auth.isAdmin()) return;

    var pickBtn = document.getElementById('btnPickFolder');
    var syncBtn = document.getElementById('btnSync');
    var dlBtn = document.getElementById('btnDownloadBase');
    var stateBox = document.getElementById('adminFolderState');
    var progBox = document.getElementById('adminProgress');
    var backupBtn = document.getElementById('btnBackup');
    var backupListBtn = document.getElementById('btnBackupList');
    var backupInfo = document.getElementById('backupInfo');

    if (!pickBtn) return;

    /* ---------- состояние папки ---------- */
    function showState(text, tone) {
      if (!stateBox) return;
      var cls = tone === 'ok' ? 'tag-green' : tone === 'warn' ? 'tag-orange' : 'tag-grey';
      stateBox.innerHTML = '<span class="tag ' + cls + '">' + esc(text) + '</span>';
    }

    function setEnabled(on) {
      if (syncBtn) syncBtn.disabled = !on;
      if (dlBtn) dlBtn.disabled = !on;
    }

    function progress(text, pct) {
      if (!progBox) return;
      if (!text) { progBox.innerHTML = ''; return; }
      var bar = '';
      if (typeof pct === 'number') {
        bar = '<div style="margin-top:6px;height:6px;background:var(--grey-100);' +
              'border-radius:3px;overflow:hidden">' +
              '<div style="height:100%;width:' + Math.max(0, Math.min(100, pct)) +
              '%;background:var(--accent);transition:width .2s"></div></div>';
      }
      progBox.innerHTML = '<div style="font-size:12px;color:var(--grey-700);margin-bottom:2px">' +
        esc(text) + '</div>' + bar;
    }

    /* ---------- поддержка API ---------- */
    if (!LocalFS.supported()) {
      showState('Браузер не поддерживает выбор папки — откройте сайт в Chrome или Edge', 'warn');
      pickBtn.disabled = true;
      if (syncBtn) syncBtn.disabled = true;
      if (dlBtn) dlBtn.disabled = true;
    } else {
      LocalFS.loadHandle().then(function (h) {
        if (!h) { showState('Папка не выбрана', 'grey'); return; }
        fsHandle = h;
        showState('Папка: ' + LocalFS.folderName(h), 'ok');
        setEnabled(true);
      });
    }

    /* ---------- 1. выбрать папку ---------- */
    pickBtn.addEventListener('click', function () {
      progress('Выбор папки…');
      LocalFS.pickFolder().then(function (h) {
        fsHandle = h;
        progress('Создаю структуру базы…');
        return LocalFS.createStructure(h).then(function () { return h; });
      }).then(function (h) {
        showState('Папка: ' + LocalFS.folderName(h), 'ok');
        setEnabled(true);
        progress('');
        App.toast('Папка создана: ' + LocalFS.folderName(h), 'success');
      }).catch(function (e) {
        progress('');
        if (e && e.name === 'AbortError') { App.toast('Выбор папки отменён'); return; }
        App.toast('Ошибка: ' + e.message, 'error');
      });
    });

    /* ---------- 2. скачать базу в папку ---------- */
    if (dlBtn) {
      dlBtn.addEventListener('click', function () {
        if (!fsHandle) return App.toast('Сначала выберите папку', 'error');
        dlBtn.disabled = true;
        progress('Загружаю список документов…');

        DocSync.documents.list().then(function (docs) {
          if (!docs.length) {
            // сервер пуст — берём файлы из репозитория сайта
            return downloadFromRepo();
          }
          return downloadFromServer(docs);
        }).then(function (n) {
          progress('');
          dlBtn.disabled = false;
          App.toast('Скачано файлов: ' + n, 'success');
        }).catch(function (e) {
          progress('');
          dlBtn.disabled = false;
          App.toast('Ошибка: ' + e.message, 'error');
        });

        function downloadFromServer(docs) {
          var done = 0;
          return docs.reduce(function (chain, d) {
            return chain.then(function () {
              var url = DocSync.documents.publicUrl(d.storage_path);
              return fetch(url).then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.blob();
              }).then(function (blob) {
                return LocalFS.writeFile(fsHandle, d.path, blob);
              }).then(function () {
                done++;
                progress('Скачивание ' + done + ' из ' + docs.length + ': ' + d.name,
                         done * 100 / docs.length);
              }).catch(function () { /* пропускаем сбойный файл */ });
            });
          }, Promise.resolve()).then(function () { return done; });
        }

        function downloadFromRepo() {
          // список файлов из статической папки docs
          var list = [];
          DB.tkFiles.forEach(function (f) { list.push({ path: 'tk/' + f, url: 'docs/tk/' + encodeURIComponent(f) }); });
          Object.keys(DB.instrFiles).forEach(function (k) {
            var f = DB.instrFiles[k];
            list.push({ path: 'instructions/' + f, url: 'docs/instructions/' + encodeURIComponent(f) });
          });
          list.push({ path: 'regulations/Регламенты по ГРС.xlsx',
                      url: 'docs/regulations/' + encodeURIComponent('Регламенты по ГРС.xlsx') });
          list.push({ path: 'regulations/ППР КИПиА на ГРС.xlsx',
                      url: 'docs/regulations/' + encodeURIComponent('ППР КИПиА на ГРС.xlsx') });

          var done = 0;
          return list.reduce(function (chain, item) {
            return chain.then(function () {
              return fetch(item.url).then(function (r) {
                if (!r.ok) throw new Error('нет файла');
                return r.blob();
              }).then(function (blob) {
                return LocalFS.writeFile(fsHandle, item.path, blob);
              }).then(function () {
                done++;
                progress('Скачивание ' + done + ' из ' + list.length, done * 100 / list.length);
              }).catch(function () {});
            });
          }, Promise.resolve()).then(function () { return done; });
        }
      });
    }

    /* ---------- 3. синхронизация ---------- */
    if (syncBtn) {
      syncBtn.addEventListener('click', function () {
        if (!fsHandle) return App.toast('Сначала выберите папку', 'error');

        syncBtn.disabled = true;
        progress('Проверяю доступ к папке…');

        LocalFS.ensurePermission(fsHandle, true).then(function (ok) {
          if (!ok) throw new Error('нет доступа к папке — выберите её заново');
          progress('Читаю файлы из папки…');
          return LocalFS.readAll(fsHandle, function (n, path) {
            progress('Найдено файлов: ' + n + ' — ' + path);
          });
        }).then(function (files) {
          if (!files.length) throw new Error('в папке нет файлов для синхронизации');
          progress('Загружаю на сервер: 0 из ' + files.length, 0);

          return DocSync.documents.sync(files, function (i, total, path, stage) {
            progress(stage + ' ' + i + ' из ' + total + ': ' + path, i * 100 / total);
          });
        }).then(function (stats) {
          progress('');
          syncBtn.disabled = false;

          var msg = 'Добавлено: ' + stats.added +
                    ', обновлено: ' + stats.updated +
                    ', без изменений: ' + stats.skipped +
                    ', удалено: ' + stats.removed;
          App.toast(msg, 'success');

          if (stats.errors && stats.errors.length) {
            progress('Ошибки (' + stats.errors.length + '): ' +
                     stats.errors.slice(0, 3).join('; '));
          }
        }).catch(function (e) {
          progress('');
          syncBtn.disabled = false;
          App.toast('Ошибка: ' + e.message, 'error');
        });
      });
    }

    /* ---------- 4. бэкап ---------- */
    if (backupBtn) {
      backupBtn.addEventListener('click', function () {
        App.openBackupModal();
      });
    }

    /* ---------- 5. история бэкапов ---------- */
    if (backupListBtn) {
      backupListBtn.addEventListener('click', function () {
        App.openBackupList();
      });
    }

    /* последний бэкап в подписи */
    DocSync.backup.list().then(function (rows) {
      if (rows && rows.length && backupInfo) {
        var r = rows[0];
        backupInfo.textContent = 'Последний бэкап: ' +
          new Date(r.created_at).toLocaleString('ru-RU') +
          ' · документов: ' + r.files_count;
      }
    }).catch(function () {});
  };

  /* ============================================================
     ТЕХНИЧЕСКОЕ ОБСЛУЖИВАНИЕ
     ============================================================ */
  V.to = function () {
    var html = pageHead('Техническое обслуживание', 'Учёт ТО по системам автоматизации ГРС');

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Выберите ГРС</label>' +
      '<select class="select" id="toGrs"><option value="">— выберите —</option>' +
      grsOptions('') + '</select></div></div>' +
      '<div id="toSystems"></div>' +
      '</div></div>';

    html += '<div class="card" id="toFormCard" style="display:none">' +
      '<div class="card-head"><div class="card-title">Данные о проведённом ТО</div></div>' +
      '<div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label">Дата проведения</label>' +
      '<input type="date" class="input" id="toDate"></div>' +
      '<div class="form-group grow"><label class="form-label">Кто провёл</label>' +
      '<input type="text" class="input" id="toWho" placeholder="Фамилия И.О."></div>' +
      '<div class="form-group"><label class="form-label">Оператор смены</label>' +
      '<input type="text" class="input" id="toOperator" placeholder="Фамилия И.О."></div>' +
      '</div>' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Примечание</label>' +
      '<input type="text" class="input" id="toNote" placeholder="Необязательно"></div>' +
      '</div>' +
      '<button class="btn btn-primary" id="toSubmit">Провести ТО</button>' +
      '</div></div>';

    html += '<div class="card"><div class="card-head"><div class="card-title">Последние записи</div>' +
      '<button class="btn btn-ghost btn-sm" data-goto="tojournal">Открыть журнал</button></div>' +
      '<div class="card-body tight"><div id="toRecent"></div></div></div>';

    return html;
  };

  V.afterTo = function () {
    var sel = document.getElementById('toGrs');
    if (!sel) return;

    sel.addEventListener('change', function () {
      var g = sel.value;
      var box = document.getElementById('toSystems');
      var formCard = document.getElementById('toFormCard');

      if (!g) {
        box.innerHTML = '';
        formCard.style.display = 'none';
        return;
      }

      var systems = DB.systems[g] || [];
      if (!systems.length) {
        box.innerHTML = '<div class="empty">Для этой ГРС системы не заданы</div>';
        formCard.style.display = 'none';
        return;
      }

      var rows = systems.map(function (s, i) {
        return '<tr>' +
          '<td class="chk"><input type="checkbox" class="to-chk" data-sys="' + esc(s.name) + '"></td>' +
          '<td>' + esc(s.name) + '</td>' +
          '<td class="num">' + esc(s.tk) + '</td>' +
          '</tr>';
      }).join('');

      box.innerHTML = '<div class="card" style="margin-top:14px">' +
        '<div class="card-head"><div class="card-title">Системы автоматизации на этой ГРС</div></div>' +
        '<div class="card-body tight"><div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="chk">Отметка</th><th>Система автоматизации</th><th class="num">Карт ТК</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div></div></div>';

      formCard.style.display = 'block';
      document.getElementById('toDate').value = new Date().toISOString().slice(0, 10);
    });

    var submit = document.getElementById('toSubmit');
    if (submit) {
      submit.addEventListener('click', function () {
        var g = sel.value;
        var date = document.getElementById('toDate').value;
        var who = document.getElementById('toWho').value.trim();
        var oper = document.getElementById('toOperator').value.trim();
        var note = document.getElementById('toNote').value.trim();

        var checked = Array.prototype.slice.call(document.querySelectorAll('.to-chk:checked'))
          .map(function (c) { return c.getAttribute('data-sys'); });

        if (!g) return App.toast('Выберите ГРС', 'error');
        if (!checked.length) return App.toast('Отметьте хотя бы одну систему', 'error');
        if (!date) return App.toast('Укажите дату', 'error');
        if (!who) return App.toast('Укажите, кто провёл', 'error');

        submit.disabled = true;
        submit.textContent = 'Сохранение…';

        Promise.all(checked.map(function (sys) {
          return Api.to.add({
            grs: g,
            system: sys,
            date: date,
            who: who,
            operator: oper,
            note: note
          });
        })).then(function () {
          submit.disabled = false;
          submit.textContent = 'Провести ТО';
          App.toast('ТО проведено: ' + checked.length + ' систем', 'success');
          renderToRecent();
        }).catch(function (e) {
          submit.disabled = false;
          submit.textContent = 'Провести ТО';
          App.toast('Ошибка: ' + e.message, 'error');
        });
      });
    }

    renderToRecent();
  };

  function renderToRecent() {
    var box = document.getElementById('toRecent');
    if (!box) return;
    box.innerHTML = '<div class="empty">Загрузка…</div>';

    Api.to.list().then(function (arr) {
      arr = (arr || []).slice(0, 10);
      if (!arr.length) { box.innerHTML = emptyState('Записей пока нет'); return; }

      var rows = arr.map(function (r, i) {
        return '<tr><td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(r.date) + '</td>' +
          '<td>' + esc(r.grs) + '</td>' +
          '<td>' + esc(r.system) + '</td>' +
          '<td>' + esc(r.who) + '</td>' +
          '<td>' + esc(r.operator) + '</td></tr>';
      }).join('');

      box.innerHTML = '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Дата</th><th>ГРС</th><th>Система</th><th>Кто провёл</th><th>Оператор</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';
    }).catch(function (e) {
      box.innerHTML = emptyState('Ошибка загрузки: ' + e.message);
    });
  }

  /* ============================================================
     ЖУРНАЛ ТО — с фильтром ГРС
     ============================================================ */
  V.tojournal = function () {
    var actions = '<button class="btn btn-primary" id="journalPrintReport">' +
      'Напечатать отчёт о ТО</button>';
    if (Auth.isAdmin()) {
      actions += '<button class="btn btn-ghost" id="journalPrintActs">Акты проверки</button>';
    }

    var html = pageHead('Журнал технического обслуживания',
      'Все записи о проведённых ТО', actions);

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Показывать</label>' +
      '<select class="select" id="journalGrs">' + grsOptions('', 'Все ГРС') + '</select></div>' +
      '<div class="form-group grow"><label class="form-label">Система</label>' +
      '<select class="select" id="journalSystem"><option value="">Все системы</option>' +
      '<option value="СТГ-1">СТГ-1</option>' +
      '<option value="СТМ-10">СТМ-10</option>' +
      '<option value="ОГС ПГП">ОГС ПГП</option>' +
      '<option value="Пожарная сигнализация">Пожарная сигнализация</option>' +
      '<option value="ИТСО">ИТСО</option>' +
      '</select></div>' +
      '<div class="form-group"><label class="form-label">&nbsp;</label>' +
      '<button class="btn btn-ghost" id="journalExport">Экспорт CSV</button></div>' +
      '</div></div></div>';

    html += '<div class="card"><div class="card-body tight"><div id="journalTable"></div></div></div>';
    return html;
  };

  V.afterTojournal = function () {
    var sel = document.getElementById('journalGrs');
    var exp = document.getElementById('journalExport');
    var cache = [];

    var selSys = document.getElementById('journalSystem');

    function currentRows() {
      var g = sel.value;
      var s = selSys ? selSys.value : '';
      var arr = cache;
      if (g) arr = arr.filter(function (r) { return r.grs === g; });
      if (s) arr = arr.filter(function (r) { return r.system === s; });
      return arr;
    }

    function draw() {
      var arr = currentRows();

      var box = document.getElementById('journalTable');
      if (!arr.length) { box.innerHTML = emptyState('Записей нет'); return; }

      var rows = arr.map(function (r, i) {
        return '<tr><td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(r.date) + '</td>' +
          '<td>' + esc(r.grs) + '</td>' +
          '<td>' + esc(r.system) + '</td>' +
          '<td>' + esc(r.who) + '</td>' +
          '<td>' + esc(r.operator) + '</td>' +
          '<td>' + esc(r.note) + '</td></tr>';
      }).join('');

      box.innerHTML = '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Дата</th><th>ГРС</th><th>Система</th>' +
        '<th>Кто провёл</th><th>Оператор</th><th>Примечание</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';
    }

    function load() {
      var box = document.getElementById('journalTable');
      if (box) box.innerHTML = '<div class="empty">Загрузка…</div>';
      Api.to.list().then(function (arr) {
        cache = arr || [];
        draw();
      }).catch(function (e) {
        if (box) box.innerHTML = emptyState('Ошибка загрузки: ' + e.message);
      });
    }

    sel.addEventListener('change', draw);
    if (selSys) selSys.addEventListener('change', draw);

    // печать отчёта о ТО
    var repBtn = document.getElementById('journalPrintReport');
    if (repBtn) {
      repBtn.addEventListener('click', function () {
        var arr = currentRows();
        if (!arr.length) return App.toast('Записей нет', 'error');
        var s = selSys ? selSys.value : '';
        App.openReport({
          title: 'Отчёт о техническом обслуживании',
          grs: sel.value,
          system: s,
          records: arr
        });
      });
    }

    // печать актов проверки
    var actsBtn = document.getElementById('journalPrintActs');
    if (actsBtn) {
      actsBtn.addEventListener('click', function () {
        var g = sel.value;
        var acts = g ? (DB.actsByGrs[g] || []) : [];
        if (!acts.length) {
          return App.toast(g ? 'Для этой ГРС актов нет' : 'Выберите ГРС', 'error');
        }
        App.openActsReport(g, acts);
      });
    }

    exp.addEventListener('click', function () {
      var arr = currentRows();
      if (!arr.length) return App.toast('Нет данных', 'error');

      var csv = 'Дата;ГРС;Система;Кто провёл;Оператор;Примечание\n' +
        arr.map(function (r) {
          return [r.date, r.grs, r.system, r.who, r.operator, r.note]
            .map(function (v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; })
            .join(';');
        }).join('\n');

      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'Журнал_ТО_' + new Date().toISOString().slice(0, 10) + '.csv';
      a.click();
      App.toast('Файл сохранён', 'success');
    });

    load();
  };

  /* ============================================================
     ДОКУМЕНТАЦИЯ
     ============================================================ */
  V.docs = function () {
    var html = pageHead('Документация по эксплуатации', 'Регламенты, ППР, инструкции и акты по ГРС',
      Auth.canQR() ? '' : '');

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Выберите ГРС</label>' +
      '<select class="select" id="docsGrs"><option value="">— выберите —</option>' +
      grsOptions('') + '</select></div>' +
      '<div class="form-group"><label class="form-label">&nbsp;</label>' +
      '<button class="btn btn-accent" id="docsSiBtn" disabled>СИ на ГРС</button></div>' +
      '</div></div></div>';

    html += '<div id="docsContent"></div>';
    return html;
  };

  V.afterDocs = function () {
    var sel = document.getElementById('docsGrs');
    var siBtn = document.getElementById('docsSiBtn');

    sel.addEventListener('change', function () {
      var g = sel.value;
      siBtn.disabled = !g;
      drawDocs(g);
    });

    siBtn.addEventListener('click', function () {
      var g = sel.value;
      if (!g) return;
      App.go('si', { grs: g });
    });

    // сначала подтягиваем манифест и привязки,
    // чтобы ссылки вели на актуальные версии из Storage
    Promise.all([loadManifest(), loadBindings()]).then(function () {
      if (sel.value) drawDocs(sel.value);
    }).catch(function () {
      if (sel.value) drawDocs(sel.value);
    });
  };

  /* ---------- файловые ссылки ---------- */
  /* Манифест синхронизированных документов (Supabase).
     Если файл есть в манифесте — ссылка ведёт на Storage,
     иначе используется статическая папка docs/ сайта. */
  var docsManifest = null;
  var docsManifestPromise = null;

  /* сброс кэша манифеста — после загрузки/удаления файла */
  V.refreshDocs = function () {
    docsManifest = null;
    docsManifestPromise = null;
  };

  function loadManifest() {
    if (docsManifest) return Promise.resolve(docsManifest);
    if (docsManifestPromise) return docsManifestPromise;

    docsManifestPromise = DocSync.documents.list().then(function (rows) {
      docsManifest = {};
      (rows || []).forEach(function (r) { docsManifest[r.path] = r; });
      return docsManifest;
    }).catch(function () {
      docsManifest = {};
      return docsManifest;
    });
    return docsManifestPromise;
  }

  /* путь в манифесте → публичный URL или null */
  function manifestUrl(path) {
    if (!docsManifest || !path) return null;
    var row = docsManifest[path];
    return row ? DocSync.documents.publicUrl(row.storage_path) : null;
  }

  /* ссылка на файл: сначала Storage, потом статика */
  function docLink(manifestPath, staticUrl, label) {
    var url = manifestUrl(manifestPath) || staticUrl;
    if (!url) return '<span style="color:var(--grey-500)">нет файла</span>';
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' +
           esc(label || 'Открыть') + '</a>';
  }

  function docUrl(relPath) {
    // "Инструкции по эксплуатации\X.pdf" -> "docs/instructions/X.pdf"
    var p = String(relPath).replace(/\\/g, '/');
    var low = p.toLowerCase();

    if (low.indexOf('инструкции по эксплуатации/') === 0) {
      return 'docs/instructions/' + encodeURIComponent(p.split('/').pop());
    }
    if (low.indexOf('технологические карты') >= 0) {
      return 'docs/tk/' + encodeURIComponent(p.split('/').pop());
    }
    return null;
  }

  // поиск файла техкарты по номеру
  function tkFile(num) {
    // файлы называются "ТК № 1  Кабели контрольные.XLSX"
    var n = String(num).trim();
    var all = DB.tkFiles || [];
    for (var i = 0; i < all.length; i++) {
      var m = /^ТК\s*№\s*(\d+)/i.exec(all[i]);
      if (m && m[1] === n) return all[i];
    }
    return null;
  }

  function drawDocs(g) {
    var box = document.getElementById('docsContent');
    if (!g) { box.innerHTML = ''; return; }

    var h = '';

    /* ---------- PDF и изображения (видят все) ---------- */

    // инструкции по эксплуатации (PDF)
    var instr = DB.instrByGrs[g] || [];
    if (instr.length) {
      h += '<div class="card"><div class="card-head">' +
        '<div class="card-title">Инструкции по эксплуатации (' + instr.length + ')</div>' +
        '<span class="tag tag-green">PDF</span></div>' +
        '<div class="card-body tight"><div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Инструкция</th><th>Открыть</th></tr></thead><tbody>';
      instr.forEach(function (nm, i) {
        var alt = 'Инструкция по эксплуатации  ' + nm + '.pdf';
        var real = (DB.instrFiles && DB.instrFiles[nm]) || alt;
        h += '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(nm) + '</td>' +
          '<td>' + docLink('instructions/' + real,
            'docs/instructions/' + encodeURIComponent(real)) + '</td></tr>';
      });
      h += '</tbody></table></div></div></div>';
    }

    // схемы и прочие PDF, привязанные к этой ГРС
    var boundPdf = boundScansOf(g).filter(function (b) {
      if (b.legacy) return false;
      var n = String(b.scan.name).toLowerCase();
      return /\.(pdf|png|jpe?g|webp)$/.test(n);
    });

    if (boundPdf.length) {
      h += '<div class="card"><div class="card-head">' +
        '<div class="card-title">Схемы и документы ГРС (' + boundPdf.length + ')</div>' +
        '<span class="tag tag-green">PDF</span></div>' +
        '<div class="card-body tight"><div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Папка</th><th>Документ</th></tr></thead><tbody>';
      boundPdf.forEach(function (b, i) {
        var s = b.scan;
        h += '<tr><td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(s.folderTitle) + '</td>' +
          '<td><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' +
            esc(s.name) + '</a></td></tr>';
      });
      h += '</tbody></table></div></div></div>';
    }

    // сканы-изображения из старой базы
    var files = DB.filesByGrs[g] || [];
    var images = files.filter(function (f) {
      var low = String(f).toLowerCase();
      return /\.(png|jpe?g|webp)$/.test(low);
    });
    if (images.length) {
      h += '<div class="card"><div class="card-head">' +
        '<div class="card-title">Изображения (' + images.length + ')</div></div>' +
        '<div class="card-body tight"><div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Файл</th></tr></thead><tbody>';
      images.forEach(function (f, i) {
        h += '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(f) + '</td></tr>';
      });
      h += '</tbody></table></div></div></div>';
    }

    /* ---------- журналы и формуляры ---------- */
    h += '<div class="card" id="journalsCard">' +
      '<div class="card-head">' +
      '<div class="card-title">Журналы и формуляры</div>' +
      '<span class="tag tag-green">ТО и ППР</span></div>' +
      '<div class="card-body">' +
      '<p style="font-size:12px;color:var(--grey-500);line-height:1.6;margin-bottom:14px">' +
      'Учётные документы по системам: журналы ТОиППР и формуляры приборов. ' +
      'Файлы можно открыть, отредактировать прямо здесь, заменить или удалить.' +
      '</p>' +
      (Auth.isAdmin()
        ? '<div class="page-actions" style="margin-bottom:14px">' +
          '<button class="btn btn-primary btn-sm" id="jrAddBtn">Добавить журнал</button>' +
          '</div>'
        : '') +
      '<div id="journalsTable"><div class="empty">Загрузка…</div></div>' +
      '</div></div>';

    /* ---------- Word / Excel — только администратор ---------- */
    if (Auth.isAdmin()) {
      h += adminEditSection(g);
    }

    if (h.indexOf('<table') === -1) {
      h = emptyState('Для этой ГРС документов нет');
    }
    box.innerHTML = h;

    bindAdminEditLinks(box);
    if (Auth.isAdmin()) bindDocActions(box, g);

    // журналы и формуляры
    Journals.load().then(function () {
      var jbox = document.getElementById('journalsTable');
      if (!jbox) return;
      jbox.innerHTML = Journals.table(g, Auth.isAdmin());
      Journals.bind(jbox, g, function () {
        Journals.load(true).then(function () {
          var b2 = document.getElementById('journalsTable');
          if (b2) {
            b2.innerHTML = Journals.table(g, Auth.isAdmin());
            Journals.bind(b2, g, arguments.callee);
          }
        });
      });
    });
  }

  /* раздел редактирования Word/Excel — только админ */
  function adminEditSection(g) {
    var h = '<div class="card" style="border-left:4px solid var(--orange)" id="adminEditCard">' +
      '<div class="card-head">' +
      '<div class="card-title">Редактирование документов</div>' +
      '<span class="tag tag-orange">только админ</span></div>' +
      '<div class="card-body">' +
      '<p style="font-size:12px;color:var(--grey-500);line-height:1.6;margin-bottom:14px">' +
      'Word и Excel не показываются обычным пользователям — только PDF-версии. ' +
      'Здесь можно заменить файл, добавить новый или удалить.' +
      '</p>';

    h += '<div class="page-actions" style="margin-bottom:14px">' +
      '<button class="btn btn-primary btn-sm" id="docAddBtn">Добавить документ</button>' +
      '</div>';

    h += '<div class="table-wrap"><table class="data">' +
      '<thead><tr><th class="num">№</th><th>Документ</th><th>Формат</th>' +
      '<th>Файл</th><th>Действия</th></tr></thead><tbody>';

    var n = 0;

    function row(title, format, manifestPath, staticUrl, extra) {
      n++;
      var path = manifestPath || '';
      return '<tr data-path="' + esc(path) + '">' +
        '<td class="num">' + n + '</td>' +
        '<td>' + esc(title) + '</td>' +
        '<td><span class="tag tag-grey">' + esc(format) + '</span></td>' +
        '<td>' + docLink(manifestPath, staticUrl, 'Скачать') + '</td>' +
        '<td class="doc-actions">' +
        '<button class="btn btn-xs btn-ghost doc-replace" data-path="' + esc(path) +
        '" data-title="' + esc(title) + '">Заменить</button> ' +
        (extra || '') +
        '<button class="btn btn-xs btn-ghost doc-delete" data-path="' + esc(path) +
        '" data-title="' + esc(title) + '">Удалить</button>' +
        '</td></tr>';
    }

    // регламент и ППР
    h += row('Регламент эксплуатации', 'XLSX',
      'regulations/Регламенты по ГРС.xlsx',
      'docs/regulations/' + encodeURIComponent('Регламенты по ГРС.xlsx'));

    h += row('График ТО и ППР', 'XLSX',
      'regulations/ППР КИПиА на ГРС.xlsx',
      'docs/regulations/' + encodeURIComponent('ППР КИПиА на ГРС.xlsx'));

    // техкарты
    (DB.tkByGrs[g] || []).forEach(function (t) {
      var f = tkFile(t.num);
      h += row('ТК № ' + t.num + ' — ' + t.name, 'XLSX',
        f ? 'tk/' + f : '',
        f ? 'docs/tk/' + encodeURIComponent(f) : '');
    });

    // акты
    (DB.actsByGrs[g] || []).forEach(function (a) {
      h += row(a.file, 'DOCX',
        'acts/' + a.system + '/' + a.file,
        'docs/acts/' + encodeURIComponent(a.system) + '/' + encodeURIComponent(a.file));
    });

    h += '</tbody></table></div>';

    // загруженные в облако документы этой ГРС
    var cloudDocs = [];
    if (docsManifest) {
      cloudDocs = Object.keys(docsManifest).filter(function (p) {
        var low = p.toLowerCase();
        if (low.indexOf('photos/') === 0) return false;
        if (low.indexOf('instructions/') === 0) return false;
        if (low.indexOf('tk/') === 0) return false;
        if (low.indexOf('regulations/') === 0) return false;
        return low.indexOf(String(g).toLowerCase()) !== -1;
      });
    }

    if (cloudDocs.length) {
      h += '<div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--grey-100)">' +
        '<div class="card-title" style="font-size:13px;margin-bottom:10px">' +
        'Загружено в облако (' + cloudDocs.length + ')</div>';
      h += '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Папка</th><th>Файл</th><th>Действия</th></tr></thead><tbody>';
      cloudDocs.forEach(function (p, i) {
        var r = docsManifest[p];
        h += '<tr data-path="' + esc(p) + '">' +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(r.folder) + '</td>' +
          '<td>' + docLink(p, null, r.name) + '</td>' +
          '<td class="doc-actions">' +
          '<button class="btn btn-xs btn-ghost doc-replace" data-path="' + esc(p) +
          '" data-title="' + esc(r.name) + '">Заменить</button> ' +
          '<button class="btn btn-xs btn-ghost doc-delete" data-path="' + esc(p) +
          '" data-title="' + esc(r.name) + '">Удалить</button>' +
          '</td></tr>';
      });
      h += '</tbody></table></div></div>';
    }

    h += '</div></div>';
    return h;
  }

  /* ---------- обработчики редактирования документов ---------- */
  function bindDocActions(box, g) {
    var addBtn = document.getElementById('docAddBtn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        App.openDocUpload(g, null, function () {
          App.reloadDocs(g);
        });
      });
    }

    Array.prototype.slice.call(box.querySelectorAll('.doc-replace')).forEach(function (b) {
      b.addEventListener('click', function () {
        var path = b.getAttribute('data-path');
        var title = b.getAttribute('data-title');
        App.openDocUpload(g, { path: path, title: title }, function () {
          App.reloadDocs(g);
        });
      });
    });

    Array.prototype.slice.call(box.querySelectorAll('.doc-delete')).forEach(function (b) {
      b.addEventListener('click', function () {
        var path = b.getAttribute('data-path');
        var title = b.getAttribute('data-title');
        if (!path) {
          App.toast('Этот файл лежит в репозитории сайта — удалить можно только через синхронизацию', 'error');
          return;
        }
        if (!confirm('Удалить файл?\n\n' + title +
                     '\n\nФайл исчезнет из облака. Оригинал в репозитории останется.')) return;

        b.disabled = true;
        b.textContent = '…';

        Api.files.remove(path).then(function () {
          return DocSync.documents.remove(path);
        }).then(function () {
          App.toast('Файл удалён', 'success');
          App.reloadDocs(g);
        }).catch(function (e) {
          b.disabled = false;
          b.textContent = 'Удалить';
          App.toast('Ошибка: ' + e.message, 'error');
        });
      });
    });
  }



  function bindAdminEditLinks(box) {
    Array.prototype.slice.call(box.querySelectorAll('[data-goto]')).forEach(function (b) {
      if (b._bound) return;
      b._bound = true;
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-goto');
        if (t && Auth.can(t)) App.go(t);
      });
    });
  }

  /* ============================================================
     ПРИВЯЗКА СКАНОВ
     ============================================================ */
  var bindingsCache = null;

  V.bind = function () {
    var html = pageHead('Привязка сканов к ГРС',
      'Привязанные документы выбранной ГРС');

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Выберите ГРС</label>' +
      '<select class="select" id="bindGrs"><option value="">— выберите —</option>' +
      grsOptions('') + '</select></div>' +
      '<div class="form-group"><label class="form-label">&nbsp;</label>' +
      '<button class="btn btn-primary" id="bindAddNew" disabled>' +
      'Привязать новые документы</button></div>' +
      '</div></div></div>';

    html += '<div id="bindContent"></div>';
    return html;
  };

  V.afterBind = function () {
    var sel = document.getElementById('bindGrs');
    var addBtn = document.getElementById('bindAddNew');

    sel.addEventListener('change', function () {
      var g = sel.value;
      addBtn.disabled = !g;
      drawBind(g);
    });

    addBtn.addEventListener('click', function () {
      var g = sel.value;
      if (!g) return;
      App.openBindPicker(g, function () { drawBind(g); });
    });

    if (sel.value) drawBind(sel.value);
  };

  function loadBindings() {
    return Api.bindings.list().then(function (rows) {
      bindingsCache = rows || [];
      return bindingsCache;
    }).catch(function () {
      bindingsCache = Store.getBindings();
      return bindingsCache;
    });
  }

  function findScan(id) {
    if (!id) return null;
    var list = DB.scans || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  /* список привязанных сканов для ГРС */
  function boundScansOf(g) {
    var out = [];
    var seen = {};

    (bindingsCache || []).forEach(function (b) {
      if (b.grs !== g) return;
      var scan = findScan(b.file);
      if (scan && !seen[scan.id]) {
        seen[scan.id] = true;
        out.push({ scan: scan, auto: false });
      }
    });

    (DB.autoBound || []).forEach(function (a) {
      if (a.grs !== g) return;
      var scan = findScan(a.scanId);
      if (scan && !seen[scan.id]) {
        seen[scan.id] = true;
        out.push({ scan: scan, auto: true });
      }
    });

    (DB.svyazi || []).forEach(function (s) {
      if (s.grs !== g) return;
      var key = 'legacy:' + s.file;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ legacy: s.file, auto: true });
    });

    return out;
  }

  function drawBind(g) {
    var box = document.getElementById('bindContent');
    if (!g) { box.innerHTML = ''; return; }

    box.innerHTML = '<div class="empty">Загрузка…</div>';

    loadBindings().then(function () {
      var bound = boundScansOf(g);

      if (!bound.length) {
        box.innerHTML = emptyState('К этой ГРС пока ничего не привязано');
        return;
      }

      var rows = bound.map(function (b, i) {
        if (b.legacy) {
          var parts = String(b.legacy).split('\\');
          var nm = parts[parts.length - 1];
          return '<tr>' +
            '<td class="num">' + (i + 1) + '</td>' +
            '<td>' + esc(parts.length > 1 ? parts[0] : 'Акты') + '</td>' +
            '<td>' + esc(nm) + '</td>' +
            '<td><span class="tag tag-grey">акт из базы</span></td>' +
            '<td>—</td></tr>';
        }

        var s = b.scan;
        var badge = b.auto
          ? '<span class="tag tag-grey">по имени файла</span>'
          : '<span class="tag tag-green">привязан</span>';
        var unlink = b.auto
          ? '—'
          : '<button class="btn btn-xs btn-ghost bind-unlink" data-scan="' +
            esc(s.id) + '">Отвязать</button>';

        return '<tr>' +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(s.folderTitle) + '</td>' +
          '<td><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' +
            esc(s.name) + '</a></td>' +
          '<td>' + badge + '</td>' +
          '<td>' + unlink + '</td></tr>';
      }).join('');

      box.innerHTML = '<div class="card"><div class="card-head">' +
        '<div class="card-title">Привязанные документы (' + bound.length + ')</div>' +
        '<span class="tag tag-green">' + esc(g) + '</span></div>' +
        '<div class="card-body tight"><div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Папка</th><th>Документ</th>' +
        '<th>Статус</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div></div></div>';

      Array.prototype.slice.call(box.querySelectorAll('.bind-unlink')).forEach(function (b) {
        b.addEventListener('click', function () {
          var scanId = b.getAttribute('data-scan');
          var scan = findScan(scanId);
          if (!scan) return;
          if (!confirm('Отвязать «' + scan.name + '» от ' + g + '?')) return;

          b.disabled = true;
          Api.bindings.remove(g, scanId).then(function () {
            App.toast('Скан отвязан', 'success');
            drawBind(g);
          }).catch(function (e) {
            b.disabled = false;
            App.toast('Ошибка: ' + e.message, 'error');
          });
        });
      });
    });
  }

  /* доступные для привязки: без ГРС в имени, ещё не привязанные */
  function availableScans(g) {
    var boundIds = {};
    (bindingsCache || []).forEach(function (b) {
      if (b.grs === g) boundIds[b.file] = true;
    });
    (DB.autoBound || []).forEach(function (a) {
      if (a.grs === g) boundIds[a.scanId] = true;
    });

    return (DB.scans || []).filter(function (s) {
      if (s.grs) return false;
      if (boundIds[s.id]) return false;
      return true;
    });
  }

  V.bindPicker = function (g) {
    var scans = availableScans(g);
    var folders = [];
    var seen = {};

    scans.forEach(function (s) {
      if (!seen[s.folder]) {
        seen[s.folder] = true;
        folders.push({ id: s.folder, title: s.folderTitle });
      }
    });

    if (!scans.length) {
      return {
        title: 'Привязать документы к ' + g,
        body: '<div class="empty">Нет доступных документов.<br><br>' +
          'Все документы либо уже привязаны к этой ГРС, ' +
          'либо содержат её название в имени файла.</div>',
        footer: '<button class="btn btn-ghost" id="bpCancel">Закрыть</button>'
      };
    }

    var tabs = folders.map(function (f, i) {
      var n = scans.filter(function (s) { return s.folder === f.id; }).length;
      return '<button class="bp-tab' + (i === 0 ? ' active' : '') +
        '" data-folder="' + esc(f.id) + '">' + esc(f.title) +
        ' <span class="bp-count">' + n + '</span></button>';
    }).join('');

    var body =
      '<div class="bp-head">' +
      '<input type="text" class="input" id="bpSearch" placeholder="Поиск по названию…">' +
      '<div class="bp-tabs">' + tabs + '</div>' +
      '</div>' +
      '<div id="bpList"></div>';

    return {
      title: 'Привязать документы к ' + g,
      body: body,
      wide: true,
      footer: '<span id="bpSelected" style="margin-right:auto;font-size:12px;' +
              'color:var(--grey-500)"></span>' +
              '<button class="btn btn-ghost" id="bpCancel">Отмена</button>' +
              '<button class="btn btn-primary" id="bpApply" disabled>Привязать</button>',
      after: function () {
        var current = folders[0].id;
        var query = '';

        function render() {
          var list = scans.filter(function (s) {
            if (s.folder !== current) return false;
            if (query && s.name.toLowerCase().indexOf(query) === -1) return false;
            return true;
          });

          var box = document.getElementById('bpList');
          if (!list.length) {
            box.innerHTML = '<div class="empty">Ничего не найдено</div>';
            update();
            return;
          }

          var rows = list.map(function (s) {
            return '<tr>' +
              '<td class="chk"><input type="checkbox" class="bp-chk" ' +
                'data-id="' + esc(s.id) + '"></td>' +
              '<td>' + esc(s.sub || '—') + '</td>' +
              '<td>' + esc(s.name) + '</td>' +
              '<td class="num">' + Math.round(s.size / 1024) + ' КБ</td>' +
              '</tr>';
          }).join('');

          box.innerHTML = '<div class="table-wrap" style="max-height:340px;overflow-y:auto">' +
            '<table class="data"><thead><tr>' +
            '<th class="chk"><input type="checkbox" id="bpAll"></th>' +
            '<th>Подпапка</th><th>Документ</th><th class="num">Размер</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>';

          var all = document.getElementById('bpAll');
          if (all) {
            all.addEventListener('change', function () {
              Array.prototype.slice.call(box.querySelectorAll('.bp-chk')).forEach(function (c) {
                c.checked = all.checked;
              });
              update();
            });
          }

          Array.prototype.slice.call(box.querySelectorAll('.bp-chk')).forEach(function (c) {
            c.addEventListener('change', update);
          });

          update();
        }

        function update() {
          var n = document.querySelectorAll('.bp-chk:checked').length;
          var info = document.getElementById('bpSelected');
          if (info) info.textContent = n ? 'Отмечено: ' + n : '';
          var btn = document.getElementById('bpApply');
          if (btn) btn.disabled = n === 0;
        }

        Array.prototype.slice.call(document.querySelectorAll('.bp-tab')).forEach(function (t) {
          t.addEventListener('click', function () {
            Array.prototype.slice.call(document.querySelectorAll('.bp-tab')).forEach(function (x) {
              x.classList.remove('active');
            });
            t.classList.add('active');
            current = t.getAttribute('data-folder');
            render();
          });
        });

        var search = document.getElementById('bpSearch');
        if (search) {
          search.addEventListener('input', function () {
            query = search.value.trim().toLowerCase();
            render();
          });
        }

        document.getElementById('bpCancel').addEventListener('click', App.closeModal);

        document.getElementById('bpApply').addEventListener('click', function () {
          var ids = Array.prototype.slice.call(
            document.querySelectorAll('.bp-chk:checked')
          ).map(function (c) { return c.getAttribute('data-id'); });

          if (!ids.length) return;

          var btn = document.getElementById('bpApply');
          btn.disabled = true;
          btn.textContent = 'Привязываю…';

          Promise.all(ids.map(function (id) {
            return Api.bindings.add(g, id);
          })).then(function () {
            App.closeModal();
            App.toast('Привязано документов: ' + ids.length, 'success');
            if (typeof V._bindRefresh === 'function') V._bindRefresh();
          }).catch(function (e) {
            btn.disabled = false;
            btn.textContent = 'Привязать';
            App.toast('Ошибка: ' + e.message, 'error');
          });
        });

        render();
      }
    };
  };

  /* ============================================================
     ЗАМЕЧАНИЯ
     ============================================================ */
  V.notes = function () {
    var actions = '<button class="btn btn-ghost" id="notesHistory">История замечаний</button>';
    actions += '<button class="btn btn-primary" id="notesAdd">Добавить замечание</button>';

    var html = pageHead('Замечания по ГРС', 'Замечания с фотографиями и история устранения', actions);

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Показывать</label>' +
      '<select class="select" id="notesGrs">' + grsOptions('', 'Все ГРС') + '</select></div>' +
      '<div class="form-group"><label class="form-label">&nbsp;</label>' +
      '<button class="btn btn-ghost" id="notesRefresh">Обновить</button></div>' +
      '</div></div></div>';

    html += '<div class="card"><div class="card-body tight"><div id="notesTable">' +
      '<div class="empty">Загрузка…</div></div></div></div>';
    return html;
  };

  V.afterNotes = function () {
    var sel = document.getElementById('notesGrs');
    var cache = [];

    document.getElementById('notesAdd').addEventListener('click', function () {
      App.openNoteModal(function () { load(); });
    });

    document.getElementById('notesHistory').addEventListener('click', function () {
      App.openHistoryModal(cache);
    });

    document.getElementById('notesRefresh').addEventListener('click', load);
    sel.addEventListener('change', function () { render(sel.value); });

    function load() {
      var box = document.getElementById('notesTable');
      if (box) box.innerHTML = '<div class="empty">Загрузка…</div>';
      Api.notes.list().then(function (arr) {
        cache = arr || [];
        render(sel.value);
      }).catch(function (e) {
        if (box) box.innerHTML = emptyState('Ошибка загрузки: ' + e.message);
      });
    }

    function render(g) {
      var box = document.getElementById('notesTable');
      if (!box) return;
      var arr = cache;
      if (g) arr = arr.filter(function (n) { return n.grs === g; });

      if (!arr.length) { box.innerHTML = emptyState('Замечаний нет'); return; }

      var canRemove = Auth.canRemoveNote();

      var rows = arr.map(function (n, i) {
        var photo = '—';
        if (n.photo || n.photoPath) {
          var href = n.photo || Api.photoUrl(n.photoPath);
          if (href) {
            photo = '<a href="' + esc(href) + '" target="_blank">Фото</a>';
          } else {
            photo = '<span style="color:var(--grey-500)">' + esc(n.photoPath || '') + '</span>';
          }
        }
        var status = n.status === 'closed'
          ? '<span class="tag tag-green">устранено</span>'
          : '<span class="tag tag-red">открыто</span>';
        var action = '';
        if (canRemove && n.status !== 'closed') {
          action = '<button class="btn btn-xs btn-ghost note-close" data-id="' + esc(n.id) + '">Снять</button>';
        } else if (n.status === 'closed') {
          action = '<span class="tag tag-grey">' + esc(n.closedBy || '') + '</span>';
        }

        return '<tr>' +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(n.grs) + '</td>' +
          '<td>' + esc(n.date) + '</td>' +
          '<td>' + esc(n.text) + '</td>' +
          '<td>' + photo + '</td>' +
          '<td>' + esc(n.author) + '</td>' +
          '<td>' + status + '</td>' +
          '<td>' + action + '</td>' +
          '</tr>';
      }).join('');

      box.innerHTML = '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>ГРС</th><th>Дата</th><th>Замечание</th>' +
        '<th>Фото</th><th>Кто внёс</th><th>Статус</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';

      Array.prototype.slice.call(box.querySelectorAll('.note-close')).forEach(function (b) {
        b.addEventListener('click', function () {
          var nid = b.getAttribute('data-id');
          var note = cache.filter(function (n) { return n.id === nid; })[0];
          App.openRemoveNoteModal(nid, function () { load(); },
                                  note ? note.photoPath : null);
        });
      });
    }

    load();
  };

  /* ---------- история замечаний ---------- */
  V.historyModal = function (notes) {
    var arr = (notes || Store.getNotes()).slice();

    var body;
    if (!arr.length) {
      body = emptyState('Замечаний нет');
    } else {
      var rows = arr.map(function (n, i) {
        var closed = n.status === 'closed' ? fmtDate(n.closedDate) : '—';
        var by = n.status === 'closed' ? (n.closedBy || '—') : '—';
        return '<tr><td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(n.text) + '</td>' +
          '<td>' + esc(n.author) + '</td>' +
          '<td>' + esc(n.date) + '</td>' +
          '<td>' + esc(closed) + '</td>' +
          '<td>' + esc(by) + '</td></tr>';
      }).join('');

      body = '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Замечание</th><th>Кто передал</th>' +
        '<th>Дата передачи</th><th>Дата устранения</th><th>Кто устранил</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';
    }

    return { title: 'История замечаний', body: body, wide: true };
  };

  /* ============================================================
     ПОВЕРКА
     ============================================================ */
  V.poverka = function () {
    var actions = '';
    if (Auth.isAdmin()) {
      actions = '<button class="btn btn-accent" id="povFgisImport">Данные ФГИС</button>' +
        '<button class="btn btn-ghost" id="povFgisAll">Проверить в ФГИС</button>' +
        '<button class="btn btn-primary" id="povAdd">Добавить прибор</button>';
    }
    var html = pageHead('Поверка приборов',
      'Реестр средств измерений — ' + DB.poverka.length + ' приборов', actions);

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">ГРС</label>' +
      '<select class="select" id="povGrs">' + grsOptions('', 'Все ГРС') + '</select></div>' +
      '<div class="form-group"><label class="form-label">Реестр</label>' +
      '<select class="select" id="povMatch">' +
      '<option value="">Все</option>' +
      '<option value="совпадает">Совпадает</option>' +
      '<option value="не совпадает">Не совпадает</option>' +
      '<option value="нет поверки">Нет поверки</option>' +
      '<option value="не подлежит поверке">Не подлежит</option>' +
      '</select></div>' +
      '<div class="form-group grow"><label class="form-label">Поиск</label>' +
      '<input type="text" class="input" id="povSearch" placeholder="Наименование, зав. номер, тип..."></div>' +
      '</div></div></div>';

    html += '<div class="card"><div class="card-head"><div class="card-title" id="povCount">—</div></div>' +
      '<div class="card-body tight"><div id="povTable"></div></div></div>';
    return html;
  };

  V.afterPoverka = function () {
    var selG = document.getElementById('povGrs');
    var selM = document.getElementById('povMatch');
    var inp = document.getElementById('povSearch');

    function currentRows() {
      var g = selG.value;
      var m = selM.value;
      var q = inp.value.trim().toLowerCase();
      var arr = DB.poverka;
      if (g) arr = arr.filter(function (p) { return p._grs === g; });
      if (m) arr = arr.filter(function (p) { return String(p.match || '').trim() === m; });
      if (q) {
        arr = arr.filter(function (p) {
          return (p.name + ' ' + p.serial + ' ' + p.type + ' ' + p.gosreestr)
            .toLowerCase().indexOf(q) !== -1;
        });
      }
      return arr;
    }

    function draw() {
      var g = selG.value;
      var m = selM.value;
      var q = inp.value.trim().toLowerCase();

      var arr = DB.poverka;
      if (g) arr = arr.filter(function (p) { return p._grs === g; });
      if (m) arr = arr.filter(function (p) { return String(p.match || '').trim() === m; });
      if (q) {
        arr = arr.filter(function (p) {
          return (p.name + ' ' + p.serial + ' ' + p.type + ' ' + p.gosreestr).toLowerCase().indexOf(q) !== -1;
        });
      }

      document.getElementById('povCount').textContent = 'Найдено: ' + arr.length + ' из ' + DB.poverka.length;

      var box = document.getElementById('povTable');
      if (!arr.length) { box.innerHTML = emptyState('Ничего не найдено'); return; }

      var limited = arr.slice(0, 300);
      var rows = limited.map(function (p, i) {
        var st = DataLoader.matchStatus(p.match);
        var vs = DataLoader.validStatus(p.valid);
        var id = String(p.id || p.serial || '').trim();
        var isAdmin = Auth.isAdmin();
        var actCell = isAdmin
          ? '<td class="pov-actions">' +
            '<button class="btn btn-xs btn-accent pov-fgis" data-id="' + esc(id) + '" ' +
            'title="Проверить в ФГИС Аршин">ФГИС</button> ' +
            '<button class="btn btn-xs btn-ghost pov-edit" data-id="' + esc(id) + '">Изм.</button> ' +
            '<button class="btn btn-xs btn-ghost pov-del" data-id="' + esc(id) + '">Удал.</button>' +
            '</td>'
          : '';
        return '<tr data-id="' + esc(id) + '" title="Двойной клик — карточка прибора">' +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(p.name) + '</td>' +
          '<td class="mono">' + esc(p.serial) + '</td>' +
          '<td>' + esc(p.type) + '</td>' +
          '<td>' + esc(p._grs || '—') + '</td>' +
          '<td class="mono">' + esc(p.gosreestr) + '</td>' +
          '<td>' + esc(p.date) + '</td>' +
          '<td><span class="tag ' + vs.cls + '">' + esc(p.valid || '—') + '</span></td>' +
          '<td><span class="tag ' + st.cls + '">' + esc(st.label) + '</span></td>' +
          '<td>' + (p.card && /^https?:/i.test(p.card)
            ? '<a href="' + esc(p.card) + '" target="_blank" rel="noopener" ' +
              'onclick="event.stopPropagation()">Аршин ↗</a>'
            : '—') + '</td>' +
          actCell +
          '</tr>';
      }).join('');

      box.innerHTML = '<div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="num">№</th><th>Наименование СИ</th><th>Зав. №</th><th>Тип</th>' +
        '<th>ГРС</th><th>Госреестр</th><th>Дата поверки</th><th>Действительна до</th>' +
        '<th>Реестр</th><th>Аршин</th>' +
        (Auth.isAdmin() ? '<th>Действия</th>' : '') +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        (arr.length > 300 ? '<div class="empty">Показаны первые 300 из ' + arr.length + '</div>' : '');

      // двойной клик по строке — карточка прибора (с поверкой, не ФГИС)
      Array.prototype.slice.call(box.querySelectorAll('tbody tr')).forEach(function (tr) {
        tr.style.cursor = 'pointer';
        tr.addEventListener('dblclick', function (e) {
          if (e.target.closest('button') || e.target.closest('a')) return;
          var id = tr.getAttribute('data-id');
          var dev = DataLoader.findDevice(id);
          if (dev) App.openDeviceCard(dev.id);
        });
      });

      // кнопки редактирования и удаления
      Array.prototype.slice.call(box.querySelectorAll('.pov-fgis')).forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var id = b.getAttribute('data-id');
          var dev = DataLoader.findDevice(id);
          if (dev) {
            App.openFgisCheck(dev, function () {
              App.reloadDevices().then(draw);
            });
          }
        });
      });

      Array.prototype.slice.call(box.querySelectorAll('.pov-edit')).forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var id = b.getAttribute('data-id');
          var dev = DataLoader.findDevice(id);
          if (dev) {
            App.openDeviceEdit(dev, function () {
              App.reloadDevices().then(draw);
            });
          }
        });
      });

      Array.prototype.slice.call(box.querySelectorAll('.pov-del')).forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var id = b.getAttribute('data-id');
          var dev = DataLoader.findDevice(id);
          if (!dev) return;
          if (!confirm('Удалить прибор?\n\n' + dev.name + '\nЗав. № ' + dev.serial +
                       '\n\nПрибор исчезнет с сайта.')) return;
          b.disabled = true;
          b.textContent = '…';
          Api.devices.remove(id).then(function () {
            App.toast('Прибор удалён', 'success');
            return App.reloadDevices();
          }).then(draw).catch(function (err) {
            b.disabled = false;
            b.textContent = 'Удал.';
            App.toast('Ошибка: ' + err.message, 'error');
          });
        });
      });
    }

    // импорт файлов ФГИС
    var fgisImport = document.getElementById('povFgisImport');
    if (fgisImport) {
      fgisImport.addEventListener('click', function () {
        App.openFgisImport(function () {
          App.reloadDevices().then(draw);
        });
      });
    }

    // массовая проверка ФГИС
    var fgisAll = document.getElementById('povFgisAll');
    if (fgisAll) {
      fgisAll.addEventListener('click', function () {
        App.openFgisBatch(currentRows, function () {
          App.reloadDevices().then(draw);
        });
      });
    }

    // кнопка добавления
    var addBtn = document.getElementById('povAdd');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        App.openDeviceEdit(null, function () {
          App.reloadDevices().then(draw);
        });
      });
    }

    selG.addEventListener('change', draw);
    selM.addEventListener('change', draw);
    inp.addEventListener('input', draw);
    draw();
  };

  /* ============================================================
     ОКОНЧАНИЕ ПОВЕРКИ
     ============================================================ */
  V.expiry = function () {
    var actions = [10, 20, 30, 60, 90].map(function (d) {
      return '<button class="btn btn-ghost btn-sm exp-btn" data-days="' + d + '">' + d + ' дней</button>';
    }).join('') +
      '<button class="btn btn-ghost btn-sm exp-btn" data-days="expired">Просрочено</button>' +
      '<button class="btn btn-ghost btn-sm exp-btn" data-days="none">Поверка отсутствует</button>';

    var html = pageHead('Окончание срока поверки', 'Приборы с истекающим сроком', actions);
    html += '<div class="card"><div class="card-head"><div class="card-title" id="expInfo">Выберите период</div></div>' +
      '<div class="card-body tight"><div id="expTable">' + emptyState('Выберите срок') + '</div></div></div>';
    return html;
  };

  V.afterExpiry = function () {
    Array.prototype.slice.call(document.querySelectorAll('.exp-btn')).forEach(function (b) {
      b.addEventListener('click', function () {
        Array.prototype.slice.call(document.querySelectorAll('.exp-btn')).forEach(function (x) {
          x.classList.remove('btn-primary');
          x.classList.add('btn-ghost');
        });
        b.classList.remove('btn-ghost');
        b.classList.add('btn-primary');
        drawExpiry(b.getAttribute('data-days'));
      });
    });
  };

  function drawExpiry(mode) {
    var arr = [];
    var info = '';

    if (mode === 'expired') {
      arr = DB.poverka.filter(function (p) { return DataLoader.daysLeft(p.valid) !== null && DataLoader.daysLeft(p.valid) < 0; });
      info = 'Просрочено: ' + arr.length;
    } else if (mode === 'none') {
      arr = DB.poverka.filter(function (p) { return String(p.match || '').trim() === 'нет поверки'; });
      info = 'Поверка отсутствует: ' + arr.length;
    } else {
      var days = parseInt(mode, 10);
      arr = DB.poverka.filter(function (p) {
        var n = DataLoader.daysLeft(p.valid);
        return n !== null && n >= 0 && n <= days;
      });
      info = 'До ' + days + ' дней: ' + arr.length;
    }

    document.getElementById('expInfo').textContent = info;

    var box = document.getElementById('expTable');
    if (!arr.length) { box.innerHTML = emptyState('Приборов нет'); return; }

    arr.sort(function (a, b) {
      var da = DataLoader.parseDate(a.valid), db = DataLoader.parseDate(b.valid);
      if (!da) return 1; if (!db) return -1;
      return da - db;
    });

    var rows = arr.map(function (p, i) {
      var n = DataLoader.daysLeft(p.valid);
      var cls = n === null ? 'tag-grey' : (n < 0 ? 'tag-red' : (n <= 60 ? 'tag-orange' : 'tag-green'));
      var txt = n === null ? '—' : (n < 0 ? n + ' дн.' : '+ ' + n + ' дн.');
      return '<tr><td class="num">' + (i + 1) + '</td>' +
        '<td>' + esc(p.name) + '</td>' +
        '<td class="mono">' + esc(p.serial) + '</td>' +
        '<td>' + esc(p.type) + '</td>' +
        '<td>' + esc(p._grs || '—') + '</td>' +
        '<td>' + esc(p.valid || '—') + '</td>' +
        '<td><span class="tag ' + cls + '">' + esc(txt) + '</span></td>' +
        '</tr>';
    }).join('');

    box.innerHTML = '<div class="table-wrap"><table class="data">' +
      '<thead><tr><th class="num">№</th><th>Наименование СИ</th><th>Зав. №</th><th>Тип</th>' +
      '<th>ГРС</th><th>Действительна до</th><th>Осталось</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  /* ============================================================
     СИ НА ГРС + QR
     ============================================================ */
  V.si = function (params) {
    var grs = (params && params.grs) || '';

    var actions = '';
    if (Auth.canQR()) {
      actions = '<button class="btn btn-accent" id="siQRPrint" disabled>Печать QR кодов</button>';
    }

    var html = pageHead('СИ на ГРС', 'Приборы, установленные на выбранной ГРС', actions);

    html += '<div class="card"><div class="card-body">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Выберите ГРС</label>' +
      '<select class="select" id="siGrs"><option value="">— выберите —</option>' +
      grsOptions(grs) + '</select></div>' +
      '<div class="form-group grow"><label class="form-label">Поиск</label>' +
      '<input type="text" class="input" id="siSearch" placeholder="Наименование, зав. номер..."></div>' +
      '</div></div></div>';

    html += '<div class="card"><div class="card-head">' +
      '<div class="card-title" id="siCount">Выберите ГРС</div>' +
      '<div id="siSelected" style="font-size:12px;color:var(--grey-500)"></div>' +
      '</div><div class="card-body tight"><div id="siTable"></div></div></div>';

    html += '<div id="siQRBox"></div>';
    return html;
  };

  V.afterSi = function (params) {
    var sel = document.getElementById('siGrs');
    var search = document.getElementById('siSearch');
    var printBtn = document.getElementById('siQRPrint');
    var selected = {};

    function draw() {
      var g = sel.value;
      var q = (search.value || '').trim().toLowerCase();

      if (!g) {
        document.getElementById('siTable').innerHTML = emptyState('Выберите ГРС');
        document.getElementById('siCount').textContent = 'Выберите ГРС';
        if (printBtn) printBtn.disabled = true;
        return;
      }

      var arr = DataLoader.devicesOfGrs(g);
      if (q) {
        arr = arr.filter(function (p) {
          return (p.name + ' ' + p.serial + ' ' + p.type).toLowerCase().indexOf(q) !== -1;
        });
      }

      document.getElementById('siCount').textContent = 'Приборов: ' + arr.length;

      if (!arr.length) {
        document.getElementById('siTable').innerHTML = emptyState('Приборов не найдено');
        if (printBtn) printBtn.disabled = true;
        return;
      }

      var canQR = Auth.canQR();
      var rows = arr.map(function (p, i) {
        var vs = DataLoader.validStatus(p.valid);
        var id = String(p.id || p.serial || '').trim();
        var chk = canQR
          ? '<td class="chk"><input type="checkbox" class="si-chk" data-id="' + esc(id) + '"></td>'
          : '';

        var qrBtn = canQR && id
          ? '<button class="btn btn-xs btn-ghost si-qr-one" data-id="' + esc(id) + '">QR</button>'
          : '';

        return '<tr data-id="' + esc(id) + '">' + chk +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(p.name) + '</td>' +
          '<td class="mono">' + esc(p.serial) + '</td>' +
          '<td>' + esc(p.type) + '</td>' +
          '<td class="mono">' + esc(p.gosreestr) + '</td>' +
          '<td>' + esc(p.date) + '</td>' +
          '<td><span class="tag ' + vs.cls + '">' + esc(p.valid || '—') + '</span></td>' +
          '<td class="mono">' + esc(p.cert) + '</td>' +
          '<td>' + (p.card && /^https?:/i.test(p.card)
            ? '<a href="' + esc(p.card) + '" target="_blank" rel="noopener">Аршин ↗</a>'
            : '—') + '</td>' +
          (canQR ? '<td>' + qrBtn + '</td>' : '') +
          '</tr>';
      }).join('');

      var head = '<tr>' + (canQR ? '<th class="chk"></th>' : '') +
        '<th class="num">№</th><th>Наименование СИ</th><th>Зав. №</th>' +
        '<th>Тип СИ</th><th>Госреестр</th><th>Дата поверки</th><th>Действительна до</th>' +
        '<th>Свидетельство</th><th>ФГИС Аршин</th>' +
        (canQR ? '<th>QR</th>' : '') + '</tr>';

      document.getElementById('siTable').innerHTML =
        '<div class="table-wrap"><table class="data"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>';

      // обработчики
      Array.prototype.slice.call(document.querySelectorAll('.si-chk')).forEach(function (c) {
        c.addEventListener('change', function () {
          var id = c.getAttribute('data-id');
          var tr = c.closest('tr');
          if (c.checked) { selected[id] = true; if (tr) tr.classList.add('checked'); }
          else { delete selected[id]; if (tr) tr.classList.remove('checked'); }
          updateSelected();
        });
      });

      Array.prototype.slice.call(document.querySelectorAll('.si-qr-one')).forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var id = b.getAttribute('data-id');
          var dev = DataLoader.findDevice(id);
          if (dev) App.openQRModal([dev]);
        });
      });

      // двойной клик по строке — карточка прибора
      Array.prototype.slice.call(document.querySelectorAll('#siTable tbody tr')).forEach(function (tr) {
        tr.addEventListener('dblclick', function () {
          var id = tr.getAttribute('data-id');
          var dev = DataLoader.findDevice(id);
          if (dev) App.openDeviceCard(dev.id);
        });
        tr.style.cursor = 'pointer';
        tr.title = 'Двойной клик — карточка прибора';
      });

      function updateSelected() {
        var n = Object.keys(selected).length;
        var info = document.getElementById('siSelected');
        if (info) info.textContent = n ? 'Отмечено: ' + n : '';
        if (printBtn) printBtn.disabled = n === 0;
      }

      if (printBtn) {
        printBtn.onclick = function () {
          var ids = Object.keys(selected);
          if (!ids.length) return App.toast('Отметьте приборы', 'error');
          var devs = ids.map(function (id) { return DataLoader.findDevice(id); }).filter(Boolean);
          App.openQRModal(devs, true);
        };
      }

      updateSelected();
    }

    sel.addEventListener('change', function () {
      selected = {};
      draw();
    });
    search.addEventListener('input', draw);

    if (sel.value) draw();
  };

  /* ---------- URL карточки прибора ---------- */
  // query-параметр надёжнее hash: сканеры QR и камеры телефонов
  // не всегда передают часть после «#»
  var BASE_URL = 'https://111mishanya111.github.io/GRS/';

  function deviceUrl(id) {
    // ~ кодируем как %7E: часть сканеров QR теряет этот символ
    var enc = encodeURIComponent(id).replace(/~/g, '%7E');
    return BASE_URL + '?si=' + enc;
  }

  /* ---------- QR-модал ---------- */
  V.qrModal = function (devices, forPrint) {
    var items = devices.map(function (d) {
      var id = String(d.id || d.serial || '').trim();
      var url = deviceUrl(id);
      // уровень L — меньше модулей (29×29 вместо 33×33), крупнее квадрат
      var qr = QRCodeGen.generate(url, 'L');
      // margin 4 — тихая зона по стандарту ISO 18004
      var svg = qr ? QRCodeGen.toSVG(qr, { scale: 6, margin: 4 }) : '';
      var note = qr ? '' : '<div style="color:#C62828;font-size:10px">ошибка генерации</div>';
      return '<div class="qr-item">' + svg + note +
        '<div class="qr-caption">' +
        '<strong>' + esc(d.type || '—') + '</strong>' +
        '<span class="qr-serial">' + esc(d.serial || id) + '</span>' +
        '</div></div>';
    }).join('');

    var body = '<div class="qr-grid' + (forPrint ? ' qr-print' : '') + '">' + items + '</div>';

    if (forPrint) {
      var opts = [
        { n: 3, label: '3 в ряд — 9 шт на лист, крупные (рекомендуется)' },
        { n: 4, label: '4 в ряд — 15 шт на лист, средние' },
        { n: 5, label: '5 в ряд — 20 шт на лист, мелкие' },
        { n: 6, label: '6 в ряд — 30 шт на лист, очень мелкие' }
      ];
      var sel = '<div class="qr-density">' +
        '<label class="form-label" style="margin-bottom:6px">Сколько QR в ряд</label>' +
        '<select class="select" id="qrDensity">' +
        opts.map(function (o) {
          return '<option value="' + o.n + '"' + (o.n === 3 ? ' selected' : '') + '>' +
            o.label + '</option>';
        }).join('') +
        '</select>' +
        '<div class="qr-hint" id="qrHint"></div>' +
        '</div>';
      body = sel + body;
    }

    return {
      title: forPrint ? 'Печать QR кодов (' + devices.length + ')' : 'QR-код прибора',
      body: body,
      wide: true,
      footer: forPrint
        ? '<button class="btn btn-ghost" id="qrCancel">Отмена</button>' +
          '<button class="btn btn-primary" id="qrDoPrint">Печать</button>'
        : '<button class="btn btn-ghost" id="qrCancel">Закрыть</button>',
      after: function () {
        var cancel = document.getElementById('qrCancel');
        if (cancel) cancel.addEventListener('click', App.closeModal);

        var sel = document.getElementById('qrDensity');
        var grid = document.querySelector('.qr-grid');

        function applyDensity(n) {
          if (!grid) return;
          grid.className = 'qr-grid qr-print qr-cols-' + n;
          var hint = document.getElementById('qrHint');
          if (hint) {
            var perPage = { 3: 9, 4: 15, 5: 20, 6: 30 }[n] || 15;
            var total = devices.length;
            var pages = Math.ceil(total / perPage);
            hint.innerHTML = 'Поместится <strong>' + perPage + '</strong> на лист · ' +
              'всего ' + total + ' → <strong>' + pages + '</strong> ' +
              (pages === 1 ? 'страница' : pages < 5 ? 'страницы' : 'страниц');
          }
        }

        if (sel) {
          applyDensity(parseInt(sel.value, 10));
          sel.addEventListener('change', function () {
            applyDensity(parseInt(sel.value, 10));
          });
        }

        var pr = document.getElementById('qrDoPrint');
        if (pr) pr.addEventListener('click', function () { window.print(); });
      }
    };
  };

  /* ============================================================
     КАРТОЧКА ПРИБОРА (по QR)
     ============================================================ */
  V.siCard = function (id) {
    var d = DataLoader.findDevice(id);
    if (!d) {
      return '<div class="si-card-wrap">' +
        '<button class="si-close" id="siClose" title="Закрыть" aria-label="Закрыть">&times;</button>' +
        '<div class="si-card"><div class="si-body" style="text-align:center;padding:50px 20px">' +
        '<div class="empty-icon">⌕</div>' +
        '<h2 style="color:var(--blue-dark);margin:10px 0">Прибор не найден</h2>' +
        '<p style="color:var(--grey-500)">Идентификатор: <strong>' + esc(id) + '</strong></p>' +
        '</div></div></div>';
    }

    var vs = DataLoader.validStatus(d.valid);
    var ms = DataLoader.matchStatus(d.match);

    var rows = [
      ['Заводской номер', d.serial],
      ['Тип СИ', d.type],
      ['Номер в Госреестре', d.gosreestr],
      ['ГРС', d._grs || '—'],
      ['Объект установки', d.object],
      ['Дата поверки', d.date],
      ['Действительна до', d.valid],
      ['Номер свидетельства', d.cert],
      ['Поверитель', d.verifier],
      ['Владелец', d.owner],
      ['Реестр', ms.label]
    ].filter(function (r) { return r[1]; }).map(function (r) {
      return '<div class="si-row"><div class="si-label">' + esc(r[0]) + '</div>' +
        '<div class="si-value">' + esc(r[1]) + '</div></div>';
    }).join('');

    var statusRow = '<div class="si-row"><div class="si-label">Статус</div>' +
      '<div class="si-value"><span class="tag ' + vs.cls + '">' + esc(vs.label) + '</span></div></div>';

        var cardLink = d.card && /^https?:/i.test(d.card)
      ? '<div class="si-row"><div class="si-label">ФГИС «Аршин»</div>' +
        '<div class="si-value">' +
        '<a class="si-fgis" href="' + esc(d.card) + '" target="_blank" rel="noopener">' +
        'Открыть карточку в Аршине ↗</a></div></div>'
      : '<div class="si-row"><div class="si-label">ФГИС «Аршин»</div>' +
        '<div class="si-value" style="color:var(--grey-500);font-weight:400">' +
        'ссылка не указана в базе</div></div>';

    return '<div class="si-card-wrap">' +
      '<button class="si-close" id="siClose" title="Закрыть" aria-label="Закрыть">&times;</button>' +
      '<div class="si-card">' +
      '<div class="si-head">' +
      '<h2>' + esc(d.name) + '</h2>' +
      '<div class="si-type">' + esc(d.type || '') + '</div>' +
      '</div>' +
      '<div class="si-body">' + rows + statusRow + cardLink + '</div>' +
      '<div class="si-footer">Березанское ЛПУМГ · данные обновлены ' +
      esc(DB.meta.built || '') + '</div>' +
      '</div>' +
      '</div>';
  };

  /* ============================================================
     ПАРОЛИ (Admin)
     ============================================================ */
  V.passwords = function () {
    if (!Auth.isAdmin()) {
      return pageHead('Пароли и доступы', '') + emptyState('Доступ только для администратора');
    }

    var pw = Store.getPasswords();

    var roles = [
      ['Admin', 'Администратор', 'Полный доступ: все разделы, включая поверку, пароли и QR-коды'],
      ['User', 'Приборист', 'ТО, Журнал ТО, Документация, Привязка сканов, Замечания, СИ на ГРС'],
      ['Operator', 'Оператор', 'Документация, Замечания, СИ на ГРС (без снятия замечаний)'],
      ['RemoveNote', 'Снятие замечаний', 'Пароль для снятия замечания']
    ];

    var rows = roles.map(function (r) {
      return '<tr>' +
        '<td><strong>' + esc(r[1]) + '</strong></td>' +
        '<td><input type="text" class="input pwd-input" data-role="' + esc(r[0]) + '" value="' + esc(pw[r[0]]) + '"></td>' +
        '<td style="font-size:11.5px;color:var(--grey-500)">' + esc(r[2]) + '</td>' +
        '</tr>';
    }).join('');

    var html = pageHead('Пароли и доступы', 'Изменение паролей ролей');

    html += '<div class="card"><div class="card-body tight">' +
      '<div class="table-wrap"><table class="data">' +
      '<thead><tr><th>Роль</th><th>Пароль</th><th>Что доступно</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></div></div>';

    html += '<div class="card"><div class="card-body">' +
      '<div class="page-actions">' +
      '<button class="btn btn-primary" id="pwdSave">Сохранить пароли</button>' +
      '<button class="btn btn-ghost" id="pwdReset">Сбросить на заводские</button>' +
      '<button class="btn btn-ghost" id="pwdExport">Экспорт данных</button>' +
      '<button class="btn btn-ghost" id="pwdImport">Импорт данных</button>' +
      '</div></div></div>';

    // Supabase
    var sbUrl = (window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url) || '';
    var sbKey = (window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.key) || '';
    var sbOk = Api.configured();

    html += '<div class="card"><div class="card-head">' +
      '<div class="card-title">Облачная база (Supabase)</div>' +
      '<span class="tag ' + (sbOk ? 'tag-green' : 'tag-red') + '">' +
      (sbOk ? 'подключено' : 'не настроено') + '</span>' +
      '</div>' +
      '<div class="card-body">' +
      '<p style="font-size:12.5px;color:var(--grey-700);margin-bottom:14px;line-height:1.6">' +
      'Замечания, фото и записи ТО хранятся в облаке и видны всем пользователям. ' +
      'Ключ доступа публичный (publishable) — так и задумано, доступ ограничивается правилами на сервере.' +
      '</p>' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Project URL</label>' +
      '<input type="text" class="input" value="' + esc(sbUrl) + '" readonly ' +
      'style="background:var(--grey-100);color:var(--grey-500)"></div>' +
      '</div>' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Publishable key</label>' +
      '<input type="text" class="input" value="' + esc(sbKey) + '" readonly ' +
      'style="background:var(--grey-100);color:var(--grey-500)"></div>' +
      '</div>' +
      '<div class="page-actions">' +
      '<button class="btn btn-primary btn-sm" id="sbTest">Проверить подключение</button>' +
      '</div>' +
      '<div id="sbStatus" style="margin-top:10px;font-size:12px"></div>' +
      '</div></div>';

    // Бэкап сайта
    html += '<div class="card"><div class="card-head">' +
      '<div class="card-title">Бэкап сайта</div>' +
      '<span class="tag tag-green">восстановление</span></div>' +
      '<div class="card-body">' +
      '<p style="font-size:12.5px;color:var(--grey-700);margin-bottom:14px;line-height:1.6">' +
      'Создаёт снимок данных сайта: документы, замечания, записи ТО, привязки и настройки. ' +
      'Можно выбрать, что сохранять, и указать папку на компьютере для копии файлов.' +
      '</p>' +
      '<div class="page-actions">' +
      '<button class="btn btn-primary" id="btnBackup">Создать бэкап</button>' +
      '<button class="btn btn-ghost" id="btnBackupList">История бэкапов</button>' +
      '</div>' +
      '<div id="backupInfo" style="margin-top:12px;font-size:12px;color:var(--grey-500)"></div>' +
      '</div></div>';

    html += '<div class="card"><div class="card-body" style="font-size:12px;color:var(--grey-500)">' +
      'Пароли ролей сохраняются в браузере и действуют на этом устройстве. ' +
      'Замечания, фото и записи ТО хранятся в облаке.' +
      '</div></div>';

    return html;
  };

  V.afterPasswords = function () {
    var save = document.getElementById('pwdSave');
    if (save) {
      save.addEventListener('click', function () {
        Array.prototype.slice.call(document.querySelectorAll('.pwd-input')).forEach(function (inp) {
          Store.setPassword(inp.getAttribute('data-role'), inp.value.trim());
        });
        App.toast('Пароли сохранены', 'success');
      });
    }

    var reset = document.getElementById('pwdReset');
    if (reset) {
      reset.addEventListener('click', function () {
        if (!confirm('Сбросить все пароли на заводские?')) return;
        Store.resetPasswords();
        App.toast('Пароли сброшены', 'success');
        App.render();
      });
    }

    var exp = document.getElementById('pwdExport');
    if (exp) {
      exp.addEventListener('click', function () {
        var data = Store.exportAll();
        var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'ЛПУМГ_данные_' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        App.toast('Экспортировано', 'success');
      });
    }

    var imp = document.getElementById('pwdImport');
    if (imp) {
      imp.addEventListener('click', function () {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json';
        inp.onchange = function () {
          var file = inp.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function () {
            try {
              var obj = JSON.parse(reader.result);
              Store.importAll(obj);
              App.toast('Импортировано', 'success');
              App.render();
            } catch (e) {
              App.toast('Ошибка чтения файла', 'error');
            }
          };
          reader.readAsText(file);
        };
        inp.click();
      });
    }

    var sbTest = document.getElementById('sbTest');
    if (sbTest) {
      sbTest.addEventListener('click', function () {
        var st = document.getElementById('sbStatus');
        st.innerHTML = '<span style="color:var(--grey-500)">Проверка…</span>';
        Api.loadConfig();
        Api.test().then(function (res) {
          if (res.ok) {
            st.innerHTML = '<span class="tag tag-green">Подключение работает</span>';
            App.toast('Подключение работает', 'success');
          } else {
            st.innerHTML = '<span class="tag tag-red">Ошибка</span> ' +
              '<span style="color:var(--red)">' + esc(res.error || '') + '</span>';
          }
        });
      });
    }

    /* ---------- бэкап ---------- */
    var bkBtn = document.getElementById('btnBackup');
    if (bkBtn) {
      bkBtn.addEventListener('click', function () {
        App.openBackupModal();
      });
    }

    var bkList = document.getElementById('btnBackupList');
    if (bkList) {
      bkList.addEventListener('click', function () {
        App.openBackupList();
      });
    }

    var info = document.getElementById('backupInfo');
    if (info) {
      DocSync.backup.list().then(function (rows) {
        if (rows && rows.length) {
          var r = rows[0];
          info.textContent = 'Последний бэкап: ' +
            new Date(r.created_at).toLocaleString('ru-RU') +
            ' · документов: ' + r.files_count +
            ' · размер: ' + Math.round((r.size_bytes || 0) / 1024) + ' КБ';
        } else {
          info.textContent = 'Бэкапов пока нет';
        }
      }).catch(function () {
        info.textContent = '';
      });
    }
  };

  global.Views = V;
})(window);
