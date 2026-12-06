/* ============================================================
   Фоновые задачи
   Компактная панель фиксированного размера внизу справа.
   Обновляется на месте — без перерисовки, без мерцания.
   ============================================================ */
(function (global) {
  'use strict';

  var tasks = {};
  var order = [];
  var dock = null;
  var nodes = {};   // id -> { root, title, count, fill, sub }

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
    nodes = {};
    return dock;
  }

  /* ---------- создание узла один раз ---------- */
  function makeNode(id) {
    var root = document.createElement('div');
    root.className = 'task-item';
    root.setAttribute('data-id', id);

    root.innerHTML =
      '<div class="task-top">' +
        '<span class="task-title"></span>' +
        '<span class="task-count">0 / 0</span>' +
      '</div>' +
      '<div class="task-track"><div class="task-fill"></div></div>' +
      '<div class="task-actions task-hidden">' +
        '<button class="task-btn task-open">Результат</button>' +
        '<button class="task-btn task-close">Скрыть</button>' +
      '</div>';

    var ref = {
      root: root,
      title: root.querySelector('.task-title'),
      count: root.querySelector('.task-count'),
      fill: root.querySelector('.task-fill'),
      actions: root.querySelector('.task-actions'),
      openBtn: root.querySelector('.task-open'),
      closeBtn: root.querySelector('.task-close')
    };

    ref.openBtn.addEventListener('click', function () {
      if (typeof global.App !== 'undefined' && App.openTaskResult) {
        App.openTaskResult(id);
      }
    });

    ref.closeBtn.addEventListener('click', function () {
      if (tasks[id]) tasks[id].closed = true;
      sync();
    });

    return ref;
  }

  /* ---------- обновление значений на месте ---------- */
  function updateNode(id) {
    var t = tasks[id];
    var n = nodes[id];
    if (!t || !n) return;

    var pct = t.total ? Math.min(100, Math.round(t.done * 100 / t.total)) : 0;

    n.title.textContent = t.title;
    n.count.textContent = t.done + ' / ' + (t.total || 0);
    n.fill.style.width = pct + '%';

    if (t.finished) {
      n.root.classList.add('task-done');
      n.actions.classList.remove('task-hidden');
    } else {
      n.root.classList.remove('task-done');
      n.actions.classList.add('task-hidden');
    }
  }

  /* ---------- синхронизация состава ---------- */
  function sync() {
    var d = ensureDock();

    var visible = order.filter(function (id) {
      return tasks[id] && !tasks[id].closed;
    });

    if (!visible.length) {
      d.classList.remove('visible');
      d.innerHTML = '';
      nodes = {};
      return;
    }

    d.classList.add('visible');

    // убираем узлы, которых больше нет
    Object.keys(nodes).forEach(function (id) {
      if (visible.indexOf(id) < 0) {
        if (nodes[id].root.parentNode) nodes[id].root.parentNode.removeChild(nodes[id].root);
        delete nodes[id];
      }
    });

    // добавляем недостающие, порядок сохраняем
    visible.forEach(function (id, i) {
      if (!nodes[id]) {
        nodes[id] = makeNode(id);
        d.appendChild(nodes[id].root);
      }
      var el = nodes[id].root;
      if (d.children[i] !== el) d.insertBefore(el, d.children[i] || null);
      updateNode(id);
    });
  }

  /* ---------- создание задачи ---------- */
  function create(opts) {
    opts = opts || {};
    var id = opts.id || ('task-' + Date.now());

    if (tasks[id]) tasks[id].closed = true;

    var task = {
      id: id,
      title: opts.title || 'Обработка',
      total: opts.total || 0,
      done: 0,
      finished: false,
      closed: false
    };

    tasks[id] = task;
    if (order.indexOf(id) < 0) order.push(id);

    task.setProgress = function (done, total) {
      task.done = done;
      if (total !== undefined) task.total = total;
      updateNode(id);
    };

    task.setTotal = function (total) {
      task.total = total;
      updateNode(id);
    };

    task.finish = function () {
      task.finished = true;
      if (task.total > 0) task.done = task.total;
      updateNode(id);
    };

    /* подпись больше не показывается — оставлено для совместимости */
    task.setSubtitle = function () {};
    task.setSub = function () {};

    task.hide = function () {
      task.closed = true;
      sync();
    };

    sync();
    return task;
  }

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

  function remove(id) {
    if (tasks[id]) {
      tasks[id].closed = true;
      delete tasks[id];
    }
    order = order.filter(function (x) { return x !== id; });
    sync();
  }

  function clearFinished() {
    order.forEach(function (id) {
      if (tasks[id] && tasks[id].finished) tasks[id].closed = true;
    });
    sync();
  }

  global.Tasks = {
    create: create,
    get: get,
    isRunning: isRunning,
    running: running,
    remove: remove,
    clearFinished: clearFinished,
    render: sync
  };
})(window);
