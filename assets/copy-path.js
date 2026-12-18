/* Path copy on the public site. Only a signed-in content editor sees the buttons. */
(function () {
  var style = document.createElement('style');
  style.textContent = [
    '.copy-path { font: inherit; font-size: 0.95rem; font-weight: 700; color: #16324f; background: #fff; border: 1px solid #8ea4ba; border-radius: 999px; padding: 0.45rem 0.9rem; min-height: 44px; min-width: 44px; cursor: pointer; }',
    '.copy-path-page { position: fixed; z-index: 65; right: max(0.75rem, env(safe-area-inset-right)); bottom: max(0.75rem, env(safe-area-inset-bottom)); margin: 0; }',
    '.card > .copy-path-row { position: absolute; z-index: 4; left: calc(var(--shell, 0.85rem) + 0.45rem); bottom: calc(var(--shell, 0.85rem) + 0.4rem); margin: 0; }',
    'html.copy-path-on .card { padding-bottom: calc(var(--shell, 0.85rem) + 3.5rem); }',
    '.toolbar .copy-path-row { position: static; margin: 0; }',
    '.copy-path-answer { margin-left: 0.35rem; min-height: 44px; }',
    'html.copy-path-on body.match-fit .wrap { padding-bottom: calc(5.25rem + env(safe-area-inset-bottom, 0px)); }',
    '@media (min-width: 761px) { html.copy-path-on body.match-fit .wrap { padding-right: max(var(--margin, 1rem), 6.25rem); } }'
  ].join('\n');

  function copyText(text, button) {
    function mark() {
      if (!button) return;
      var old = button.textContent;
      button.textContent = 'Copied';
      setTimeout(function () { button.textContent = old; }, 1200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(mark, function () { fallback(text); mark(); });
      return;
    }
    fallback(text);
    mark();
  }

  function fallback(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (e) {}
    area.remove();
  }

  function seriesSlug(series) {
    var names = {
      oxford: 'Living Oxford English',
      'mypearson-express': 'Primary Longman Express',
      elect: 'Primary Longman Elect'
    };
    var compact = String(names[series] || series || '').replace(/[^A-Za-z0-9]+/g, '');
    if (!compact) return series || 'oxford';
    return compact.charAt(0).toUpperCase() + compact.slice(1).toLowerCase();
  }

  function currentTerm() {
    try {
      var saved = window.RevisionPlace && window.RevisionPlace.read(localStorage);
      if (saved && saved.term) return saved.term;
    } catch (e) {}
    return 'first';
  }

  function lessonBits() {
    var body = document.body;
    if (!body) return null;
    var unit = body.getAttribute('data-unit');
    var track = body.getAttribute('data-track');
    if (!unit || !track) return null;
    return {
      book: body.getAttribute('data-book') || 'oxford',
      series: body.getAttribute('data-series') || 'oxford',
      level: body.getAttribute('data-level') || 'p6',
      term: body.getAttribute('data-term') || 'first',
      unit: unit,
      track: track
    };
  }

  function lessonPath(row) {
    var here = lessonBits();
    if (!here) return practicePath();
    var path = [here.book, seriesSlug(here.series), here.term, here.level, here.unit, 'revision', here.track];
    if (row && row.n) path.push(String(row.n).replace(/[^\d].*$/, '') || String(row.n));
    return path.join('/');
  }

  function siteFile() {
    var path = location.pathname || '';
    var marker = '/revision-flashcards-preview/';
    var at = path.indexOf(marker);
    path = at >= 0 ? path.slice(at + marker.length) : path.replace(/^\//, '');
    return path + (location.search || '');
  }

  function practiceLevel() {
    var hard = document.getElementById('diff-hard');
    var easy = document.getElementById('diff-easy');
    if (hard && hard.classList.contains('is-on')) return 'hard';
    if (easy && easy.classList.contains('is-on')) return 'easy';
    return '';
  }

  function practiceMode(file) {
    var trimmed = String(file || '').split('?')[0].replace(/\/+$/, '').replace(/\/index\.html$/, '').replace(/\.html$/, '');
    var name = trimmed.split('/').pop() || '';
    if (name === 'boss') return { unit: 'mixed', kind: 'grammar', mode: 'boss' };
    var grammar = name.match(/^unit(\d+)-(story|chat|join)$/);
    if (grammar) return { unit: 'unit' + grammar[1], kind: 'grammar', mode: grammar[2] };
    if (name === 'fill' || name === 'letters' || name === 'match' || name === 'timed') {
      return { unit: '', kind: 'vocab', mode: name };
    }
    return null;
  }

  function practicePath(question) {
    var saved = null;
    try { saved = window.RevisionPlace && window.RevisionPlace.read(localStorage); } catch (e) {}
    var file = siteFile();
    var mode = practiceMode(file);
    var unit = 'unit1';
    try { unit = new URLSearchParams(location.search).get('unit') || unit; } catch (e) {}
    if (mode && mode.unit) unit = mode.unit;
    var setNo = '1';
    try { setNo = new URLSearchParams(location.search).get('set') || setNo; } catch (e2) {}
    var path = [
      saved && saved.book || 'oxford',
      seriesSlug(saved && saved.series || 'oxford'),
      currentTerm(),
      saved && saved.level || 'p6',
      unit,
      'practice',
      mode ? mode.kind : 'vocab'
    ];
    if (mode && mode.mode) path.push(mode.mode);
    if (mode && mode.kind === 'grammar' && /^[1-5]$/.test(String(setNo)) && String(setNo) !== '1') path.push('set' + setNo);
    var number = String(question || '').match(/\d+/);
    if (number) path.push(number[0]);
    var level = practiceLevel();
    if (level) path.push(level);
    return path.join('/');
  }

  function questionText() {
    var num = document.getElementById('q-num');
    var hint = document.getElementById('hint');
    var bits = [];
    if (num && num.textContent.trim()) bits.push(num.textContent.trim());
    if (hint && hint.textContent.trim()) bits.push(hint.textContent.trim());
    return bits.join(' · ');
  }

  function makeButton(className, label, onClick) {
    var el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.textContent = label;
    el.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      onClick(el);
    });
    return el;
  }

  var pagePlaceBound = false;

  function placePageButton() {
    var button = document.querySelector('.copy-path-page');
    if (!button) return;
    var lift = 12;
    var bar = document.getElementById('legal-bar');
    if (bar) {
      var rect = bar.getBoundingClientRect();
      var view = window.innerHeight || document.documentElement.clientHeight || 0;
      if (rect.height && rect.top < view - 2) lift = Math.max(lift, Math.ceil(view - rect.top + 12));
    }
    button.style.bottom = 'max(' + lift + 'px, calc(env(safe-area-inset-bottom, 0px) + ' + lift + 'px))';
  }

  function bindPagePlace() {
    if (pagePlaceBound) return;
    pagePlaceBound = true;
    window.addEventListener('scroll', placePageButton, { passive: true });
    window.addEventListener('resize', placePageButton);
  }

  function mountPage() {
    if (!document.body) return;
    if (!document.querySelector('.copy-path-page')) {
      document.body.appendChild(makeButton('copy-path copy-path-page', 'Copy path', function (button) {
        copyText(lessonBits() ? lessonPath(null) : practicePath(''), button);
      }));
    }
    bindPagePlace();
    placePageButton();
  }

  function mountCards() {
    document.querySelectorAll('.card').forEach(function (card) {
      if (card.querySelector('.copy-path-row')) return;
      var num = card.querySelector('.num');
      if (!num) return;
      var head = card.querySelector('.headword, .pattern');
      var el = makeButton('copy-path copy-path-row', 'Copy path', function (button) {
        copyText(lessonPath({
          n: num.textContent.trim(),
          label: head ? head.textContent.trim() : ''
        }), button);
      });
      card.appendChild(el);
    });
  }

  function mountAnswer(host) {
    if (!host || host.querySelector('.copy-path-answer')) return;
    var mode = practiceMode(siteFile());
    if (!mode || mode.mode !== 'boss') return;
    host.appendChild(makeButton('copy-path copy-path-answer', 'Answer', function () {
      if (window.RevisionTestAnswer) window.RevisionTestAnswer();
    }));
    host.appendChild(makeButton('copy-path copy-path-answer', 'Victory', function () {
      if (window.RevisionTestVictory) window.RevisionTestVictory();
    }));
  }

  function mountQuestion() {
    var num = document.getElementById('q-num');
    if (!num) return;
    var host = num.parentElement;
    if (!host.querySelector('.copy-path-row')) {
      host.appendChild(makeButton('copy-path copy-path-row', 'Copy path', function (button) {
        copyText(practicePath(questionText()), button);
      }));
    }
    mountAnswer(host);
  }

  var shown = false;
  var listObserver = null;

  function refresh() {
    if (!shown) return;
    mountPage();
    mountCards();
    mountQuestion();
  }

  function start() {
    shown = true;
    if (!style.parentNode) document.head.appendChild(style);
    document.documentElement.classList.add('copy-path-on');
    function go() {
      refresh();
      var list = document.getElementById('list');
      if (list && window.MutationObserver && !listObserver) {
        listObserver = new MutationObserver(function () { refresh(); });
        listObserver.observe(list, { childList: true });
      }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
    else go();
  }

  function hide() {
    shown = false;
    document.documentElement.classList.remove('copy-path-on');
    document.querySelectorAll('.copy-path').forEach(function (button) { button.remove(); });
    if (pagePlaceBound) {
      window.removeEventListener('scroll', placePageButton);
      window.removeEventListener('resize', placePageButton);
      pagePlaceBound = false;
    }
  }

  function vendorSrc() {
    var scripts = document.getElementsByTagName('script');
    var i;
    for (i = 0; i < scripts.length; i += 1) {
      var src = scripts[i].src || '';
      if (src.indexOf('copy-path.js') !== -1) return src.replace(/copy-path\.js(?:\?.*)?$/, 'vendor/supabase.js?v=1');
    }
    return 'assets/vendor/supabase.js?v=1';
  }

  function whenSdk() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (resolve) {
      var tag = document.createElement('script');
      tag.src = vendorSrc();
      tag.onload = function () { resolve(); };
      tag.onerror = function () { resolve(); };
      document.head.appendChild(tag);
    });
  }

  function applySession(client, session) {
    if (!session) {
      hide();
      return;
    }
    client.rpc('is_content_editor').then(function (check) {
      if (check && !check.error && check.data === true) start();
      else hide();
    }, hide);
  }

  whenSdk().then(function () {
    var cfg = window.SUPABASE_PUBLIC || {};
    if (!cfg.url || !cfg.key || !window.supabase || !window.supabase.createClient) return;
    var client = window.supabase.createClient(cfg.url, cfg.key, {
      auth: {
        storageKey: 'p6-sb-auth',
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
    client.auth.getSession().then(function (result) {
      applySession(client, result.data && result.data.session);
    }, hide);
    client.auth.onAuthStateChange(function (_event, session) {
      applySession(client, session);
    });
  });
})();
