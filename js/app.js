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
    { id: 'si', name: 'СИ на ГРС' },
    { id: 'actpeople', name: 'Данные для актов' },
    { id: 'outbox', name: 'Данные на отправку' },
    { id: 'passwords', name: 'Безопасность' }
  ];

  var App = {
    currentTab: '',
    params: {},
    toastTimer: null,

    /* ---------- инициализация ---------- */
    isApp: function () {
      return !!(global.Capacitor && global.Capacitor.isNativePlatform &&
                global.Capacitor.isNativePlatform());
    },

    init: function () {
      // признак мобильного приложения — включает особую шапку
      if (App.isApp()) {
        document.body.classList.add('is-app');
      }

      bindLogin();
      bindModal();

      // правила «куда писать при ТО» — заранее
      App.loadToTargets();

      // автообновление в приложении
      if (typeof AppVersion !== 'undefined' && AppVersion.startAuto) {
        AppVersion.startAuto();
      }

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
      var outN = (typeof Offline !== 'undefined') ? Offline.count() : 0;

      var nav = allowed.map(function (t) {
        var badge = (t.id === 'outbox' && outN > 0)
          ? '<span class="nav-badge-out">' + outN + '</span>'
          : '';
        return '<button class="nav-link' + (t.id === App.currentTab ? ' active' : '') +
          '" data-tab="' + t.id + '">' + t.name + badge + '</button>';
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
      // график ТО должен быть загружен — иначе вид ТО не определится
      var ready = (typeof ToPhrase !== 'undefined' && ToPhrase.ready)
        ? ToPhrase.ready()
        : Promise.resolve();

      return ready
        .catch(function () {})
        .then(function () {
          var html = Journals.buildReport(opts);

          App.openModal({
            title: 'Отчёт о ТО',
            body: html,
            wide: true,
            footer: '<button class="btn btn-ghost" id="repClose">Закрыть</button>' +
                    '<button class="btn btn-primary" id="repPrint">Печать</button>',
            after: function () {
              document.getElementById('repClose')
                .addEventListener('click', App.closeModal);
              document.getElementById('repPrint')
                .addEventListener('click', function () {
                  window.print();
                });
            }
          });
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

    /* ============================================================
       ПЕЧАТЬ АКТОВ В PDF
       ============================================================ */
    openPrintActsPdf: function () {
      App.loadActsFromServer().then(function (res) {
        App.renderPrintActsPdf(res.acts, res.objects);
      });
    },

    /* актуальный список актов: с сервера (папка) + локальные */
    loadActsFromServer: function () {
      var local = App.isLocalServer();

      return Promise.all([
        // реальное содержимое папки (локальный сервер)
        fetch('/api/list-acts', { cache: 'no-cache' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; }),
        // реестр файлов (для интернет-сайта)
        fetch('created_acts.json', { cache: 'no-cache' })
          .then(function (r) { return r.ok ? r.json() : []; })
          .catch(function () { return []; }),
        fetch('act_objects.json', { cache: 'no-cache' })
          .then(function (r) { return r.ok ? r.json() : {}; })
          .catch(function () { return {}; }),
        // акты на устройстве (интернет / приложение)
        (!local && typeof ActsCloud !== 'undefined' && ActsCloud.list)
          ? ActsCloud.list().catch(function () { return []; })
          : Promise.resolve([])
      ]).then(function (res) {
        var fromServer = res[0];
        var base = res[1] || [];
        var objects = res[2] || {};
        var device = res[3] || [];

        var files = [];

        if (local) {
          // ЛОКАЛЬНЫЙ САЙТ: только реальные файлы из папки
          // если сервер не ответил — пусто (не показываем фантомные акты)
          if (Array.isArray(fromServer)) {
            files = fromServer.slice();
          }
        } else {
          // ИНТЕРНЕТ / ПРИЛОЖЕНИЕ: реестр + устройство
          files = base.slice();

          var seen0 = {};
          files.forEach(function (x) { seen0[App.actKey(x) + '|' + x.file] = 1; });

          device.forEach(function (x) {
            if (!x.file || !x.grs) return;
            var k = App.actKey(x) + '|' + x.file;
            if (seen0[k]) return;
            seen0[k] = 1;
            files.push({
              grs: x.grs,
              system: x.system,
              month: x.month,
              year: x.year,
              file: x.file,
              how: 'устройство',
              device: true
            });
          });
        }

        return { acts: files, objects: objects };
      });
    },

    renderPrintActsPdf: function (created, objects) {
      objects = objects || {};

      if (!created.length) {
        return App.toast(
          'В папке «Создано из сайта» пока нет актов — создайте их кнопкой ' +
          '«Заполнить АКТ»', 'error');
      }

      // ГРС — только те, у которых есть созданные акты
      var grsSet = {};
      created.forEach(function (x) { grsSet[x.grs] = 1; });
      var grsList = Object.keys(grsSet).sort(function (a, b) {
        return a.localeCompare(b, 'ru');
      });

      // системы — только те, что есть в созданных актах
      var sysSet = {};
      created.forEach(function (x) { sysSet[x.system] = 1; });
      var sysList = Object.keys(sysSet).sort(function (a, b) {
        return a.localeCompare(b, 'ru');
      });

      // месяцы и годы — из созданных
      var monSet = {};
      var yearSet = {};
      created.forEach(function (x) {
        if (x.month) monSet[x.month] = 1;
        if (x.year) yearSet[x.year] = 1;
      });
      var months = Object.keys(monSet).map(Number)
        .sort(function (a, b) { return a - b; });
      var years = Object.keys(yearSet).map(Number)
        .sort(function (a, b) { return a - b; });

      if (!months.length) months = [new Date().getMonth() + 1];
      if (!years.length) years = [new Date().getFullYear()];

      function chk(cls, value, label, extra) {
        return '<label class="fg-check"><input type="checkbox" class="' + cls +
          '" value="' + esc(String(value)) + '"' +
          (extra ? ' ' + extra : '') + ' checked> ' + esc(label) + '</label>';
      }

      var grsHtml = grsList.map(function (g) {
        var n = created.filter(function (x) { return x.grs === g; }).length;
        return chk('pp-grs', g, g + ' (' + n + ')');
      }).join('');

      var sysHtml = sysList.map(function (s) {
        var n = created.filter(function (x) { return x.system === s; }).length;
        return chk('pp-sys', s, s + ' (' + n + ')');
      }).join('');

      var body =
        '<div class="fgis-intro">' +
        'Печатаются <strong>только акты из папки «Создано из сайта»</strong>. ' +
        'Всего: <strong>' + created.length + '</strong> шт.</div>' +

        '<div class="pp-period">' +
        '<div class="form-group"><label class="form-label">Месяц</label>' +
        '<select class="select" id="ppMonth">' +
        months.map(function (m) {
          return '<option value="' + m + '">' + Acts.MONTHS[m - 1] + '</option>';
        }).join('') + '</select></div>' +
        '<div class="form-group"><label class="form-label">Год</label>' +
        '<select class="select" id="ppYear">' +
        years.map(function (y) {
          return '<option value="' + y + '">' + y + '</option>';
        }).join('') + '</select></div>' +
        '</div>' +

        '<div class="pp-filters">' +
        '<div class="pp-col"><div class="pp-title">ГРС' +
        '<button class="btn btn-xs btn-ghost pp-all" data-t="pp-grs">все</button>' +
        '</div>' + grsHtml + '</div>' +

        '<div class="pp-col"><div class="pp-title">Система' +
        '<button class="btn btn-xs btn-ghost pp-all" data-t="pp-sys">все</button>' +
        '</div>' + sysHtml + '</div>' +
        '</div>' +

        '<div id="ppList" class="pp-list"></div>';

      App.openModal({
        title: 'Печать актов',
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="ppCancel">Закрыть</button>' +
                '<button class="btn btn-ghost" id="ppRefresh">Обновить</button>' +
                '<button class="btn btn-ghost" id="ppDelete">Удалить акты</button>' +
                '<button class="btn btn-primary" id="ppGo">' +
                'Открыть и печатать</button>',
        after: function () {
          var listBox = document.getElementById('ppList');

          function selected(cls) {
            return Array.prototype.slice.call(
              document.querySelectorAll('.' + cls + ':checked')
            ).map(function (c) { return c.value; });
          }

          function period() {
            return {
              month: parseInt(document.getElementById('ppMonth').value, 10),
              year: parseInt(document.getElementById('ppYear').value, 10)
            };
          }

          // отбираем файлы из папки
          function matches() {
            var g = selected('pp-grs');
            var s = selected('pp-sys');
            var p = period();

            return created.filter(function (x) {
              return g.indexOf(x.grs) >= 0 &&
                     s.indexOf(x.system) >= 0 &&
                     x.month === p.month && x.year === p.year;
            });
          }

          function update() {
            var rows = matches();

            if (!rows.length) {
              listBox.innerHTML = '<div class="empty">' +
                'За этот месяц актов нет</div>';
              return;
            }

            var html = '<div class="pp-count">К печати: <strong>' +
              rows.length + '</strong> актов</div>' +
              '<div class="table-wrap" style="max-height:230px;overflow-y:auto">' +
              '<table class="data"><thead><tr><th class="num">№</th>' +
              '<th>ГРС</th><th>Месяц</th><th>Система</th><th>Файл</th>' +
              '</tr></thead><tbody>';

            rows.sort(function (a, b) {
              if (a.grs !== b.grs) return a.grs.localeCompare(b.grs, 'ru');
              return a.system.localeCompare(b.system, 'ru');
            }).forEach(function (x, i) {
              html += '<tr><td class="num">' + (i + 1) + '</td>' +
                '<td>' + esc(x.grs) + '</td>' +
                '<td>' + esc(Acts.MONTHS[x.month - 1]) + ' ' + x.year + '</td>' +
                '<td>' + esc(x.system) + '</td>' +
                '<td style="font-size:11px;color:var(--grey-600)">' +
                esc(x.file || '—') + '</td></tr>';
            });

            html += '</tbody></table></div>';
            listBox.innerHTML = html;
          }

          Array.prototype.slice.call(
            document.querySelectorAll('.pp-grs,.pp-sys')
          ).forEach(function (c) { c.addEventListener('change', update); });

          ['ppMonth', 'ppYear'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.addEventListener('change', update);
          });

          Array.prototype.slice.call(document.querySelectorAll('.pp-all')).forEach(function (b) {
            b.addEventListener('click', function () {
              var cls = b.getAttribute('data-t');
              var boxes = Array.prototype.slice.call(document.querySelectorAll('.' + cls));
              var allOn = boxes.every(function (c) { return c.checked; });
              boxes.forEach(function (c) { c.checked = !allOn; });
              update();
            });
          });

          document.getElementById('ppCancel').addEventListener('click', App.closeModal);

          // обновить список из папки
          document.getElementById('ppRefresh').addEventListener('click', function () {
            var b = document.getElementById('ppRefresh');
            b.disabled = true;
            b.textContent = 'Обновляю…';

            App.loadActsFromServer().then(function (res) {
              App.closeModal();
              App.renderPrintActsPdf(res.acts, res.objects);
              App.toast('Список обновлён: ' + res.acts.length + ' актов',
                        'success');
            }).catch(function () {
              b.disabled = false;
              b.textContent = 'Обновить';
              App.toast('Не удалось обновить', 'error');
            });
          });

          // удалить акты
          document.getElementById('ppDelete').addEventListener('click', function () {
            App.openDeleteActs();
          });

          document.getElementById('ppGo').addEventListener('click', function () {
            var rows = matches();
            if (!rows.length) return App.toast('Нечего печатать', 'error');
            App.openCreatedActs(rows);
          });

          // выбираем самый свежий месяц
          var last = created.slice().sort(function (a, b) {
            return (b.year - a.year) || (b.month - a.month);
          })[0];
          if (last) {
            var mSel = document.getElementById('ppMonth');
            var ySel = document.getElementById('ppYear');
            if (mSel) mSel.value = last.month;
            if (ySel) ySel.value = last.year;
          }

          update();
        }
      });
    },

    /* ============================================================
       ЖУРНАЛ ЭКСПЛУАТАЦИИ СИСТЕМ ППЗ
       ============================================================ */
    /* объекты ППЗ из ppz.json */
    _ppzObjects: null,

    loadPPZObjects: function () {
      if (App._ppzObjects) return Promise.resolve(App._ppzObjects);

      return fetch('ppz.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; })
        .then(function (list) {
          var map = {};
          (list || []).forEach(function (x) {
            if (x.grs) map[x.grs] = x.object || '';
          });
          App._ppzObjects = map;
          return map;
        });
    },

    openPPZ: function (grs) {
      var recs = App.getJournalRecords('ppz').filter(function (r) {
        return r.grs === grs;
      });

      var canEdit = Auth.isAdmin() || Auth.canRemoveNote();

      // объект из ППЗ (ppz.json)
      var obj = (App._ppzObjects && App._ppzObjects[grs]) || '';

      // если ещё не загружен — загружаем и перерисовываем
      if (!App._ppzObjects) {
        App.loadPPZObjects().then(function () {
          App.openPPZ(grs);
        });
        return;
      }

      // заголовки столбцов — как в оригинале
      var HDR = [
        '№ п/п',
        'Дата выполнения работ',
        'Наименование установки<br>(наименование здания/помещения)',
        'Вид работ (техническое обслуживание, ремонт, ' +
          'проверка работоспособности, другие регламентные работы)',
        'Работы проведены<br>(должность, Ф.И.О., организация)',
        'Подпись лица,<br>проводившего работы'
      ];

      var HDR_SOU = HDR.slice();
      HDR_SOU[2] = 'Наименование системы<br>(наименование здания/помещения)';

      function tableHtml(rows, hdr) {
        var body = '';

        if (rows.length) {
          rows.forEach(function (x, i) {
            body += '<tr>' +
              '<td class="ppz-num">' + (i + 1) + '</td>' +
              '<td class="ppz-date">' + esc(x.date || '') + '</td>' +
              '<td class="ppz-inst">' + esc(x.install || '') + '</td>' +
              '<td class="ppz-works">' + esc(x.works || '') + '</td>' +
              '<td class="ppz-who">' + esc(x.who || '') + '</td>' +
              '<td class="ppz-sign"></td>' +
              '</tr>';
          });
        }

        // пустые строки до 25 — как в оригинале
        for (var i = rows.length; i < 25; i++) {
          body += '<tr>' +
            '<td class="ppz-num"></td><td></td><td></td>' +
            '<td></td><td></td><td class="ppz-sign"></td></tr>';
        }

        return '<table class="ppz-table"><thead><tr>' +
          hdr.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
          '</tr></thead><tbody>' + body + '</tbody></table>';
      }

      // строки по разделам
      var aspRows = [];
      var souRows = [];

      recs.forEach(function (r) {
        (r.rows || []).forEach(function (x) {
          var row = {
            date: r.date,
            install: x.install,
            works: x.works,
            who: x.who
          };
          if (x.install === 'Система СОУЭ') souRows.push(row);
          else aspRows.push(row);
        });
      });

      // сортировка по дате
      function byDate(x, y) {
        return String(x.date || '').localeCompare(String(y.date || ''));
      }
      aspRows.sort(byDate);
      souRows.sort(byDate);

      var html = '<div class="ppz-wrap">';

      // ---------- титул ----------
      html += '<div class="ppz-page ppz-title-page">' +
        '<div class="ppz-org">Березанское ЛПУМГ</div>' +
        '<div class="ppz-orgsub">наименование организации</div>' +
        (obj ? '<div class="ppz-obj">' + esc(obj) + '</div>' +
               '<div class="ppz-orgsub">наименование объекта</div>' : '') +
        '<div class="ppz-bigtitle">ЖУРНАЛ</div>' +
        '<div class="ppz-bigsub">эксплуатации систем противопожарной защиты</div>' +
        '<div class="ppz-dates">' +
        '<div>Начат: «___» ________________ 202 _ г.</div>' +
        '<div>Окончен: «___» _____________ 202 _ г.</div>' +
        '</div></div>';

      // ---------- содержание ----------
      html += '<div class="ppz-page">' +
        '<div class="ppz-sec">Содержание журнала</div>' +
        '<table class="ppz-table ppz-toc"><thead><tr>' +
        '<th>Номер раздела журнала</th>' +
        '<th>Наименование раздела журнала</th>' +
        '<th>Страница начала раздела</th>' +
        '</tr></thead><tbody>' +
        '<tr><td></td><td>Работы, проводимые со средствами обеспечения ' +
        'пожарной безопасности и пожаротушения. Автоматическая установка ' +
        'пожарной сигнализации. п.54 Правил противопожарного режима в РФ</td>' +
        '<td></td></tr>' +
        '<tr><td></td><td>Работы, проводимые со средствами обеспечения ' +
        'пожарной безопасности и пожаротушения. Система оповещения и ' +
        'управления эвакуацией людей при пожаре. п.54 Правил ' +
        'противопожарного режима в РФ</td><td></td></tr>' +
        '<tr><td></td><td>Периодичность проведения проверок.</td>' +
        '<td></td></tr>' +
        '</tbody></table></div>';

      // ---------- раздел X ----------
      html += '<div class="ppz-page">' +
        '<div class="ppz-sec">Раздел X. Работы, проводимые со средствами ' +
        'обеспечения пожарной безопасности и пожаротушения.</div>' +
        '<div class="ppz-sec2">Автоматическая установка пожарной ' +
        'сигнализации.</div>' +
        '<div class="ppz-sec3">(п.54 Правил противопожарного режима в РФ)</div>' +
        tableHtml(aspRows, HDR) +
        '</div>';

      // ---------- раздел XI ----------
      html += '<div class="ppz-page">' +
        '<div class="ppz-sec">Раздел XI. Работы, проводимые со средствами ' +
        'обеспечения пожарной безопасности и пожаротушения.</div>' +
        '<div class="ppz-sec2">Система оповещения и управления эвакуацией ' +
        'людей при пожаре.</div>' +
        '<div class="ppz-sec3">(п.54 Правил противопожарного режима в РФ)</div>' +
        tableHtml(souRows, HDR_SOU) +
        '</div>';

      // ---------- периодичность ----------
      html += '<div class="ppz-page">' +
        '<div class="ppz-sec">Периодичность проведения проверок в ' +
        'соответствии с требованиями Правил противопожарного режима в РФ</div>' +
        '<div class="ppz-period">АУПС, АУПТ, СОУЭ, противодымная вентиляция ' +
        '– в соответствии с регламентом технического обслуживания, ' +
        'выполненного с учетом инструкции изготовителя на технические ' +
        'средства (п.54 Правил).</div>' +
        '</div>';

      html += '</div>';

      App.openModal({
        title: 'Журнал ППЗ — ' + grs,
        body: html,
        wide: true,
        footer: '<button class="btn btn-ghost" id="ppzClose">Закрыть</button>' +
                '<button class="btn btn-ghost" id="ppzPrint">Печать</button>' +
                (canEdit
                  ? '<button class="btn btn-primary" id="ppzAdd">' +
                    'Внести запись</button>'
                  : ''),
        after: function () {
          document.getElementById('ppzClose')
            .addEventListener('click', App.closeModal);

          document.getElementById('ppzPrint')
            .addEventListener('click', function () { window.print(); });

          var addBtn = document.getElementById('ppzAdd');
          if (addBtn) {
            addBtn.addEventListener('click', function () {
              App.openPPZAdd(grs);
            });
          }
        }
      });
    },

    /* добавить запись в журнал ППЗ */
    openPPZAdd: function (grs) {
      var people = (typeof ActPeople !== 'undefined')
        ? ActPeople.options('ppz') : [];

      var opts = people.map(function (o, i) {
        return '<option value="' + esc(o.value) + '"' +
          (i === 0 ? ' selected' : '') + '>' + esc(o.label) + '</option>';
      }).join('');

      if (!opts) {
        opts = '<option value="">— заполните «Данные для актов» → ППЗ —</option>';
      }

      var body =
        '<div class="fgis-intro">Запись в журнал ППЗ по ГРС <strong>' +
        esc(grs) + '</strong></div>' +

        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Дата работ</label>' +
        '<input type="date" class="input" id="ppzDate"></div>' +
        '<div class="form-group grow"><label class="form-label">' +
        'Кто проводил (ППЗ)</label>' +
        '<select class="select" id="ppzWho">' + opts + '</select></div>' +
        '</div>' +

        '<div class="dl-note" style="margin-top:12px">' +
        'Запись появится в разделах X (АСПС) и XI (СОУЭ).</div>';

      App.openModal({
        title: 'Добавить запись ППЗ',
        body: body,
        footer: '<button class="btn btn-ghost" id="ppzCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="ppzSave">Добавить</button>',
        after: function () {
          var d = document.getElementById('ppzDate');
          if (d) d.value = new Date().toISOString().slice(0, 10);

          document.getElementById('ppzCancel')
            .addEventListener('click', App.closeModal);

          document.getElementById('ppzSave').addEventListener('click', function () {
            var date = document.getElementById('ppzDate').value;
            var who = document.getElementById('ppzWho').value;

            if (!date) return App.toast('Укажите дату', 'error');
            if (!who) {
              return App.toast('Заполните «Данные для актов» → ППЗ', 'error');
            }

            try {
              var key = 'grs_journal_ppz';
              var raw = localStorage.getItem(key);
              var list = raw ? JSON.parse(raw) : [];

              list.unshift({
                id: 'p' + Date.now().toString(36),
                grs: grs,
                system: 'Пожарная сигнализация',
                date: date,
                kind: 'ppz',
                title: 'Журнал эксплуатации систем ППЗ',
                ppzWho: who,
                rows: [
                  { install: 'Система АСПС',
                    works: 'Работы выполнены согласно регламента',
                    result: 'Замечаний нет', who: who },
                  { install: 'Система СОУЭ',
                    works: 'Работы выполнены согласно регламента',
                    result: 'Замечаний нет', who: who }
                ],
                created: new Date().toISOString()
              });

              localStorage.setItem(key, JSON.stringify(list));
              App.closeModal();
              App.toast('Запись добавлена', 'success');
              App.openPPZ(grs);
            } catch (e) {
              App.toast('Ошибка: ' + e.message, 'error');
            }
          });
        }
      });
    },

    /* ============================================================
       УДАЛЕНИЕ АКТОВ
       ============================================================ */
    openDeleteActs: function () {
      App.loadActsFromServer().then(function (res) {
        var acts = res.acts || [];

        if (!acts.length) {
          return App.toast('Актов в папке нет', 'error');
        }

        App.renderDeleteActs(acts);
      });
    },

    renderDeleteActs: function (acts) {
      function uniq(arr) {
        var seen = {};
        return arr.filter(function (v) {
          if (seen[v]) return false;
          seen[v] = 1;
          return true;
        });
      }

      var grsList = uniq(acts.map(function (x) { return x.grs; })).sort();
      var sysList = uniq(acts.map(function (x) { return x.system; })).sort();
      var years = uniq(acts.map(function (x) { return x.year; }))
        .sort(function (a, b) { return a - b; });
      var months = uniq(acts.map(function (x) { return x.month; }))
        .sort(function (a, b) { return a - b; });

      function chk(cls, value, label) {
        return '<label class="fg-check"><input type="checkbox" class="' + cls +
          '" value="' + esc(String(value)) + '"> ' + esc(label) + '</label>';
      }

      var body =
        '<div class="fgis-intro" style="color:var(--red)">' +
        '<strong>Удаление актов из папки «Создано из сайта».</strong><br>' +
        'Файлы удаляются с компьютера безвозвратно.</div>' +

        '<div class="pp-filters">' +
        '<div class="pp-col"><div class="pp-title">ГРС' +
        '<button class="btn btn-xs btn-ghost pp-all" data-t="pd-grs">все</button>' +
        '</div>' + grsList.map(function (g) {
          return chk('pd-grs', g, g);
        }).join('') + '</div>' +

        '<div class="pp-col"><div class="pp-title">Год' +
        '<button class="btn btn-xs btn-ghost pp-all" data-t="pd-year">все</button>' +
        '</div>' + years.map(function (y) {
          return chk('pd-year', y, String(y));
        }).join('') + '</div>' +

        '<div class="pp-col"><div class="pp-title">Месяц' +
        '<button class="btn btn-xs btn-ghost pp-all" data-t="pd-month">все</button>' +
        '</div>' + months.map(function (m) {
          return chk('pd-month', m, Acts.MONTHS[m - 1]);
        }).join('') + '</div>' +

        '<div class="pp-col"><div class="pp-title">Система' +
        '<button class="btn btn-xs btn-ghost pp-all" data-t="pd-sys">все</button>' +
        '</div>' + sysList.map(function (sy) {
          return chk('pd-sys', sy, sy);
        }).join('') + '</div>' +
        '</div>' +

        '<div id="pdList" class="pp-list"></div>' +

        '<div class="form-row" style="margin-top:14px">' +
        '<div class="form-group grow"><label class="form-label">' +
        'Пароль для удаления</label>' +
        '<input type="password" class="input" id="pdPwd" ' +
        'placeholder="Пароль снятия замечания"></div></div>';

      App.openModal({
        title: 'Удалить акты',
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="pdCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="pdGo" ' +
                'style="background:var(--red);border-color:var(--red)">' +
                'Удалить</button>',
        after: function () {
          var listBox = document.getElementById('pdList');

          function selected(cls) {
            return Array.prototype.slice.call(
              document.querySelectorAll('.' + cls + ':checked')
            ).map(function (c) { return c.value; });
          }

          function matches() {
            var g = selected('pd-grs');
            var y = selected('pd-year').map(Number);
            var m = selected('pd-month').map(Number);
            var sy = selected('pd-sys');

            if (!g.length || !y.length || !m.length || !sy.length) return [];

            return acts.filter(function (x) {
              return g.indexOf(x.grs) >= 0 &&
                     y.indexOf(x.year) >= 0 &&
                     m.indexOf(x.month) >= 0 &&
                     sy.indexOf(x.system) >= 0;
            });
          }

          function update() {
            var rows = matches();
            if (!rows.length) {
              listBox.innerHTML = '<div class="empty">Ничего не выбрано</div>';
              return;
            }

            var html = '<div class="pp-count" style="background:#FDECEA;' +
              'color:#C0392B">Будет удалено: <strong>' + rows.length +
              '</strong> файлов</div>' +
              '<div class="table-wrap" style="max-height:200px;overflow-y:auto">' +
              '<table class="data"><thead><tr><th class="num">№</th>' +
              '<th>ГРС</th><th>Год</th><th>Месяц</th><th>Система</th><th>Файл</th>' +
              '</tr></thead><tbody>';

            rows.forEach(function (x, i) {
              html += '<tr><td class="num">' + (i + 1) + '</td>' +
                '<td>' + esc(x.grs) + '</td>' +
                '<td>' + x.year + '</td>' +
                '<td>' + esc(Acts.MONTHS[x.month - 1]) + '</td>' +
                '<td>' + esc(x.system) + '</td>' +
                '<td style="font-size:11px;color:var(--grey-600)">' +
                esc(x.file) + '</td></tr>';
            });

            html += '</tbody></table></div>';
            listBox.innerHTML = html;
          }

          Array.prototype.slice.call(
            document.querySelectorAll('.pd-grs,.pd-year,.pd-month,.pd-sys')
          ).forEach(function (c) { c.addEventListener('change', update); });

          Array.prototype.slice.call(document.querySelectorAll('.pp-all')).forEach(function (b) {
            b.addEventListener('click', function () {
              var cls = b.getAttribute('data-t');
              var boxes = Array.prototype.slice.call(document.querySelectorAll('.' + cls));
              var allOn = boxes.every(function (c) { return c.checked; });
              boxes.forEach(function (c) { c.checked = !allOn; });
              update();
            });
          });

          document.getElementById('pdCancel').addEventListener('click', App.closeModal);

          document.getElementById('pdGo').addEventListener('click', function () {
            var rows = matches();
            if (!rows.length) return App.toast('Ничего не выбрано', 'error');

            var pwd = document.getElementById('pdPwd').value;
            var need = Store.getPasswords().RemoveNote || '1234';

            if (pwd !== need) {
              return App.toast('Неверный пароль', 'error');
            }

            var btn = document.getElementById('pdGo');
            btn.disabled = true;
            btn.textContent = 'Удаляю…';

            App.deleteActs(rows).then(function (res) {
              App.closeModal();
              App.toast('Удалено: ' + res.deleted +
                (res.errors ? ' · ошибок: ' + res.errors : ''), 'success');
              App.openPrintActsPdf();
            });
          });

          update();
        }
      });
    },

    /* удаление файлов через сервер */
    deleteActs: function (rows) {
      var deleted = 0;
      var errors = 0;
      var chain = Promise.resolve();

      rows.forEach(function (x) {
        chain = chain.then(function () {
          // 1. с устройства (интернет-сайт / приложение)
          var dev = Promise.resolve(false);

          if (typeof ActsCloud !== 'undefined' && ActsCloud.remove) {
            dev = ActsCloud.remove(x).catch(function () { return false; });
          }

          return dev.then(function (wasDevice) {
            // 2. с сервера (локальный сайт)
            if (!App.isLocalServer()) {
              if (wasDevice || x.device || x.cloud) {
                deleted++;
              } else {
                errors++;
              }
              return;
            }

            var body = JSON.stringify({
              year: x.year,
              grs: x.grs,
              month: x.month,
              file: x.file
            });

            return new Promise(function (resolve) {
              var req = new XMLHttpRequest();
              req.open('POST', '/api/delete-act', true);
              req.setRequestHeader('Content-Type', 'application/json');
              req.onload = function () {
                try {
                  var res = JSON.parse(req.responseText);
                  if (req.status === 200 && res.ok) deleted++;
                  else if (wasDevice) deleted++;
                  else errors++;
                } catch (e) {
                  if (wasDevice) deleted++;
                  else errors++;
                }
                resolve();
              };
              req.onerror = function () {
                if (wasDevice) deleted++;
                else errors++;
                resolve();
              };
              req.send(body);
            });
          });
        });
      });

      // чистим локальный реестр
      return chain.then(function () {
        rows.forEach(function (x) {
          try {
            App.removeCreatedAct(App.actKey(x), x.file);
          } catch (e) {}
        });

        return { deleted: deleted, errors: errors };
      });
    },

    /* ---------- открыть созданные акты (из папки) ---------- */
    /* получить файл акта: с сервера или из хранилища устройства */
    actBlob: function (row) {
      // на интернете/в приложении — из IndexedDB
      if (typeof ActsCloud !== 'undefined' && ActsCloud.get) {
        return ActsCloud.get(row).then(function (b) {
          if (b) return b;
          return null;
        });
      }
      return Promise.resolve(null);
    },

    openCreatedActs: function (rows) {
      var btn = document.getElementById('ppGo');
      if (btn) { btn.disabled = true; btn.textContent = 'Открываю…'; }

      var docs = [];
      var errors = [];
      var done = 0;

      var chain = Promise.resolve();

      rows.forEach(function (x) {
        chain = chain.then(function () {
          // путь: Акты проверки по ГРС / Год / ГРС / Месяц / файл
          var url = 'created/' +
                    encodeURIComponent('Акты проверки по ГРС') + '/' +
                    encodeURIComponent(String(x.year)) + '/' +
                    encodeURIComponent(x.grs) + '/' +
                    encodeURIComponent(Acts.MONTHS[x.month - 1]) + '/' +
                    encodeURIComponent(x.file);

          // локальный сервер → файл; иначе → хранилище устройства
          var getBlob = App.isLocalServer()
            ? fetch(url, { cache: 'no-cache' }).then(function (r) {
                if (!r.ok) throw new Error('файл не найден: ' + x.file);
                return r.blob();
              })
            : Promise.resolve(null);

          return getBlob
            .catch(function () { return null; })
            .then(function (b) {
              if (b) return b;

              // пробуем с сервера, даже если не локальный
              return fetch(url, { cache: 'no-cache' })
                .then(function (r) { return r.ok ? r.blob() : null; })
                .catch(function () { return null; });
            })
            .then(function (b) {
              if (b) return b;

              // из хранилища устройства
              if (typeof ActsCloud !== 'undefined' && ActsCloud.get) {
                return ActsCloud.get(x).then(function (blob2) {
                  if (!blob2) throw new Error('файл не найден: ' + x.file);
                  return blob2;
                });
              }

              throw new Error('файл не найден: ' + x.file);
            })
            .then(function (blob) {
            var isPdf = /\.pdf$/i.test(x.file);
            docs.push({
              grs: x.grs,
              system: x.system,
              blob: blob,
              name: x.file,
              type: isPdf ? 'pdf' : 'docx'
            });
            done++;
            if (btn) btn.textContent = 'Открываю… ' + done + '/' + rows.length;
          }).catch(function (e) {
            errors.push(x.grs + ' / ' + x.system + ': ' + e.message);
          });
        });
      });

      chain.then(function () {
        if (btn) { btn.disabled = false; btn.textContent = 'Открыть и печатать'; }
        App.closeModal();

        if (!docs.length) {
          return App.toast(
            'Файлы не найдены в папке «Создано из сайта». ' +
            'Создайте акты кнопкой «Заполнить АКТ». ' +
            (errors.length ? errors[0] : ''), 'error');
        }

        App.showPdfPreview(docs);
      });
    },

    /* ---------- формирование и печать ---------- */
    generateAndPrint: function (pairs, period, objects, people) {
      var btn = document.getElementById('ppGo');
      if (btn) { btn.disabled = true; btn.textContent = 'Формирую…'; }

      var docs = [];          // [{grs, system, blob, name}]
      var errors = [];
      var total = pairs.length;
      var done = 0;

      var chain = Promise.resolve();

      pairs.forEach(function (pair) {
        chain = chain.then(function () {
          var tpl = ActFill.templateFor(pair.grs, pair.system);
          if (!tpl) {
            errors.push(pair.grs + ' / ' + pair.system + ': нет акта');
            return;
          }

          var info = objects[pair.grs] || {};
          var data = {
            grs: pair.grs,
            object: info.object || ('ТО ГРС ' + pair.grs),
            inv: info.inv || '—',
            month: period.month,
            year: period.year,
            day: period.day,
            resp: people.resp,
            worker: people.worker,
            operator: people.operator,
            respFio: people.respFio,
            workerFio: people.workerFio,
            operatorFio: people.operatorFio,
            timeEnd: '—',
            remarks: 'Нет замечаний'
          };

          return ActFill.fill(tpl, data).then(function (blob) {
            var baseName = ActFill.fileName({
              systemShort: pair.system.replace('/', '-'),
              grs: pair.grs,
              year: period.year,
              month: period.month
            }).replace(/\.docx$/, '');

            // DOCX → PDF
            return ActPDF.buildFromDocs(
              [{ blob: blob, name: baseName + '.docx' }],
              { scale: 2 }
            ).then(function (pdf) {
              docs.push({
                grs: pair.grs,
                system: pair.system,
                blob: pdf,
                name: baseName + '.pdf'
              });
              done++;
              if (btn) btn.textContent = 'Формирую… ' + done + '/' + total;
            });
          }).catch(function (e) {
            errors.push(pair.grs + ' / ' + pair.system + ': ' + e.message);
          });
        });
      });

      chain.then(function () {
        if (btn) { btn.disabled = false; btn.textContent = 'Сформировать и печатать'; }
        App.closeModal();

        if (!docs.length) {
          return App.toast('Не удалось создать акты: ' + errors.join('; '), 'error');
        }

        if (errors.length) {
          App.toast('Создано ' + docs.length + ', ошибок ' + errors.length, 'error');
        }

        App.showPdfPreview(docs);
      });
    },

    /* ---------- отрисовать PDF-файл в контейнер ---------- */
    renderPdfBlob: function (blob, container) {
      if (typeof pdfjsLib === 'undefined') {
        return Promise.reject(new Error('PDF.js не загружен'));
      }

      return blob.arrayBuffer().then(function (buf) {
        return pdfjsLib.getDocument({ data: buf }).promise;
      }).then(function (pdf) {
        container.innerHTML = '';

        var chain = Promise.resolve();

        for (var p = 1; p <= pdf.numPages; p++) {
          (function (pageNum) {
            chain = chain.then(function () {
              return pdf.getPage(pageNum).then(function (page) {
                var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
                var base = page.getViewport({ scale: 1 });

                // вписываем по ширине A4 (794 px)
                var scale = 794 / base.width;
                var vp = page.getViewport({ scale: scale });

                var canvas = document.createElement('canvas');
                canvas.width = Math.floor(vp.width * dpr);
                canvas.height = Math.floor(vp.height * dpr);
                canvas.style.width = Math.floor(vp.width) + 'px';
                canvas.style.height = Math.floor(vp.height) + 'px';
                canvas.className = 'pdf-page-canvas';

                var ctx = canvas.getContext('2d', { alpha: false });
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                container.appendChild(canvas);

                return page.render({
                  canvasContext: ctx,
                  viewport: page.getViewport({ scale: scale * dpr }),
                  intent: 'display'
                }).promise;
              });
            });
          })(p);
        }

        return chain.then(function () { return container; });
      });
    },

    /* ---------- рендер актов в PDF ---------- */
    printActsToPdf: function (rows) {
      var btn = document.getElementById('ppGo');
      if (btn) { btn.disabled = true; btn.textContent = 'Готовлю…'; }

      var parts = [];
      var chain = Promise.resolve();

      rows.forEach(function (x) {
        chain = chain.then(function () {
          var tpl = ActFill.templateFor(x.grs, x.system);
          if (!tpl) return;

          return ActFill.fill(tpl, x.data).then(function (blob) {
            return blob.arrayBuffer();
          }).then(function (buf) {
            return mammoth.convertToHtml({ arrayBuffer: buf });
          }).then(function (res) {
            parts.push(
              '<div class="pdf-act">' + res.value + '</div>'
            );
          }).catch(function (e) {
            parts.push('<div class="pdf-act"><p style="color:red">' +
              esc(x.file) + ': ' + esc(e.message) + '</p></div>');
          });
        });
      });

      chain.then(function () {
        if (btn) { btn.disabled = false; btn.textContent = 'Печать в PDF'; }
        App.closeModal();
        App.showPdfPreview(parts);
      });
    },

    /* ---------- предпросмотр и печать ---------- */
    showPdfPreview: function (docs) {
      var isApp = (typeof ActPDF !== 'undefined') && ActPDF.isApp();
      var canShare = (typeof ActPDF !== 'undefined') &&
                     (isApp || ActPDF.canSharePdf());

      if (typeof DocxRender !== 'undefined') DocxRender.injectStyles();

      var footer =
        '<button class="btn btn-ghost" id="ppBack">Назад</button>' +
        '<button class="btn btn-ghost" id="ppPrint">Печать</button>' +
        '<button class="btn btn-ghost" id="ppPdf">Скачать PDF</button>' +
        '<button class="btn ' + (canShare ? 'btn-primary' : 'btn-ghost') +
        '" id="ppMail">Отправить на почту</button>';

      App.openModal({
        title: 'Акты — предпросмотр',
        body: '<div class="pdf-preview" id="ppPreview">' +
              '<div class="dv-center"><div class="dv-spinner"></div>' +
              '<div class="dv-hint">Готовлю документы…</div></div></div>' +
              '<div id="ppStatus" class="pp-status"></div>',
        wide: true,
        footer: footer,
        after: function () {
          var preview = document.getElementById('ppPreview');
          var statusBox = document.getElementById('ppStatus');

          function status(text, tone) {
            if (!statusBox) return;
            statusBox.innerHTML = text
              ? '<span class="tag ' + (tone === 'ok' ? 'tag-green' :
                  tone === 'err' ? 'tag-red' : 'tag-grey') + '">' +
                esc(text) + '</span>'
              : '';
          }

          function fileName() {
            var d = docs[0] || {};
            var n = docs.length === 1
              ? d.name.replace(/\.docx$/, '')
              : 'Акты проверки (' + docs.length + ')';
            return ActPDF.fileName(n, '');
          }

          /* --- рендерим каждый акт --- */
          preview.innerHTML = '';
          var chain = Promise.resolve();

          docs.forEach(function (d, i) {
            chain = chain.then(function () {
              var wrap = document.createElement('div');
              wrap.className = 'pdf-doc';
              wrap.innerHTML = '<div class="pdf-doc-head">' +
                esc(d.grs) + ' · ' + esc(d.system) +
                (d.type === 'pdf' ? ' · PDF' : '') + '</div>' +
                '<div class="pdf-doc-body"></div>';
              preview.appendChild(wrap);

              var body = wrap.querySelector('.pdf-doc-body');

              // PDF — через PDF.js (точь в точь как файл)
              if (d.type === 'pdf') {
                return App.renderPdfBlob(d.blob, body).catch(function (e) {
                  body.innerHTML = '<div class="tag tag-red">' +
                    esc(d.name) + ': ' + esc(e.message) + '</div>';
                }).then(function () {
                  if (i === 0) status('');
                });
              }

              // DOCX — через docx-preview
              return DocxRender.render(d.blob, body).catch(function (e) {
                body.innerHTML = '<div class="tag tag-red">' +
                  esc(d.name) + ': ' + esc(e.message) + '</div>';
              }).then(function () {
                if (i === 0) status('');
              });
            });
          });

          chain.then(function () {
            status('Документов: ' + docs.length + ' — как в оригинале', 'ok');
          });

          /* --- PDF из точного рендера --- */
          function buildPdf() {
            status('Формирую PDF…', 'grey');
            var b1 = document.getElementById('ppPdf');
            var b2 = document.getElementById('ppMail');
            if (b1) b1.disabled = true;
            if (b2) b2.disabled = true;

            return ActPDF.buildFromDocs(docs, { scale: 2 })
              .then(function (blob) {
                status('PDF готов: ' + Math.round(blob.size / 1024) + ' КБ', 'ok');
                if (b1) b1.disabled = false;
                if (b2) b2.disabled = false;
                return blob;
              })
              .catch(function (e) {
                status('Ошибка PDF: ' + e.message, 'err');
                if (b1) b1.disabled = false;
                if (b2) b2.disabled = false;
                throw e;
              });
          }

          document.getElementById('ppBack').addEventListener('click', function () {
            App.closeModal();
            App.openPrintActsPdf();
          });

          /* --- печать --- */
          document.getElementById('ppPrint').addEventListener('click', function () {
            var area = document.getElementById('ppPreview');
            if (!area) return;

            var w = window.open('', '_blank');
            if (!w) return App.toast('Разрешите всплывающие окна', 'error');

            var styles = '';
            Array.prototype.slice.call(document.styleSheets).forEach(function (ss) {
              try {
                Array.prototype.slice.call(ss.cssRules).forEach(function (r) {
                  styles += r.cssText;
                });
              } catch (e) {}
            });

            w.document.write(
              '<!DOCTYPE html><html><head><meta charset="utf-8">' +
              '<title>Акты проверки</title><style>' + styles +
              '@page{size:A4;margin:0}' +
              'body{background:#fff;padding:0;margin:0}' +
              '.docx-wrapper{background:#fff!important;padding:0!important}' +
              '.docx-wrapper>section.docx{box-shadow:none!important;' +
              'margin:0!important;page-break-after:always}' +
              '.pdf-doc-head{display:none}' +
              '</style></head><body>' + area.innerHTML + '</body></html>'
            );
            w.document.close();
            w.focus();
            setTimeout(function () { w.print(); }, 800);
          });

          /* --- скачать PDF --- */
          document.getElementById('ppPdf').addEventListener('click', function () {
            buildPdf().then(function (blob) {
              ActPDF.save(blob, fileName());
              status('PDF сохранён в «Загрузки»', 'ok');
            }).catch(function () {});
          });

          /* --- отправить на почту --- */
          document.getElementById('ppMail').addEventListener('click', function () {
            buildPdf().then(function (blob) {
              var name = fileName();
              return ActPDF.sendEmail(blob, name, {
                subject: 'Акты проверки — ' + docs.length + ' шт.',
                body: 'Здравствуйте!\n\nВо вложении акты проверки.\n\n' +
                      'Сформировано: ' + new Date().toLocaleString('ru-RU')
              }).then(function (res) {
                if (res.how === 'share') {
                  status('Файл передан в приложения — выберите почту', 'ok');
                } else if (res.how === 'cancel') {
                  status('Отправка отменена', 'grey');
                } else if (res.mailto) {
                  status('PDF сохранён, открываю почту…', 'ok');
                  window.location.href = res.mailto;
                } else {
                  status('PDF сохранён в «Загрузки»', 'ok');
                }
              });
            }).catch(function (e) {
              status('Ошибка: ' + e.message, 'err');
            });
          });
        }
      });
    },

    /* ============================================================
       ФОРМУЛЯР (из данных)
       ============================================================ */
    openFormulary: function (grs, system, path, serial) {
      var records = [];

      Api.to.list().then(function (rows) {
        records = rows || [];
        render();
      }).catch(function () {
        render();
      });

      function render() {
        var recs = Formulary.toRecords(grs, system, records);
        var devices = Formulary.devicesOf(grs, system, serial);

        var isAdmin = (typeof Auth !== 'undefined' && Auth.isAdmin &&
                       Auth.isAdmin());

        var body = Formulary.html(grs, system, {
          devices: devices,
          records: recs,
          admin: isAdmin
        });

        var footer = '<button class="btn btn-ghost" id="fmClose">Закрыть</button>';

        if (isAdmin && recs.length) {
          footer += '<button class="btn btn-ghost" id="fmDel" ' +
            'style="color:#C00000">Удалить записи</button>';
        }

        footer += '<button class="btn btn-ghost" id="fmDocx">Скачать DOCX</button>' +
                  '<button class="btn btn-primary" id="fmPrint">Печать</button>';

        App.openModal({
          title: 'Формуляр ' + system +
                 (serial ? ' зав. ' + serial : '') + ' — ' + grs,
          body: '<div class="formulary-wrap">' + body + '</div>',
          wide: true,
          footer: footer,
          after: function () {
            document.getElementById('fmClose').addEventListener('click', App.closeModal);

            document.getElementById('fmPrint').addEventListener('click', function () {
              window.print();
            });

            document.getElementById('fmDocx').addEventListener('click', function () {
              // скачиваем фактический файл из «Создано из сайта»
              if (path) {
                return App.downloadFilledDocx(path);
              }
              App.downloadFormulary(grs, system, devices, recs);
            });

            // таблица 8.1 — из журнала
            if (system === 'СТМ-10' && path) {
              App.loadStmPeriodic(path);
            }

            // удаление записей (админ)
            var delBtn = document.getElementById('fmDel');
            if (delBtn) {
              delBtn.addEventListener('click', function () {
                App.deleteFormularyRows(grs, system, path, function () {
                  App.openFormulary(grs, system, path, serial);
                });
              });
            }
          }
        });
      }
    },

    /* ============================================================
       ИНСТРУКЦИЯ — PDF с масштабом и скачиванием
       ============================================================ */
    openInstruction: function (url, title) {
      if (!url) return App.toast('Файл не найден', 'error');

      var name = String(url).split('/').pop();

      var body = '<div class="instr-wrap" style="height:74vh;' +
        'overflow:auto;-webkit-overflow-scrolling:touch;' +
        'touch-action:pan-x pan-y pinch-zoom;background:#E8EAED">' +
        '<iframe src="' + esc(url) + '#zoom=page-width" ' +
        'style="width:100%;height:100%;border:0;background:#fff"></iframe>' +
        '</div>';

      App.openModal({
        title: title || 'Инструкция',
        body: body,
        wide: true,
        extraWide: true,
        footer: '<button class="btn btn-ghost" id="inClose">Закрыть</button>' +
                '<a class="btn btn-primary" id="inDown" href="' + esc(url) + '" ' +
                'download="' + esc(decodeURIComponent(name)) + '">' +
                'Скачать PDF</a>',
        after: function () {
          document.getElementById('inClose')
            .addEventListener('click', App.closeModal);
        }
      });
    },

    /* ============================================================
       КУДА ПИСАТЬ ПРИ ТО (правила из отчёта)
       ============================================================ */
    toTargetsMap: null,
    toTargetsPromise: null,

    loadToTargets: function () {
      if (App.toTargetsMap) return Promise.resolve(App.toTargetsMap);
      if (App.toTargetsPromise) return App.toTargetsPromise;

      App.toTargetsPromise = fetch('to_targets.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (data) {
          App.toTargetsMap = data || {};
          return App.toTargetsMap;
        })
        .catch(function () {
          App.toTargetsMap = {};
          return {};
        });

      return App.toTargetsPromise;
    },

    /* правила для системы (по короткому имени) */
    toTargets: function (system) {
      var map = App.toTargetsMap || {};
      var name = String(system || '');
      var low = name.toLowerCase();

      if (map[name]) return map[name].slice();

      // ищем по вхождению
      var keys = Object.keys(map);

      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (low.indexOf(k.toLowerCase()) >= 0) return map[k].slice();
      }

      // запасные правила
      if (low.indexOf('пожар') >= 0 || low.indexOf('итсо') >= 0 ||
          low.indexOf('охран') >= 0) {
        return ['Журнал ОПС', 'Журнал ИТСО', 'Журнал ППЗ'];
      }
      if (low.indexOf('стм') >= 0) return ['Формуляр СТМ-10', 'АКТ'];
      if (low.indexOf('стг') >= 0) return ['Формуляр СТГ-1', 'АКТ'];
      if (low.indexOf('огс') >= 0 || low.indexOf('сгоэс') >= 0 ||
          low.indexOf('сгг') >= 0 || low.indexOf('соу') >= 0) {
        return ['Журнал газоанализаторов', 'АКТ'];
      }

      return [];
    },

    /* ============================================================
       ПРЕДЛОЖЕНИЕ ЗАПОЛНИТЬ АКТ ПОСЛЕ ТО
       ============================================================ */
    offerFillActs: function (grs, systems, date) {
      var list = systems.map(function (s) {
        return '<li style="margin-bottom:4px">' + esc(s) + '</li>';
      }).join('');

      App.openModal({
        title: 'Заполнить акт проверки',
        body: '<p style="font-size:13px;line-height:1.6;margin-bottom:10px">' +
          'ТО проведено. Отмечены системы для акта:</p>' +
          '<ul style="font-size:12px;color:var(--grey-700);' +
          'padding-left:18px;margin-bottom:12px">' + list + '</ul>' +
          '<div class="doc-upload-info">' +
          '<strong>' + esc(grs) + '</strong><br>' +
          '<span style="font-size:11.5px;color:var(--grey-500)">' +
          esc(App.fmtRuDate(date)) + '</span></div>',
        footer: '<button class="btn btn-ghost" id="faLater">Позже</button>' +
                '<button class="btn btn-primary" id="faFill">Заполнить акт</button>',
        after: function () {
          document.getElementById('faLater')
            .addEventListener('click', App.closeModal);

          document.getElementById('faFill').addEventListener('click', function () {
            App.closeModal();

            var acts = (typeof DB !== 'undefined' && DB.actsByGrs)
              ? (DB.actsByGrs[grs] || []) : [];

            if (App.openActsManager) {
              App.openActsManager(grs, acts);
            }
          });
        }
      });
    },

    /* ============================================================
       ЖУРНАЛ ОПС / ИТСО / ППЗ — просмотр как формуляр СТГ-1
       ============================================================ */
    JOURNAL_META: {
      ops: {
        title: 'ЖУРНАЛ',
        sub: 'регистрации работ по ТО и ППР систем пожарной автоматики',
        system: 'Пожарная сигнализация',
        ppr: 'пожарной'
      },
      itso: {
        title: 'ЖУРНАЛ',
        sub: 'регистрации работ по ТО и ППР инженерно-технических средств охраны',
        system: 'ИТСО',
        ppr: 'пожарной'
      },
      ppz: {
        title: 'ЖУРНАЛ',
        sub: 'эксплуатации систем противопожарной защиты',
        system: 'Пожарная сигнализация',
        ppr: 'пожарной'
      },
      gas: {
        title: 'ЖУРНАЛ',
        sub: 'учёта и проверки газоанализаторов (газоиндикаторов)',
        system: 'Газоанализаторы',
        ppr: 'СТГ-1'
      }
    },

    /* ============================================================
       ЖУРНАЛ ГАЗОАНАЛИЗАТОРОВ — как формуляр СТГ-1
       ============================================================ */
    openGasJournalView: function (grs, path) {
      // приборы всех газоаналитических систем этой ГРС
      var SYSTEMS = ['ОГС-ПГП', 'СГОЭС', 'СГГ-6М', 'СОУ-1'];

      var devices = [];
      var seen = {};

      SYSTEMS.forEach(function (sys) {
        if (typeof Formulary === 'undefined' || !Formulary.devicesOf) return;

        Formulary.devicesOf(grs, sys).forEach(function (d) {
          var key = String(d.serial || '') + '|' + String(d.type || '');
          if (seen[key]) return;
          seen[key] = 1;
          devices.push(d);
        });
      });

      Api.to.list().then(function (rows) {
        render(rows || []);
      }).catch(function () {
        render([]);
      });

      function render(all) {
        var recs = [];

        SYSTEMS.forEach(function (sys) {
          if (typeof Formulary === 'undefined' || !Formulary.toRecords) return;

          Formulary.toRecords(grs, sys, all).forEach(function (r) {
            if (recs.indexOf(r) < 0) recs.push(r);
          });
        });

        recs.sort(function (a, b) {
          return String(a.date || '').localeCompare(String(b.date || ''));
        });

        // системная «шапка» журнала газоанализаторов
        var base = 'ОГС-ПГП';
        for (var i = 0; i < SYSTEMS.length; i++) {
          if (devices.some(function (d) {
            return String(d.type || '').indexOf(SYSTEMS[i]) >= 0;
          })) {
            base = SYSTEMS[i];
            break;
          }
        }

        var html = Formulary.html(grs, base, {
          devices: devices,
          records: recs
        });

        var footer = '<button class="btn btn-ghost" id="gvClose">Закрыть</button>';

        if (path) {
          footer += '<button class="btn btn-ghost" id="gvDocx">' +
            'Скачать DOCX</button>';
        }

        footer += '<button class="btn btn-primary" id="gvPrint">Печать</button>';

        App.openModal({
          title: 'Журнал газоанализаторов — ' + grs,
          body: '<div class="formulary-wrap">' + html + '</div>',
          wide: true,
          footer: footer,
          after: function () {
            document.getElementById('gvClose')
              .addEventListener('click', App.closeModal);

            document.getElementById('gvPrint')
              .addEventListener('click', function () { window.print(); });

            var b = document.getElementById('gvDocx');
            if (b) {
              b.addEventListener('click', function () {
                App.downloadFilledDocx(path);
              });
            }
          }
        });
      }
    },

    openJournalView: function (grs, kind, path) {
      // журнал газоанализаторов — как формуляр СТГ-1
      if (kind === 'gas') {
        return App.openGasJournalView(grs, path);
      }

      var meta = App.JOURNAL_META[kind] || App.JOURNAL_META.ops;

      var records = (App.getJournalRecords ? App.getJournalRecords(kind) : [])
        .filter(function (r) { return !grs || r.grs === grs; });

      // хронологически
      records.sort(function (a, b) {
        return String(a.date || '').localeCompare(String(b.date || ''));
      });

      var h = '<div class="form-page">' +
        '<div class="form-head">' +
        '<div class="form-org">Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»</div>' +
        '<h1>' + meta.title + '</h1>' +
        '<div class="form-sub">' + esc(meta.sub) + '</div>' +
        '<div class="form-grs">ГРС ' + esc(grs) + '</div>' +
        '<div class="form-year">' + new Date().getFullYear() + ' г.</div>' +
        '</div>';

      // ---- перечень технических средств (из журнала) ----
      h += '<div class="form-section">' +
        '<div class="form-label">Перечень технических средств' +
        '<span id="jvEquipCount" style="color:var(--grey-500);' +
        'font-weight:400"></span></div>' +
        '<div id="jvEquip" class="form-equip">' +
        '<div class="empty" style="font-size:11px">загрузка…</div></div></div>';

      // ---- таблица ТО ----
      var canDel = Auth.isAdmin();

      h += '<div class="form-section">' +
        '<div class="form-label">Учёт технического обслуживания</div>' +
        '<table class="form-table"><thead><tr>' +
        (canDel ? '<th style="width:5%">✓</th>' : '') +
        '<th style="width:5%">№</th>' +
        '<th style="width:14%">Дата</th>' +
        '<th style="width:24%">Вид ТО</th>' +
        '<th style="width:29%">Содержание работ</th>' +
        '<th style="width:23%">Кто провёл</th>' +
        '</tr></thead><tbody>';

      if (records.length) {
        records.forEach(function (r, i) {
          var month = 1;
          var mm = /^(\d{4})-(\d{2})/.exec(String(r.date || ''));
          if (mm) month = parseInt(mm[2], 10);

          var kindText = '';
          if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindFor) {
            var ks = ToPhrase.toKindFor(grs, r.system || meta.system, month);
            if (ks && ks.length) {
              kindText = ks.map(function (k) {
                return (ToPhrase.TO_LABEL && ToPhrase.TO_LABEL[k]) || k;
              }).join(', ');
            }
          }

          h += '<tr>' +
            (canDel
              ? '<td><input type="checkbox" class="jv-chk" data-date="' +
                esc(App.fmtRuDate(r.date)) + '"></td>'
              : '') +
            '<td>' + (i + 1) + '</td>' +
            '<td>' + esc(App.fmtRuDate(r.date)) + '</td>' +
            '<td>' + esc(kindText || '—') + '</td>' +
            '<td>' + esc(r.works || 'Работы выполнены согласно регламенту. ' +
                                     'Замечаний нет') + '</td>' +
            '<td>' + esc(r.who || '') + '</td>' +
            '</tr>';
        });
      } else {
        h += '<tr><td colspan="' + (canDel ? 6 : 5) +
          '" style="text-align:center;color:#888">' +
          'записей о ТО нет</td></tr>';
      }

      h += '</tbody></table></div>' +
        '<div class="form-foot">Сформирован: ' +
        new Date().toLocaleString('ru-RU') + '</div></div>';

      var footer = '<button class="btn btn-ghost" id="jvClose">Закрыть</button>';

      if (Auth.isAdmin() && records.length) {
        footer += '<button class="btn btn-ghost" id="jvDel" ' +
          'style="color:#C00000">Удалить записи</button>';
      }

      if (path) {
        footer += '<button class="btn btn-ghost" id="jvDocx">Скачать DOCX</button>';
      }

      footer += '<button class="btn btn-primary" id="jvPrint">Печать</button>';

      App.openModal({
        title: meta.title.charAt(0) + meta.title.slice(1).toLowerCase() +
               ' — ' + grs,
        body: '<div class="formulary-wrap">' + h + '</div>',
        wide: true,
        footer: footer,
        after: function () {
          document.getElementById('jvClose')
            .addEventListener('click', App.closeModal);

          document.getElementById('jvPrint')
            .addEventListener('click', function () { window.print(); });

          var btn = document.getElementById('jvDocx');
          if (btn) {
            btn.addEventListener('click', function () {
              App.downloadFilledDocx(path);
            });
          }

          // оборудование — из самого журнала
          if (path) {
            App.loadJournalEquipment(path);
          }

          var delBtn = document.getElementById('jvDel');
          if (delBtn) {
            delBtn.addEventListener('click', function () {
              App.deleteJournalRows(grs, kind, path);
            });
          }
        }
      });
    },

    /* '2026-03-15' -> '15.03.2026' */
    fmtRuDate: function (d) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
      if (m) return m[3] + '.' + m[2] + '.' + m[1];
      return String(d || '');
    },

    /* ============================================================
       УДАЛЕНИЕ ЗАПИСЕЙ ИЗ ФОРМУЛЯРА (админ)
       ============================================================ */
    deleteFormularyRows: function (grs, system, path, onDone) {
      var checks = Array.prototype.slice.call(
        document.querySelectorAll('.fm-chk:checked'));

      if (!checks.length) {
        return App.toast('Отметьте записи для удаления', 'error');
      }

      var rows = checks.map(function (c) {
        return {
          id: c.getAttribute('data-id') || '',
          date: c.getAttribute('data-date') || ''
        };
      }).filter(function (x) { return x.date; });

      if (!rows.length) {
        return App.toast('Отметьте записи для удаления', 'error');
      }

      var need = (Store.getPasswords().RemoveNote) || '1234';

      App.openModal({
        title: 'Удалить записи из формуляра',
        body: '<div style="padding:4px 2px">' +
          '<p style="font-size:12.5px;line-height:1.6;margin-bottom:10px">' +
          'Будет удалено записей: <strong>' + rows.length + '</strong>' +
          '<br><span style="color:var(--grey-500);font-size:11.5px">' +
          rows.map(function (r) { return r.date; }).join(', ') +
          '</span></p>' +
          '<label class="fg-label" for="fdPwd">Пароль на снятие замечаний</label>' +
          '<input type="password" id="fdPwd" class="fg-input" ' +
          'autocomplete="off" placeholder="пароль"></div>',
        footer: '<button class="btn btn-ghost" id="fdCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="fdOk" ' +
                'style="background:#C00000">Удалить</button>',
        after: function () {
          var pwd = document.getElementById('fdPwd');
          if (pwd) pwd.focus();

          document.getElementById('fdCancel')
            .addEventListener('click', App.closeModal);

          document.getElementById('fdOk').addEventListener('click', function () {
            if (pwd.value !== need) {
              App.toast('Неверный пароль', 'error');
              pwd.value = '';
              pwd.focus();
              return;
            }

            var btn = document.getElementById('fdOk');
            btn.disabled = true;
            btn.textContent = 'Удаление…';

            var kind = (system === 'СТМ-10') ? 'stm' : 'stg';
            var dates = rows.map(function (r) { return r.date; });

            // 1. DOCX формуляра
            App.sendDeleteRows(grs, kind, dates)
              .then(function (res) {
                // 2. записи ТО
                var chain = Promise.resolve();

                rows.forEach(function (r) {
                  if (!r.id) return;
                  chain = chain.then(function () {
                    return Api.to.remove(r.id).catch(function () {});
                  });
                });

                return chain.then(function () {
                  App.closeModal();

                  if (res && res.ok) {
                    App.toast('Удалено записей: ' + res.removed, 'success');
                  } else {
                    App.toast('Удалено из записей, но файл не изменён',
                              'error');
                  }

                  if (typeof onDone === 'function') onDone();
                });
              })
              .catch(function (e) {
                btn.disabled = false;
                btn.textContent = 'Удалить';
                App.toast('Ошибка: ' + e.message, 'error');
              });
          });
        }
      });
    },

    /* ============================================================
       УДАЛЕНИЕ ЗАПИСЕЙ ИЗ ЖУРНАЛА (админ)
       ============================================================ */
    deleteJournalRows: function (grs, kind, path) {
      var checks = Array.prototype.slice.call(
        document.querySelectorAll('.jv-chk:checked'));

      if (!checks.length) {
        return App.toast('Отметьте записи для удаления', 'error');
      }

      var dates = checks.map(function (c) {
        return c.getAttribute('data-date');
      }).filter(Boolean);

      var need = (Store.getPasswords().RemoveNote) || '1234';

      App.openModal({
        title: 'Удалить записи из журнала',
        body: '<div style="padding:4px 2px">' +
          '<p style="font-size:12.5px;line-height:1.6;margin-bottom:10px">' +
          'Будет удалено записей: <strong>' + dates.length + '</strong>' +
          '<br><span style="color:var(--grey-500);font-size:11.5px">' +
          dates.join(', ') + '</span></p>' +
          '<label class="fg-label" for="jvPwd">Пароль на снятие замечаний</label>' +
          '<input type="password" id="jvPwd" class="fg-input" ' +
          'autocomplete="off" placeholder="пароль"></div>',
        footer: '<button class="btn btn-ghost" id="jvCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="jvOk" ' +
                'style="background:#C00000">Удалить</button>',
        after: function () {
          var pwd = document.getElementById('jvPwd');
          if (pwd) pwd.focus();

          document.getElementById('jvCancel')
            .addEventListener('click', App.closeModal);

          document.getElementById('jvOk').addEventListener('click', function () {
            if (pwd.value !== need) {
              App.toast('Неверный пароль', 'error');
              pwd.value = '';
              pwd.focus();
              return;
            }

            var btn = document.getElementById('jvOk');
            btn.disabled = true;
            btn.textContent = 'Удаление…';

            App.sendDeleteRows(grs, kind, dates)
              .then(function (res) {
                App.closeModal();

                if (res && res.ok) {
                  App.toast('Удалено записей: ' + res.removed, 'success');
                } else {
                  App.toast('Не удалось удалить', 'error');
                }

                // убираем из локальных записей ТО
                App.removeJournalRecords(kind, grs, dates);

                // обновляем просмотр
                setTimeout(function () {
                  if (typeof App.openJournalView === 'function') {
                    App.openJournalView(grs, kind, path);
                  }
                }, 400);
              })
              .catch(function (e) {
                btn.disabled = false;
                btn.textContent = 'Удалить';
                App.toast('Ошибка: ' + e.message, 'error');
              });
          });
        }
      });
    },

    /* запрос на удаление строк в DOCX */
    sendDeleteRows: function (grs, kind, dates) {
      return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/delete-journal-row', true);
        xhr.setRequestHeader('Content-Type', 'application/json');

        xhr.onload = function () {
          try { resolve(JSON.parse(xhr.responseText)); }
          catch (e) { reject(new Error('неверный ответ')); }
        };

        xhr.onerror = function () { reject(new Error('сервер недоступен')); };

        xhr.send(JSON.stringify({
          grs: grs,
          kind: kind,
          dates: dates
        }));
      });
    },

    /* убрать записи из localStorage по датам */
    removeJournalRecords: function (kind, grs, dates) {
      var key = 'grs_journal_' + kind;
      var list = [];

      try {
        list = JSON.parse(localStorage.getItem(key) || '[]');
      } catch (e) { list = []; }

      var norm = dates.map(function (d) { return String(d); });

      list = list.filter(function (r) {
        if (r.grs !== grs) return true;
        return norm.indexOf(App.fmtRuDate(r.date)) < 0;
      });

      try {
        localStorage.setItem(key, JSON.stringify(list));
      } catch (e) {}
    },

    /* ============================================================
       ТАБЛИЦА 8.1 — из журнала (DOCX)
       ============================================================ */
    loadStmPeriodic: function (path) {
      var box = document.getElementById('fmPeriodic');
      if (!box) return;

      if (typeof docxPreview === 'undefined' || !docxPreview.renderAsync) {
        box.innerHTML = '<div class="empty" style="font-size:11px">' +
          'модуль чтения DOCX не загружен</div>';
        return;
      }

      fetch(path, { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('файл не найден');
          return r.blob();
        })
        .then(function (blob) {
          var holder = document.createElement('div');
          holder.style.cssText =
            'position:fixed;left:-10000px;top:0;width:794px;';
          document.body.appendChild(holder);

          return docxPreview.renderAsync(blob, holder, null, {
            className: 'docx', inWrapper: true, breakPages: false,
            ignoreWidth: true, ignoreHeight: true, useBase64URL: true
          }).then(function () {
            var rows = App.parsePeriodic(holder);
            document.body.removeChild(holder);
            App.renderPeriodic(rows);
          }).catch(function () {
            try { document.body.removeChild(holder); } catch (e) {}
            box.innerHTML = '<div class="empty" style="font-size:11px">' +
              'не удалось прочитать таблицу 8.1</div>';
          });
        })
        .catch(function (e) {
          box.innerHTML = '<div class="empty" style="font-size:11px">' +
            esc(e.message) + '</div>';
        });
    },

    /* вытаскивает строки 8.1 из таблиц журнала */
    parsePeriodic: function (root) {
      var out = [];

      Array.prototype.slice.call(root.querySelectorAll('table'))
        .forEach(function (t) {
          var trs = Array.prototype.slice.call(t.querySelectorAll('tr'));
          if (trs.length < 6) return;

          var head = (trs[0].textContent || '').toLowerCase();
          if (head.indexOf('проверяемая характеристика') < 0) return;

          function cells(ri) {
            var r = trs[ri];
            if (!r) return [];
            return Array.prototype.slice.call(r.querySelectorAll('td'))
              .map(function (c) {
                return (c.textContent || '').replace(/\s+/g, ' ').trim();
              });
          }

          var r2 = cells(2);
          var r4 = cells(4);
          var r5 = cells(5);

          // индексы ячеек с датами (после «номи-нальная» и «откло-нение»)
          var dateIdx = [];
          for (var i = 0; i < r2.length; i++) {
            if (/\d{2}\.\d{2}\.\d{4}/.test(r2[i])) dateIdx.push(i);
          }

          if (!dateIdx.length) return;

          dateIdx.forEach(function (di, k) {
            var date = r2[di];

            // значения: первая дата -> 3,4; вторая -> 5,6; третья -> 7,8
            var vi = 3 + k * 2;
            var f1 = r4[vi] || '';
            var w1 = r4[vi + 1] || '';
            var f2 = r5[vi] || '';
            var w2 = r5[vi + 1] || '';

            if (!f1 && !f2) return;

            out.push({
              date: date,
              values: [
                { name: r4[0] || 'Пределы допускаемой погрешности, % НКПР',
                  norm: r4[1] || '±5', fact: f1, who: w1 },
                { name: r5[0] || 'Время срабатывания сигнализации, с',
                  norm: r5[1] || '15', fact: f2, who: w2 }
              ]
            });
          });
        });

      return out;
    },

    renderPeriodic: function (rows) {
      var box = document.getElementById('fmPeriodic');
      if (!box) return;

      if (!rows.length) {
        box.innerHTML = '<div class="empty" style="font-size:11px">' +
          'замеров в журнале нет</div>';
        return;
      }

      var h = '<div class="table-wrap"><table class="form-table">' +
        '<thead><tr>' +
        '<th style="width:8%">Дата</th>' +
        '<th style="width:42%">Проверяемая характеристика</th>' +
        '<th style="width:12%">Номинал</th>' +
        '<th style="width:14%">Факт</th>' +
        '<th style="width:24%">Замерил</th>' +
        '</tr></thead><tbody>';

      rows.forEach(function (r) {
        r.values.forEach(function (v, i) {
          h += '<tr>' +
            (i === 0
              ? '<td rowspan="' + r.values.length + '">' + esc(r.date) + '</td>'
              : '') +
            '<td>' + esc(v.name) + '</td>' +
            '<td>' + esc(v.norm) + '</td>' +
            '<td><strong>' + esc(v.fact || '—') + '</strong></td>' +
            '<td>' + esc(v.who || '—') + '</td>' +
            '</tr>';
        });
      });

      h += '</tbody></table></div>';
      box.innerHTML = h;
    },

    /* ============================================================
       ПЕРЕЧЕНЬ ТЕХНИЧЕСКИХ СРЕДСТВ ИЗ ЖУРНАЛА
       ============================================================ */
    loadJournalEquipment: function (path) {
      var box = document.getElementById('jvEquip');
      if (!box) return;

      if (typeof docxPreview === 'undefined' || !docxPreview.renderAsync) {
        box.innerHTML = '<div class="empty" style="font-size:11px">' +
          'модуль чтения DOCX не загружен</div>';
        return;
      }

      fetch(path, { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('файл не найден');
          return r.blob();
        })
        .then(function (blob) {
          // рендерим в скрытый контейнер и вытаскиваем таблицу техсредств
          var holder = document.createElement('div');
          holder.style.cssText =
            'position:fixed;left:-10000px;top:0;width:794px;';
          document.body.appendChild(holder);

          return docxPreview.renderAsync(blob, holder, null, {
            className: 'docx', inWrapper: true, breakPages: false,
            ignoreWidth: true, ignoreHeight: true, useBase64URL: true
          }).then(function () {
            var items = App.parseEquipment(holder);
            document.body.removeChild(holder);
            App.renderEquipment(items);
          }).catch(function () {
            try { document.body.removeChild(holder); } catch (e) {}
            box.innerHTML = '<div class="empty" style="font-size:11px">' +
              'не удалось прочитать перечень</div>';
          });
        })
        .catch(function (e) {
          box.innerHTML = '<div class="empty" style="font-size:11px">' +
            esc(e.message) + '</div>';
        });
    },

    /* вытаскивает перечень техсредств из таблиц журнала.
       Метка «Перечень технических средств» стоит один раз,
       значения идут в соседней колонке до следующего пункта. */
    parseEquipment: function (root) {
      var out = [];
      var tables = root.querySelectorAll('table');

      Array.prototype.slice.call(tables).forEach(function (t) {
        var trs = Array.prototype.slice.call(t.querySelectorAll('tr'));

        // ищем строку с меткой и её колонку
        var labelRow = -1;
        var labelCol = -1;

        for (var i = 0; i < trs.length; i++) {
          var cells = Array.prototype.slice.call(trs[i].querySelectorAll('td'))
            .map(function (c) {
              return (c.textContent || '').replace(/\s+/g, ' ').trim();
            });

          for (var j = 0; j < cells.length; j++) {
            if (/перечень\s+технических\s+средств/i.test(cells[j])) {
              labelRow = i;
              labelCol = j;
              break;
            }
          }
          if (labelRow >= 0) break;
        }

        if (labelRow < 0) return;

        var valCol = labelCol + 1;

        // номер пункта (чтобы понять, где перечень заканчивается)
        var firstCells = Array.prototype.slice.call(
          trs[labelRow].querySelectorAll('td'));
        var itemNo = parseInt((firstCells[0] || {}).textContent || '', 10);

        for (var k = labelRow; k < trs.length; k++) {
          var tds = Array.prototype.slice.call(trs[k].querySelectorAll('td'));

          // новый пункт — перечень закончился
          if (k > labelRow && !isNaN(itemNo)) {
            var n = parseInt((tds[0] || {}).textContent || '', 10);
            if (!isNaN(n) && n !== itemNo) break;
          }

          var cur = (tds[valCol] || {}).textContent || '';
          cur = cur.replace(/\s+/g, ' ').trim();

          if (!cur) continue;
          if (/перечень\s+технических\s+средств/i.test(cur)) continue;

          cur.split(/;/).forEach(function (part) {
            var v = part.replace(/\s+/g, ' ').trim()
                        .replace(/^[,;.\s]+|[;.\s]+$/g, '');
            if (v.length > 2 && out.indexOf(v) < 0) out.push(v);
          });
        }
      });

      return out;
    },

    renderEquipment: function (items) {
      var box = document.getElementById('jvEquip');
      if (!box) return;

      var cnt = document.getElementById('jvEquipCount');
      if (cnt) {
        cnt.textContent = items.length
          ? ' — ' + items.length + ' ед.'
          : '';
      }

      if (!items.length) {
        box.innerHTML = '<div class="empty" style="font-size:11px">' +
          'перечень не указан в журнале</div>';
        return;
      }

      var h = '<table class="form-table"><thead><tr>' +
        '<th style="width:8%">№</th>' +
        '<th style="width:92%">Наименование</th>' +
        '</tr></thead><tbody>';

      items.forEach(function (t, i) {
        h += '<tr><td>' + (i + 1) + '</td><td>' + esc(t) + '</td></tr>';
      });

      h += '</tbody></table>';
      box.innerHTML = h;
    },

    /* ============================================================
       ПРОСМОТР ДОКУМЕНТА — как PDF, без редактирования
       ============================================================ */
    previewDoc: function (url, title) {
      if (!url) return App.toast('Файл не найден', 'error');

      var low = String(url).toLowerCase();
      var body = '';

      var isXls = /\.(xlsx|xls|ods)$/i.test(low);

      if (low.indexOf('.pdf') >= 0) {
        body = '<div class="fj-wrap"><iframe src="' + esc(url) +
          '" style="width:100%;height:74vh;border:0;background:#fff"></iframe></div>';
      } else if (low.indexOf('.docx') >= 0) {
        body = '<div class="fj-wrap"><div id="pvBody" class="fj-body">' +
          '<div class="empty">Загрузка…</div></div></div>';
      } else if (isXls && App.isLocalServer()) {
        // Excel -> PDF на сервере (вид как в оригинале)
        body = '<div class="fj-wrap"><iframe src="/api/to-pdf?path=' +
          encodeURIComponent(url) + '" ' +
          'style="width:100%;height:74vh;border:0;background:#fff"></iframe></div>';
      } else if (isXls) {
        body = '<div style="padding:20px;text-align:center">' +
          '<p style="font-size:13px;color:var(--grey-600);line-height:1.6">' +
          'Просмотр Excel как PDF доступен на локальном сайте.<br>' +
          'Скачайте файл, чтобы открыть его в программе.</p>' +
          '<a class="btn btn-primary" href="' + esc(url) + '" download>Скачать</a>' +
          '</div>';
      } else {
        body = '<div style="padding:20px;text-align:center">' +
          '<p style="font-size:13px;color:var(--grey-600);line-height:1.6">' +
          'Этот формат нельзя показать как PDF в браузере.<br>' +
          'Скачайте файл, чтобы открыть его в программе.</p>' +
          '<a class="btn btn-primary" href="' + esc(url) + '" download>Скачать</a>' +
          '</div>';
      }

      App.openModal({
        title: title || 'Просмотр',
        body: body,
        wide: true,
        extraWide: true,
        footer: '<button class="btn btn-primary" id="pvClose">Закрыть</button>',
        after: function () {
          document.getElementById('pvClose')
            .addEventListener('click', App.closeModal);

          if (low.indexOf('.docx') >= 0) {
            App.renderPreviewDocx(url);
          }
        }
      });
    },

    renderPreviewDocx: function (url) {
      var box = document.getElementById('pvBody');
      if (!box) return;

      if (typeof DocxRender === 'undefined' || !DocxRender.isReady()) {
        box.innerHTML = '<div class="empty">Модуль просмотра не загружен</div>';
        return;
      }

      fetch(url, { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('файл не найден');
          return r.blob();
        })
        .then(function (blob) {
          box.innerHTML = '';
          var page = document.createElement('div');
          page.className = 'fj-page';
          box.appendChild(page);
          return DocxRender.render(blob, page, { scale: 1 });
        })
        .catch(function (e) {
          box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    },

    /* ============================================================
       ВНЕСТИ ИЗМЕНЕНИЯ — открыть оригинал из папки
       ============================================================ */
    editDoc: function (url, title) {
      if (!url) return App.toast('Файл не найден', 'error');

      // на локальном сервере открываем в Word/Excel
      if (App.isLocalServer()) {
        return new Promise(function (resolve) {
          var xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/open-file', true);
          xhr.setRequestHeader('Content-Type', 'application/json');

          xhr.onload = function () {
            try {
              var res = JSON.parse(xhr.responseText);
              if (res && res.ok) {
                App.toast('Открыт: ' + res.file, 'success');
              } else {
                App.toast('Не удалось открыть — скачиваю', 'error');
                App.downloadFilledDocx(url);
              }
            } catch (e) {
              App.downloadFilledDocx(url);
            }
            resolve();
          };

          xhr.onerror = function () {
            App.downloadFilledDocx(url);
            resolve();
          };

          xhr.send(JSON.stringify({ path: url }));
        });
      }

      // в интернете и приложении — скачиваем оригинал
      App.downloadFilledDocx(url);
    },

    /* ---------- скачать фактический DOCX из «Создано из сайта» ---------- */
    downloadFilledDocx: function (path) {
      var name = String(path || '').split('/').pop();

      if (!path) {
        return App.toast('Файл не найден', 'error');
      }

      fetch(path, { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('файл не найден');
          return r.blob();
        })
        .then(function (blob) {
          if (typeof ActPDF !== 'undefined' && ActPDF.save) {
            ActPDF.save(blob, name);
          } else {
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
          }
          App.toast('Скачиваю ' + name, 'success');
        })
        .catch(function (e) {
          App.toast('Не удалось скачать: ' + e.message, 'error');
        });
    },

    /* ============================================================
       ЗАПОЛНЕННЫЙ ЖУРНАЛ ИЗ «СОЗДАНО ИЗ САЙТА»
       ============================================================ */
    openFilledJournal: function (grs, kind, system, path, files) {
      var KIND_NAMES = {
        ops: 'Журнал ОПС',
        itso: 'Журнал ИТСО',
        ppz: 'Журнал ППЗ',
        stm: 'Формуляр СТМ-10',
        gas: 'Журнал газоанализаторов'
      };

      var title = KIND_NAMES[kind] || 'Журнал';

      if (kind === 'form' && system) {
        title = 'Формуляр ' + system;
      }

      // несколько файлов (несколько приборов) — показываем все
      if (files && files.length) {
        var rows = files.map(function (f) {
          return {
            grs: grs,
            kind: kind,
            file: String(f.path).split('/').pop(),
            path: f.path,
            serial: f.serial || ''
          };
        });
        return App.renderFilledJournal(grs, title, rows, system);
      }

      // путь уже известен из journals.json
      if (path) {
        return App.renderFilledJournal(grs, title, [{
          grs: grs, kind: kind, file: path.split('/').pop(), path: path
        }], system);
      }

      // иначе ищем в индексе
      fetch('generated_journals.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; })
        .then(function (list) {
          var rows = (list || []).filter(function (x) {
            if (x.grs !== grs) return false;
            if (kind === 'form') {
              // формуляр — только по своей системе
              if (x.kind !== 'stm') return false;
              if (!system) return false;
              var sys = String(system).split('/')[0].trim();
              return String(x.file).indexOf(sys) >= 0 ||
                     String(x.file).indexOf(String(system)) >= 0;
            }
            return x.kind === kind;
          });

          if (!rows.length) {
            return App.toast('Заполненный документ не найден', 'error');
          }

          // если несколько (СТМ-10) — показываем все
          App.renderFilledJournal(grs, title, rows, system);
        });
    },

    renderFilledJournal: function (grs, title, rows, system) {
      var body = '<div class="fj-wrap"><div class="fj-head">' +
        '<div class="fj-title">' + esc(title) + '</div>' +
        '<div class="fj-grs">' + esc(grs) + '</div>' +
        (rows.length > 1
          ? '<div class="fj-hint">Файлов: ' + rows.length + '</div>'
          : '') +
        '</div><div id="fjBody" class="fj-body">' +
        '<div class="empty">Загрузка…</div></div></div>';

      App.openModal({
        title: title + ' — ' + grs,
        body: body,
        wide: true,
        extraWide: true,
        footer: '<button class="btn btn-ghost" id="fjClose">Закрыть</button>' +
                '<button class="btn btn-ghost" id="fjDocx">' +
                'Скачать DOCX</button>' +
                '<button class="btn btn-primary" id="fjPrint">Печать</button>',
        after: function () {
          document.getElementById('fjClose')
            .addEventListener('click', App.closeModal);

          document.getElementById('fjPrint').addEventListener('click', function () {
            App.printFilled(rows);
          });

          // скачать DOCX (только админ)
          var docxBtn = document.getElementById('fjDocx');
          if (docxBtn) {
            docxBtn.addEventListener('click', function () {
              App.downloadFilledDocx(rows[0].path);
            });
          }

          // рендерим документы
          App.renderFilledDocs(rows);
        }
      });
    },

    /* печать заполненного журнала с учётом ориентации */
    printFilled: function (rows) {
      var body = document.getElementById('fjBody');
      var land = false;

      if (typeof DocxRender !== 'undefined' && DocxRender.isLandscape) {
        land = DocxRender.isLandscape(body);
      }

      // @page для печати
      var old = document.getElementById('printOrientation');
      if (old) old.remove();

      var st = document.createElement('style');
      st.id = 'printOrientation';
      st.textContent = land
        ? '@page { size: A4 landscape; margin: 6mm; }'
        : '@page { size: A4 portrait; margin: 6mm; }';

      document.head.appendChild(st);

      window.print();

      // через минуту возвращаем портрет
      setTimeout(function () {
        var x = document.getElementById('printOrientation');
        if (x) x.remove();
      }, 60000);
    },

    /* рендер DOCX как PDF-страниц */
    renderFilledDocs: function (rows) {
      var box = document.getElementById('fjBody');
      if (!box) return;

      if (typeof DocxRender === 'undefined' || !DocxRender.isReady()) {
        box.innerHTML = '<div class="empty">Модуль просмотра не загружен</div>';
        return;
      }

      box.innerHTML = '';

      var chain = Promise.resolve();

      rows.forEach(function (r) {
        chain = chain.then(function () {
          return fetch(r.path, { cache: 'no-cache' })
            .then(function (resp) {
              if (!resp.ok) throw new Error('файл не найден');
              return resp.blob();
            })
            .then(function (blob) {
              var page = document.createElement('div');
              page.className = 'fj-page';
              box.appendChild(page);

              var label = document.createElement('div');
              label.className = 'fj-label';
              label.textContent = r.file;
              box.appendChild(label);

              return DocxRender.render(blob, page, { scale: 1 });
            });
        }).catch(function (e) {
          var err = document.createElement('div');
          err.className = 'empty';
          err.textContent = r.file + ': ' + e.message;
          box.appendChild(err);
        });
      });

      return chain;
    },

    /* PDF из заполненных журналов */
    filledJournalPdf: function (rows) {
      var btn = document.getElementById('fjPdf');
      if (btn) { btn.disabled = true; btn.textContent = 'Готовлю…'; }

      var docs = [];
      var chain = Promise.resolve();

      rows.forEach(function (r) {
        chain = chain.then(function () {
          return fetch(r.path, { cache: 'no-cache' })
            .then(function (resp) { return resp.blob(); })
            .then(function (blob) {
              docs.push({ blob: blob, name: r.file, type: 'docx' });
            })
            .catch(function () {});
        });
      });

      chain.then(function () {
        if (!docs.length) {
          if (btn) { btn.disabled = false; btn.textContent = 'Скачать PDF'; }
          return App.toast('Не удалось загрузить файлы', 'error');
        }

        if (typeof ActPDF === 'undefined' || !ActPDF.buildFromDocs) {
          if (btn) { btn.disabled = false; btn.textContent = 'Скачать PDF'; }
          return App.toast('Модуль PDF не загружен', 'error');
        }

        return ActPDF.buildFromDocs(docs, { scale: 2 })
          .then(function (pdf) {
            var name = rows[0].file.replace(/\.docx$/i, '.pdf');
            ActPDF.save(pdf, name);
            if (btn) { btn.disabled = false; btn.textContent = 'Скачать PDF'; }
            App.toast('PDF готов: ' + name, 'success');
          })
          .catch(function (e) {
            if (btn) { btn.disabled = false; btn.textContent = 'Скачать PDF'; }
            App.toast('Ошибка: ' + e.message, 'error');
          });
      });
    },

    /* ---------- DOCX формуляра ---------- */
    downloadFormulary: function (grs, system, devices, records) {
      if (typeof docx === 'undefined') {
        return App.toast('Библиотека для Word не загружена', 'error');
      }

      var D = docx;
      var isStm = system === 'СТМ-10';
      var serials = devices.map(function (d) { return d.serial; }).filter(Boolean);

      var children = [];

      function para(text, opts) {
        opts = opts || {};
        return new D.Paragraph({
          alignment: opts.center ? D.AlignmentType.CENTER : undefined,
          spacing: { after: opts.after || 120 },
          children: [new D.TextRun({
            text: String(text || ''),
            size: opts.size || 22,
            bold: !!opts.bold,
            color: opts.color || undefined
          })]
        });
      }

      children.push(para('Березанское ЛПУМГ · ООО «Газпром трансгаз Краснодар»',
        { center: true, size: 18, color: '555555' }));
      children.push(para(isStm ? 'ФОРМУЛЯР' : 'ЖУРНАЛ',
        { center: true, size: 32, bold: true, color: '004C97' }));
      children.push(para(isStm
        ? 'Системы сигнализации загазованности на базе СТМ-10'
        : 'учёта и проверки газоанализаторов (газоиндикаторов)',
        { center: true, size: 22 }));
      children.push(para('ГРС ' + grs, { center: true, size: 26, bold: true }));
      children.push(para(String(new Date().getFullYear()) + ' г.',
        { center: true, size: 22, after: 300 }));

      // состав
      children.push(para('Состав системы', { bold: true, size: 24, after: 120 }));

      var rows = [new D.TableRow({
        tableHeader: true,
        children: [
          new D.TableCell({ children: [p('№', true)] }),
          new D.TableCell({ children: [p('Наименование', true)] }),
          new D.TableCell({ children: [p('Тип', true)] }),
          new D.TableCell({ children: [p('Зав. №', true)] }),
          new D.TableCell({ children: [p('Госреестр', true)] })
        ]
      })];

      if (devices.length) {
        devices.forEach(function (d, i) {
          rows.push(new D.TableRow({
            children: [
              new D.TableCell({ children: [p(String(i + 1))] }),
              new D.TableCell({ children: [p(d.name || '')] }),
              new D.TableCell({ children: [p(d.type || '')] }),
              new D.TableCell({ children: [p(d.serial || '')] }),
              new D.TableCell({ children: [p(d.gosreestr || '')] })
            ]
          }));
        });
      } else {
        rows.push(new D.TableRow({
          children: [new D.TableCell({
            columnSpan: 5,
            children: [p('приборы не найдены в реестре')]
          })]
        }));
      }

      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        rows: rows
      }));

      children.push(para('Заводские номера: ' +
        (serials.length ? serials.join(', ') : '—'),
        { size: 22, after: 300 }));

      // ТО
      children.push(para(isStm ? 'Таблица 7.1. Учёт технического обслуживания'
                               : 'Учёт проверок',
        { bold: true, size: 24, after: 120 }));

      var toRows = [new D.TableRow({
        tableHeader: true,
        children: [
          new D.TableCell({ children: [p('№', true)] }),
          new D.TableCell({ children: [p('Дата', true)] }),
          new D.TableCell({ children: [p('Вид ТО', true)] }),
          new D.TableCell({ children: [p('Результат', true)] }),
          new D.TableCell({ children: [p('Кто провёл', true)] })
        ]
      })];

      if (records.length) {
        records.forEach(function (r, i) {
          var kind = '';
          var m = /согласно\s+(ТО\d)/i.exec(String(r.note || ''));
          if (m) kind = m[1];
          else if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindByKey) {
            var mo = 1;
            var mm = /^(\d{4})-(\d{2})/.exec(String(r.date));
            if (mm) mo = parseInt(mm[2], 10);
            var pprKey = (typeof Acts !== 'undefined' && Acts.SYSTEM_IN_PPR[system])
              ? Acts.SYSTEM_IN_PPR[system] : system;
            var k = ToPhrase.toKindByKey(grs, pprKey, mo);
            if (k) kind = k;
          }

          toRows.push(new D.TableRow({
            children: [
              new D.TableCell({ children: [p(String(i + 1))] }),
              new D.TableCell({ children: [p(Formulary.fmtDate(r.date))] }),
              new D.TableCell({ children: [p(kind && ToPhrase.TO_LABEL[kind]
                ? ToPhrase.TO_LABEL[kind] : (kind || '—'))] }),
              new D.TableCell({ children: [p('замечаний нет, система в работе')] }),
              new D.TableCell({ children: [p(r.who || '')] })
            ]
          }));
        });
      } else {
        toRows.push(new D.TableRow({
          children: [new D.TableCell({
            columnSpan: 5,
            children: [p('записей о ТО нет')]
          })]
        }));
      }

      children.push(new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        rows: toRows
      }));

      // 8.1 для СТМ
      if (isStm) {
        children.push(para('Таблица 8.1. Периодический контроль',
          { bold: true, size: 24, after: 120 }));

        var lastWho = records.length ? (records[records.length - 1].who || '') : '';

        var mRows = [new D.TableRow({
          tableHeader: true,
          children: [
            new D.TableCell({ children: [p('Проверяемая характеристика', true)] }),
            new D.TableCell({ children: [p('Номинал', true)] }),
            new D.TableCell({ children: [p('Отклонение', true)] }),
            new D.TableCell({ children: [p('Факт', true)] }),
            new D.TableCell({ children: [p('Замерил', true)] })
          ]
        })];

        [
          ['Пределы допускаемого значения основной абсолютной погрешности, % НКПР', '±5', '5%'],
          ['Время срабатывания сигнализации, с, не более', '15', 'менее 15 сек']
        ].forEach(function (m) {
          mRows.push(new D.TableRow({
            children: [
              new D.TableCell({ children: [p(m[0])] }),
              new D.TableCell({ children: [p(m[1])] }),
              new D.TableCell({ children: [p('—')] }),
              new D.TableCell({ children: [p(m[2])] }),
              new D.TableCell({ children: [p(lastWho)] })
            ]
          }));
        });

        children.push(new D.Table({
          width: { size: 100, type: D.WidthType.PERCENTAGE },
          rows: mRows
        }));
      }

      children.push(para('Сформирован: ' + new Date().toLocaleString('ru-RU'),
        { size: 18, color: '777777', after: 0 }));

      var doc = new D.Document({
        sections: [{
          properties: { page: { margin: { top: 1000, right: 900, bottom: 900, left: 1200 } } },
          children: children
        }]
      });

      var fname = (system + ' ' + grs + ' ' + serials.join(', '))
        .replace(/[<>:"/\\|?*]/g, '') + '.docx';

      docx.Packer.toBlob(doc).then(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
        App.toast('Формуляр сохранён', 'success');
      });

      function p(text, bold) {
        return new D.Paragraph({
          children: [new D.TextRun({ text: String(text || ''), size: 18, bold: !!bold })]
        });
      }
    },

    /* ============================================================
       ОЧИСТКА КЭША САЙТА
       ============================================================ */
    clearSiteCache: function () {
      var tasks = [];

      // Service Worker кэши
      if (window.caches) {
        tasks.push(
          caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) {
              return caches.delete(k);
            }));
          }).catch(function () {})
        );
      }

      // отписка от SW
      if ('serviceWorker' in navigator) {
        tasks.push(
          navigator.serviceWorker.getRegistrations()
            .then(function (regs) {
              return Promise.all(regs.map(function (r) { return r.unregister(); }));
            })
            .catch(function () {})
        );
      }

      // кэш данных, но не настройки
      try {
        var keys = Object.keys(localStorage);
        keys.forEach(function (k) {
          if (k.indexOf('grs_data_cache') === 0 ||
              k.indexOf('grs_remote_snap') === 0 ||
              k.indexOf('grs_sw_reloaded') === 0) {
            localStorage.removeItem(k);
          }
        });
      } catch (e) {}

      return Promise.all(tasks);
    },

    /* ============================================================
       КОММЕНТАРИИ (МЕСТО УСТАНОВКИ) ИЗ БАЗЫ
       ============================================================ */
    siComments: null,
    siCommentsPromise: null,

    loadSiComments: function () {
      if (App.siComments) return Promise.resolve(App.siComments);
      if (App.siCommentsPromise) return App.siCommentsPromise;

      App.siCommentsPromise = fetch('si_comments.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (data) {
          App.siComments = data || {};
          return App.siComments;
        })
        .catch(function () {
          App.siComments = {};
          return App.siComments;
        });

      return App.siCommentsPromise;
    },

    /* место установки прибора по заводскому номеру */
    siCommentOf: function (serial, name) {
      var d = App.siComments;
      if (!d) return null;

      var s = String(serial || '').trim();
      if (s && d[s]) return d[s];

      // по имени, если серийника нет
      if (name) {
        var key = name + '|';
        for (var k in d) {
          if (k.indexOf(name) === 0) return d[k];
        }
      }
      return null;
    },

    /* ============================================================
       АВТОЗАПИСЬ В ЖУРНАЛЫ И ФОРМУЛЯРЫ
       ============================================================ */

    /* какие журналы ведём для системы */
    journalsFor: function (system) {
      var s = String(system || '').toLowerCase();
      var out = [];

      // формуляры газоаналитики
      if (s.indexOf('стм') >= 0 || s.indexOf('стг') >= 0 ||
          s.indexOf('огс') >= 0 || s.indexOf('соу') >= 0 ||
          s.indexOf('сгг') >= 0 || s.indexOf('сгоэс') >= 0) {
        out.push({ kind: 'formulary', title: 'формуляр' });
      }

      // пожарная сигнализация — ОПС + ППЗ
      if (s.indexOf('пожар') >= 0 || s.indexOf('охран') >= 0 ||
          s.indexOf('опс') >= 0) {
        out.push({ kind: 'ops', title: 'Журнал ОПС' });
        out.push({ kind: 'ppz', title: 'Журнал эксплуатации систем ППЗ' });
      }

      // ИТСО
      if (s.indexOf('итсо') >= 0 || s.indexOf('охран') >= 0) {
        out.push({ kind: 'itso', title: 'Журнал ИТСО' });
      }

      return out;
    },

    /* записывает ТО в журналы; возвращает число записей */
    writeToJournals: function (grs, systems, date, who, oper) {
      var total = 0;

      systems.forEach(function (system) {
        var kinds = App.journalsFor(system);
        if (!kinds.length) return;

        kinds.forEach(function (k) {
          if (k.kind === 'formulary') {
            // формуляр читает записи автоматически — ничего писать не нужно
            total++;
            return;
          }

          // для журналов ОПС/ИТСО/ППЗ — запись в localStorage
          try {
            var key = 'grs_journal_' + k.kind;
            var raw = localStorage.getItem(key);
            var list = raw ? JSON.parse(raw) : [];

            var rec = {
              id: 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
              grs: grs,
              system: system,
              date: date,
              who: who,
              operator: oper,
              kind: k.kind,
              title: k.title,
              works: App.defaultWorks(system),
              conclusion: 'Система работоспособна',
              created: new Date().toISOString()
            };

            // ППЗ — две таблицы: АСПС и СОУЭ
            if (k.kind === 'ppz') {
              var ppzWho = App.ppzPerson();
              rec.ppzWho = ppzWho;
              rec.rows = [
                {
                  install: 'Система АСПС',
                  works: 'Работы выполнены согласно регламента',
                  result: 'Замечаний нет',
                  who: ppzWho
                },
                {
                  install: 'Система СОУЭ',
                  works: 'Работы выполнены согласно регламента',
                  result: 'Замечаний нет',
                  who: ppzWho
                }
              ];
            }

            list.unshift(rec);
            localStorage.setItem(key, JSON.stringify(list));
            total++;
          } catch (e) {}
        });
      });

      return total;
    },

    /* сохранить доп.данные ТО локально */
    saveToExtra: function (grs, systems, date) {
      var map = {};
      try {
        var raw = localStorage.getItem('grs_to_extra');
        map = raw ? JSON.parse(raw) : {};
      } catch (e) { map = {}; }

      var month = 1;
      var m = /^(\\d{4})-(\\d{2})/.exec(String(date));
      if (m) month = parseInt(m[2], 10);

      systems.forEach(function (system) {
        var key = [grs, system, date].join('|');
        var kind = '';
        if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindFor) {
          var ks = ToPhrase.toKindFor(grs, system, month);
          if (ks && ks.length) kind = ks.join(', ');
        }
        map[key] = {
          toKind: kind,
          works: App.defaultWorks(system),
          conclusion: 'Система работоспособна'
        };
      });

      try {
        localStorage.setItem('grs_to_extra', JSON.stringify(map));
      } catch (e) {}
    },

    /* содержание работ по системе */
    defaultWorks: function (system) {
      var s = String(system || '').toLowerCase();
      if (s.indexOf('стм') >= 0 || s.indexOf('стг') >= 0 ||
          s.indexOf('огс') >= 0 || s.indexOf('соу') >= 0 ||
          s.indexOf('сгг') >= 0 || s.indexOf('сгоэс') >= 0) {
        return 'Внешний осмотр, проверка работоспособности, ' +
               'контроль срабатывания сигнализации';
      }
      if (s.indexOf('пожар') >= 0 || s.indexOf('итсо') >= 0) {
        return 'Проверка работоспособности шлейфов, ' +
               'контроль срабатывания извещателей';
      }
      return 'Проверка работоспособности системы автоматизации';
    },

    /* кто проводит ТО ППЗ (Мухин / Манюшко) */
    _ppzWho: '',

    ppzPerson: function () {
      // выбранный в форме ТО
      if (App._ppzWho) return App._ppzWho;
      if (typeof ActPeople === 'undefined') return '';
      var m = ActPeople.main('ppz');
      if (!m) return '';
      return [m.pos, m.fio].filter(Boolean).join(' ');
    },

    /* ============================================================
       ЗАПИСЬ В DOCX-ЖУРНАЛЫ ПРИ ТО
       ============================================================ */
    fillJournalsDocs: function (grs, systems, date, who, oper, ppzWho) {
      // только на локальном сервере (там файлы)
      if (!App.isLocalServer()) {
        return Promise.resolve({ written: [] });
      }

      var chain = Promise.resolve();
      var written = [];

      systems.forEach(function (system) {
        chain = chain.then(function () {
          return new Promise(function (resolve) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '/api/fill-journal', true);
            xhr.setRequestHeader('Content-Type', 'application/json');

            xhr.onload = function () {
              try {
                var res = JSON.parse(xhr.responseText);
                if (res && res.ok && res.written) {
                  res.written.forEach(function (n) {
                    if (written.indexOf(n) < 0) written.push(n);
                  });
                }
              } catch (e) {}
              resolve();
            };

            xhr.onerror = function () { resolve(); };

            xhr.send(JSON.stringify({
              grs: grs,
              system: system,
              date: date,
              kinds: App.toKindsOf(grs, system, date),
              who: who,
              operator: oper,
              whoPpz: ppzWho || ''
            }));
          });
        });
      });

      return chain.then(function () {
        return { written: written };
      });
    },

    /* виды ТО для системы по дате */
    toKindsOf: function (grs, system, date) {
      if (typeof ToPhrase === 'undefined' || !ToPhrase.toKindFor) return [];

      var month = 1;
      var m = /^(\d{4})-(\d{2})/.exec(String(date || ''));
      if (m) month = parseInt(m[2], 10);

      return ToPhrase.toKindFor(grs, system, month) || [];
    },

    /* записи журнала ОПС/ИТСО */
    getJournalRecords: function (kind) {
      try {
        var raw = localStorage.getItem('grs_journal_' + kind);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    },

    /* ---------- реестр созданных актов ---------- */
    actsRegistryKey: 'grs_created_acts',

    getCreatedActs: function () {
      try {
        var raw = localStorage.getItem(App.actsRegistryKey);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    },

    addCreatedAct: function (rec) {
      var list = App.getCreatedActs();
      // заменяем запись с тем же ГРС+система+месяц+год
      list = list.filter(function (x) {
        return !(x.grs === rec.grs && x.system === rec.system &&
                 x.month === rec.month && x.year === rec.year);
      });
      list.push(rec);
      try {
        localStorage.setItem(App.actsRegistryKey, JSON.stringify(list));
      } catch (e) {}
      return list;
    },

    removeCreatedAct: function (key) {
      var list = App.getCreatedActs().filter(function (x) {
        return App.actKey(x) !== key;
      });
      try {
        localStorage.setItem(App.actsRegistryKey, JSON.stringify(list));
      } catch (e) {}
      return list;
    },

    actKey: function (r) {
      return [r.grs, r.system, r.month, r.year].join('|');
    },

    /* ============================================================
       АКТЫ ПРОВЕРКИ
       ============================================================ */
    openActsManager: function (grs, acts, flash) {
      // индекс шаблонов нужен, чтобы показать только существующие системы
      if (typeof ActFill !== 'undefined' && ActFill.loadIndex) {
        ActFill.loadIndex().then(function () {
          App.buildActsManager(grs, acts, flash);
        });
        return;
      }
      App.buildActsManager(grs, acts, flash);
    },

    buildActsManager: function (grs, acts, flash) {
      var systems = Acts.SYSTEMS;
      var now = new Date();
      var year = now.getFullYear();
      var month = now.getMonth() + 1;

      // только системы, для которых есть акт у этой ГРС
      var avail = (typeof ActFill !== 'undefined')
        ? ActFill.systemsFor(grs) : null;

      var rows = systems.filter(function (s) {
        if (!avail) return true;
        return avail.indexOf(s.short) >= 0;
      }).map(function (s, i) {
        // ищем существующий файл акта этой системы
        var found = (acts || []).filter(function (a) {
          return String(a.system).indexOf(s.short.split('/')[0]) >= 0 ||
                 String(a.system) === s.folder;
        })[0];

        var viewBtn = found
          ? '<button class="btn btn-xs btn-ghost act-view" ' +
            'data-url="docs/acts/' + esc(found.system) + '/' +
            esc(found.file) + '" data-title="' + esc(found.file) + '">Просмотр</button>'
          : '<span style="font-size:10.5px;color:var(--grey-400)">нет файла</span>';

        return '<tr>' +
          '<td class="chk"><input type="checkbox" class="act-chk" ' +
          'data-id="' + esc(s.id) + '"></td>' +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(s.title) + '</td>' +
          '<td>' + viewBtn + '</td>' +
          '</tr>';
      }).join('');

      var monthOpts = Acts.MONTHS.map(function (m, i) {
        return '<option value="' + (i + 1) + '"' +
          (i + 1 === month ? ' selected' : '') + '>' + m + '</option>';
      }).join('');

      var body =
        (flash
          ? '<div class="tag tag-green" style="margin-bottom:12px;display:inline-block">' +
            esc(flash) + '</div>'
          : '') +
        '<div class="fgis-intro">' +
        'Акты проверки по ГРС <strong>' + esc(grs) + '</strong>.<br>' +
        'Отметьте системы галочками, затем выберите действие.' +
        '</div>' +

        '<div class="fg-toolbar">' +
        '<label class="fg-check">Месяц</label>' +
        '<select class="select" id="actMonth" style="max-width:150px">' +
        monthOpts + '</select>' +
        '<label class="fg-check">Год</label>' +
        '<input type="number" class="input" id="actYear" value="' + year +
        '" style="max-width:100px">' +
        '<span id="actCount" class="fg-count"></span>' +
        '</div>' +

        '<div class="table-wrap" style="max-height:340px;overflow-y:auto">' +
        '<table class="data"><thead><tr>' +
        '<th class="chk"><input type="checkbox" id="actAll"></th>' +
        '<th class="num">№</th><th>Система автоматизации</th><th>Акт</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +

        '<div id="actResult" style="margin-top:12px"></div>';

      App.openModal({
        title: 'Акты проверки — ' + grs,
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="actClose">Закрыть</button>' +
                '<button class="btn btn-ghost" id="actPdf">Печать в PDF</button>' +
                '<button class="btn btn-ghost" id="actPrint">Напечатать акты</button>' +
                '<button class="btn btn-primary" id="actFill">Заполнить АКТ</button>',
        after: function () {
          var box = document.getElementById('actResult');
          var countEl = document.getElementById('actCount');

          document.getElementById('actClose').addEventListener('click', App.closeModal);

          var pdfBtn2 = document.getElementById('actPdf');
          if (pdfBtn2) {
            pdfBtn2.addEventListener('click', function () {
              App.openPrintActsPdf();
            });
          }

          function selected() {
            return Array.prototype.slice.call(
              document.querySelectorAll('.act-chk:checked')
            ).map(function (c) {
              var id = c.getAttribute('data-id');
              return Acts.SYSTEMS.filter(function (s) { return s.id === id; })[0];
            }).filter(Boolean);
          }

          function updateCount() {
            var n = selected().length;
            if (countEl) countEl.textContent = n ? 'выбрано: ' + n : 'ничего не выбрано';
          }

          // чекбоксы
          Array.prototype.slice.call(document.querySelectorAll('.act-chk')).forEach(function (c) {
            c.addEventListener('change', updateCount);
          });

          var all = document.getElementById('actAll');
          if (all) {
            all.addEventListener('change', function () {
              Array.prototype.slice.call(document.querySelectorAll('.act-chk'))
                .forEach(function (c) { c.checked = all.checked; });
              updateCount();
            });
          }

          updateCount();

          // просмотр
          Array.prototype.slice.call(document.querySelectorAll('.act-view')).forEach(function (b) {
            b.addEventListener('click', function () {
              DocView.open(b.getAttribute('data-url'), b.getAttribute('data-title'));
            });
          });

          // заполнить АКТ
          document.getElementById('actFill').addEventListener('click', function () {
            var sel = selected();
            if (!sel.length) return App.toast('Отметьте системы', 'error');

            var m = parseInt(document.getElementById('actMonth').value, 10);
            var y = parseInt(document.getElementById('actYear').value, 10);

            if (!y || y < 2020 || y > 2100) {
              return App.toast('Укажите год', 'error');
            }

            // спрашиваем кто проводил
            App.openActFillForm(grs, sel, m, y, function (formData) {
              App.createActs(grs, sel, formData, acts);
            });
          });

          // напечатать акты
          document.getElementById('actPrint').addEventListener('click', function () {
            var sel = selected();
            if (!sel.length) return App.toast('Отметьте системы', 'error');

            var m = parseInt(document.getElementById('actMonth').value, 10);
            var y = parseInt(document.getElementById('actYear').value, 10);

            App.printActs(grs, sel, m, y);
          });
        }
      });
    },

    /* ---------- создание актов (фоном) ---------- */
    createActs: function (grs, systems, data, acts) {
      var saved = 0;
      var errors = [];
      var names = [];

      App.openModal({
        title: 'Создание актов…',
        body: '<div class="dv-center"><div class="dv-spinner"></div>' +
              '<div class="dv-hint">Формирую документы…</div></div>',
        footer: '',
        after: function () {}
      });

      var chain = Promise.resolve();

      systems.forEach(function (sys) {
        chain = chain.then(function () {
          var devices = Acts.devicesFor(grs, sys.short);
          var toKind = '';

          if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindByKey) {
            var pprKey = Acts.SYSTEM_IN_PPR[sys.short] || sys.short;
            var ks = ToPhrase.toKindByKey(grs, pprKey, data.month);
            if (ks && ks.length) {
              toKind = ks.map(function (k) {
                return ToPhrase.TO_LABEL[k] || k;
              }).join(', ');
            }
          }

          var tpl = (typeof ActFill !== 'undefined')
            ? ActFill.templateFor(grs, sys.short) : null;

          // если есть шаблон — заполняем его (сохраняет форматирование)
          if (tpl) {
            return ActFill.fill(tpl, {
              grs: grs,
              object: data.object,
              inv: data.inv,
              month: data.month,
              year: data.year,
              day: data.day,
              resp: data.resp,
              worker: data.worker,
              operator: data.operator,
              respFio: data.respFio,
              workerFio: data.workerFio,
              operatorFio: data.operatorFio,
              timeEnd: data.timeEnd,
              remarks: data.remarks
            }).then(function (blob) {
              var fname = ActFill.fileName({
                systemShort: sys.short,
                grs: grs,
                year: data.year,
                month: data.month
              });
              // DOCX → PDF, сохраняем PDF
              var baseName = fname.replace(/\.docx$/, '');

              return ActPDF.buildFromDocs(
                [{ blob: blob, name: fname }], { scale: 2 }
              ).then(function (pdf) {
                var pdfName = baseName + '.pdf';
                return App.saveAct(pdf, pdfName, grs, sys, data.year, data.month)
                  .then(function (how) {
                    saved++;
                    names.push(pdfName + ' (' + how + ')');

                    App.addCreatedAct({
                      grs: grs,
                      system: sys.short,
                      systemTitle: sys.title,
                      month: data.month,
                      year: data.year,
                      file: pdfName,
                      how: how,
                      data: data
                    });
                  });
              });
            });
          }

          // иначе — генерируем с нуля
          var opts = {
            grs: grs,
            system: sys,
            month: data.month,
            year: data.year,
            who: data.worker,
            operator: data.operator,
            devices: devices,
            toKind: toKind
          };

          var doc = Acts.buildDocx(opts);
          var fname2 = Acts.actFileName(opts);

          return docx.Packer.toBlob(doc).then(function (blob) {
            return App.saveAct(blob, fname2, grs, sys, data.year, data.month)
              .then(function (how) {
                saved++;
                names.push(fname2 + ' (' + how + ')');
              });
          });
        }).catch(function (e) {
          errors.push(sys.short + ': ' + e.message);
        });
      });

      chain.then(function () {
        var msg = 'Создано актов: ' + saved;
        if (errors.length) msg += ' · ошибок: ' + errors.length;

        App.toast(msg, errors.length ? 'error' : 'success');
        App.openActsManager(grs, acts,
          msg + (names.length ? ' — ' + names.join('; ') : '') +
          (errors.length ? ' · ' + errors.join('; ') : ''));
      });
    },

    /* ---------- форма заполнения акта ---------- */
    /* ---------- добавить свой вариант ---------- */
    openAddPerson: function (roleId, targetId) {
      var role = (typeof ActPeople !== 'undefined')
        ? ActPeople.ROLES.filter(function (r) { return r.id === roleId; })[0]
        : null;

      var body =
        '<div class="fgis-intro">Добавить в список «' +
        esc(role ? role.name : roleId) + '»</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">' +
        'Должность и ФИО</label>' +
        '<input type="text" class="input" id="apNew" ' +
        'placeholder="вед. инженер по АСУ П Петров И.И."></div></div>' +
        '<div class="dl-note" style="margin-top:12px">' +
        'Вариант сохранится и будет доступен в следующих актах.</div>';

      App.openModal({
        title: 'Свой вариант',
        body: body,
        footer: '<button class="btn btn-ghost" id="apNewCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="apNewOk">Добавить</button>',
        after: function () {
          var inp = document.getElementById('apNew');
          inp.focus();

          document.getElementById('apNewCancel')
            .addEventListener('click', App.closeModal);

          document.getElementById('apNewOk').addEventListener('click', function () {
            var text = inp.value.trim();
            if (!text) return App.toast('Введите должность и ФИО', 'error');

            ActPeople.addExtra(roleId, text);
            App.closeModal();

            // обновляем select в форме
            var sel = document.getElementById(targetId);
            if (sel) {
              var o = document.createElement('option');
              o.value = text;
              o.textContent = text;
              sel.appendChild(o);
              sel.value = text;
            }

            App.toast('Добавлено в список', 'success');
          });
        }
      });
    },

    /* ---------- блок выбора человека ---------- */
    peopleBlock: function (inputId, title, hint, roleId, grs) {
      var opts = (typeof ActPeople !== 'undefined')
        ? ActPeople.options(roleId, grs) : [];

      var options;
      if (opts.length) {
        options = opts.map(function (o, i) {
          return '<option value="' + esc(o.value) + '"' +
            (i === 0 ? ' selected' : '') + '>' + esc(o.label) + '</option>';
        }).join('');
      } else {
        options = '<option value="">— не заполнено —</option>';
      }

      return '<div class="act-form-group">' +
        '<div class="act-form-title">' + esc(title) +
        '<button class="btn btn-xs btn-ghost ap-goto" ' +
        'data-goto="actpeople" title="Изменить список">список</button>' +
        '</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">' +
        esc(hint) + '</label>' +
        '<select class="select" id="' + inputId + '">' + options + '</select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">&nbsp;</label>' +
        '<button class="btn btn-ghost btn-sm ap-more" ' +
        'data-role="' + esc(roleId) + '" data-target="' + inputId + '">' +
        'другой</button></div>' +
        '</div></div>';
    },

    /* ---------- добавить человека на лету ---------- */
    openAddPerson: function (roleId, targetId) {
      var role = (typeof ActPeople !== 'undefined')
        ? ActPeople.ROLES.filter(function (r) { return r.id === roleId; })[0]
        : null;

      var body =
        '<div class="fgis-intro">Добавить в список «' +
        esc(role ? role.name : roleId) + '»</div>' +
        '<div class="form-row">' +
        '<div class="form-group"><label class="form-label">Должность</label>' +
        '<input type="text" class="input" id="apNewPos" ' +
        'placeholder="вед. инженер по АСУ П" style="min-width:150px"></div>' +
        '<div class="form-group grow"><label class="form-label">ФИО</label>' +
        '<input type="text" class="input" id="apNewFio" ' +
        'placeholder="Петров И.И."></div></div>' +
        '<div class="dl-note" style="margin-top:12px">' +
        'Человек сохранится в списке и будет доступен в следующих актах.</div>';

      App.openModal({
        title: 'Другой человек',
        body: body,
        footer: '<button class="btn btn-ghost" id="apNewCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="apNewOk">Добавить</button>',
        after: function () {
          var pos = document.getElementById('apNewPos');
          var fio = document.getElementById('apNewFio');
          pos.focus();

          document.getElementById('apNewCancel')
            .addEventListener('click', App.closeModal);

          document.getElementById('apNewOk').addEventListener('click', function () {
            var p = pos.value.trim();
            var f = fio.value.trim();

            if (!p && !f) {
              return App.toast('Введите должность или ФИО', 'error');
            }

            ActPeople.add(roleId, p, f, roleId === 'operator' ? App.formGrs : '');
            App.closeModal();

            var sel = document.getElementById(targetId);
            if (sel) {
              var text = [p, f].filter(Boolean).join(' ');
              var o = document.createElement('option');
              o.value = text;
              o.textContent = text;
              sel.appendChild(o);
              sel.value = text;
            }

            App.toast('Добавлено', 'success');
          });
        }
      });
    },

    openActFillForm: function (grs, systems, month, year, onOk) {
      App.formGrs = grs;

      var sysList = systems.map(function (s) {
        return '<li>' + esc(s.title) + '</li>';
      }).join('');

      var monthOpts = Acts.MONTHS.map(function (m, i) {
        return '<option value="' + (i + 1) + '"' +
          (i + 1 === month ? ' selected' : '') + '>' + m + '</option>';
      }).join('');

      var today = new Date();
      var dayDefault = String(today.getDate()).padStart(2, '0');

      var body =
        '<div class="fgis-intro">' +
        'Заполнение акта по ГРС <strong>' + esc(grs) + '</strong></div>' +

        '<div class="act-fill-list"><div class="act-label">Системы</div>' +
        '<ul>' + sysList + '</ul></div>' +

        // --- период ---
        '<div class="form-row">' +
        '<div class="form-group"><label class="form-label">Месяц</label>' +
        '<select class="select" id="afMonth">' + monthOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label">Год</label>' +
        '<input type="number" class="input" id="afYear" value="' + year + '"></div>' +
        '<div class="form-group"><label class="form-label">День</label>' +
        '<input type="text" class="input" id="afDay" value="' + dayDefault +
        '" maxlength="2" placeholder="15"></div>' +
        '</div>' +

        // --- объект ---
        '<div class="act-form-group">' +
        '<div class="act-form-title">Объект</div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">' +
        'Наименование объекта</label>' +
        '<input type="text" class="input" id="afObject" ' +
        'placeholder="ТО АГРС-БК-30 АГРС ст. Алексеевской"></div>' +
        '<div class="form-group"><label class="form-label">Инв. №</label>' +
        '<input type="text" class="input" id="afInv" ' +
        'placeholder="070014" style="max-width:110px"></div>' +
        '</div></div>' +

        // --- комиссия из «Данных для актов» ---
        App.peopleBlock('afResp', 'Ответственный',
                    'Вед. инженер по АСУ П — первая подпись', 'resp') +
        App.peopleBlock('afWorker', 'Кто проводит работы',
                    'Приборист — вторая подпись', 'worker') +
        App.peopleBlock('afOperator', 'Оператор ГРС',
                    'Оператор станции — третья подпись', 'operator', grs) +

        // --- время ---
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">' +
        'Время окончания работ</label>' +
        '<input type="text" class="input" id="afTime" ' +
        'placeholder="14:30"></div></div>' +

        // --- замечания ---
        '<div class="act-form-group">' +
        '<div class="act-form-title">Замечания</div>' +
        '<label class="fg-check" style="margin-bottom:8px">' +
        '<input type="checkbox" id="afNoRemarks" checked> Нет замечаний' +
        '</label>' +
        '<textarea class="input" id="afRemarks" rows="3" ' +
        'placeholder="Опишите замечания, если есть" ' +
        'style="display:none;resize:vertical"></textarea>' +
        '</div>' +

        '<div class="dl-note" style="margin-top:14px">' +
        'ФИО для подписей берутся из введённых должностей автоматически. ' +
        'Акт сохранится в папку базы: <strong>acts / ' + esc(grs) +
        ' / {система} / ' + year + ' / {месяц}</strong>.</div>';

      App.openModal({
        title: 'Заполнить АКТ',
        body: body,
        wide: false,
        footer: '<button class="btn btn-ghost" id="afCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="afGo">Создать</button>',
        after: function () {
          document.getElementById('afCancel').addEventListener('click', App.closeModal);

          // «свой вариант» — добавить в список
          Array.prototype.slice.call(document.querySelectorAll('.ap-more'))
            .forEach(function (b) {
              b.addEventListener('click', function () {
                App.openAddPerson(b.getAttribute('data-role'),
                                  b.getAttribute('data-target'));
              });
            });

          // «изменить» — перейти к данным
          Array.prototype.slice.call(document.querySelectorAll('.ap-goto'))
            .forEach(function (b) {
              b.addEventListener('click', function () {
                App.closeModal();
                App.go('actpeople');
              });
            });

          // переключение замечаний
          var noRem = document.getElementById('afNoRemarks');
          var remBox = document.getElementById('afRemarks');
          noRem.addEventListener('change', function () {
            remBox.style.display = noRem.checked ? 'none' : '';
            if (!noRem.checked) remBox.focus();
          });

          document.getElementById('afGo').addEventListener('click', function () {
            function val(id) {
              var el = document.getElementById(id);
              return el ? String(el.value || '').trim() : '';
            }

            var resp = val('afResp');
            var worker = val('afWorker');
            var oper = val('afOperator');

            if (!resp) {
              return App.toast(
                'Выберите ответственного (или заполните «Данные для актов»)',
                'error');
            }
            if (!worker) {
              return App.toast(
                'Выберите исполнителя работ (или заполните «Данные для актов»)',
                'error');
            }
            if (!oper) {
              return App.toast(
                'Выберите оператора ГРС (или заполните «Данные для актов»)',
                'error');
            }

            var m = parseInt(val('afMonth'), 10);
            var y = parseInt(val('afYear'), 10);
            var day = val('afDay') || '____';

            if (!y || y < 2020 || y > 2100) {
              return App.toast('Укажите год', 'error');
            }

            // ФИО для подписей — последние два слова
            function fioOf(s) {
              var parts = String(s).split(/\s+/).filter(Boolean);
              if (parts.length <= 2) return s;
              return parts.slice(-2).join(' ');
            }

            var remarks = noRem.checked ? 'Нет замечаний' : val('afRemarks');
            if (!remarks) remarks = 'Нет замечаний';

            App.closeModal();
            onOk({
              month: m,
              year: y,
              day: day,
              object: val('afObject') || ('ТО ГРС ' + grs),
              inv: val('afInv') || '—',
              resp: resp,
              worker: worker,
              operator: oper,
              respFio: fioOf(resp),
              workerFio: fioOf(worker),
              operatorFio: fioOf(oper),
              timeEnd: val('afTime'),
              remarks: remarks
            });
          });
        }
      });
    },

    /* ---------- сохранение акта в папку ---------- */
    saveAct: function (blob, fname, grs, sys, year, month) {
      // 1. через локальный сервер — файл сразу попадает в папку
      if (App.isLocalServer()) {
        return App.postAct(blob, fname, grs, year, month)
          .catch(function () {
            return App.saveActFS(blob, fname, grs, sys, year, month);
          });
      }

      // 2. интернет-сайт / приложение — в хранилище устройства
      if (typeof ActsCloud !== 'undefined' && ActsCloud.save) {
        var sysShort = (sys && sys.short) || '';

        return ActsCloud.save(blob, {
          grs: grs, system: sysShort, year: year, month: month, file: fname
        })
          .then(function () { return 'устройство'; })
          .catch(function () {
            return App.saveActFS(blob, fname, grs, sys, year, month);
          });
      }

      // 3. запасной путь — скачивание
      return App.saveActFS(blob, fname, grs, sys, year, month);
    },

    /* локальный сервер с записью в папку? */
    isLocalServer: function () {
      try {
        var h = location.hostname;
        return h === '127.0.0.1' || h === 'localhost';
      } catch (e) {
        return false;
      }
    },

    /* POST на сервер */
    postAct: function (blob, fname, grs, year, month) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () {
          var s = String(r.result);
          var i = s.indexOf(',');
          var b64 = i >= 0 ? s.slice(i + 1) : s;

          var body = JSON.stringify({
            year: year,
            grs: grs,
            month: month,
            file: fname,
            data: b64
          });

          var x = new XMLHttpRequest();
          x.open('POST', '/api/save-act', true);
          x.setRequestHeader('Content-Type', 'application/json');
          x.onload = function () {
            var res = null;
            try { res = JSON.parse(x.responseText); } catch (e) {}
            if (x.status === 200 && res && res.ok) {
              resolve('в папку');
            } else {
              reject(new Error((res && res.error) || 'HTTP ' + x.status));
            }
          };
          x.onerror = function () { reject(new Error('сервер недоступен')); };
          x.send(body);
        };
        r.onerror = function () { reject(new Error('чтение файла')); };
        r.readAsDataURL(blob);
      });
    },

    /* File System Access API */
    saveActFS: function (blob, fname, grs, sys, year, month) {
      var monthName = Acts.MONTHS[month - 1];

      function downloadBlob(b, name) {
        var url = URL.createObjectURL(b);
        var a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      }

      if (typeof LocalFS !== 'undefined' && LocalFS.supported() &&
          typeof LocalFS.loadHandle === 'function') {

        return LocalFS.loadHandle('root')
          .then(function (root) {
            if (!root) return null;
            if (root.queryPermission) {
              return root.queryPermission({ mode: 'readwrite' })
                .then(function (st) { return st === 'granted' ? root : null; })
                .catch(function () { return null; });
            }
            return root;
          })
          .then(function (root) {
            if (!root) {
              downloadBlob(blob, fname);
              return 'в загрузки';
            }
            var parts = ['Создано из сайта', 'Акты проверки по ГРС',
                         String(year), grs, monthName];
            return LocalFS.writeFile(root, parts.join('/') + '/' + fname, blob)
              .then(function () { return 'в папку'; })
              .catch(function () {
                downloadBlob(blob, fname);
                return 'в загрузки';
              });
          })
          .catch(function () {
            downloadBlob(blob, fname);
            return 'в загрузки';
          });
      }

      downloadBlob(blob, fname);
      return Promise.resolve('в загрузки');
    },

    /* ---------- печать актов ---------- */
    printActs: function (grs, systems, month, year) {
      var pages = systems.map(function (sys) {
        var devices = Acts.devicesFor(grs, sys.short);
        var toKind = '';

        if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindByKey) {
          var pprKey = Acts.SYSTEM_IN_PPR[sys.short] || sys.short;
          var ks = ToPhrase.toKindByKey(grs, pprKey, month);
          if (ks && ks.length) {
            toKind = ks.map(function (k) {
              return ToPhrase.TO_LABEL[k] || k;
            }).join(', ');
          }
        }

        return Acts.actHtml({
          grs: grs,
          system: sys,
          month: month,
          year: year,
          who: '',
          operator: '',
          devices: devices,
          toKind: toKind
        });
      }).join('<div class="act-break"></div>');

      var body = '<div class="acts-print">' + pages + '</div>';

      App.openModal({
        title: 'Печать актов — ' + grs + ' · ' + Acts.MONTHS[month - 1] + ' ' + year,
        body: body,
        wide: true,
        footer: '<button class="btn btn-ghost" id="apClose">Закрыть</button>' +
                '<button class="btn btn-primary" id="apPrint">Печать</button>',
        after: function () {
          document.getElementById('apClose').addEventListener('click', App.closeModal);
          document.getElementById('apPrint').addEventListener('click', function () {
            window.print();
          });
        }
      });
    },

    /* ---------- убрать запись ТО ---------- */
    openRemoveToRecord: function (rec, onDone, onCancel) {
      var body =
        '<p style="font-size:13px;margin-bottom:14px;color:var(--grey-700)">' +
        'Запись будет удалена из журнала ТО и из формуляров этой системы.</p>' +
        '<div class="doc-upload-info" style="margin-bottom:14px">' +
        '<strong>' + esc(rec.grs) + '</strong><br>' +
        '<span style="font-size:11.5px;color:var(--grey-500)">' +
        esc(rec.system) + ' · ' + esc(rec.date) + '</span></div>' +
        '<div class="form-row">' +
        '<div class="form-group grow"><label class="form-label">Пароль</label>' +
        '<input type="password" class="input" id="trPwd" ' +
        'placeholder="Пароль администратора"></div></div>';

      App.openModal({
        title: 'Убрать запись ТО',
        body: body,
        footer: '<button class="btn btn-ghost" id="trCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="trDelete">Убрать</button>',
        after: function () {
          var pwd = document.getElementById('trPwd');
          pwd.focus();

          document.getElementById('trCancel').addEventListener('click', function () {
            App.closeModal();
            if (typeof onCancel === 'function') onCancel();
          });

          document.getElementById('trDelete').addEventListener('click', function () {
            var pw = Store.getPasswords();
            var need = pw.RemoveNote || '1234';

            if (pwd.value !== need) {
              App.toast('Неверный пароль', 'error');
              pwd.value = '';
              pwd.focus();
              return;
            }

            var btn = document.getElementById('trDelete');
            btn.disabled = true;
            btn.textContent = 'Удаление…';

            Api.to.remove(rec.id).then(function () {
              App.closeModal();
              App.toast('Запись убрана из журнала и формуляров', 'success');

              // предложить убрать запись и из DOCX-журнала
              App.offerDeleteFromJournal(rec);

              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = 'Убрать';
              App.toast('Ошибка: ' + e.message, 'error');
            });
          });
        }
      });
    },

    /* ---------- предложить убрать запись из DOCX-журнала ---------- */
    offerDeleteFromJournal: function (rec) {
      // только на локальном сервере (там лежат файлы)
      if (!App.isLocalServer()) return;

      var low = String(rec.system || '').toLowerCase();

      var kind = null;
      if (low.indexOf('пожар') >= 0 || low.indexOf('итсо') >= 0 ||
          low.indexOf('охран') >= 0 || low.indexOf('ппкоп') >= 0) {
        kind = 'ops';
      } else if (low.indexOf('стм') >= 0) {
        kind = 'stm';
      } else if (low.indexOf('стг') >= 0 && low.indexOf('соу') < 0) {
        kind = 'gas';
      }

      if (!kind) return;

      var dateRu = App.fmtRuDate(rec.date);

      App.openModal({
        title: 'Убрать запись из журнала?',
        body: '<div style="padding:2px">' +
          '<p style="font-size:13px;line-height:1.6">Запись убрана из журнала ТО.' +
          '<br>Удалить её также из самого журнала (документа)?</p>' +
          '<div class="doc-upload-info" style="margin-top:12px">' +
          '<strong>' + esc(rec.grs) + '</strong><br>' +
          '<span style="font-size:11.5px;color:var(--grey-500)">' +
          esc(rec.system) + ' · ' + esc(dateRu) + '</span></div></div>',
        footer: '<button class="btn btn-ghost" id="ojNo">Оставить в журнале</button>' +
                '<button class="btn btn-primary" id="ojYes" ' +
                'style="background:#C00000">Удалить из журнала</button>',
        after: function () {
          document.getElementById('ojNo')
            .addEventListener('click', App.closeModal);

          document.getElementById('ojYes').addEventListener('click', function () {
            var btn = document.getElementById('ojYes');
            btn.disabled = true;
            btn.textContent = 'Удаление…';

            App.sendDeleteRows(rec.grs, kind, [dateRu])
              .then(function (res) {
                App.closeModal();
                if (res && res.ok) {
                  App.toast('Удалено из журнала: ' + res.removed, 'success');
                } else {
                  App.toast('Не удалось удалить из журнала', 'error');
                }
              })
              .catch(function (e) {
                btn.disabled = false;
                btn.textContent = 'Удалить из журнала';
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

      // роль есть — приложение должно быть видно
      var loginEl = document.getElementById('loginScreen');
      var appEl = document.getElementById('app');

      if (appEl && appEl.classList.contains('hidden')) {
        if (loginEl) loginEl.classList.add('hidden');
        appEl.classList.remove('hidden');
      }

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
      box.classList.toggle('extra-wide', !!cfg.extraWide);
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
              App.showSent('Замечание', true);
              if (typeof onDone === 'function') onDone();
            }).catch(function (e) {
              btn.disabled = false;
              btn.textContent = 'Добавить';

              // нет сети — в очередь
              if (typeof Offline !== 'undefined') {
                Offline.enqueue({
                  type: 'note',
                  title: 'Замечание',
                  payload: {
                    grs: grs, date: date, text: text,
                    author: author, photoPath: photoPath
                  }
                });
                App.closeModal();
                App.showSent('Замечание', false);
                if (typeof onDone === 'function') onDone();
              } else {
                App.toast('Ошибка: ' + e.message, 'error');
              }
            });
          });
        }
      });
    },

    /* ============================================================
       СИНХРОНИЗАЦИЯ С СЕРВЕРОМ (локальный — основной)
       ============================================================ */
    _lastRemote: null,

    /* стянуть данные с Supabase и сравнить с прошлым разом */
    pullRemote: function () {
      if (!Api.notes || !Api.to) {
        return Promise.resolve({ ok: false, reason: 'нет API' });
      }

      return Promise.all([
        Api.to.list().catch(function () { return []; }),
        Api.notes.list().catch(function () { return []; })
      ]).then(function (res) {
        var tos = res[0] || [];
        var notes = res[1] || [];

        var prev = App._lastRemote;
        try {
          var raw = localStorage.getItem('grs_remote_snap');
          if (!prev && raw) prev = JSON.parse(raw);
        } catch (e) {}

        var snap = {
          to: tos.length,
          notes: notes.length,
          ts: new Date().toISOString()
        };

        var newTo = prev ? Math.max(0, tos.length - (prev.to || 0)) : 0;
        var newNotes = prev ? Math.max(0, notes.length - (prev.notes || 0)) : 0;

        // последняя запись ТО
        var lastTo = tos.length
          ? tos.slice().sort(function (a, b) {
              return String(b.date || '').localeCompare(String(a.date || ''));
            })[0]
          : null;

        App._lastRemote = snap;
        try {
          localStorage.setItem('grs_remote_snap', JSON.stringify(snap));
          localStorage.setItem('grs_remote_ts', snap.ts);
        } catch (e) {}

        return {
          ok: true,
          totalTo: tos.length,
          totalNotes: notes.length,
          newTo: newTo,
          newNotes: newNotes,
          lastTo: lastTo,
          ts: snap.ts,
          first: !prev
        };
      });
    },

    /* отрисовать состояние синхронизации */
    renderSyncState: function (res) {
      var box = document.getElementById('syncState');
      if (!box) return;

      if (!res || !res.ok) {
        box.innerHTML = '<div class="sync-line err">Сервер недоступен</div>';
        return;
      }

      var d = new Date(res.ts);
      var time = d.toLocaleDateString('ru-RU') + ' ' +
        d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

      var html = '<div class="sync-line">' +
        '<span class="sync-dot ok"></span>' +
        'Связь с сервером: <b>' + esc(time) + '</b></div>';

      html += '<div class="sync-line">Записей ТО: <b>' + res.totalTo +
        '</b> · замечаний: <b>' + res.totalNotes + '</b></div>';

      if (res.newTo > 0 || res.newNotes > 0) {
        html += '<div class="sync-line new">' +
          'Новых с прошлой проверки: ' +
          (res.newTo ? 'ТО ' + res.newTo : '') +
          (res.newTo && res.newNotes ? ', ' : '') +
          (res.newNotes ? 'замечаний ' + res.newNotes : '') +
          '</div>';
      }

      if (res.lastTo) {
        html += '<div class="sync-line muted">Последнее ТО: ' +
          esc(res.lastTo.date || '') + ' · ' + esc(res.lastTo.grs || '') +
          ' · ' + esc(String(res.lastTo.system || '').slice(0, 40)) +
          '</div>';
      }

      box.innerHTML = html;
    },

    /* ============================================================
       ГРАФИК ТО ПО МЕСЯЦАМ
       ============================================================ */
    openSchedule: function () {
      var ready = (typeof ToPhrase !== 'undefined' && ToPhrase.ready)
        ? ToPhrase.ready() : Promise.resolve();

      ready.catch(function () {}).then(function () {
        App.renderSchedule();
      });
    },

    renderSchedule: function (opts) {
      opts = opts || {};

      var data = (typeof ToPhrase !== 'undefined' && ToPhrase.data)
        ? ToPhrase.data() : null;

      if (!data) {
        App.openModal({
          title: 'График ТО',
          body: '<div class="empty">График не загружен. ' +
                'Проверьте файл ppr_schedule.json</div>',
          footer: '<button class="btn btn-primary" id="schClose">Закрыть</button>',
          after: function () {
            document.getElementById('schClose')
              .addEventListener('click', App.closeModal);
          }
        });
        return;
      }

      var MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
                    'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

      var grsList = Object.keys(data).sort(function (x, y) {
        return String(x).localeCompare(String(y), 'ru');
      });

      var editing = !!opts.edit;
      App._schGrs = opts.grs || App._schGrs || '';

      var html = '';

      html += '<div class="sch-filter">' +
        '<label>Показать ГРС:</label>' +
        '<select class="select" id="schGrs">' +
        '<option value="">— все ГРС —</option>' +
        grsList.map(function (g) {
          return '<option value="' + esc(g) + '">' + esc(g) + '</option>';
        }).join('') +
        '</select>' +
        '<span class="sch-hint" id="schHint">' +
        'ТО3 — каждый месяц, ТО4/5/6 — по графику</span>' +
        '</div>';

      html += '<div id="schBody"></div>';

      var editsN = (typeof ToPhrase !== 'undefined' && ToPhrase.editsCount)
        ? ToPhrase.editsCount() : 0;

      var footer = '<button class="btn btn-ghost" id="schClose">Закрыть</button>' +
        (editsN
          ? '<button class="btn btn-ghost" id="schReset">' +
            'Сбросить правки (' + editsN + ')</button>'
          : '') +
        '<button class="btn btn-ghost" id="schPrint">Печать</button>' +
        '<button class="btn btn-primary" id="schEdit">Редактировать</button>';

      App.openModal({
        title: 'График ТО и ППР по месяцам',
        body: html,
        wide: true,
        footer: footer,
        after: function () {
          var body = document.getElementById('schBody');
          var hint = document.getElementById('schHint');
          var editBtn = document.getElementById('schEdit');

          document.getElementById('schClose')
            .addEventListener('click', App.closeModal);

          document.getElementById('schPrint')
            .addEventListener('click', function () { window.print(); });

          var resetBtn = document.getElementById('schReset');
          if (resetBtn) {
            resetBtn.addEventListener('click', function () {
              if (!confirm('Сбросить все правки графика?')) return;
              ToPhrase.resetEdits();
              App.closeModal();
              App.renderSchedule();
              App.toast('Правки сброшены', 'success');
            });
          }

          function kindsOf(sys, m) {
            var ed = (typeof ToPhrase !== 'undefined' && ToPhrase.getMonths)
              ? ToPhrase.getMonths(sys.grs, sys.name, m) : null;
            if (ed) return ed;

            var out = [];
            (sys.items || []).forEach(function (it) {
              if (it.months.indexOf(m) >= 0 && out.indexOf(it.kind) < 0) {
                out.push(it.kind);
              }
            });
            out.sort();
            return out;
          }

          function draw() {
            var sel = document.getElementById('schGrs');
            var only = sel ? sel.value : '';
            var grs = only ? [only] : grsList;

            var out = '';

            grs.forEach(function (g) {
              var rec = data[g];
              if (!rec || !rec.systems) return;

              out += '<div class="sch-block">';
              out += '<div class="sch-title">' + esc(g) + '</div>';
              if (rec.object) {
                out += '<div class="sch-object">' + esc(rec.object) + '</div>';
              }

              out += '<div class="table-wrap"><table class="data sch-table">' +
                '<thead><tr><th class="sch-sys">Система</th>';

              MONTHS.forEach(function (m, i) {
                out += '<th class="sch-m' + (i + 1) + '">' + m + '</th>';
              });

              out += '</tr></thead><tbody>';

              rec.systems.forEach(function (sys) {
                out += '<tr><td class="sch-sys">' + esc(sys.name) + '</td>';

                for (var m = 1; m <= 12; m++) {
                  var kinds = kindsOf(sys, m);
                  var ed = ToPhrase.getMonths
                    ? ToPhrase.getMonths(g, sys.name, m) : null;

                  var cls = 'sch-cell';
                  if (kinds.length) cls += ' sch-has';
                  else cls += ' sch-none';
                  if (ed) cls += ' sch-edited';
                  if (editing) cls += ' sch-clickable';

                  var inner = kinds.map(function (k) {
                    return '<span class="sch-tag">' + esc(k) + '</span>';
                  }).join('');

                  out += '<td class="' + cls + '"' +
                    ' data-grs="' + esc(g) + '"' +
                    ' data-sys="' + esc(sys.name) + '"' +
                    ' data-month="' + m + '">' + inner + '</td>';
                }

                out += '</tr>';
              });

              out += '</tbody></table></div></div>';
            });

            if (!out) out = '<div class="empty">Нет данных</div>';
            body.innerHTML = out;

            if (editing) {
              Array.prototype.slice.call(body.querySelectorAll('.sch-clickable'))
                .forEach(function (td) {
                  td.addEventListener('click', function () {
                    App.openScheduleCell(
                      td.getAttribute('data-grs'),
                      td.getAttribute('data-sys'),
                      parseInt(td.getAttribute('data-month'), 10),
                      function () { draw(); }
                    );
                  });
                });
            }
          }

          editBtn.addEventListener('click', function () {
            editing = !editing;
            editBtn.textContent = editing ? 'Готово' : 'Редактировать';
            editBtn.className = editing
              ? 'btn btn-primary' : 'btn btn-primary';

            if (hint) {
              hint.textContent = editing
                ? 'Нажмите на ячейку, чтобы изменить виды ТО'
                : 'ТО3 — каждый месяц, ТО4/5/6 — по графику';
            }

            draw();
          });

          var sel = document.getElementById('schGrs');
          if (sel) {
            sel.value = App._schGrs || '';
            sel.addEventListener('change', function () {
              App._schGrs = sel.value;
              draw();
            });
          }

          // кнопка правки в нужном состоянии
          if (editing) {
            editBtn.textContent = 'Готово';
            if (hint) {
              hint.textContent = 'Нажмите на ячейку, чтобы изменить виды ТО';
            }
          }

          draw();
        }
      });
    },

    /* редактирование одной ячейки */
    openScheduleCell: function (grs, system, month, onDone) {
      var KINDS = ['ТО3', 'ТО4', 'ТО5', 'ТО6'];
      var NAMES = {
        'ТО3': 'Ежемесячное (ТО3)',
        'ТО4': 'Ежеквартальное (ТО4)',
        'ТО5': 'Полугодовое (ТО5)',
        'ТО6': 'Годовое (ТО6)'
      };

      var cur = ToPhrase.getMonths
        ? (ToPhrase.getMonths(grs, system, month) || [])
        : [];

      var MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
                    'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

      var body =
        '<div class="fgis-intro"><strong>' + esc(grs) + '</strong><br>' +
        esc(system) + '<br>' +
        '<span style="color:var(--blue);font-weight:600">' +
        MONTHS[month - 1] + '</span></div>' +
        '<div class="sch-checks">' +
        KINDS.map(function (k) {
          return '<label class="sch-chk">' +
            '<input type="checkbox" value="' + k + '"' +
            (cur.indexOf(k) >= 0 ? ' checked' : '') + '> ' +
            '<span>' + NAMES[k] + '</span></label>';
        }).join('') +
        '</div>' +
        '<div class="dl-note" style="margin-top:12px">' +
        'Отметьте, какие ТО выполняются в этом месяце.</div>';

      App.openModal({
        title: 'Виды ТО',
        body: body,
        footer: '<button class="btn btn-ghost" id="schcCancel">Отмена</button>' +
                '<button class="btn btn-primary" id="schcSave">Сохранить</button>',
        after: function () {
          document.getElementById('schcCancel')
            .addEventListener('click', function () {
              App.renderSchedule({
                grs: App._schGrs || '',
                edit: true
              });
            });

          document.getElementById('schcSave').addEventListener('click', function () {
            var kinds = Array.prototype.slice.call(
              document.querySelectorAll('.sch-chk input:checked')
            ).map(function (c) { return c.value; });

            ToPhrase.setMonths(grs, system, month, kinds);

            // сохраняем в файл, если это локальный сервер
            var local = (typeof App.isLocalServer === 'function') &&
                        App.isLocalServer();

            // возвращаемся в график, сохраняя фильтр и режим правки
            var back = function (msg, tone) {
              App.toast(msg, tone || 'success');
              App.renderSchedule({
                grs: App._schGrs || '',
                edit: true
              });
            };

            if (local) {
              fetch('/api/save-schedule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  grs: grs, system: system, month: month, kinds: kinds
                })
              }).then(function (r) { return r.json(); })
                .then(function (res) {
                  back('Сохранено в файл: ' +
                    (kinds.length ? kinds.join(', ') : 'нет ТО'),
                    res && res.ok ? 'success' : 'error');
                })
                .catch(function () {
                  back('Сохранено на устройстве');
                });
              return;
            }

            back('Сохранено: ' +
              (kinds.length ? kinds.join(', ') : 'нет ТО'));
          });
        }
      });
    },

    /* ============================================================
       ПУБЛИКАЦИЯ НА САЙТ И В ПРИЛОЖЕНИЕ
       ============================================================ */
    bindPublish: function () {
      var go = document.getElementById('pubGo');
      var goWeb = document.getElementById('pubGoWeb');
      var logBox = document.getElementById('pubLog');
      var notesInput = document.getElementById('pubNotes');
      var verBox = document.getElementById('pubVer');

      if (!go && !goWeb) return;

      // текущая версия
      if (verBox) {
        fetch('../_site/site/js/version.js', { cache: 'no-store' })
          .then(function (r) { return r.text(); })
          .then(function (txt) {
            var m = /code:\s*(\d+)/.exec(txt);
            var n = /name:\s*['"]([^'"]+)/.exec(txt);
            if (m && n) {
              verBox.innerHTML = 'Версия на сайте: <b>' + n[1] +
                ' (' + m[1] + ')</b>';
            }
          })
          .catch(function () {});
      }

      function start(withApk) {
        var notes = (notesInput && notesInput.value.trim()) ||
          'Обновление локального сайта';

        [go, goWeb].forEach(function (b) {
          if (b) { b.disabled = true; }
        });
        go.textContent = 'Публикую…';

        if (logBox) {
          logBox.innerHTML = '<div class="pub-line">Отправляю…</div>';
        }

        fetch('/api/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: notes, apk: withApk })
        })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (!res.ok) throw new Error(res.error || 'не удалось начать');
            poll();
          })
          .catch(function (e) {
            App.toast('Ошибка: ' + e.message, 'error');
            [go, goWeb].forEach(function (b) { if (b) b.disabled = false; });
            go.textContent = 'Отправить на сайт и в приложение';
          });
      }

      var pollTimer = null;

      function poll() {
        fetch('/api/publish-status', { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (st) {
            if (logBox && st.log) {
              logBox.innerHTML = st.log.slice(-14).map(function (l) {
                var cls = l.charAt(0) === '!' ? 'pub-line err' : 'pub-line';
                return '<div class="' + cls + '">' +
                  esc(l.replace(/^!\s*/, '')) + '</div>';
              }).join('');
              logBox.scrollTop = logBox.scrollHeight;
            }

            if (st.running) {
              pollTimer = setTimeout(poll, 1200);
              return;
            }

            // завершено
            [go, goWeb].forEach(function (b) { if (b) b.disabled = false; });
            go.textContent = 'Отправить на сайт и в приложение';

            if (st.done) {
              if (st.ok) {
                App.showPublishDone(true, st.version);
              } else {
                App.showPublishDone(false, st.version);
              }
            }
          })
          .catch(function () {
            pollTimer = setTimeout(poll, 3000);
          });
      }

      if (go) {
        go.addEventListener('click', function () { start(true); });
      }
      if (goWeb) {
        goWeb.addEventListener('click', function () { start(false); });
      }
    },

    showPublishDone: function (ok, version) {
      var body =
        '<div class="sent-box ' + (ok ? 'ok' : 'wait') + '">' +
        '<div class="sent-icon">' + (ok ? '\u2713' : '!') + '</div>' +
        '<div class="sent-title">' +
        (ok ? 'Опубликовано' : 'Не удалось опубликовать') +
        '</div>' +
        '<div class="sent-text">' +
        (ok
          ? 'Сайт обновлён' + (version ? ', версия ' + version : '') + '.'
          : 'Смотрите журнал публикации на главной.') +
        '</div>' +
        (ok
          ? '<div class="sent-hint">' +
            'https://111mishanya111.github.io/GRS/</div>'
          : '') +
        '</div>';

      App.openModal({
        title: ok ? 'Готово' : 'Ошибка',
        body: body,
        footer: '<button class="btn btn-primary" id="pubOk">Понятно</button>',
        after: function () {
          document.getElementById('pubOk')
            .addEventListener('click', App.closeModal);
        }
      });
    },

    /* ============================================================
       ОКОШКО РЕЗУЛЬТАТА ОТПРАВКИ
       ============================================================ */
    showSent: function (what, ok) {
      var isOk = ok !== false;

      var body =
        '<div class="sent-box ' + (isOk ? 'ok' : 'wait') + '">' +
        '<div class="sent-icon">' + (isOk ? '\u2713' : '\u23F3') + '</div>' +
        '<div class="sent-title">' +
        (isOk ? 'Успешно отправлено' : 'Сохранено на телефоне') +
        '</div>' +
        '<div class="sent-text">' +
        (isOk
          ? (what || 'Запись') + ' отправлено на сервер.'
          : (what || 'Запись') + ' сохранено. Отправится автоматически, ' +
            'когда появится интернет.') +
        '</div>' +
        (!isOk
          ? '<div class="sent-hint">Посмотреть: главная \u2192 ' +
            '\u00ABДанные на отправку\u00BB</div>'
          : '') +
        '</div>';

      App.openModal({
        title: isOk ? 'Готово' : 'Нет связи',
        body: body,
        footer: '<button class="btn btn-primary" id="sentOk">Понятно</button>',
        after: function () {
          document.getElementById('sentOk')
            .addEventListener('click', App.closeModal);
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
        if (e.target !== modal) return;
        // окно с паролем не закрываем случайным тапом
        if (document.getElementById('trPwd') ||
            document.getElementById('pdPwd') ||
            document.getElementById('rmPwd')) {
          return;
        }
        App.closeModal();
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (document.getElementById('trPwd') ||
          document.getElementById('pdPwd') ||
          document.getElementById('rmPwd')) {
        return;
      }
      App.closeModal();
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
