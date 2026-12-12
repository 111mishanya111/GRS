/* ============================================================
   PDF из актов + отправка на почту
   • jsPDF + html2canvas → настоящий PDF-файл
   • В приложении: системное «Поделиться» → Gmail / Почта
   • В браузере: скачивание или mailto
   ============================================================ */
(function (global) {
  'use strict';

  var A4_W = 210;
  var A4_H = 297;
  var MARGIN = 10;
  var A4_W_MM = 210;
  var A4_H_MM = 297;

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- готовый PDF из массива HTML ---------- */
  function build(partsHtml, opts) {
    opts = opts || {};

    if (typeof html2canvas === 'undefined') {
      return Promise.reject(new Error('html2canvas не загружен'));
    }
    if (typeof jspdf === 'undefined' && typeof window.jspdf === 'undefined') {
      return Promise.reject(new Error('jsPDF не загружен'));
    }

    var JsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    var doc = new JsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });

    // контейнер для рендера
    var holder = document.createElement('div');
    holder.style.cssText =
      'position:fixed;left:-10000px;top:0;width:190mm;background:#fff;' +
      'padding:0;font-family:"Times New Roman",Times,serif;color:#000;';
    document.body.appendChild(holder);

    var scale = opts.scale || 2;
    var chain = Promise.resolve();
    var first = true;

    partsHtml.forEach(function (html) {
      chain = chain.then(function () {
        holder.innerHTML = html;
        return new Promise(function (resolve) {
          // ждём шрифты/раскладку
          setTimeout(function () { resolve(); }, 60);
        });
      }).then(function () {
        return html2canvas(holder, {
          scale: scale,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          windowWidth: holder.scrollWidth
        });
      }).then(function (canvas) {
        var imgW = A4_W - MARGIN * 2;
        var imgH = canvas.height * imgW / canvas.width;
        var pageH = A4_H - MARGIN * 2;

        var imgData = canvas.toDataURL('image/jpeg', 0.92);

        if (imgH <= pageH) {
          // помещается на одну страницу
          if (!first) doc.addPage();
          doc.addImage(imgData, 'JPEG', MARGIN, MARGIN, imgW, imgH);
          first = false;
        } else {
          // режем на несколько страниц
          var pages = Math.ceil(imgH / pageH);
          for (var p = 0; p < pages; p++) {
            if (!first) doc.addPage();
            first = false;

            var shift = p * pageH;
            // рисуем сдвинутый фрагмент
            doc.addImage(
              imgData, 'JPEG',
              MARGIN, MARGIN - shift,
              imgW, imgH
            );

            // обрезаем лишнее — рисуем белые полосы сверху/снизу
            if (p > 0) {
              doc.setFillColor(255, 255, 255);
              doc.rect(0, 0, A4_W, MARGIN, 'F');
            }
            if (p < pages - 1) {
              doc.setFillColor(255, 255, 255);
              doc.rect(0, A4_H - MARGIN, A4_W, MARGIN, 'F');
            }
          }
        }

        return null;
      });
    });

    return chain.then(function () {
      document.body.removeChild(holder);
      return doc.output('blob');
    }).catch(function (e) {
      try { document.body.removeChild(holder); } catch (x) {}
      throw e;
    });
  }

  /* ---------- PDF из DOCX с сохранением форматирования ----------
     Каждая страница документа рендерится в canvas и режется
     на листы A4 — без обрезки и искажений.
     ---------------------------------------------------------- */
  function buildFromDocs(docs, opts) {
    opts = opts || {};

    if (typeof DocxRender === 'undefined') {
      return Promise.reject(new Error('DocxRender не загружен'));
    }
    if (typeof html2canvas === 'undefined') {
      return Promise.reject(new Error('html2canvas не загружен'));
    }

    var JsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!JsPDF) {
      return Promise.reject(new Error('jsPDF не загружен'));
    }

    var doc = new JsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    var first = true;
    var scale = opts.scale || 2;

    // A4 при 96 dpi
    var A4_W_PX = 794;
    var A4_H_PX = 1123;

    var holder = document.createElement('div');
    holder.style.cssText =
      'position:fixed;left:-10000px;top:0;' +
      'width:' + A4_W_PX + 'px;background:#fff;';
    document.body.appendChild(holder);

    DocxRender.injectStyles();

    var chain = Promise.resolve();

    docs.forEach(function (d) {
      chain = chain.then(function () {
        holder.innerHTML = '';
        return DocxRender.render(d.blob, holder);
      }).then(function () {
        var sections = holder.querySelectorAll('.docx-wrapper > section');
        if (!sections.length) sections = [holder];

        var inner = Promise.resolve();

        Array.prototype.slice.call(sections).forEach(function (sec) {
          inner = inner.then(function () {
            return html2canvas(sec, {
              scale: scale,
              backgroundColor: '#ffffff',
              useCORS: true,
              logging: false,
              windowWidth: A4_W_PX
            }).then(function (canvas) {
              return addCanvasAsPages(canvas);
            });
          });
        });

        return inner;
      });
    });

    /* режем canvas на листы A4 по высоте */
    function addCanvasAsPages(canvas) {
      // сколько пикселей CSS соответствует одному листу A4
      var pxPerMm = A4_W_PX / A4_W_MM;
      var sheetH = Math.round(A4_H_MM * pxPerMm);   // ≈1123 px

      var imgW = A4_W_MM;   // 210 мм
      var imgH = A4_H_MM;   // 297 мм

      var totalH = canvas.height;
      var sheets = Math.max(1, Math.ceil(totalH / (sheetH * scale)));

      for (var i = 0; i < sheets; i++) {
        var srcY = i * sheetH * scale;
        var srcH = Math.min(sheetH * scale, totalH - srcY);
        if (srcH <= 0) break;

        // вырезаем полосу
        var slice = document.createElement('canvas');
        slice.width = canvas.width;
        slice.height = srcH;

        var ctx = slice.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, slice.width, slice.height);
        ctx.drawImage(
          canvas,
          0, srcY, canvas.width, srcH,
          0, 0, canvas.width, srcH
        );

        if (!first) doc.addPage();
        first = false;

        // высота на листе пропорциональна вырезанной полосе
        var hMm = imgH * (srcH / (sheetH * scale));
        doc.addImage(
          slice.toDataURL('image/jpeg', 0.95),
          'JPEG', 0, 0, imgW, Math.min(hMm, imgH)
        );
      }
    }

    return chain.then(function () {
      document.body.removeChild(holder);
      return doc.output('blob');
    }).catch(function (e) {
      try { document.body.removeChild(holder); } catch (x) {}
      throw e;
    });
  }

  /* ---------- приложение? ---------- */
  function isApp() {
    return !!(global.Capacitor && global.Capacitor.isNativePlatform &&
              global.Capacitor.isNativePlatform());
  }

  /* ---------- сохранить файл ---------- */
  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  /* ---------- поделиться / отправить ---------- */
  function share(blob, name, opts) {
    opts = opts || {};
    var title = opts.title || 'Акты проверки';
    var text = opts.text || 'Акты проверки ГРС';

    // 1. Capacitor Share
    if (isApp() && global.Capacitor.Plugins &&
        global.Capacitor.Plugins.Share) {
      return blobToBase64(blob).then(function (b64) {
        return global.Capacitor.Plugins.Share.share({
          title: title,
          text: text,
          files: ['data:application/pdf;base64,' + b64],
          dialogTitle: 'Отправить акты'
        });
      }).then(function () { return 'share'; })
        .catch(function () {
          // откат — скачивание
          saveBlob(blob, name);
          return 'download';
        });
    }

    // 2. Web Share API с файлами (Android WebView / Chrome)
    if (navigator.canShare) {
      var file = new File([blob], name, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        return navigator.share({
          files: [file],
          title: title,
          text: text
        }).then(function () { return 'share'; })
          .catch(function (e) {
            if (e && e.name === 'AbortError') return 'cancel';
            saveBlob(blob, name);
            return 'download';
          });
      }
    }

    // 3. Просто скачать
    saveBlob(blob, name);
    return Promise.resolve('download');
  }

  /* ---------- отправить на почту ---------- */
  function sendEmail(blob, name, opts) {
    opts = opts || {};
    var subject = opts.subject || 'Акты проверки';
    var body = opts.body || 'Здравствуйте!\n\nВо вложении акты проверки.\n';

    // в приложении — через «Поделиться» (там есть Gmail)
    if (isApp() || (navigator.canShare && canSharePdf())) {
      return share(blob, name, {
        title: subject,
        text: body
      }).then(function (how) {
        return { how: how, mailto: null };
      });
    }

    // в браузере — скачиваем и открываем почту
    saveBlob(blob, name);

    var mailto = 'mailto:?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(
        body + '\n\nФайл «' + name + '» сохранён в «Загрузки» — ' +
        'прикрепите его к письму.');

    return Promise.resolve({ how: 'download', mailto: mailto });
  }

  function canSharePdf() {
    try {
      var f = new File([new Blob(['x'], { type: 'application/pdf' })],
        't.pdf', { type: 'application/pdf' });
      return navigator.canShare({ files: [f] });
    } catch (e) {
      return false;
    }
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result);
        var i = s.indexOf(',');
        resolve(i >= 0 ? s.slice(i + 1) : s);
      };
      r.onerror = function () { reject(new Error('чтение файла')); };
      r.readAsDataURL(blob);
    });
  }

  /* ---------- имя файла ---------- */
  function fileName(prefix, period) {
    var base = prefix || 'Акты проверки';
    if (period) {
      base += ' ' + period;
    }
    return base.replace(/[<>:"/\\|?*]/g, '') + '.pdf';
  }

  global.ActPDF = {
    build: build,
    buildFromDocs: buildFromDocs,
    share: share,
    sendEmail: sendEmail,
    save: saveBlob,
    fileName: fileName,
    isApp: isApp,
    canSharePdf: canSharePdf
  };
})(window);
