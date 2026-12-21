/* Shared demo login for abc-tutoring.
   The public homepage stays Play and Learn Club.
   After this account signs in, the center page opens and every book stays open.
   The abc_student account also stays on the center page. It does not get the demo books.
   Seat rows in the admin table can sign in with the password the teacher can see. */
(function (root) {
  var AUTH_KEY = 'p6-sb-auth';
  var USERNAME = 'abc_tutoring';
  var ALIAS = 'abc-tutoring';
  var HOME = 'abc-tutoring/';
  var ADMIN = 'abc-tutoring/admin/';
  var LOGIN = 'abc-tutoring/account/';
  var SEAT = /^abc_p6_(0[1-9]|[1-4][0-9]|50|[0-9]{3})$/;
  var STUDENT = 'abc_student';
  var STUDENT_FLAG = 'p6-center-student';
  var PUBLIC_KEEP = /^(assets|covers|oxford-6b|homepage-new|terms|privacy|contact|pay|payment-return|studio|media-drafts)(\/|$)/;
  var LEARNING = /^(unit[1-6](\/grammar)?|practice(\/.*)?|game(\/.*)?|badges|profile|watch|account)(\/|$)/;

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

  function studentActive() {
    return currentName() === STUDENT;
  }

  function storedStudent() {
    try {
      return root.localStorage.getItem(STUDENT_FLAG) === currentName() && !!currentName();
    } catch (e) {
      return false;
    }
  }

  function markStudent(name) {
    try {
      if (name) root.localStorage.setItem(STUDENT_FLAG, String(name).toLowerCase());
      else root.localStorage.removeItem(STUDENT_FLAG);
    } catch (e) {}
  }

  function learnerActive() {
    return seatActive() || studentActive() || storedStudent();
  }

  function centerBound() {
    return active() || learnerActive();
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

  function isStudentName(value) {
    return String(value || '').trim().toLowerCase() === STUDENT;
  }

  function reservedName(value) {
    return isDemoName(value) || isSeatName(value) || isStudentName(value);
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

  function sitePath() {
    var path = pathName();
    var rootHref = siteRoot();
    try {
      if (rootHref) {
        var rootPath = new URL(rootHref, root.location.href).pathname;
        if (path.indexOf(rootPath) === 0) path = path.slice(rootPath.length);
      }
    } catch (e) {}
    return String(path || '').replace(/^\/+/, '');
  }

  function onCenterSection() {
    var path = pathName();
    return /\/abc-tutoring(\/|$)/.test(path);
  }

  function onCenterPage() {
    return /\/abc-tutoring\/?$/.test(pathName());
  }

  function onAdminPage() {
    return /\/abc-tutoring\/admin\/?$/.test(pathName());
  }

  function onLoginPage() {
    return /\/abc-tutoring\/account\/?$/.test(pathName());
  }

  function onPublicHome() {
    var path = pathName().replace(/\/+$/, '') || '/';
    return path === '/' || path === '';
  }

  function onPublicLogin() {
    var path = pathName();
    return /\/account\/?$/.test(path) && !onLoginPage();
  }

  function stripCenter(rel) {
    var path = String(rel || '').replace(/^\/+/, '');
    if (path === 'abc-tutoring' || path === 'abc-tutoring/') return '';
    if (path.indexOf('abc-tutoring/') === 0) return path.slice('abc-tutoring/'.length);
    return path;
  }

  function pageRoot(assetRoot) {
    var base = assetRoot || siteRoot() || '';
    if (onCenterSection() || centerBound()) return base + HOME;
    return base;
  }

  function pageHref(file, assetRoot) {
    var base = assetRoot || siteRoot() || '';
    var clean = String(file || '').replace(/^\/+/, '');
    if (!clean) return (onCenterSection() || centerBound()) ? base + HOME : (base || './');
    if (/^https?:/i.test(clean) || clean.charAt(0) === '#') return clean;
    if (!(onCenterSection() || centerBound())) return base + clean;
    if (clean.indexOf('abc-tutoring/') === 0 || clean === 'abc-tutoring') return base + clean;
    if (PUBLIC_KEEP.test(clean)) return base + clean;
    if (clean === 'account' || clean.indexOf('account/') === 0 || clean.indexOf('account?') === 0) {
      return base + LOGIN + clean.slice('account'.length).replace(/^\//, '');
    }
    return base + HOME + clean;
  }

  function loginHref(next) {
    var href = (siteRoot() || '') + LOGIN;
    var safe = String(next || '').replace(/^\/+/, '');
    if (safe && safe !== LOGIN && safe !== 'abc-tutoring/account') {
      href += '?next=' + encodeURIComponent(safe);
    }
    return href;
  }

  function mark() {
    if (!root.document || !root.document.documentElement) return;
    if (onCenterSection()) {
      root.document.documentElement.setAttribute('data-center', 'abc-tutoring');
    }
    if (active()) {
      root.document.documentElement.setAttribute('data-demo', 'abc-tutoring');
      root.document.documentElement.setAttribute('data-signed-in', 'yes');
      root.document.documentElement.setAttribute('data-center-admin', 'yes');
    } else {
      root.document.documentElement.removeAttribute('data-demo');
      root.document.documentElement.removeAttribute('data-center-admin');
    }
    if (learnerActive()) {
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

  function centerTarget(rel) {
    var path = String(rel || '').replace(/^\/+/, '');
    var tail = '';
    var cut = path.search(/[?#]/);
    if (cut !== -1) {
      tail = path.slice(cut);
      path = path.slice(0, cut);
    }
    path = path.replace(/\/+$/, '');
    if (!path || path === 'abc-tutoring') return HOME + tail;
    if (path.indexOf('abc-tutoring/') === 0) return path + '/' + tail.replace(/^\//, '');
    return HOME + path + (path.slice(-1) === '/' ? '' : '/') + tail.replace(/^\//, '');
  }

  function bootRoutes() {
    if (!root.location) return;
    var rootHref = siteRoot() || '/';
    var here = sitePath();
    var search = (root.location.search || '') + (root.location.hash || '');

    if (onAdminPage()) {
      if (learnerActive()) {
        go(rootHref + HOME);
        return;
      }
      if (!centerBound() && !sessionUser()) {
        go(rootHref + LOGIN + '?next=' + encodeURIComponent(ADMIN));
        return;
      }
      return;
    }

    if (onLoginPage()) {
      if (centerBound()) {
        var next = '';
        try { next = new URLSearchParams(root.location.search).get('next') || ''; } catch (e) {}
        next = String(next || '').replace(/^\/+/, '');
        if (next.indexOf('abc-tutoring/') === 0) go(rootHref + next);
        else go(rootHref + HOME);
      }
      return;
    }

    if (onCenterSection() && !centerBound()) {
      if (sessionUser() && currentName() && !reservedName(currentName())) {
        go(rootHref);
        return;
      }
      go(loginHref(here + search));
      return;
    }

    if (centerBound() && !onCenterSection() && !onPublicLogin()) {
      if (onPublicHome() || LEARNING.test(here) || here === '') {
        go(rootHref + centerTarget(here + search));
        return;
      }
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

  function keepPublicHref(pathname) {
    var path = String(pathname || '');
    try {
      var rootPath = new URL(siteRoot() || root.location.href).pathname;
      if (path.indexOf(rootPath) === 0) path = path.slice(rootPath.length);
    } catch (e) {}
    path = path.replace(/^\/+/, '');
    return PUBLIC_KEEP.test(path);
  }

  function rewriteUrl(value) {
    if (!value || !onCenterSection()) return value;
    var raw = String(value);
    if (raw.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(raw)) return raw;
    try {
      var url = new URL(raw, (root.document && root.document.baseURI) || root.location.href);
      if (url.origin !== root.location.origin) return raw;
      if (/\/abc-tutoring(\/|$)/.test(url.pathname)) return raw;
      if (keepPublicHref(url.pathname)) return raw;
      var rootPath = '/';
      try { rootPath = new URL(siteRoot() || root.location.href).pathname; } catch (e2) {}
      var rel = url.pathname.indexOf(rootPath) === 0 ? url.pathname.slice(rootPath.length) : url.pathname.replace(/^\/+/, '');
      rel = String(rel || '').replace(/^\/+/, '');
      if (!rel) {
        url.pathname = rootPath.replace(/\/?$/, '/') + 'abc-tutoring/';
        return url.pathname + url.search + url.hash;
      }
      if (rel === 'account' || rel.indexOf('account/') === 0) {
        url.pathname = rootPath.replace(/\/?$/, '/') + LOGIN;
        return url.pathname + url.search + url.hash;
      }
      url.pathname = rootPath.replace(/\/?$/, '/') + 'abc-tutoring/' + rel;
      return url.pathname + url.search + url.hash;
    } catch (e) {
      return raw;
    }
  }

  function rewriteNode(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === 'A' && node.getAttribute('href')) {
      var next = rewriteUrl(node.getAttribute('href'));
      if (next && next !== node.getAttribute('href')) node.setAttribute('href', next);
    }
    if (node.tagName === 'FORM' && node.getAttribute('action')) {
      var action = rewriteUrl(node.getAttribute('action'));
      if (action && action !== node.getAttribute('action')) node.setAttribute('action', action);
    }
    var kids = node.querySelectorAll ? node.querySelectorAll('a[href], form[action]') : [];
    for (var i = 0; i < kids.length; i++) rewriteNode(kids[i]);
  }

  function paintCenterChrome() {
    if (!root.document || !onCenterSection()) return;
    var brand = root.document.querySelector('.site-chrome .brand, header .brand');
    if (!brand && root.document.body && !root.document.getElementById('center-brand-bar')) {
      var header = root.document.createElement('header');
      header.id = 'center-brand-bar';
      header.className = 'topbar';
      var inner = root.document.createElement('div');
      inner.className = 'topbar-inner';
      brand = root.document.createElement('a');
      brand.className = 'brand brand-center';
      inner.appendChild(brand);
      header.appendChild(inner);
      root.document.body.insertBefore(header, root.document.body.firstChild);
    }
    if (brand && brand.getAttribute('data-center-brand') !== 'yes') {
      brand.classList.add('brand-center');
      brand.setAttribute('aria-label', 'abc-tutoring');
      brand.setAttribute('data-center-brand', 'yes');
      brand.href = (siteRoot() || '') + HOME;
      brand.replaceChildren();
      brand.appendChild(root.document.createTextNode('abc-tutoring'));
    }
    var bar = root.document.getElementById('legal-bar');
    if (!bar) {
      bar = root.document.createElement('footer');
      bar.id = 'legal-bar';
      bar.className = 'legal-bar';
      root.document.body.appendChild(bar);
    }
    if (!bar.querySelector('.powered-by')) {
      bar.replaceChildren();
      var units = root.document.createElement('nav');
      units.setAttribute('aria-label', 'Units and practice');
      [
        ['unit1/', 'Unit 1'],
        ['unit2/', 'Unit 2'],
        ['unit3/', 'Unit 3'],
        ['unit4/', 'Unit 4'],
        ['unit5/', 'Unit 5'],
        ['unit6/', 'Unit 6'],
        ['practice/', 'Practice'],
        ['practice/grammar/grammar-hub/', 'Grammar'],
        ['game/', 'Games'],
        ['badges/', 'Badges']
      ].forEach(function (item) {
        var link = root.document.createElement('a');
        link.href = (siteRoot() || '') + HOME + item[0];
        link.textContent = item[1];
        units.appendChild(link);
      });
      var legal = root.document.createElement('nav');
      legal.setAttribute('aria-label', 'Terms and contact');
      [
        ['terms/', 'Terms', '條款'],
        ['privacy/', 'Privacy', '私隱'],
        ['contact/', 'Contact', '聯絡']
      ].forEach(function (item) {
        var link = root.document.createElement('a');
        link.href = (siteRoot() || '') + item[0];
        link.appendChild(root.document.createTextNode(item[1] + ' '));
        var zh = root.document.createElement('span');
        zh.lang = 'zh-Hant';
        zh.textContent = item[2];
        link.appendChild(zh);
        legal.appendChild(link);
      });
      var copy = root.document.createElement('p');
      copy.textContent = '© 2026 Play and Learn Club';
      var powered = root.document.createElement('p');
      powered.className = 'powered-by';
      powered.appendChild(root.document.createTextNode('powered by '));
      var logo = root.document.createElement('img');
      logo.src = (siteRoot() || '') + 'assets/logo-on-navy.png';
      logo.alt = 'Play and Learn Club';
      logo.width = 1554;
      logo.height = 734;
      powered.appendChild(logo);
      bar.appendChild(units);
      bar.appendChild(legal);
      bar.appendChild(copy);
      bar.appendChild(powered);
    }
    if (!root.document.getElementById('center-css')) {
      var css = root.document.createElement('link');
      css.id = 'center-css';
      css.rel = 'stylesheet';
      css.href = (siteRoot() || '') + 'assets/center.css?v=1';
      root.document.head.appendChild(css);
    }
  }

  function watchCenterLinks() {
    if (!root.document || !onCenterSection()) return;
    rewriteNode(root.document.documentElement);
    paintCenterChrome();
    if (typeof MutationObserver !== 'function') return;
    var watcher = new MutationObserver(function () {
      rewriteNode(root.document.documentElement);
      paintCenterChrome();
    });
    watcher.observe(root.document.documentElement, { childList: true, subtree: true });
    root.document.addEventListener('click', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      var next = rewriteUrl(link.getAttribute('href'));
      if (next && next !== link.getAttribute('href')) link.setAttribute('href', next);
    }, true);
  }

  mark();
  bootRoutes();
  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', function () {
        paintAdminLink();
        watchCenterLinks();
      });
    } else {
      paintAdminLink();
      watchCenterLinks();
    }
  }

  root.DemoAccount = {
    USERNAME: USERNAME,
    ALIAS: ALIAS,
    HOME: HOME,
    ADMIN: ADMIN,
    LOGIN: LOGIN,
    active: active,
    seatActive: seatActive,
    studentActive: studentActive,
    storedStudent: storedStudent,
    markStudent: markStudent,
    learnerActive: learnerActive,
    centerBound: centerBound,
    loginName: loginName,
    isDemoName: isDemoName,
    isSeatName: isSeatName,
    isStudentName: isStudentName,
    reservedName: reservedName,
    cardsTable: cardsTable,
    practiceTable: practiceTable,
    pagesTable: pagesTable,
    resourcesTable: resourcesTable,
    clientOptions: clientOptions,
    mark: mark,
    paintAdminLink: paintAdminLink,
    onCenterSection: onCenterSection,
    onLoginPage: onLoginPage,
    pageRoot: pageRoot,
    pageHref: pageHref,
    loginHref: loginHref,
    stripCenter: stripCenter
  };
})(typeof window !== 'undefined' ? window : this);
