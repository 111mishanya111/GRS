/* ============================================================
   Главный контроллер
   ============================================================ */
(function (global) {
  'use strict';

  var BASE_URL = 'https://111mishanya111.github.io/GRS/';

  /* ID прибора из заводского номера (латиница, цифры, дефис) */
  function makeDeviceId(serial, existing) {
    var s = String(serial || '').toLowerCase();
    var map = { 'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z',
      'и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s',
      'т':'t','у':'u','ф':'f','х':'h','ц':'c','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y',
      'ь':'','э':'e','ю':'yu','я':'ya' };
    var out = '';
    for (var i = 0; i < s.length; i++) {
      out += (map[s[i]] !== undefined ? map[s[i]] : s[i]);
    }
    out = out.replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!out) out = 'device';
    out = out.slice(0, 10);

    var used = {};
    (existing || []).forEach(function (p) { used[String(p.id)] = true; });

    if (!used[out]) return out;
    var n = 2;
    while (used[out + '-' + n]) n++;
    return out + '-' + n;
  }

  /* HTML-экранирование */
  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var TABS = [
    { id: 'home', name: 'Главная' },
    { id: 'to', name: 'ТО' },
    { id: 'tojournal', name: 'Журнал ТО' },
    { id: 'docs', name: 'Документация' },
    { id: 'bind', name: 'Привязка' },
    { id: 'notes', name: 'Замечания' },
    { id: 'poverka', name: 'Поверка' },
    { id: 'expiry', name: 'Окончание поверки' },
    { id: 'si', name: 'СИ на ГРС' },
    { id: 'passwords', name: 'Пароли' }
  ];

  var App = {
    currentTab: '',
    params: {},
    toastTimer: null,

    /* ---------- инициализация ---------- */
    init: function () {
      bindLogin();
      bindModal();

      var role = Auth.current();

      // карточка прибора по QR открывается без входа —
      // наклейку сканируют с телефона, пароля под рукой нет
      if (App.isDeviceLink()) {
        App.showApp();
        return;
      }

      if (role) {
        App.showApp();
      } else {
        App.showLogin();
      }

      window.addEventListener('hashchange', App.route);
    },

    /* ---------- карточка прибора ---------- */
    /* Поддерживаем три формата ссылки:
       ?si=<id>        — формат QR-кодов (надёжнее для сканеров)
       #/si/<id>       — внутренние ссылки
       ?id=<id>        — на случай старых наклеек */
    deviceParam: function () {
      var q = (location.search || '').replace(/^\?/, '');
      if (!q) return '';
      var pairs = q.split('&');
      for (var i = 0; i < pairs.length; i++) {
        var kv = pairs[i].split('=');
        var k = decodeURIComponent(kv[0] || '');
        if (k === 'si' || k === 'id') {
          return decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
        }
      }
      return '';
    },

    hashDevice: function () {
      var hash = location.hash.replace(/^#\/?/, '');
      var parts = hash.split('/');
      if (parts[0] === 'si' && parts[1]) {
        return decodeURIComponent(parts[1]);
      }
      return '';
    },

    isDeviceLink: function () {
      return !!(App.deviceParam() || App.hashDevice());
    },

    /* ---------- вход ---------- */
    showLogin: function () {
      document.getElementById('loginScreen').classList.remove('hidden');
      document.getElementById('app').classList.add('hidden');
      setTimeout(function () {
        var inp = document.getElementById('loginPassword');
        if (inp) inp.focus();
      }, 100);
    },

    showApp: function () {
      document.getElementById('loginScreen').classList.add('hidden');
      document.getElementById('app').classList.remove('hidden');
      App.renderNav();
      App.route();
    },

    renderNav: function () {
      var role = Auth.current();
      var navBox = document.getElementById('topbarNav');
      var badge = document.getElementById('roleBadge');
      var logout = document.getElementById('logoutBtn');

      if (!role) {
        // карточку по QR смотрят без входа
        navBox.innerHTML = '';
        badge.textContent = '';
        badge.className = 'role-badge hidden';
        if (logout) {
          logout.textContent = 'Войти';
          logout.onclick = function () {
            location.hash = '';
            App.showLogin();
          };
        }
        return;
      }

      if (logout) {
        logout.textContent = 'Выйти';
        logout.onclick = null;
      }

      badge.textContent = role.title;
      badge.className = 'role-badge ' + role.cls;

      var nav = TABS.filter(function (t) {
        return role.tabs.indexOf(t.id) !== -1;
      }).map(function (t) {
        return '<button class="nav-link' + (t.id === App.currentTab ? ' active' : '') +
          '" data-tab="' + t.id + '">' + t.name + '</button>';
      }).join('');

      navBox.innerHTML = nav;

      Array.prototype.slice.call(document.querySelectorAll('.nav-link')).forEach(function (b) {
        b.addEventListener('click', function () {
          App.go(b.getAttribute('data-tab'));
        });
      });

      var counts = DB.meta.counts || {};
      document.getElementById('footerInfo').textContent =
        'ГРС: ' + (counts.grs || DB.grs.length) +
        ' · приборов: ' + (counts.poverka || DB.poverka.length) +
        ' · обновлено: ' + (DB.meta.built || '—');
    },

    /* ---------- карточка прибора ---------- */
    /* Показывает карточку в модальном окне (двойной клик по строке) */
    openDeviceCard: function (id) {
      var html = Views.siCard(id);
      App.openModal({
        title: 'Карточка прибора',
        body: html,
        wide: false,
        footer: '<button class="btn btn-ghost" id="cardClose2">Закрыть</button>',
        after: function () {
          var c1 = document.getElementById('siClose');
          if (c1) c1.addEventListener('click', App.closeModal);
          var c2 = document.getElementById('cardClose2');
          if (c2) c2.addEventListener('click', App.closeModal);
        }
      });
    },

    /* ---------- выбор документов для привязки ---------- */
    openBindPicker: function (grs, onDone) {
      var cfg = Views.bindPicker(grs);
      App.openModal(cfg);
      // после привязки обновляем таблицу
      Views._bindRefresh = function () {
        if (typeof onDone === 'function') onDone();
      };
    },

    /* ---------- перезагрузка приборов ---------- */
    reloadDevices: function () {
      if (!Api.configured()) return Promise.resolve();
      return Api.devices.list().then(function (rows) {
        if (rows && rows.length) {
          if (typeof DataLoader !== 'undefined' && DataLoader.mergeDevices) {
            DataLoader.mergeDevices(rows);
          }
        }
        return rows;
      }).catch(function () { return []; });
    },

    /* ---------- редактирование прибора ---------- */
    openDeviceEdit: function (dev, onDone) {
      var isNew = !dev;
      dev = dev || {};

      function field(id, label, value, opts) {
        opts = opts || {};
        var req = opts.required ? ' <span style="color:var(--red)">*</span>' : '';
        var input;
        if (opts.options) {
          input = '<select class="select" id="de_' + id + '">' +
            opts.options.map(function (o) {
              return '<option value="' + esc(o) + '"' +
                (String(value) === o ? ' selected' : '') + '>' + esc(o) + '</option>';
            }).join('') + '</select>';
        } else {
          input = '<input type="text" class="input" id="de_' + id +
            '" value="' + esc(value || '') + '"' +
            (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '>';
        }
        return '<div class="form-group' + (opts.grow ? ' grow' : '') + '">' +
          '<label class="form-label">' + esc(label) + req + '</label>' + input + '</div>';
      }

      var grsList = DB.grs.slice();
      grsList.unshift('');

      var body =
        '<div class="de-grid">' +
        '<div class="form-row">' +
        field('name', 'Наименование СИ', dev.name, { grow: true, required: true }) +
        '</div>' +
        '<div class="form-row">' +
        field('serial', 'Заводской номер', dev.serial, { required: true }) +
        field('type', 'Тип СИ', dev.type, { grow: true }) +
        '</div>' +
        '<div class="form-row">' +
        field('grs', 'ГРС', dev._grs || dev.grs, { options: grsList, grow: true }) +
        field('gosreestr', 'Номер в Госреестре', dev.gosreestr) +
        '</div>' +
        '<div class="form-row">' +
        field('date', 'Дата поверки', dev.date, { placeholder: 'ДД.ММ.ГГГГ' }) +
        field('valid', 'Действительна до', dev.valid, { placeholder: 'ДД.ММ.ГГГГ' }) +
        '</div>' +
        '<div class="form-row">' +
        field('cert', 'Номер свидетельства', dev.cert, { grow: true }) +
        field('verifier', 'Поверитель', dev.verifier) +
        '</div>' +
        '<div class="form-row">' +
        field('match', 'Реестр', dev.match, {
          options: ['', 'совпадает', 'не совпадает', 'нет поверки', 'не подлежит поверке']
        }) +
        field('owner', 'Владелец', dev.owner || 'Березанское ЛПУМГ', { grow: true }) +
        '</div>' +
        '<div class="form-row">' +
        field('object', 'Объект установки', dev.object, { grow: true }) +
        '</div>' +
        '<div class="form-row">' +
        field('card', 'Ссылка на ФГИС Аршин', dev.card,
          { grow: true, placeholder: 'https://fgis.gost.ru/...' }) +
        '</div>' +
        '<div class="form-row">' +
        field('note', 'Примечание', dev.note, { grow: true }) +
        '</div>' +
        '</div>';

      App.openModal({
        title: isNew ? 'Добавить прибор' : 'Редактировать прибор',
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="deCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="deSave">' +
                (isNew ? 'Добавить' : 'Сохранить') + '</button>',
        after: function () {
          document.getElementById('deCancel').addEventListener('click', App.closeModal);

          document.getElementById('deSave').addEventListener('click', function () {
            function val(id) {
              var el = document.getElementById('de_' + id);
              return el ? String(el.value || '').trim() : '';
            }

            var name = val('name');
            var serial = val('serial');

            if (!name) return App.toast('Укажите наименование', 'error');
            if (!serial) return App.toast('Укажите заводской номер', 'error');

            var data = {
              name: name,
              serial: serial,
              type: val('type'),
              grs: val('grs'),
              object: val('object') || (val('grs') ? 'ГРС ' + val('grs') : ''),
              gosreestr: val('gosreestr'),
              date: val('date'),
              valid: val('valid'),
              cert: val('cert'),
              verifier: val('verifier'),
              match: val('match'),
              owner: val('owner'),
              card: val('card'),
              note: val('note')
            };

            // ID: для нового прибора — из заводского номера
            if (isNew) {
              data.id = makeDeviceId(serial, DB.poverka);
            } else {
              data.id = dev.id;
            }

            var btn = document.getElementById('deSave');
            btn.disabled = true;
            btn.textContent = 'Сохранение…';

            var op = isNew
              ? Api.devices.add(data)
              : Api.devices.update(dev.id, data);

            op.then(function () {
              App.closeModal();
              App.toast(isNew ? 'Прибор добавлен' : 'Сохранено', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = isNew ? 'Добавить' : 'Сохранить';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- перезагрузка документов ---------- */
    reloadDocs: function (grs) {
      if (typeof Views !== 'undefined' && Views.refreshDocs) {
        Views.refreshDocs();
      }
      if (App.currentTab === 'docs') {
        App.render();
      }
    },

    /* ---------- загрузка документа (добавить / заменить) ---------- */
    /* opts = { path, title } или null для нового */
    openDocUpload: function (grs, opts, onDone) {
      var isReplace = !!(opts && opts.path);

      var folders = [
        { id: 'regulations', title: 'Регламенты и ППР' },
        { id: 'tk', title: 'Технологические карты' },
        { id: 'acts', title: 'Акты проверки' },
        { id: 'instructions', title: 'Инструкции' },
        { id: 'schedules', title: 'Графики' },
        { id: 'signed', title: 'Подписанные документы' },
        { id: 'scans', title: 'Схемы и сканы' }
      ];

      var body =
        (isReplace
          ? '<div class="doc-upload-info">' +
            'Замена файла: <strong>' + esc(opts.title) + '</strong><br>' +
            '<span style="font-size:11.5px;color:var(--grey-500)">' +
            'Путь: ' + esc(opts.path) + '</span></div>'
          : '<div class="form-row">' +
            '<div class="form-group grow"><label class="form-label">Папка</label>' +
            '<select class="select" id="duFolder">' +
            folders.map(function (f) {
              return '<option value="' + f.id + '">' + esc(f.title) + '</option>';
            }).join('') +
            '</select></div></div>' +
            '<div class="form-row">' +
            '<div class="form-group grow"><label class="form-label">Имя файла</label>' +
            '<input type="text" class="input" id="duName" ' +
            'placeholder="Например: Схема ГРС Тихорецк.pdf"></div></div>') +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Файл</label>' +
        '<input type="file" class="input" id="duFile" ' +
        'accept=".pdf,.xlsx,.xls,.docx,.doc,.png,.jpg,.jpeg,.webp,.csv,.txt"></div>' +
        '</div>' +
        '<div id="duPreview" style="margin-top:10px"></div>' +
        '<div id="duProgress" style="margin-top:10px"></div>';

      App.openModal({
        title: isReplace ? 'Заменить файл' : 'Добавить документ',
        body: body,
        wide: false,
        footer: '<button class="btn btn-ghost" id="duCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="duSave" disabled>' +
                (isReplace ? 'Заменить' : 'Загрузить') + '</button>',
        after: function () {
          var fileInput = document.getElementById('duFile');
          var saveBtn = document.getElementById('duSave');
          var preview = document.getElementById('duPreview');
          var file = null;

          document.getElementById('duCancel').addEventListener('click', App.closeModal);

          fileInput.addEventListener('change', function () {
            file = fileInput.files[0] || null;
            if (!file) {
              saveBtn.disabled = true;
              preview.innerHTML = '';
              return;
            }
            if (file.size > 50 * 1024 * 1024) {
              App.toast('Файл больше 50 МБ', 'error');
              fileInput.value = '';
              file = null;
              saveBtn.disabled = true;
              return;
            }
            preview.innerHTML = '<div class="tag tag-green">' + esc(file.name) +
              ' · ' + Math.round(file.size / 1024) + ' КБ</div>';
            saveBtn.disabled = false;

            // для нового файла подставляем имя
            var nameInput = document.getElementById('duName');
            if (nameInput && !nameInput.value) nameInput.value = file.name;
          });

          saveBtn.addEventListener('click', function () {
            if (!file) return App.toast('Выберите файл', 'error');

            var path;
            if (isReplace) {
              path = opts.path;
            } else {
              var folder = document.getElementById('duFolder').value;
              var name = (document.getElementById('duName').value || file.name).trim();
              if (!name) return App.toast('Укажите имя файла', 'error');
              path = folder + '/' + name;
            }

            saveBtn.disabled = true;
            saveBtn.textContent = 'Загрузка…';

            var prog = document.getElementById('duProgress');
            function show(text) {
              if (prog) prog.innerHTML = '<div class="doc-progress-text">' + esc(text) + '</div>';
            }

            show('Загружаю файл в облако…');

            Api.files.upload(path, file).then(function () {
              show('Сохраняю в список документов…');
              var folder = path.indexOf('/') > 0 ? path.split('/')[0] : 'root';
              var name = path.split('/').pop();

              return DocSync.documents.upsert({
                path: path,
                folder: folder,
                name: name,
                size_bytes: file.size,
                mime: file.type || DocSync.guessMime(name),
                hash: '',
                storage_path: path,
                updated_at: new Date().toISOString()
              });
            }).then(function () {
              App.closeModal();
              App.toast(isReplace ? 'Файл заменён' : 'Документ добавлен', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              saveBtn.disabled = false;
              saveBtn.textContent = isReplace ? 'Заменить' : 'Загрузить';
              show('');
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- бэкап сайта ---------- */
    openBackupModal: function () {
      var parts = DocSync.backup.PARTS;
      var supportFs = LocalFS.supported();

      var checks = parts.map(function (p) {
        var checked = (p.id === 'documents' || p.id === 'notes' ||
                       p.id === 'to' || p.id === 'bindings') ? ' checked' : '';
        return '<label class="bk-part">' +
          '<input type="checkbox" class="bk-part-chk" data-id="' + p.id + '"' + checked + '>' +
          '<span class="bk-part-body">' +
          '<strong>' + esc(p.title) + '</strong>' +
          '<span>' + esc(p.desc) + '</span>' +
          '</span></label>';
      }).join('');

      var body =
        '<div class="bk-section">' +
        '<div class="bk-label">Что сохранить</div>' +
        '<div class="bk-parts">' + checks + '</div>' +
        '</div>' +
        '<div class="bk-section">' +
        '<div class="bk-label">Куда сохранить копию</div>' +
        (supportFs
          ? '<div class="bk-folder">' +
            '<div id="bkFolderState" class="bk-folder-state">' +
            'Папка не выбрана — бэкап сохранится только в облаке</div>' +
            '<button class="btn btn-ghost btn-sm" id="bkPickFolder">Указать папку</button>' +
            '</div>'
          : '<div class="bk-folder-state" style="color:var(--orange)">' +
            'Выбор папки недоступен в этом браузере. Откройте сайт в Chrome или Edge. ' +
            'Бэкап сохранится в облаке.</div>') +
        '</div>' +
        '<div id="bkProgress" style="margin-top:12px"></div>';

      App.openModal({
        title: 'Создать бэкап сайта',
        body: body,
        wide: false,
        footer: '<button class="btn btn-ghost" id="bkCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="bkCreate">Создать бэкап</button>',
        after: function () {
          var folder = null;

          document.getElementById('bkCancel').addEventListener('click', App.closeModal);

          var pickBtn = document.getElementById('bkPickFolder');
          if (pickBtn) {
            pickBtn.addEventListener('click', function () {
              LocalFS.pickFolder(LocalFS.BACKUP_KEY).then(function (h) {
                folder = h;
                var st = document.getElementById('bkFolderState');
                if (st) {
                  st.innerHTML = '<span class="tag tag-green">Папка: ' +
                    esc(LocalFS.folderName(h)) + '</span>';
                }
              }).catch(function (e) {
                if (e && e.name === 'AbortError') return;
                App.toast('Ошибка: ' + e.message, 'error');
              });
            });

            // подхватываем ранее выбранную папку
            LocalFS.loadHandle(LocalFS.BACKUP_KEY).then(function (h) {
              if (!h) return;
              folder = h;
              var st = document.getElementById('bkFolderState');
              if (st) {
                st.innerHTML = '<span class="tag tag-green">Папка: ' +
                  esc(LocalFS.folderName(h)) + '</span>';
              }
            });
          }

          document.getElementById('bkCreate').addEventListener('click', function () {
            var chosen = {};
            Array.prototype.slice.call(document.querySelectorAll('.bk-part-chk'))
              .forEach(function (c) {
                if (c.checked) chosen[c.getAttribute('data-id')] = true;
              });

            if (!Object.keys(chosen).length) {
              return App.toast('Отметьте хотя бы один пункт', 'error');
            }

            var btn = document.getElementById('bkCreate');
            btn.disabled = true;
            btn.textContent = 'Создаю…';

            var prog = document.getElementById('bkProgress');
            function showProgress(text, pct) {
              if (!prog) return;
              if (!text) { prog.innerHTML = ''; return; }
              var bar = '';
              if (typeof pct === 'number') {
                bar = '<div class="bk-bar"><div class="bk-bar-fill" style="width:' +
                  Math.max(0, Math.min(100, pct)) + '%"></div></div>';
              }
              prog.innerHTML = '<div class="bk-progress-text">' + esc(text) + '</div>' + bar;
            }

            DocSync.backup.create({
              parts: chosen,
              folder: folder,
              label: ''
            }, showProgress).then(function (res) {
              App.closeModal();

              var msg = 'Бэкап создан';
              if (res.row) msg += ' · документов: ' + res.row.files_count;
              if (res.savedToFolder) msg += ' · сохранён в папку';
              App.toast(msg, 'success');

              if (App.currentTab === 'passwords') App.render();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = 'Создать бэкап';
              showProgress('');
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- история бэкапов ---------- */
    openBackupList: function () {
      App.openModal({
        title: 'История бэкапов',
        body: '<div id="backupListBody"><div class="empty">Загрузка…</div></div>',
        wide: true,
        footer: '<button class="btn btn-ghost" id="bkClose">Закрыть</button>',
        after: function () {
          document.getElementById('bkClose').addEventListener('click', App.closeModal);
          App.loadBackupList();
        }
      });
    },

    loadBackupList: function () {
      var box = document.getElementById('backupListBody');
      if (!box) return;

      DocSync.backup.list().then(function (rows) {
        if (!rows || !rows.length) {
          box.innerHTML = '<div class="empty">Бэкапов пока нет</div>';
          return;
        }

        var trs = rows.map(function (r) {
          var when = new Date(r.created_at).toLocaleString('ru-RU');
          var size = r.size_bytes ? Math.round(r.size_bytes / 1024) + ' КБ' : '—';
          return '<tr>' +
            '<td>' + when + '</td>' +
            '<td>' + esc(r.label || '—') + '</td>' +
            '<td class="num">' + (r.files_count || 0) + '</td>' +
            '<td class="num">' + size + '</td>' +
            '<td>' +
            '<button class="btn btn-xs btn-primary bk-restore" data-id="' + esc(r.id) + '">Восстановить</button> ' +
            '<button class="btn btn-xs btn-ghost bk-delete" data-id="' + esc(r.id) + '">Удалить</button>' +
            '</td></tr>';
        }).join('');

        box.innerHTML = '<div class="table-wrap"><table class="data">' +
          '<thead><tr><th>Дата</th><th>Название</th><th class="num">Документов</th>' +
          '<th class="num">Размер</th><th></th></tr></thead><tbody>' + trs + '</tbody></table></div>';

        Array.prototype.slice.call(box.querySelectorAll('.bk-restore')).forEach(function (b) {
          b.addEventListener('click', function () {
            var id = b.getAttribute('data-id');
            if (!confirm('Восстановить документы из этого бэкапа?\n\n' +
                         'Текущий список документов будет заменён.')) return;
            b.disabled = true;
            b.textContent = '…';
            DocSync.backup.restore(id).then(function (res) {
              App.toast('Восстановлено: документов ' + res.documents, 'success');
              App.closeModal();
              App.render();
            }).catch(function (e) {
              b.disabled = false;
              b.textContent = 'Восстановить';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        });

        Array.prototype.slice.call(box.querySelectorAll('.bk-delete')).forEach(function (b) {
          b.addEventListener('click', function () {
            if (!confirm('Удалить этот бэкап?')) return;
            DocSync.backup.remove(b.getAttribute('data-id')).then(function () {
              App.toast('Бэкап удалён', 'success');
              App.loadBackupList();
            }).catch(function (e) {
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        });
      }).catch(function (e) {
        box.innerHTML = '<div class="empty">Ошибка: ' + esc(e.message) + '</div>';
      });
    },

    /* ---------- роутинг ---------- */
    route: function () {
      // карточка прибора: ?si=<id> или #/si/<id>
      var devId = App.deviceParam() || App.hashDevice();
      if (devId) {
        App.currentTab = 'si';
        App.renderNav();
        document.getElementById('content').innerHTML = Views.siCard(devId);
        App.bindGoto();
        App.bindCardClose();
        window.scrollTo(0, 0);
        return;
      }

      var hash = location.hash.replace(/^#\/?/, '');
      var parts = hash.split('/');
      var page = parts[0] || 'home';

      if (!Auth.current()) { App.showLogin(); return; }

      if (!Auth.can(page)) {
        page = 'home';
      }

      App.currentTab = page;
      App.renderNav();
      App.render();
      window.scrollTo(0, 0);
    },

    /* крестик в левом верхнем углу карточки */
    bindCardClose: function () {
      var btn = document.getElementById('siClose');
      if (!btn) return;
      btn.addEventListener('click', function () {
        // убираем ?si=... из адреса
        try { history.replaceState(null, '', location.pathname); } catch (e) {}

        if (Auth.current()) {
          App.currentTab = 'home';
          App.renderNav();
          App.render();
          location.hash = '#/home';
        } else {
          App.showLogin();
        }
      });
    },

    go: function (tab, params) {
      App.params = params || {};
      if (tab === 'si' && params && params.grs) {
        location.hash = '#/si';
        setTimeout(function () {
          var sel = document.getElementById('siGrs');
          if (sel) { sel.value = params.grs; sel.dispatchEvent(new Event('change')); }
        }, 60);
        return;
      }
      location.hash = '#/' + tab;
    },

    render: function () {
      var page = App.currentTab || 'home';
      var view = Views[page];
      var content = document.getElementById('content');

      if (!view) {
        content.innerHTML = '<div class="empty">Страница не найдена</div>';
        return;
      }

      try {
        content.innerHTML = view(App.params || {});
      } catch (e) {
        console.error(e);
        content.innerHTML = '<div class="empty">Ошибка отображения: ' + e.message + '</div>';
        return;
      }

      var after = Views['after' + page.charAt(0).toUpperCase() + page.slice(1)];
      if (after) {
        try { after(App.params || {}); } catch (e) { console.error(e); }
      }

      App.bindGoto();
    },

    bindGoto: function () {
      Array.prototype.slice.call(document.querySelectorAll('[data-goto]')).forEach(function (b) {
        if (b._bound) return;
        b._bound = true;
        b.addEventListener('click', function () {
          var t = b.getAttribute('data-goto');
          if (!Auth.current()) {
            // карточку смотрят без входа — предлагаем войти
            location.hash = '';
            App.showLogin();
            return;
          }
          if (t && Auth.can(t)) App.go(t);
        });
      });
    },

    /* ---------- URL прибора ---------- */
    deviceUrl: function (serial) {
      return BASE_URL + '#/si/' + encodeURIComponent(serial);
    },

    /* ---------- модальные окна ---------- */
    openModal: function (cfg) {
      var modal = document.getElementById('modal');
      var box = modal.querySelector('.modal-box');

      document.getElementById('modalTitle').textContent = cfg.title || '';
      document.getElementById('modalBody').innerHTML = cfg.body || '';
      document.getElementById('modalFoot').innerHTML = cfg.footer || '';

      box.classList.toggle('wide', !!cfg.wide);
      modal.classList.remove('hidden');
      document.body.classList.add('modal-open');

      if (cfg.after) setTimeout(cfg.after, 30);
    },

    closeModal: function () {
      document.getElementById('modal').classList.add('hidden');
      document.body.classList.remove('modal-open');
    },

    /* ---------- уведомления ---------- */
    toast: function (msg, type) {
      var t = document.getElementById('toast');
      t.textContent = msg;
      t.className = 'toast' + (type ? ' ' + type : '');
      t.classList.remove('hidden');
      clearTimeout(App.toastTimer);
      App.toastTimer = setTimeout(function () {
        t.classList.add('hidden');
      }, 2800);
    },

    /* ---------- модал: добавить замечание ---------- */
    openNoteModal: function (onDone) {
      var opts = DB.grs.map(function (g) {
        return '<option value="' + g + '">' + g + '</option>';
      }).join('');

      var body =
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">ГРС</label>' +
        '<select class="select" id="nGrs">' + opts + '</select></div>' +
        '<div class="form-group"><label class="form-label">Дата</label>' +
        '<input type="date" class="input" id="nDate" value="' + new Date().toISOString().slice(0, 10) + '"></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Замечание</label>' +
        '<textarea class="textarea" id="nText" placeholder="Опишите замечание"></textarea></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Кто внёс</label>' +
        '<input type="text" class="input" id="nAuthor" placeholder="Фамилия И.О."></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Фото</label>' +
        '<input type="file" class="input" id="nPhoto" accept="image/*"></div>' +
        '</div>' +
        '<div id="nPreview"></div>';

      App.openModal({
        title: 'Добавить замечание',
        body: body,
        footer: '<button class="btn btn-ghost" id="nCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="nSave">Добавить</button>',
        after: function () {
          document.getElementById('nCancel').addEventListener('click', App.closeModal);

          var fileInput = document.getElementById('nPhoto');
          var preview = document.getElementById('nPreview');
          var file = null;

          fileInput.addEventListener('change', function () {
            file = fileInput.files[0] || null;
            if (!file) { preview.innerHTML = ''; return; }
            if (file.size > 8 * 1024 * 1024) {
              App.toast('Фото больше 8 МБ', 'error');
              fileInput.value = '';
              file = null;
              return;
            }
            var reader = new FileReader();
            reader.onload = function () {
              preview.innerHTML = '<img src="' + reader.result +
                '" style="max-width:100%;max-height:180px;border-radius:6px;margin-top:8px">';
            };
            reader.readAsDataURL(file);
          });

          document.getElementById('nSave').addEventListener('click', function () {
            var grs = document.getElementById('nGrs').value;
            var date = document.getElementById('nDate').value;
            var text = document.getElementById('nText').value.trim();
            var author = document.getElementById('nAuthor').value.trim();

            if (!text) return App.toast('Опишите замечание', 'error');
            if (!author) return App.toast('Укажите, кто внёс', 'error');

            var btn = document.getElementById('nSave');
            btn.disabled = true;
            btn.textContent = 'Сохранение…';

            var upload = file ? Api.photos.upload(file, grs) : Promise.resolve(null);

            upload.then(function (up) {
              return Api.notes.add({
                grs: grs,
                date: date,
                text: text,
                author: author,
                photoPath: up ? up.path : null
              });
            }).then(function () {
              App.closeModal();
              App.toast('Замечание добавлено', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = 'Добавить';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- модал: снять замечание ---------- */
    openRemoveNoteModal: function (id, onDone, photoPath) {
      var body =
        '<p style="font-size:13px;margin-bottom:14px;color:var(--grey-700)">' +
        'Для снятия замечания введите пароль.</p>' +
        (photoPath
          ? '<p style="font-size:12px;margin-bottom:14px;color:var(--orange);' +
            'background:var(--orange-bg);padding:10px 12px;border-radius:5px">' +
            'Фотография будет удалена. Текст замечания останется в истории.</p>'
          : '') +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Пароль</label>' +
        '<input type="password" class="input" id="rmPwd"></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Кто устранил</label>' +
        '<input type="text" class="input" id="rmBy" placeholder="Фамилия И.О."></div>' +
        '</div>';

      App.openModal({
        title: 'Снять замечание',
        body: body,
        footer: '<button class="btn btn-ghost" id="rmCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="rmSave">Снять</button>',
        after: function () {
          document.getElementById('rmCancel').addEventListener('click', App.closeModal);
          document.getElementById('rmPwd').focus();

          document.getElementById('rmSave').addEventListener('click', function () {
            var pwd = document.getElementById('rmPwd').value;
            var by = document.getElementById('rmBy').value.trim();

            if (!Auth.checkRemovePassword(pwd)) {
              return App.toast('Неверный пароль', 'error');
            }
            if (!by) return App.toast('Укажите, кто устранил', 'error');

            var btn = document.getElementById('rmSave');
            btn.disabled = true;
            btn.textContent = 'Сохранение…';

            Api.notes.close(id, by, photoPath).then(function () {
              App.closeModal();
              App.toast('Замечание снято', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = 'Снять';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- модал: история замечаний ---------- */
    openHistoryModal: function (notes) {
      var cfg = Views.historyModal(notes);
      App.openModal({
        title: cfg.title,
        body: cfg.body,
        wide: cfg.wide,
        footer: '<button class="btn btn-ghost" id="hClose">Закрыть</button>',
        after: function () {
          document.getElementById('hClose').addEventListener('click', App.closeModal);
        }
      });
    },

    /* ---------- модал: QR ---------- */
    openQRModal: function (devices, forPrint) {
      var cfg = Views.qrModal(devices, forPrint);
      App.openModal(cfg);
    }
  };

  /* ---------- привязка обработчиков ---------- */
  function bindLogin() {
    var form = document.getElementById('loginForm');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pwd = document.getElementById('loginPassword').value;
      var err = document.getElementById('loginError');

      var res = Auth.login(pwd);
      if (!res.ok) {
        err.textContent = res.error;
        document.getElementById('loginPassword').value = '';
        return;
      }

      err.textContent = '';
      document.getElementById('loginPassword').value = '';
      App.showApp();
      App.toast('Добро пожаловать, ' + res.role.title, 'success');
    });

    var logout = document.getElementById('logoutBtn');
    if (logout) {
      logout.addEventListener('click', function () {
        Auth.logout();
        location.hash = '';
        App.currentTab = '';
        App.showLogin();
      });
    }
  }

  function bindModal() {
    var close = document.getElementById('modalClose');
    if (close) close.addEventListener('click', App.closeModal);

    var modal = document.getElementById('modal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) App.closeModal();
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') App.closeModal();
    });
  }

  /* ---------- старт ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    DataLoader.load()
      .then(function () {
        App.init();
      })
      .catch(function (e) {
        console.error('Ошибка загрузки данных:', e);
        document.body.innerHTML =
          '<div style="padding:40px;text-align:center;font-family:sans-serif">' +
          '<h2 style="color:#C62828">Не удалось загрузить данные</h2>' +
          '<p style="color:#666;margin-top:10px">' + e.message + '</p>' +
          '<p style="color:#666;margin-top:10px">Проверьте, что файл data.json доступен.</p>' +
          '</div>';
      });
  });

  global.App = App;
})(window);
