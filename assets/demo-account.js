/* Shared demo login for abc-tutoring.
   The public homepage stays Play and Learn Club.
   After this account signs in, the center page opens and every book stays open.
   Seat students also stay on the center page. They do not get the demo books. */
(function (root) {
  var AUTH_KEY = 'p6-sb-auth';
  var USERNAME = 'abc_tutoring';
  var ALIAS = 'abc-tutoring';
  var HOME = 'abc-tutoring/';
  var ADMIN = 'abc-tutoring/admin/';
  var SEAT = /^abc_p6_(0[1-9]|[1-4][0-9]|50)$/;

  function readSession() {
    try {
      return JSON.parse(root.localStorage.getItem(AUTH_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function sessionUser() {
    var data = readSession();
    if (!data) return null;
    if (data.user) return data.user;
    if (data.currentSession && data.currentSession.user) return data.currentSession.user;
    return null;
  }

  function nameFromUser(user) {
    var email = (user && user.email) || '';
    return String(email.split('@')[0] || '').toLowerCase();
  }

  function currentName() {
    return nameFromUser(sessionUser());
  }

  function active() {
    var name = currentName();
    return name === USERNAME || name === ALIAS;
  }

  function seatActive() {
    return SEAT.test(currentName());
  }

  function centerBound() {
    return active() || seatActive();
  }

  function loginName(value) {
    var name = String(value || '').trim().toLowerCase();
    if (name === ALIAS || name === USERNAME) return USERNAME;
    return name;
  }

  function isDemoName(value) {
    var name = String(value || '').trim().toLowerCase();
    return name === ALIAS || name === USERNAME;
  }

  function isSeatName(value) {
    return SEAT.test(String(value || '').trim().toLowerCase());
  }

  function reservedName(value) {
    return isDemoName(value) || isSeatName(value);
  }

  function cardsTable() {
    return active() ? 'lesson_cards_demo' : 'lesson_cards_live';
  }

  function practiceTable() {
    return active() ? 'practice_items_demo' : 'practice_items_live';
  }

  function pagesTable() {
    return active() ? 'site_pages_demo' : 'site_pages_live';
  }

  function resourcesTable() {
    return active() ? 'resources_demo' : 'resources_live';
  }

  function clientOptions() {
    if (!centerBound()) {
      return { auth: { persistSession: false, autoRefreshToken: false } };
    }
    return {
      auth: {
        storageKey: AUTH_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    };
  }

  function siteRoot() {
    var scripts = root.document && root.document.getElementsByTagName('script');
    var i;
    if (!scripts) return '';
    for (i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('assets/demo-account.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  function pathName() {
    return String((root.location && root.location.pathname) || '').replace(/\/index\.html$/, '');
  }

  function onCenterPage() {
    return /\/abc-tutoring\/?$/.test(pathName());
  }

  function onAdminPage() {
    return /\/abc-tutoring\/admin\/?$/.test(pathName());
  }

  function onPublicHome() {
    var path = pathName().replace(/\/+$/, '') || '/';
    return path === '/' || path === '';
  }

  function mark() {
    if (!root.document || !root.document.documentElement) return;
    if (active()) {
      root.document.documentElement.setAttribute('data-demo', 'abc-tutoring');
      root.document.documentElement.setAttribute('data-signed-in', 'yes');
      root.document.documentElement.setAttribute('data-center-admin', 'yes');
    } else {
      root.document.documentElement.removeAttribute('data-demo');
      root.document.documentElement.removeAttribute('data-center-admin');
    }
    if (seatActive()) {
      root.document.documentElement.setAttribute('data-center-seat', 'yes');
      root.document.documentElement.setAttribute('data-signed-in', 'yes');
    } else {
      root.document.documentElement.removeAttribute('data-center-seat');
    }
  }

  function go(href) {
    if (!root.location) return;
    root.location.replace(href);
  }

  function bootRoutes() {
    if (!root.location) return;
    var rootHref = siteRoot() || '/';
    if (onAdminPage()) {
      if (seatActive()) {
        go(rootHref + HOME);
        return;
      }
      return;
    }
    if (onCenterPage() && !centerBound()) {
      go(rootHref + 'account/?next=' + encodeURIComponent(HOME));
      return;
    }
    if (onPublicHome() && centerBound()) {
      go(rootHref + HOME);
    }
  }

  function paintAdminLink() {
    if (!root.document || !active()) return;
    var slot = root.document.getElementById('profile-slot');
    if (!slot || root.document.getElementById('center-admin-link')) return;
    var link = root.document.createElement('a');
    link.id = 'center-admin-link';
    link.className = 'edit-lessons';
    link.href = (siteRoot() || '') + ADMIN;
    link.textContent = 'Student accounts';
    slot.insertBefore(link, slot.firstChild);
  }

  mark();
  bootRoutes();
  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', paintAdminLink);
    } else {
      paintAdminLink();
    }
  }

  root.DemoAccount = {
    USERNAME: USERNAME,
    ALIAS: ALIAS,
    HOME: HOME,
    ADMIN: ADMIN,
    active: active,
    seatActive: seatActive,
    centerBound: centerBound,
    loginName: loginName,
    isDemoName: isDemoName,
    isSeatName: isSeatName,
    reservedName: reservedName,
    cardsTable: cardsTable,
    practiceTable: practiceTable,
    pagesTable: pagesTable,
    resourcesTable: resourcesTable,
    clientOptions: clientOptions,
    mark: mark,
    paintAdminLink: paintAdminLink
  };
})(typeof window !== 'undefined' ? window : this);
