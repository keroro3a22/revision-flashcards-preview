/* Guide, top-bar book and level menus, Get started, and unit cards. */
(function () {
  var P = window.RevisionPlace;
  if (!P) return;

  var openMenu = '';
  var guideStep = 'publisher';
  var guideDraft = { book: '', series: '', level: '', unit: P.HOME };
  var blurbs = {
    'revision-vocab': 'Review the words in this unit.',
    'revision-grammar': 'Review the grammar in this unit.',
    'practice-vocab': 'Try the word quizzes.',
    'practice-grammar': 'Practise the grammar in games.',
    boss: 'Whole book · 3 lives.'
  };

  function plainMarks(text) {
    return String(text || '').replace(/\{\{\/?(?:sub|sup|[bius])\}\}/g, '');
  }

  function show(mode) {
    document.documentElement.setAttribute('data-place', mode);
  }

  function closeMenus() {
    openMenu = '';
    ['book', 'series', 'level', 'term'].forEach(function (name) {
      var button = document.getElementById(name + '-button');
      var menu = document.getElementById(name + '-menu');
      if (button) button.setAttribute('aria-expanded', 'false');
      if (menu) {
        menu.hidden = true;
        if (menu._placeHome) {
          menu._placeHome.appendChild(menu);
          menu._placeHome = null;
        }
        menu.style.position = '';
        menu.style.top = '';
        menu.style.left = '';
        menu.style.maxWidth = '';
        menu.style.zIndex = '';
      }
    });
  }

  function placeOpenMenu(name) {
    var button = document.getElementById(name + '-button');
    var menu = document.getElementById(name + '-menu');
    if (!button || !menu) return;
    if (!menu._placeHome) menu._placeHome = menu.parentNode;
    var edge = 32;
    var gap = 8;
    menu.style.maxWidth = Math.max(160, window.innerWidth - edge * 2) + 'px';
    var width = menu.offsetWidth || 184;
    var height = menu.offsetHeight || 0;
    document.body.appendChild(menu);
    var rect = button.getBoundingClientRect();
    var left = rect.left;
    if (left < edge) left = edge;
    if (left + width > window.innerWidth - edge) left = Math.max(edge, window.innerWidth - edge - width);
    var top = rect.bottom + gap;
    var above = rect.top - gap - height;
    if (top + height + 46 > window.innerHeight && above >= edge) top = above;
    menu.style.position = 'fixed';
    menu.style.zIndex = '80';
    menu.style.top = Math.round(top) + 'px';
    menu.style.left = Math.round(left) + 'px';
  }

  function unitText(unit) {
    return unit.title ? unit.label + ' · ' + unit.title : unit.label;
  }

  function fillMenu(name, items, selected, onPick) {
    var menu = document.getElementById(name + '-menu');
    menu.replaceChildren();
    items.forEach(function (item) {
      var option = document.createElement('button');
      option.type = 'button';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', item.id === selected ? 'true' : 'false');
      option.textContent = item.label;
      option.addEventListener('click', function (event) {
        event.stopPropagation();
        onPick(item.id);
      });
      menu.appendChild(option);
    });
  }

  var bossPackTitle = '';

  function frameHasQuiz(frame) {
    try {
      return !!(frame && frame.contentDocument && frame.contentDocument.getElementById('game'));
    } catch (err) {
      return false;
    }
  }

  function wireFrameLinks(frame) {
    var doc;
    try { doc = frame.contentDocument; } catch (err) { return; }
    if (!doc || doc.documentElement.dataset.bossLinks === '1') return;
    doc.documentElement.dataset.bossLinks = '1';
    var scroll = doc.createElement('style');
    scroll.textContent = 'html{height:auto;max-height:none;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch}body,body.boss-round{height:auto;max-height:none;min-height:100%;overflow:visible}body.boss-round #account-link,body.boss-round .account-link-fab{display:none !important}';
    doc.head.appendChild(scroll);
    function hideSignIn() {
      var links = doc.querySelectorAll('#account-link, .account-link-fab');
      for (var i = 0; i < links.length; i++) links[i].remove();
    }
    hideSignIn();
    if (typeof MutationObserver === 'function' && doc.documentElement) {
      var watcher = new MutationObserver(hideSignIn);
      watcher.observe(doc.documentElement, { childList: true, subtree: true });
    }
    doc.addEventListener('click', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      var href = link.getAttribute('href') || '';
      if (href === 'boss/' || href.indexOf('boss/?') === 0) return;
      link.setAttribute('target', '_top');
    }, true);
  }

  function leaveBossQuiz() {
    var frame = document.getElementById('boss-quiz-frame');
    if (frame) frame.remove();
    var gate = document.getElementById('boss-gate');
    if (gate) {
      gate.classList.remove('open', 'is-entering', 'is-fading');
      gate.dataset.enter = '';
      delete gate.dataset.quiz;
    }
    var practice = document.getElementById('boss-practice');
    if (!practice || practice.hidden) document.body.style.overflow = '';
    document.body.classList.remove('boss-quiz-open');
    if (bossPackTitle) {
      document.title = bossPackTitle;
      bossPackTitle = '';
    }
  }

  function watchBossHistory() {
    if (watchBossHistory.bound) return;
    watchBossHistory.bound = true;
    window.addEventListener('popstate', function () {
      var onBoss = location.pathname.indexOf('/practice/grammar/boss') !== -1;
      var frame = document.getElementById('boss-quiz-frame');
      if (onBoss && !frame) {
        location.reload();
        return;
      }
      if (!onBoss && frame) leaveBossQuiz();
    });
  }

  function ensureBossFrame(gate) {
    var frame = document.getElementById('boss-quiz-frame');
    if (frame) return frame;
    frame = document.createElement('iframe');
    frame.id = 'boss-quiz-frame';
    frame.className = 'boss-quiz-frame';
    frame.title = 'Boss Round';
    frame.setAttribute('aria-hidden', 'true');
    gate.parentNode.insertBefore(frame, gate);
    return frame;
  }

  window.RevisionPlaceBoss = { close: leaveBossQuiz };

  function openBossGate(place, href) {
    var gate = ensureBossGate();
    var next = (pageRoot() || '') + href;
    watchBossHistory();
    if (!document.querySelector('link[data-boss-prefetch]')) {
      var preload = document.createElement('link');
      preload.rel = 'prefetch';
      preload.href = next;
      preload.setAttribute('data-boss-prefetch', '');
      document.head.appendChild(preload);
    }
    gate.classList.remove('is-entering', 'is-fading');
    delete gate.dataset.quiz;
    gate.classList.add('open');
    document.body.style.overflow = 'hidden';
    function enterBoss() {
      if (gate.classList.contains('is-entering') || gate.dataset.quiz === 'open' || gate.dataset.checking === '1') return;
      var decide = window.PracticeAccess && PracticeAccess.boss ? PracticeAccess.boss() : Promise.resolve('open');
      gate.dataset.checking = '1';
      decide.then(function (kind) {
        gate.dataset.checking = '';
        if (!gate.classList.contains('open')) return;
        if (kind === 'guest') {
          leaveBossQuiz();
          if (window.PracticeGuestAsk) window.PracticeGuestAsk('practice/grammar/boss/');
          return;
        }
        if (kind === 'pay' && window.PracticeGate) {
          var sale = PracticeGate.salePlace('practice/grammar/boss/', localStorage);
          var bossHome = 'abc-tutoring/';
          try { if (window.DemoAccount && window.DemoAccount.HOME) bossHome = window.DemoAccount.HOME; } catch (eBoss) {}
          location.href = (scriptRoot() || '') + PracticeGate.payQuery(sale, inCenter() ? bossHome + 'practice/grammar/boss/' : 'practice/grammar/boss/');
          return;
        }
        beginBossEntry();
      }, function () {
        gate.dataset.checking = '';
        if (gate.classList.contains('open')) beginBossEntry();
      });
    }
    function beginBossEntry() {
      if (gate.classList.contains('is-entering') || gate.dataset.quiz === 'open') return;
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        location.href = next;
        return;
      }
      var frame = ensureBossFrame(gate);
      var token = String(Date.now());
      var zoomDone = false;
      var revealed = false;
      gate.dataset.enter = token;
      function reveal() {
        if (revealed || gate.dataset.enter !== token) return;
        if (!zoomDone || !gate.classList.contains('open') || !frame.isConnected) return;
        if (!frameHasQuiz(frame)) return;
        revealed = true;
        gate.dataset.quiz = 'open';
        wireFrameLinks(frame);
        if (!bossPackTitle) bossPackTitle = document.title;
        try { history.pushState({ bossQuiz: 1 }, '', next); } catch (err) {}
        try { document.title = frame.contentDocument.title || document.title; } catch (err2) {}
        frame.removeAttribute('aria-hidden');
        document.body.classList.add('boss-quiz-open');
        var finished = false;
        function done(event) {
          if (finished) return;
          if (event && event.propertyName && event.propertyName !== 'opacity') return;
          if (gate.dataset.enter !== token) return;
          finished = true;
          gate.classList.remove('open', 'is-entering', 'is-fading');
          try { frame.focus(); } catch (err3) {}
        }
        gate.addEventListener('transitionend', done);
        requestAnimationFrame(function () {
          gate.classList.add('is-fading');
          setTimeout(done, 1800);
        });
      }
      function markZoom() {
        if (zoomDone || gate.dataset.enter !== token) return;
        zoomDone = true;
        reveal();
      }
      frame.addEventListener('load', function () {
        if (!frameHasQuiz(frame)) return;
        wireFrameLinks(frame);
        reveal();
      });
      if (frame.getAttribute('src') !== next) frame.src = next;
      else if (frameHasQuiz(frame)) wireFrameLinks(frame);
      gate.classList.add('is-entering');
      var cave = gate.querySelector('.boss-gate-cave');
      cave.addEventListener('animationend', markZoom);
      setTimeout(markZoom, 3300);
      setTimeout(function () {
        if (gate.dataset.enter !== token || revealed || gate.dataset.quiz === 'open') return;
        if (!gate.classList.contains('open')) return;
        if (frameHasQuiz(frame)) {
          markZoom();
          return;
        }
        location.href = next;
      }, 7000);
    }
    gate.querySelectorAll('[data-ready]').forEach(function (btn) { btn.onclick = enterBoss; });
    gate.querySelector('[data-practice]').onclick = function () {
      closeBossGate();
      openBossPractice(place);
    };
  }

  function closeBossGate() {
    var gate = document.getElementById('boss-gate');
    if (!gate || gate.dataset.quiz === 'open') return;
    var frame = document.getElementById('boss-quiz-frame');
    if (frame) frame.remove();
    gate.dataset.enter = '';
    gate.classList.remove('open', 'is-entering', 'is-fading');
    if (!document.getElementById('boss-practice') || document.getElementById('boss-practice').hidden) {
      document.body.style.overflow = '';
    }
    document.body.classList.remove('boss-quiz-open');
  }

  function ensureBossGate() {
    var gate = document.getElementById('boss-gate');
    if (gate) return gate;
    var root = scriptRoot() || '';
    var home = pageRoot() || root;
    gate = document.createElement('div');
    gate.id = 'boss-gate';
    gate.className = 'boss-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'boss-gate-title');
    gate.innerHTML = '<a class="boss-gate-back" href="' + home + '">← Back to packs</a>'
      + '<div class="boss-gate-scene"><div class="boss-gate-frame">'
      + '<img class="boss-gate-cave" alt="" src="' + root + 'assets/boss/cave.png?v=4">'
      + '<button type="button" class="boss-gate-mouth" data-ready aria-label="Enter the cave"></button>'
      + '<button type="button" class="boss-gate-arrow" data-ready aria-label="Enter the cave">'
      + '<img alt="" src="' + root + 'assets/boss/arrow.png?v=2">'
      + '</button></div></div>'
      + '<div class="boss-gate-card">'
      + '<h2 id="boss-gate-title">Ready for the boss?</h2>'
      + '<p>This round mixes grammar from every unit in this book. You have 3 lives.</p>'
      + '<div class="boss-gate-actions">'
      + '<button type="button" class="boss-gate-ready" data-ready>I\'m ready</button>'
      + '<button type="button" class="boss-gate-practice" data-practice>Practice</button>'
      + '</div></div>';
    gate.querySelector('.boss-gate-back').addEventListener('click', function (event) {
      event.preventDefault();
      closeBossGate();
    });
    document.body.appendChild(gate);
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var practice = document.getElementById('boss-practice');
      if (practice && !practice.hidden) {
        closeBossPractice();
        return;
      }
      if (gate.classList.contains('open')) closeBossGate();
    });
    return gate;
  }

  function closeBossPractice() {
    var pop = document.getElementById('boss-practice');
    if (!pop) return;
    pop.hidden = true;
    document.body.style.overflow = '';
  }

  function openBossPractice(place) {
    var pop = ensureBossPractice();
    pop.hidden = false;
    document.body.style.overflow = 'hidden';
    var body = pop.querySelector('.boss-practice-body');
    body.textContent = 'Loading the grammar cards…';
    loadGrammarCards(place, function (cards) {
      paintBossPractice(body, place, cards);
    });
  }

  function ensureBossPractice() {
    var pop = document.getElementById('boss-practice');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'boss-practice';
    pop.className = 'boss-practice';
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'true');
    pop.setAttribute('aria-labelledby', 'boss-practice-title');
    pop.innerHTML = '<div class="boss-practice-panel">'
      + '<div class="boss-practice-bar"><h2 id="boss-practice-title">Grammar revision</h2>'
      + '<button type="button" class="boss-practice-close">Close</button></div>'
      + '<div class="boss-practice-body"></div></div>';
    pop.addEventListener('click', function (event) {
      if (event.target === pop) closeBossPractice();
    });
    pop.querySelector('.boss-practice-close').addEventListener('click', closeBossPractice);
    document.body.appendChild(pop);
    return pop;
  }

  function withGrammarClient(done) {
    var cfg = window.SUPABASE_PUBLIC || {};
    function start() {
      if (!cfg.url || !cfg.key || !window.supabase || !window.supabase.createClient) {
        done(null);
        return;
      }
      var opts = window.DemoAccount && window.DemoAccount.clientOptions
        ? window.DemoAccount.clientOptions()
        : { auth: { persistSession: false, autoRefreshToken: false } };
      done(window.supabase.createClient(cfg.url, cfg.key, opts));
    }
    if (window.supabase && window.supabase.createClient) start();
    else {
      var tag = document.createElement('script');
      tag.src = (scriptRoot() || '') + 'assets/vendor/supabase.js?v=1';
      tag.onload = start;
      tag.onerror = function () { done(null); };
      document.head.appendChild(tag);
    }
  }

  function loadGrammarCards(place, done) {
    withGrammarClient(function (client) {
      if (!client) { done([]); return; }
      client.from(window.DemoAccount && window.DemoAccount.cardsTable ? window.DemoAccount.cardsTable() : 'lesson_cards_live')
        .select('unit_id,n,en,zh,pos,pattern,ex_en,ex_zh')
        .eq('book', place.book).eq('series', place.series).eq('term', place.term).eq('level', place.level)
        .eq('track', 'grammar')
        .order('n', { ascending: true })
        .then(function (result) {
          done(result.error ? [] : (result.data || []));
        });
    });
  }

  function paintBossPractice(body, place, cards) {
    body.textContent = '';
    var units = P.unitsFor(place.book, place.level, place.series, place.term);
    var root = scriptRoot() || '';
    units.forEach(function (unit) {
      var section = document.createElement('section');
      section.className = 'boss-unit';
      var head = document.createElement('div');
      head.className = 'boss-unit-head';
      var title = document.createElement('h3');
      title.textContent = unit.label;
      var practice = document.createElement('a');
      practice.className = 'boss-unit-practice';
      practice.href = root + 'practice/grammar/' + unit.id + '-hub/';
      practice.textContent = '';
      var word = document.createElement('span');
      word.className = 'boss-unit-word';
      word.textContent = 'Practice';
      var chevron = document.createElement('span');
      chevron.className = 'boss-unit-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.textContent = '›';
      practice.appendChild(word);
      practice.appendChild(chevron);
      head.appendChild(title);
      head.appendChild(practice);
      section.appendChild(head);
      var mine = cards.filter(function (card) { return card.unit_id === unit.id; });
      if (!mine.length) {
        var empty = document.createElement('p');
        empty.className = 'boss-unit-empty';
        empty.textContent = 'No grammar cards in this unit yet.';
        section.appendChild(empty);
      }
      mine.forEach(function (card) {
        var article = document.createElement('article');
        article.className = 'boss-card';
        var en = document.createElement('p');
        en.className = 'boss-card-en';
        en.textContent = plainMarks(card.en);
        var zh = document.createElement('p');
        zh.className = 'boss-card-zh';
        zh.textContent = card.pos ? plainMarks(card.zh) + '（' + plainMarks(card.pos) + '）' : plainMarks(card.zh);
        article.appendChild(en);
        if (zh.textContent) article.appendChild(zh);
        if (card.pattern) {
          var pattern = document.createElement('p');
          pattern.className = 'boss-card-pattern';
          pattern.textContent = plainMarks(card.pattern);
          article.appendChild(pattern);
        }
        if (card.ex_en || card.ex_zh) {
          var ex = document.createElement('p');
          ex.className = 'boss-card-ex';
          ex.textContent = [plainMarks(card.ex_en), plainMarks(card.ex_zh)].filter(Boolean).join(' ');
          article.appendChild(ex);
        }
        section.appendChild(article);
      });
      body.appendChild(section);
    });
  }

  function renderWorlds(box, items) {
    var nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Worlds');
    var list = document.createElement('ul');
    list.className = 'world-list';
    (items || []).forEach(function (item, index) {
      var li = document.createElement('li');
      var link = document.createElement('a');
      link.className = 'world';
      link.href = item.href;
      var img = document.createElement('img');
      img.alt = '';
      img.decoding = 'auto';
      img.loading = 'eager';
      if (index === 0) img.fetchPriority = 'high';
      if (item.width) img.width = item.width;
      if (item.height) img.height = item.height;
      img.src = item.image;
      var name = document.createElement('span');
      name.className = 'world-name';
      name.appendChild(document.createTextNode(item.label));
      if (item.zh) {
        var zh = document.createElement('span');
        zh.className = 'world-zh';
        zh.lang = 'zh-Hant';
        zh.textContent = item.zh;
        name.appendChild(zh);
      }
      link.appendChild(img);
      link.appendChild(name);
      li.appendChild(link);
      list.appendChild(li);
    });
    nav.appendChild(list);
    box.appendChild(nav);
  }

  function demoOpen() {
    try { return !!(window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active()); } catch (e) { return false; }
  }

  function practiceMayOpen(place) {
    if (!place) return false;
    if (demoOpen()) return true;
    if (place.book === 'longman' && place.series === 'elect' && (place.level === 'p5' || place.level === 'p6')) return true;
    return oxfordLive(place);
  }

  function waitingEntries(place) {
    var groups = P.entriesFor(place) || [];
    var mayOpen = practiceMayOpen(place);
    return {
      title: '',
      groups: groups.map(function (group) {
        return {
          id: group.id,
          label: group.label,
          items: (group.items || []).map(function (item) {
            var next = Object.assign({}, item, { image: '' });
            if (!mayOpen) return next;
            if (item.id !== 'practice-vocab' && item.id !== 'practice-grammar') return next;
            var href = item.href || (P.pageHref ? P.pageHref(place, item.id) : '');
            if (!href) return next;
            next.ready = true;
            next.href = href;
            next.note = '';
            next.image = '';
            return next;
          })
        };
      })
    };
  }

  function renderEntries(place, resolved, pictures) {
    var showPictures = pictures !== false;
    var box = document.getElementById('place-entries');
    var heading = document.getElementById('unit-heading');
    box.replaceChildren();
    if (place.unit === P.RESOURCES) {
      heading.textContent = 'Resources';
      if (window.Resources) window.Resources.mount(place, box);
      return;
    }
    if (place.unit === P.HOME) {
      heading.textContent = '';
      return;
    }
    if (place.unit === P.GAME) {
      heading.textContent = 'Game';
      var worlds = P.entriesFor(place);
      renderWorlds(box, worlds[0] && worlds[0].items);
      return;
    }
    if (place.unit === P.BOSS) {
      heading.replaceChildren();
      heading.appendChild(document.createTextNode(demoOpen() ? 'Boss (demo)' : 'Boss'));
      var note = document.createElement('span');
      note.className = 'unit-heading-note';
      note.lang = 'zh-Hant';
      note.textContent = '（學期總測驗）';
      heading.appendChild(note);
    } else {
      var selected = P.unitsFor(place.book, place.level, place.series, place.term).filter(function (unit) {
        return unit.id === place.unit;
      })[0];
      var title = resolved && resolved.title ? resolved.title : (selected && selected.title);
      var headingText = selected ? (title ? selected.label + ' · ' + title : selected.label) : '';
      if (demoOpen() && selected && selected.id === 'unit1' && headingText && headingText.indexOf('(demo)') === -1) {
        headingText += ' (demo)';
      }
      heading.textContent = headingText;
    }
    var groups = resolved && resolved.groups ? resolved.groups : P.entriesFor(place);
    groups.forEach(function (group) {
      var section = document.createElement('section');
      section.className = 'place-group';
      if (group.id !== 'game' && group.id !== 'boss') {
        var title = document.createElement('h3');
        title.className = 'place-group-title';
        title.textContent = group.label;
        section.appendChild(title);
      }
      var grid = document.createElement('div');
      grid.className = 'place-group-items';
      group.items.forEach(function (item) {
        var el = document.createElement(item.ready ? 'a' : 'div');
        el.className = 'place-entry tone-' + item.id + (item.ready ? '' : ' is-soon');
        if (item.ready) el.href = item.href;
        if (item.id === 'boss' && item.ready) {
          el.addEventListener('click', function (event) {
            event.preventDefault();
            openBossGate(place, item.href);
          });
        }
        var copy = document.createElement('div');
        copy.className = 'place-entry-copy';
        if (item.ready) {
          var frame = document.createElement('div');
          frame.className = 'place-entry-media';
          var src = showPictures && (item.image || bookBRevision(place, item)) ? doorImage(place, item) : '';
          if (src && !standInPicture(src)) {
            var img = document.createElement('img');
            img.alt = '';
            img.width = 640;
            img.height = 480;
            img.decoding = 'auto';
            img.loading = 'eager';
            if (item.id === 'revision-vocab') img.fetchPriority = 'high';
            img.src = src;
            frame.appendChild(img);
            if (window.ImgFrame) window.ImgFrame.apply(img, item.frame || { x: 50, y: 50, z: 1, bg: '#ffffff' }, 4 / 3);
            else holdDoorPicture(img);
          }
          el.appendChild(frame);
        }
        var name = document.createElement('h3');
        name.textContent = item.label;
        var note = document.createElement('p');
        note.textContent = item.ready ? (item.note || blurbs[item.id] || '') : (item.note || 'Coming soon');
        copy.appendChild(name);
        copy.appendChild(note);
        el.appendChild(copy);
        grid.appendChild(el);
      });
      section.appendChild(grid);
      box.appendChild(section);
    });
  }

  function scriptRoot() {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('assets/place-ui.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  function pageRoot() {
    var root = scriptRoot() || '';
    try {
      if (window.DemoAccount && window.DemoAccount.pageRoot) return window.DemoAccount.pageRoot(root);
    } catch (e) {}
    return root;
  }

  function inCenter() {
    try { return !!(window.DemoAccount && window.DemoAccount.onCenterSection && window.DemoAccount.onCenterSection()); } catch (e) { return false; }
  }

  function pageKind() {
    var path = String(location.pathname || '');
    path = path.replace(/\/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '');
    if (/\/unit\d+\/grammar$/.test(path)) return 'revision-grammar';
    if (/\/unit\d+$/.test(path)) return 'revision-vocab';
    if (/\/practice\/grammar\/boss$/.test(path)) return '';
    if (/\/practice\/grammar\/(?:unit\d+-|boss$)/.test(path)) return 'practice-grammar';
    if (/\/practice$/.test(path) || /\/practice\/(?:fill|letters|match|timed)$/.test(path)) return 'practice-vocab';
    return '';
  }

  function unitFromLocation() {
    var bodyUnit = document.body && document.body.getAttribute('data-unit');
    if (bodyUnit) return bodyUnit;
    var queryUnit = '';
    try { queryUnit = new URLSearchParams(location.search).get('unit') || ''; } catch (e) {}
    if (/^unit\d+$/.test(queryUnit)) return queryUnit;
    var named = (location.pathname || '').match(/\/(unit\d+)(?:\/|-)/);
    if (named) return named[1];
    var stored = P.read(window.localStorage);
    if (stored && /^unit\d+$/.test(stored.unit)) return stored.unit;
    return 'unit1';
  }

  function oxfordP6(place) {
    return place.book === 'oxford' && place.series === 'oxford' && place.level === 'p6';
  }

  function oxfordLive(place) {
    return place.book === 'oxford' && place.series === 'oxford' && (place.level === 'p5' || place.level === 'p6');
  }

  function electLive(place) {
    return place.book === 'longman' && place.series === 'elect' && (place.level === 'p5' || place.level === 'p6');
  }

  function bookBThumb(unit, doorId) {
    var n = String(unit || '').replace(/^unit/, '');
    var track = doorId === 'revision-grammar' ? 'grammar' : 'vocab';
    var v2 = track === 'grammar' && (n === '4' || n === '6');
    return 'oxford-6b/u' + n + '-' + track + '-01-1x1' + (v2 ? '-v2' : '') + '.png';
  }

  function bookBRevision(place, item) {
    return oxfordP6(place) && place.term === 'second' && (item.id === 'revision-vocab' || item.id === 'revision-grammar');
  }

  function holdDoorPicture(img) {
    img.classList.add('is-pending');
    function reveal() {
      img.classList.remove('is-pending');
      img.removeEventListener('load', reveal);
      img.removeEventListener('error', reveal);
    }
    if (img.complete && img.naturalWidth) {
      reveal();
      return;
    }
    img.addEventListener('load', reveal);
    img.addEventListener('error', reveal);
  }

  function standInPicture(src) {
    var file = String(src || '').split('?')[0].split('/').pop();
    if (/^thumb_\d+/i.test(file)) return true;
    if (/^covers\/unit\d+\.jpg$/i.test(String(src || '').split('?')[0])) return true;
    if (/illust\/u\d+[_-]/i.test(String(src || ''))) return true;
    if (/oxford-6b\/u\d+-/i.test(String(src || ''))) return true;
    return false;
  }

  function doorImage(place, item) {
    var src = item.image || '';
    if (bookBRevision(place, item)) {
      var draft = String(src).match(/\/drafts\/oxford-6b\/([^/?#]+)/i);
      if (draft) src = 'oxford-6b/' + draft[1];
      else if (!src || /^unit\d+\//.test(src)) src = '';
    }
    if (src.indexOf('oxford-6b/') === 0) return scriptRoot() + src;
    return src;
  }

  function lessonHref(place, kind) {
    var root = pageRoot();
    var home = root || './';
    var path = P.pageHref ? P.pageHref(place, kind) : '';
    if (!path) return home;
    return root + path;
  }

  function follow(place, kind) {
    var next = P.write(window.localStorage, place);
    if (!next) return;
    rememberBook(next);
    var href = lessonHref(next, kind);
    var here = location.pathname + location.search;
    var dest = document.createElement('a');
    dest.href = href;
    if (dest.pathname + dest.search === here) {
      renderShell(next);
      return;
    }
    location.href = href;
  }

  function ensureChrome() {
    if (document.querySelector('.site-chrome')) return;
    var header = document.createElement('header');
    header.className = 'topbar site-chrome';
    var inner = document.createElement('div');
    inner.className = 'topbar-inner';
    var brand = document.createElement('a');
    brand.className = inCenter() ? 'brand brand-center' : 'brand';
    brand.href = pageRoot() || './';
    var centerName = 'abc-tutoring';
    try {
      if (inCenter() && window.DemoAccount && window.DemoAccount.centerName) centerName = window.DemoAccount.centerName() || centerName;
    } catch (eBrand) {}
    brand.setAttribute('aria-label', inCenter() ? centerName : 'Play and Learn Club');
    if (inCenter()) {
      var centerLogo = '';
      var savedLogo = false;
      try {
        if (window.DemoAccount && window.DemoAccount.centerLogo) centerLogo = window.DemoAccount.centerLogo() || '';
        if (window.DemoAccount && window.DemoAccount.savedCenterLogo) savedLogo = !!window.DemoAccount.savedCenterLogo();
      } catch (eLogo) {}
      if (!centerLogo) {
        var paid = false;
        try { paid = !!(window.DemoAccount && window.DemoAccount.paidCenter && window.DemoAccount.paidCenter()); } catch (ePaidLogo) {}
        if (!paid) centerLogo = (scriptRoot() || '') + 'assets/abc-tutoring-logo.png?v=2';
      }
      if (centerLogo) {
        var centerMark = document.createElement('img');
        centerMark.src = centerLogo;
        centerMark.alt = '';
        centerMark.width = 725;
        centerMark.height = 480;
        brand.appendChild(centerMark);
      }
      if (!centerLogo || savedLogo) brand.appendChild(document.createTextNode(centerName));
    } else {
      var mark = document.createElement('img');
      mark.src = scriptRoot() + 'assets/logo.png?v=2';
      mark.alt = '';
      mark.width = 1554;
      mark.height = 734;
      brand.appendChild(mark);
    }
    inner.appendChild(brand);
    var nav = document.createElement('nav');
    nav.className = 'place-nav';
    nav.setAttribute('aria-label', 'Books and levels');
    ['book', 'series', 'level', 'term'].forEach(function (name) {
      var labels = { book: 'Books', series: 'Series', level: 'Levels', term: 'Term' };
      var drop = document.createElement('div');
      drop.className = 'place-drop';
      var label = document.createElement('span');
      label.className = 'place-drop-label';
      label.id = name + '-label';
      label.textContent = labels[name];
      var button = document.createElement('button');
      button.type = 'button';
      button.id = name + '-button';
      button.textContent = labels[name];
      button.setAttribute('aria-haspopup', 'listbox');
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', name + '-menu');
      var menu = document.createElement('div');
      menu.className = 'place-menu';
      menu.id = name + '-menu';
      menu.setAttribute('role', 'listbox');
      menu.setAttribute('aria-labelledby', name + '-label');
      menu.hidden = true;
      drop.appendChild(label);
      drop.appendChild(button);
      drop.appendChild(menu);
      nav.appendChild(drop);
    });
    inner.appendChild(nav);
    var account = document.createElement('div');
    account.className = 'topbar-account';
    var accountNav = document.createElement('nav');
    accountNav.className = 'nav-plain';
    accountNav.setAttribute('aria-label', 'Account');
    var sign = document.createElement('a');
    sign.className = 'nav-jump';
    sign.id = 'account-link';
    var centerLogin = 'abc-tutoring/account/';
    try { if (window.DemoAccount && window.DemoAccount.LOGIN) centerLogin = window.DemoAccount.LOGIN; } catch (eLogin) {}
    sign.href = inCenter() ? ((scriptRoot() || '') + centerLogin) : ((scriptRoot() || '') + 'account/');
    sign.textContent = 'Sign in / Sign up';
    accountNav.appendChild(sign);
    var slot = document.getElementById('profile-slot');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'profile-slot';
      slot.className = 'profile-slot';
    }
    account.appendChild(accountNav);
    account.appendChild(slot);
    inner.appendChild(account);
    header.appendChild(inner);
    var tabs = document.createElement('div');
    tabs.className = 'unit-tabs';
    tabs.id = 'unit-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Units');
    header.appendChild(tabs);
    document.body.insertBefore(header, document.body.firstChild);
  }

  function renderShell(place) {
    document.documentElement.setAttribute('data-view', place.unit === P.HOME ? 'home' : 'unit');
    var electOpen = electLive(place);
    document.documentElement.setAttribute('data-level-live', demoOpen() || (oxfordLive(place) && (place.term === 'first' || place.term === 'second')) || electOpen ? 'yes' : 'no');
    var bookLabel = P.books.filter(function (item) { return item.id === place.book; })[0].label;
    var seriesLabel = P.seriesFor(place.book).filter(function (item) { return item.id === place.series; })[0].label;
    var levelLabel = P.levels.filter(function (item) { return item.id === place.level; })[0].label;
    var termLabel = P.terms.filter(function (item) { return item.id === place.term; })[0].label;
    var bookButton = document.getElementById('book-button');
    var seriesButton = document.getElementById('series-button');
    var levelButton = document.getElementById('level-button');
    var termButton = document.getElementById('term-button');
    bookButton.textContent = bookLabel;
    if (seriesButton) {
      seriesButton.replaceChildren();
      var seriesText = document.createElement('span');
      seriesText.className = 'place-drop-text';
      seriesText.textContent = seriesLabel;
      seriesButton.appendChild(seriesText);
    }
    levelButton.textContent = levelLabel;
    if (termButton) termButton.textContent = termLabel;
    bookButton.setAttribute('aria-label', 'Books, ' + bookLabel);
    if (seriesButton) seriesButton.setAttribute('aria-label', 'Series, ' + seriesLabel);
    levelButton.setAttribute('aria-label', 'Levels, ' + levelLabel);
    if (termButton) termButton.setAttribute('aria-label', 'Term, ' + termLabel);
    var kind = pageKind();
    function choosePlace(next) {
      if (kind) follow(next, kind);
      else save(next);
    }
    fillMenu('book', P.books, place.book, function (id) {
      choosePlace(P.withChange(place, { book: id }));
    });
    fillMenu('series', P.offeredSeriesFor ? P.offeredSeriesFor(place.book) : P.seriesFor(place.book), place.series, function (id) {
      choosePlace(P.withChange(place, { series: id }));
    });
    fillMenu('level', P.offeredLevels ? P.offeredLevels() : P.levels, place.level, function (id) {
      var locked = '';
      try { locked = window.DemoAccount && window.DemoAccount.lockedLevel ? window.DemoAccount.lockedLevel() : ''; } catch (eLock) {}
      if (locked && id !== locked) return;
      choosePlace(P.withChange(place, { level: id }));
    });
    try {
      if (levelButton && window.DemoAccount && window.DemoAccount.lockedLevel && window.DemoAccount.lockedLevel()) {
        levelButton.disabled = true;
        levelButton.setAttribute('aria-disabled', 'true');
      }
    } catch (eLockBtn) {}
    fillMenu('term', P.terms, place.term, function (id) {
      choosePlace(P.withChange(place, { term: id }));
    });

    var views = P.tabsFor(place);
    var tabs = document.getElementById('unit-tabs');
    function choose(unitId) {
      var next = P.withChange(place, { unit: unitId });
      if (kind) {
        if (!P.write(window.localStorage, next)) return;
        location.href = pageRoot() || './';
        return;
      }
      save(next);
      var oxfordBoss = next && oxfordLive(next);
      var electBoss = next && electLive(next);
      if ((demoOpen() || oxfordBoss || electBoss) && /\/practice\/grammar\/boss/.test(location.pathname || '')) {
        location.reload();
      }
    }
    if (tabs) {
      tabs.replaceChildren();
      views.forEach(function (unit, index) {
        var tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'unit-tab';
        tab.setAttribute('role', 'tab');
        tab.setAttribute('data-unit', unit.id);
        tab.setAttribute('aria-selected', unit.id === place.unit ? 'true' : 'false');
        tab.tabIndex = unit.id === place.unit ? 0 : -1;
        tab.textContent = unit.label;
        tab.addEventListener('click', function () { choose(unit.id); });
        tab.addEventListener('keydown', function (event) {
          var next = index;
          if (event.key === 'ArrowRight') next = Math.min(views.length - 1, index + 1);
          else if (event.key === 'ArrowLeft') next = Math.max(0, index - 1);
          else return;
          event.preventDefault();
          choose(views[next].id);
          var buttons = tabs.querySelectorAll('.unit-tab');
          if (buttons[next]) buttons[next].focus();
        });
        tabs.appendChild(tab);
      });
      var current = tabs.querySelector('.unit-tab[aria-selected="true"]');
      if (place.unit === P.GAME && current && current.scrollIntoView) {
        try { current.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (err) {}
      }
    }
    if (document.getElementById('place-entries')) {
      if (place.unit === P.BOSS) {
        renderEntries(place);
        document.documentElement.setAttribute('data-pages', 'ready');
      } else {
        renderEntries(place, waitingEntries(place), false);
      }
    }
    closeMenus();
    if (window.SitePages && window.SitePages.mount) window.SitePages.mount(place);
    syncTopbar();
  }

  function syncTopbar() {
    var inner = document.querySelector('.topbar .topbar-inner');
    if (!inner) return;
    var nav = inner.querySelector(':scope > .place-nav');
    var brand = inner.querySelector(':scope > .brand');
    var account = inner.querySelector(':scope > .topbar-account');
    if (!nav || !brand || !account) {
      inner.classList.remove('is-stacked');
      return;
    }
    if (window.matchMedia && window.matchMedia('(max-width: 820px)').matches) {
      inner.classList.add('is-stacked');
      return;
    }
    if (window.getComputedStyle(nav).display === 'none') {
      inner.classList.remove('is-stacked');
      return;
    }
    inner.classList.remove('is-stacked');
    var style = window.getComputedStyle(inner);
    var gap = parseFloat(style.columnGap);
    if (!isFinite(gap)) gap = parseFloat(style.gap) || 0;
    var needed = brand.getBoundingClientRect().width
      + Math.max(nav.getBoundingClientRect().width, nav.scrollWidth)
      + account.getBoundingClientRect().width
      + gap * 2;
    if (needed > inner.clientWidth + 1) inner.classList.add('is-stacked');
  }

  function watchTopbar() {
    if (watchTopbar.started) return;
    watchTopbar.started = true;
    var inner = document.querySelector('.topbar .topbar-inner');
    if (!inner) return;
    var queued = false;
    function queue() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () {
        queued = false;
        syncTopbar();
      });
    }
    window.addEventListener('resize', queue);
    if (window.ResizeObserver) {
      var observer = new ResizeObserver(queue);
      observer.observe(inner);
      var nav = inner.querySelector('.place-nav');
      var brand = inner.querySelector('.brand');
      var account = inner.querySelector('.topbar-account');
      var slot = document.getElementById('profile-slot');
      if (nav) observer.observe(nav);
      if (brand) observer.observe(brand);
      if (account) observer.observe(account);
      if (slot) observer.observe(slot);
    }
    if (window.MutationObserver) {
      var slotNode = document.getElementById('profile-slot');
      if (slotNode) {
        new MutationObserver(queue).observe(slotNode, { childList: true, subtree: true, characterData: true });
      }
      new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ['data-signed-in', 'data-place'] });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  }

  window.RevisionPlacePaint = function (place, resolved) {
    if (!document.getElementById('place-entries')) return;
    if (!place || place.unit === P.HOME || place.unit === P.GAME || place.unit === P.BOSS) return;
    renderEntries(place, resolved);
  };

  function rememberBook(place) {
    var started = P.started ? P.started(place) : null;
    if (!started || !window.Profile || !window.Profile.rememberBook) return;
    window.Profile.rememberBook(started);
  }

  function save(place) {
    var next = P.write(window.localStorage, place);
    if (!next) return;
    rememberBook(next);
    show('ready');
    renderShell(next);
    document.dispatchEvent(new Event('revision-place-ready'));
  }

  var onboardingReady = false;

  function renderGuide(step, draft) {
    guideStep = step;
    guideDraft = draft;
    var title = document.getElementById('place-guide-title');
    var back = document.getElementById('place-guide-back');
    var choices = document.getElementById('place-guide-choices');
    if (!title || !back || !choices) return;
    title.textContent = step === 'publisher' ? 'Pick a publisher' : (step === 'book' ? 'Pick a book' : 'Pick a level');
    choices.className = 'place-choices is-' + (step === 'level' ? 'level' : 'book');
    back.hidden = step === 'publisher';
    choices.replaceChildren();
    var items = step === 'publisher' ? P.books : (step === 'book' ? (P.offeredSeriesFor ? P.offeredSeriesFor(draft.book) : P.seriesFor(draft.book)) : (P.offeredLevels ? P.offeredLevels() : P.levels));
    items.forEach(function (item, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'place-choice';
      var art = document.createElement('span');
      art.className = 'place-choice-art';
      if (item.image) {
        var img = document.createElement('img');
        img.alt = '';
        img.width = 640;
        img.height = 480;
        img.decoding = 'auto';
        img.loading = 'eager';
        if (index === 0) img.fetchPriority = 'high';
        img.src = item.image;
        art.appendChild(img);
        if (item.frame && window.ImgFrame) window.ImgFrame.apply(img, item.frame, 4 / 3);
      }
      var label = document.createElement('span');
      label.className = 'place-choice-label';
      label.textContent = item.label;
      button.appendChild(art);
      button.appendChild(label);
      button.addEventListener('click', function () {
        if (step === 'publisher') renderGuide('book', { book: item.id, series: '', level: '', unit: P.HOME });
        else if (step === 'book') renderGuide('level', { book: draft.book, series: item.id, level: '', unit: P.HOME });
        else save({ book: draft.book, series: draft.series, level: item.id, unit: P.HOME });
      });
      choices.appendChild(button);
    });
    back.onclick = function () {
      if (step === 'level') renderGuide('book', { book: draft.book, series: '', level: '', unit: P.HOME });
      else renderGuide('publisher', { book: '', series: '', level: '', unit: P.HOME });
    };
  }

  function guideItems(step, draft) {
    if (step === 'publisher') return P.books;
    if (step === 'book') return P.offeredSeriesFor ? P.offeredSeriesFor(draft.book) : P.seriesFor(draft.book);
    return P.offeredLevels ? P.offeredLevels() : P.levels;
  }

  function swapGuidePicture(img, src, frame) {
    if (!img || !src) return;
    if (img.getAttribute('src') === src) {
      if (frame && window.ImgFrame) window.ImgFrame.apply(img, frame, 4 / 3);
      return;
    }
    var pending = new Image();
    pending.onload = function () {
      if (img.getAttribute('data-next-src') !== src) return;
      img.src = src;
      img.removeAttribute('data-next-src');
      if (frame && window.ImgFrame) window.ImgFrame.apply(img, frame, 4 / 3);
    };
    img.setAttribute('data-next-src', src);
    pending.src = src;
  }

  function refreshGuidePictures() {
    var choices = document.getElementById('place-guide-choices');
    if (!choices) return false;
    var items = guideItems(guideStep || 'publisher', guideDraft || { book: '', series: '', level: '', unit: P.HOME });
    var buttons = choices.querySelectorAll('.place-choice');
    if (buttons.length !== items.length) return false;
    items.forEach(function (item, index) {
      var button = buttons[index];
      var art = button.querySelector('.place-choice-art');
      if (!art || !item.image) return;
      var img = art.querySelector('img');
      if (!img) {
        img = document.createElement('img');
        img.alt = '';
        img.width = 640;
        img.height = 480;
        img.decoding = 'auto';
        img.loading = 'eager';
        if (index === 0) img.fetchPriority = 'high';
        img.src = item.image;
        art.appendChild(img);
        if (item.frame && window.ImgFrame) window.ImgFrame.apply(img, item.frame, 4 / 3);
        return;
      }
      swapGuidePicture(img, item.image, item.frame);
    });
    return true;
  }

  function loadOnboardingImages() {
    function settle(rows) {
      if (onboardingReady) return;
      onboardingReady = true;
      if (P.applyOnboarding) P.applyOnboarding(rows || []);
      if (document.documentElement.getAttribute('data-place') !== 'guide') return;
      if (!refreshGuidePictures()) {
        renderGuide(guideStep || 'publisher', guideDraft || { book: '', series: '', level: '', unit: P.HOME });
      }
    }
    if (!document.getElementById('place-guide') || !P.applyOnboarding) {
      settle(null);
      return;
    }
    withGrammarClient(function (client) {
      if (!client) {
        settle(null);
        return;
      }
      client.from('onboarding_images_live').select('id,image,frame').then(function (result) {
        if (!result || result.error) settle(null);
        else settle(result.data || []);
      }, function () { settle(null); });
    });
  }

  function toggleMenu(name) {
    var willOpen = openMenu !== name;
    closeMenus();
    if (!willOpen) return;
    openMenu = name;
    document.getElementById(name + '-button').setAttribute('aria-expanded', 'true');
    document.getElementById(name + '-menu').hidden = false;
    placeOpenMenu(name);
  }

  function boot() {
    if (!document.querySelector('link[rel="icon"]')) {
      var icon = document.createElement('link');
      icon.rel = 'icon';
      icon.type = 'image/png';
      icon.href = scriptRoot() + 'assets/favicon.png?v=2';
      document.head.appendChild(icon);
    }
    var kind = pageKind();
    if (kind) ensureChrome();
    watchTopbar();
    syncTopbar();
    var bookButton = document.getElementById('book-button');
    var levelButton = document.getElementById('level-button');
    if (!bookButton || !levelButton) return;
    ['book', 'series', 'level', 'term'].forEach(function (name) {
      var button = document.getElementById(name + '-button');
      if (!button) return;
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleMenu(name);
      });
    });
    document.addEventListener('click', closeMenus);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeMenus();
    });
    var placeNav = document.querySelector('.place-nav');
    function followMenu() {
      if (openMenu) placeOpenMenu(openMenu);
    }
    if (placeNav) placeNav.addEventListener('scroll', followMenu, { passive: true });
    window.addEventListener('scroll', followMenu, { passive: true });
    window.addEventListener('resize', followMenu);
    var brand = document.querySelector('.site-chrome .brand') || document.querySelector('.brand');
    if (brand) {
      brand.addEventListener('click', function (event) {
        var place = P.read(window.localStorage);
        if (!place) return;
        event.preventDefault();
        var next = P.withChange(place, { unit: P.HOME });
        if (kind) follow(next, kind);
        else save(next);
      });
    }
    if (kind) {
      var savedPlace = P.read(window.localStorage) || {};
      var queryTerm = '';
      try { queryTerm = new URLSearchParams(location.search).get('term') || ''; } catch (e) {}
      var lesson = P.write(window.localStorage, P.lessonPlace(savedPlace, queryTerm, unitFromLocation()));
      if (lesson) rememberBook(lesson);
      if (lesson && electLive(lesson) && document.querySelector('.practise-panel')) {
        document.querySelector('.practise-panel').hidden = true;
        var chapter = P.unitsFor(lesson.book, lesson.level, lesson.series, lesson.term).filter(function (item) {
          return item.id === lesson.unit;
        })[0];
        var hubTitle = document.querySelector('.prac-header h1');
        var hubNote = document.querySelector('.prac-header .sub');
        if (hubTitle && chapter && chapter.title) hubTitle.textContent = chapter.label + ' · ' + chapter.title;
        if (hubNote) hubNote.textContent = 'Grammar practice';
        var blurbs = {
          'gc-story': 'Read the story and fill each blank.',
          'gc-chat': 'Fill the blanks in the chat, then answer the question.',
          'gc-join': 'Join the two sentences.'
        };
        Object.keys(blurbs).forEach(function (cls) {
          var card = document.querySelector('.game-card.' + cls);
          if (!card) return;
          var lines = card.querySelectorAll('p');
          var i;
          for (i = 0; i < lines.length; i++) {
            if (lines[i].className.indexOf('replay-hint') !== -1) continue;
            lines[i].textContent = blurbs[cls];
            break;
          }
        });
      }
      if (lesson) renderShell(lesson);
      return;
    }
    var place = P.read(window.localStorage);
    if (!place && inCenter()) {
      place = P.write(window.localStorage, {
        book: 'oxford',
        series: 'oxford',
        level: 'p6',
        term: 'first',
        unit: P.HOME
      });
    }
    if (!place) {
      show('guide');
      renderGuide('publisher', { book: '', series: '', level: '', unit: P.HOME });
      loadOnboardingImages();
      return;
    }
    show('ready');
    renderShell(place);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

