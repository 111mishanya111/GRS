/* ============================================================
   Фоновые задачи
   Долгие операции (проверка ФГИС, импорт файлов) продолжаются
   при закрытии окна. Шкала показывается внизу справа и не
   мешает работе с сайтом.
   ============================================================ */
(function (global) {
  'use strict';

  var tasks = {};      // id -> task
  var order = [];      // порядок вывода
  var dock = null;

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- контейнер ---------- */
  function ensureDock() {
    if (dock && document.body.contains(dock)) return dock;
    dock = document.createElement('div');
    dock.className = 'task-dock';
    document.body.appendChild(dock);
    return dock;
  }

  function render() {
    var d = ensureDock();
    var list = order.filter(function (id) {
      return tasks[id] && !tasks[id].closed;
    });

    if (!list.length) {
      d.classList.remove('visible');
      d.innerHTML = '';
      return;
    }

    d.classList.add('visible');

    d.innerHTML = list.map(function (id) {
      var t = tasks[id];
      var pct = t.total ? Math.min(100, Math.round(t.done * 100 / t.total)) : 0;
      var done = t.finished;

      return '<div class="task-item' + (done ? ' task-done' : '') +
        '" data-id="' + esc(id) + '">' +
        '<div class="task-head">' +
          '<span class="task-title">' + esc(t.title) + '</span>' +
          '<span class="task-count">' +
            (t.total ? t.done + ' / ' + t.total : t.done) +
          '</span>' +
        '</div>' +
        '<div class="task-track">' +
          '<div class="task-fill" style="width:' + pct + '%"></div>' +
        '</div>' +
        '<div class="task-sub">' + esc(t.subtitle || '') + '</div>' +
        (done
          ? '<div class="task-actions">' +
            '<button class="task-btn task-open" data-open="' + esc(id) + '">' +
            'Результат</button>' +
            '<button class="task-btn task-close" data-close="' + esc(id) + '">' +
            'Скрыть</button>' +
            '</div>'
          : '') +
        '</div>';
    }).join('');

    Array.prototype.slice.call(d.querySelectorAll('[data-open]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-open');
        if (typeof global.App !== 'undefined' && App.openTaskResult) {
          App.openTaskResult(id);
        }
      });
    });

    Array.prototype.slice.call(d.querySelectorAll('[data-close]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-close');
        if (tasks[id]) tasks[id].closed = true;
        render();
      });
    });
  }

  /* ---------- создание задачи ---------- */
  function create(opts) {
    opts = opts || {};
    var id = opts.id || ('task-' + Date.now());

    // если такая задача уже есть — закрываем старую
    if (tasks[id]) tasks[id].closed = true;

    var task = {
      id: id,
      title: opts.title || 'Обработка',
      subtitle: opts.subtitle || '',
      total: opts.total || 0,
      done: 0,
      finished: false,
      closed: false,
      startedAt: Date.now()
    };

    tasks[id] = task;
    if (order.indexOf(id) < 0) order.push(id);

    task.setProgress = function (done, subtitle) {
      task.done = done;
      if (subtitle !== undefined) task.subtitle = subtitle;
      render();
    };

    task.setTotal = function (total) {
      task.total = total;
      render();
    };

    task.finish = function (subtitle) {
      task.finished = true;
      if (total0(task)) task.done = task.total;
      if (subtitle !== undefined) task.subtitle = subtitle;
      render();
    };

    task.setSubtitle = function (s) {
      task.subtitle = s;
      render();
    };

    task.hide = function () {
      task.closed = true;
      render();
    };

    render();
    return task;
  }

  function total0(t) { return t.total > 0; }

  /* ---------- состояние ---------- */
  function get(id) { return tasks[id] || null; }

  function isRunning(id) {
    var t = tasks[id];
    return !!(t && !t.finished);
  }

  function running() {
    return order
      .map(function (id) { return tasks[id]; })
      .filter(function (t) { return t && !t.finished && !t.closed; });
  }

  /* ---------- удаление ---------- */
  function remove(id) {
    if (tasks[id]) {
      tasks[id].closed = true;
      delete tasks[id];
    }
    order = order.filter(function (x) { return x !== id; });
    render();
  }

  function clearFinished() {
    order.forEach(function (id) {
      if (tasks[id] && tasks[id].finished) tasks[id].closed = true;
    });
    render();
  }

  global.Tasks = {
    create: create,
    get: get,
    isRunning: isRunning,
    running: running,
    remove: remove,
    clearFinished: clearFinished,
    render: render
  };
})(window);
