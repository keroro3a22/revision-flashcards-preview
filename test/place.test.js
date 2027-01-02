const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts, memoryStorage } = require('./helpers');

function place() {
  return loadScripts(['assets/place.js']).window.RevisionPlace;
}

test('books are Longman and Oxford, levels are P1 to P6', () => {
  const P = place();
  assert.equal(P.books.map((book) => book.id).join(','), 'longman,oxford');
  assert.equal(P.levels.map((level) => level.id).join(','), 'p1,p2,p3,p4,p5,p6');
  assert.equal(P.books.every((book) => book.image), true);
  assert.equal(P.levels.every((level) => level.image), true);
  assert.equal(P.seriesFor('oxford').map((item) => item.label).join(','), 'Living Oxford English (1st edition)');
  assert.equal(P.seriesFor('longman').map((item) => item.label).join(','), 'Primary Longman Express,Primary Longman Elect (2nd edition)');
  assert.equal(P.offeredLevels().map((level) => level.id).join(','), 'p5,p6');
  assert.equal(P.offeredSeriesFor('oxford').map((item) => item.label).join(','), 'Living Oxford English (1st edition)');
  assert.equal(P.offeredSeriesFor('longman').map((item) => item.label).join(','), 'Primary Longman Elect (2nd edition)');
  assert.equal(P.terms.map((item) => item.id).join(','), 'first,second');
  assert.equal(P.terms.map((item) => item.label).join(','), 'Book A,Book B');
  assert.equal(P.headerText({ book: 'oxford', level: 'p6' }), 'Oxford · P6 · Book A');
  assert.equal(P.headerText({ book: 'longman', series: 'elect', level: 'p6', term: 'second' }), 'Longman · Primary Longman Elect (2nd edition) · P6 · Book B');
  assert.equal(P.HOME, 'home');
});

test('a published onboarding photo replaces that book or level picture', () => {
  const P = place();
  const oxford = 'covers/unit1.jpg';
  const longman = 'covers/unit2.jpg';
  const p1 = 'unit1/thumb_01.jpg';
  P.applyOnboarding([
    { id: 'book-oxford', image: 'covers/custom.jpg', frame: { x: 10, y: 20, z: 1.2 } },
    { id: 'level-p1', image: '  ' }
  ]);
  assert.equal(P.onboardingPictures().map((item) => item.id).join(','), 'book-longman,book-oxford,series-mypearson-express,series-elect,series-oxford,level-p1,level-p2,level-p3,level-p4,level-p5,level-p6');
  assert.equal(P.books.find((book) => book.id === 'oxford').image, 'covers/custom.jpg');
  assert.equal(P.onboardingPictures().find((item) => item.id === 'book-oxford').image, oxford);
  assert.deepEqual(P.books.find((book) => book.id === 'oxford').frame, { x: 10, y: 20, z: 1.2 });
  assert.equal(P.books.find((book) => book.id === 'longman').image, longman);
  assert.equal(P.books.find((book) => book.id === 'longman').frame, null);
  assert.equal(P.levels.find((level) => level.id === 'p1').image, p1);
  P.applyOnboarding([]);
  assert.equal(P.books.find((book) => book.id === 'oxford').image, oxford);
  assert.equal(P.books.find((book) => book.id === 'oxford').frame, null);
});

test('onboarding rows sort by publisher and by book name', () => {
  const P = place();
  const rows = P.onboardingPictures();
  const byPublisher = P.sortOnboarding(rows, 'publisher', 'asc').map((item) => item.id);
  assert.deepEqual(byPublisher.slice(0, 5), [
    'book-longman',
    'series-mypearson-express',
    'series-elect',
    'book-oxford',
    'series-oxford'
  ]);
  assert.equal(byPublisher[byPublisher.length - 1], 'level-p6');
  const byName = P.sortOnboarding(rows, 'book', 'asc').filter((item) => item.bookName).map((item) => item.bookName);
  assert.deepEqual(byName, [
    'Living Oxford English (1st edition)',
    'Primary Longman Elect (2nd edition)',
    'Primary Longman Express'
  ]);
  const flipped = P.sortOnboarding(rows, 'publisher', 'desc').map((item) => item.publisher).filter(Boolean);
  assert.equal(flipped[0], 'Oxford');
  assert.equal(flipped[flipped.length - 1], 'Longman');
});

