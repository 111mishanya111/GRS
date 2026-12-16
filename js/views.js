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
      { id: 'actpeople', name: 'Данные для актов', desc: 'Должности и ФИО для актов проверки' },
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

    // синхронизация с сервером — видна всем
    var syncCard =
      '<div class="card" id="syncCard">' +
      '<div class="card-head">' +
      '<div class="card-title">Данные с сервера</div>' +
      '<span class="tag tag-green">общие для всех</span>' +
      '</div><div class="card-body">' +
      '<p style="font-size:12.5px;color:var(--grey-700);line-height:1.6;' +
      'margin-bottom:12px">' +
      'ТО и замечания, сделанные на сайте в интернете или в приложении, ' +
      'появляются здесь. Локальный сайт — основной.' +
      '</p>' +
      '<div id="syncState" class="sync-state">' +
      '<div class="sync-line muted">Проверяю…</div></div>' +
      '<div class="page-actions" style="margin-top:12px">' +
      '<button class="btn btn-ghost btn-sm" id="syncGo">' +
      'Проверить сервер</button>' +
      '</div>' +
      '</div></div>';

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
      '</div>' +
      '<div class="section-grid" style="margin-top:10px">' +
      statCard('Просрочено приборов', expiringStats().expired) +
      statCard('Поверка в следующем месяце', expiringStats().next) +
      '</div></div></div>' +

      syncCard +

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

  /* просроченные и с поверкой в следующем месяце */
  function expiringStats() {
    var expired = 0;
    var next = 0;

    var now = new Date();
    var nm = now.getMonth() + 1;
    var ny = now.getFullYear();
    if (nm > 11) { nm = 0; ny++; }

    (DB.poverka || []).forEach(function (p) {
      var d = (typeof DataLoader !== 'undefined' && DataLoader.parseDate)
        ? DataLoader.parseDate(p.valid) : null;
      if (!d) return;

      var today = new Date();
      today.setHours(0, 0, 0, 0);
      if (d < today) { expired++; return; }

      if (d.getMonth() === nm && d.getFullYear() === ny) next++;
    });

    return { expired: expired, next: next };
  }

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

    // синхронизация с сервером
    var syncBtn = document.getElementById('syncGo');

    function runSync() {
      if (syncBtn) {
        syncBtn.disabled = true;
        syncBtn.textContent = 'Проверяю…';
      }
      App.pullRemote().then(function (res) {
        App.renderSyncState(res);
        if (syncBtn) {
          syncBtn.disabled = false;
          syncBtn.textContent = 'Проверить сервер';
        }
        if (res && res.ok && (res.newTo || res.newNotes)) {
          App.toast('Новых записей: ' + ((res.newTo || 0) + (res.newNotes || 0)),
                    'success');
        }
      });
    }

    if (syncBtn) syncBtn.addEventListener('click', runSync);

    // авто-проверка при открытии
    runSync();

    // публикация (только админ)
    if (Auth.isAdmin() && App.bindPublish) {
      App.bindPublish();
    }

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
  };

  /* содержание работ по системе */
  function defaultWorks(system) {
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
  }

  V.to = function () {
    var html = pageHead(
      'Техническое обслуживание',
      'Учёт ТО по системам автоматизации ГРС',
      '<button class="btn btn-ghost" id="toSchedule">График ТО по месяцам</button>');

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
      toPeopleSelect('toWho', 'worker') + '</div>' +
      '<div class="form-group grow"><label class="form-label">Оператор смены</label>' +
      toPeopleSelect('toOperator', 'operator') + '</div>' +
      '</div>' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">' +
      'ППЗ — кто проводил (для пожарной сигнализации)</label>' +
      toPeopleSelect('toPPZ', 'ppz') + '</div>' +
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

    // график ТО
    var schBtn = document.getElementById('toSchedule');
    if (schBtn) {
      schBtn.addEventListener('click', function () {
        App.openSchedule();
      });
    }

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

      // подгружаем график ТО для подсказок
      if (typeof ToPhrase !== 'undefined') {
        ToPhrase.ready().then(function () { refreshKinds(); });
      }

      // при смене даты вид ТО пересчитывается
      var dateInput = document.getElementById('toDate');
      if (dateInput) {
        dateInput.addEventListener('change', refreshKinds);
        dateInput.addEventListener('input', refreshKinds);
      }

      function refreshKinds() {
        var dt = document.getElementById('toDate');
        var month = 0;

        if (dt && dt.value) {
          var mm = /^(\d{4})-(\d{2})/.exec(dt.value);
          if (mm) month = parseInt(mm[2], 10);
        }

        Array.prototype.slice.call(box.querySelectorAll('.to-kind'))
          .forEach(function (el) {
            var sys = el.getAttribute('data-sys');

            // дата не выбрана — вид ТО неизвестен
            if (!month || typeof ToPhrase === 'undefined') {
              el.textContent = 'выберите дату';
              el.className = 'to-kind tag tag-grey';
              return;
            }

            var kinds = ToPhrase.toKindFor(g, sys, month);
            var label = '—';
            if (kinds && kinds.length) {
              label = (ToPhrase.labelForReport)
                ? ToPhrase.labelForReport(kinds)
                : kinds.join(', ');
            }
            el.textContent = label;
            el.className = 'to-kind' + ((kinds && kinds.length)
              ? ' tag tag-green' : ' tag tag-grey');
          });
      }

      // правила «куда писать» должны быть загружены
      var targetsOf = function (nm) {
        return (typeof App !== 'undefined' && App.toTargets)
          ? App.toTargets(nm) : [];
      };

      var rows = systems.map(function (s, i) {
        var name = esc(s.name);
        var targets = targetsOf(s.name);

        // галочки: одна на каждый журнал/формуляр/акт
        var checks = targets.length
          ? targets.map(function (t) {
              return '<label class="to-tgt" style="display:block;' +
                'font-size:11.5px;white-space:nowrap">' +
                '<input type="checkbox" class="to-tgt-chk" ' +
                'data-sys="' + name + '" data-tgt="' + esc(t) + '" checked> ' +
                esc(t) + '</label>';
            }).join('')
          : '<span style="font-size:11px;color:var(--grey-400)">' +
            'только акт вручную</span>';

        return '<tr>' +
          '<td class="chk"><input type="checkbox" class="to-chk" data-sys="' + name + '"></td>' +
          '<td>' + esc(s.name) + '</td>' +
          '<td><span class="to-kind tag tag-grey" data-sys="' + name + '">…</span></td>' +
          '<td>' + checks + '</td>' +
          '<td class="num">' + esc(s.tk) + '</td>' +
          '</tr>';
      }).join('');

      box.innerHTML = '<div class="card" style="margin-top:14px">' +
        '<div class="card-head"><div class="card-title">Системы автоматизации на этой ГРС</div></div>' +
        '<div class="card-body tight"><div class="table-wrap"><table class="data">' +
        '<thead><tr><th class="chk">Отметка</th><th>Система автоматизации</th>' +
        '<th>Вид ТО (по графику)</th>' +
        '<th>Записать в</th>' +
        '<th class="num">Карт ТК</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div></div>' +
        '<div style="font-size:11.5px;color:var(--grey-500);padding:8px 12px">' +
        'Снимите галочку, если запись в этот документ не нужна.</div></div>';

      formCard.style.display = 'block';

      // дата пустая — вид ТО появится после её выбора
      var dtInput = document.getElementById('toDate');
      if (dtInput) dtInput.value = '';
      refreshKinds();
    });

    var submit = document.getElementById('toSubmit');
    if (submit) {
      submit.addEventListener('click', function () {
        var g = sel.value;
        var date = document.getElementById('toDate').value;

        if (!date) {
          return App.toast('Укажите дату проведения ТО', 'error');
        }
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
          // фраза по графику ТО и ППР
          var autoNote = (typeof ToPhrase !== 'undefined')
            ? ToPhrase.phrase(g, sys, date)
            : ('ТОиППР "' + sys + '" выполнено');

          // вид ТО по графику (ТО3, ТО4, ТО5, ТО6)
          var kind = '';
          if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindFor) {
            var ks = ToPhrase.toKindFor(g, sys, monthOf(date));
            if (ks && ks.length) kind = ks.join(', ');
          }

          return Api.to.add({
            grs: g,
            system: sys,
            date: date,
            who: who,
            operator: oper,
            toKind: kind,
            works: defaultWorks(sys),
            conclusion: 'Система работоспособна',
            note: note ? (autoNote + '. ' + note) : autoNote
          });
        })).then(function () {
          submit.disabled = false;
          submit.textContent = 'Провести ТО';

          // доп.данные (вид ТО, работы, заключение) — в localStorage
          App.saveToExtra(g, checked, date);

          // ФИО для ППЗ
          var ppzWho = document.getElementById('toPPZ')
            ? document.getElementById('toPPZ').value : '';
          App._ppzWho = ppzWho;

          // выбранные документы по каждой системе
          var chosen = {};
          Array.prototype.slice.call(
            document.querySelectorAll('.to-tgt-chk:checked'))
            .forEach(function (c) {
              var sys = c.getAttribute('data-sys');
              var tgt = c.getAttribute('data-tgt');
              if (!chosen[sys]) chosen[sys] = [];
              chosen[sys].push(tgt);
            });

          // системы, где выбрана запись в журнал/формуляр
          var toJournal = checked.filter(function (sys) {
            return (chosen[sys] || []).some(function (t) {
              return t !== 'АКТ';
            });
          });

          // системы, где выбран акт
          var toAct = checked.filter(function (sys) {
            return (chosen[sys] || []).indexOf('АКТ') >= 0;
          });

          // автоматическая запись в формуляры и журналы
          if (toJournal.length) {
            App.writeToJournals(g, toJournal, date, who, oper);
          }

          // запись в DOCX-журналы (локальный сервер)
          var chain = toJournal.length
            ? App.fillJournalsDocs(g, toJournal, date, who, oper, ppzWho)
            : Promise.resolve({ written: [] });

          chain
            .then(function (res) {
              var names = (res && res.written) ? res.written : [];
              var msg = 'ТО проведено: ' + checked.length + ' систем';

              if (names.length) {
                msg += ' · записано в: ' + names.join(', ');
              }

              App.toast(msg, 'success');

              // акты — предложить заполнить
              if (toAct.length) {
                App.offerFillActs(g, toAct, date);
              }

              renderToRecent();
            })
            .catch(function () {
              App.toast('ТО проведено: ' + checked.length + ' систем',
                        'success');

              if (toAct.length) {
                App.offerFillActs(g, toAct, date);
              }

              renderToRecent();
            });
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
      actions += '<button class="btn btn-ghost" id="journalPdfActs">' +
        'Печать актов в PDF</button>';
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

      var isAdmin = Auth.isAdmin();

      var rows = arr.map(function (r, i) {
        var chk = isAdmin
          ? '<td class="chk"><input type="checkbox" class="to-remove" ' +
            'data-id="' + esc(r.id || '') + '" ' +
            'data-grs="' + esc(r.grs) + '" ' +
            'data-system="' + esc(r.system) + '" ' +
            'data-date="' + esc(r.date) + '"></td>'
          : '';

        // вид ТО по графику
        var kindLabel = '—';
        if (r.toKind) {
          if (typeof ToPhrase !== 'undefined' && ToPhrase.labelForReport) {
            kindLabel = ToPhrase.labelForReport(
              String(r.toKind).split(/[,\s]+/).filter(Boolean));
          } else {
            kindLabel = r.toKind;
          }
        } else if (typeof ToPhrase !== 'undefined' && ToPhrase.toKindFor) {
          var ks = ToPhrase.toKindFor(r.grs, r.system, monthOf(r.date));
          if (ks && ks.length) kindLabel = ToPhrase.labelForReport(ks);
        }

        return '<tr>' +
          (isAdmin ? chk : '') +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(r.date) + '</td>' +
          '<td>' + esc(r.grs) + '</td>' +
          '<td>' + esc(r.system) + '</td>' +
          '<td><span class="to-kind-tag">' + esc(kindLabel) + '</span></td>' +
          '<td>' + esc(r.who) + '</td>' +
          '<td>' + esc(r.operator) + '</td>' +
          '<td>' + esc(r.note) + '</td></tr>';
      }).join('');

      box.innerHTML = '<div class="table-wrap"><table class="data">' +
        '<thead><tr>' +
        (isAdmin ? '<th class="chk">Убрать</th>' : '') +
        '<th class="num">№</th><th>Дата</th><th>ГРС</th><th>Система</th>' +
        '<th>Вид ТО по графику</th>' +
        '<th>Кто провёл</th><th>Оператор</th>' +
        '<th>Содержание работ</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';

      // обработчик «Убрать запись»
      if (isAdmin) {
        Array.prototype.slice.call(box.querySelectorAll('.to-remove')).forEach(function (c) {
          c.addEventListener('change', function () {
            if (!c.checked) return;
            App.openRemoveToRecord({
              id: c.getAttribute('data-id'),
              grs: c.getAttribute('data-grs'),
              system: c.getAttribute('data-system'),
              date: c.getAttribute('data-date')
            }, function () {
              load();
            }, function () {
              c.checked = false;
            });
          });
        });
      }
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

    // печать созданных актов в PDF
    var pdfBtn = document.getElementById('journalPdfActs');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', function () {
        App.openPrintActsPdf();
      });
    }

    // акты проверки — менеджер (просмотр, заполнение, печать)
    var actsBtn = document.getElementById('journalPrintActs');
    if (actsBtn) {
      actsBtn.addEventListener('click', function () {
        var g = sel.value;
        if (!g) {
          return App.toast('Выберите ГРС — акты привязаны к станции', 'error');
        }
        var acts = DB.actsByGrs[g] || [];
        App.openActsManager(g, acts);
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
        '<thead><tr><th class="num">№</th><th>Инструкция</th>' +
        '<th>Действия</th></tr></thead><tbody>';
      instr.forEach(function (nm, i) {
        var alt = 'Инструкция по эксплуатации  ' + nm + '.pdf';
        var real = (DB.instrFiles && DB.instrFiles[nm]) || alt;
        var url = 'docs/instructions/' + encodeURIComponent(real);

        h += '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(nm) + '</td>' +
          '<td class="doc-actions">' +
          '<button class="btn btn-xs btn-primary instr-open" ' +
          'data-url="' + esc(url) + '" data-title="' + esc(nm) + '">' +
          'Открыть</button> ' +
          '<a class="btn btn-xs btn-ghost" href="' + esc(url) + '" ' +
          'download="' + esc(real) + '">Скачать</a>' +
          '</td></tr>';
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

    /* ---------- последние акты проверки ---------- */
    h += '<div class="card" id="actsCard">' +
      '<div class="card-head">' +
      '<div class="card-title">Акты проверки систем</div>' +
      '<span class="tag tag-grey" id="actsCount"></span></div>' +
      '<div class="card-body tight">' +
      '<div id="actsTable"><div class="empty">Загрузка…</div></div>' +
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

    // акты проверки систем
    loadActsForGrs(g);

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

  /* акты проверки систем по ГРС */
  function loadActsForGrs(grs) {
    var box = document.getElementById('actsTable');
    var cnt = document.getElementById('actsCount');
    if (!box) return;

    var MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
                  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

    var url = (typeof App !== 'undefined' && App.isLocalServer &&
               App.isLocalServer()) ? '/api/list-acts' : 'created_acts.json';

    fetch(url, { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; })
      .then(function (list) {
        // акты: только реальные файлы (реестр может быть устаревшим)
        var rows = (list || []).filter(function (x) {
          return x.grs === grs;
        });

        // один акт = одна запись (DOCX + PDF)
        var seen = {};
        rows = rows.filter(function (x) {
          var k = [x.grs, x.system, x.month, x.year].join('|');
          var isPdf = /\.pdf$/i.test(String(x.file));

          if (!seen[k]) {
            seen[k] = x;
            return true;
          }
          if (isPdf && !/\.pdf$/i.test(String(seen[k].file))) {
            seen[k] = x;
            return true;
          }
          return false;
        });

        if (!rows.length) {
          box.innerHTML = '<div class="empty">Актов проверки для этой ГРС нет</div>';
          if (cnt) cnt.textContent = '';
          return;
        }

        rows.sort(function (a, b) {
          if (a.year !== b.year) return b.year - a.year;
          if (a.month !== b.month) return b.month - a.month;
          return String(a.system).localeCompare(String(b.system), 'ru');
        });

        var html = '<div class="table-wrap"><table class="data">' +
          '<thead><tr><th class="num">№</th><th>Система</th>' +
          '<th>Месяц</th><th>Год</th><th>Акт</th></tr></thead><tbody>';

        rows.forEach(function (x, i) {
          var mon = MONTHS[x.month - 1] || '';

          var u = 'created/' +
            encodeURIComponent('Акты проверки по ГРС') + '/' +
            encodeURIComponent(String(x.year)) + '/' +
            encodeURIComponent(x.grs) + '/' +
            encodeURIComponent(mon) + '/' +
            encodeURIComponent(x.file);

          var isPdf = /\.pdf$/i.test(x.file);

          html += '<tr>' +
            '<td class="num">' + (i + 1) + '</td>' +
            '<td>' + esc(x.system) + '</td>' +
            '<td>' + esc(mon) + '</td>' +
            '<td>' + x.year + '</td>' +
            '<td><a href="' + esc(u) + '" data-title="' +
            esc(x.file) + '">' +
            (isPdf ? 'Открыть PDF' : 'Открыть') + '</a></td>' +
            '</tr>';
        });

        html += '</tbody></table></div>';
        box.innerHTML = html;
        if (cnt) cnt.textContent = rows.length + ' актов';

        if (typeof DocView !== 'undefined' && DocView.bind) {
          DocView.bind(box);
        }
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
      var fileUrl = staticUrl || '';

      return '<tr data-path="' + esc(path) + '">' +
        '<td class="num">' + n + '</td>' +
        '<td>' + esc(title) + '</td>' +
        '<td><span class="tag tag-grey">' + esc(format) + '</span></td>' +
        '<td>' + (fileUrl
          ? '<a href="' + esc(fileUrl) + '" download>Скачать</a>'
          : '<span style="color:var(--grey-400)">нет файла</span>') + '</td>' +
        '<td class="doc-actions">' +
        (fileUrl
          ? '<button class="btn btn-xs btn-primary doc-view" ' +
            'data-url="' + esc(fileUrl) + '" ' +
            'data-title="' + esc(title) + '">Просмотр</button> '
          : '') +
        (fileUrl
          ? '<button class="btn btn-xs btn-ghost doc-edit" ' +
            'data-url="' + esc(fileUrl) + '" ' +
            'data-title="' + esc(title) + '">Внести изменения</button>'
          : '') +
        (extra || '') +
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
        var cu = Api.files.url(p);

        h += '<tr data-path="' + esc(p) + '">' +
          '<td class="num">' + (i + 1) + '</td>' +
          '<td>' + esc(r.folder) + '</td>' +
          '<td>' + docLink(p, null, r.name) + '</td>' +
          '<td class="doc-actions">' +
          '<button class="btn btn-xs btn-primary doc-view" ' +
          'data-url="' + esc(cu) + '" data-title="' + esc(r.name) +
          '">Просмотр</button> ' +
          '<button class="btn btn-xs btn-ghost doc-edit" ' +
          'data-url="' + esc(cu) + '" data-title="' + esc(r.name) +
          '">Внести изменения</button>' +
          '</td></tr>';
      });
      h += '</tbody></table></div></div>';
    }

    h += '</div></div>';
    return h;
  }

  /* ---------- обработчики редактирования документов ---------- */
  function bindDocActions(box, g) {
    // инструкции — просмотр PDF с масштабом
    Array.prototype.slice.call(box.querySelectorAll('.instr-open'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          App.openInstruction(
            b.getAttribute('data-url'),
            b.getAttribute('data-title'));
        });
      });

    var addBtn = document.getElementById('docAddBtn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        App.openDocUpload(g, null, function () {
          App.reloadDocs(g);
        });
      });
    }

    // просмотр — PDF-вид исходного файла, только чтение
    Array.prototype.slice.call(box.querySelectorAll('.doc-view')).forEach(function (b) {
      b.addEventListener('click', function () {
        App.previewDoc(
          b.getAttribute('data-url'),
          b.getAttribute('data-title'));
      });
    });

    // внести изменения — открыть оригинал из папки
    Array.prototype.slice.call(box.querySelectorAll('.doc-edit')).forEach(function (b) {
      b.addEventListener('click', function () {
        App.editDoc(
          b.getAttribute('data-url'),
          b.getAttribute('data-title'));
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
        '<button class="btn btn-ghost" id="povExpiry">Окончание поверки</button>' +
        '<button class="btn btn-ghost" id="povMove">Перемещение СИ</button>' +
        '<button class="btn btn-ghost" id="povNewGrs">Перечень ГРС</button>' +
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
    var expBtn = document.getElementById('povExpiry');
    if (expBtn) {
      expBtn.addEventListener('click', function () { openExpiryModal(); });
    }

    var moveBtn = document.getElementById('povMove');
    if (moveBtn) {
      moveBtn.addEventListener('click', function () {
        openMoveDevices(function () { App.reloadDevices().then(function () {
          App.go('poverka');
        }); });
      });
    }

    var grsBtn = document.getElementById('povNewGrs');
    if (grsBtn) {
      grsBtn.addEventListener('click', openGrsList);
    }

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
  /* место установки прибора из si_comments.json */
  function commentOf(map, dev) {
    var rec = (map || {})[String(dev.serial || '')];
    if (!rec) return '';
    if (typeof rec === 'string') return rec;
    return String(rec.comment || '');
  }

  /* ============================================================
     ПЕРЕМЕЩЕНИЕ СИ МЕЖДУ ГРС
     ============================================================ */
  function openMoveDevices(onDone) {
    App.loadSiComments().catch(function () { return {}; });

    var body =
      '<div id="mvFilters" class="mv-filters">' +
      '<div class="form-row">' +
      '<div class="form-group grow"><label class="form-label">Наименование СИ</label>' +
      '<input type="text" class="input" id="mvName" placeholder="поиск"></div>' +
      '<div class="form-group"><label class="form-label">Зав. №</label>' +
      '<input type="text" class="input" id="mvSerial" placeholder="номер"></div>' +
      '<div class="form-group"><label class="form-label">Тип</label>' +
      '<input type="text" class="input" id="mvType" placeholder="тип"></div>' +
      '</div>' +
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label">ГРС</label>' +
      '<select class="select" id="mvGrs">' + grsOptions('', 'Все ГРС') + '</select></div>' +
      '<div class="form-group grow"><label class="form-label">Место установки</label>' +
      '<input type="text" class="input" id="mvPlace" placeholder="операторная, котельная…"></div>' +
      '<div class="form-group"><label class="form-label">&nbsp;</label>' +
      '<button class="btn btn-ghost" id="mvReset">Сброс</button></div>' +
      '</div></div>' +
      '<div class="card" style="margin-top:10px"><div class="card-head">' +
      '<div class="card-title" id="mvInfo">—</div>' +
      '<div style="font-size:12px;color:var(--grey-500)">' +
      'отметьте приборы, выберите ГРС и нажмите «Переместить»</div></div>' +
      '<div class="card-body tight"><div id="mvTable"></div></div></div>' +
      '<div class="form-row" style="margin-top:12px">' +
      '<div class="form-group grow"><label class="form-label">Переместить в ГРС</label>' +
      '<select class="select" id="mvTarget"><option value="">— выберите ГРС —</option>' +
      grsOptions('') + '</select></div>' +
      '<div class="form-group"><label class="form-label">&nbsp;</label>' +
      '<button class="btn btn-primary" id="mvDo" disabled>Переместить</button></div>' +
      '</div>';

    App.openModal({
      title: 'Перемещение СИ',
      body: body,
      wide: true,
      extraWide: true,
      footer: '<button class="btn btn-ghost" id="mvClose">Закрыть</button>',
      after: function () {
        document.getElementById('mvClose')
          .addEventListener('click', App.closeModal);

        function draw() {
          var q = function (id) {
            var el = document.getElementById(id);
            return el ? String(el.value || '').trim().toLowerCase() : '';
          };

          var name = q('mvName');
          var serial = q('mvSerial');
          var type = q('mvType');
          var grsSel = document.getElementById('mvGrs').value;
          var place = q('mvPlace');

          var comments = App.siComments || {};

          var arr = DB.poverka.filter(function (p) {
            if (grsSel && p._grs !== grsSel) return false;
            if (name && String(p.name || '').toLowerCase().indexOf(name) < 0) return false;
            if (serial && String(p.serial || '').toLowerCase().indexOf(serial) < 0) return false;
            if (type && String(p.type || '').toLowerCase().indexOf(type) < 0) return false;

            var cm = commentOf(comments, p);
            if (place && cm.toLowerCase().indexOf(place) < 0) return false;

            return true;
          });

          document.getElementById('mvInfo').textContent =
            'Приборов: ' + arr.length;

          var box = document.getElementById('mvTable');

          if (!arr.length) {
            box.innerHTML = emptyState('Ничего не найдено');
            return;
          }

          var limited = arr.slice(0, 400);

          var rows = limited.map(function (p, i) {
            var id = String(p.id || p.serial || '');
            var cm = commentOf(App.siComments || {}, p);

            return '<tr data-id="' + esc(id) + '">' +
              '<td class="chk"><input type="checkbox" class="mv-chk" ' +
              'data-id="' + esc(id) + '"></td>' +
              '<td class="num">' + (i + 1) + '</td>' +
              '<td>' + esc(p.name) + '</td>' +
              '<td class="mono">' + esc(p.serial) + '</td>' +
              '<td>' + esc(p.type) + '</td>' +
              '<td>' + esc(p._grs || '—') + '</td>' +
              '<td>' + esc(cm || '—') + '</td>' +
              '</tr>';
          }).join('');

          box.innerHTML = '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th class="chk"><input type="checkbox" id="mvAll"></th>' +
            '<th class="num">№</th><th>Наименование СИ</th><th>Зав. №</th>' +
            '<th>Тип</th><th>ГРС</th><th>Место установки</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
            (arr.length > 400
              ? '<div class="empty">Показаны первые 400 из ' + arr.length + '</div>'
              : '');

          var all = document.getElementById('mvAll');
          if (all) {
            all.addEventListener('change', function () {
              Array.prototype.slice.call(
                box.querySelectorAll('.mv-chk')).forEach(function (c) {
                c.checked = all.checked;
              });
              syncBtn();
            });
          }

          Array.prototype.slice.call(box.querySelectorAll('.mv-chk'))
            .forEach(function (c) {
              c.addEventListener('change', syncBtn);
            });

          syncBtn();

          function syncBtn() {
            var n = box.querySelectorAll('.mv-chk:checked').length;
            var btn = document.getElementById('mvDo');
            btn.disabled = !(n > 0 && document.getElementById('mvTarget').value);
            btn.textContent = n ? ('Переместить (' + n + ')') : 'Переместить';
          }
        }

        ['mvName', 'mvSerial', 'mvType', 'mvPlace'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.addEventListener('input', draw);
        });

        ['mvGrs'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.addEventListener('change', draw);
        });

        // смена ГРС-получателя не должна сбрасывать отметки
        var tgt = document.getElementById('mvTarget');
        if (tgt) {
          tgt.addEventListener('change', function () {
            var n = document.querySelectorAll('.mv-chk:checked').length;
            var btn = document.getElementById('mvDo');
            btn.disabled = !(n > 0 && tgt.value);
            btn.textContent = n ? ('Переместить (' + n + ')') : 'Переместить';
          });
        }

        document.getElementById('mvReset').addEventListener('click', function () {
          ['mvName', 'mvSerial', 'mvType', 'mvPlace'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.value = '';
          });
          document.getElementById('mvGrs').value = '';
          draw();
        });

        document.getElementById('mvDo').addEventListener('click', function () {
          var target = document.getElementById('mvTarget').value;
          var ids = Array.prototype.slice.call(
            document.querySelectorAll('.mv-chk:checked'))
            .map(function (c) { return c.getAttribute('data-id'); })
            .filter(Boolean);

          if (!target) return App.toast('Выберите ГРС', 'error');
          if (!ids.length) return App.toast('Отметьте приборы', 'error');

          openMoveConfirm(ids, target, function () {
            App.closeModal();
            if (typeof onDone === 'function') onDone();
          });
        });

        draw();

        // места установки подтянутся чуть позже
        App.loadSiComments().then(function () { draw(); })
          .catch(function () {});
      }
    });
  }

  /* ---------- подтверждение перемещения ---------- */
  function openMoveConfirm(ids, target, onDone) {
    var need = (Store.getPasswords().Admin) || '88888888';

    App.openModal({
      title: 'Переместить приборы',
      body: '<p style="font-size:13px;line-height:1.6;margin-bottom:12px">' +
        'Приборов: <strong>' + ids.length + '</strong><br>' +
        'Новая ГРС: <strong>' + esc(target) + '</strong></p>' +
        '<div class="form-group"><label class="form-label">' +
        'Пароль администратора</label>' +
        '<input type="password" class="input" id="mvPwd" ' +
        'autocomplete="off"></div>',
      footer: '<button class="btn btn-ghost" id="mvCancel">Отмена</button>' +
              '<button class="btn btn-primary" id="mvOk">Переместить</button>',
      after: function () {
        var pwd = document.getElementById('mvPwd');
        pwd.focus();

        document.getElementById('mvCancel')
          .addEventListener('click', App.closeModal);

        document.getElementById('mvOk').addEventListener('click', function () {
          if (pwd.value !== need) {
            App.toast('Неверный пароль', 'error');
            pwd.value = '';
            pwd.focus();
            return;
          }

          var btn = document.getElementById('mvOk');
          btn.disabled = true;
          btn.textContent = 'Перемещение…';

          var n = 0;

          ids.forEach(function (id) {
            var dev = DataLoader.findDevice(id);
            var obj = 'ГРС ' + target;

            Store.applyDeviceOverride(id, {
              grs: target,
              object: obj
            });

            // в облако — если настроено
            if (typeof Api !== 'undefined' && Api.devices && Api.devices.update) {
              Api.devices.update(id, { grs: target, object: obj })
                .catch(function () {});
            }

            if (dev) { dev._grs = target; dev.grs = target; dev.object = obj; }
            n++;
          });

          App.toast('Перемещено приборов: ' + n, 'success');
          App.closeModal();

          if (typeof onDone === 'function') onDone();
        });
      }
    });
  };

  /* ---------- перечень ГРС ---------- */
  function openGrsList() {
    App.openModal({
      title: 'Перечень ГРС',
      body: '<div class="form-row" style="margin-bottom:12px">' +
        '<div class="form-group grow"><label class="form-label">' +
        'Добавить ГРС</label>' +
        '<input type="text" class="input" id="glNew" ' +
        'placeholder="например: Ботаника"></div>' +
        '<div class="form-group"><label class="form-label">&nbsp;</label>' +
        '<button class="btn btn-primary" id="glAdd">Добавить</button></div>' +
        '</div>' +
        '<div id="glTable"><div class="empty">Загрузка…</div></div>',
      wide: true,
      footer: '<button class="btn btn-ghost" id="glClose">Закрыть</button>',
      after: function () {
        document.getElementById('glClose')
          .addEventListener('click', App.closeModal);

        function draw() {
          var box = document.getElementById('glTable');
          var base = (DB.raw && DB.raw.grs) || [];
          var extra = (typeof Store !== 'undefined' && Store.extraGrs)
            ? Store.extraGrs() : [];

          var list = DB.grs.slice().sort(function (a, b) {
            return String(a).localeCompare(String(b), 'ru');
          });

          if (!list.length) {
            box.innerHTML = '<div class="empty">ГРС нет</div>';
            return;
          }

          var rows = list.map(function (g, i) {
            var isBase = base.indexOf(g) >= 0;
            var isExtra = extra.indexOf(g) >= 0;
            var devs = (DB.byGrs[g] || []).length;

            var del = '<button class="btn btn-xs btn-ghost gl-del" ' +
              'data-grs="' + esc(g) + '" data-base="' + (isBase ? '1' : '') + '" ' +
              'style="color:#C00000">Удалить</button>';

            return '<tr>' +
              '<td class="num">' + (i + 1) + '</td>' +
              '<td><strong>' + esc(g) + '</strong></td>' +
              '<td class="num">' + devs + '</td>' +
              '<td>' + (isExtra ? '<span class="tag tag-green">добавлена</span>'
                                : '<span class="tag tag-grey">база</span>') +
              '</td>' +
              '<td class="doc-actions">' + del + '</td>' +
              '</tr>';
          }).join('');

          box.innerHTML = '<div class="table-wrap"><table class="data">' +
            '<thead><tr><th class="num">№</th><th>ГРС</th>' +
            '<th class="num">Приборов</th><th>Источник</th>' +
            '<th>Действия</th></tr></thead><tbody>' + rows +
            '</tbody></table></div>';

          Array.prototype.slice.call(box.querySelectorAll('.gl-del'))
            .forEach(function (b) {
              b.addEventListener('click', function () {
                var g = b.getAttribute('data-grs');
                var n = (DB.byGrs[g] || []).length;

                if (n > 0) {
                  return App.toast(
                    'Нельзя удалить: на ГРС ' + g + ' числится приборов — ' + n,
                    'error');
                }

                if (!confirm('Удалить ГРС «' + g + '» из перечня?')) return;

                var isBase = b.getAttribute('data-base') === '1';

                if (isBase) {
                  Store.hideGrs(g);
                } else {
                  Store.removeGrs(g);
                }

                var idx = DB.grs.indexOf(g);
                if (idx >= 0) DB.grs.splice(idx, 1);

                App.toast('ГРС удалена: ' + g, 'success');
                draw();
              });
            });
        }

        document.getElementById('glAdd').addEventListener('click', function () {
          var inp = document.getElementById('glNew');
          var n = String(inp.value || '').trim();

          if (!n) return App.toast('Укажите название', 'error');
          if (DB.grs.indexOf(n) >= 0) return App.toast('Такая ГРС уже есть', 'error');

          Store.addGrs(n);
          if (DB.grs.indexOf(n) < 0) DB.grs.push(n);

          inp.value = '';
          App.toast('ГРС добавлена: ' + n, 'success');
          draw();
        });

        document.getElementById('glNew').addEventListener('keydown', function (e) {
          if (e.key === 'Enter') document.getElementById('glAdd').click();
        });

        draw();
      }
    });
  }

  /* окно «Окончание срока поверки» — открывается из вкладки Поверка */
  function openExpiryModal() {
    var actions = [10, 20, 30, 60, 90].map(function (d) {
      return '<button class="btn btn-ghost btn-sm exp-btn" data-days="' + d +
        '">' + d + ' дней</button>';
    }).join('') +
      '<button class="btn btn-ghost btn-sm exp-btn" data-days="expired">Просрочено</button>' +
      '<button class="btn btn-ghost btn-sm exp-btn" data-days="none">Поверка отсутствует</button>';

    var body = '<div class="exp-actions" style="display:flex;flex-wrap:wrap;gap:6px;' +
      'margin-bottom:12px">' + actions + '</div>' +
      '<div class="card"><div class="card-head">' +
      '<div class="card-title" id="expInfo">Выберите период</div></div>' +
      '<div class="card-body tight"><div id="expTable">' +
      emptyState('Выберите срок') + '</div></div></div>';

    App.openModal({
      title: 'Окончание срока поверки',
      body: body,
      wide: true,
      footer: '<button class="btn btn-ghost" id="expClose">Закрыть</button>',
      after: function () {
        document.getElementById('expClose')
          .addEventListener('click', App.closeModal);

        Array.prototype.slice.call(
          document.querySelectorAll('.exp-btn')).forEach(function (b) {
          b.addEventListener('click', function () {
            Array.prototype.slice.call(
              document.querySelectorAll('.exp-btn')).forEach(function (x) {
              x.classList.remove('btn-primary');
              x.classList.add('btn-ghost');
            });
            b.classList.remove('btn-ghost');
            b.classList.add('btn-primary');
            drawExpiry(b.getAttribute('data-days'));
          });
        });
      }
    });
  }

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

    // комментарии (место установки) из базы
    if (typeof App !== 'undefined' && App.loadSiComments) {
      App.loadSiComments().then(function () {
        if (sel && sel.value) draw();
      });
    }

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
          '<td>' + (function () {
            var cm = (typeof App !== 'undefined' && App.siCommentOf)
              ? App.siCommentOf(p.serial, p.name) : null;
            if (!cm || !cm.comment) {
              return '<span style="color:var(--grey-400)">—</span>';
            }
            return esc(cm.comment);
          })() + '</td>' +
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
        '<th>Тип СИ</th><th>Место установки</th>' +
        '<th>Госреестр</th><th>Дата поверки</th><th>Действительна до</th>' +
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
  /* варианты ГРС для выпадающего списка */
  function grsOptionsFor(selected) {
    var list = (typeof DB !== 'undefined' && DB.grs) ? DB.grs : [];
    return list.map(function (g) {
      return '<option value="' + esc(g) + '"' +
        (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>';
    }).join('');
  }

  /* ============================================================
     ДАННЫЕ ДЛЯ АКТОВ
     ============================================================ */
  V.actpeople = function () {
    if (!Auth.isAdmin()) {
      return pageHead('Данные для актов', '') +
        emptyState('Доступ только для администратора');
    }

    var data = ActPeople.all();

    var blocks = ActPeople.ROLES.map(function (r) {
      var people = data[r.id] || [];

      var rows = people.length
        ? people.map(function (p, i) {
            return '<div class="ap-person" data-role="' + esc(r.id) +
              '" data-id="' + esc(p.id) + '">' +
              '<div class="ap-main-col">' +
              (i === 0
                ? '<span class="ap-star" title="Основной">★</span>'
                : '<button class="ap-make-main" data-role="' + esc(r.id) +
                  '" data-id="' + esc(p.id) +
                  '" title="Сделать основным">☆</button>') +
              '</div>' +
              '<input type="text" class="input ap-pos" data-role="' + esc(r.id) +
              '" data-id="' + esc(p.id) + '" value="' + esc(p.pos) +
              '" placeholder="должность">' +
              '<input type="text" class="input ap-fio" data-role="' + esc(r.id) +
              '" data-id="' + esc(p.id) + '" value="' + esc(p.fio) +
              '" placeholder="Фамилия И.О.">' +
              (r.grs
                ? '<select class="select ap-grs" data-role="' + esc(r.id) +
                  '" data-id="' + esc(p.id) + '">' +
                  '<option value="">— все ГРС —</option>' +
                  grsOptionsFor(p.grs) +
                  '</select>'
                : '') +
              '<button class="ap-remove" data-role="' + esc(r.id) +
              '" data-id="' + esc(p.id) + '" title="Удалить">×</button>' +
              '</div>';
          }).join('')
        : '<div class="ap-empty">Пока никого нет — нажмите «Добавить»</div>';

      return '<div class="ap-card">' +
        '<div class="ap-head">' +
        '<div>' +
        '<div class="ap-name">' + esc(r.name) +
        (people.length ? ' <span class="ap-cnt">' + people.length + '</span>' : '') +
        '</div>' +
        '<div class="ap-hint">' + esc(r.hint) + '</div>' +
        '</div>' +
        '<button class="btn btn-sm btn-primary ap-add" data-role="' +
        esc(r.id) + '">+ Добавить</button>' +
        '</div>' +

        '<div class="ap-people">' + rows + '</div>' +

        (people.length > 1
          ? '<div class="ap-note">★ — основной, подставляется в акт ' +
            'автоматически. Нажмите ☆, чтобы выбрать другого.</div>'
          : '') +
        '</div>';
    }).join('');

    var ready = ActPeople.isReady();

    var html = pageHead('Данные для актов',
      'Должности и ФИО подставляются при составлении актов проверки');

    html += '<div class="card"><div class="card-body">' +
      '<div class="fgis-intro">' +
      'Для каждой роли можно добавить <strong>несколько человек</strong>. ' +
      'Первый в списке (★) подставляется в акт автоматически — ' +
      'при заполнении акта можно выбрать другого.' +
      '</div>' +

      (!ready
        ? '<div class="ap-warn">Не заполнены обязательные: ' +
          '«Ответственный» и «Исполнитель работ» — без них нельзя создать акт.' +
          '</div>'
        : '<div class="ap-ok">Всё готово к созданию актов</div>') +

      '<div class="ap-list">' + blocks + '</div>' +
      '</div></div>';

    return html;
  };

  V.afterActpeople = function () {
    if (!Auth.isAdmin()) return;

    // изменение полей
    Array.prototype.slice.call(document.querySelectorAll('.ap-pos, .ap-fio'))
      .forEach(function (inp) {
        inp.addEventListener('change', function () {
          var role = inp.getAttribute('data-role');
          var id = inp.getAttribute('data-id');
          var pos = document.querySelector(
            '.ap-pos[data-role="' + role + '"][data-id="' + id + '"]');
          var fio = document.querySelector(
            '.ap-fio[data-role="' + role + '"][data-id="' + id + '"]');
          ActPeople.update(role, id, pos ? pos.value : '', fio ? fio.value : '');
        });
        inp.addEventListener('blur', function () {
          inp.dispatchEvent(new Event('change'));
        });
      });

    // выпадающий список ГРС у оператора
    Array.prototype.slice.call(document.querySelectorAll('.ap-grs'))
      .forEach(function (sel) {
        sel.addEventListener('change', function () {
          var role = sel.getAttribute('data-role');
          var id = sel.getAttribute('data-id');
          var pos = document.querySelector(
            '.ap-pos[data-role="' + role + '"][data-id="' + id + '"]');
          var fio = document.querySelector(
            '.ap-fio[data-role="' + role + '"][data-id="' + id + '"]');
          ActPeople.update(role, id, pos ? pos.value : '',
                           fio ? fio.value : '', sel.value);
          App.toast(sel.value ? ('Привязан к ' + sel.value) : 'Все ГРС',
                    'success');
        });
      });

    // добавить
    Array.prototype.slice.call(document.querySelectorAll('.ap-add'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          ActPeople.add(b.getAttribute('data-role'), '', '');
          App.render();
          App.toast('Добавлено — впишите должность и ФИО', 'success');
        });
      });

    // удалить
    Array.prototype.slice.call(document.querySelectorAll('.ap-remove'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          var role = b.getAttribute('data-role');
          var id = b.getAttribute('data-id');
          if (!confirm('Удалить этого человека из списка?')) return;
          ActPeople.remove(role, id);
          App.render();
          App.toast('Удалено', 'success');
        });
      });

    // сделать основным
    Array.prototype.slice.call(document.querySelectorAll('.ap-make-main'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          ActPeople.makeMain(b.getAttribute('data-role'), b.getAttribute('data-id'));
          App.render();
          App.toast('Выбран основным', 'success');
        });
      });
  };

  /* ============================================================
     ДАННЫЕ НА ОТПРАВКУ
     ============================================================ */
  V.outbox = function () {
    var list = (typeof Offline !== 'undefined') ? Offline.list() : [];
    var online = (typeof Offline !== 'undefined') ? Offline.isOnline() : true;

    var actions = '<button class="btn btn-primary" id="obFlush"' +
      (list.length ? '' : ' disabled') + '>Отправить все</button>' +
      (list.length
        ? '<button class="btn btn-ghost" id="obClear">Очистить</button>'
        : '');

    var html = pageHead('Данные на отправку',
      'Записи, которые не удалось отправить на сервер', actions);

    html += '<div class="card"><div class="card-body">' +
      '<div class="ob-status ' + (online ? 'on' : 'off') + '">' +
      (online
        ? 'Связь есть — записи отправляются автоматически'
        : 'Нет связи — записи сохранены и уйдут, когда появится интернет') +
      '</div></div></div>';

    if (!list.length) {
      html += '<div class="card"><div class="card-body">' +
        emptyState('Все данные отправлены') + '</div></div>';
      return html;
    }

    html += '<div class="card"><div class="card-head">' +
      '<div class="card-title">В очереди: ' + list.length + '</div>' +
      '</div><div class="card-body tight">' +
      '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th class="num">№</th><th>Дата</th><th>Тип</th><th>Содержание</th>' +
      '<th>Попыток</th><th>Действие</th>' +
      '</tr></thead><tbody>';

    list.forEach(function (x, i) {
      var d = new Date(x.created);
      var dateStr = d.toLocaleDateString('ru-RU') + ' ' +
        d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

      var typeLabel = x.type === 'note' ? 'Замечание'
        : (x.type === 'to' ? 'ТО' : 'Запись');

      var content = '';
      if (x.payload) {
        content = x.payload.text || x.payload.note ||
          (x.payload.grs ? 'ГРС ' + x.payload.grs : '') || '';
      }

      html += '<tr>' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td>' + esc(dateStr) + '</td>' +
        '<td>' + esc(typeLabel) + '</td>' +
        '<td>' + esc(String(content).slice(0, 90)) + '</td>' +
        '<td>' + (x.tries || 0) + '</td>' +
        '<td><button class="btn btn-xs btn-ghost ob-del" data-id="' +
        esc(x.id) + '">Удалить</button></td>' +
        '</tr>';
    });

    html += '</tbody></table></div></div></div>';

    return html;
  };

  V.afterOutbox = function () {
    var flushBtn = document.getElementById('obFlush');
    var clearBtn = document.getElementById('obClear');

    if (flushBtn) {
      flushBtn.addEventListener('click', function () {
        if (typeof Offline === 'undefined') return;
        flushBtn.disabled = true;
        flushBtn.textContent = 'Отправляю…';

        Offline.flush().then(function (r) {
          if (r.sent > 0) {
            App.toast('Отправлено: ' + r.sent, 'success');
          }
          if (r.left > 0) {
            App.toast('Осталось: ' + r.left, 'error');
          }
          App.render();
        });
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!confirm('Очистить очередь? Записи будут потеряны.')) return;
        Offline.clear();
        App.toast('Очередь очищена', 'success');
        App.render();
      });
    }

    Array.prototype.slice.call(document.querySelectorAll('.ob-del'))
      .forEach(function (b) {
        b.addEventListener('click', function () {
          Offline.remove(b.getAttribute('data-id'));
          App.render();
        });
      });
  };

  V.passwords = function () {
    if (!Auth.isAdmin()) {
      return pageHead('Безопасность', '') + emptyState('Доступ только для администратора');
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

    var html = pageHead('Безопасность', 'Пароли, публикация, база документов и версия');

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

    // админу — публикация на интернет-сайт и в приложение
    var publishCard = '';
    if (Auth.isAdmin()) {
      publishCard =
        '<div class="card" id="publishCard">' +
        '<div class="card-head">' +
        '<div class="card-title">Публикация</div>' +
        '<span class="tag tag-orange">только админ</span>' +
        '</div><div class="card-body">' +
        '<p style="font-size:12.5px;color:var(--grey-700);line-height:1.6;' +
        'margin-bottom:14px">' +
        'Отправить все изменения из <b>локального сайта</b> на сайт ' +
        '<b>в интернете</b> и собрать <b>новую версию приложения</b>.' +
        '</p>' +
        '<div class="form-row" style="margin-bottom:12px">' +
        '<div class="form-group grow">' +
        '<label class="form-label">Что изменилось</label>' +
        '<input type="text" class="input" id="pubNotes" ' +
        'placeholder="Например: новая вкладка «Данные на отправку»"></div>' +
        '</div>' +
        '<div class="pub-ver" id="pubVer"></div>' +
        '<div class="page-actions">' +
        '<button class="btn btn-primary" id="pubGo">' +
        'Отправить на сайт и в приложение</button>' +
        '<button class="btn btn-ghost" id="pubGoWeb">' +
        'Только на сайт</button>' +
        '</div>' +
        '<div id="pubLog" class="pub-log"></div>' +
        '</div></div>';
    }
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

    // публикация и база документов
    html += publishCard + adminDocs;

    // версия приложения
    html += '<div class="card" id="verCard"><div class="card-head">' +
      '<div class="card-title">Версия приложения</div>' +
      '<span class="tag tag-green">обновление</span></div>' +
      '<div class="card-body">' +
      AppVersion.cardHtml() +
      '</div></div>';

    // кэш сайта
    html += '<div class="card" id="cacheCard"><div class="card-head">' +
      '<div class="card-title">Кэш сайта</div>' +
      '<span class="tag tag-orange">если не видно изменений</span></div>' +
      '<div class="card-body">' +
      '<p style="font-size:12.5px;color:var(--grey-700);line-height:1.6;' +
      'margin-bottom:14px">' +
      'Сайт сохраняет копии файлов на устройстве, чтобы работать без интернета. ' +
      'Если после обновления видны старые данные — очистите кэш и обновите страницу.' +
      '</p>' +
      '<div class="page-actions">' +
      '<button class="btn btn-primary" id="cacheClear">' +
      'Очистить кэш и обновить</button>' +
      '</div>' +
      '<div id="cacheInfo" style="margin-top:12px;font-size:12px;' +
      'color:var(--grey-500)"></div>' +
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

    // очистка кэша
    var cacheBtn = document.getElementById('cacheClear');
    if (cacheBtn) {
      cacheBtn.addEventListener('click', function () {
        cacheBtn.disabled = true;
        cacheBtn.textContent = 'Очищаю…';
        App.clearSiteCache().then(function () {
          App.toast('Кэш очищен, страница обновится', 'success');
          setTimeout(function () { location.reload(); }, 900);
        });
      });
    }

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

    // публикация
    if (Auth.isAdmin() && App.bindPublish) {
      App.bindPublish();
    }

    // версия приложения
    if (typeof AppVersion !== 'undefined' && AppVersion.bind) {
      AppVersion.bind(document.getElementById('verCard'));
    }

    // база документов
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
  /* выпадающий список из «Данных для актов» */
  function toPeopleSelect(id, roleId) {
    var opts = (typeof ActPeople !== 'undefined')
      ? ActPeople.options(roleId) : [];

    if (!opts.length) {
      return '<input type="text" class="input" id="' + id +
        '" placeholder="Фамилия И.О.">';
    }

    return '<select class="select" id="' + id + '">' +
      opts.map(function (o, i) {
        return '<option value="' + esc(o.value) + '"' +
          (i === 0 ? ' selected' : '') + '>' + esc(o.label) + '</option>';
      }).join('') + '</select>';
  }

  /* месяц из даты */
  function monthOf(d) {
    if (!d) return new Date().getMonth() + 1;
    var m = /^(\d{4})-(\d{2})/.exec(String(d));
    if (m) return parseInt(m[2], 10);
    m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(String(d));
    if (m) return parseInt(m[2], 10);
    return new Date().getMonth() + 1;
  };

  global.Views = V;
})(window);
