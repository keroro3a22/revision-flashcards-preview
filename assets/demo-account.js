/* Shared demo login for abc-tutoring.
   The public homepage stays Play and Learn Club.
   After this account signs in, the center page opens and every book stays open. */
(function (root) {
  var AUTH_KEY = 'p6-sb-auth';
  var USERNAME = 'abc_tutoring';
  var ALIAS = 'abc-tutoring';
  var HOME = 'abc-tutoring/';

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

  function active() {
    var name = nameFromUser(sessionUser());
    return name === USERNAME || name === ALIAS;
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
    if (!active()) {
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

  function onPublicHome() {
    var path = pathName().replace(/\/+$/, '') || '/';
    return path === '/' || path === '';
  }

  function mark() {
    if (!root.document || !root.document.documentElement) return;
    if (!active()) {
      root.document.documentElement.removeAttribute('data-demo');
      return;
    }
    root.document.documentElement.setAttribute('data-demo', 'abc-tutoring');
    root.document.documentElement.setAttribute('data-signed-in', 'yes');
  }

  function go(href) {
    if (!root.location) return;
    root.location.replace(href);
  }

  function bootRoutes() {
    if (!root.location) return;
    var rootHref = siteRoot() || '/';
    if (onCenterPage() && !active()) {
      go(rootHref + 'account/?next=' + encodeURIComponent(HOME));
      return;
    }
    if (onPublicHome() && active()) {
      go(rootHref + HOME);
    }
  }

  mark();
  bootRoutes();

  root.DemoAccount = {
    USERNAME: USERNAME,
    ALIAS: ALIAS,
    HOME: HOME,
    active: active,
    loginName: loginName,
    isDemoName: isDemoName,
    cardsTable: cardsTable,
    practiceTable: practiceTable,
    pagesTable: pagesTable,
    resourcesTable: resourcesTable,
    clientOptions: clientOptions,
    mark: mark
  };
})(typeof window !== 'undefined' ? window : this);
