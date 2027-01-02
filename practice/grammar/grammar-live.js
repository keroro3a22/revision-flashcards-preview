/* Published grammar practice is the same list the studio edits.
   Oxford Book A keeps the questions written in the file when that list is empty.
   Oxford Book B and Elect do not fall back to those Oxford Book A questions. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GrammarLive = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  function extractSets(source) {
    var start = source.search(/(?:const|let|var)\s+set1Data\s*=/);
    var end = source.search(/(?:const|let|var)\s+SETS\s*=|function boot\(SETS\)/);
    if (start < 0 || end < 0 || end <= start) return [];
    var chunk = source.slice(start, end);
    return new Function(chunk + '\nreturn [set1Data, set2Data, set3Data, set4Data, set5Data];')();
  }

  function setMeta(set) {
    var meta = {};
    Object.keys(set || {}).forEach(function (key) {
      if (key === 'scenes' || key === 'bubbles' || key === 'items' || key === 'endQ') return;
      meta[key] = set[key];
    });
    return meta;
  }

  function promptOf(item) {
    if (!item) return '';
    if (Array.isArray(item.parts)) return item.parts.join('');
    if (Array.isArray(item.preview)) {
      return item.preview.map(function (part) { return part === 'REL' ? '____' : part; }).join('');
    }
    if (item.q) return item.q;
    if (item.full && item.answer && String(item.full).indexOf(item.answer) >= 0) {
      return String(item.full).replace(item.answer, '____');
    }
    if (item.a || item.b) return [item.a || '', item.b || ''].filter(Boolean).join('\n');
    return item.sentence || item.prompt || '';
  }

  function answerOf(item) {
    if (!item || item.answer == null) return '';
    return Array.isArray(item.answer) ? item.answer.join(' | ') : String(item.answer);
  }

  function optionsOf(item) {
    if (!item || item.options == null) return '';
    return Array.isArray(item.options) ? item.options.join(' | ') : String(item.options);
  }

  function flatten(sets) {
    var rows = [];
    (sets || []).forEach(function (set, setIndex) {
      var meta = setMeta(set);
      function push(item, bucket) {
        var body = {
          set: setIndex + 1,
          bucket: bucket,
          meta: meta,
          item: item,
          prompt: promptOf(item),
          answer: answerOf(item),
          explain: item.explain || '',
          options: optionsOf(item)
        };
        rows.push(body);
      }
      (set.scenes || []).forEach(function (item) { push(item, 'scenes'); });
      (set.bubbles || []).forEach(function (item) { push(item, 'bubbles'); });
      (set.items || []).forEach(function (item) { push(item, 'items'); });
      if (set.endQ) push(set.endQ, 'endQ');
    });
    return rows;
  }

  function rebuild(rows) {
    var sets = [];
    (rows || []).forEach(function (row) {
      var body = row && row.published ? row.published : row;
      if (!body || !body.item) return;
      var index = (Number(body.set) || 1) - 1;
      if (!sets[index]) {
        sets[index] = Object.assign({ scenes: [], bubbles: [], items: [] }, body.meta || {});
      }
      var set = sets[index];
      var item = body.item;
      if (item && body.options && (item.options == null || item.options === '' || (Array.isArray(item.options) && !item.options.length))) {
        var stored = Array.isArray(body.options)
          ? body.options
          : String(body.options).split(/\s*\|\s*/).map(function (part) { return part.trim(); }).filter(Boolean);
        if (stored.length) item = Object.assign({}, item, { options: stored });
      }
      if (body.bucket === 'endQ') set.endQ = item;
      else if (body.bucket === 'scenes') set.scenes.push(item);
      else if (body.bucket === 'bubbles') set.bubbles.push(item);
      else set.items.push(item);
    });
    return sets.filter(Boolean).map(function (set) {
      var out = Object.assign({}, set);
      if (!out.scenes.length) delete out.scenes;
      if (!out.bubbles.length) delete out.bubbles;
      if (!out.items.length) delete out.items;
      return rewriteSet(out);
    });
  }

  function officialArt(url) {
    if (!url) return url;
    var text = String(url);
    if (/^https?:\/\/(?:[^/?#]*\.)?supabase\.co(?::\d+)?(?:[/?#]|$)/i.test(text)) return text;
    var clean = text.split('#')[0].split('?')[0];
    var file = clean.split('/').pop();
    if (file === 'u1_s2_chat_hero.jpg') return 'illust/u1_08_walkathon.jpg';
    if (clean.indexOf('draft-20261113/') !== -1 || clean.indexOf('processed/') !== -1) {
      return 'illust/' + file;
    }
    if (/^(?:\.\/)?illust\//.test(clean) && !/^https?:\/\//i.test(text)) return text;
    var folder = 'practice/grammar/illust/';
    var nested = clean.indexOf(folder);
    if (nested !== -1) return 'illust/' + clean.slice(nested + folder.length);
    var bookB = clean.indexOf('draft-6b-20261123/');
    if (bookB !== -1) return 'illust/' + clean.slice(bookB);
    if (/^https?:\/\//i.test(text)) return 'illust/' + file;
    return text;
  }

  function rewriteItem(item) {
    if (!item || typeof item !== 'object') return item;
    var next = Object.assign({}, item);
    if (next.img) next.img = officialArt(next.img);
    return next;
  }

  function setPicture(set) {
    var buckets = ['bubbles', 'scenes', 'items'];
    var i;
    var j;
    var list;
    var item;
    for (i = 0; i < buckets.length; i++) {
      list = set[buckets[i]];
      if (!Array.isArray(list)) continue;
      for (j = 0; j < list.length; j++) {
        item = list[j];
        if (item && item.img) return item;
      }
    }
    if (set.endQ && set.endQ.img) return set.endQ;
    return null;
  }

  function rewriteSet(set) {
    var out = Object.assign({}, set);
    var picture;
    delete out.art_hint;
    if (out.hero) out.hero = officialArt(out.hero);
    ['scenes', 'bubbles', 'items'].forEach(function (key) {
      if (Array.isArray(out[key])) out[key] = out[key].map(rewriteItem);
    });
    if (out.endQ) out.endQ = rewriteItem(out.endQ);
    if (!out.hero && Array.isArray(out.bubbles) && out.bubbles.length) {
      picture = setPicture(out);
      if (picture) {
        out.hero = picture.img;
        if (out.frame == null && picture.frame) out.frame = picture.frame;
      }
    }
    return out;
  }

  function load(opts) {
    var cfg = root.SUPABASE_PUBLIC || {};
    var mode = opts && opts.mode;
    var unit = mode === 'boss' ? 'mixed' : ((opts && opts.unit) || 'unit1');
    if (!mode || !cfg.url || !cfg.key || !root.supabase || !root.supabase.createClient) {
      return Promise.resolve(null);
    }
    var saved = root.RevisionPlace && root.RevisionPlace.read(root.localStorage);
    var queryTerm = '';
    try { queryTerm = new URLSearchParams(root.location.search).get('term') || ''; } catch (e) {}
    var here = {
      book: saved && saved.book || 'oxford',
      series: saved && saved.series || 'oxford',
      term: queryTerm === 'first' || queryTerm === 'second' ? queryTerm : (saved && saved.term || 'first'),
      level: saved && saved.level || 'p6'
    };
    var opts = root.DemoAccount && root.DemoAccount.clientOptions
      ? root.DemoAccount.clientOptions()
      : { auth: { persistSession: false, autoRefreshToken: false } };
    var client = root.supabase.createClient(cfg.url, cfg.key, opts);
    var practiceTable = root.DemoAccount && root.DemoAccount.practiceTable ? root.DemoAccount.practiceTable() : 'practice_items_live';
    return client.from(practiceTable)
      .select('n,published')
      .eq('book', here.book).eq('series', here.series).eq('term', here.term).eq('level', here.level)
      .eq('unit_id', unit).eq('track', 'grammar').eq('mode', mode)
      .order('n', { ascending: true })
      .then(function (result) {
        if (result.error || !result.data || !result.data.length) return null;
        var data = result.data.slice().sort(function (a, b) {
          var aSet = Number(a.published && a.published.set) || 1;
          var bSet = Number(b.published && b.published.set) || 1;
          if (aSet !== bSet) return aSet - bSet;
          return Number(a.n) - Number(b.n);
        });
        return rebuild(data);
      }, function () { return null; });
  }

  function savedPlace() {
    return root.RevisionPlace && root.RevisionPlace.read(root.localStorage);
  }

  function electBook() {
    var saved = savedPlace();
    return !!(saved && saved.book === 'longman' && saved.series === 'elect' && (saved.level === 'p5' || saved.level === 'p6'));
  }

  function oxfordBookB() {
    var saved = savedPlace();
    return !!(saved && saved.book === 'oxford' && saved.series === 'oxford' && saved.level === 'p6' && saved.term === 'second');
  }

  function oxfordP5() {
    var saved = savedPlace();
    return !!(saved && saved.book === 'oxford' && saved.series === 'oxford' && saved.level === 'p5');
  }

  function preloadPicture(href) {
    var src = String(href || '').trim();
    if (!src || !root.document || !root.document.head || !root.document.createElement) return;
    var links = root.document.querySelectorAll ? root.document.querySelectorAll('link[data-practice-photo]') : [];
    var i;
    for (i = 0; i < links.length; i++) {
      if (links[i].getAttribute('href') === src) return;
    }
    var preload = root.document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'image';
    preload.href = src;
    preload.setAttribute('fetchpriority', 'high');
    preload.setAttribute('data-practice-photo', src);
    root.document.head.appendChild(preload);
  }

  function standInArt(url) {
    var text = String(url || '');
    var file = text.split('?')[0].split('/').pop();
    if (/^thumb_\d+/i.test(file)) return true;
    if (/^u\d+[_-]/i.test(file) && text.indexOf('oxford-6a-') === -1 && text.indexOf('oxford-6b') === -1) return true;
    return false;
  }

  function clearStandInItem(item) {
    if (!item || typeof item !== 'object') return item;
    var next = Object.assign({}, item);
    if (standInArt(next.img)) next.img = '';
    return next;
  }

  function withoutStandIns(sets) {
    return (sets || []).map(function (set) {
      if (!set || typeof set !== 'object') return set;
      var out = Object.assign({}, set);
      if (standInArt(out.hero)) out.hero = '';
      ['scenes', 'bubbles', 'items'].forEach(function (key) {
        if (Array.isArray(out[key])) out[key] = out[key].map(clearStandInItem);
      });
      if (out.endQ) out.endQ = clearStandInItem(out.endQ);
      return out;
    });
  }

  function start(sets, baked, boot) {
    if (sets && sets.length) {
      boot(withoutStandIns(sets));
      return;
    }
    var demo = false;
    try { demo = !!(root.DemoAccount && root.DemoAccount.active && root.DemoAccount.active()); } catch (e) {}
    if (electBook() || oxfordBookB() || oxfordP5() || demo) {
      if (root.document) {
        var game = root.document.getElementById('game');
        if (game) game.hidden = true;
        var sub = root.document.getElementById('story-sub') || root.document.querySelector('.sub');
        if (sub) sub.textContent = 'No practice for this unit yet.';
        var art = root.document.getElementById('art');
        if (art) art.removeAttribute('src');
        var hero = root.document.getElementById('chat-hero');
        if (hero) hero.removeAttribute('src');
      }
      return;
    }
    boot(withoutStandIns(baked));
  }

  return {
    extractSets: extractSets,
    flatten: flatten,
    rebuild: rebuild,
    load: load,
    officialArt: officialArt,
    preloadPicture: preloadPicture,
    start: start
  };
});
