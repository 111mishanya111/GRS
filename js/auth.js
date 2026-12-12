/* ============================================================
   Авторизация и права доступа
   ============================================================ */
(function (global) {
  'use strict';

  var ROLES = {
    Admin: {
      name: 'Admin',
      title: 'Администратор',
      cls: 'admin',
      tabs: ['home', 'to', 'tojournal', 'docs', 'bind', 'notes', 'poverka', 'expiry', 'si', 'actpeople', 'outbox', 'passwords'],
      canRemoveNote: true,
      canQR: true
    },
    User: {
      name: 'User',
      title: 'Приборист',
      cls: 'user',
      tabs: ['home', 'to', 'tojournal', 'docs', 'bind', 'notes', 'si', 'actpeople', 'outbox'],
      canRemoveNote: true,
      canQR: false
    },
    Operator: {
      name: 'Operator',
      title: 'Оператор',
      cls: 'operator',
      tabs: ['home', 'docs', 'notes', 'si'],
      canRemoveNote: false,
      canQR: false
    }
  };

  var Auth = {
    roles: ROLES,

    current: function () {
      var r = Store.getRole();
      return ROLES[r] || null;
    },

    login: function (password) {
      var pw = Store.getPasswords();
      var p = String(password || '').trim();
      if (!p) return { ok: false, error: 'Введите пароль' };

      var found = null;
      Object.keys(pw).forEach(function (k) {
        if (k === 'RemoveNote') return;
        if (String(pw[k]) === p) found = k;
      });

      if (!found) return { ok: false, error: 'Неверный пароль' };

      Store.setRole(found);
      return { ok: true, role: ROLES[found] };
    },

    logout: function () {
      Store.clearRole();
    },

    can: function (tab) {
      var r = Auth.current();
      if (!r) return false;
      return r.tabs.indexOf(tab) !== -1;
    },

    isAdmin: function () {
      var r = Auth.current();
      return !!r && r.name === 'Admin';
    },

    canRemoveNote: function () {
      var r = Auth.current();
      return !!r && r.canRemoveNote;
    },

    canQR: function () {
      var r = Auth.current();
      return !!r && r.canQR;
    },

    checkRemovePassword: function (pwd) {
      var pw = Store.getPasswords();
      return String(pwd || '').trim() === String(pw.RemoveNote);
    }
  };

  global.Auth = Auth;
})(window);
