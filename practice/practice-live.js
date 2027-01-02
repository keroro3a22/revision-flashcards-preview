/* Use published practice questions when the studio has published this mode. */
window.PracticeLive = (function () {
  function packName(unit) {
    if (unit === 'mixed') return 'PRACTICE_MIXED';
    return 'PRACTICE_UNIT' + String(unit || '').replace(/^unit/, '');
  }

  /* Letters pages set <base href="../">, so a relative audio URL is loaded
     from the practice folder. A site-root path needs one extra "../".
     Paths already written for that base, such as ../unit1/audio/..., stay. */
  function letterAudio(src) {
    var text = String(src || '').trim();
    if (!text) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(text) || text.charAt(0) === '/' || text.indexOf('../') === 0 || text.indexOf('./') === 0) return text;
    return '../' + text.replace(/^\/+/, '');
  }

  /* Oxford 6A and Elect 6A are the first term. Oxford 6B and Elect 6B are the second.
     Other books stay as they are. */
  function memoryBook(place, book, series) {
    return !!(place
      && place.book === book
      && place.series === series
      && place.level === 'p6'
      && (place.term === 'first' || place.term === 'second'));
  }

  function oxfordMemory(place) {
    return memoryBook(place, 'oxford', 'oxford');
  }

  function electMemory(place) {
    return memoryBook(place, 'longman', 'elect');
  }

  function publishedMemory(place) {
    try {
      if (window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active()) return true;
    } catch (e) {}
    return oxfordMemory(place) || electMemory(place);
  }

  function plainEnglish(value) {
    return String(value || '')
      .replace(/\{\{[^}]*\}\}/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /* Published card files sit at the site root. An old unit thumbnail is not one of them. */
  function cardImagePath(url) {
    var text = String(url || '').trim();
    if (!text) return '';
    if (/^https?:\/\//i.test(text)) return text;
    var bare = text.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '');
    if (bare.indexOf('media-drafts/') === 0 || bare.indexOf('oxford-6b/') === 0) return bare;
    return '';
  }

  function siteRoot() {
    if (typeof document === 'undefined' || !document.getElementsByTagName) return '';
    var scripts = document.getElementsByTagName('script');
    var i;
    for (i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('practice/practice-live.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  /* The match page sets its base to the practice folder, so a bare card path
     needs one "../" when the script address cannot supply the site root.
     An absolute address loads either way. */
  function joinCardImage(bare, root) {
    if (!bare) return '';
    if (/^https?:\/\//i.test(bare)) return bare;
    var base = root == null ? siteRoot() : String(root);
    if (!base) base = '../';
    return base + bare;
  }

  function ownFrame(frame) {
    if (typeof frame === 'string') {
      var text = frame.trim();
      if (!text || text === '{}' || text === 'null') return null;
      try { return ownFrame(JSON.parse(text)); } catch (e) { return null; }
    }
    if (!frame || typeof frame !== 'object') return null;
    if (frame.x == null && frame.y == null && frame.z == null && (frame.bg == null || frame.bg === '')) return null;
    return frame;
  }

  /* These published card pictures are square and already fill the file.
     A zoom below 1 shrinks the picture and the frame colour shows around it,
     so Memory Match shows the whole picture. A zoom that runs past the edge
     is pulled back onto the picture. A zoom that already covers the square stays. */
  function squareFillFrame(frame) {
    var next = ownFrame(frame);
    if (!next) return null;
    var x = Number(next.x);
    var y = Number(next.y);
    var z = Number(next.z);
    if (!isFinite(x)) x = 50;
    if (!isFinite(y)) y = 50;
    if (!isFinite(z) || z <= 0) z = 1;
    if (z < 1) return framed(50, 50, 1, next.bg);
    var half = 50 / z;
    var nx = insideSquare(x, half);
    var ny = insideSquare(y, half);
    if (nx === x && ny === y) return next;
    return framed(nx, ny, z, next.bg);
  }

  function framed(x, y, z, bg) {
    var out = { x: x, y: y, z: z };
    if (bg != null && bg !== '') out.bg = bg;
    return out;
  }

  function insideSquare(value, half) {
    var lo = half;
    var hi = 100 - half;
    var clamped = value < lo ? lo : (value > hi ? hi : value);
    var rounded = Math.round(clamped * 10) / 10;
    if (rounded < lo) rounded = Math.ceil(lo * 10 - 1e-9) / 10;
    if (rounded > hi) rounded = Math.floor(hi * 10 + 1e-9) / 10;
    return rounded;
  }

  function betterCard(current, next) {
    var currentOk = !!cardImagePath(current.img);
    var nextOk = !!cardImagePath(next.img);
    if (nextOk && !currentOk) return true;
    if (nextOk && currentOk && (next.track || 'vocab') === 'vocab' && (current.track || 'vocab') !== 'vocab') return true;
    return false;
  }

  function findMatchCard(cards, english, unitId) {
    var want = plainEnglish(english);
    if (!want) return null;
    var found = null;
    (cards || []).forEach(function (card) {
      if (!card || plainEnglish(card.en) !== want) return;
      if (unitId && card.unit_id && card.unit_id !== unitId) return;
      if (!found || betterCard(found, card)) found = card;
    });
    return found;
  }

  /* Swap each Memory Match picture for the published card of the same English.
     Oxford leaves a miss blank and drops the old crop. Elect keeps the stored
     picture when keepStored is set, so a missing card does not hide a picture
     that already shows. */
  function paintMatchPictures(items, cards, unitId, root, keepStored) {
    (items || []).forEach(function (item) {
      if (!item) return;
      var card = findMatchCard(cards, item.en, unitId);
      var bare = card ? cardImagePath(card.img) : '';
      if (!bare) {
        if (keepStored) return;
        item.img = '';
        item.frame = null;
        item.plainPicture = true;
        return;
      }
      var frame = squareFillFrame(card.img_frame);
      item.img = joinCardImage(bare, root);
      item.frame = frame;
      item.plainPicture = !frame;
    });
    return items;
  }

  function loadMatchCards(client, here) {
    return client.from(window.DemoAccount && window.DemoAccount.cardsTable ? window.DemoAccount.cardsTable() : 'lesson_cards_live')
      .select('unit_id,track,n,en,img,img_frame')
      .eq('book', here.book)
      .eq('series', here.series)
      .eq('term', here.term)
      .eq('level', here.level)
      .eq('unit_id', here.unit)
      .order('track', { ascending: true })
      .order('n', { ascending: true })
      .then(function (result) {
        if (!result || result.error) return [];
        return result.data || [];
      }, function () { return []; });
  }

  function useMatchCards(unit, cards, keepStored) {
    var pack = window[packName(unit)];
    if (!pack || !pack.matching) return;
    paintMatchPictures(pack.matching, cards || [], unit, undefined, !!keepStored);
  }

  function paintPublishedMatch(unit, mode, here, client) {
    if (mode !== 'match' || !publishedMemory(here)) return;
    return loadMatchCards(client, here).then(function (cards) {
      useMatchCards(unit, cards, electMemory(here));
    });
  }

  function question(row) {
    var body = row.published || {};
    var options = String(body.options || '').split('|').map(function (part) { return part.trim(); }).filter(Boolean);
    var setNo = Number(row.set_no);
    if (!isFinite(setNo) || setNo < 1) setNo = Number(body.set) || 1;
    return {
      id: body.id || ('live-' + row.level_name + '-' + setNo + '-' + row.n),
      set: setNo,
      wordKey: body.wordKey || '',
      sentence: body.sentence || body.prompt || '',
      blank: body.blank || '______',
      options: options,
      answer: body.answer || '',
      accept: body.accept || [body.answer || ''],
      explain: body.explain || '',
      word: body.word || body.prompt || '',
      en: body.en || body.prompt || '',
      zh: body.zh || body.answer || '',
      form: body.form || body.options || '',
      img: body.img || '',
      audio: letterAudio(body.audio),
      frame: body.frame || null
    };
  }

  function bySet(rows) {
    return (rows || []).slice().sort(function (a, b) {
      var aSet = Number(a.set_no) || Number(a.published && a.published.set) || 1;
      var bSet = Number(b.set_no) || Number(b.published && b.published.set) || 1;
      if (aSet !== bSet) return aSet - bSet;
      return Number(a.n) - Number(b.n);
    });
  }

  function apply(unit, mode, rows) {
    if (unit === 'mixed') return;
    var pack = window[packName(unit)];
    if (!pack || !rows || !rows.length) return;
    var ordered = bySet(rows);
    if (mode === 'fill') {
      pack.fillIn = [];
      pack.fillInHard = [];
      ordered.forEach(function (row) {
        var item = question(row);
        if (row.level_name === 'hard') pack.fillInHard.push(item);
        else pack.fillIn.push(item);
      });
      return;
    }
    var items = ordered.map(question);
    if (mode === 'letters') {
      pack.missingLetters = items;
      return;
    }
    items.forEach(function (item) { delete item.set; });
    if (mode === 'match') pack.matching = items;
    else if (mode === 'timed') pack.timed = items;
  }

  function currentPlace(unit) {
    var saved = window.RevisionPlace && window.RevisionPlace.read(window.localStorage);
    var query = '';
    try { query = new URLSearchParams(location.search).get('term') || ''; } catch (e) {}
    var term = query === 'first' || query === 'second' ? query : (saved && saved.term) || 'first';
    if ((query === 'first' || query === 'second') && saved && window.RevisionPlace) {
      window.RevisionPlace.write(window.localStorage, Object.assign({}, saved, { term: term, unit: unit }));
    }
    return {
      book: saved && saved.book || 'oxford',
      series: saved && saved.series || 'oxford',
      term: term,
      level: saved && saved.level || 'p6',
      unit: unit
    };
  }

  function ready(mode) {
    var cfg = window.SUPABASE_PUBLIC || {};
    var unit = 'unit1';
    try { unit = new URLSearchParams(location.search).get('unit') || 'unit1'; } catch (e) {}
    var here = currentPlace(unit);
    var elect = here.book === 'longman' && here.series === 'elect' && (here.level === 'p5' || here.level === 'p6');
    var p5 = here.level === 'p5' && (
      (here.book === 'oxford' && here.series === 'oxford')
      || (here.book === 'longman' && here.series === 'elect')
    );
    var hideBaked = elect || p5;
    var demo = false;
    try { demo = !!(window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active()); } catch (e) {}
    if (!cfg.url || !cfg.key || !window.supabase || !window.supabase.createClient) {
      if (hideBaked) clearElect(unit, mode);
      return Promise.resolve();
    }
    var opts = window.DemoAccount && window.DemoAccount.clientOptions
      ? window.DemoAccount.clientOptions()
      : { auth: { persistSession: false, autoRefreshToken: false } };
    var client = window.supabase.createClient(cfg.url, cfg.key, opts);
    var practiceTable = window.DemoAccount && window.DemoAccount.practiceTable ? window.DemoAccount.practiceTable() : 'practice_items_live';
    var itemsReady = client.from(practiceTable)
      .select('n,level_name,set_no,published')
      .eq('book', here.book).eq('series', here.series).eq('term', here.term).eq('level', here.level)
      .eq('unit_id', here.unit).eq('track', 'vocab').eq('mode', mode)
      .order('set_no', { ascending: true })
      .order('n', { ascending: true });
    var cardsReady = (mode === 'match' && publishedMemory(here))
      ? loadMatchCards(client, here)
      : Promise.resolve(null);
    return Promise.all([itemsReady, cardsReady]).then(function (pair) {
      var result = pair[0] || {};
      if (!result.error && result.data && result.data.length) apply(unit, mode, result.data);
      else if (hideBaked) clearElect(unit, mode);
      if (pair[1]) {
        useMatchCards(unit, pair[1], electMemory(here));
        return;
      }
      return paintPublishedMatch(unit, mode, here, client);
    }, function () {
      if (hideBaked) clearElect(unit, mode);
      return paintPublishedMatch(unit, mode, here, client);
    });
  }

  function clearElect(unit, mode) {
    var pack = window[packName(unit)];
    if (!pack) return;
    if (mode === 'fill') {
      pack.fillIn = [];
      pack.fillInHard = [];
    } else if (mode === 'letters') pack.missingLetters = [];
    else if (mode === 'match') pack.matching = [];
    else if (mode === 'timed') {
      pack.timed = [];
      pack.fillIn = [];
    }
  }

  return {
    ready: ready,
    audioSrc: letterAudio,
    oxfordMemory: oxfordMemory,
    electMemory: electMemory,
    publishedMemory: publishedMemory,
    cardImagePath: cardImagePath,
    joinCardImage: joinCardImage,
    findMatchCard: findMatchCard,
    paintMatchPictures: paintMatchPictures
  };
})();
