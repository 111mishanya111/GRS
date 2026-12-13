/* ============================================================
   Точный рендер DOCX в браузере (docx-preview)

   Сохраняет ОРИГИНАЛЬНОЕ форматирование:
   • шрифты и размеры
   • поля страницы, размер A4
   • границы таблиц, объединённые ячейки
   • отступы, выравнивание, межстрочный интервал

   Используется для:
   • предпросмотра актов (как в Word)
   • генерации PDF (без искажений)
   • просмотра .docx в документации
   ============================================================ */
(function (global) {
  'use strict';

  // стили страницы A4 в пикселях при 96 DPI
  var A4_W_PX = 794;   // 210 мм
  var A4_H_PX = 1123;  // 297 мм

  /* docx-preview живёт в window.docxPreview — чтобы не конфликтовать
     с библиотекой создания DOCX (window.docx) */
  function lib() {
    return global.docxPreview || null;
  }

  function isReady() {
    var L = lib();
    return !!L && typeof L.renderAsync === 'function';
  }

  /* ---------- рендер DOCX в контейнер ---------- */
  function render(blob, container, opts) {
    opts = opts || {};

    var L = lib();
    if (!L || !L.renderAsync) {
      return Promise.reject(new Error('docx-preview не загружен'));
    }

    container.innerHTML = '';

    return L.renderAsync(blob, container, null, {
      className: opts.className || 'docx',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: false,
      experimental: true,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true
    }).then(function () {
      // фиксируем ширину страницы A4, чтобы не расползалось
      var pages = container.querySelectorAll('.docx-wrapper > section');

      Array.prototype.slice.call(pages).forEach(function (pg) {
        pg.style.boxShadow = '0 2px 10px rgba(0,0,0,.12)';
        pg.style.marginBottom = '14px';

        // ориентация: если ширина больше высоты — альбомная
        var w = pg.offsetWidth || parseInt(pg.style.width, 10) || 0;
        var h = pg.offsetHeight || parseInt(pg.style.height, 10) || 0;

        if (w > 0 && h > 0 && w > h) {
          pg.classList.add('docx-landscape');
          container.classList.add('has-landscape');
        }
      });

      return container;
    });
  }

  /* ---------- документ горизонтальный? ---------- */
  function isLandscape(container) {
    if (!container) return false;
    if (container.querySelector('.docx-landscape')) return true;

    var pg = container.querySelector('.docx-wrapper > section');
    if (!pg) return false;

    var w = pg.offsetWidth || parseInt(pg.style.width, 10) || 0;
    var h = pg.offsetHeight || parseInt(pg.style.height, 10) || 0;

    return w > 0 && h > 0 && w > h;
  }

  /* ---------- рендер в скрытый контейнер и вернуть HTML ---------- */
  function renderToHtml(blob, opts) {
    opts = opts || {};
    var holder = document.createElement('div');
    holder.style.cssText =
      'position:fixed;left:-10000px;top:0;' +
      'width:' + A4_W_PX + 'px;background:#fff;';
    document.body.appendChild(holder);

    return render(blob, holder, opts).then(function () {
      var html = holder.innerHTML;
      document.body.removeChild(holder);
      return html;
    }).catch(function (e) {
      try { document.body.removeChild(holder); } catch (x) {}
      throw e;
    });
  }

  /* ---------- стили, чтобы docx выглядел как в Word ---------- */
  function injectStyles() {
    if (document.getElementById('docx-preview-styles')) return;

    var st = document.createElement('style');
    st.id = 'docx-preview-styles';
    st.textContent = [
      '.docx-wrapper {',
      '  background: #E8EAED;',
      '  padding: 14px 0;',
      '  display: flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '}',
      '.docx-wrapper > section.docx {',
      '  background: #fff;',
      '  box-shadow: 0 2px 10px rgba(0,0,0,.12);',
      '  margin: 0 auto 14px;',
      '}',
      '/* не даём стилям сайта испортить документ */',
      '.docx-wrapper table {',
      '  border-collapse: collapse;',
      '}',
      '.docx-wrapper p {',
      '  margin: 0;',
      '}',
      '@media print {',
      '  .docx-wrapper { background: #fff; padding: 0; }',
      '  .docx-wrapper > section.docx {',
      '    box-shadow: none;',
      '    margin: 0;',
      '    page-break-after: always;',
      '  }',
      '}'
    ].join('\n');

    document.head.appendChild(st);
  }

  global.DocxRender = {
    isLandscape: isLandscape,
    isReady: isReady,
    render: render,
    renderToHtml: renderToHtml,
    injectStyles: injectStyles,
    A4_W: A4_W_PX,
    A4_H: A4_H_PX
  };
})(window);
