/* ============================================================
   Просмотр документов внутри приложения
   • PDF   — через PDF.js (постранично, масштаб, поиск страницы)
   • Word  — через mammoth
   • Excel — через SheetJS
   Работает без интернета: все библиотеки лежат локально.
   ============================================================ */
(function (global) {
  'use strict';

  var pdfDoc = null;
  var pdfPage = 1;
  var pdfScale = 1.0;
  var pdfTitle = '';
  var currentBlobUrl = null;

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function extOf(url) {
    var clean = String(url).split('?')[0].split('#')[0];
    var m = /\.([a-z0-9]+)$/i.exec(clean);
    return m ? m[1].toLowerCase() : '';
  }

  function fileNameOf(url) {
    var clean = String(url).split('?')[0].split('#')[0];
    var parts = clean.split('/');
    var last = parts[parts.length - 1] || '';
    try {
      return decodeURIComponent(last);
    } catch (e) {
      return last;
    }
  }

  /* ---------- инициализация PDF.js ---------- */
  function initPdfJs() {
    if (!global.pdfjsLib) return false;
    if (global.pdfjsLib.__grsReady) return true;

    try {
      // worker лежит рядом, локально — интернет не нужен
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      global.pdfjsLib.__grsReady = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- каркас окна ---------- */
  function openShell(title, bodyHtml, footerHtml) {
    var body =
      '<div class="docview">' +
        '<div class="docview-bar">' +
          '<span class="docview-name">' + esc(title) + '</span>' +
          '<span class="docview-tools" id="dvTools"></span>' +
        '</div>' +
        '<div class="docview-body" id="dvBody">' + bodyHtml + '</div>' +
      '</div>';

    global.App.openModal({
      title: 'Документ',
      body: body,
      wide: true,
      footer: footerHtml ||
        '<button class="btn btn-ghost" id="dvClose">Закрыть</button>',
      after: function () {
        var btn = document.getElementById('dvClose');
        if (btn) btn.addEventListener('click', global.App.closeModal);
      }
    });
  }

  function cleanup() {
    if (currentBlobUrl) {
      try { URL.revokeObjectURL(currentBlobUrl); } catch (e) {}
      currentBlobUrl = null;
    }
    if (pdfDoc) {
      try { pdfDoc.destroy(); } catch (e) {}
      pdfDoc = null;
    }
  }

  /* ---------- PDF ---------- */
  function openPdf(url, title) {
    if (!initPdfJs()) {
      return showFallback(url, title, 'Не удалось загрузить просмотрщик PDF');
    }

    pdfTitle = title;
    pdfPage = 1;
    pdfScale = 1.0;

    openShell(title,
      '<div class="dv-center"><div class="dv-spinner"></div>' +
      '<div class="dv-hint">Открываю документ…</div></div>');

    global.pdfjsLib.getDocument(url).promise.then(function (doc) {
      pdfDoc = doc;

      var tools = document.getElementById('dvTools');
      if (tools) {
        tools.innerHTML =
          '<button class="dv-btn" id="dvPrev" title="Предыдущая">‹</button>' +
          '<span class="dv-page" id="dvPage">1 / ' + doc.numPages + '</span>' +
          '<button class="dv-btn" id="dvNext" title="Следующая">›</button>' +
          '<button class="dv-btn" id="dvZoomOut" title="Мельче">−</button>' +
          '<button class="dv-btn" id="dvZoomIn" title="Крупнее">+</button>';

        document.getElementById('dvPrev').addEventListener('click', function () {
          if (pdfPage > 1) { pdfPage--; renderPage(); }
        });
        document.getElementById('dvNext').addEventListener('click', function () {
          if (pdfDoc && pdfPage < pdfDoc.numPages) { pdfPage++; renderPage(); }
        });
        document.getElementById('dvZoomOut').addEventListener('click', function () {
          pdfScale = Math.max(0.4, pdfScale - 0.2); renderPage();
        });
        document.getElementById('dvZoomIn').addEventListener('click', function () {
          pdfScale = Math.min(3.0, pdfScale + 0.2); renderPage();
        });
      }

      renderPage();
    }).catch(function (e) {
      showError(title, 'Не удалось открыть PDF: ' + (e && e.message ? e.message : e));
    });
  }

  function renderPage() {
    if (!pdfDoc) return;

    var body = document.getElementById('dvBody');
    if (!body) return;

    body.innerHTML = '<div class="dv-center"><div class="dv-spinner"></div></div>';

    pdfDoc.getPage(pdfPage).then(function (page) {
      var viewport = page.getViewport({ scale: pdfScale });

      // ограничиваем ширину экрана
      var maxW = Math.min(body.clientWidth || 800, 1000) - 24;
      if (viewport.width > maxW) {
        var k = maxW / viewport.width;
        viewport = page.getViewport({ scale: pdfScale * k });
      }

      var canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = 'dv-canvas';

      var ctx = canvas.getContext('2d');
      body.innerHTML = '';
      body.appendChild(canvas);

      page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
        var p = document.getElementById('dvPage');
        if (p) p.textContent = pdfPage + ' / ' + pdfDoc.numPages;
      });
    }).catch(function (e) {
      showError(pdfTitle, 'Ошибка отрисовки: ' + (e && e.message ? e.message : e));
    });
  }

  /* ---------- Word ---------- */
  function openDocx(url, title) {
    openShell(title,
      '<div class="dv-center"><div class="dv-spinner"></div>' +
      '<div class="dv-hint">Открываю документ…</div></div>');

    if (typeof mammoth === 'undefined') {
      return showError(title, 'Просмотр Word недоступен');
    }

    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (buf) {
      return mammoth.convertToHtml({ arrayBuffer: buf });
    }).then(function (res) {
      var body = document.getElementById('dvBody');
      if (body) {
        body.innerHTML = '<div class="dv-docx">' + res.value + '</div>';
      }
    }).catch(function (e) {
      showError(title, 'Не удалось открыть Word: ' + (e && e.message ? e.message : e));
    });
  }

  /* ---------- Excel ---------- */
  function openXlsx(url, title) {
    openShell(title,
      '<div class="dv-center"><div class="dv-spinner"></div>' +
      '<div class="dv-hint">Открываю таблицу…</div></div>');

    if (typeof XLSX === 'undefined') {
      return showError(title, 'Просмотр Excel недоступен');
    }

    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (buf) {
      var wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
      var names = wb.SheetNames;

      var tabs = names.map(function (n, i) {
        return '<button class="bp-tab' + (i === 0 ? ' active' : '') +
          '" data-sheet="' + i + '">' + esc(n) + '</button>';
      }).join('');

      var body = document.getElementById('dvBody');
      body.innerHTML = '<div class="bp-tabs" style="margin-bottom:10px">' + tabs + '</div>' +
        '<div id="dvSheet"></div>';

      function draw(i) {
        var sheet = wb.Sheets[names[i]];
        var html = XLSX.utils.sheet_to_html(sheet, { editable: false });
        var box = document.getElementById('dvSheet');
        box.innerHTML = '<div class="dv-xlsx">' + html + '</div>';
      }

      Array.prototype.slice.call(body.querySelectorAll('.bp-tab')).forEach(function (t) {
        t.addEventListener('click', function () {
          Array.prototype.slice.call(body.querySelectorAll('.bp-tab'))
            .forEach(function (x) { x.classList.remove('active'); });
          t.classList.add('active');
          draw(parseInt(t.getAttribute('data-sheet'), 10));
        });
      });

      draw(0);
    }).catch(function (e) {
      showError(title, 'Не удалось открыть Excel: ' + (e && e.message ? e.message : e));
    });
  }

  /* ---------- запасные варианты ---------- */
  function showError(title, msg) {
    var body = document.getElementById('dvBody');
    if (body) {
      body.innerHTML = '<div class="dv-center">' +
        '<div class="dv-err">' + esc(msg) + '</div>' +
        '<div class="dv-hint">Файл можно открыть на компьютере.</div></div>';
    } else {
      openShell(title, '<div class="dv-center"><div class="dv-err">' +
        esc(msg) + '</div></div>');
    }
  }

  function showFallback(url, title, msg) {
    openShell(title,
      '<div class="dv-center">' +
        '<div class="dv-err">' + esc(msg || 'Формат не поддерживается') + '</div>' +
        '<div class="dv-hint">' + esc(fileNameOf(url)) + '</div>' +
      '</div>');
  }

  /* ---------- точка входа ---------- */
  function open(url, title) {
    cleanup();

    var ext = extOf(url);
    var name = title || fileNameOf(url);

    if (ext === 'pdf') return openPdf(url, name);
    if (ext === 'docx' || ext === 'doc') return openDocx(url, name);
    if (ext === 'xlsx' || ext === 'xls') return openXlsx(url, name);

    showFallback(url, name, 'Этот формат нельзя открыть в приложении');
  }

  /* ---------- перехват ссылок ---------- */
  var EXTS = ['pdf', 'docx', 'doc', 'xlsx', 'xls'];

  function isDocLink(a) {
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return false;
    if (href.indexOf('javascript:') === 0) return false;
    return EXTS.indexOf(extOf(href)) >= 0;
  }

  function onClick(e) {
    var a = e.target;
    while (a && a.tagName !== 'A') a = a.parentNode;
    if (!a || !isDocLink(a)) return;

    e.preventDefault();
    e.stopPropagation();

    var href = a.getAttribute('href');
    var title = a.getAttribute('data-title') || a.textContent.trim();
    open(href, title);
  }

  function bind() {
    if (global.__docviewBound) return;
    global.__docviewBound = true;

    // перехватываем клики на этапе всплытия — работает для любых ссылок,
    // в том числе созданных позже
    document.addEventListener('click', onClick, true);
  }

  global.DocView = {
    open: open,
    bind: bind,
    isDocLink: isDocLink
  };

  // подключаем сразу
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})(window);
