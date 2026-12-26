/* Keep each browser tab signed in to its own account.
   A sign-in or sign-out on one tab does not change another tab.
   A new tab starts with the account last used on this browser, then stays independent.
   Play and Learn Club pages and tutoring-center pages keep separate sign-ins. */
(function () {
  if (window.__p6TabAuth) return;
  window.__p6TabAuth = true;

  var AUTH_KEY = 'p6-sb-auth';
  var READY = 'p6-tab-store-ready';
  var PREFIX = 'p6-tab-store:';
  var CENTER_PREFIX = 'p6-tab-store:center:';
  var CENTER_MARK = 'p6-center-store:';
  var rawGet = Storage.prototype.getItem;
  var rawSet = Storage.prototype.setItem;
  var rawRemove = Storage.prototype.removeItem;
  var rawKey = Storage.prototype.key;
  var rawClear = Storage.prototype.clear;

  function onCenter() {
    try {
      var parts = String((window.location && window.location.pathname) || '').split('/').filter(Boolean);
      if (parts[0] === 'revision-flashcards-preview') parts.shift();
      var first = parts[0] || '';
      if (first === 'abc-tutoring') return true;
      if (!/^[a-z][a-z0-9-]{1,40}$/.test(first)) return false;
      return !/^(unit[1-6]|practice|game|badges|profile|watch|account|terms|privacy|contact|pay|payment-return|studio|centers|assets|covers|oxford-6b|homepage-new|media-drafts|demo|home-eduhome|scripts|server|supabase|docs|test)$/.test(first);
    } catch (e) {
      return false;
    }
  }

  function scoped(key) {
    key = String(key || '');
    if (!key) return false;
    if (key === AUTH_KEY || key.indexOf(AUTH_KEY) === 0) return true;
    if (key.indexOf('p6-flash-') === 0) return true;
    if (key.indexOf('p6-progress-') === 0) return true;
    if (key.indexOf('p6-anon-') === 0) return true;
    if (key === 'practice-gifts' || key === 'practice-editor') return true;
    if (key === 'revision-place-v1' || key === 'p6-center-student') return true;
    if (key === 'p6-center-role' || key === 'p6-center-slug' || key === 'p6-center-level') return true;
    return false;
  }

  function publicSlot(key) {
    return PREFIX + key;
  }

  function centerSlot(key) {
    return CENTER_PREFIX + key;
  }

  function persistKey(key) {
    return onCenter() ? CENTER_MARK + key : key;
  }

  function tabSlot(key) {
    return onCenter() ? centerSlot(key) : publicSlot(key);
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

  function sessionName(raw) {
    if (!raw) return '';
    try {
      var data = JSON.parse(raw);
      var session = data && data.currentSession && typeof data.currentSession === 'object' ? data.currentSession : data;
      var user = (session && session.user) || (data && data.user) || {};
      return String((user.email || '').split('@')[0] || '').toLowerCase();
    } catch (e) {
      return '';
    }
  }

  function officialEditorName(name) {
    return name === 'cynthiasumyi' || name === 'keroro3a22' || name === 'keroroa22';
  }

  function isCenterSession(raw) {
    var name = sessionName(raw);
    if (officialEditorName(name)) return false;
    if (name === 'abc_tutoring' || name === 'abc-tutoring' || name === 'abc_student' || /^abc_p6_(0[1-9]|[1-4][0-9]|50)$/.test(name)) return true;
    if (/_p6_[0-9]{2,3}$/.test(name)) return true;
    return /^c[a-z0-9]{11}$/.test(name);
  }

  function moveCenterSession(fromRaw, toPersist, toSlot, clearFrom) {
    if (!isCenterSession(fromRaw)) return;
    if (!realGet(toPersist)) realSet(toPersist, fromRaw);
    if (!sessionGet(toSlot)) sessionSet(toSlot, fromRaw);
    clearFrom();
  }

  function migrateCenterAuth() {
    var centerPersist = CENTER_MARK + AUTH_KEY;
    var publicRaw = realGet(AUTH_KEY);
    moveCenterSession(publicRaw, centerPersist, centerSlot(AUTH_KEY), function () {
      realRemove(AUTH_KEY);
    });
    var tabPublic = sessionGet(publicSlot(AUTH_KEY));
    moveCenterSession(tabPublic, centerPersist, centerSlot(AUTH_KEY), function () {
      sessionRemove(publicSlot(AUTH_KEY));
    });
  }

  function copyScoped(store, fromCenterMark) {
    try {
      var i = 0;
      var key = rawKey.call(store, i);
      while (key != null) {
        if (fromCenterMark) {
          if (key.indexOf(CENTER_MARK) === 0) {
            var centerKey = key.slice(CENTER_MARK.length);
            if (scoped(centerKey) && sessionGet(centerSlot(centerKey)) == null) {
              var centerValue = rawGet.call(store, key);
              if (centerValue != null) sessionSet(centerSlot(centerKey), centerValue);
            }
          }
        } else if (scoped(key) && sessionGet(publicSlot(key)) == null) {
          var value = rawGet.call(store, key);
          if (value != null) sessionSet(publicSlot(key), value);
        }
        i += 1;
        key = rawKey.call(store, i);
      }
    } catch (e) {}
  }

  function seedTab() {
    migrateCenterAuth();
    if (sessionGet(READY) === '1') return;
    copyScoped(window.localStorage, false);
    copyScoped(window.localStorage, true);
    sessionSet(READY, '1');
  }

  function readSessionJson() {
    seedTab();
    try { return JSON.parse(sessionGet(tabSlot(AUTH_KEY)) || 'null'); } catch (e) { return null; }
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
    sessionSet(tabSlot(AUTH_KEY), raw);
    realSet(persistKey(AUTH_KEY), raw);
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
        var visible = real;
        if (real.indexOf(CENTER_MARK) === 0) visible = '';
        if (visible && !scoped(visible) && !seen[visible]) {
          seen[visible] = true;
          keys.push(visible);
        }
        i += 1;
        real = rawKey.call(store, i);
      }
    } catch (e) {}
    try {
      var session = window.sessionStorage;
      var n = 0;
      var name = rawKey.call(session, n);
      var slotPrefix = onCenter() ? CENTER_PREFIX : PREFIX;
      while (name != null) {
        var centerSlotName = name.indexOf(CENTER_PREFIX) === 0;
        if ((onCenter() && centerSlotName) || (!onCenter() && name.indexOf(PREFIX) === 0 && !centerSlotName)) {
          var key = name.slice(slotPrefix.length);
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
        return sessionGet(tabSlot(key));
      }
      return rawGet.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (isLocal(this) && scoped(key)) {
        seedTab();
        sessionSet(tabSlot(key), String(value));
        realSet(persistKey(key), String(value));
        return;
      }
      return rawSet.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key) {
      if (isLocal(this) && scoped(key)) {
        seedTab();
        var previous = sessionGet(tabSlot(key));
        sessionRemove(tabSlot(key));
        if (previous != null && realGet(persistKey(key)) === previous) realRemove(persistKey(key));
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
