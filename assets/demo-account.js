/* Center login for abc-tutoring and for a paid tutoring center.
   The public homepage stays Play and Learn Club.
   The abc-tutoring demo stays on /abc-tutoring/.
   A paid center uses its own path, such as /sunshine-learning/.
   After the demo admin signs in, the center page uses the same books as the public site.
   Units 1 to 6 open for vocab, grammar, and revision. Unit 1 practice and Boss stay open.
   Practice for Units 2 to 6 stays blocked and marked demo.
   Teachers use abc-tutoring / abc-demo only. abc_student cannot sign in.
   Demo admin changes stay on the open page and do not save.
   Demo seat rows are not sign-in accounts. A paid center seat is a student login.
   A paid student unlocks only the bought level, currently P6, and cannot switch level. */
(function (root) {
  var AUTH_KEY = 'p6-sb-auth';
  var USERNAME = 'abc_tutoring';
  var ALIAS = 'abc-tutoring';
  var HOME = 'abc-tutoring/';
  var ADMIN = 'abc-tutoring/admin/';
  var brandName = ALIAS;
  var brandLogo = '';
  var DEMO_LOGO = 'assets/abc-tutoring-logo.png?v=2';
  var DEMO_LOGO_W = 725;
  var DEMO_LOGO_H = 480;
  var brandReady = false;
  var LOGIN = 'abc-tutoring/account/';
  var SEAT = /^abc_p6_(0[1-9]|[1-4][0-9]|50)$/;
  var STUDENT = 'abc_student';
  var STUDENT_FLAG = 'p6-center-student';
  var ROLE_KEY = 'p6-center-role';
  var SLUG_KEY = 'p6-center-slug';
  var LEVEL_KEY = 'p6-center-level';
  var PUBLIC_KEEP = /^(assets|covers|oxford-6b|homepage-new|terms|privacy|contact|pay|payment-return|studio|media-drafts)(\/|$)/;
  var LEARNING = /^(unit[1-6](\/grammar)?|practice(\/.*)?|game(\/.*)?|badges|profile|watch|account)(\/|$)/;
  var RESERVED_PATH = /^(unit[1-6]|practice|game|badges|profile|watch|account|terms|privacy|contact|pay|payment-return|studio|centers|assets|covers|oxford-6b|homepage-new|media-drafts|demo|home-eduhome|scripts|server|supabase|docs|test)$/;
  var SLUG = '';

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

  function readFlag(key) {
    try {
      return String(root.localStorage.getItem(key) || '');
    } catch (e) {
      return '';
    }
  }

  function writeFlag(key, value) {
    try {
      if (value) root.localStorage.setItem(key, value);
      else root.localStorage.removeItem(key);
    } catch (e) {}
  }

  function paidCenter() {
    return !!SLUG && SLUG !== ALIAS;
  }

  function storedRole() {
    var role = readFlag(ROLE_KEY);
    var slug = readFlag(SLUG_KEY);
    if (!role || !slug || slug !== SLUG) return '';
    return role;
  }

  function active() {
    var name = currentName();
    return name === USERNAME || name === ALIAS;
  }

  function paidAdmin() {
    return paidCenter() && storedRole() === 'admin' && !!sessionUser();
  }

  function seatActive() {
    return paidCenter() && storedRole() === 'student' && !!sessionUser();
  }

  function studentActive() {
    return seatActive();
  }

  function storedStudent() {
    return seatActive();
  }

  function markStudent(name) {
    try {
      if (name) root.localStorage.setItem(STUDENT_FLAG, 'yes');
      else root.localStorage.removeItem(STUDENT_FLAG);
    } catch (e) {}
  }

  function learnerActive() {
    return seatActive();
  }

  function centerBound() {
    return active() || paidAdmin() || learnerActive();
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

  function officialEditorName(value) {
    var name = String(value || '').trim().toLowerCase();
    return name === 'cynthiasumyi' || name === 'keroro3a22' || name === 'keroroa22';
  }

  function reservedName(value) {
    var name = String(value || '').trim().toLowerCase();
    if (officialEditorName(name)) return false;
    return isDemoName(name) || isSeatName(name) || isStudentName(name) || /_p6_[0-9]{2,3}$/.test(name) || /^c[a-z0-9]{11}$/.test(name);
  }

  function shared() {
    return active();
  }

  function holdsWrites() {
    return shared();
  }

  function unitOpen(unit) {
    if (!active()) return true;
    var id = String(unit || '');
    return !id || id === 'boss' || /^unit[1-6]$/.test(id);
  }

  function demoTitle(text, unit) {
    var value = String(text || '');
    var id = String(unit || '');
    if (!active() || (id !== 'unit1' && id !== 'boss')) return value;
    if (/\(demo\)\s*$/.test(value)) return value;
    return value ? value + ' (demo)' : '(demo)';
  }

  function queryUnit(rel) {
    var query = String(rel || '');
    var mark = query.indexOf('?');
    if (mark === -1) return '';
    var unit = '';
    query.slice(mark + 1).split('#')[0].split('&').forEach(function (pair) {
      var bits = pair.split('=');
      if (bits[0] === 'unit') {
        try { unit = decodeURIComponent(bits.slice(1).join('=') || ''); } catch (e) { unit = bits.slice(1).join('=') || ''; }
      }
    });
    return unit;
  }

  function savedUnit() {
    try {
      var data = JSON.parse(root.localStorage.getItem('revision-place-v1') || 'null');
      return data && data.unit ? String(data.unit) : '';
    } catch (e) {
      return '';
    }
  }

  function practiceUnit(rel) {
    var path = stripCenter(String(rel || '').split('?')[0].split('#')[0]).replace(/\/index\.html$/i, '').replace(/\.html$/i, '').replace(/\/+$/, '');
    var named = path.match(/(?:^|\/)practice\/grammar\/(unit[1-6])(?:-|$)/) || path.match(/^(unit[1-6])-(?:hub|story|chat|join)$/);
    if (named) return named[1];
    var asked = queryUnit(rel);
    if (/^unit[1-6]$/.test(asked)) return asked;
    asked = queryUnit((root.location && root.location.search) || '');
    if (/^unit[1-6]$/.test(asked)) return asked;
    asked = savedUnit();
    return /^unit[1-6]$/.test(asked) ? asked : '';
  }

  function practicePath(rel) {
    var path = stripCenter(String(rel || '').split('?')[0].split('#')[0]).replace(/\/index\.html$/i, '').replace(/\.html$/i, '').replace(/\/+$/, '');
    if (/^(unit[1-6]-(?:hub|story|chat|join)|grammar-hub|practice-entry|boss)$/.test(path)) {
      path = 'practice/grammar/' + path;
    }
    if (/^(fill|letters|match|timed)$/.test(path)) path = 'practice/' + path;
    return path;
  }

  function lockedPath(rel) {
    if (!active()) return false;
    var path = practicePath(rel);
    if (path === 'practice/grammar/boss' || path.indexOf('practice/grammar/boss/') === 0) return false;
    if (/^practice\/grammar\/unit1(?:-|$)/.test(path)) return false;
    if (/^practice\/grammar\/unit[2-6]-(story|chat|join)(?:\/|$)/.test(path)) return true;
    if (/^practice\/grammar\/unit[2-6]-hub$/.test(path)) return false;
    if (path === 'practice' || path === 'practice/grammar/grammar-hub' || path === 'practice/grammar/practice-entry') return false;
    if (/^practice\/(fill|letters|match|timed)(?:\/|$)/.test(path)) {
      return /^unit[2-6]$/.test(practiceUnit(rel));
    }
    return false;
  }

  function lockedHub(rel) {
    var path = practicePath(rel);
    var unit = practiceUnit(rel) || 'unit2';
    if (!/^unit[2-6]$/.test(unit)) unit = 'unit2';
    if (path.indexOf('practice/grammar/') === 0) return 'practice/grammar/' + unit + '-hub/';
    var term = '';
    var query = String(rel || '');
    var mark = query.indexOf('?');
    if (mark !== -1) {
      query.slice(mark + 1).split('#')[0].split('&').forEach(function (pair) {
        var bits = pair.split('=');
        if (bits[0] === 'term') term = bits.slice(1).join('=') || '';
      });
    }
    return 'practice/?unit=' + unit + (term === 'first' || term === 'second' ? '&term=' + term : '');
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

  function readSlug() {
    var first = sitePath().split('/')[0] || '';
    if (first === ALIAS) return ALIAS;
    if (/^[a-z][a-z0-9-]{1,40}$/.test(first) && !RESERVED_PATH.test(first)) return first;
    return '';
  }

  function applySlug() {
    SLUG = readSlug();
    if (!SLUG) return;
    HOME = SLUG + '/';
    ADMIN = SLUG + '/admin/';
    LOGIN = SLUG + '/account/';
    if (SLUG !== ALIAS) brandName = SLUG;
  }

  function onCenterSection() {
    return !!SLUG;
  }

  function onCenterPage() {
    var path = sitePath().replace(/\/+$/, '');
    return !!SLUG && path === SLUG;
  }

  function onAdminPage() {
    return !!SLUG && (sitePath() === SLUG + '/admin' || sitePath().indexOf(SLUG + '/admin/') === 0);
  }

  function onLoginPage() {
    var path = sitePath().replace(/\/+$/, '');
    return !!SLUG && path === SLUG + '/account';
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
    if (SLUG && (path === SLUG || path === SLUG + '/')) return '';
    if (SLUG && path.indexOf(SLUG + '/') === 0) return path.slice(SLUG.length + 1);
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
    if (SLUG && (clean.indexOf(SLUG + '/') === 0 || clean === SLUG)) return base + clean;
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
    if (safe && safe !== LOGIN && safe !== SLUG + '/account' && safe !== 'abc-tutoring/account') {
      href += '?next=' + encodeURIComponent(safe);
    }
    return href;
  }

  function mark() {
    if (!root.document || !root.document.documentElement) return;
    if (onCenterSection()) {
      root.document.documentElement.setAttribute('data-center', SLUG);
    }
    if (active() || paidAdmin()) {
      if (active()) root.document.documentElement.setAttribute('data-demo', 'abc-tutoring');
      else root.document.documentElement.removeAttribute('data-demo');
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
    if (!path || path === SLUG || path === 'abc-tutoring') return HOME + tail;
    if (SLUG && path.indexOf(SLUG + '/') === 0) return path + '/' + tail.replace(/^\//, '');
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
        if (next === SLUG + '/admin/center' || next === SLUG + '/admin/center/' || next.indexOf(SLUG + '/admin/center/') === 0 || next === 'abc-tutoring/admin/center' || next === 'abc-tutoring/admin/center/' || next.indexOf('abc-tutoring/admin/center/') === 0) {
          go(rootHref + ADMIN);
        } else if ((SLUG && next.indexOf(SLUG + '/') === 0) || next.indexOf('abc-tutoring/') === 0) go(rootHref + next);
        else go(rootHref + HOME);
      }
      return;
    }

    if (onCenterPage()) {
      return;
    }

    if (onCenterSection() && !centerBound()) {
      if (sessionUser() && currentName()) {
        return;
      }
      go(loginHref(here + search));
      return;
    }

    if (active() && lockedPath(here + search)) {
      go(rootHref + centerTarget(lockedHub(here + search)));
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
    if (!root.document || !(active() || paidAdmin())) return;
    var slot = root.document.getElementById('profile-slot');
    if (!slot) return;
    if (!root.document.getElementById('center-admin-link')) {
      var link = root.document.createElement('a');
      link.id = 'center-admin-link';
      link.className = 'edit-lessons';
      link.href = (siteRoot() || '') + ADMIN;
      link.textContent = 'Student accounts (only for admin)';
      slot.insertBefore(link, slot.firstChild);
    }
  }

  function centerName() {
    return brandName || ALIAS;
  }

  function demoLogo() {
    return (siteRoot() || '') + DEMO_LOGO;
  }

  function centerLogo() {
    if (brandLogo) return brandLogo;
    if (!paidCenter()) return demoLogo();
    return '';
  }

  function savedCenterLogo() {
    return !!brandLogo;
  }

  function applySiteTitle(name) {
    if (!root.document) return;
    var title = String(root.document.title || '');
    if (SLUG && title.indexOf(SLUG) !== -1) root.document.title = title.split(SLUG).join(name);
    else if (title.indexOf(ALIAS) !== -1) root.document.title = title.split(ALIAS).join(name);
    else if (onCenterPage()) root.document.title = name;
  }

  function brandAlreadyPainted(brand, name, logo) {
    if (!brand || brand.getAttribute('data-center-brand') !== 'yes') return false;
    if ((brand.getAttribute('aria-label') || '') !== name) return false;
    var img = null;
    var text = '';
    var i;
    for (i = 0; i < brand.childNodes.length; i++) {
      var node = brand.childNodes[i];
      if (node.nodeType === 1 && String(node.tagName || '').toUpperCase() === 'IMG') img = node;
      else if (node.nodeType === 3) text += node.nodeValue || '';
    }
    if (logo) {
      if (!img || (img.getAttribute('src') || '') !== logo) return false;
    } else if (img) {
      return false;
    }
    if (logo && !savedCenterLogo()) return text.replace(/\s+/g, '') === '';
    return text === name;
  }

  function paintBrandNode(brand) {
    if (!brand) return;
    var name = centerName();
    var logo = centerLogo();
    brand.classList.add('brand-center');
    if (brandAlreadyPainted(brand, name, logo)) return;
    brand.setAttribute('aria-label', name);
    brand.setAttribute('data-center-brand', 'yes');
    brand.replaceChildren();
    if (logo) {
      var img = root.document.createElement('img');
      img.src = logo;
      img.alt = '';
      img.width = DEMO_LOGO_W;
      img.height = DEMO_LOGO_H;
      brand.appendChild(img);
    }
    if (!logo || savedCenterLogo()) brand.appendChild(root.document.createTextNode(name));
  }

  function heroAlreadyPainted(hero, name, logo) {
    if (!hero || hero.getAttribute('data-center-hero') !== 'yes') return false;
    var img = hero.querySelector('img.hero-center-logo');
    if (logo) return !!(img && (img.getAttribute('src') || '') === logo && (img.getAttribute('alt') || '') === name);
    return !img && hero.textContent === name;
  }

  function paintHero() {
    if (!root.document || !onCenterSection()) return;
    var hero = root.document.getElementById('hero-title');
    if (!hero) return;
    var name = centerName();
    var logo = centerLogo();
    if (heroAlreadyPainted(hero, name, logo)) return;
    hero.setAttribute('data-center-hero', 'yes');
    hero.replaceChildren();
    if (logo) {
      var img = root.document.createElement('img');
      img.className = 'hero-center-logo';
      img.src = logo;
      img.alt = name;
      img.width = DEMO_LOGO_W;
      img.height = DEMO_LOGO_H;
      hero.appendChild(img);
    } else {
      hero.textContent = name;
    }
  }

  function applyBrand(next) {
    var name = String((next && next.display_name) || ALIAS).trim() || ALIAS;
    brandName = name;
    brandLogo = String((next && next.logo_url) || '');
    brandReady = true;
    if (!root.document) return;
    applySiteTitle(name);
    var brands = root.document.querySelectorAll('.brand-center, header .brand');
    for (var i = 0; i < brands.length; i++) {
      if (brands[i].classList.contains('brand') && !onCenterSection()) continue;
      paintBrandNode(brands[i]);
    }
    paintHero();
    var backs = root.document.querySelectorAll('a.studio-back, a.nav-jump');
    for (var j = 0; j < backs.length; j++) {
      var text = String(backs[j].textContent || '');
      if (SLUG && text.indexOf(SLUG) !== -1) backs[j].textContent = text.split(SLUG).join(name);
      else if (text.indexOf(ALIAS) !== -1) backs[j].textContent = text.split(ALIAS).join(name);
    }
  }

  function loadBrand() {
    if (!onCenterSection() || brandReady) return;
    var cfg = root.SUPABASE_PUBLIC || {};
    var url = cfg.url || 'https://kveotksbvqsxchztmwez.supabase.co';
    var key = cfg.key || 'sb_publishable_k-L6g2Icr_uNM63zod-Iuw_PBXDRRVl';
    if (!root.fetch) return;
    root.fetch(url + '/rest/v1/rpc/center_branding', {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ p_slug: SLUG || ALIAS })
    }).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (data) {
      if (!data) return;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (e) { return; }
      }
      applyBrand(data);
    }).catch(function () {});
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
      if (SLUG && new RegExp('/' + SLUG + '(/|$)').test(url.pathname)) return raw;
      if (/\/abc-tutoring(\/|$)/.test(url.pathname)) return raw;
      if (keepPublicHref(url.pathname)) return raw;
      var rootPath = '/';
      try { rootPath = new URL(siteRoot() || root.location.href).pathname; } catch (e2) {}
      var rel = url.pathname.indexOf(rootPath) === 0 ? url.pathname.slice(rootPath.length) : url.pathname.replace(/^\/+/, '');
      rel = String(rel || '').replace(/^\/+/, '');
      if (!rel) {
        url.pathname = rootPath.replace(/\/?$/, '/') + HOME;
        return url.pathname + url.search + url.hash;
      }
      if (rel === 'account' || rel.indexOf('account/') === 0) {
        url.pathname = rootPath.replace(/\/?$/, '/') + LOGIN;
        return url.pathname + url.search + url.hash;
      }
      url.pathname = rootPath.replace(/\/?$/, '/') + HOME + rel;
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

  function pageGetsSiteChrome() {
    if (!root.document) return false;
    if (!root.document.querySelector('script[src*="place-ui.js"]')) return false;
    return !!root.document.querySelector('header.unit-header, header.prac-header');
  }

  function paintCenterChrome() {
    if (!root.document || !onCenterSection()) return;
    var extra = root.document.getElementById('center-brand-bar');
    var bossRound = !!(root.document.body && root.document.body.classList.contains('boss-round'));
    if (bossRound && extra) {
      extra.parentNode.removeChild(extra);
      extra = null;
    }
    var brand = root.document.querySelector('.site-chrome .brand, header.topbar .brand, header .brand');
    if (extra && brand && !extra.contains(brand)) {
      extra.parentNode.removeChild(extra);
      extra = null;
      brand = root.document.querySelector('.site-chrome .brand, header.topbar .brand, header .brand');
    }
    if (!brand && extra) brand = extra.querySelector('.brand');
    if (!brand && !bossRound && !pageGetsSiteChrome() && root.document.body && !extra) {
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
    if (brand) {
      brand.href = (siteRoot() || '') + HOME;
      paintBrandNode(brand);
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
      bar.appendChild(legal);
      bar.appendChild(copy);
      bar.appendChild(powered);
    }
    if (!root.document.getElementById('center-css')) {
      var css = root.document.createElement('link');
      css.id = 'center-css';
      css.rel = 'stylesheet';
      css.href = (siteRoot() || '') + 'assets/center.css?v=9';
      root.document.head.appendChild(css);
    }
    paintHero();
  }

  function paintDemoBossTitle() {
    if (!root.document || !active()) return;
    var path = stripCenter(sitePath()).replace(/\/+$/, '');
    if (path !== 'practice/grammar/boss') return;
    var title = String(root.document.title || '');
    if (title && title.indexOf('(demo)') === -1) {
      root.document.title = title.replace(/^(Boss Round)/, 'Boss Round (demo)');
      if (root.document.title.indexOf('(demo)') === -1) root.document.title = title + ' (demo)';
    }
  }

  function lockSvg() {
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  }

  function paintDemoLockStyle() {
    if (!root.document || root.document.getElementById('demo-practice-lock-style')) return;
    var style = root.document.createElement('style');
    style.id = 'demo-practice-lock-style';
    style.textContent = [
      '.game-card.is-demo-locked{position:relative;cursor:default;background-image:linear-gradient(rgba(12,18,36,.55),rgba(12,18,36,.55));opacity:1;pointer-events:auto}',
      '.game-card.is-demo-locked:hover,.game-card.is-demo-locked:active{transform:none}',
      '.demo-lock-dim{display:block;filter:grayscale(0.85) brightness(0.72)}',
      '.demo-lock-badge{position:absolute;top:0.7rem;right:0.7rem;z-index:1;display:inline-flex;align-items:center;gap:0.28rem;padding:0.28rem 0.55rem;border-radius:999px;background:#fff;color:#243c6c;font-family:Fredoka,Nunito,sans-serif;font-size:0.85rem;font-weight:650;line-height:1}'
    ].join('');
    (root.document.head || root.document.documentElement).appendChild(style);
  }

  function cardHref(card) {
    return card.getAttribute('href') || '';
  }

  function cardIsUnit1(card) {
    var href = cardHref(card);
    return card.classList.contains('gc-unit1') || /unit1/.test(href);
  }

  function cardIsBoss(card) {
    var href = cardHref(card);
    return card.classList.contains('gc-boss') || /(^|\/)boss\/?(\?|$)/.test(href);
  }

  function cardLocked(card) {
    if (cardIsBoss(card) || cardIsUnit1(card)) return false;
    var href = cardHref(card);
    if (href && lockedPath(href)) return true;
    if (/unit[2-6]-hub/.test(href) || /(?:^|\s)gc-unit[2-6](?:\s|$)/.test(card.className)) return true;
    var here = sitePath() + ((root.location && root.location.search) || '');
    var path = practicePath(here);
    if (/^practice\/grammar\/unit[2-6]-hub$/.test(path)) return true;
    if (path === 'practice' && /^unit[2-6]$/.test(practiceUnit(here))) return true;
    return false;
  }

  function paintDemoLocks() {
    if (!root.document || !active()) return;
    paintDemoLockStyle();
    var cards = root.document.querySelectorAll('.game-card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var heading = card.querySelector('h3');
      if ((cardIsUnit1(card) || cardIsBoss(card)) && heading && heading.textContent.indexOf('(demo)') === -1) {
        heading.textContent = heading.textContent + ' (demo)';
      }
      if (!cardLocked(card) || card.getAttribute('data-demo-lock') === 'yes') continue;
      card.classList.add('is-demo-locked');
      card.setAttribute('aria-disabled', 'true');
      card.setAttribute('data-demo-lock', 'yes');
      var dim = root.document.createElement('span');
      dim.className = 'demo-lock-dim';
      while (card.firstChild) dim.appendChild(card.firstChild);
      card.appendChild(dim);
      var badge = root.document.createElement('span');
      badge.className = 'demo-lock-badge';
      badge.innerHTML = lockSvg() + '<span>demo</span>';
      card.appendChild(badge);
      card.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
      });
    }
  }

  function watchCenterLinks() {
    if (!root.document || !onCenterSection()) return;
    rewriteNode(root.document.documentElement);
    paintCenterChrome();
    paintDemoLocks();
    if (typeof MutationObserver !== 'function') return;
    var watcher = new MutationObserver(function () {
      rewriteNode(root.document.documentElement);
      paintCenterChrome();
      paintDemoLocks();
    });
    watcher.observe(root.document.documentElement, { childList: true, subtree: true });
    root.document.addEventListener('click', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      var next = rewriteUrl(link.getAttribute('href'));
      if (next && next !== link.getAttribute('href')) link.setAttribute('href', next);
      var card = link.classList && link.classList.contains('game-card') ? link : (link.closest ? link.closest('.game-card') : null);
      if (active() && ((card && cardLocked(card)) || lockedPath(link.getAttribute('href') || ''))) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
  }

  applySlug();
  mark();
  bootRoutes();
  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', function () {
        paintAdminLink();
        paintDemoBossTitle();
        watchCenterLinks();
        loadBrand();
      });
    } else {
      paintAdminLink();
      paintDemoBossTitle();
      watchCenterLinks();
      loadBrand();
    }
  }

  root.DemoAccount = {
    USERNAME: USERNAME,
    ALIAS: ALIAS,
    HOME: HOME,
    ADMIN: ADMIN,
    LOGIN: LOGIN,
    centerName: centerName,
    centerLogo: centerLogo,
    savedCenterLogo: savedCenterLogo,
    applyBrand: applyBrand,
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
    shared: shared,
    holdsWrites: holdsWrites,
    unitOpen: unitOpen,
    demoTitle: demoTitle,
    lockedPath: lockedPath,
    lockedHub: lockedHub,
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
    stripCenter: stripCenter,
    paidCenter: paidCenter,
    paidAdmin: paidAdmin,
    currentSlug: function () { return SLUG; },
    rememberRole: function (role, slug, level) {
      writeFlag(ROLE_KEY, role || '');
      writeFlag(SLUG_KEY, slug || '');
      writeFlag(LEVEL_KEY, level || '');
      markStudent(role === 'student' ? 'yes' : '');
      mark();
    },
    lockedLevel: function () {
      return learnerActive() ? (readFlag(LEVEL_KEY) || 'p6') : '';
    }
  };
})(typeof window !== 'undefined' ? window : this);
