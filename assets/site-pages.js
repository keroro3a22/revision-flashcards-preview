/* Unit titles, door pictures, and the Get started lines.
   An empty saved field keeps the default. Students read site_pages_live. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SitePages = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  var DOORS = [
    { id: 'revision-vocab', group: 'revision', groupLabel: 'Revision card', label: 'Vocab', note: 'Review the words in this unit.', photo: 'first', track: 'vocab', source: 'lesson' },
    { id: 'revision-grammar', group: 'revision', groupLabel: 'Revision card', label: 'Grammar', note: 'Review the grammar in this unit.', photo: 'first', track: 'grammar', source: 'lesson' },
    { id: 'practice-vocab', group: 'practice', groupLabel: 'Practice', label: 'Vocab', note: 'Try the word quizzes.', photo: 'second', track: 'vocab', source: 'practice' },
    { id: 'practice-grammar', group: 'practice', groupLabel: 'Practice', label: 'Grammar', note: 'Practise the grammar in games.', photo: 'second', track: 'grammar', source: 'practice' }
  ];
  var HOME = [
    { id: 'hero', label: 'Play and Learn Club', note: 'Flashcards, games, quizzes', image: '' },
    { id: 'hear', label: 'Hear it', note: 'Tap Play on a card. Practise the word aloud with the syllable breaks.', image: 'homepage-new/hear-it.jpg' },
    { id: 'see', label: 'See it', note: 'Look at the picture for the word. Tap it to enlarge and notice the scene.', image: 'homepage-new/see-it.jpg' },
    { id: 'read', label: 'Read it', note: 'Read a textbook sentence and a Form 1 sentence. Traditional Chinese is under each one.', image: 'homepage-new/read-it.jpg' }
  ];
  var PACKS_LABEL = 'The packs';
  var PACKS_NOTE = 'Swipe left or right. Pick a pack to open.';
  var BOOK_A_TITLES = {
    unit1: 'For a good cause',
    unit2: 'Lend a helping hand',
    unit3: 'Junior Super Chef',
    unit4: 'Film magic',
    unit5: 'The Land of Kangaroos',
    unit6: 'International Week'
  };
  var BOOK_A_PACKS = {
    unit1: 'Charity verbs. adopt a pet, donate money, walkathon.',
    unit2: 'Natural disasters and how we help. drought, flood, rescue.',
    unit3: 'Kitchen verbs. beat, grate, simmer, and more for cooking class.',
    unit4: 'Genres and cinema words. action film, comedy, fantasy, musical.',
    unit5: 'Travelling activities. snowboarding, a kangaroo, a cruise, and more.',
    unit6: 'Countries and culture. China, a kimono, a carnival, and more.'
  };
  var BOOK_A_IMAGES = {
    unit1: {
      'revision-vocab': 'covers/unit1.jpg',
      'revision-grammar': 'practice/grammar/illust/u1_09_fair.jpg',
      'practice-vocab': 'unit1/thumb_08.jpg',
      'practice-grammar': 'practice/grammar/illust/u1_09_fair.jpg'
    },
    unit2: {
      'revision-vocab': 'covers/unit2.jpg',
      'revision-grammar': 'practice/grammar/illust/u2_06_typhoon.jpg',
      'practice-vocab': 'unit2/thumb_09.jpg',
      'practice-grammar': 'practice/grammar/illust/u2_06_typhoon.jpg'
    },
    unit3: {
      'revision-vocab': 'covers/unit3.jpg',
      'revision-grammar': 'unit3/thumb_06.jpg',
      'practice-vocab': 'unit3/thumb_04.jpg',
      'practice-grammar': 'unit3/thumb_06.jpg'
    },
    unit4: {
      'revision-vocab': 'covers/unit4.jpg',
      'revision-grammar': 'practice/grammar/illust/u4_sparkly_finale.jpg',
      'practice-vocab': 'unit4/thumb_10.jpg',
      'practice-grammar': 'practice/grammar/illust/u4_sparkly_finale.jpg'
    },
    unit5: {
      'revision-vocab': 'covers/unit5.jpg',
      'revision-grammar': 'unit5/thumb_17.png',
      'practice-vocab': 'unit5/thumb_09.png',
      'practice-grammar': 'unit5/thumb_17.png'
    },
    unit6: {
      'revision-vocab': 'covers/unit6.jpg',
      'revision-grammar': 'unit6/thumb_20.png',
      'practice-vocab': 'unit6/thumb_10.png',
      'practice-grammar': 'unit6/thumb_20.png'
    }
  };
  var request = 0;

  function bookA(place) {
    return !!place && place.book === 'oxford' && place.series === 'oxford' && place.level === 'p6' && place.term === 'first';
  }

  function bookB(place) {
    return !!place && place.book === 'oxford' && place.series === 'oxford' && place.level === 'p6' && place.term === 'second';
  }

  function demoOpen() {
    try { return !!(root.DemoAccount && root.DemoAccount.active && root.DemoAccount.active()); } catch (e) { return false; }
  }

  function practiceMayOpen(place) {
    if (!place) return false;
    if (demoOpen()) return true;
    if (place.book === 'longman' && place.series === 'elect' && (place.level === 'p5' || place.level === 'p6')) return true;
    return place.book === 'oxford' && place.series === 'oxford' && (place.level === 'p5' || place.level === 'p6');
  }

  function demoUnitOpen(unitId) {
    if (!demoOpen()) return true;
    try {
      if (root.DemoAccount && root.DemoAccount.unitOpen) return root.DemoAccount.unitOpen(unitId);
    } catch (e) {}
    return !unitId || unitId === 'boss' || /^unit[1-6]$/.test(unitId);
  }

  function bookBThumb(unitId, slot) {
    var n = String(unitId || '').replace(/^unit/, '');
    var grammar = slot === 'revision-grammar' || slot === 'practice-grammar';
    var track = grammar ? 'grammar' : 'vocab';
    var card = slot === 'practice-vocab' ? '02' : '01';
    var v2 = grammar && (n === '4' || n === '6');
    return 'oxford-6b/u' + n + '-' + track + '-' + card + '-1x1' + (v2 ? '-v2' : '') + '.png';
  }

  function text(value) {
    return String(value || '').trim();
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function imageSrc(unitId, image) {
    var value = text(image);
    if (!value) return '';
    if (/^https?:\/\//i.test(value) || value.indexOf('/') >= 0) return value;
    return (unitId ? unitId + '/' : '') + value.replace(/^\.\//, '');
  }

  function bySlot(pages, unitId) {
    var out = {};
    (pages || []).forEach(function (row) {
      if (row.unit_id === unitId) out[row.slot] = row;
    });
    return out;
  }

  function lessonRows(lessons, unitId, track) {
    return (lessons || []).filter(function (row) {
      return row.unit_id === unitId && row.track === track;
    }).sort(function (a, b) { return Number(a.n) - Number(b.n); });
  }

  function cardsFor(lessons, unitId, track) {
    return lessonRows(lessons, unitId, track).filter(function (row) { return text(row.img); });
  }

  function countOf(rows, unitId, track) {
    return (rows || []).filter(function (row) {
      return row.unit_id === unitId && row.track === track;
    }).length;
  }

  function cardPhoto(cards, which) {
    if (!cards.length) return '';
    if (which === 'second') return cards[1] ? cards[1].img : cards[0].img;
    return cards[0].img;
  }

  function packUnitId(slot) {
    var match = /^pack-(unit[1-6])$/.exec(slot || '');
    return match ? match[1] : '';
  }

  function homePackCover(place, unitId) {
    if (!place || place.book !== 'oxford' || place.series !== 'oxford' || place.level !== 'p6') return '';
    var which = place.term === 'second' ? 'oxford-6b' : 'oxford-6a';
    var n = String(unitId || '').replace(/^unit/, '');
    if (!/^[1-6]$/.test(n)) return '';
    return 'covers/p6-home/' + which + '-home-pack-unit' + n + '.png';
  }

  function packCard(place, unit, catalog) {
    var pages = catalog && catalog.pages || [];
    var lessons = catalog && catalog.lessons || [];
    var row = bySlot(pages, 'home')['pack-' + unit.id];
    var n = String(unit.id).replace(/^unit/, '');
    var heading = 'Unit ' + n + (unit.title ? ' · ' + unit.title : '');
    var cover = (unit.items || []).filter(function (item) { return item.id === 'revision-vocab'; })[0];
    var auto = homePackCover(place, unit.id) || coverSrc(place, unit.id, (cover && cover.image) || imageSrc(unit.id, cardPhoto(cardsFor(lessons, unit.id, 'vocab'), 'first')));
    var own = savedValue(row, 'image');
    var label = chosen(row, 'label', heading);
    if (demoOpen() && unit.id === 'unit1' && label.indexOf('(demo)') === -1) label += ' (demo)';
    return {
      label: label,
      note: chosen(row, 'note', unit.packNote || ''),
      image: own ? imageSrc('', own) : auto,
      frame: liveFrame(rowFrame(row))
    };
  }

  function packsIntro(pages) {
    var row = bySlot(pages, 'home').packs;
    return {
      label: chosen(row, 'label', PACKS_LABEL),
      note: chosen(row, 'note', PACKS_NOTE)
    };
  }

  function defaults(place, unitId, slot, lessons, pages) {
    if (unitId === 'home') {
      if (slot === 'packs') return { label: PACKS_LABEL, note: PACKS_NOTE, image: '' };
      var packId = packUnitId(slot);
      if (packId) {
        var unitPages = (pages || []).filter(function (row) { return row.unit_id !== 'home'; });
        var unit = resolveUnit(place, packId, unitPages, lessons || [], []);
        var card = packCard(place, unit, { pages: [], lessons: lessons || [] });
        return { label: card.label, note: card.note, image: card.image };
      }
      var home = HOME.filter(function (item) { return item.id === slot; })[0] || { label: '', note: '', image: '' };
      return { label: home.label, note: home.note, image: home.image };
    }
    if (slot === 'title') {
      return {
        label: bookA(place) ? (BOOK_A_TITLES[unitId] || '') : '',
        note: bookA(place) ? (BOOK_A_PACKS[unitId] || '') : '',
        image: ''
      };
    }
    var door = DOORS.filter(function (item) { return item.id === slot; })[0];
    if (!door) return { label: '', note: '', image: '' };
    var cards = cardsFor(lessons, unitId, door.track);
    var photo = cardPhoto(cards, door.photo);
    return { label: door.label, note: door.note, image: photo };
  }

  function savedValue(row, key) {
    return row ? text(row[key]) : '';
  }

  function chosen(row, key, fallback) {
    var value = savedValue(row, key);
    return value || fallback;
  }

  function photoRatio(slot) {
    if (slot === 'title' || slot === 'hero' || packUnitId(slot)) return 1;
    return 4 / 3;
  }

  function rowFrame(row) {
    if (!row) return null;
    if (row.frame) return row.frame;
    if (row.image_frame) return row.image_frame;
    return null;
  }

  function fileKey(value) {
    var raw = text(value).split('?')[0].split('#')[0];
    var storage = raw.match(/\/storage\/v1\/object\/(?:public|sign)\/(.+)$/);
    if (storage) return storage[1];
    var tail = raw.match(/(?:^|\/)((?:covers|oxford-6b|practice|unit\d+)\/.+)$/);
    if (tail) return tail[1];
    return raw;
  }

  function liveFrame(frame) {
    if (!frame) return null;
    var x = Number(frame.x);
    var y = Number(frame.y);
    var z = Number(frame.z);
    var bg = String(frame.bg || '#ffffff').toLowerCase();
    if (x === 50 && y === 50 && z === 1 && bg === '#ffffff') return null;
    return frame;
  }

  function keptPhoto(shown, fallback, picked, frame) {
    var photo = text(shown);
    var base = text(fallback);
    var same = !!photo && fileKey(photo) === fileKey(base);
    var file = same ? base : photo;
    if (liveFrame(frame)) return file || base;
    if (!same && photo) return photo;
    return '';
  }

  function hrefFor(place, unitId, doorId) {
    var term = 'term=' + encodeURIComponent(place.term || 'first');
    if (doorId === 'revision-vocab') return unitId + '/?' + term;
    if (doorId === 'revision-grammar') return unitId + '/grammar/?' + term;
    if (doorId === 'practice-vocab') return 'practice/?unit=' + encodeURIComponent(unitId) + '&' + term;
    return 'practice/grammar/' + unitId + '-hub/?' + term;
  }

  function resolveUnit(place, unitId, pages, lessons, practices, practicesPending) {
    var saved = bySlot(pages, unitId);
    var titleRow = saved.title;
    var title = chosen(titleRow, 'label', defaults(place, unitId, 'title', lessons).label);
    var packNote = chosen(titleRow, 'note', defaults(place, unitId, 'title', lessons).note);
    var items = DOORS.map(function (door) {
      var row = saved[door.id];
      var base = defaults(place, unitId, door.id, lessons);
      var count = door.source === 'lesson' ? lessonRows(lessons, unitId, door.track).length : countOf(practices, unitId, door.track);
      var ready = count > 0;
      if (practicesPending && door.source === 'practice' && practiceMayOpen(place) && /^unit[1-6]$/.test(unitId)) ready = true;
      if (door.id === 'practice-grammar' && !/^unit[1-6]$/.test(unitId)) ready = false;
      if (bookB(place) && door.group === 'revision') ready = true;
      if (demoOpen()) ready = demoUnitOpen(unitId);
      var ownImage = savedValue(row, 'image');
      var image = imageSrc(unitId, ownImage || (ready ? base.image : ''));
      return {
        id: door.id,
        group: door.group,
        label: chosen(row, 'label', base.label),
        note: ready ? chosen(row, 'note', base.note) : 'Coming soon',
        image: ready ? image : '',
        frame: ready ? liveFrame(rowFrame(row)) : null,
        href: ready ? hrefFor(place, unitId, door.id) : '',
        ready: ready
      };
    });
    return {
      id: unitId,
      title: title,
      packNote: packNote,
      words: lessonRows(lessons, unitId, 'vocab').length,
      listed: !!(title || items.some(function (item) { return item.ready; })),
      items: items
    };
  }

  function groupsFor(place, unitId, catalog) {
    var unit = resolveUnit(place, unitId, catalog.pages, catalog.lessons, catalog.practices, catalog && catalog.practicesPending);
    var groups = [];
    ['revision', 'practice'].forEach(function (id) {
      var door = DOORS.filter(function (item) { return item.group === id; })[0];
      groups.push({
        id: id,
        label: door.groupLabel,
        items: unit.items.filter(function (item) { return item.group === id; })
      });
    });
    return { title: unit.title, groups: groups, unit: unit };
  }

  function packsFor(place, unitIds, catalog) {
    return (unitIds || []).map(function (unitId) {
      return resolveUnit(place, unitId, catalog.pages, catalog.lessons, catalog.practices, catalog && catalog.practicesPending);
    }).filter(function (unit) { return unit.listed; });
  }

  function homeCopy(place, pages) {
    var saved = bySlot(pages, 'home');
    var out = {};
    HOME.forEach(function (item) {
      var row = saved[item.id];
      out[item.id] = {
        label: chosen(row, 'label', item.label),
        note: chosen(row, 'note', item.note),
        image: imageSrc('', chosen(row, 'image', item.image)),
        frame: liveFrame(rowFrame(row))
      };
    });
    return out;
  }

  function slotsFor(unitId, place) {
    if (unitId === 'home') {
      var packs = unitIds(place).map(function (id) {
        return { id: 'pack-' + id, name: 'Pack · Unit ' + String(id).replace(/^unit/, '') };
      });
      return [
        { id: 'hero', name: 'Get started' },
        { id: 'packs', name: 'The packs', photo: false }
      ].concat(packs).concat([
        { id: 'hear', name: 'Hear it' },
        { id: 'see', name: 'See it' },
        { id: 'read', name: 'Read it' }
      ]);
    }
    return [{ id: 'title', name: 'Unit title' }].concat(DOORS.map(function (door) {
      return { id: door.id, name: door.groupLabel + ' · ' + door.label };
    }));
  }

  function client() {
    var cfg = root && root.SUPABASE_PUBLIC;
    if (!cfg || !cfg.url || !cfg.key || !root.supabase || !root.supabase.createClient) return null;
    var opts = root.DemoAccount && root.DemoAccount.clientOptions
      ? root.DemoAccount.clientOptions()
      : { auth: { persistSession: false, autoRefreshToken: false } };
    return root.supabase.createClient(cfg.url, cfg.key, opts);
  }

  /* One response holds at most 1000 rows. Keep reading this book until every
     published practice row is in hand, so a later unit is not treated as empty. */
  var CATALOG_PAGE = 1000;

  function forPlace(query, place) {
    return query.eq('book', place.book).eq('series', place.series).eq('term', place.term).eq('level', place.level);
  }

  function pastLastPage(result) {
    if (!result) return false;
    if (result.status === 416) return true;
    var error = result.error;
    return !!(error && (error.code === 'PGRST103' || /range not satisfiable/i.test(String(error.message || ''))));
  }

  function readEveryRow(openPage) {
    var rows = [];
    var total = null;
    function step(from, pages) {
      if (pages >= 200) return Promise.resolve({ error: { message: 'catalog page limit' }, data: [] });
      return Promise.resolve(openPage(from, from + CATALOG_PAGE - 1)).then(function (result) {
        if (!result || result.error) {
          if (from > 0 && pastLastPage(result)) return { data: rows };
          return { error: (result && result.error) || { message: 'catalog' }, data: [] };
        }
        var batch = result.data || [];
        if (typeof result.count === 'number' && result.count >= 0) total = result.count;
        rows = rows.concat(batch);
        if (total !== null && rows.length >= total) return { data: rows };
        if (!batch.length || batch.length < CATALOG_PAGE) return { data: rows };
        return step(from + batch.length, pages + 1);
      });
    }
    return step(0, 0);
  }

  function loadPagesAndLessons(db, place) {
    var pagesTable = root.DemoAccount && root.DemoAccount.pagesTable ? root.DemoAccount.pagesTable() : 'site_pages_live';
    var cardsTable = root.DemoAccount && root.DemoAccount.cardsTable ? root.DemoAccount.cardsTable() : 'lesson_cards_live';
    var pages = forPlace(db.from(pagesTable).select('unit_id,slot,label,note,image,frame'), place);
    var lessons = forPlace(db.from(cardsTable).select('unit_id,track,n,img'), place).limit(2000);
    return Promise.all([pages, lessons]).then(function (results) {
      return {
        pages: results[0].error ? [] : (results[0].data || []),
        lessons: results[1].error ? [] : (results[1].data || [])
      };
    });
  }

  function loadPractices(db, place) {
    return readEveryRow(function (from, to) {
      var practiceTable = root.DemoAccount && root.DemoAccount.practiceTable ? root.DemoAccount.practiceTable() : 'practice_items_live';
      return forPlace(db.from(practiceTable).select('unit_id,track', { count: 'exact' }), place)
        .order('unit_id', { ascending: true })
        .order('track', { ascending: true })
        .order('mode', { ascending: true })
        .order('level_name', { ascending: true })
        .order('set_no', { ascending: true })
        .order('n', { ascending: true })
        .range(from, to);
    });
  }

  function loadCatalog(db, place) {
    return Promise.all([loadPagesAndLessons(db, place), loadPractices(db, place)]).then(function (results) {
      if (results[1].error) {
        return Promise.reject(results[1].error);
      }
      return {
        pages: results[0].pages,
        lessons: results[0].lessons,
        practices: results[1].data || []
      };
    });
  }

  function unitIds(place) {
    var api = root && root.RevisionPlace;
    if (api && api.unitsFor) {
      return api.unitsFor(place.book, place.level, place.series, place.term).map(function (unit) { return unit.id; });
    }
    return ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'];
  }

  function pageRoot() {
    if (!root.document) return '';
    var scripts = root.document.getElementsByTagName('script');
    var i;
    for (i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('assets/site-pages.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  function coverSrc(place, unitId, src) {
    var value = text(src);
    if (bookB(place)) {
      var draft = value.match(/\/drafts\/oxford-6b\/([^/?#]+)/i);
      if (draft) value = 'oxford-6b/' + draft[1];
      else if (!value || /^unit\d+\//.test(value)) value = '';
    }
    if (value.indexOf('oxford-6b/') === 0) return pageRoot() + value;
    return value;
  }

  function paintHome(place, catalog) {
    if (!root.document) return;
    var hero = root.document.getElementById('hero-title');
    var support = root.document.querySelector('.hero-support');
    var how = root.document.querySelector('#how .how-grid');
    var track = root.document.getElementById('pack-index');
    if (!hero && !track) return;
    var copy = homeCopy(place, catalog.pages);
    var centerName = '';
    try { centerName = root.document.documentElement.getAttribute('data-center') || ''; } catch (e) {}
    if (hero) {
      if (centerName) {
        var centerLogo = '';
        var displayName = centerName;
        try {
          if (root.DemoAccount && root.DemoAccount.centerName) displayName = root.DemoAccount.centerName() || displayName;
          if (root.DemoAccount && root.DemoAccount.centerLogo) centerLogo = root.DemoAccount.centerLogo() || '';
        } catch (eLogo) {}
        if (!centerLogo) {
          var paid = false;
          try { paid = !!(root.DemoAccount && root.DemoAccount.paidCenter && root.DemoAccount.paidCenter()); } catch (ePaid) {}
          if (!paid) centerLogo = pageRoot() + 'assets/abc-tutoring-logo.png?v=2';
        }
        hero.setAttribute('data-center-hero', 'yes');
        hero.replaceChildren();
        if (centerLogo) {
          var mark = root.document.createElement('img');
          mark.className = 'hero-center-logo';
          mark.src = centerLogo;
          mark.alt = displayName;
          mark.width = 725;
          mark.height = 480;
          hero.appendChild(mark);
        } else {
          hero.textContent = displayName;
        }
      } else {
        hero.textContent = copy.hero.label;
      }
    }
    if (support) support.textContent = copy.hero.note;
    if (how) {
      ['hear', 'see', 'read'].forEach(function (id, index) {
        var card = how.querySelectorAll('.how-card')[index];
        if (!card) return;
        var img = card.querySelector('img');
        var name = card.querySelector('h3');
        var line = card.querySelector('p');
        if (img) usePhoto(img, copy[id].image, copy[id].frame, photoRatio(id));
        if (name) name.textContent = copy[id].label;
        if (line) line.textContent = copy[id].note;
      });
    }
    var intro = packsIntro(catalog.pages);
    var packsTitle = root.document.getElementById('packs-title');
    var packsNote = root.document.querySelector('#packs .sheet-note');
    if (packsTitle) packsTitle.textContent = intro.label;
    if (packsNote) packsNote.textContent = intro.note;
    if (!track) return;
    var tones = ['coral', 'green', 'sky', 'sunny', 'coral', 'pink'];
    var packs = packsFor(place, unitIds(place), catalog);
    track.replaceChildren();
    packs.forEach(function (unit, index) {
      var n = String(unit.id).replace(/^unit/, '');
      var article = root.document.createElement('article');
      article.className = 'pack-card tone-' + tones[index % tones.length];
      article.setAttribute('aria-roledescription', 'slide');
      var shown = packCard(place, unit, catalog);
      var firstPack = index === 0;
      article.innerHTML = '<div class="pack-cover">' + (shown.image ? '<img src="' + escapeHtml(shown.image) + '" alt="" width="640" height="480" loading="' + (firstPack ? 'eager' : 'lazy') + '" decoding="' + (firstPack ? 'auto' : 'async') + '"' + (firstPack ? ' fetchpriority="high"' : '') + ' />' : '') + '</div>'
        + '<div class="pack-body"><h3>' + escapeHtml(shown.label) + '</h3>'
        + (shown.note ? '<p>' + escapeHtml(shown.note) + '</p>' : '')
        + '<p class="pack-tags"><span class="tag">Unit ' + n + '</span>'
        + (unit.words ? '<span class="tag nums">' + unit.words + ' words</span>' : '')
        + '</p><button type="button" class="btn btn-primary pack-open" data-unit="' + escapeHtml(unit.id) + '">Open Unit ' + n + '</button></div>';
      var img = article.querySelector && article.querySelector('img');
      if (img && shown.frame) usePhoto(img, shown.image, shown.frame, photoRatio('pack-' + unit.id));
      track.appendChild(article);
    });
    var status = root.document.getElementById('pack-status');
    if (status) status.textContent = packs.length ? '1 of ' + packs.length : '';
    if (root.refreshPackCarousel) root.refreshPackCarousel();
  }

  function whenReady(done, fail) {
    var tries = 0;
    function tick() {
      var db = client();
      if (db) { done(db); return; }
      tries += 1;
      if (tries < 40) setTimeout(tick, 100);
      else if (fail) fail();
    }
    tick();
  }

  function markPagesReady() {
    if (root.document && root.document.documentElement) {
      root.document.documentElement.setAttribute('data-pages', 'ready');
    }
  }

  function usePhoto(img, src, frame, ratio) {
    if (!img || !src) return;
    if (img.getAttribute('src') !== src) img.src = src;
    if (frame && root.ImgFrame) root.ImgFrame.apply(img, frame, ratio);
  }

  function sameDoorPaint(before, after) {
    return JSON.stringify(before || null) === JSON.stringify(after || null);
  }

  function mount(place) {
    if (!place || place.unit === 'game' || place.unit === 'boss' || place.unit === 'resources') return;
    var token = ++request;
    var painted = false;
    var picturesShown = false;
    var shownDoors = null;
    function revealDefaults() {
      if (painted || token !== request) return;
      painted = true;
      markPagesReady();
      if (root.RevisionPlacePaint && place.unit && place.unit !== 'home') root.RevisionPlacePaint(place, { groups: (root.RevisionPlace.entriesFor(place) || []).map(function (group) {
        return {
          id: group.id,
          label: group.label,
          items: (group.items || []).map(function (item) {
            return Object.assign({}, item, { image: '' });
          })
        };
      }), title: '' });
    }
    function paintDoors(catalog) {
      if (!(root.RevisionPlacePaint && place.unit && place.unit !== 'home')) return;
      var next = groupsFor(place, place.unit, catalog);
      if (shownDoors && sameDoorPaint(shownDoors, next)) return;
      shownDoors = next;
      root.RevisionPlacePaint(place, next);
    }
    whenReady(function (db) {
      var doorLoad = loadPagesAndLessons(db, place);
      var practiceLoad = loadPractices(db, place);
      doorLoad.then(function (partial) {
        if (token !== request) return;
        picturesShown = true;
        painted = true;
        var catalog = {
          pages: partial.pages,
          lessons: partial.lessons,
          practices: [],
          practicesPending: true
        };
        paintDoors(catalog);
        paintHome(place, catalog);
        markPagesReady();
      }).catch(function () {});
      Promise.all([doorLoad, practiceLoad]).then(function (results) {
        if (token !== request) return;
        if (results[1].error) return Promise.reject(results[1].error);
        painted = true;
        picturesShown = true;
        var catalog = {
          pages: results[0].pages,
          lessons: results[0].lessons,
          practices: results[1].data || []
        };
        paintDoors(catalog);
        paintHome(place, catalog);
        markPagesReady();
      }).catch(function () {
        if (!picturesShown) revealDefaults();
      });
    }, revealDefaults);
  }

  function placeFrom(body) {
    var saved = root.RevisionPlace && root.RevisionPlace.read(root.localStorage);
    var params;
    try { params = new URLSearchParams(root.location.search); } catch (e) { params = new URLSearchParams(); }
    var query = params.get('term') || '';
    var liveSaved = saved && (
      (saved.book === 'oxford' && saved.series === 'oxford' && (saved.level === 'p5' || saved.level === 'p6'))
      || (saved.book === 'longman' && saved.series === 'elect' && (saved.level === 'p5' || saved.level === 'p6'))
    );
    var book = liveSaved ? saved.book : (body && body.getAttribute('data-book') || (saved && saved.book) || 'oxford');
    var series = liveSaved ? saved.series : (body && body.getAttribute('data-series') || (saved && saved.series) || 'oxford');
    var level = liveSaved ? saved.level : (body && body.getAttribute('data-level') || (saved && saved.level) || 'p6');
    var unit = body && body.getAttribute('data-unit') || '';
    var queryUnit = params.get('unit') || '';
    if (!unit && /^unit\d+$/.test(queryUnit)) unit = queryUnit;
    if (!unit) {
      var named = String(root.location.pathname || '').match(/unit(\d+)/);
      unit = named ? 'unit' + named[1] : (saved && saved.unit) || 'unit1';
    }
    var term = query === 'first' || query === 'second' ? query : (saved && saved.term) || (body && body.getAttribute('data-term')) || 'first';
    return { book: book, series: series, term: term, level: level, unit: unit };
  }

  function applyHeading(place, title, track) {
    if (!root.document) return;
    if (!title && (!place || place.term === 'first')) return;
    var n = String(place.unit || '').replace(/^unit/, '');
    var text = title ? 'Unit ' + n + ' ' + title : 'Unit ' + n;
    if (demoOpen() && place && place.unit === 'unit1' && text.indexOf('(demo)') === -1) text += ' (demo)';
    var lesson = root.document.querySelector('.unit-header h1');
    if (lesson) {
      lesson.textContent = track === 'grammar' ? text + ' · Grammar' : text;
      root.document.title = lesson.textContent;
    }
    var sub = root.document.getElementById('unit-sub');
    if (sub) {
      var subText = 'Unit ' + n + ' · ' + title;
      if (demoOpen() && place && place.unit === 'unit1' && subText.indexOf('(demo)') === -1) subText += ' (demo)';
      sub.textContent = subText;
    }
    var practice = root.document.querySelector('.prac-header h1');
    var practicePath = String(root.location.pathname || '').replace(/\/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '');
    if (practice && /grammar\/unit\d+-hub$/.test(practicePath)) {
      var practiceTitle = 'Unit ' + n + ' · ' + title;
      if (demoOpen() && place && place.unit === 'unit1' && practiceTitle.indexOf('(demo)') === -1) practiceTitle += ' (demo)';
      practice.textContent = practiceTitle;
    }
  }

  function mountHeading() {
    if (!root.document) return;
    var body = root.document.body;
    var lesson = root.document.querySelector('.unit-header h1');
    var practice = root.document.querySelector('.prac-header h1');
    var sub = root.document.getElementById('unit-sub');
    if (!lesson && !practice && !sub) return;
    if (lesson) return;
    var place = placeFrom(body);
    whenReady(function (db) {
    db.from(root.DemoAccount && root.DemoAccount.pagesTable ? root.DemoAccount.pagesTable() : 'site_pages_live').select('label')
      .eq('book', place.book).eq('series', place.series).eq('term', place.term).eq('level', place.level)
      .eq('unit_id', place.unit).eq('slot', 'title')
      .maybeSingle()
      .then(function (result) {
        var label = result.data && text(result.data.label);
        var fallback = bookA(place) ? BOOK_A_TITLES[place.unit] : '';
        if (!fallback && place && root.RevisionPlace && root.RevisionPlace.unitsFor && (
          (place.book === 'longman' && place.series === 'elect' && (place.level === 'p5' || place.level === 'p6'))
          || (place.book === 'oxford' && place.series === 'oxford' && place.level === 'p5')
        )) {
          var chapter = root.RevisionPlace.unitsFor(place.book, place.level, place.series, place.term).filter(function (item) {
            return item.id === place.unit;
          })[0];
          fallback = chapter && chapter.title || '';
        }
        applyHeading(place, label || fallback, body && body.getAttribute('data-track'));
      }).catch(function () {});
    });
  }

  if (root && root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', mountHeading);
    else mountHeading();
  }

  return {
    doors: DOORS,
    defaults: defaults,
    imageSrc: imageSrc,
    photoRatio: photoRatio,
    resolveUnit: resolveUnit,
    groupsFor: groupsFor,
    packsFor: packsFor,
    homeCopy: homeCopy,
    packCard: packCard,
    packsIntro: packsIntro,
    slotsFor: slotsFor,
    loadCatalog: loadCatalog,
    mount: mount,
    paintHome: paintHome,
    applyHeading: applyHeading,
    placeFrom: placeFrom,
    keptPhoto: keptPhoto,
    liveFrame: liveFrame
  };
});