function flat(groups) {
  return groups.flatMap((group) => group.items);
}

test('Oxford P6 keeps four units and there is no dictation tab', () => {
  const P = place();
  const live = P.unitsFor('oxford', 'p6').map((unit) => unit.id).join(',');
  assert.equal(live, 'unit1,unit2,unit3,unit4,unit5,unit6');
  assert.equal(P.unitsFor('oxford', 'p6')[0].title, 'For a good cause');
  assert.equal(P.unitsFor('longman', 'p3').map((unit) => unit.id).join(','), 'unit1,unit2,unit3,unit4');
  assert.equal(P.normalize({ book: 'oxford', level: 'p6', unit: 'dictation3' }).unit, 'home');
  assert.equal(P.normalize({ book: 'oxford', level: 'p6', unit: 'resources' }).unit, 'home');
  assert.equal(P.normalize({ book: 'oxford', level: 'p6', unit: 'boss' }).unit, 'boss');
  assert.equal(P.tabsFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first' }).slice(-2).map((tab) => tab.label).join(','), 'Boss,Game');
  const bookBUnits = P.unitsFor('oxford', 'p6', 'oxford', 'second');
  assert.equal(bookBUnits.map((unit) => unit.title).join('|'), [
    'Going green',
    'Protect them',
    'Get well soon!',
    'When an accident happens',
    'Be considerate',
    'Friends for life'
  ].join('|'));
  const bookBDoors = flat(P.entriesFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit1' }));
  assert.equal(bookBDoors[0].ready, true);
  assert.equal(bookBDoors[0].href, 'unit1/?term=second');
  assert.equal(bookBDoors[0].image, 'oxford-6b/u1-vocab-01-1x1.png');
  assert.equal(bookBDoors[1].ready, true);
  assert.equal(bookBDoors[1].href, 'unit1/grammar/?term=second');
  assert.equal(bookBDoors[1].image, 'oxford-6b/u1-grammar-01-1x1.png');
  assert.equal(bookBDoors[2].ready, false);
  assert.equal(bookBDoors[3].ready, false);
  assert.equal(P.unitsFor('longman', 'p6', 'elect', 'second').map((unit) => unit.id).join(','), 'unit1,unit2,unit3,unit4,unit5,unit6');
  assert.equal(P.unitsFor('longman', 'p3').map((unit) => unit.id).join(','), 'unit1,unit2,unit3,unit4');
});

test('Longman Elect P6 lists six chapters and keeps Oxford and other books as they are', () => {
  const P = place();
  const first = P.unitsFor('longman', 'p6', 'elect', 'first');
  const second = P.unitsFor('longman', 'p6', 'elect', 'second');
  assert.equal(first.map((unit) => unit.label).join('|'), 'Unit 1|Unit 2|Unit 3|Unit 4|Unit 5|Unit 6');
  assert.equal(first.map((unit) => unit.title).join('|'), [
    'What do you want to be?',
    'The best job for me',
    'Problems around the world',
    'We can make a difference!',
    'Film review',
    'Storytime'
  ].join('|'));
  assert.equal(second.map((unit) => unit.title).join('|'), [
    'Festivals around the world',
    'Amazing countries',
    'Save our Earth',
    'Be kind to our animals',
    'Memorable experiences',
    'So long, farewell'
  ].join('|'));
  assert.equal(P.unitsFor('longman', 'p6', 'mypearson-express', 'first').map((unit) => unit.id).join(','), 'unit1,unit2,unit3,unit4');
  assert.equal(P.unitsFor('oxford', 'p5', 'oxford', 'first').map((unit) => unit.title).join('|'), [
    "Let's go!",
    'Exploring Hong Kong',
    'I am older now!',
    'An offline weekend',
    'A day at the farm',
    'Give a hand'
  ].join('|'));
  assert.equal(P.unitsFor('oxford', 'p5', 'oxford', 'second')[0].title, 'Colourful customs');
  assert.equal(P.unitsFor('longman', 'p5', 'elect', 'first')[0].title, 'Good manners');
  assert.equal(P.unitsFor('longman', 'p5', 'elect', 'second')[0].title, 'People who help us');
  assert.equal(P.unitsFor('oxford', 'p4').map((unit) => unit.id).join(','), 'unit1,unit2,unit3,unit4');
  const elect = { book: 'longman', series: 'elect', level: 'p6', term: 'second', unit: 'unit6' };
  const doors = flat(P.entriesFor(elect));
  assert.equal(doors.map((door) => door.ready).join(','), 'true,true,true,true');
  assert.equal(doors[0].href, 'unit6/?term=second');
  assert.equal(doors[1].href, 'unit6/grammar/?term=second');
  assert.equal(doors[2].href, 'practice/?unit=unit6&term=second');
  assert.equal(doors[3].href, 'practice/grammar/unit6-hub/?term=second');
  assert.equal(doors[0].image, '');
  const boss = flat(P.entriesFor({ book: 'longman', series: 'elect', level: 'p6', term: 'first', unit: 'boss' }))[0];
  assert.equal(boss.ready, true);
  assert.equal(boss.href, 'practice/grammar/boss/');
  const electP5 = { book: 'longman', series: 'elect', level: 'p5', term: 'first', unit: 'unit1' };
  const electP5Doors = flat(P.entriesFor(electP5));
  electP5Doors.forEach((door) => assert.equal(door.ready, true));
  assert.equal(electP5Doors[0].href, 'unit1/?term=first');
  const oxfordP5 = flat(P.entriesFor({ book: 'oxford', series: 'oxford', level: 'p5', term: 'second', unit: 'unit2' }));
  assert.equal(oxfordP5[0].href, 'unit2/?term=second');
  const closed = flat(P.entriesFor({ book: 'longman', series: 'elect', level: 'p4', term: 'first', unit: 'unit1' }));
  closed.forEach((door) => assert.equal(door.ready, false));
  assert.equal(P.pageHref({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit2' }, 'practice-vocab'), 'practice/?unit=unit2&term=second');
  assert.equal(P.pageHref({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit5' }, 'revision-vocab'), 'unit5/');
  assert.equal(P.pageHref(elect, 'revision-grammar'), 'unit6/grammar/?term=second');
  const stayed = P.lessonPlace({ book: 'longman', series: 'elect', level: 'p6', term: 'second', unit: 'unit1' }, '', 'unit5');
  assert.equal(JSON.stringify(stayed), JSON.stringify({ book: 'longman', series: 'elect', level: 'p6', term: 'second', unit: 'unit5' }));
  const oxfordLesson = P.lessonPlace({ book: 'longman', series: 'mypearson-express', level: 'p4', term: 'second' }, '', 'unit2');
  assert.equal(oxfordLesson.book, 'oxford');
  assert.equal(oxfordLesson.series, 'oxford');
  const p5Lesson = P.lessonPlace({ book: 'oxford', series: 'oxford', level: 'p5', term: 'second', unit: 'unit1' }, '', 'unit3');
  assert.equal(JSON.stringify(p5Lesson), JSON.stringify({ book: 'oxford', series: 'oxford', level: 'p5', term: 'second', unit: 'unit3' }));
  const electP5Lesson = P.lessonPlace({ book: 'longman', series: 'elect', level: 'p5', term: 'first', unit: 'unit1' }, 'second', 'unit4');
  assert.equal(JSON.stringify(electP5Lesson), JSON.stringify({ book: 'longman', series: 'elect', level: 'p5', term: 'second', unit: 'unit4' }));
  const asked = P.lessonQuery(
    { book: 'longman', series: 'elect', level: 'p6', term: 'first', unit: 'unit1' },
    { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit6' },
    'second'
  );
  assert.equal(JSON.stringify(asked), JSON.stringify({ book: 'longman', series: 'elect', level: 'p6', term: 'second', elect: true }));
  const oxfordAsked = P.lessonQuery(
    { book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit4' },
    { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit4' },
    ''
  );
  assert.equal(oxfordAsked.book, 'oxford');
  assert.equal(oxfordAsked.term, 'second');
  assert.equal(oxfordAsked.elect, false);
  const p5Asked = P.lessonQuery(
    { book: 'oxford', series: 'oxford', level: 'p5', term: 'second', unit: 'unit4' },
    { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit4' },
    ''
  );
  assert.equal(p5Asked.level, 'p5');
  assert.equal(p5Asked.term, 'second');
  const electP5Asked = P.lessonQuery(
    { book: 'longman', series: 'elect', level: 'p5', term: 'first', unit: 'unit1' },
    { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit6' },
    'second'
  );
  assert.equal(JSON.stringify(electP5Asked), JSON.stringify({ book: 'longman', series: 'elect', level: 'p5', term: 'second', elect: true }));
});

test('a unit opens revision cards and practice, split into vocab and grammar', () => {
  const P = place();
  const groups = P.entriesFor({ book: 'oxford', level: 'p6', unit: 'unit1' });
  assert.equal(groups.map((group) => group.label).join(','), 'Revision card,Practice');
  const revision = Object.fromEntries(groups[0].items.map((door) => [door.label, door.href]));
  const practice = Object.fromEntries(groups[1].items.map((door) => [door.label, door.href]));
  assert.deepEqual(revision, { Vocab: 'unit1/', Grammar: 'unit1/grammar/' });
  assert.deepEqual(practice, {
    Vocab: 'practice/?unit=unit1',
    Grammar: 'practice/grammar/unit1-hub/'
  });
  assert.equal(groups[0].items[1].href, 'unit1/grammar/');
  const later = P.entriesFor({ book: 'oxford', level: 'p6', unit: 'unit5' });
  assert.equal(later[1].items[1].ready, true);
  assert.equal(later[1].items[1].href, 'practice/grammar/unit5-hub/');
  const bookB = P.entriesFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit6' });
  assert.equal(bookB[0].items[0].href, 'unit6/?term=second');
  assert.equal(bookB[0].items[1].href, 'unit6/grammar/?term=second');
  assert.equal(bookB[0].items[1].image, 'oxford-6b/u6-grammar-01-1x1-v2.png');
  assert.equal(bookB[1].items[0].ready, true);
  assert.equal(bookB[1].items[0].href, 'practice/?unit=unit6&term=second');
  assert.equal(bookB[1].items[1].ready, true);
  assert.equal(bookB[1].items[1].href, 'practice/grammar/unit6-hub/?term=second');
  const unit4 = P.entriesFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit4' });
  assert.equal(unit4[0].items[1].image, 'oxford-6b/u4-grammar-01-1x1-v2.png');
  const other = P.entriesFor({ book: 'oxford', level: 'p6', unit: 'unit2' });
  assert.notEqual(flat(groups).map((door) => door.image).join('|'), flat(other).map((door) => door.image).join('|'));
});

test('a book without pages keeps both groups, with no status line yet', () => {
  const P = place();
  const doors = flat(P.entriesFor({ book: 'longman', level: 'p1', unit: 'unit2' }));
  assert.equal(doors.map((door) => door.label).join(','), 'Vocab,Grammar,Vocab,Grammar');
  doors.forEach((door) => {
    assert.equal(door.ready, false);
    assert.equal(door.href, '');
    assert.equal(door.note, 'Coming soon');
    assert.equal(door.image, '');
  });
  assert.equal(JSON.stringify(doors).includes('砌緊'), false);
});

test('every book, publisher, grade, and term opens the same worlds', () => {
  const P = place();
  function worlds(input) {
    return flat(P.entriesFor(input)).map((item) => ({
      label: item.label,
      href: item.href,
      image: item.image,
      ready: item.ready
    }));
  }
  const oxford = worlds({ book: 'oxford', level: 'p6', term: 'first', unit: 'game' });
  const elect = worlds({ book: 'longman', series: 'elect', level: 'p6', term: 'second', unit: 'game' });
  const primary = worlds({ book: 'oxford', level: 'p1', unit: 'game' });
  assert.equal(JSON.stringify(elect), JSON.stringify(oxford));
  assert.equal(JSON.stringify(primary), JSON.stringify(oxford));
  assert.equal(JSON.stringify(oxford), JSON.stringify([
    {
      label: 'Mystic Mist Isles',
      href: 'game/mystic-mist-isles/',
      image: 'game/illust/mystic-mist-isles.png',
      ready: true
    },
    {
      label: 'After-School Club',
      href: 'game/after-school-club/',
      image: 'game/illust/after-school-club.png?v=4',
      ready: true
    }
  ]));
  assert.equal(flat(P.entriesFor({ book: 'oxford', level: 'p6', unit: 'game' })).some((item) => item.zh), false);
  assert.equal(oxford.some((item) => item.label === 'School Mystery' || item.href === 'game/'), false);
  const stayed = P.withChange({ book: 'oxford', level: 'p6', term: 'first', unit: 'game' }, { book: 'longman', level: 'p3', term: 'second' });
  assert.equal(stayed.unit, 'game');
  assert.equal(stayed.level, 'p3');
  assert.equal(stayed.series, 'elect');
});

test('the boss tab sits after the last unit and opens for this book', () => {
  const P = place();
  const tabs = P.tabsFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first' });
  const labels = tabs.map((tab) => tab.label);
  assert.equal(labels[labels.length - 2], 'Boss');
  assert.equal(labels[labels.indexOf('Boss') - 1], 'Unit 6');
  const open = flat(P.entriesFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'boss' }))[0];
  assert.equal(open.ready, true);
  assert.equal(open.href, 'practice/grammar/boss/');
  assert.equal(open.label, 'Boss Round');
  const bookB = flat(P.entriesFor({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'boss' }))[0];
  assert.equal(bookB.ready, true);
  assert.equal(bookB.href, 'practice/grammar/boss/');
  assert.equal(bookB.label, 'Boss Round');
  assert.equal(flat(P.entriesFor({ book: 'longman', series: 'elect', level: 'p3', term: 'first', unit: 'boss' }))[0].ready, false);
});

test('the last place is remembered on this device and a missing unit falls back', () => {
  const storage = memoryStorage();
  const P = place();
  assert.equal(P.read(storage), null);
  const saved = P.write(storage, { book: 'oxford', level: 'p6', unit: 'unit4' });
  assert.equal(JSON.stringify(saved), JSON.stringify({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit4' }));
  assert.equal(JSON.stringify(P.read(storage)), JSON.stringify(saved));

  const started = P.write(storage, { book: 'oxford', level: 'p6', unit: 'home' });
  assert.equal(started.unit, 'home');
  const moved = P.withChange(saved, { book: 'longman', level: 'p5' });
  assert.equal(moved.unit, 'unit4');
  assert.equal(JSON.stringify(P.write(storage, moved)), JSON.stringify(moved));

  const kept = P.withChange({ book: 'oxford', level: 'p6', unit: 'unit4' }, { book: 'longman' });
  assert.equal(JSON.stringify(kept), JSON.stringify({ book: 'longman', series: 'elect', level: 'p6', term: 'first', unit: 'unit4' }));
  assert.equal(P.normalize({ book: 'nope', level: 'p6', unit: 'unit1' }), null);
  assert.equal(P.read(memoryStorage()), null);
});

test('a saved Longman Express or P1 to P4 book asks the student to pick again', () => {
  const P = place();
  const storage = memoryStorage();
  P.write(storage, { book: 'longman', series: 'mypearson-express', level: 'p6', unit: 'unit1' });
  assert.equal(P.read(storage), null);
  assert.equal(P.started({ book: 'longman', series: 'mypearson-express', level: 'p6', unit: 'home' }), null);
  P.write(storage, { book: 'oxford', series: 'oxford', level: 'p4', unit: 'unit2' });
  assert.equal(P.read(storage), null);
  assert.equal(P.started({ book: 'oxford', series: 'oxford', level: 'p3', unit: 'home' }), null);
  const live = P.write(storage, { book: 'longman', series: 'elect', level: 'p6', unit: 'home' });
  assert.equal(JSON.stringify(P.read(storage)), JSON.stringify(live));
  const p5 = P.write(storage, { book: 'oxford', series: 'oxford', level: 'p5', unit: 'unit2' });
  assert.equal(JSON.stringify(P.read(storage)), JSON.stringify(p5));
});
