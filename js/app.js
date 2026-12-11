/* ============================================================
   Главный контроллер
   ============================================================ */
(function (global) {
  'use strict';

  var BASE_URL = 'https://111mishanya111.github.io/GRS/';

  /* Ячейка сравнения: значение из ФГИС + подсветка расхождения с базой */
  function fbCell(baseVal, fgisVal, extraCls) {
    var b = String(baseVal == null ? '' : baseVal).trim();
    var f = String(fgisVal == null ? '' : fgisVal).trim();
    var cls = extraCls ? ' class="' + extraCls + '"' : '';

    if (!f) {
      // в ФГИС записи нет — показываем что есть в базе (приглушённо)
      return '<td' + cls + '>' +
             (b
               ? '<span class="fb-base" title="Из базы, в ФГИС не найдено">' +
                 esc(b) + '</span>'
               : '<span style="color:var(--grey-300)">—</span>') +
             '</td>';
    }
    if (!b) {
      // в базе пусто — новое значение из ФГИС
      return '<td' + cls + '><span class="fb-new" title="Будет добавлено">' +
             esc(f) + '</span></td>';
    }
    if (b !== f) {
      // расхождение
      return '<td' + cls + '><span class="fb-diff" title="Было: ' + esc(b) + '">' +
             esc(f) + '</span>' +
             '<span class="fb-old">' + esc(b) + '</span></td>';
    }
    return '<td' + cls + '>' + esc(f) + '</td>';
  }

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
        var hb = document.getElementById('topbarHome');
        if (hb) hb.innerHTML = '';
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

      var homeBox = document.getElementById('topbarHome');

      var allowed = TABS.filter(function (t) {
        return role.tabs.indexOf(t.id) !== -1;
      });

      // «Главная» — отдельная кнопка в верхнем ряду (видна на телефоне)
      if (homeBox) {
        var homeTab = allowed.filter(function (t) { return t.id === 'home'; })[0];
        homeBox.innerHTML = homeTab
          ? '<button class="nav-link nav-home' +
            (App.currentTab === 'home' ? ' active' : '') +
            '" data-tab="home">' + homeTab.name + '</button>'
          : '';
      }

      // остальные вкладки — во втором ряду
      var nav = allowed.map(function (t) {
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

    /* ---------- загрузка журнала ---------- */
    openJournalUpload: function (journal, onDone, defaultGrs) {
      var isNew = !journal;
      journal = journal || {};

      var body =
        (isNew
          ? '<div class="form-row">' +
            '<div class="form-group"><label class="form-label">Тип</label>' +
            '<select class="select" id="juKind">' +
            '<option value="journal">Журнал ТОиППР</option>' +
            '<option value="formulary">Формуляр</option>' +
            '</select></div>' +
            '<div class="form-group grow"><label class="form-label">Система</label>' +
            '<select class="select" id="juSystem">' +
            Journals.SYSTEMS.map(function (s) {
              return '<option value="' + esc(s) + '">' + esc(s) + '</option>';
            }).join('') +
            '</select></div>' +
            '</div>' +
            '<div class="form-row">' +
            '<div class="form-group grow"><label class="form-label">Название</label>' +
            '<input type="text" class="input" id="juTitle" ' +
            'placeholder="Например: Журнал ТОиППР — СТГ-1"></div>' +
            '</div>' +
            '<div class="form-row">' +
            '<div class="form-group grow"><label class="form-label">ГРС</label>' +
            '<select class="select" id="juGrs">' +
            '<option value="">Все ГРС (общий)</option>' +
            DB.grs.map(function (g) {
              return '<option value="' + esc(g) + '"' +
                (g === defaultGrs ? ' selected' : '') + '>' + esc(g) + '</option>';
            }).join('') +
            '</select></div></div>'
          : '<div class="doc-upload-info">' +
            'Файл: <strong>' + esc(journal.title) + '</strong><br>' +
            '<span style="font-size:11.5px;color:var(--grey-500)">' +
            esc(journal.system) + (journal.grs ? ' · ' + esc(journal.grs) : ' · все ГРС') +
            '</span></div>') +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Файл</label>' +
        '<input type="file" class="input" id="juFile" ' +
        'accept=".xlsx,.xls,.docx,.doc,.pdf"></div></div>' +
        '<div id="juPreview" style="margin-top:10px"></div>';

      App.openModal({
        title: isNew ? 'Добавить журнал' : 'Загрузить файл',
        body: body,
        wide: false,
        footer: '<button class="btn btn-ghost" id="juCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="juSave" disabled>Загрузить</button>',
        after: function () {
          var fileInput = document.getElementById('juFile');
          var saveBtn = document.getElementById('juSave');
          var preview = document.getElementById('juPreview');
          var file = null;

          document.getElementById('juCancel').addEventListener('click', App.closeModal);

          fileInput.addEventListener('change', function () {
            file = fileInput.files[0] || null;
            if (!file) { saveBtn.disabled = true; preview.innerHTML = ''; return; }
            if (file.size > 50 * 1024 * 1024) {
              App.toast('Файл больше 50 МБ', 'error');
              fileInput.value = ''; file = null; saveBtn.disabled = true;
              return;
            }
            preview.innerHTML = '<div class="tag tag-green">' + esc(file.name) +
              ' · ' + Math.round(file.size / 1024) + ' КБ</div>';
            saveBtn.disabled = false;
          });

          saveBtn.addEventListener('click', function () {
            if (!file) return App.toast('Выберите файл', 'error');

            var kind, system, title, grs;
            if (isNew) {
              kind = document.getElementById('juKind').value;
              system = document.getElementById('juSystem').value;
              title = (document.getElementById('juTitle').value || '').trim();
              grs = document.getElementById('juGrs').value;
              if (!title) return App.toast('Укажите название', 'error');
            } else {
              kind = journal.kind;
              system = journal.system;
              title = journal.title;
              grs = journal.grs;
            }

            var ext = file.name.split('.').pop().toLowerCase();
            var safeName = title.replace(/[^\wа-яёА-ЯЁ -]/gi, '').replace(/\s+/g, '_');
            var path = 'journals/' + (grs ? grs + '/' : '') +
                       safeName + '.' + ext;

            saveBtn.disabled = true;
            saveBtn.textContent = 'Загрузка…';

            Api.files.upload(path, file).then(function () {
              var data = {
                storage_path: path,
                file_path: path,
                size_bytes: file.size,
                mime: file.type || ''
              };
              if (isNew) {
                data.kind = kind;
                data.system = system;
                data.title = title;
                data.grs = grs;
                data.sort_order = 100;
                return Api.journals.add(data);
              }
              return Api.journals.update(journal.id, data);
            }).then(function () {
              App.closeModal();
              App.toast(isNew ? 'Журнал добавлен' : 'Файл загружен', 'success');
              Journals.reset();
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              saveBtn.disabled = false;
              saveBtn.textContent = 'Загрузить';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- онлайн-редактор журнала ---------- */
    openJournalEditor: function (journal, onDone) {
      if (!journal || !journal.storage_path) {
        return App.toast('У журнала нет файла', 'error');
      }

      var ext = (journal.storage_path.split('.').pop() || '').toLowerCase();

      if (ext === 'xlsx' || ext === 'xls') {
        return App.openXlsxEditor(journal, onDone);
      }
      if (ext === 'docx') {
        return App.openDocxEditor(journal, onDone);
      }

      App.toast('Редактирование доступно для Excel и Word. ' +
                'Откройте файл по ссылке.', 'error');
    },

    /* ---------- редактор XLSX ---------- */
    openXlsxEditor: function (journal, onDone) {
      App.openModal({
        title: 'Редактирование: ' + journal.title,
        body: '<div id="xeBody"><div class="empty">Загрузка файла…</div></div>',
        wide: true,
        footer: '<button class="btn btn-ghost" id="xeCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="xeSave" disabled>Сохранить</button>',
        after: function () {
          document.getElementById('xeCancel').addEventListener('click', App.closeModal);

          var box = document.getElementById('xeBody');
          var saveBtn = document.getElementById('xeSave');
          var wb = null;
          var currentSheet = 0;
          var dirty = false;

          Journals.openXlsxEditor(journal).then(function (workbook) {
            wb = workbook;
            renderSheet();
            saveBtn.disabled = false;
          }).catch(function (e) {
            box.innerHTML = '<div class="empty">Ошибка: ' + esc(e.message) + '</div>';
          });

          function renderSheet() {
            var names = wb.SheetNames;
            if (!names.length) { box.innerHTML = '<div class="empty">Пустой файл</div>'; return; }

            var sheet = wb.Sheets[names[currentSheet]];
            var json = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            var maxRows = Math.max(json.length, 30);
            var maxCols = 12;

            var tabs = names.map(function (n, i) {
              return '<button class="bp-tab' + (i === currentSheet ? ' active' : '') +
                '" data-sheet="' + i + '">' + esc(n) + '</button>';
            }).join('');

            var html = '<div class="bp-tabs" style="margin-bottom:10px">' + tabs + '</div>';
            html += '<div class="xe-wrap"><table class="xe-table"><tbody>';

            for (var r = 0; r < maxRows; r++) {
              html += '<tr><td class="xe-num">' + (r + 1) + '</td>';
              for (var c = 0; c < maxCols; c++) {
                var v = (json[r] && json[r][c] != null) ? String(json[r][c]) : '';
                html += '<td><input class="xe-cell" data-r="' + r + '" data-c="' + c +
                  '" value="' + esc(v) + '"></td>';
              }
              html += '</tr>';
            }
            html += '</tbody></table></div>';

            box.innerHTML = html;

            Array.prototype.slice.call(box.querySelectorAll('.bp-tab')).forEach(function (t) {
              t.addEventListener('click', function () {
                currentSheet = parseInt(t.getAttribute('data-sheet'), 10);
                renderSheet();
              });
            });

            Array.prototype.slice.call(box.querySelectorAll('.xe-cell')).forEach(function (inp) {
              inp.addEventListener('input', function () {
                dirty = true;
                var rr = parseInt(inp.getAttribute('data-r'), 10);
                var cc = parseInt(inp.getAttribute('data-c'), 10);
                var name = wb.SheetNames[currentSheet];
                var addr = XLSX.utils.encode_cell({ r: rr, c: cc });
                if (!wb.Sheets[name][addr]) wb.Sheets[name][addr] = { t: 's', v: '' };
                wb.Sheets[name][addr].v = inp.value;
                wb.Sheets[name][addr].t = 's';
              });
            });
          }

          saveBtn.addEventListener('click', function () {
            if (!wb) return;
            saveBtn.disabled = true;
            saveBtn.textContent = 'Сохранение…';

            var out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
            var blob = new Blob([out], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });

            Api.files.upload(journal.storage_path, blob).then(function () {
              App.closeModal();
              App.toast('Файл сохранён', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              saveBtn.disabled = false;
              saveBtn.textContent = 'Сохранить';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- редактор DOCX ---------- */
    openDocxEditor: function (journal, onDone) {
      App.openModal({
        title: 'Редактирование: ' + journal.title,
        body: '<div id="deBody"><div class="empty">Загрузка файла…</div></div>',
        wide: true,
        footer: '<button class="btn btn-ghost" id="deCancel2">Отмена</button>' +
                '<button class="btn btn-primary" id="deSave2" disabled>Сохранить</button>',
        after: function () {
          document.getElementById('deCancel2').addEventListener('click', App.closeModal);

          var box = document.getElementById('deBody');
          var saveBtn = document.getElementById('deSave2');

          fetch(Api.files.url(journal.storage_path)).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.arrayBuffer();
          }).then(function (buf) {
            if (typeof mammoth === 'undefined') {
              throw new Error('Библиотека для Word не загружена');
            }
            return mammoth.convertToHtml({ arrayBuffer: buf });
          }).then(function (res) {
            box.innerHTML =
              '<div class="docx-warn">Редактируется только текст. ' +
              'Форматирование, таблицы и изображения сохранятся как в оригинале ' +
              'только при скачивании.</div>' +
              '<div class="docx-edit" contenteditable="true" id="deContent">' +
              res.value + '</div>';
            saveBtn.disabled = false;
          }).catch(function (e) {
            box.innerHTML = '<div class="empty">Ошибка: ' + esc(e.message) + '</div>';
          });

          saveBtn.addEventListener('click', function () {
            App.toast('Для Word используйте «Скачать», отредактируйте и загрузите заново — ' +
                      'так сохранится форматирование', 'error');
          });
        }
      });
    },

    /* ---------- печать отчёта о ТО ---------- */
    openReport: function (opts) {
      var html = Journals.buildReport(opts);
      App.openModal({
        title: 'Отчёт о ТО',
        body: html,
        wide: true,
        footer: '<button class="btn btn-ghost" id="repClose">Закрыть</button>' +
                '<button class="btn btn-primary" id="repPrint">Печать</button>',
        after: function () {
          document.getElementById('repClose').addEventListener('click', App.closeModal);
          document.getElementById('repPrint').addEventListener('click', function () {
            window.print();
          });
        }
      });
    },

    /* ---------- печать актов проверки ---------- */
    openActsReport: function (grs, acts) {
      var html = '<div class="report">' +
        '<div class="report-head">' +
        '<div class="report-org">Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»</div>' +
        '<h1>Акты проверки по ГРС</h1>' +
        '<div class="report-sub">ГРС: ' + esc(grs) + ' · актов: ' + acts.length + '</div>' +
        '</div>';

      html += '<table class="report-table"><thead><tr>' +
        '<th>№</th><th>Система автоматизации</th><th>Файл акта</th><th>Ссылка</th>' +
        '</tr></thead><tbody>';

      acts.forEach(function (a, i) {
        var url = 'docs/acts/' + encodeURIComponent(a.system) + '/' +
                  encodeURIComponent(a.file);
        html += '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td>' + esc(a.system) + '</td>' +
          '<td>' + esc(a.file) + '</td>' +
          '<td class="no-print"><a href="' + esc(url) + '" target="_blank">Открыть</a></td>' +
          '</tr>';
      });

      html += '</tbody></table>';

      html += '<div class="report-sign">' +
        '<div class="report-date">Дата составления: ' +
        new Date().toLocaleDateString('ru-RU') + '</div>' +
        '</div></div>';

      App.openModal({
        title: 'Акты проверки — ' + grs,
        body: html,
        wide: true,
        footer: '<button class="btn btn-ghost" id="actsClose">Закрыть</button>' +
                '<button class="btn btn-primary" id="actsPrint">Печать</button>',
        after: function () {
          document.getElementById('actsClose').addEventListener('click', App.closeModal);
          document.getElementById('actsPrint').addEventListener('click', function () {
            window.print();
          });
        }
      });
    },

    /* ---------- проверка ФГИС Аршин ---------- */
    openFgisCheck: function (device, onDone) {
      var searchUrl = Api.fgis.searchUrl(device.type, device.serial, device.owner);
      var certUrl = Api.fgis.certUrl(device.cert);

      var body =
        '<div class="fgis-intro">' +
        'Проверка прибора в ФГИС «Аршин».<br>' +
        '<strong>' + esc(device.name) + '</strong><br>' +
        'Тип: ' + esc(device.type || '—') +
        ' · Зав. № ' + esc(device.serial || '—') +
        (device.owner ? '<br>Владелец: ' + esc(device.owner) : '') +
        '</div>' +

        '<div class="fgis-steps">' +
        '<div class="fgis-step">' +
        '<span class="fgis-num">1</span>' +
        '<div><div class="fgis-step-title">Откройте поиск в Аршине</div>' +
        '<div class="fgis-step-desc">Найдите прибор по типу и заводскому номеру</div>' +
        '<div class="page-actions" style="margin-top:8px">' +
        '<a class="btn btn-primary btn-sm" href="' + esc(searchUrl) +
        '" target="_blank" rel="noopener" style="text-decoration:none">Поиск по номеру</a>' +
        (certUrl
          ? '<a class="btn btn-ghost btn-sm" href="' + esc(certUrl) +
            '" target="_blank" rel="noopener" style="text-decoration:none">По свидетельству</a>'
          : '') +
        '</div></div></div>' +

        '<div class="fgis-step">' +
        '<span class="fgis-num">2</span>' +
        '<div><div class="fgis-step-title">Перенесите данные из Аршина</div>' +
        '<div class="fgis-step-desc">Скопируйте значения в поля ниже</div></div>' +
        '</div>' +
        '</div>' +

        '<div class="fgis-form">' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Тип СИ в Аршине</label>' +
        '<input type="text" class="input" id="fgType" value="' + esc(device.type || '') + '"></div>' +
        '<div class="form-group"><label class="form-label">Зав. номер</label>' +
        '<input type="text" class="input" id="fgSerial" value="' + esc(device.serial || '') + '"></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Владелец СИ</label>' +
        '<input type="text" class="input" id="fgOwner" value="' + esc(device.owner || '') + '"></div>' +
        '<div class="form-group"><label class="form-label">Госреестр</label>' +
        '<input type="text" class="input" id="fgGosreestr" value="' + esc(device.gosreestr || '') + '"></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group"><label class="form-label">Дата поверки</label>' +
        '<input type="text" class="input" id="fgDate" value="' + esc(device.date || '') + '" placeholder="ДД.ММ.ГГГГ"></div>' +
        '<div class="form-group"><label class="form-label">Действительна до</label>' +
        '<input type="text" class="input" id="fgValid" value="' + esc(device.valid || '') + '" placeholder="ДД.ММ.ГГГГ"></div>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Номер свидетельства</label>' +
        '<input type="text" class="input" id="fgCert" value="' + esc(device.cert || '') + '"></div>' +
        '</div>' +
        '</div>' +

        '<div id="fgisResult" style="margin-top:12px"></div>';

      App.openModal({
        title: 'Проверка в ФГИС Аршин',
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="fgCancel">Отмена</button>' +
                '<button class="btn btn-accent" id="fgMismatch">Только отметить</button>' +
                '<button class="btn btn-primary" id="fgApply">Заполнить данные</button>',
        after: function () {
          document.getElementById('fgCancel').addEventListener('click', App.closeModal);

          function val(id) {
            var el = document.getElementById(id);
            return el ? String(el.value || '').trim() : '';
          }

          // сравнение с текущими данными
          function compare() {
            var box = document.getElementById('fgisResult');
            var diffs = [];

            if (val('fgType') && val('fgType') !== String(device.type || '').trim()) {
              diffs.push('Тип: было «' + (device.type || '—') + '», станет «' + val('fgType') + '»');
            }
            if (val('fgSerial') && val('fgSerial') !== String(device.serial || '').trim()) {
              diffs.push('Зав. №: было «' + (device.serial || '—') + '», станет «' + val('fgSerial') + '»');
            }
            if (val('fgGosreestr') && val('fgGosreestr') !== String(device.gosreestr || '').trim()) {
              diffs.push('Госреестр: было «' + (device.gosreestr || '—') + '», станет «' + val('fgGosreestr') + '»');
            }
            if (val('fgValid') && val('fgValid') !== String(device.valid || '').trim()) {
              diffs.push('Действительна до: было «' + (device.valid || '—') + '», станет «' + val('fgValid') + '»');
            }

            if (!diffs.length) {
              box.innerHTML = '<div class="tag tag-green">Данные совпадают с базой</div>';
            } else {
              box.innerHTML = '<div class="tag tag-orange">Есть расхождения (' +
                diffs.length + ')</div><ul class="fgis-diffs">' +
                diffs.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') +
                '</ul>';
            }
          }

          ['fgType', 'fgSerial', 'fgOwner', 'fgGosreestr', 'fgDate', 'fgValid', 'fgCert']
            .forEach(function (id) {
              var el = document.getElementById(id);
              if (el) el.addEventListener('input', compare);
            });

          compare();

          document.getElementById('fgMismatch').addEventListener('click', function () {
            Api.fgis.save({
              device_id: device.id,
              status: 'mismatch',
              message: 'Проверено вручную, данные не совпали'
            }).then(function () {
              App.closeModal();
              App.toast('Отмечено как «есть расхождения»', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });

          document.getElementById('fgApply').addEventListener('click', function () {
            var btn = document.getElementById('fgApply');
            btn.disabled = true;
            btn.textContent = 'Сохранение…';

            var patch = {
              type: val('fgType'),
              serial: val('fgSerial'),
              owner: val('fgOwner'),
              gosreestr: val('fgGosreestr'),
              date: val('fgDate'),
              valid: val('fgValid'),
              cert: val('fgCert'),
              match: 'совпадает'
            };

            Api.devices.update(device.id, patch).then(function () {
              return Api.fgis.save({
                device_id: device.id,
                status: 'ok',
                found_type: patch.type,
                found_serial: patch.serial,
                found_owner: patch.owner,
                found_date: patch.date,
                found_valid: patch.valid,
                found_cert: patch.cert,
                found_gosreestr: patch.gosreestr,
                message: 'Заполнено из ФГИС'
              });
            }).then(function () {
              App.closeModal();
              App.toast('Данные обновлены из ФГИС', 'success');
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = 'Заполнить данные';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ============================================================
       ФГИС: фоновая проверка приборов
       ============================================================ */

    /* Сравнение прибора с записью ФГИС — возвращает набор изменений */
    fgisDiff: function (dev, rec) {
      var patch = {};
      if (!rec) return patch;

      function cmp(field, value) {
        var cur = String(dev[field] == null ? '' : dev[field]).trim();
        var nv = String(value == null ? '' : value).trim();
        if (nv && nv !== cur) patch[field] = nv;
      }

      cmp('date', rec.date);
      cmp('valid', rec.valid);
      cmp('cert', rec.cert);
      cmp('verifier', rec.verifier);
      cmp('gosreestr', rec.registry);
      return patch;
    },

    /* Запуск проверки в фоне */
    startFgisCheck: function (devices, applyData, onDone) {
      if (Tasks.isRunning('fgis-check')) {
        App.toast('Проверка уже идёт — следите за шкалой внизу справа', 'error');
        return null;
      }

      var task = Tasks.create({
        id: 'fgis-check',
        title: 'Проверка ФГИС',
        subtitle: 'загрузка индекса…',
        total: devices.length
      });

      var job = {
        kind: 'check',
        title: 'Проверка ФГИС Аршин',
        applyData: applyData,
        finishedAt: null,
        stats: {
          total: devices.length,
          checked: 0,
          found: 0,
          updated: 0,
          same: 0,
          notfound: 0,
          errors: 0
        },
        rows: []
      };

      App._results = App._results || {};
      App._results['fgis-check'] = job;

      var index = {};

      Api.fgis.listRecords().then(function (recs) {
        (recs || []).forEach(function (r) {
          if (!index[r.device_id]) index[r.device_id] = [];
          index[r.device_id].push(r);
        });

        var chain = Promise.resolve();

        devices.forEach(function (dev, i) {
          chain = chain.then(function () {
            task.setProgress(i);

            var recs2 = index[dev.id] || [];
            var last = FgisLocal.latest(recs2);
            job.stats.checked++;

            if (!last) {
              job.stats.notfound++;
              job.rows.push({ name: dev.name, serial: dev.serial, status: 'нет данных' });
              return Api.fgis.save({
                device_id: dev.id,
                status: 'notfound',
                message: 'Нет в загруженных файлах ФГИС'
              }).catch(function () {});
            }

            job.stats.found++;

            var patch = App.fgisDiff(dev, last);
            var changed = Object.keys(patch).length > 0;
            var work = Promise.resolve();

            if (changed && applyData) {
              patch.match = 'совпадает';
              work = Api.devices.update(dev.id, patch).then(function () {
                job.stats.updated++;
                job.rows.push({
                  name: dev.name, serial: dev.serial,
                  status: 'обновлено', patch: patch
                });
              }).catch(function () {
                job.stats.errors++;
                job.rows.push({
                  name: dev.name, serial: dev.serial, status: 'ошибка'
                });
              });
            } else if (changed) {
              job.stats.updated++;
              job.rows.push({
                name: dev.name, serial: dev.serial,
                status: 'расхождение', patch: patch
              });
            } else {
              job.stats.same++;
              job.rows.push({
                name: dev.name, serial: dev.serial, status: 'совпадает'
              });
            }

            return work.then(function () {
              return Api.fgis.save({
                device_id: dev.id,
                status: changed ? 'mismatch' : 'ok',
                found_type: last.type || '',
                found_serial: last.serial || '',
                found_owner: last.owner || '',
                found_date: last.date || '',
                found_valid: last.valid || '',
                found_cert: last.cert || '',
                found_gosreestr: last.registry || '',
                message: changed
                  ? (applyData ? 'Обновлено из индекса ФГИС' : 'Есть расхождения')
                  : 'Совпадает'
              }).catch(function () {});
            });
          });
        });

        return chain;
      }).then(function () {
        job.finishedAt = new Date().toISOString();
        task.finish('готово');

        App.toast('Проверка завершена · проверено ' + job.stats.checked +
                  ' · обработано ' + job.stats.updated, 'success');

        App.openTaskResult('fgis-check');
        if (typeof onDone === 'function') onDone();
        return job;
      }).catch(function (e) {
        job.finishedAt = new Date().toISOString();
        job.error = e.message;
        task.finish('ошибка: ' + e.message);
        App.toast('Ошибка проверки: ' + e.message, 'error');
        App.openTaskResult('fgis-check');
        return job;
      });

      return job;
    },

    /* Окно выбора приборов для проверки */
    openFgisBatch: function (getRows, onDone) {
      var all = typeof getRows === 'function' ? getRows() : (getRows || []);
      if (!all.length) return App.toast('Приборов для проверки нет', 'error');

      var running = Tasks.isRunning('fgis-check');

      var body =
        '<div class="fgis-intro">' +
        (running
          ? 'Проверка уже выполняется. Закройте это окно — она продолжится в фоне.'
          : 'Проверка <strong>' + all.length + '</strong> приборов по индексу поверок ФГИС.<br>' +
            'Отметьте нужные приборы и нажмите «Проверить». ' +
            'Проверка продолжится в фоне, даже если закрыть это окно.') +
        '</div>' +

        '<div class="fg-toolbar">' +
        '<input type="text" class="input" id="fbSearch" ' +
        'placeholder="Поиск: наименование, зав. №, тип…">' +
        '<label class="fg-check"><input type="checkbox" id="fbApply" checked>' +
        ' обновлять данные</label>' +
        '<button class="btn btn-ghost btn-sm" id="fbAll">Выбрать все</button>' +
        '<button class="btn btn-ghost btn-sm" id="fbNone">Снять все</button>' +
        '<span id="fbCount" class="fg-count"></span>' +
        '</div>' +

        '<div class="table-wrap" id="fbWrap" style="max-height:400px;overflow:auto">' +
        '<div class="empty">Загрузка индекса…</div>' +
        '</div>' +

        '<div id="fbResult" style="margin-top:10px"></div>';

      App.openModal({
        title: 'Проверка ФГИС Аршин — ' + all.length + ' приборов',
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="fbCancel">Закрыть</button>' +
                '<button class="btn btn-primary" id="fbRun"' +
                (running ? ' disabled' : '') + '>' +
                (running ? 'Проверка идёт…' : 'Проверить') + '</button>',
        after: function () {
          document.getElementById('fbCancel').addEventListener('click', App.closeModal);

          var wrap = document.getElementById('fbWrap');
          var search = document.getElementById('fbSearch');
          var countEl = document.getElementById('fbCount');
          var result = document.getElementById('fbResult');
          var runBtn = document.getElementById('fbRun');

          var index = {};
          var selected = {};
          var query = '';

          Api.fgis.listRecords().then(function (rows) {
            (rows || []).forEach(function (r) {
              if (!index[r.device_id]) index[r.device_id] = [];
              index[r.device_id].push(r);
            });
            render();
          }).catch(function () {
            index = {};
            render();
          });

          function render() {
            var list = all.filter(function (d) {
              if (!query) return true;
              var hay = (d.name + ' ' + d.serial + ' ' + d.type + ' ' + d.gosreestr)
                .toLowerCase();
              return hay.indexOf(query) !== -1;
            });

            if (!list.length) {
              wrap.innerHTML = '<div class="empty">Ничего не найдено</div>';
              updateCount();
              return;
            }

            var html = '<table class="data fb-table"><thead><tr>' +
              '<th class="chk"><input type="checkbox" id="fbHead"></th>' +
              '<th class="num">№</th><th>Наименование</th><th>Зав. №</th><th>Тип</th>' +
              '<th>Госреестр</th><th>Дата поверки</th><th>Действительна до</th>' +
              '<th>Свидетельство</th><th>Владелец СИ</th>' +
              '<th>В индексе</th>' +
              '</tr></thead><tbody>';

            list.forEach(function (d, i) {
              var recs = index[d.id] || [];
              var last = FgisLocal.latest(recs);
              var mark;

              if (!recs.length) {
                mark = '<span class="tag tag-grey">нет данных</span>';
              } else {
                var cur = String(d.valid || '').trim();
                var newV = String(last.valid || '').trim();
                if (cur && newV && cur !== newV) {
                  mark = '<span class="tag tag-orange">' + esc(newV) + '</span>';
                } else {
                  mark = '<span class="tag tag-green">' + esc(newV || 'есть') + '</span>';
                }
              }

              var fReg = last ? last.registry : '';
              var fDate = last ? last.date : '';
              var fValid = last ? last.valid : '';
              var fCert = last ? last.cert : '';
              var fOwner = last ? last.owner : '';

              html += '<tr data-id="' + esc(d.id) + '">' +
                '<td class="chk"><input type="checkbox" class="fb-chk" data-id="' +
                esc(d.id) + '"' + (selected[d.id] ? ' checked' : '') + '></td>' +
                '<td class="num">' + (i + 1) + '</td>' +
                '<td>' + esc(d.name) + '</td>' +
                '<td class="mono">' + esc(d.serial) + '</td>' +
                '<td>' + esc(d.type) + '</td>' +
                fbCell(d.gosreestr, fReg, 'mono') +
                fbCell(d.date, fDate) +
                fbCell(d.valid, fValid) +
                fbCell(d.cert, fCert, 'mono fb-cert') +
                fbCell(d.owner, fOwner) +
                '<td>' + mark + '</td>' +
                '</tr>';
            });

            html += '</tbody></table>';
            wrap.innerHTML = html;

            Array.prototype.slice.call(wrap.querySelectorAll('.fb-chk')).forEach(function (c) {
              c.addEventListener('change', function () {
                var id = c.getAttribute('data-id');
                if (c.checked) selected[id] = true;
                else delete selected[id];
                updateCount();
              });
            });

            var head = document.getElementById('fbHead');
            if (head) {
              head.addEventListener('change', function () {
                Array.prototype.slice.call(wrap.querySelectorAll('.fb-chk'))
                  .forEach(function (c) {
                    c.checked = head.checked;
                    var id = c.getAttribute('data-id');
                    if (head.checked) selected[id] = true;
                    else delete selected[id];
                  });
                updateCount();
              });
            }

            updateCount();
          }

          function updateCount() {
            var n = Object.keys(selected).length;
            if (countEl) {
              countEl.textContent = n ? 'выбрано: ' + n : 'ничего не выбрано';
            }
          }

          search.addEventListener('input', function () {
            query = search.value.trim().toLowerCase();
            render();
          });

          document.getElementById('fbAll').addEventListener('click', function () {
            all.forEach(function (d) { selected[d.id] = true; });
            render();
          });

          document.getElementById('fbNone').addEventListener('click', function () {
            selected = {};
            render();
          });

          runBtn.addEventListener('click', function () {
            var ids = Object.keys(selected);
            if (!ids.length) return App.toast('Отметьте приборы', 'error');

            var applyData = document.getElementById('fbApply').checked;
            var devs = all.filter(function (d) { return selected[d.id]; });

            // закрываем окно — проверка идёт в фоне
            App.closeModal();

            App.startFgisCheck(devs, applyData, onDone);
            App.toast('Проверка запущена — можно продолжать работу', 'success');
          });
        }
      });
    },

    /* ============================================================
       ФГИС: фоновый импорт файлов
       ============================================================ */

    /* Запуск импорта в фоне */
    startFgisImport: function (entries, devices, onDone) {
      if (Tasks.isRunning('fgis-import')) {
        App.toast('Импорт уже идёт — следите за шкалой внизу справа', 'error');
        return null;
      }

      var task = Tasks.create({
        id: 'fgis-import',
        title: 'Импорт ФГИС',
        subtitle: 'подготовка…',
        total: entries.length
      });

      var job = {
        kind: 'import',
        title: 'Импорт поверок ФГИС',
        finishedAt: null,
        stats: {
          files: entries.length,
          ok: 0,
          failed: 0,
          rows: 0,
          found: 0,
          saved: 0,
          deleted: 0,
          deleteFailed: 0
        },
        files: []
      };

      App._results = App._results || {};
      App._results['fgis-import'] = job;

      var chain = Promise.resolve();

      entries.forEach(function (entry, idx) {
        chain = chain.then(function () {
          var file = entry.file || entry;
          var label = (idx + 1) + ' из ' + entries.length + ': ' + file.name;

          task.setProgress(idx);

          return FgisLocal.importFile(file, devices, function (msg) {
            task.setSubtitle(msg);
          }).then(function (res) {
            job.stats.rows += res.totalRows || 0;

            var savedCount = 0;

            var saveChain = Promise.resolve();

            if (res.matches.length) {
              saveChain = FgisLocal.saveResult(res).then(function (saved) {
                job.stats.found += res.matches.length;
                job.stats.saved += saved.saved;
                savedCount = saved.saved;
              });
            }

            return saveChain.then(function () {
              job.stats.ok++;

              // файл удаляем ВСЕГДА после успешной обработки
              return FgisLocal.removeFileEntry(entry).then(function (del) {
                job.files.push({
                  name: file.name, rows: res.totalRows,
                  found: res.matches.length, saved: savedCount,
                  deleted: !!del.ok, reason: del.reason || '', status: 'ok'
                });
                if (del.ok) job.stats.deleted++;
                else job.stats.deleteFailed++;
              });
            });
          }).catch(function (e) {
            job.stats.failed++;
            job.files.push({
              name: file.name, rows: 0, found: 0, saved: 0,
              deleted: false, status: 'error', error: e.message
            });
          });
        });
      });

      chain.then(function () {
        job.finishedAt = new Date().toISOString();
        task.finish('готово');

        App.toast('Импорт завершён · файлов ' + job.stats.ok +
                  ' · найдено ' + job.stats.found, 'success');

        App.openTaskResult('fgis-import');
        if (typeof onDone === 'function') onDone();
        return job;
      }).catch(function (e) {
        job.finishedAt = new Date().toISOString();
        job.error = e.message;
        task.finish('ошибка: ' + e.message);
        App.openTaskResult('fgis-import');
        return job;
      });

      return job;
    },

    /* Убирает уже обработанные файлы из выбора.
       Если есть доступ к файлу на диске — тихо удаляет его. */
    filterNewEntries: function (entries, known) {
      var fresh = [];
      var dups = [];

      (entries || []).forEach(function (e) {
        var name = (e.file || e).name;
        if (FgisLocal.isProcessed(name, known)) dups.push(e);
        else fresh.push(e);
      });

      // удаляем повторы с диска, без уведомлений
      dups.forEach(function (e) {
        FgisLocal.removeFileEntry(e).catch(function () {});
      });

      return { fresh: fresh, duplicates: dups.length };
    },

    /* Окно импорта файлов */
    openFgisImport: function (onDone) {
      var canPick = typeof window.showOpenFilePicker === 'function';
      var running = Tasks.isRunning('fgis-import');

      var body =
        '<div class="fgis-intro">' +
        'ФГИС «Аршин» публикует файлы поверок. Слепок весит 12 ГБ — ' +
        'качайте только <strong>изменения</strong> (около 500 КБ).<br><br>' +
        'Можно выбрать <strong>несколько файлов сразу</strong> — они обработаются ' +
        'по очереди в фоне. После успешной обработки файлы удаляются с диска.' +
        (running
          ? '<br><br><strong>Импорт уже выполняется.</strong> Закройте окно — ' +
            'он продолжится в фоне.'
          : '') +
        '</div>' +

        '<div class="fgis-steps">' +
        '<div class="fgis-step">' +
        '<span class="fgis-num">1</span>' +
        '<div><div class="fgis-step-title">Скачайте файлы изменений</div>' +
        '<div class="fgis-step-desc">Откроется страница экспорта ФГИС. ' +
        'Скачайте все нужные файлы из колонки «Изменения»</div>' +
        '<div class="page-actions" style="margin-top:8px">' +
        '<a class="btn btn-primary btn-sm" href="' + FgisLocal.exporterUrl() +
        '" target="_blank" rel="noopener" style="text-decoration:none">' +
        'Открыть экспорт ФГИС</a></div></div></div>' +

        '<div class="fgis-step">' +
        '<span class="fgis-num">2</span>' +
        '<div><div class="fgis-step-title">Выберите файлы</div>' +
        '<div class="fgis-step-desc">' +
        (canPick
          ? 'Можно выделить несколько сразу: Ctrl+клик или Shift+клик. ' +
            'После обработки файлы будут удалены с диска.'
          : 'Можно выделить несколько сразу. В этом браузере файлы ' +
            'не удаляются автоматически — только убираются из очереди.') +
        '</div>' +
        '<div style="margin-top:8px">' +
        '<button class="btn btn-ghost btn-sm" id="fiPick">Выбрать файлы</button>' +
        '<input type="file" id="fiFile" accept=".zip,.csv" multiple style="display:none">' +
        '</div></div></div>' +
        '</div>' +

        '<div id="fiQueue" style="margin-top:12px"></div>' +
        '<div id="fiResult" style="margin-top:12px"></div>' +

        '<div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--grey-100)">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;' +
        'margin-bottom:10px">' +
        '<div class="card-title" style="font-size:13px">Уже обработанные файлы</div>' +
        '<button class="btn btn-ghost btn-sm" id="fiClearAll">Очистить список</button>' +
        '</div>' +
        '<div id="fiFiles"><div class="empty">Загрузка…</div></div>' +
        '</div>';

      App.openModal({
        title: 'Импорт поверок из ФГИС',
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="fiClose">Закрыть</button>' +
                '<button class="btn btn-primary" id="fiLoad" disabled>' +
                'Обработать файлы</button>',
        after: function () {
          var input = document.getElementById('fiFile');
          var pickBtn = document.getElementById('fiPick');
          var loadBtn = document.getElementById('fiLoad');
          var queueBox = document.getElementById('fiQueue');
          var result = document.getElementById('fiResult');
          var entries = [];
          var known = [];

          document.getElementById('fiClose').addEventListener('click', App.closeModal);

          function renderQueue() {
            if (!entries.length) {
              queueBox.innerHTML = '';
              loadBtn.disabled = true;
              loadBtn.textContent = 'Обработать файлы';
              return;
            }

            var rows = entries.map(function (e, i) {
              var f = e.file || e;
              var dup = FgisLocal.isProcessed(f.name, known);
              var big = f.size > 200 * 1024 * 1024;
              var state = dup
                ? '<span class="tag tag-orange">уже обработан</span>'
                : (big
                    ? '<span class="tag tag-red">слишком большой</span>'
                    : '<span class="tag tag-green">к обработке</span>');
              return '<tr>' +
                '<td class="num">' + (i + 1) + '</td>' +
                '<td class="mono" style="font-size:11px">' + esc(f.name) + '</td>' +
                '<td class="num">' + Math.round(f.size / 1024) + ' КБ</td>' +
                '<td>' + state + '</td>' +
                '</tr>';
            }).join('');

            var usable = entries.filter(function (e) {
              var f = e.file || e;
              return !FgisLocal.isProcessed(f.name, known) &&
                     f.size <= 200 * 1024 * 1024;
            }).length;

            queueBox.innerHTML =
              '<div class="card-title" style="font-size:13px;margin-bottom:8px">' +
              'Выбрано файлов: ' + entries.length +
              (usable !== entries.length ? ' · к обработке: ' + usable : '') +
              '</div>' +
              '<div class="table-wrap" style="max-height:200px;overflow-y:auto">' +
              '<table class="data"><thead><tr>' +
              '<th class="num">№</th><th>Файл</th><th class="num">Размер</th><th>Статус</th>' +
              '</tr></thead><tbody>' + rows + '</tbody></table></div>';

            loadBtn.disabled = usable === 0;
            loadBtn.textContent = usable > 1
              ? 'Обработать ' + usable + ' файлов'
              : 'Обработать файл';
          }

          function renderFiles() {
            var box = document.getElementById('fiFiles');
            if (!box) return;

            if (!known.length) {
              box.innerHTML = '<div class="empty">Файлы ещё не загружались</div>';
              return;
            }

            var rows = known.map(function (f, i) {
              var when = f.imported_at
                ? new Date(f.imported_at).toLocaleString('ru-RU') : '—';
              return '<tr>' +
                '<td class="num">' + (i + 1) + '</td>' +
                '<td class="mono" style="font-size:11px">' + esc(f.filename) + '</td>' +
                '<td>' + (f.kind === 'snapshot' ? 'слепок' : 'изменения') + '</td>' +
                '<td class="num">' + (f.records_count || 0) + '</td>' +
                '<td>' + esc(when) + '</td>' +
                '<td><button class="btn btn-xs btn-ghost fi-del" data-name="' +
                esc(f.filename) + '">Удалить</button></td>' +
                '</tr>';
            }).join('');

            box.innerHTML = '<div class="table-wrap" style="max-height:200px;overflow-y:auto">' +
              '<table class="data"><thead><tr>' +
              '<th class="num">№</th><th>Файл</th><th>Тип</th>' +
              '<th class="num">Найдено</th><th>Загружен</th><th></th>' +
              '</tr></thead><tbody>' + rows + '</tbody></table></div>';

            Array.prototype.slice.call(box.querySelectorAll('.fi-del')).forEach(function (b) {
              b.addEventListener('click', function () {
                var name = b.getAttribute('data-name');
                if (!confirm('Удалить запись о файле и найденные из него поверки?\n\n' +
                             name + '\n\nСам файл на компьютере не затрагивается.')) return;
                b.disabled = true;
                b.textContent = '…';
                Api.fgis.removeFile(name).then(function () {
                  App.toast('Файл убран из индекса', 'success');
                  return FgisLocal.listFiles();
                }).then(function (rows) {
                  known = rows;
                  renderFiles();
                  renderQueue();
                }).catch(function (e) {
                  b.disabled = false;
                  b.textContent = 'Удалить';
                  App.toast('Ошибка: ' + e.message, 'error');
                });
              });
            });
          }

          FgisLocal.listFiles().then(function (rows) {
            known = rows || [];
            renderFiles();
            renderQueue();
          });

          /* очистка списка обработанных */
          var clearBtn = document.getElementById('fiClearAll');
          if (clearBtn) {
            clearBtn.addEventListener('click', function () {
              if (!known.length) return App.toast('Список уже пуст', 'error');
              if (!confirm('Очистить список обработанных файлов?\n\n' +
                           'Записей: ' + known.length + '\n\n' +
                           'Найденные из них поверки тоже удалятся. ' +
                           'После этого те же файлы можно будет загрузить снова.')) return;

              clearBtn.disabled = true;
              clearBtn.textContent = 'Очистка…';

              var chain = Promise.resolve();
              known.forEach(function (f) {
                chain = chain.then(function () {
                  return Api.fgis.removeFile(f.filename).catch(function () {});
                });
              });

              chain.then(function () {
                App.toast('Список очищен', 'success');
                return FgisLocal.listFiles();
              }).then(function (rows) {
                known = rows;
                renderFiles();
                renderQueue();
                clearBtn.disabled = false;
                clearBtn.textContent = 'Очистить список';
              }).catch(function (e) {
                clearBtn.disabled = false;
                clearBtn.textContent = 'Очистить список';
                App.toast('Ошибка: ' + e.message, 'error');
              });
            });
          }

          /* выбор файлов */
          pickBtn.addEventListener('click', function () {
            if (canPick) {
              FgisLocal.pickZipFiles().then(function (res) {
                if (!res.files.length) return;
                var f = App.filterNewEntries(res.files, known);
                entries = f.fresh;
                result.innerHTML = '';
                renderQueue();
              }).catch(function (e) {
                if (e && e.name === 'AbortError') return;
                // откат на обычный выбор
                input.click();
              });
            } else {
              input.click();
            }
          });

          input.addEventListener('change', function () {
            var picked = Array.prototype.slice.call(input.files || []).map(function (f) {
              return { file: f, handle: null, name: f.name, size: f.size };
            });
            var f = App.filterNewEntries(picked, known);
            entries = f.fresh;
            result.innerHTML = '';
            renderQueue();
          });

          /* запуск обработки */
          loadBtn.addEventListener('click', function () {
            var usable = entries.filter(function (e) {
              var f = e.file || e;
              return !FgisLocal.isProcessed(f.name, known) &&
                     f.size <= 200 * 1024 * 1024;
            });
            if (!usable.length) return App.toast('Нет файлов для обработки', 'error');

            var list = usable.slice();
            App.closeModal();

            App.startFgisImport(list, DB.poverka, onDone);
            App.toast('Импорт запущен — можно продолжать работу', 'success');
          });
        }
      });
    },

    /* ============================================================
       Окно результата фоновой задачи
       ============================================================ */
    openTaskResult: function (id) {
      var job = (App._results || {})[id];
      if (!job) return App.toast('Результат не найден', 'error');

      var body = '';
      var s = job.stats;

      if (job.kind === 'check') {
        body =
          '<div class="fgis-intro">' +
          esc(job.title) + ' · ' +
          (job.finishedAt
            ? new Date(job.finishedAt).toLocaleString('ru-RU')
            : 'в процессе') +
          '</div>' +

          '<div class="res-grid">' +
          '<div class="res-cell"><span class="res-num">' + s.checked + '</span>' +
          '<span class="res-lbl">проверено</span></div>' +
          '<div class="res-cell res-accent"><span class="res-num">' + s.found + '</span>' +
          '<span class="res-lbl">найдено</span></div>' +
          '<div class="res-cell res-green"><span class="res-num">' + s.updated + '</span>' +
          '<span class="res-lbl">' +
          (job.applyData ? 'обработано' : 'с расхождениями') + '</span></div>' +
          '</div>' +

          '<ul class="fgis-diffs">' +
          '<li>Всего приборов: ' + s.total + '</li>' +
          '<li>Совпадает с базой: ' + s.same + '</li>' +
          '<li>Нет данных в ФГИС: ' + s.notfound + '</li>' +
          (s.errors ? '<li style="color:var(--red)">Ошибок: ' + s.errors + '</li>' : '') +
          '</ul>';

        var changed = (job.rows || []).filter(function (r) {
          return r.status === 'обновлено' || r.status === 'расхождение';
        });

        if (changed.length) {
          body += '<div class="card-title" style="font-size:13px;margin:14px 0 8px">' +
            'Изменения (' + changed.length + ')</div>' +
            '<div class="table-wrap" style="max-height:260px;overflow-y:auto">' +
            '<table class="data"><thead><tr>' +
            '<th class="num">№</th><th>Прибор</th><th>Зав. №</th>' +
            '<th>Что изменилось</th><th>Статус</th>' +
            '</tr></thead><tbody>';

          changed.forEach(function (r, i) {
            var fields = Object.keys(r.patch || {}).filter(function (k) {
              return k !== 'match';
            });
            body += '<tr>' +
              '<td class="num">' + (i + 1) + '</td>' +
              '<td>' + esc(r.name) + '</td>' +
              '<td class="mono">' + esc(r.serial) + '</td>' +
              '<td style="font-size:11px">' + esc(fields.join(', ')) + '</td>' +
              '<td><span class="tag ' +
              (r.status === 'обновлено' ? 'tag-green' : 'tag-orange') + '">' +
              esc(r.status) + '</span></td>' +
              '</tr>';
          });

          body += '</tbody></table></div>';
        }
      } else {
        body =
          '<div class="fgis-intro">' +
          esc(job.title) + ' · ' +
          (job.finishedAt
            ? new Date(job.finishedAt).toLocaleString('ru-RU')
            : 'в процессе') +
          '</div>' +

          '<div class="res-grid">' +
          '<div class="res-cell"><span class="res-num">' + s.files + '</span>' +
          '<span class="res-lbl">файлов</span></div>' +
          '<div class="res-cell res-accent"><span class="res-num">' + s.found + '</span>' +
          '<span class="res-lbl">найдено</span></div>' +
          '<div class="res-cell res-green"><span class="res-num">' + s.saved + '</span>' +
          '<span class="res-lbl">обработано</span></div>' +
          '</div>' +

          '<ul class="fgis-diffs">' +
          '<li>Строк прочитано: ' + s.rows + '</li>' +
          '<li>Обработано файлов: ' + s.ok +
          (s.failed ? ' · с ошибками: ' + s.failed : '') + '</li>' +
          '<li>Удалено с диска: ' + s.deleted +
          (s.deleteFailed ? ' · не удалось удалить: ' + s.deleteFailed : '') + '</li>' +
          '</ul>';

        if ((job.files || []).length) {
          body += '<div class="table-wrap" style="max-height:260px;overflow-y:auto;margin-top:12px">' +
            '<table class="data"><thead><tr>' +
            '<th class="num">№</th><th>Файл</th><th class="num">Строк</th>' +
            '<th class="num">Найдено</th><th class="num">Сохранено</th>' +
            '<th>Файл</th><th></th>' +
            '</tr></thead><tbody>';

          job.files.forEach(function (f, i) {
            body += '<tr>' +
              '<td class="num">' + (i + 1) + '</td>' +
              '<td class="mono" style="font-size:10.5px">' + esc(f.name) + '</td>' +
              '<td class="num">' + (f.rows || 0) + '</td>' +
              '<td class="num">' + (f.found || 0) + '</td>' +
              '<td class="num">' + (f.saved || 0) + '</td>' +
              '<td>' + (f.deleted
                ? '<span class="tag tag-green">удалён</span>'
                : '<span class="tag tag-grey">оставлен</span>') + '</td>' +
              '<td>' + (f.status === 'ok'
                ? '<span class="tag tag-green">готово</span>'
                : '<span class="tag tag-red">ошибка</span>') + '</td>' +
              '</tr>';
          });

          body += '</tbody></table></div>';
        }
      }

      if (job.error) {
        body += '<div class="tag tag-red" style="margin-top:12px">Ошибка: ' +
          esc(job.error) + '</div>';
      }

      App.openModal({
        title: 'Результат: ' + job.title,
        body: body,
        wide: true,
        footer: '<button class="btn btn-primary" id="trClose">Понятно</button>',
        after: function () {
          document.getElementById('trClose').addEventListener('click', function () {
            App.closeModal();
            Tasks.clearFinished();
          });
        }
      });
    },

    /* ---------- поверки прибора из индекса ---------- */
    openDeviceFgisHistory: function (device, onDone) {
      Api.fgis.recordsOfDevice(device.id).then(function (rows) {
        var body = '<div class="fgis-intro">' +
          '<strong>' + esc(device.name) + '</strong><br>' +
          'Тип: ' + esc(device.type || '—') +
          ' · Зав. № ' + esc(device.serial || '—') + '</div>';

        if (!rows.length) {
          body += '<div class="empty">В индексе нет поверок этого прибора.<br><br>' +
            'Загрузите файл изменений ФГИС на вкладке Поверка → «Импорт из ФГИС».</div>';
        } else {
          body += '<div class="table-wrap"><table class="data"><thead><tr>' +
            '<th class="num">№</th><th>Дата поверки</th><th>Действительна до</th>' +
            '<th>Свидетельство</th><th>Поверитель</th><th>Файл</th>' +
            '</tr></thead><tbody>';

          rows.forEach(function (r, i) {
            body += '<tr>' +
              '<td class="num">' + (i + 1) + '</td>' +
              '<td>' + esc(r.date) + '</td>' +
              '<td>' + esc(r.valid) + '</td>' +
              '<td class="mono" style="font-size:11px">' + esc(r.cert) + '</td>' +
              '<td>' + esc(r.verifier) + '</td>' +
              '<td style="font-size:10.5px;color:var(--grey-500)">' +
              esc(r.source_file) + '</td>' +
              '</tr>';
          });

          body += '</tbody></table></div>';

          var last = FgisLocal.latest(rows);
          if (last) {
            body += '<div class="page-actions" style="margin-top:14px">' +
              '<button class="btn btn-primary btn-sm" id="fhApply">' +
              'Применить последнюю (' + esc(last.valid) + ')</button></div>';
          }
        }

        App.openModal({
          title: 'Поверки из ФГИС',
          body: body,
          wide: true,
          footer: '<button class="btn btn-ghost" id="fhClose">Закрыть</button>',
          after: function () {
            document.getElementById('fhClose').addEventListener('click', App.closeModal);

            var apply = document.getElementById('fhApply');
            if (apply) {
              apply.addEventListener('click', function () {
                var last = FgisLocal.latest(rows);
                if (!last) return;
                apply.disabled = true;
                apply.textContent = 'Сохранение…';

                Api.devices.update(device.id, {
                  date: last.date,
                  valid: last.valid,
                  cert: last.cert,
                  verifier: last.verifier,
                  gosreestr: last.registry || device.gosreestr,
                  match: 'совпадает'
                }).then(function () {
                  App.closeModal();
                  App.toast('Данные поверки обновлены', 'success');
                  if (typeof onDone === 'function') onDone();
                }).catch(function (e) {
                  apply.disabled = false;
                  apply.textContent = 'Применить последнюю';
                  App.toast('Ошибка: ' + e.message, 'error');
                });
              });
            }
          }
        });
      }).catch(function (e) {
        App.toast('Ошибка: ' + e.message, 'error');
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

        // фоновая синхронизация с сервером
        if (typeof SyncBG !== 'undefined') {
          SyncBG.start();
        }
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