(function () {
  var style = document.createElement('style');
  style.textContent = '.back-to-top{position:fixed;top:max(1rem,env(safe-area-inset-top));right:max(1rem,env(safe-area-inset-right));z-index:60;width:2.75rem;height:2.75rem;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:#fff;color:#243c6c;box-shadow:0 10px 24px rgba(36,60,108,.22);cursor:pointer;opacity:0;transform:scale(.45);pointer-events:none;transition:opacity .22s ease,transform .28s cubic-bezier(.4,0,1,1)}.back-to-top svg{width:1.15rem;height:1.15rem;display:block}.back-to-top.is-in{opacity:1;transform:scale(1);pointer-events:auto;animation:back-to-top-pop .52s linear both}@keyframes back-to-top-pop{0%{opacity:0;transform:scale(.4)}46%{opacity:1;transform:scale(1.16)}72%{transform:scale(.93)}88%{transform:scale(1.04)}100%{transform:scale(1)}}@media (prefers-reduced-motion:reduce){.back-to-top,.back-to-top.is-in{animation:none;transition:opacity .15s linear;transform:none}}';
  document.head.appendChild(style);

  function scrollY() {
    return window.scrollY || document.documentElement.scrollTop || 0;
  }

  var scrollFrame = 0;
  function scrollToTop() {
    if (scrollFrame) cancelAnimationFrame(scrollFrame);
    var start = scrollY();
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (start <= 0 || reduce) {
      window.scrollTo(0, 0);
      scrollFrame = 0;
      return;
    }
    var duration = 280;
    var began = 0;
    function step(now) {
      if (!began) began = now;
      var t = Math.min(1, (now - began) / duration);
      window.scrollTo(0, Math.round(start * (1 - t)));
      if (t < 1) scrollFrame = requestAnimationFrame(step);
      else scrollFrame = 0;
    }
    scrollFrame = requestAnimationFrame(step);
  }

  function mount() {
    if (document.body.classList.contains('studio-page') || document.getElementById('back-to-top')) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.id = 'back-to-top';
    button.className = 'back-to-top';
    button.setAttribute('aria-label', 'Back to top');
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V6"/><path d="m6.5 11.5 5.5-5.5 5.5 5.5"/></svg>';
    button.addEventListener('click', function () {
      scrollToTop();
    });
    document.body.appendChild(button);
    var shown = false;
    function paint() {
      var y = scrollY();
      var height = window.innerHeight || 1;
      var doc = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      if (doc <= height + 48) shown = false;
      else if (!shown && y > height) shown = true;
      else if (shown && y < height * 0.6) shown = false;
      button.classList.toggle('is-in', shown);
    }
    window.addEventListener('scroll', paint, { passive: true });
    window.addEventListener('resize', paint);
    paint();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();

(function () {
  var scripts = document.getElementsByTagName('script');
  var src = 'assets/copy-path.js?v=9';
  var i;
  for (i = 0; i < scripts.length; i += 1) {
    var current = scripts[i].src || '';
    if (current.indexOf('place-ui.js') !== -1) {
      src = current.replace(/place-ui\.js(?:\?.*)?$/, 'copy-path.js?v=9');
      break;
    }
  }
  var tag = document.createElement('script');
  tag.src = src;
  document.head.appendChild(tag);
})();
