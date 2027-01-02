/* Book, level, and the last home view.
   Saved on this device. Updated whenever the reader changes book, level, or tab. */
window.RevisionPlace = (function () {
  var STORAGE_KEY = 'revision-place-v1';
  var HOME = 'home';
  var GAME = 'game';
  var BOSS = 'boss';
  var RESOURCES = 'resources';
  var SOON = 'Coming soon';

  var books = [
    { id: 'longman', label: 'Longman', image: 'covers/unit2.jpg' },
    { id: 'oxford', label: 'Oxford', image: 'covers/unit1.jpg' }
  ];
  var levels = [
    { id: 'p1', label: 'P1', image: 'unit1/thumb_01.jpg' },
    { id: 'p2', label: 'P2', image: 'unit2/thumb_01.png' },
    { id: 'p3', label: 'P3', image: 'unit3/thumb_01.jpg' },
    { id: 'p4', label: 'P4', image: 'unit4/thumb_02.png' },
    { id: 'p5', label: 'P5', image: 'covers/unit4.jpg' },
    { id: 'p6', label: 'P6', image: 'covers/unit4.jpg' }
  ];
  var bookDefaults = {};
  var levelDefaults = {};
  books.forEach(function (item) { bookDefaults[item.id] = item.image; });
  levels.forEach(function (item) { levelDefaults[item.id] = item.image; });
  var seriesByBook = {
    oxford: [{ id: 'oxford', label: 'Living Oxford English (1st edition)', image: 'covers/unit1.jpg' }],
    longman: [
      { id: 'mypearson-express', label: 'Primary Longman Express', image: 'covers/unit2.jpg' },
      { id: 'elect', label: 'Primary Longman Elect (2nd edition)', image: 'covers/unit3.jpg' }
    ]
  };
  var seriesDefaults = {};
  Object.keys(seriesByBook).forEach(function (bookId) {
    seriesByBook[bookId].forEach(function (item) {
      seriesDefaults[bookId + ':' + item.id] = item.image;
    });
  });
  var terms = [
    { id: 'first', label: 'Book A' },
    { id: 'second', label: 'Book B' }
  ];

  var cardArt = {
    unit1: {
      words: 'unit1/thumb_01.jpg',
      grammar: 'practice/grammar/illust/u1_09_fair.jpg',
      revision: 'covers/unit1.jpg',
      game: 'game/illust/intro/detective.png',
      practice: 'unit1/thumb_08.jpg'
    },
    unit2: {
      words: 'unit2/thumb_03.png',
      grammar: 'practice/grammar/illust/u2_06_typhoon.jpg',
      revision: 'covers/unit2.jpg',
      game: 'practice/grammar/illust/u2_07_floodroad.png',
      practice: 'unit2/thumb_09.jpg'
    },
    unit3: {
      words: 'unit3/thumb_01.jpg',
      grammar: 'unit3/thumb_06.jpg',
      revision: 'covers/unit3.jpg',
      game: 'unit3/thumb_12.jpg',
      practice: 'unit3/thumb_04.jpg'
    },
    unit4: {
      words: 'unit4/thumb_01.png',
      grammar: 'practice/grammar/illust/u4_sparkly_finale.jpg',
      revision: 'covers/unit4.jpg',
      game: 'game/illust/intro/map.png',
      practice: 'unit4/thumb_10.jpg'
    },
    unit5: {
      words: 'unit5/thumb_01.png',
      grammar: 'unit5/thumb_17.png',
      revision: 'covers/unit5.jpg',
      game: 'game/illust/intro/detective.png',
      practice: 'unit5/thumb_09.png'
    },
    unit6: {
      words: 'unit6/thumb_01.png',
      grammar: 'unit6/thumb_20.png',
      revision: 'covers/unit6.jpg',
      game: 'game/illust/intro/map.png',
      practice: 'unit6/thumb_10.png'
    }
  };

  var covers = {
    unit1: 'covers/unit1.jpg',
    unit2: 'covers/unit2.jpg',
    unit3: 'covers/unit3.jpg',
    unit4: 'covers/unit4.jpg',
    unit5: 'covers/unit5.jpg',
    unit6: 'covers/unit6.jpg'
  };

  function seriesFor(book) {
    return seriesByBook[book] || seriesByBook.oxford;
  }

  function demoOpen() {
    try {
      return !!(window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active());
    } catch (e) {
      return false;
    }
  }

  function demoUnitOpen(unit) {
    if (!demoOpen()) return true;
    try {
      if (window.DemoAccount && window.DemoAccount.unitOpen) return window.DemoAccount.unitOpen(unit);
    } catch (e) {}
    var id = String(unit || '');
    return !id || id === 'boss' || /^unit[1-6]$/.test(id);
  }

  /* Students only see books that are open. Studio still uses the full lists.
     The abc-tutoring demo uses the same book and level choices. */
  function offeredSeriesFor(book) {
    return seriesFor(book).filter(function (item) {
      return item.id !== 'mypearson-express';
    });
  }

  function lockedLevel() {
    try {
      if (window.DemoAccount && window.DemoAccount.lockedLevel) return String(window.DemoAccount.lockedLevel() || '');
    } catch (eLock) {}
    return '';
  }

  function offeredLevels() {
    var locked = lockedLevel();
    return levels.filter(function (item) {
      if (locked) return item.id === locked;
      return item.id === 'p5' || item.id === 'p6';
    });
  }

  function offered(place) {
    if (!place) return false;
    var locked = lockedLevel();
    if (locked) {
      if (place.level !== locked) return false;
    } else if (place.level !== 'p5' && place.level !== 'p6') return false;
    return offeredSeriesFor(place.book).some(function (item) {
      return item.id === place.series;
    });
  }

  function chosenSeries(book, series) {
    var offeredList = offeredSeriesFor(book);
    if (offeredList.some(function (item) { return item.id === series; })) return series;
    var list = seriesFor(book);
    if (list.some(function (item) { return item.id === series; })) return series;
    return (offeredList[0] || list[0]).id;
  }

  function chosenTerm(term) {
    return term === 'second' ? 'second' : 'first';
  }

  var soonUnits = [
    ['unit1', 'Unit 1', ''],
    ['unit2', 'Unit 2', ''],
    ['unit3', 'Unit 3', ''],
    ['unit4', 'Unit 4', '']
  ];
  var bookAUnits = [
    ['unit1', 'Unit 1', 'For a good cause'],
    ['unit2', 'Unit 2', 'Lend a helping hand'],
    ['unit3', 'Unit 3', 'Junior Super Chef'],
    ['unit4', 'Unit 4', 'Film magic'],
    ['unit5', 'Unit 5', 'The Land of Kangaroos'],
    ['unit6', 'Unit 6', 'International Week']
  ];
  var bookBUnits = [
    ['unit1', 'Unit 1', 'Going green'],
    ['unit2', 'Unit 2', 'Protect them'],
    ['unit3', 'Unit 3', 'Get well soon!'],
    ['unit4', 'Unit 4', 'When an accident happens'],
    ['unit5', 'Unit 5', 'Be considerate'],
    ['unit6', 'Unit 6', 'Friends for life']
  ];
  var electAUnits = [
    ['unit1', 'Unit 1', 'What do you want to be?'],
    ['unit2', 'Unit 2', 'The best job for me'],
    ['unit3', 'Unit 3', 'Problems around the world'],
    ['unit4', 'Unit 4', 'We can make a difference!'],
    ['unit5', 'Unit 5', 'Film review'],
    ['unit6', 'Unit 6', 'Storytime']
  ];
  var electBUnits = [
    ['unit1', 'Unit 1', 'Festivals around the world'],
    ['unit2', 'Unit 2', 'Amazing countries'],
    ['unit3', 'Unit 3', 'Save our Earth'],
    ['unit4', 'Unit 4', 'Be kind to our animals'],
    ['unit5', 'Unit 5', 'Memorable experiences'],
    ['unit6', 'Unit 6', 'So long, farewell']
  ];
  var oxford5AUnits = [
    ['unit1', 'Unit 1', "Let's go!"],
    ['unit2', 'Unit 2', 'Exploring Hong Kong'],
    ['unit3', 'Unit 3', 'I am older now!'],
    ['unit4', 'Unit 4', 'An offline weekend'],
    ['unit5', 'Unit 5', 'A day at the farm'],
    ['unit6', 'Unit 6', 'Give a hand']
  ];
  var oxford5BUnits = [
    ['unit1', 'Unit 1', 'Colourful customs'],
    ['unit2', 'Unit 2', 'Be a detective'],
    ['unit3', 'Unit 3', 'Dream big'],
    ['unit4', 'Unit 4', 'A bright future'],
    ['unit5', 'Unit 5', 'A time to remember'],
    ['unit6', 'Unit 6', 'Be a good citizen']
  ];
  var elect5AUnits = [
    ['unit1', 'Unit 1', 'Good manners'],
    ['unit2', 'Unit 2', 'Be a good friend'],
    ['unit3', 'Unit 3', 'Describing people'],
    ['unit4', 'Unit 4', 'Lost and found'],
    ['unit5', 'Unit 5', 'Going on a tour'],
    ['unit6', 'Unit 6', 'Travel fun']
  ];
  var elect5BUnits = [
    ['unit1', 'Unit 1', 'People who help us'],
    ['unit2', 'Unit 2', 'Fantastic people'],
    ['unit3', 'Unit 3', 'Having fun at home'],
    ['unit4', 'Unit 4', 'Getting around'],
    ['unit5', 'Unit 5', 'In the news'],
    ['unit6', 'Unit 6', 'Police stories']
  ];

  function liveLevel(level) {
    return level === 'p5' || level === 'p6';
  }

  function oxfordP6(book, series, level) {
    return book === 'oxford' && chosenSeries(book, series) === 'oxford' && level === 'p6';
  }

  function electP6(book, series, level) {
    return book === 'longman' && chosenSeries(book, series) === 'elect' && level === 'p6';
  }

  function oxfordLive(book, series, level) {
    return book === 'oxford' && chosenSeries(book, series) === 'oxford' && liveLevel(level);
  }

  function electLive(book, series, level) {
    return book === 'longman' && chosenSeries(book, series) === 'elect' && liveLevel(level);
  }

  function bookBThumb(unit, track) {
    var n = String(unit || '').replace(/^unit/, '');
    var v2 = track === 'grammar' && (n === '4' || n === '6');
    return 'oxford-6b/u' + n + '-' + track + '-01-1x1' + (v2 ? '-v2' : '') + '.png';
  }

  function unitsFor(book, level, series, term) {
    var termId = chosenTerm(term);
    var titles = soonUnits;
    if (oxfordP6(book, series, level) && termId === 'first') titles = bookAUnits;
    if (oxfordP6(book, series, level) && termId === 'second') titles = bookBUnits;
    if (electP6(book, series, level) && termId === 'first') titles = electAUnits;
    if (electP6(book, series, level) && termId === 'second') titles = electBUnits;
    if (oxfordLive(book, series, level) && level === 'p5' && termId === 'first') titles = oxford5AUnits;
    if (oxfordLive(book, series, level) && level === 'p5' && termId === 'second') titles = oxford5BUnits;
    if (electLive(book, series, level) && level === 'p5' && termId === 'first') titles = elect5AUnits;
    if (electLive(book, series, level) && level === 'p5' && termId === 'second') titles = elect5BUnits;
    if (demoOpen() && titles === soonUnits) {
      titles = [
        ['unit1', 'Unit 1', ''],
        ['unit2', 'Unit 2', ''],
        ['unit3', 'Unit 3', ''],
        ['unit4', 'Unit 4', ''],
        ['unit5', 'Unit 5', ''],
        ['unit6', 'Unit 6', '']
      ];
    }
    return titles.map(function (row) {
      var label = row[1];
      if (demoOpen() && row[0] === 'unit1') label = label + ' (demo)';
      return { id: row[0], label: label, title: row[2], cover: covers[row[0]], locked: false };
    });
  }

  function labelOf(list, id) {
    var found = list.filter(function (item) { return item.id === id; })[0];
    return found ? found.label : '';
  }

  function headerText(place) {
    var seriesList = seriesFor(place.book);
    var series = chosenSeries(place.book, place.series);
    var parts = [labelOf(books, place.book)];
    if (seriesList.length > 1) parts.push(labelOf(seriesList, series));
    parts.push(labelOf(levels, place.level));
    parts.push(labelOf(terms, chosenTerm(place.term)));
    return parts.join(' · ');
  }

  function known(list, id) {
    return list.some(function (item) { return item.id === id; });
  }

  function normalize(input) {
    if (!input || typeof input !== 'object') return null;
    if (!known(books, input.book) || !known(levels, input.level)) return null;
    var series = chosenSeries(input.book, input.series);
    var term = chosenTerm(input.term);
    var units = unitsFor(input.book, input.level, series, term);
    var unit = input.unit === HOME || input.unit === GAME || input.unit === BOSS || known(units, input.unit) ? input.unit : HOME;
    return { book: input.book, series: series, level: input.level, term: term, unit: unit };
  }

  function read(storage) {
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var place = normalize(JSON.parse(raw));
      return offered(place) ? place : null;
    } catch (e) {
      return null;
    }
  }

  function write(storage, input) {
    var place = normalize(input);
    if (!place) return null;
    storage.setItem(STORAGE_KEY, JSON.stringify(place));
    return place;
  }

  function withChange(place, patch) {
    var base = normalize(place);
    var next = patch || {};
    return normalize({
      book: next.book || (base ? base.book : ''),
      series: Object.prototype.hasOwnProperty.call(next, 'series') ? next.series : (base ? base.series : ''),
      level: next.level || (base ? base.level : ''),
      term: Object.prototype.hasOwnProperty.call(next, 'term') ? next.term : (base ? base.term : ''),
      unit: Object.prototype.hasOwnProperty.call(next, 'unit') ? next.unit : (base ? base.unit : HOME)
    });
  }

  /* The book to reopen. Login uses this and leaves the unit, card, and practice behind. */
  function started(input) {
    var place = normalize(input);
    if (!place || !offered(place)) return null;
    place.unit = HOME;
    return place;
  }

  function door(id, label, href, image, ready) {
    if (ready && href) return { id: id, label: label, href: href, ready: true, note: '', image: image || '' };
    return { id: id, label: label, href: '', ready: false, note: SOON, image: '' };
  }

  function revisionLive(place) {
    if (!place) return false;
    if (demoOpen()) return demoUnitOpen(place.unit);
    var term = chosenTerm(place.term);
    if (electLive(place.book, place.series, place.level)) return true;
    return oxfordLive(place.book, place.series, place.level) && (term === 'first' || term === 'second');
  }

  function practiceLive(place) {
    if (!place) return false;
    if (demoOpen()) return demoUnitOpen(place.unit);
    if (electLive(place.book, place.series, place.level)) return true;
    return oxfordLive(place.book, place.series, place.level);
  }

  function bossLive(place) {
    if (!place) return false;
    if (demoOpen()) return true;
    if (electLive(place.book, place.series, place.level)) return true;
    return oxfordLive(place.book, place.series, place.level);
  }

  function pageHref(place, kind) {
    if (!place || place.unit === HOME || place.unit === GAME || place.unit === RESOURCES) return '';
    var term = chosenTerm(place.term);
    var elect = electLive(place.book, place.series, place.level);
    var oxford = oxfordLive(place.book, place.series, place.level);
    var open = (demoOpen() && demoUnitOpen(place.unit)) || elect || oxford;
    if (place.unit === BOSS || kind === 'boss') {
      if (demoOpen() || open) return 'practice/grammar/boss/';
      return '';
    }
    if (kind === 'revision-vocab' || kind === 'revision-grammar') {
      if (!open) return '';
      var query = term === 'second' ? '?term=second' : (elect || demoOpen() ? '?term=' + term : '');
      return kind === 'revision-vocab' ? place.unit + '/' + query : place.unit + '/grammar/' + query;
    }
    if (kind === 'practice-vocab' || kind === 'practice-grammar') {
      if (!open) return '';
      if (kind === 'practice-vocab') {
        return 'practice/?unit=' + encodeURIComponent(place.unit) + (term === 'second' || elect || demoOpen() ? '&term=' + term : '');
      }
      if (/^unit[1-6]$/.test(place.unit)) {
        return 'practice/grammar/' + place.unit + '-hub/' + (term === 'second' || elect || demoOpen() ? '?term=' + term : '');
      }
      return '';
    }
    return '';
  }

  function lessonPlace(saved, queryTerm, unit) {
    var place = saved || {};
    if (demoOpen() && place.book && place.series && place.level && offered(place)) {
      var demoTerm = queryTerm === 'first' || queryTerm === 'second' ? queryTerm : (place.term || 'first');
      return {
        book: place.book,
        series: place.series,
        level: place.level,
        term: demoTerm,
        unit: unit || 'unit1'
      };
    }
    var elect = electLive(place.book, place.series, place.level);
    var oxford = oxfordLive(place.book, place.series, place.level);
    var term = queryTerm === 'first' || queryTerm === 'second'
      ? queryTerm
      : ((elect || oxford) ? (place.term || 'first') : 'first');
    return {
      book: elect ? 'longman' : 'oxford',
      series: elect ? 'elect' : 'oxford',
      level: (elect || oxford) ? place.level : 'p6',
      term: term,
      unit: unit || 'unit1'
    };
  }

  function lessonQuery(saved, body, queryTerm) {
    var page = body || {};
    if (demoOpen() && saved && saved.book && saved.series && saved.level && offered(saved)) {
      var demoTerm = queryTerm === 'first' || queryTerm === 'second' ? queryTerm : (saved.term || page.term || 'first');
      return {
        book: saved.book,
        series: saved.series,
        level: saved.level,
        term: demoTerm,
        elect: saved.book === 'longman' && saved.series === 'elect'
      };
    }
    var elect = !!(saved && electLive(saved.book, saved.series, saved.level));
    var oxford = !!(saved && oxfordLive(saved.book, saved.series, saved.level));
    var book = elect ? 'longman' : (oxford ? 'oxford' : (page.book || 'oxford'));
    var series = elect ? 'elect' : (oxford ? 'oxford' : (page.series || 'oxford'));
    var level = (elect || oxford) ? saved.level : (page.level || 'p6');
    var term = page.term || 'first';
    if (queryTerm === 'first' || queryTerm === 'second') term = queryTerm;
    else if (elect) term = saved.term || 'first';
    else if (saved && saved.book === book && saved.series === series && saved.level === level && saved.unit === page.unit && (saved.term === 'first' || saved.term === 'second')) term = saved.term;
    return { book: book, series: series, level: level, term: term, elect: elect };
  }

  function tabsFor(place) {
    var bossLabel = demoOpen() ? 'Boss (demo)' : 'Boss';
    return [{ id: HOME, label: 'Get started' }]
      .concat(unitsFor(place.book, place.level, place.series, place.term))
      .concat([{ id: BOSS, label: bossLabel }, { id: GAME, label: 'Game' }]);
  }

  function onboardingPictures() {
    var list = [];
    var order = 0;
    books.forEach(function (item) {
      list.push({
        id: 'book-' + item.id,
        name: 'Publisher · ' + item.label,
        publisher: item.label,
        bookName: '',
        image: bookDefaults[item.id] || '',
        order: order++
      });
    });
    books.forEach(function (book) {
      seriesFor(book.id).forEach(function (item) {
        list.push({
          id: 'series-' + item.id,
          name: 'Book · ' + item.label,
          publisher: book.label,
          bookName: item.label,
          image: seriesDefaults[book.id + ':' + item.id] || '',
          order: order++
        });
      });
    });
    levels.forEach(function (item) {
      list.push({
        id: 'level-' + item.id,
        name: 'Level · ' + item.label,
        publisher: '',
        bookName: '',
        image: levelDefaults[item.id] || '',
        order: order++
      });
    });
    return list;
  }

  function sortOnboarding(list, key, dir) {
    var field = key === 'book' ? 'bookName' : 'publisher';
    var factor = dir === 'desc' ? -1 : 1;
    return (list || []).slice().sort(function (a, b) {
      var left = String(a[field] || '');
      var right = String(b[field] || '');
      if (!left && !right) return a.order - b.order;
      if (!left) return 1;
      if (!right) return -1;
      var compared = left.localeCompare(right);
      if (compared) return compared * factor;
      return a.order - b.order;
    });
  }

  function applyOnboarding(rows) {
    var saved = {};
    (rows || []).forEach(function (row) {
      if (row && row.id) saved[row.id] = row;
    });
    function paint(list, kind, defaults) {
      list.forEach(function (item) {
        var row = saved[kind + '-' + item.id];
        var image = row ? String(row.image || '').trim() : '';
        item.image = image || defaults[item.id];
        item.frame = row && row.frame ? row.frame : null;
      });
    }
    paint(books, 'book', bookDefaults);
    paint(levels, 'level', levelDefaults);
    Object.keys(seriesByBook).forEach(function (bookId) {
      seriesByBook[bookId].forEach(function (item) {
        var row = saved['series-' + item.id];
        var image = row ? String(row.image || '').trim() : '';
        item.image = image || seriesDefaults[bookId + ':' + item.id];
        item.frame = row && row.frame ? row.frame : null;
      });
    });
  }

  function entriesFor(place) {
    if (!place || place.unit === HOME) return [];
    if (place.unit === BOSS) {
      var bossHref = pageHref(place, 'boss');
      return [{
        id: 'boss',
        label: 'Boss',
        items: [Object.assign(
          door('boss', demoOpen() ? 'Boss Round (demo)' : 'Boss Round', bossHref, 'assets/boss/oni.png?v=2', !!bossHref),
          bossHref ? { frame: { x: 50, y: 50, z: 0.75, bg: '#ffffff' } } : {}
        )]
      }];
    }
    if (place.unit === GAME) {
      return [{
        id: 'game',
        label: 'Game',
        items: [
          {
            id: 'mystic-mist-isles',
            label: 'Mystic Mist Isles',
            href: 'game/mystic-mist-isles/',
            image: 'game/illust/mystic-mist-isles.png',
            width: 869,
            height: 780,
            ready: true,
            note: ''
          },
          {
            id: 'after-school-club',
            label: 'After-School Club',
            href: 'game/after-school-club/',
            image: 'game/illust/after-school-club.png?v=4',
            width: 962,
            height: 1024,
            ready: true,
            note: ''
          }
        ]
      }];
    }
    var art = cardArt[place.unit] || cardArt.unit1;
    var unit = place.unit;
    var term = chosenTerm(place.term);
    var revision = revisionLive(place);
    var practice = practiceLive(place);
    var elect = electLive(place.book, place.series, place.level);
    var bookB = revision && term === 'second' && oxfordP6(place.book, place.series, place.level);
    var words = elect ? '' : (bookB ? bookBThumb(unit, 'vocab') : art.revision);
    var grammar = elect ? '' : (bookB ? bookBThumb(unit, 'grammar') : art.grammar);
    var practiceImage = elect ? '' : art.practice;
    return [
      {
        id: 'revision',
        label: 'Revision card',
        items: [
          door('revision-vocab', 'Vocab', pageHref(place, 'revision-vocab'), words, revision),
          door('revision-grammar', 'Grammar', pageHref(place, 'revision-grammar'), grammar, revision)
        ]
      },
      {
        id: 'practice',
        label: 'Practice',
        items: [
          door('practice-vocab', 'Vocab', pageHref(place, 'practice-vocab'), practiceImage, practice),
          door('practice-grammar', 'Grammar', pageHref(place, 'practice-grammar'), grammar, practice && /^unit[1-6]$/.test(unit))
        ]
      }
    ];
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    HOME: HOME,
    GAME: GAME,
    BOSS: BOSS,
    RESOURCES: RESOURCES,
    tabsFor: tabsFor,
    SOON: SOON,
    books: books,
    levels: levels,
    offeredLevels: offeredLevels,
    demoOpen: demoOpen,
    demoUnitOpen: demoUnitOpen,
    onboardingPictures: onboardingPictures,
    sortOnboarding: sortOnboarding,
    applyOnboarding: applyOnboarding,
    terms: terms,
    seriesFor: seriesFor,
    offeredSeriesFor: offeredSeriesFor,
    unitsFor: unitsFor,
    pageHref: pageHref,
    lessonPlace: lessonPlace,
    lessonQuery: lessonQuery,
    headerText: headerText,
    normalize: normalize,
    read: read,
    write: write,
    withChange: withChange,
    started: started,
    entriesFor: entriesFor
  };
})();
