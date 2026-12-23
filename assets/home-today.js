/**
 * Homepage helpers: one syllabus word per calendar day, and the last opened card.
 * Day choice uses the local date, so a reload on the same day keeps the same word.
 */
window.HomeToday = (function () {
  var LAST_KEY = 'p6-flash-last-v1';

  function dateKey(date) {
    var y = date.getFullYear();
    var m = date.getMonth() + 1;
    var d = date.getDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }

  function pickIndex(key, count) {
    var h = 2166136261;
    var s = String(key);
    var i;
    for (i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % count;
  }

  function publicPath(src) {
    return String(src || '').replace(/^\.\.\//, '');
  }

  function syllabus(registry) {
    var out = [];
    registry.listUnits().forEach(function (u) {
      try {
        if (window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active() && !/^unit[1-6]$/.test(u.id)) return;
      } catch (e) {}
      var pack = registry.getUnit(u.id);
      if (!pack || !pack.words) return;
      pack.words.forEach(function (w, i) {
        var n = i + 1;
        out.push({
          unitId: u.id,
          label: u.label,
          n: n,
          en: w.en,
          zh: w.zh,
          audio: publicPath(w.audio),
          img: publicPath(w.img),
          href: ((window.DemoAccount && window.DemoAccount.onCenterSection && window.DemoAccount.onCenterSection()) ? ((window.DemoAccount.HOME) || 'abc-tutoring/') : '') + u.id + '/#c' + n
        });
      });
    });
    return out;
  }

  function wordOfDay(words, date) {
    if (!words || !words.length) return null;
    return words[pickIndex(dateKey(date || new Date()), words.length)];
  }

  /* Oxford 6A daily words. Units 1–4 are vocab only.
     Unit 5 is 16 vocab cards, then grammar. Unit 6 is 19 vocab cards, then grammar.
     The place in that list is not the published card number. */
  var VOCAB_BEFORE_GRAMMAR = { unit5: 16, unit6: 19 };
  var OXFORD_6A = { book: 'oxford', series: 'oxford', term: 'first', level: 'p6' };

  function cardTrack(word) {
    if (!word) return 'vocab';
    var vocab = VOCAB_BEFORE_GRAMMAR[word.unitId];
    if (!vocab) return 'vocab';
    return Number(word.n) <= vocab ? 'vocab' : 'grammar';
  }

  function plainEnglish(value) {
    return String(value || '')
      .replace(/\{\{[^}]*\}\}/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function matchCard(cards, word) {
    if (!word) return null;
    var track = cardTrack(word);
    var want = plainEnglish(word.en);
    if (!want) return null;
    var found = null;
    (cards || []).forEach(function (card) {
      if (!card || card.unit_id !== word.unitId) return;
      if ((card.track || 'vocab') !== track) return;
      if (plainEnglish(card.en) !== want) return;
      if (!found || (!String(found.img || '').trim() && String(card.img || '').trim())) found = card;
    });
    return found;
  }

  function mediaRoot() {
    if (typeof document === 'undefined' || !document.getElementsByTagName) return '';
    var scripts = document.getElementsByTagName('script');
    var i;
    for (i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('assets/home-today.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  /* Same rule as the lesson pages: a media-drafts or oxford-6b path is read from the site root.
     An old unit thumbnail is left blank. */
  function lessonImage(url, root) {
    if (!url) return '';
    var text = String(url).trim();
    if (!text) return '';
    if (/^https?:\/\//i.test(text)) return text;
    if (text.indexOf('oxford-6b/') === 0 || text.indexOf('media-drafts/') === 0) {
      return (root == null ? mediaRoot() : String(root)) + text;
    }
    return '';
  }

  function pictureFor(cards, word, root) {
    var card = matchCard(cards, word);
    if (!card) return '';
    return lessonImage(card.img, root);
  }

  function withClient(done) {
    var cfg = window.SUPABASE_PUBLIC || {};
    function start() {
      if (!cfg.url || !cfg.key || !window.supabase || !window.supabase.createClient) {
        done(null);
        return;
      }
      try {
        var opts = window.DemoAccount && window.DemoAccount.clientOptions
          ? window.DemoAccount.clientOptions()
          : { auth: { persistSession: false, autoRefreshToken: false } };
        done(window.supabase.createClient(cfg.url, cfg.key, opts));
      } catch (e) {
        done(null);
      }
    }
    if (window.supabase && window.supabase.createClient) {
      start();
      return;
    }
    if (typeof document === 'undefined' || !document.head) {
      done(null);
      return;
    }
    var tag = document.createElement('script');
    tag.src = mediaRoot() + 'assets/vendor/supabase.js?v=1';
    tag.onload = start;
    tag.onerror = function () { done(null); };
    document.head.appendChild(tag);
  }

  function loadPicture(word, done) {
    if (!word) { done(''); return; }
    withClient(function (client) {
      if (!client) { done(''); return; }
      client.from(window.DemoAccount && window.DemoAccount.cardsTable ? window.DemoAccount.cardsTable() : 'lesson_cards_live')
        .select('unit_id,track,n,en,img')
        .eq('book', OXFORD_6A.book)
        .eq('series', OXFORD_6A.series)
        .eq('term', OXFORD_6A.term)
        .eq('level', OXFORD_6A.level)
        .eq('unit_id', word.unitId)
        .eq('track', cardTrack(word))
        .order('n', { ascending: true })
        .then(function (result) {
          if (!result || result.error) { done(''); return; }
          done(pictureFor(result.data, word));
        }, function () { done(''); });
    });
  }

  function loadLast() {
    try {
      var raw = localStorage.getItem(LAST_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.href !== 'string' || typeof data.en !== 'string') return null;
      var href = data.href.replace(/\/index\.html(?=[#?]|$)/, '/').replace(/\.html(?=[#?]|$)/, '/');
      if (!/^(?:[a-z][a-z0-9-]{1,40}\/)?(unit[1-4]|dictation3)\/#c[1-9]\d*$/.test(href)) return null;
      try {
        if (window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active() && !/(?:^|\/)unit[1-6]\//.test(href)) return null;
      } catch (e2) {}
      if (window.DemoAccount && window.DemoAccount.onCenterSection && window.DemoAccount.onCenterSection()) {
        var home = window.DemoAccount.HOME || 'abc-tutoring/';
        if (href.indexOf(home) !== 0) href = home + href.replace(/^[a-z][a-z0-9-]{1,40}\//, '');
      }
      data.href = href;
      return data;
    } catch (e) {
      return null;
    }
  }

  return {
    LAST_KEY: LAST_KEY,
    dateKey: dateKey,
    pickIndex: pickIndex,
    syllabus: syllabus,
    wordOfDay: wordOfDay,
    loadLast: loadLast,
    cardTrack: cardTrack,
    matchCard: matchCard,
    lessonImage: lessonImage,
    pictureFor: pictureFor,
    loadPicture: loadPicture
  };
})();
