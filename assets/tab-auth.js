/* Keep each browser tab signed in to its own account.
   A sign-in or sign-out on one tab does not change another tab.
   A new tab starts with the account last used on this browser, then stays independent. */
(function () {
  if (window.__p6TabAuth) return;
  window.__p6TabAuth = true;

  var AUTH_KEY = 'p6-sb-auth';
  var READY = 'p6-tab-store-ready';
  var PREFIX = 'p6-tab-store:';
  var rawGet = Storage.prototype.getItem;
  var rawSet = Storage.prototype.setItem;
  var rawRemove = Storage.prototype.removeItem;
  var rawKey = Storage.prototype.key;
  var rawClear = Storage.prototype.clear;

  function scoped(key) {
    key = String(key || '');
    if (!key) return false;
    if (key === AUTH_KEY || key.indexOf(AUTH_KEY) === 0) return true;
    if (key.indexOf('p6-flash-') === 0) return true;
    if (key.indexOf('p6-progress-') === 0) return true;
    if (key.indexOf('p6-anon-') === 0) return true;
    if (key === 'practice-gifts' || key === 'practice-editor') return true;
    if (key === 'revision-place-v1' || key === 'p6-center-student') return true;
    return false;
  }

  function tabKey(key) {
    return PREFIX + key;
  }

  function isLocal(store) {
    try { return store === window.localStorage; } catch (e) { return false; }
  }

  function sessionGet(key) {
    try { return rawGet.call(window.sessionStorage, key); } catch (e) { return null; }
  }

  function sessionSet(key, value) {
    try { rawSet.call(window.sessionStorage, key, value); } catch (e) {}
  }

  function sessionRemove(key) {
    try { rawRemove.call(window.sessionStorage, key); } catch (e) {}
  }

  function realGet(key) {
    try { return rawGet.call(window.localStorage, key); } catch (e) { return null; }
  }

  function realSet(key, value) {
    try { rawSet.call(window.localStorage, key, value); } catch (e) {}
  }

  function realRemove(key) {
    try { rawRemove.call(window.localStorage, key); } catch (e) {}
  }

  function seedTab() {
    if (sessionGet(READY) === '1') return;
    try {
      var store = window.localStorage;
      var i = 0;
      var key = rawKey.call(store, i);
      while (key != null) {
        if (scoped(key)) {
          var value = rawGet.call(store, key);
          if (value != null) sessionSet(tabKey(key), value);
        }
        i += 1;
        key = rawKey.call(store, i);
      }
    } catch (e) {}
    sessionSet(READY, '1');
  }

  function readSessionJson() {
    seedTab();
    try { return JSON.parse(sessionGet(tabKey(AUTH_KEY)) || 'null'); } catch (e) { return null; }
  }

  function sessionIdOf(value) {
    var data = value;
    if (typeof value === 'string') {
      try { data = JSON.parse(value); } catch (e) { return ''; }
    }
    if (!data || typeof data !== 'object') return '';
    if (data.session_id) return String(data.session_id);
    var session = data.currentSession && typeof data.currentSession === 'object' ? data.currentSession : data;
    if (session.session_id) return String(session.session_id);
    var token = session.access_token || '';
    var parts = String(token).split('.');
    if (parts.length < 2) return '';
    try {
      var payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (payload.length % 4) payload += '=';
      var json = JSON.parse(atob(payload));
      return json && json.session_id ? String(json.session_id) : '';
    } catch (e2) {
      return '';
    }
  }

  function userIdOf(value) {
    var data = value;
    if (typeof value === 'string') {
      try { data = JSON.parse(value); } catch (e) { return ''; }
    }
    if (!data || typeof data !== 'object') return '';
    var session = data.currentSession && typeof data.currentSession === 'object' ? data.currentSession : data;
    var user = session.user || data.user || {};
    return user.id ? String(user.id) : '';
  }

  function saveAuthSession(session) {
    if (!session) return;
    seedTab();
    var raw = JSON.stringify(session);
    sessionSet(tabKey(AUTH_KEY), raw);
    realSet(AUTH_KEY, raw);
  }

  function listedKeys() {
    seedTab();
    var keys = [];
    var seen = {};
    try {
      var store = window.localStorage;
      var i = 0;
      var real = rawKey.call(store, i);
      while (real != null) {
        if (!scoped(real) && !seen[real]) {
          seen[real] = true;
          keys.push(real);
        }
        i += 1;
        real = rawKey.call(store, i);
      }
    } catch (e) {}
    try {
      var session = window.sessionStorage;
      var n = 0;
      var name = rawKey.call(session, n);
      while (name != null) {
        if (name.indexOf(PREFIX) === 0) {
          var key = name.slice(PREFIX.length);
          if (key && !seen[key]) {
            seen[key] = true;
            keys.push(key);
          }
        }
        n += 1;
        name = rawKey.call(session, n);
      }
    } catch (e2) {}
    return keys;
  }

  function keepBroadcast(data) {
    if (!data || typeof data !== 'object') return false;
    if (data.event !== 'TOKEN_REFRESHED') return false;
    var mine = readSessionJson();
    if (!mine) return false;
    var incoming = data.session;
    if (!incoming) return false;
    var mySession = sessionIdOf(mine);
    var nextSession = sessionIdOf(incoming);
    if (mySession && nextSession) return mySession === nextSession;
    var myUser = userIdOf(mine);
    var nextUser = userIdOf(incoming);
    return !!(myUser && nextUser && myUser === nextUser);
  }

  seedTab();

  try {
    Storage.prototype.getItem = function (key) {
      if (isLocal(this) && scoped(key)) {
        seedTab();
        return sessionGet(tabKey(key));
      }
      return rawGet.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (isLocal(this) && scoped(key)) {
        seedTab();
        sessionSet(tabKey(key), String(value));
        realSet(key, String(value));
        return;
      }
      return rawSet.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key) {
      if (isLocal(this) && scoped(key)) {
        seedTab();
        var previous = sessionGet(tabKey(key));
        sessionRemove(tabKey(key));
        if (previous != null && realGet(key) === previous) realRemove(key);
        return;
      }
      return rawRemove.call(this, key);
    };
    Storage.prototype.key = function (index) {
      if (isLocal(this)) {
        var keys = listedKeys();
        return index >= 0 && index < keys.length ? keys[index] : null;
      }
      return rawKey.call(this, index);
    };
    Storage.prototype.clear = function () {
      if (isLocal(this)) {
        listedKeys().forEach(function (key) {
          Storage.prototype.removeItem.call(window.localStorage, key);
        });
        sessionSet(READY, '1');
        return;
      }
      return rawClear.call(this);
    };
    try {
      Object.defineProperty(window.localStorage, 'length', {
        configurable: true,
        get: function () { return listedKeys().length; }
      });
    } catch (eLen) {}
  } catch (eWrap) {}

  try {
    var NativeChannel = window.BroadcastChannel;
    if (typeof NativeChannel === 'function' && NativeChannel.prototype) {
      var nativeAdd = NativeChannel.prototype.addEventListener;
      NativeChannel.prototype.addEventListener = function (type, listener, options) {
        if (this && this.name === AUTH_KEY && type === 'message' && typeof listener === 'function') {
          return nativeAdd.call(this, type, function (event) {
            if (!keepBroadcast(event && event.data)) return;
            if (event.data && event.data.session) saveAuthSession(event.data.session);
            return listener.call(this, event);
          }, options);
        }
        return nativeAdd.call(this, type, listener, options);
      };
    }
  } catch (eChannel) {}
})();
