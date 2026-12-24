/* Username sign-in for the static site.
   Cards and the rest of the site stay open without an account.
   Practice, paid unlock, and free opens need an account.
   Logged-out pages do not keep progress. A signed-in account is the only progress.
   A new sign-in closes a learner account on the other device.
   Lesson editors can stay signed in on more than one device. */
(function () {
  if (window.__p6Account) return;
  window.__p6Account = true;

  var P = window.ProgressSync;
  var cfg = window.SUPABASE_PUBLIC || {};
  var scriptEl = document.currentScript;
  var AUTH_KEY = 'p6-sb-auth';
  var NOTICE_KEY = 'p6-account-notice';
  var RELOAD_KEY = 'p6-hydrate-reloads';
  var OPEN_TOP_KEY = 'p6-open-top';
  var quiet = false;
  var client = null;
  var hydrated = false;
  var userId = '';
  var displayName = '';
  var settingsPainted = false;
  var settingsAvatar = '';
  var pushTimer = 0;
  var pushing = false;
  var pushAgain = false;
  var watching = false;
  var leaving = false;
  var sentToPay = false;
  var editorJob = null;

  function isSignInPage() {
    var path = String(window.location.pathname || '').replace(/\/index\.html$/, '');
    return /\/account\/?$/.test(path);
  }

  function isCenterSignInPage() {
    var path = String(window.location.pathname || '').replace(/\/index\.html$/, '');
    try {
      if (window.DemoAccount && window.DemoAccount.onLoginPage) return !!window.DemoAccount.onLoginPage();
    } catch (e) {}
    return /\/abc-tutoring\/account\/?$/.test(path);
  }

  function inCenterSection() {
    try { return !!(window.DemoAccount && window.DemoAccount.onCenterSection && window.DemoAccount.onCenterSection()); } catch (e) {
      try {
        if (window.DemoAccount && window.DemoAccount.onCenterSection) return !!window.DemoAccount.onCenterSection();
      } catch (e2) {}
      return /\/abc-tutoring(\/|$)/.test(String(window.location.pathname || ''));
    }
  }

  function demoOpen() {
    try { return !!(window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active()); } catch (e) { return false; }
  }

  function seatOpen() {
    try { return !!(window.DemoAccount && window.DemoAccount.seatActive && window.DemoAccount.seatActive()); } catch (e) { return false; }
  }

  function paidAdminOpen() {
    try { return !!(window.DemoAccount && window.DemoAccount.paidAdmin && window.DemoAccount.paidAdmin()); } catch (e) { return false; }
  }

  function studentOpen() {
    try { return !!(window.DemoAccount && window.DemoAccount.studentActive && window.DemoAccount.studentActive()); } catch (e) { return false; }
  }

  function centerBound() {
    try { return !!(window.DemoAccount && window.DemoAccount.centerBound && window.DemoAccount.centerBound()); } catch (e) { return demoOpen() || seatOpen() || studentOpen(); }
  }

  function centerAccount() {
    return inCenterSection() || centerBound();
  }

  function sharedDemo() {
    try { return !!(window.DemoAccount && window.DemoAccount.holdsWrites && window.DemoAccount.holdsWrites()); } catch (e) { return demoOpen() || studentOpen(); }
  }

  function demoUnitAllowed() {
    if (!demoOpen()) return true;
    var here = '';
    try { here = herePlace(); } catch (e) { here = ''; }
    if (window.PracticeGate && PracticeGate.isBoss(here)) return true;
    try {
      if (window.DemoAccount && window.DemoAccount.lockedPath && window.DemoAccount.lockedPath(here)) return false;
    } catch (e) {}
    return true;
  }

  function practiceOpenNow() {
    if (demoOpen()) return demoUnitAllowed();
    return seatOpen() || studentOpen() || paidAdminOpen();
  }

  function practiceClosed() {
    try { return !!(window.PracticeGate && PracticeGate.isPractice(currentPlace())); } catch (e) { return false; }
  }

  function goSignIn() {
    if (leaving || isSignInPage()) return;
    leaving = true;
    var href = 'account/';
    try { if (P) href = accountHref(); } catch (e) {}
    window.location.replace(href);
  }

  function pinOpenTop() {
    var armed = false;
    try { armed = sessionStorage.getItem(OPEN_TOP_KEY) === '1'; } catch (e) { return; }
    if (!armed) return;
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e2) {}
    function top() { window.scrollTo(0, 0); }
    top();
    document.addEventListener('DOMContentLoaded', top);
    window.addEventListener('pageshow', top);
    window.addEventListener('load', function () {
      top();
      requestAnimationFrame(function () {
        top();
        try { sessionStorage.removeItem(OPEN_TOP_KEY); } catch (e3) {}
        try { if ('scrollRestoration' in history) history.scrollRestoration = 'auto'; } catch (e4) {}
      });
    });
  }
  pinOpenTop();

  if (practiceClosed()) {
    document.documentElement.classList.add('site-locked');
    if (!document.getElementById('site-lock-style')) {
      var lockStyle = document.createElement('style');
      lockStyle.id = 'site-lock-style';
      lockStyle.textContent = 'html.site-locked body{visibility:hidden;pointer-events:none}';
      (document.head || document.documentElement).appendChild(lockStyle);
    }
  }

  try {
    var savedSession = localStorage.getItem(AUTH_KEY) || '';
    if (savedSession) document.documentElement.classList.add('account-booting');
    if (savedSession.indexOf('access_token') !== -1) {
      document.documentElement.setAttribute('data-signed-in', 'yes');
    } else dropGuestProgress();
  } catch (e) { /* private mode */ }

  setTimeout(function () {
    document.documentElement.classList.remove('account-booting');
    if (!document.documentElement.classList.contains('site-locked') || sentToPay) return;
    if (userId) {
      unhide();
      return;
    }
    var raw = '';
    try { raw = localStorage.getItem(AUTH_KEY) || ''; } catch (e) {}
    if (raw.indexOf('access_token') === -1 && practiceClosed()) showPracticeList(false);
  }, 8000);

  var watched = {};
  if (P) {
    watched[P.KEYS.badges] = true;
    watched[P.KEYS.profile] = true;
    watched[P.KEYS.mastery] = true;
    watched[P.KEYS.matchBest] = true;
    watched[P.KEYS.timedBest] = true;
    watched[P.KEYS.lastPlace] = true;
  }

  try {
    var originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (!quiet && this === localStorage && P && watched[key] && !userId) return;
      originalSet.call(this, key, value);
      if (quiet || this !== localStorage || !P) return;
      if (key === P.KEYS.profile) originalSet.call(this, P.PROFILE_AT, String(Date.now()));
      if (key === P.KEYS.lastPlace) originalSet.call(this, P.LAST_AT, String(Date.now()));
      if (watched[key]) schedulePush();
    };
  } catch (e2) { /* storage locked */ }

  function finishUnhide() {
    document.documentElement.classList.remove('account-booting');
    document.documentElement.classList.remove('site-locked');
  }

  function herePlace() {
    try { return currentPlace(); } catch (e) { return ''; }
  }

  function leavePractice() {
    if (!window.PracticeGate) return;
    if (!PracticeGate.isPractice(herePlace())) PracticeGate.clearPass(sessionStorage);
  }

  function editorPromise() {
    if (editorJob) return editorJob;
    var cached = window.PracticeGate ? PracticeGate.editorCache(localStorage, userId) : '';
    editorJob = client.rpc('is_content_editor').then(function (check) {
      var yes = !!(check && !check.error && check.data === true);
      if (window.PracticeGate) PracticeGate.writeEditor(localStorage, userId, yes);
      return yes ? 'yes' : 'no';
    }).catch(function () {
      return cached === 'yes' || cached === 'no' ? cached : 'no';
    });
    return editorJob;
  }

  var GIFT_KEY = 'practice-gifts';

  function readGifts() {
    try {
      var data = JSON.parse(localStorage.getItem(GIFT_KEY) || '{}');
      if (!data || !Array.isArray(data.opened)) data = { gift: 0, opened: [] };
      return data;
    } catch (e) {
      return { gift: 0, opened: [] };
    }
  }

  function writeGifts(data) {
    var next = {
      gift: Number(data && data.gift) || 0,
      opened: data && Array.isArray(data.opened) ? data.opened : [],
      welcome: Number(data && data.welcome) || 0,
      invite: Number(data && data.invite) || 0,
      inviteCode: data && data.inviteCode || '',
      friend: Number(data && data.friend) || 0,
      boundCode: data && data.boundCode || '',
      canBind: !(data && data.canBind === false),
      paid: !!(data && data.paid),
      invited: Number(data && data.invited) || 0,
      waiting: Number(data && data.waiting) || 0
    };
    try { localStorage.setItem(GIFT_KEY, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  function giftKey(value) {
    if (!window.PracticeGate) return '';
    var next = PracticeGate.practiceReturn(value) || '';
    if (!next) return '';
    var path = next.split('?')[0].replace(/\/+$/, '');
    var unit = PracticeGate.unitFrom(next);
    return path + (unit ? '?unit=' + unit : '');
  }

  function giftOpen(here) {
    var key = giftKey(here);
    if (!key) return false;
    return readGifts().opened.indexOf(key) !== -1;
  }

  function freeJustOpened() {
    var saved = '';
    try { saved = sessionStorage.getItem('practice-free-open') || ''; } catch (e) { return false; }
    if (!saved) return false;
    return giftKey(herePlace()) === saved || herePlace().indexOf(saved.split('?')[0]) === 0;
  }

  window.PracticeGifts = {
    read: readGifts,
    key: giftKey,
    use: function (item) {
      if (!client) return Promise.reject(new Error('locked'));
      return client.rpc('practice_use_gift', { item: item }).then(function (result) {
        if (result.error || !result.data) throw new Error('gift');
        writeGifts(result.data);
        return result.data;
      });
    },
    mark: function (item) {
      if (!item) return;
      var data = readGifts();
      if (data.opened.indexOf(item) === -1) {
        data.opened.push(item);
        data.gift = Math.max(0, (Number(data.gift) || 0) - 1);
      }
      writeGifts(data);
    },
    refresh: function () {
      if (!client) return Promise.resolve();
      return client.rpc('practice_offers').then(function (result) {
        if (result && result.data) writeGifts(result.data);
      }).catch(function () {});
    }
  };

  function accountChoiceHref(next) {
    var account = pageHref('account/');
    var safe = '';
    try { safe = P && P.safeNext ? P.safeNext(next || '') : ''; } catch (e) {}
    return safe ? account + '?next=' + encodeURIComponent(safe) : account;
  }

  function askGuest(next) {
    if (document.getElementById('practice-guest-ask')) return;
    var wrap = document.createElement('div');
    wrap.id = 'practice-guest-ask';
    wrap.className = 'account-ask';
    var panel = document.createElement('div');
    panel.className = 'account-ask-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'practice-guest-ask-title');
    var title = document.createElement('h2');
    title.id = 'practice-guest-ask-title';
    title.textContent = 'Sign in to continue';
    var zh = document.createElement('p');
    zh.lang = 'zh-Hant';
    zh.textContent = '要登入才可以繼續。未有帳戶可以在登入頁申請。';
    var actions = document.createElement('div');
    actions.className = 'account-ask-actions';
    var signIn = document.createElement('a');
    signIn.className = 'btn btn-primary';
    signIn.href = accountChoiceHref(next);
    signIn.textContent = 'Sign in 登入';
    function close() { wrap.remove(); }
    wrap.addEventListener('click', function (event) {
      if (event.target === wrap) close();
    });
    actions.appendChild(signIn);
    panel.appendChild(title);
    panel.appendChild(zh);
    panel.appendChild(actions);
    wrap.appendChild(panel);
    document.body.appendChild(wrap);
    signIn.focus();
  }

  window.PracticeGuestAsk = askGuest;

  var wallJob = null;

  function presentWall(guest, admin) {
    if (guest) document.documentElement.setAttribute('data-practice-guest', 'yes');
    else document.documentElement.removeAttribute('data-practice-guest');
    if (admin) document.documentElement.setAttribute('data-practice-admin', 'yes');
    else document.documentElement.removeAttribute('data-practice-admin');
    document.documentElement.setAttribute('data-practice-lock', 'yes');
    function finish() { finishUnhide(); }
    var ready = !guest && client && window.PracticeGifts ? PracticeGifts.refresh() : Promise.resolve();
    ready.then(function () { showWall(finish); }, function () { showWall(finish); });
  }

  function showWall(finish) {
    if (window.PracticeWall) {
      window.PracticeWall.apply().then(finish, finish);
      return;
    }
    if (wallJob) {
      wallJob.then(finish, finish);
      return;
    }
    wallJob = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = pageHref('assets/practice-wall.js?v=15');
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(); };
      document.head.appendChild(script);
    }).then(function () {
      if (window.PracticeWall) return window.PracticeWall.apply();
    });
    wallJob.then(finish, finish);
  }

  function topGo(url) {
    sentToPay = true;
    try {
      if (window.top && window.top !== window) {
        window.top.location.replace(url);
        return;
      }
    } catch (e) {}
    location.replace(url);
  }

  function sendBossWall(kind) {
    if (sentToPay) return;
    var next = 'practice/grammar/boss/';
    if (kind === 'guest') {
      try {
        if (window.parent && window.parent !== window && window.parent.PracticeGuestAsk) {
          sentToPay = true;
          window.parent.PracticeGuestAsk(next);
          if (window.parent.RevisionPlaceBoss && window.parent.RevisionPlaceBoss.close) {
            window.parent.RevisionPlaceBoss.close();
          }
          return;
        }
      } catch (e) {}
      topGo(accountChoiceHref(next));
      return;
    }
    if (!window.PracticeGate) return;
    var sale = PracticeGate.salePlace(next, localStorage);
    topGo(pageHref(PracticeGate.payQuery(sale, next)));
  }

  function bossDecision() {
    return new Promise(function (resolve) {
      if (!window.PracticeGate) {
        resolve('open');
        return;
      }
      var raw = '';
      try { raw = localStorage.getItem(AUTH_KEY) || ''; } catch (e) {}
      if (raw.indexOf('access_token') === -1) {
        resolve('guest');
        return;
      }
      if (PracticeGate.hasPass(sessionStorage) || practiceOpenNow()) {
        resolve('open');
        return;
      }
      ensureClient().then(function (live) {
        return live.auth.getSession().then(function (result) {
          var session = result.data && result.data.session;
          if (!session) {
            resolve('guest');
            return null;
          }
          var sale = PracticeGate.salePlace('practice/grammar/boss/', localStorage);
          return Promise.all([
            live.rpc('practice_open', {
              book: sale.book,
              series: sale.series,
              level: sale.level,
              term: sale.term,
              unit: 0
            }),
            editorPromise()
          ]);
        });
      }).then(function (pair) {
        if (!pair) return;
        var paid = !!(pair[0] && !pair[0].error && pair[0].data === true);
        var isEditor = pair[1] === 'yes';
        resolve(paid || isEditor ? 'open' : 'pay');
      }).catch(function () { resolve('pay'); });
    });
  }

  window.PracticeAccess = { boss: bossDecision };

  function showPracticeList(admin) {
    if (sentToPay) return;
    if (!window.PracticeGate || !PracticeGate.isPractice(herePlace())) {
      finishUnhide();
      return;
    }
    var here = herePlace();
    if (PracticeGate.isBoss(here)) {
      if (admin) {
        finishUnhide();
        return;
      }
      sendBossWall(userId ? 'pay' : 'guest');
      return;
    }
    if (!PracticeGate.isHub(here)) {
      var hub = PracticeGate.hubFor(here);
      if (!hub) {
        finishUnhide();
        return;
      }
      sentToPay = true;
      location.replace(pageHref(hub));
      return;
    }
    presentWall(!userId, !!admin);
  }

  function sendToPay() {
    if (sentToPay || !window.PracticeGate) return;
    var sale = PracticeGate.salePlace(herePlace(), localStorage);
    var next = PracticeGate.practiceReturn(herePlace()) || PracticeGate.hubFor(herePlace()) || 'practice/';
    sentToPay = true;
    location.replace(pageHref(PracticeGate.payQuery(sale, next)));
  }

  function unhide() {
    if (sentToPay) return;
    if (!window.PracticeGate || !PracticeGate.isPractice(herePlace())) {
      leavePractice();
      finishUnhide();
      return;
    }
    if (practiceOpenNow() || PracticeGate.hasPass(sessionStorage) || giftOpen(herePlace()) || freeJustOpened()) {
      finishUnhide();
      return;
    }
    if (!client || !userId) {
      showPracticeList(false);
      return;
    }
    var here = herePlace();
    var sale = PracticeGate.salePlace(here, localStorage);
    var opened = client.rpc('practice_open', {
      book: sale.book,
      series: sale.series,
      level: sale.level,
      term: sale.term,
      unit: sale.unitNumber
    });
    var editor = editorPromise();
    Promise.all([opened, editor]).then(function (pair) {
      if (sentToPay) return;
      var paid = !!(pair[0] && !pair[0].error && pair[0].data === true);
      var isEditor = pair[1] === 'yes';
      if (paid || (window.PracticeGate && PracticeGate.isBoss(here) && isEditor)) {
        finishUnhide();
        return;
      }
      showPracticeList(isEditor);
    }).catch(function () {
      if (!sentToPay) showPracticeList(false);
    });
  }

  function siteRoot() {
    var src = (scriptEl && scriptEl.src) || '';
    var cut = src.indexOf('assets/account.js');
    return cut === -1 ? '' : src.slice(0, cut);
  }

  function vendorSrc() {
    var src = (scriptEl && scriptEl.src) || '';
    if (src.indexOf('account.js') === -1) return 'assets/vendor/supabase.js';
    return src.replace(/account\.js(?:\?.*)?$/, 'vendor/supabase.js');
  }

  function loadSdk() {
    return new Promise(function (resolve, reject) {
      if (window.supabase && window.supabase.createClient) {
        resolve();
        return;
      }
      var script = document.createElement('script');
      script.src = vendorSrc();
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('Sign-in could not load. Check the connection and try again.')); };
      document.head.appendChild(script);
    });
  }

  function ensureClient() {
    if (!cfg.url || !cfg.key) return Promise.reject(new Error('Sign-in is not configured on this copy of the site.'));
    return loadSdk().then(function () {
      if (!client) {
        client = window.supabase.createClient(cfg.url, cfg.key, {
          auth: {
            storageKey: AUTH_KEY,
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false
          }
        });
      }
      return client;
    });
  }

  function labelFromUser(user) {
    var email = (user && user.email) || '';
    var name = email.split('@')[0] || '';
    if (name && P.usernameOk(name)) return name;
    return name || 'Account';
  }

  function pageHref(file) {
    var root = siteRoot();
    try {
      if (window.DemoAccount && window.DemoAccount.pageHref) return window.DemoAccount.pageHref(file, root || '');
    } catch (e) {}
    return (root || '') + file;
  }

  function cleanPlace(rel) {
    rel = String(rel || '').replace(/^\//, '');
    rel = rel.replace(/(^|\/)index\.html(?=[#?]|$)/, '$1');
    rel = rel.replace(/\.html(?=[#?]|$)/, '/');
    return rel;
  }

  function currentPlace() {
    try {
      var root = siteRoot();
      var rootPath = new URL(root || window.location.href).pathname;
      var path = window.location.pathname || '';
      var rel = path.indexOf(rootPath) === 0 ? path.slice(rootPath.length) : '';
      rel = cleanPlace(rel);
      if (window.DemoAccount && window.DemoAccount.stripCenter) rel = window.DemoAccount.stripCenter(rel) || rel;
      else if (window.DemoAccount && window.DemoAccount.stripCenter) rel = window.DemoAccount.stripCenter(rel) || rel;
      else if (rel.indexOf('abc-tutoring/') === 0) rel = rel.slice('abc-tutoring/'.length);
      var tail = (window.location.search || '') + (window.location.hash || '');
      return (rel || './') + tail;
    } catch (e) {
      return './';
    }
  }

  function accountHref() {
    var root = siteRoot();
    var center = inCenterSection() || centerBound();
    var loginPath = 'account/';
    try {
      if (center && window.DemoAccount && window.DemoAccount.LOGIN) loginPath = window.DemoAccount.LOGIN;
      else if (center) loginPath = 'abc-tutoring/account/';
    } catch (eLogin) {
      if (center) loginPath = 'abc-tutoring/account/';
    }
    var account = (root || '') + (center ? loginPath : 'account/');
    if (!root) return center ? loginPath : 'account/';
    try {
      var rootPath = new URL(root).pathname;
      var rel = window.location.pathname.indexOf(rootPath) === 0
        ? window.location.pathname.slice(rootPath.length)
        : '';
      if (window.location.hash) rel += window.location.hash;
      rel = cleanPlace(rel);
      if (window.DemoAccount && window.DemoAccount.stripCenter) rel = window.DemoAccount.stripCenter(rel) || rel;
      if (!rel || rel === './' || isProfileReturn(rel) || rel === 'account' || rel === 'account/' || rel.indexOf('account/') === 0) return account;
      var safe = P.safeNext(rel);
      if (!safe || isProfileReturn(safe)) return account;
      return account + '?next=' + encodeURIComponent(safe);
    } catch (e) {
      return account;
    }
  }

  function placePath(value) {
    var path = String(value || '').split('?')[0].split('#')[0];
    path = path.replace(/\/index\.html$/i, '').replace(/\.html$/i, '');
    return path.replace(/^\/+/, '').replace(/\/+$/, '');
  }

  function isProfileReturn(value) {
    return placePath(value) === 'profile';
  }

  function cardOrPractice(rel) {
    var path = placePath(rel);
    if (/^unit\d+(\/grammar)?$/.test(path) || path === 'dictation3' || path.indexOf('dictation3/') === 0) return true;
    if (path === 'practice' || path.indexOf('practice/') === 0) return true;
    return false;
  }

  function nextHref(opts) {
    var root = siteRoot();
    if (!root) root = new URL('./', window.location.href).href;
    if (opts && opts.freshAccount) return root;
    var safe = '';
    try { safe = P.safeNext(new URLSearchParams(window.location.search).get('next') || ''); } catch (e) {}
    safe = cleanPlace(safe);
    var namedDemo = displayName && window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(displayName);
    var namedSeat = displayName && window.DemoAccount && window.DemoAccount.isSeatName && window.DemoAccount.isSeatName(displayName);
    var namedStudent = displayName && window.DemoAccount && window.DemoAccount.isStudentName && window.DemoAccount.isStudentName(displayName);
    var home = 'abc-tutoring/';
    var adminHome = 'abc-tutoring/admin/';
    try {
      if (window.DemoAccount && window.DemoAccount.HOME) home = window.DemoAccount.HOME;
      if (window.DemoAccount && window.DemoAccount.ADMIN) adminHome = window.DemoAccount.ADMIN;
    } catch (eHome) {}
    var slug = home.replace(/\/$/, '');
    function centerNext(fallback) {
      var path = String(safe || '').replace(/^\/+/, '');
      if (path === slug + '/admin/center' || path === slug + '/admin/center/' || path.indexOf(slug + '/admin/center/') === 0) {
        return new URL(home, root).href;
      }
      if (path.indexOf(slug + '/') === 0) return new URL(path, root).href;
      if (path && path !== './' && path !== 'account' && path !== 'account/' && path.indexOf('account/') !== 0) {
        return new URL(home + path, root).href;
      }
      return new URL(fallback, root).href;
    }
    if (demoOpen() || namedDemo) {
      if (safe === slug + '/admin/center' || safe === slug + '/admin/center/' || safe === 'admin/center' || safe === 'admin/center/' || safe === slug + '/admin' || safe === slug + '/admin/' || safe === 'admin' || safe === 'admin/') {
        return new URL(adminHome, root).href;
      }
      return centerNext(home);
    }
    if (seatOpen() || studentOpen() || namedSeat || namedStudent || centerBound()) {
      return centerNext(home);
    }
    if (!safe || safe === './' || isProfileReturn(safe) || cardOrPractice(safe)) return root;
    return new URL(safe, root).href;
  }

  function placeKey() {
    return (window.RevisionPlace && window.RevisionPlace.STORAGE_KEY) || 'revision-place-v1';
  }

  function clearStoredBook() {
    try { localStorage.removeItem(placeKey()); } catch (e) {}
  }

  function deviceBook(ownerId) {
    if (!window.RevisionPlace) return null;
    if (ownerId && ownerId !== userId) return null;
    try { return window.RevisionPlace.started(window.RevisionPlace.read(localStorage)); } catch (e) { return null; }
  }

  function accountBook(profile) {
    if (!window.RevisionPlace || !profile || !profile.place) return null;
    try { return window.RevisionPlace.started(profile.place); } catch (e) { return null; }
  }

  function sameBook(a, b) {
    if (!a || !b) return false;
    return a.book === b.book && a.series === b.series && a.level === b.level && a.term === b.term;
  }

  function profileWithBook(profile, book) {
    var next = {};
    Object.keys(profile || {}).forEach(function (key) {
      if (key !== 'place') next[key] = profile[key];
    });
    next.place = { book: book.book, series: book.series, level: book.level, term: book.term };
    return next;
  }

  function paintAvatarGrid() {
    var grid = document.getElementById('settings-avatars');
    if (!grid || !userId || !window.Profile) return;
    var rows = window.Profile.list();
    var valid = false;
    for (var n = 0; n < rows.length; n++) {
      if (rows[n].id === settingsAvatar && rows[n].unlocked) valid = true;
    }
    if (!valid) settingsAvatar = window.Profile.display().id;
    grid.replaceChildren();
    rows.forEach(function (item) {
      var choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'profile-choice' + (item.unlocked ? '' : ' is-locked') + (item.filtered ? ' is-filtered' : '') + (item.id === settingsAvatar ? ' is-on' : '');
      choice.disabled = !item.unlocked;
      choice.setAttribute('aria-pressed', item.id === settingsAvatar ? 'true' : 'false');
      choice.setAttribute('aria-label', item.unlocked ? item.label : item.lockLabel);
      var img = document.createElement('img');
      img.src = window.Profile.resolve ? window.Profile.resolve(item.src) : item.src;
      img.alt = '';
      img.width = 72;
      img.height = 72;
      var label = document.createElement('span');
      label.className = 'settings-avatar-name';
      label.textContent = item.label;
      var note = document.createElement('span');
      note.className = 'settings-avatar-note';
      note.textContent = item.unlocked ? (item.zh || 'Free picture') : item.lockLabel;
      choice.appendChild(img);
      choice.appendChild(label);
      choice.appendChild(note);
      if (item.unlocked) {
        choice.addEventListener('click', function () {
          settingsAvatar = item.id;
          var buttons = grid.querySelectorAll('button');
          for (var i = 0; i < buttons.length; i++) {
            var on = buttons[i] === choice;
            buttons[i].classList.toggle('is-on', on);
            buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
          }
        });
      }
      grid.appendChild(choice);
    });
  }

  function paintSettings() {
    if (!userId) return;
    var nameInput = document.getElementById('settings-name');
    var userInput = document.getElementById('settings-username');
    var grid = document.getElementById('settings-avatars');
    if (!nameInput || !userInput || !grid || !window.Profile) return;
    if (!settingsPainted) {
      settingsPainted = true;
      var profile = window.Profile.load();
      settingsAvatar = profile.avatar;
      nameInput.value = profile.nickname || '';
      userInput.value = displayName && displayName !== 'Account' ? displayName : '';
    }
    paintAvatarGrid();
  }

  function paintLink() {
    document.documentElement.setAttribute('data-signed-in', userId ? 'yes' : 'no');
    var link = document.getElementById('account-link');
    if (link) {
      if (isSignInPage() && !userId) {
        var centerHome = 'abc-tutoring/';
        try { if (window.DemoAccount && window.DemoAccount.HOME) centerHome = window.DemoAccount.HOME; } catch (eBack) {}
        link.textContent = isCenterSignInPage() ? ('Back to ' + centerHome.replace(/\/$/, '')) : 'Enter without signing in';
        link.setAttribute('href', isCenterSignInPage() ? pageHref(centerHome) : (siteRoot() || './'));
      } else if (link.classList.contains('account-link-fab')) {
        link.textContent = 'Sign in';
        link.setAttribute('href', accountHref());
      } else {
        link.textContent = 'Sign in / Sign up';
        link.setAttribute('href', accountHref());
      }
    }
    if (window.Profile && window.Profile.labelChip) window.Profile.labelChip(displayName);
    paintBadges();
    paintLessons();
    var form = document.getElementById('account-form');
    var panel = document.getElementById('account-settings');
    var pending = document.getElementById('account-pending');
    if (!form && !panel) return;
    if (pending) pending.hidden = true;
    if (displayName && userId) {
      if (form) form.hidden = true;
      if (panel && !document.getElementById('profile-form')) panel.hidden = false;
      paintSettings();
    } else {
      settingsPainted = false;
      if (panel) panel.hidden = true;
      if (form) form.hidden = false;
    }
  }

  function paintBadges() {
    var slot = document.getElementById('profile-slot');
    var link = document.getElementById('badges-link');
    if (!slot || !userId) {
      if (link) link.remove();
      return;
    }
    if (!link) {
      link = document.createElement('a');
      link.id = 'badges-link';
      link.className = 'edit-lessons';
      link.textContent = 'Badges';
    }
    link.href = pageHref('badges/');
    slot.insertBefore(link, slot.firstChild);
  }

  function studioHref() {
    return pageHref('studio/?from=' + encodeURIComponent(currentPlace()));
  }

  function rememberStudioFrom() {
    var place = currentPlace();
    try { sessionStorage.setItem('revision-studio-from', place); } catch (e) {}
    var link = document.getElementById('edit-lessons');
    if (link) link.href = studioHref();
  }

  function paintLessons() {
    var current = document.getElementById('edit-lessons');
    if (!userId || !client) {
      if (current) current.remove();
      return;
    }
    var askedFor = userId;
    client.rpc('is_content_editor').then(function (check) {
      if (askedFor !== userId) return;
      var link = document.getElementById('edit-lessons');
      var allowed = check && !check.error && check.data === true;
      if (window.PracticeGate) PracticeGate.writeEditor(localStorage, askedFor, allowed);
      if (!allowed) {
        if (link) link.remove();
        return;
      }
      var slot = document.getElementById('profile-slot');
      if (!slot) return;
      if (!link) {
        link = document.createElement('a');
        link.id = 'edit-lessons';
        link.className = 'edit-lessons';
        link.textContent = 'Edit lessons';
        link.target = '_blank';
        link.rel = 'noopener';
        link.addEventListener('pointerdown', rememberStudioFrom);
        link.addEventListener('click', rememberStudioFrom);
      }
      link.href = studioHref();
      var badges = document.getElementById('badges-link');
      if (badges && badges.parentNode === slot) slot.insertBefore(link, badges.nextSibling);
      else {
        var chip = slot.querySelector('.profile-chip');
        if (chip) slot.insertBefore(link, chip);
        else slot.appendChild(link);
      }
    });
  }

  function mountLink() {
    if (document.body && document.body.classList.contains('boss-round')) {
      paintLink();
      return;
    }
    if (document.getElementById('account-link')) {
      paintLink();
      return;
    }
    var link = document.createElement('a');
    link.id = 'account-link';
    link.href = accountHref();
    var nav = document.querySelector('.nav-plain');
    if (nav) {
      link.className = 'nav-jump';
      link.textContent = 'Sign in / Sign up';
      nav.appendChild(link);
      return;
    }
    link.textContent = 'Sign in';
    link.className = 'account-link-fab';
    document.body.appendChild(link);
  }

  function showNotice() {
    var text = '';
    try { text = sessionStorage.getItem(NOTICE_KEY) || ''; } catch (e) {}
    if (!text || document.getElementById('account-notice')) return;
    try { sessionStorage.removeItem(NOTICE_KEY); } catch (e2) {}
    var note = document.createElement('p');
    note.id = 'account-notice';
    note.className = 'account-notice';
    note.setAttribute('role', 'status');
    note.textContent = text;
    var header = document.querySelector('header');
    if (header && header.parentNode) header.parentNode.insertBefore(note, header.nextSibling);
    else document.body.insertBefore(note, document.body.firstChild);
  }

  function dropGuestProgress() {
    if (!P) return;
    quiet = true;
    try { P.clearDevice(localStorage); } catch (e) {}
    quiet = false;
  }

  function schedulePush() {
    if (!hydrated || !userId) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { pushNow(); }, 500);
  }

  function sessionIsCurrent() {
    return client.rpc('session_is_current').then(function (result) {
      if (result.error) return true;
      return result.data === true;
    }).catch(function () { return true; });
  }

  function fetchRemote() {
    return client.from('learner_progress')
      .select('badges,profile,mastery,match_best,timed_best,last_place,updated_at')
      .eq('user_id', userId)
      .maybeSingle()
      .then(function (result) {
        if (result.error) throw result.error;
        if (!result.data) return { snapshot: P.emptySnapshot(), remoteAt: 0 };
        var row = result.data;
        var remoteAt = row.updated_at ? Date.parse(row.updated_at) : 0;
        return {
          snapshot: {
            badges: row.badges || {},
            profile: row.profile || {},
            mastery: row.mastery || {},
            matchBest: row.match_best || {},
            timedBest: row.timed_best || {},
            lastPlace: row.last_place || {}
          },
          remoteAt: isFinite(remoteAt) ? remoteAt : 0
        };
      });
  }

  function upsert(snapshot) {
    if (sharedDemo()) return Promise.resolve();
    return client.from('learner_progress').upsert({
      user_id: userId,
      badges: snapshot.badges || {},
      profile: snapshot.profile || {},
      mastery: snapshot.mastery || {},
      match_best: snapshot.matchBest || {},
      timed_best: snapshot.timedBest || {},
      last_place: snapshot.lastPlace || {}
    }, { onConflict: 'user_id' }).select('user_id').then(function (result) {
      if (result.error) throw result.error;
      if (!result.data || !result.data.length) return kicked();
    });
  }

  function applyPlan(plan, before) {
    if (plan.stashLocalAs) {
      P.stash(localStorage, plan.stashLocalAs, before, {
        profileAt: Number(localStorage.getItem(P.PROFILE_AT)) || 0,
        lastAt: Number(localStorage.getItem(P.LAST_AT)) || 0
      });
    }
    quiet = true;
    try {
      P.write(localStorage, plan.snapshot);
      localStorage.setItem(P.OWNER_KEY, plan.owner || '');
      localStorage.setItem(P.PROFILE_AT, String(plan.profileAt || 0));
      localStorage.setItem(P.LAST_AT, String(plan.lastAt || 0));
      if (plan.holdAnon) localStorage.setItem(P.HELD_KEY, '1');
      else localStorage.removeItem(P.HELD_KEY);
    } finally {
      quiet = false;
    }
  }

  function signOutLocal(message) {
    var pushed = hydrated && userId && client ? pushNow() : Promise.resolve();
    return pushed.catch(function () {}).then(function () {
      var job = client ? client.auth.signOut({ scope: 'local' }) : Promise.resolve();
      return job.catch(function () {});
    }).then(function () {
      userId = '';
      displayName = '';
      hydrated = false;
      dropGuestProgress();
      try {
        if (window.PracticeGate) {
          PracticeGate.clearPass(sessionStorage);
          PracticeGate.clearEditor(localStorage);
        }
      } catch (e5) {}
      if (message) {
        try { sessionStorage.setItem(NOTICE_KEY, message); } catch (e2) {}
      }
      try { sessionStorage.removeItem(RELOAD_KEY); } catch (e3) {}
      try {
        if (window.DemoAccount && window.DemoAccount.markStudent) window.DemoAccount.markStudent('');
      } catch (e6) {}
      window.location.reload();
    });
  }

  function kicked() {
    return signOutLocal('This account is signed in on another device, so this one was signed out.');
  }

  function maybeReload(before, after) {
    if (P.same(before, after)) {
      try { sessionStorage.removeItem(RELOAD_KEY); } catch (e) {}
      unhide();
      return;
    }
    var count = 0;
    try { count = Number(sessionStorage.getItem(RELOAD_KEY)) || 0; } catch (e2) {}
    if (count >= 1) {
      try { sessionStorage.removeItem(RELOAD_KEY); } catch (e3) {}
      unhide();
      return;
    }
    try { sessionStorage.setItem(RELOAD_KEY, '1'); } catch (e4) {}
    window.location.reload();
  }

  function pushNow() {
    if (sharedDemo()) return Promise.resolve();
    if (!hydrated || !userId || !client) return Promise.resolve();
    if (pushing) {
      pushAgain = true;
      return Promise.resolve();
    }
    pushing = true;
    return sessionIsCurrent().then(function (ok) {
      if (!ok) return null;
      return fetchRemote();
    }).then(function (remote) {
      if (!remote || !userId) return;
      var local = P.read(localStorage);
      var merged = P.merge(local, remote.snapshot, {
        remoteAt: remote.remoteAt,
        profileAt: Number(localStorage.getItem(P.PROFILE_AT)) || 0,
        lastAt: Number(localStorage.getItem(P.LAST_AT)) || 0
      });
      if (!P.same(local, merged)) {
        quiet = true;
        try { P.write(localStorage, merged); } finally { quiet = false; }
      }
      if (!P.same(merged, remote.snapshot)) return upsert(merged);
    }).catch(function () {}).then(function () {
      pushing = false;
      if (pushAgain) {
        pushAgain = false;
        schedulePush();
      }
    });
  }

  function startWatch() {
    if (watching) return;
    watching = true;
    setInterval(function () {
      if (!userId || !client || document.visibilityState === 'hidden') return;
      sessionIsCurrent().then(function (ok) { if (!ok && userId) kicked(); });
    }, 20000);
    document.addEventListener('visibilitychange', function () {
      if (!userId || !client || document.visibilityState !== 'hidden') return;
      pushNow();
    });
  }

  function hydrate(opts) {
    opts = opts || {};
    var hadToken = false;
    try { hadToken = !!localStorage.getItem(AUTH_KEY); } catch (e) {}
    if (!hadToken && !opts.afterLogin) {
      dropGuestProgress();
      paintLink();
      if (practiceClosed()) showPracticeList(false);
      else unhide();
      return Promise.resolve();
    }
    return ensureClient().then(function () {
      return client.auth.getSession();
    }).then(function (sessionResult) {
      var session = sessionResult.data && sessionResult.data.session;
      if (!session || !session.user) {
        userId = '';
        displayName = '';
        hydrated = false;
        if (hadToken && !opts.afterLogin) {
          try {
            sessionStorage.setItem(NOTICE_KEY, 'You were signed out. If this account was opened on another device, sign in again here.');
          } catch (e) {}
        }
        dropGuestProgress();
        paintLink();
        if (practiceClosed()) {
          showPracticeList(false);
          return null;
        }
        showNotice();
        unhide();
        return null;
      }
      userId = session.user.id;
      displayName = labelFromUser(session.user);
      var leftoverDemoStudent = window.DemoAccount && (
        (window.DemoAccount.isStudentName && window.DemoAccount.isStudentName(displayName)) ||
        (window.DemoAccount.isSeatName && window.DemoAccount.isSeatName(displayName))
      );
      if (leftoverDemoStudent) {
        return signOutLocal('');
      }
      var roleJob = Promise.resolve().then(function () {
        if (!client || !userId) return null;
        return client.rpc('my_center_session');
      }).then(function (result) {
        var data = result && result.data ? result.data : {};
        if (typeof data === 'string') {
          try { data = JSON.parse(data); } catch (eParse) { data = {}; }
        }
        var role = String((data && data.role) || '');
        var slug = String((data && data.slug) || '');
        var level = String((data && data.level) || '');
        var here = '';
        try { here = window.DemoAccount && window.DemoAccount.currentSlug ? window.DemoAccount.currentSlug() : ''; } catch (eSlug) {}
        if (window.DemoAccount && window.DemoAccount.rememberRole) {
          window.DemoAccount.rememberRole(role, slug, level);
        }
        if (here && role && slug && slug !== here) {
          return signOutLocal('').then(function () { return 'signed-out'; });
        }
        if (here && here !== 'abc-tutoring' && !role && userId) {
          return signOutLocal('').then(function () { return 'signed-out'; });
        }
        return null;
      }).catch(function () {
        if (window.DemoAccount && window.DemoAccount.markStudent) {
          window.DemoAccount.markStudent('');
        }
      });
      return roleJob.then(function (roleState) {
      if (roleState === 'signed-out') return null;
      if (!opts.afterLogin && document.getElementById('account-form') && !document.getElementById('account-settings')) {
        var namedCenter = centerBound() || (window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(displayName));
        var home = 'abc-tutoring/';
        try { if (window.DemoAccount && window.DemoAccount.HOME) home = window.DemoAccount.HOME; } catch (eHome2) {}
        if (isCenterSignInPage() && !namedCenter) {
          window.location.replace((siteRoot() || '') + home);
          return null;
        }
        window.location.replace(namedCenter ? ((siteRoot() || '') + home) : pageHref('profile/'));
        return null;
      }
      return sessionIsCurrent().then(function (ok) {
        if (sharedDemo()) {
          return { snapshot: P.emptySnapshot(), remoteAt: 0, sharedDemo: true };
        }
        if (ok) return fetchRemote();
        return client.rpc('claim_session').then(function (claimed) {
          if (claimed && claimed.data === true) return fetchRemote();
          kicked();
          return null;
        });
      });
      });
    }).then(function (remote) {
      if (!remote) return;
      if (remote.sharedDemo) {
        var blank = P.emptySnapshot();
        quiet = true;
        try {
          P.write(localStorage, blank);
          localStorage.setItem(P.OWNER_KEY, userId);
        } finally {
          quiet = false;
        }
        paintLink();
        if (opts.afterLogin) {
          try { sessionStorage.setItem(OPEN_TOP_KEY, '1'); } catch (e) {}
          try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e2) {}
          window.location.href = nextHref(opts);
          return;
        }
        hydrated = true;
        if (window.DemoAccount && window.DemoAccount.mark) window.DemoAccount.mark();
        if (window.DemoAccount && window.DemoAccount.paintAdminLink) window.DemoAccount.paintAdminLink();
        unhide();
        return;
      }
      var before = P.read(localStorage);
      var owner = '';
      try { owner = localStorage.getItem(P.OWNER_KEY) || ''; } catch (e) {}
      var keptBook = opts.freshAccount ? null : deviceBook(owner);
      var stash = owner && owner !== userId ? P.readStash(localStorage, userId) : { snapshot: null, found: false, profileAt: 0, lastAt: 0 };
      var plan = P.planHydration({
        local: before,
        remote: remote.snapshot,
        remoteAt: remote.remoteAt,
        localOwner: owner,
        userId: userId,
        profileAt: Number(localStorage.getItem(P.PROFILE_AT)) || 0,
        lastAt: Number(localStorage.getItem(P.LAST_AT)) || 0,
        stashed: stash.found ? stash.snapshot : P.emptySnapshot(),
        stashProfileAt: stash.profileAt,
        stashLastAt: stash.lastAt
      });
      applyPlan(plan, before);
      if (opts.afterLogin) {
        var book = opts.freshAccount ? null : (accountBook(plan.snapshot.profile) || keptBook);
        if (!book) clearStoredBook();
        else {
          try { window.RevisionPlace.write(localStorage, book); } catch (eBook) {}
          if (!sameBook(accountBook(plan.snapshot.profile), book)) {
            plan.snapshot.profile = profileWithBook(plan.snapshot.profile, book);
            plan.upload = true;
            quiet = true;
            try { localStorage.setItem(P.KEYS.profile, JSON.stringify(plan.snapshot.profile)); } catch (eProfile) {}
            quiet = false;
          }
        }
      }
      paintLink();
      var saved = plan.upload ? upsert(plan.snapshot) : Promise.resolve();
      return saved.then(function () {
        if (opts.afterLogin) {
          try { sessionStorage.setItem(OPEN_TOP_KEY, '1'); } catch (e) {}
          try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e2) {}
          window.location.href = nextHref(opts);
          return;
        }
        hydrated = true;
        if (window.DemoAccount && window.DemoAccount.mark) window.DemoAccount.mark();
        if (window.DemoAccount && window.DemoAccount.paintAdminLink) window.DemoAccount.paintAdminLink();
        startWatch();
        maybeReload(before, plan.snapshot);
      });
    }).catch(function () {
      paintLink();
      if (userId) unhide();
      else if (practiceClosed()) showPracticeList(false);
      else unhide();
    });
  }

  function readInvokeError(error) {
    var response = error && error.context;
    if (response && typeof response.json === 'function') {
      return response.json().then(function (body) {
        return (body && body.error) || 'Could not create the account.';
      }).catch(function () {
        return 'Could not create the account.';
      });
    }
    return Promise.resolve((error && error.message) || 'Could not create the account.');
  }

  function signIn(name, pass, created) {
    var login = window.DemoAccount && window.DemoAccount.loginName ? window.DemoAccount.loginName(name) : name;
    var email = P.emailForUsername(login);
    if (!email && window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(name)) {
      email = login + '@learners.localhost';
    }
    return client.auth.signInWithPassword({
      email: email,
      password: pass
    }).then(function (result) {
      if (result.error || !result.data || !result.data.session) {
        throw new Error(created
          ? 'The account was created, but sign-in failed. Try signing in.'
          : 'That username and password do not match.');
      }
      userId = result.data.session.user.id;
      displayName = labelFromUser(result.data.session.user);
      return result.data.session;
    });
  }

  function signup(name, pass) {
    return client.functions.invoke('username-signup', {
      body: { username: name, password: pass }
    }).then(function (result) {
      if (result.error) {
        return readInvokeError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      if (result.data && result.data.error) throw new Error(result.data.error);
      return signIn(name, pass, true);
    });
  }

  function showError(message) {
    var error = document.getElementById('account-error');
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
  }

  function wireForm() {
    wireSettings();
    var form = document.getElementById('account-form');
    if (!form) return;
    var mode = 'signin';
    var username = document.getElementById('account-username-input');
    var password = document.getElementById('account-password');
    var submit = document.getElementById('account-submit');
    var toggle = document.getElementById('account-toggle');
    var title = document.getElementById('account-mode-title');
    var signOutBtn = document.getElementById('account-signout');
    try {
      if (localStorage.getItem(AUTH_KEY)) {
        form.hidden = true;
        var pending = document.getElementById('account-pending');
        if (pending) pending.hidden = false;
      }
    } catch (e) {}
    function setMode(next) {
      if (isCenterSignInPage()) next = 'signin';
      mode = next;
      var signingUp = mode === 'signup';
      var screen = document.getElementById('account-screen');
      var kicker = document.getElementById('account-kicker');
      var lead = document.getElementById('account-lead');
      var zh = document.getElementById('account-zh');
      var note = document.getElementById('account-aside-note');
      var formKicker = document.getElementById('account-form-kicker');
      if (screen) screen.setAttribute('data-mode', signingUp ? 'signup' : 'signin');
      if (kicker) kicker.textContent = signingUp ? 'New account' : 'Welcome back';
      if (title) title.textContent = signingUp ? 'Create account' : 'Sign in';
      if (lead) {
        if (isCenterSignInPage()) {
          lead.textContent = 'Teachers and students sign in with the username and password from this center.';
        } else {
          lead.textContent = signingUp
            ? 'Choose a username and a password. No email, and nothing to confirm.'
            : 'Sign in to unlock practice and free opens.';
        }
      }
      if (zh) {
        if (isCenterSignInPage()) {
          zh.textContent = '老師和學生請用這間補習社的使用者名稱和密碼登入。';
        } else {
          zh.textContent = signingUp
            ? '用使用者名稱和密碼註冊。不用電郵，也不用確認。'
            : '登入後可以付費解鎖練習，以及使用 free 次數。字卡不用登入。';
        }
      }
      if (note) {
        note.textContent = signingUp
          ? 'One device at a time. A new sign-in closes the other device.'
          : 'A new sign-in closes the other device. Lesson editors can stay signed in on more than one.';
      }
      if (formKicker) formKicker.textContent = signingUp ? 'Create a new username' : 'Sign in with your username';
      if (submit) submit.textContent = signingUp ? 'Create account' : 'Sign in';
      if (toggle) {
        toggle.hidden = isCenterSignInPage();
        toggle.textContent = signingUp
          ? 'Already have an account? Sign in here.'
          : "Don't have an account? Create one here.";
      }
      if (password) password.autocomplete = signingUp ? 'new-password' : 'current-password';
    }
    if (toggle) {
      toggle.addEventListener('click', function () {
        setMode(mode === 'signup' ? 'signin' : 'signup');
      });
    }
    setMode('signin');
  function wireSettings() {
    var profileTab = document.getElementById('tab-profile');
    var accountTab = document.getElementById('tab-account');
    var subscriptionTab = document.getElementById('tab-subscription');
    var profileForm = document.getElementById('profile-form');
    var accountPanel = document.getElementById('account-settings');
    var subscriptionPanel = document.getElementById('subscription-panel');
    function showPanel(which) {
      if (profileForm) profileForm.hidden = which !== 'profile';
      if (accountPanel) accountPanel.hidden = which !== 'account';
      if (subscriptionPanel) subscriptionPanel.hidden = which !== 'subscription';
      var inviteCard = document.getElementById('invite-redeem');
      if (inviteCard) inviteCard.hidden = centerAccount() || which !== 'account';
      if (profileTab) profileTab.setAttribute('aria-selected', which === 'profile' ? 'true' : 'false');
      if (accountTab) accountTab.setAttribute('aria-selected', which === 'account' ? 'true' : 'false');
      if (subscriptionTab) subscriptionTab.setAttribute('aria-selected', which === 'subscription' ? 'true' : 'false');
      if (which === 'account') loadInvite();
    }
    function inviteLine(data) {
      var parts = [];
      var invited = Number(data.invited) || 0;
      var waiting = Number(data.waiting) || 0;
      var invite = Number(data.invite) || 0;
      if (invited) parts.push('已有 ' + invited + ' 位朋友付了錢');
      if (waiting) parts.push(waiting + ' 位已填你的碼，他們付了錢你才得到券');
      if (invite) parts.push('邀請券 ' + invite + ' 張');
      if (invite >= 10) parts.push('已經有 10 張，不能再加');
      if (!parts.length) parts.push('還沒有人用你的邀請碼付款');
      return parts.join('。') + '。';
    }
    function paintInviteCard(data) {
      var own = document.getElementById('invite-own-code');
      var stats = document.getElementById('invite-stats');
      var bind = document.getElementById('invite-bind');
      var bound = document.getElementById('invite-bound');
      var code = data && data.boundCode || '';
      if (own) own.textContent = data && data.inviteCode || '—';
      if (stats) stats.textContent = inviteLine(data || {});
      if (bind) bind.hidden = (data && data.canBind === false) || !!code;
      if (!bound) return;
      if (code) {
        bound.hidden = false;
        bound.textContent = '已填朋友的邀請碼 ' + code + '。你多一次 HK$15。一張單只用一張券，另一張留到下次。';
      } else if (data && data.paid) {
        bound.hidden = false;
        bound.textContent = '已付過款，不能再填邀請碼。';
      } else {
        bound.hidden = true;
        bound.textContent = '';
      }
    }
    function loadInvite() {
      if (centerAccount() || !client || !document.getElementById('invite-redeem')) return;
      client.rpc('practice_offers').then(function (result) {
        if (result && result.data) paintInviteCard(result.data);
      }).catch(function () {});
    }
    function copyInviteCode() {
      var own = document.getElementById('invite-own-code');
      var button = document.getElementById('invite-copy');
      var code = own && own.textContent || '';
      if (!button || !code || code === '—') return;
      var mark = function () {
        button.setAttribute('data-copied', 'yes');
        button.textContent = '已複製';
        setTimeout(function () {
          button.removeAttribute('data-copied');
          button.textContent = '複製';
        }, 1200);
      };
      var fallback = function () {
        var field = document.createElement('textarea');
        field.value = code;
        document.body.appendChild(field);
        field.select();
        try { document.execCommand('copy'); } catch (e) {}
        field.remove();
        mark();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(mark, fallback);
      } else fallback();
    }
    if (profileTab) profileTab.addEventListener('click', function () { showPanel('profile'); });
    if (accountTab) accountTab.addEventListener('click', function () { showPanel('account'); });
    if (subscriptionTab) subscriptionTab.addEventListener('click', function () { showPanel('subscription'); });
    var inviteCopy = document.getElementById('invite-copy');
    if (inviteCopy) inviteCopy.addEventListener('click', copyInviteCode);
    var inviteGo = document.getElementById('invite-redeem-go');
    if (inviteGo) {
      inviteGo.addEventListener('click', function () {
        var field = document.getElementById('invite-code');
        var message = document.getElementById('invite-message');
        var code = String(field && field.value || '').trim();
        function showInvite(text) {
          if (!message) return;
          message.textContent = text;
          message.hidden = !text;
        }
        if (!code) {
          showInvite('請先輸入邀請碼。');
          return;
        }
        if (!client) {
          showInvite('未能填上。');
          return;
        }
        inviteGo.disabled = true;
        showInvite('正在填上…');
        client.rpc('practice_redeem', { code: code }).then(function (result) {
          inviteGo.disabled = false;
          var data = result && result.data;
          if (result.error || !data) {
            showInvite('未能填上。');
            return;
          }
          paintInviteCard(data);
          showInvite(data.message || '');
        }).catch(function () {
          inviteGo.disabled = false;
          showInvite('未能填上。');
        });
      });
    }
    if (profileForm) {
      profileForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var message = document.getElementById('profile-message');
        function showProfile(text, bad) {
          if (!message) return;
          message.textContent = text;
          message.hidden = !text;
          message.classList.toggle('account-error', !!bad);
        }
        if (!window.Profile) return;
        var saved = window.Profile.save({
          nickname: document.getElementById('settings-name').value,
          avatar: settingsAvatar || window.Profile.load().avatar
        });
        if (!saved.ok) {
          showProfile(saved.reason === 'storage' ? 'Could not save on this device.' : 'Type a name to continue.', true);
          return;
        }
        var chipName = document.querySelector('.profile-chip-name');
        if (chipName) chipName.textContent = saved.profile.nickname;
        if (window.Profile.refresh) window.Profile.refresh();
        showProfile('Saved.', false);
      });
    }
    var signOutBtn = document.getElementById('account-signout');
    if (signOutBtn) signOutBtn.addEventListener('click', function () { signOutLocal(''); });
    var settingsForm = document.getElementById('account-settings');
    if (settingsForm) {
      settingsForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var message = document.getElementById('settings-message');
        var name = document.getElementById('settings-name').value;
        var username = window.ProgressSync.normalizeUsername(document.getElementById('settings-username').value);
        var password = document.getElementById('settings-password').value;
        var repeat = document.getElementById('settings-password-2').value;
        function showSettings(text, bad) {
          if (!message) return;
          message.textContent = text;
          message.hidden = !text;
          message.classList.toggle('account-error', !!bad);
        }
        if (!window.Profile) return;
        var saved = window.Profile.save({ nickname: name, avatar: settingsAvatar || window.Profile.load().avatar });
        if (!saved.ok) {
          showSettings(saved.reason === 'storage' ? 'Could not save on this device.' : 'Type a name to continue.', true);
          return;
        }
        if (window.Profile.labelChip) window.Profile.labelChip(displayName);
        var chipName = document.querySelector('.profile-chip-name');
        if (chipName) chipName.textContent = saved.profile.nickname;
        if (window.Profile.refresh) window.Profile.refresh();
        if (!username || !window.ProgressSync.usernameOk(username)) {
          showSettings('Use 3–20 letters, numbers, or underscores, and start with a letter.', true);
          return;
        }
        if (password || repeat) {
          if (password !== repeat) {
            showSettings('Type the same password in both boxes.', true);
            return;
          }
          if (password.length < 6 || password.length > 72) {
            showSettings('Use a password with 6 to 72 characters.', true);
            return;
          }
        }
        showSettings('Saving…', false);
        if (sharedDemo()) {
          var passwordInputDemo = document.getElementById('settings-password');
          if (passwordInputDemo) passwordInputDemo.value = '';
          showSettings('Saved.', false);
          return;
        }
        ensureClient().then(function () {
          var job = Promise.resolve();
          if (username !== displayName) {
            job = client.rpc('change_username', { new_username: username }).then(function (result) {
              if (result.error) throw result.error;
              displayName = username;
              return client.auth.refreshSession();
            });
          }
          if (password) {
            job = job.then(function () {
              return client.auth.updateUser({ password: password }).then(function (result) {
                if (result.error) throw result.error;
              });
            }).then(function () {
              return client.rpc('save_own_seat_password', { new_password: password }).then(function () {});
            });
          }
          return job;
        }).then(function () {
          var passwordInput = document.getElementById('settings-password');
          if (passwordInput) passwordInput.value = '';
          showSettings('Saved.', false);
        }).catch(function (err) {
          var text = (err && err.message) || 'Could not save the account.';
          if (/taken/i.test(text)) text = 'That username is taken.';
          else if (/invalid username/i.test(text)) text = 'Use 3–20 letters, numbers, or underscores, and start with a letter.';
          else if (/password/i.test(text) && text.length < 180) text = text;
          else if (/change_username|function/i.test(text)) text = 'Username changes are not available yet.';
          showSettings(text, true);
        });
      });
    }
  }

    form.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.keyCode !== 13) return;
      if (event.isComposing || event.keyCode === 229) return;
      var field = event.target;
      if (!field || field.tagName !== 'INPUT' || field.form !== form) return;
      if (submit && submit.disabled) return;
      event.preventDefault();
      if (typeof form.requestSubmit === 'function') {
        if (submit) form.requestSubmit(submit);
        else form.requestSubmit();
      } else if (submit) submit.click();
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (submit && submit.disabled) return;
      var name = P.normalizeUsername(username.value);
      var pass = password.value;
      var demoName = window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(name);
      var reserved = window.DemoAccount && window.DemoAccount.reservedName && window.DemoAccount.reservedName(name);
      var created = mode === 'signup';
      var paidCenter = false;
      try { paidCenter = !!(window.DemoAccount && window.DemoAccount.paidCenter && window.DemoAccount.paidCenter()); } catch (ePaid) {}
      if (isCenterSignInPage()) {
        if (created) {
          showError(paidCenter ? 'This sign in is for this center.' : 'This sign in is for abc-tutoring accounts.');
          return;
        }
        if (!paidCenter && !demoName) {
          showError('This sign in is for abc-tutoring accounts.');
          return;
        }
      } else if (reserved) {
        showError('Use the center sign in.');
        return;
      }
      if (!demoName && !P.usernameOk(name)) {
        showError('Use 3–20 letters, numbers, or underscores, and start with a letter.');
        return;
      }
      if (created && reserved) {
        showError('That username is taken.');
        return;
      }
      if (!P.passwordOk(pass)) {
        showError('Use a password with 6 to 72 characters.');
        return;
      }
      if (submit) submit.disabled = true;
      ensureClient().then(function () {
        return created ? signup(name, pass) : signIn(name, pass, false);
      }).then(function () {
        return client.rpc('my_center_session').then(function (sessionRole) {
          var data = sessionRole && sessionRole.data ? sessionRole.data : {};
          if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch (eRole) { data = {}; }
          }
          var role = String((data && data.role) || '');
          var slug = String((data && data.slug) || '');
          var level = String((data && data.level) || '');
          var here = '';
          try { here = window.DemoAccount && window.DemoAccount.currentSlug ? window.DemoAccount.currentSlug() : ''; } catch (eHere) {}
          var isDemo = window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(displayName);
          if (window.DemoAccount && window.DemoAccount.rememberRole) {
            window.DemoAccount.rememberRole(isDemo ? 'admin' : role, isDemo ? 'abc-tutoring' : slug, level || 'p6');
          }
          if (isCenterSignInPage() && here === 'abc-tutoring' && !isDemo) {
            return client.auth.signOut({ scope: 'local' }).then(function () {
              throw new Error('This sign in is for abc-tutoring accounts.');
            });
          }
          if (isCenterSignInPage() && here && here !== 'abc-tutoring' && slug !== here) {
            return client.auth.signOut({ scope: 'local' }).then(function () {
              throw new Error('This sign in is for this center.');
            });
          }
          if (!isCenterSignInPage() && (isDemo || role)) {
            return client.auth.signOut({ scope: 'local' }).then(function () {
              throw new Error('Use the center sign in.');
            });
          }
          return client.rpc('claim_session');
        });
      }).then(function (claimed) {
        if (!claimed || claimed.error || claimed.data !== true) {
          throw new Error('Could not keep this device signed in.');
        }
        return hydrate({ afterLogin: true, freshAccount: created });
      }).catch(function (err) {
        if (submit) submit.disabled = false;
        showError((err && err.message) || 'Sign-in failed. Try again.');
        unhide();
      });
    });
  }

  var BOOK_DISCLAIMER = '本練習是 Play and Learn Club 的練習，供配合該書使用。本練習只按該書的課程範圍編寫，並不複製該書的篇章、題目或句子。本練習並非該出版社的產品，亦未經該出版社授權。';

  function mountLegalBar() {
    if (!document.body || !document.head) return;
    if (!document.getElementById('legal-css')) {
      var css = document.createElement('link');
      css.id = 'legal-css';
      css.rel = 'stylesheet';
      css.href = pageHref('assets/legal.css?v=8');
      document.head.appendChild(css);
    }
    var bar = document.getElementById('legal-bar');
    if (!bar) {
      bar = document.createElement('footer');
      bar.id = 'legal-bar';
      bar.className = 'legal-bar';
      var nav = document.createElement('nav');
      nav.setAttribute('aria-label', 'Terms and contact');
      [
        ['terms/', 'Terms', '條款'],
        ['privacy/', 'Privacy', '私隱'],
        ['contact/', 'Contact', '聯絡']
      ].forEach(function (item) {
        var link = document.createElement('a');
        link.href = pageHref(item[0]);
        link.appendChild(document.createTextNode(item[1] + ' '));
        var zh = document.createElement('span');
        zh.lang = 'zh-Hant';
        zh.textContent = item[2];
        link.appendChild(zh);
        nav.appendChild(link);
      });
      var note = document.createElement('p');
      note.textContent = '© 2026 Play and Learn Club';
      bar.appendChild(nav);
      bar.appendChild(note);
      document.body.appendChild(bar);
    }
    if (!inCenterSection() && !bar.querySelector('.legal-disclaimer')) {
      var line = document.createElement('p');
      line.className = 'legal-disclaimer';
      line.lang = 'zh-Hant';
      line.textContent = BOOK_DISCLAIMER;
      var copy = bar.querySelector('p');
      if (copy) bar.insertBefore(line, copy);
      else bar.appendChild(line);
    }
    if (window.LegalGap) window.LegalGap.park();
    else if (!document.getElementById('legal-gap-js')) {
      var gapJs = document.createElement('script');
      gapJs.id = 'legal-gap-js';
      gapJs.src = pageHref('assets/legal-gap.js?v=2');
      document.head.appendChild(gapJs);
    }
  }

  function boot() {
    mountLegalBar();
    if (!P) {
      if (practiceClosed()) showPracticeList(false);
      else unhide();
      return;
    }
    mountLink();
    if (isSignInPage()) showNotice();
    wireForm();
    var hasToken = false;
    try { hasToken = !!localStorage.getItem(AUTH_KEY); } catch (e) {}
    if (!hasToken) {
      dropGuestProgress();
      paintLink();
      if (practiceClosed()) showPracticeList(false);
      else unhide();
      return;
    }
    hydrate({ afterLogin: false });
  }

  if (window.Profile && window.Profile.onRefresh) {
    window.Profile.onRefresh(function () {
      if (userId) paintSettings();
    });
  }

  function earlyRedirect() {
    if (sentToPay || !window.PracticeGate) return;
    var here = herePlace();
    if (!PracticeGate.isPractice(here)) return;
    var raw = '';
    try { raw = localStorage.getItem(AUTH_KEY) || ''; } catch (e) { raw = ''; }
    if (raw.indexOf('access_token') === -1) {
      if (PracticeGate.isBoss(here)) {
        sendBossWall('guest');
        return;
      }
      if (PracticeGate.isHub(here)) return;
      var hub = PracticeGate.hubFor(here);
      if (!hub) return;
      sentToPay = true;
      location.replace(pageHref(hub));
    }
  }

  leavePractice();
  earlyRedirect();

  window.addEventListener('pageshow', function (event) {
    if (!event.persisted || !window.PracticeGate) return;
    var here = herePlace();
    if (!PracticeGate.isPractice(here)) {
      PracticeGate.clearPass(sessionStorage);
      return;
    }
    var raw = '';
    try { raw = localStorage.getItem(AUTH_KEY) || ''; } catch (e) { raw = ''; }
    if (raw.indexOf('access_token') === -1) {
      if (PracticeGate.isBoss(here)) {
        sendBossWall('guest');
        return;
      }
      if (PracticeGate.isHub(here)) {
        presentWall(true, false);
        return;
      }
      var hub = PracticeGate.hubFor(here);
      if (!hub) return;
      sentToPay = true;
      location.replace(pageHref(hub));
      return;
    }
    sentToPay = false;
    unhide();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
