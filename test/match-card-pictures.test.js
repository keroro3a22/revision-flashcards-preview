const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadScripts } = require('./helpers');

const root = path.join(__dirname, '..');
const SITE = 'https://keroro3a22.github.io/revision-flashcards-preview/';

function live() {
  return loadScripts(['practice/practice-live.js'], {
    location: { search: '' },
    document: {
      getElementsByTagName() {
        return [{ src: SITE + 'practice/practice-live.js?v=9' }];
      }
    }
  }).window.PracticeLive;
}

test('a published card picture replaces the old match thumbnail for the same English', () => {
  const P = live();
  const oldFrame = { x: 50.3, y: 48.1, z: 1.04, bg: '#ffffff' };
  const cardFrame = { x: 50, y: 48, z: 1.1, bg: '#fff8ee' };
  const shrunk = { x: 42, y: 43, z: 0.9, bg: '#ffffff' };
  const shifted = { x: 36, y: 52, z: 1.036, bg: '#ffffff' };
  const worried = 'media-drafts/oxford-6a-cards-u5/oxford-6a-cards-u5-g11-worried-about-1x1.png';
  const adopt = 'media-drafts/oxford-6a-cards-u1/oxford-6a-cards-u1-v01-adopt-a-pet-1x1.png';
  const kimchi = 'media-drafts/oxford-6a-cards-u6/oxford-6a-cards-u6-v12-kimchi-1x1.png';
  const typhoon = 'media-drafts/oxford-6a-cards-u2/oxford-6a-cards-u2-v06-a-typhoon-1x1.png';
  const items = [
    { en: 'worried about', img: '../unit5/thumb_27.png?v=2', frame: oldFrame },
    { en: 'adopt a pet', img: '../unit1/thumb_01.jpg', frame: oldFrame },
    { en: 'not in the book', img: '../oxford-6b/u1-vocab-01-1x1.png', frame: oldFrame },
    { en: 'kimchi', img: '../unit6/thumb_12.png', frame: oldFrame },
    { en: 'a typhoon', img: '../unit2/thumb_06.png', frame: oldFrame }
  ];
  const cards = [
    { unit_id: 'unit5', track: 'vocab', n: 11, en: 'go on a cruise', img: 'media-drafts/oxford-6a-cards-u5/cruise.png' },
    { unit_id: 'unit5', track: 'grammar', n: 11, en: '{{b}}Worried about{{/b}}', img: worried, img_frame: cardFrame },
    { unit_id: 'unit6', track: 'grammar', n: 1, en: 'worried about', img: 'media-drafts/oxford-6a-cards-u6/wrong.png', img_frame: oldFrame },
    { unit_id: 'unit5', track: 'vocab', n: 1, en: 'adopt a pet', img: adopt, img_frame: null },
    { unit_id: 'unit1', track: 'vocab', n: 1, en: 'adopt a pet', img: 'media-drafts/wrong-unit.png', img_frame: cardFrame },
    { unit_id: 'unit5', track: 'vocab', n: 12, en: 'kimchi', img: kimchi, img_frame: shrunk },
    { unit_id: 'unit5', track: 'vocab', n: 6, en: 'a typhoon', img: typhoon, img_frame: shifted }
  ];

  P.paintMatchPictures(items, cards, 'unit5', SITE);

  assert.equal(items[0].img, SITE + worried);
  assert.deepEqual(items[0].frame, cardFrame);
  assert.equal(items[0].plainPicture, false);
  assert.equal(items[3].img, SITE + kimchi);
  assert.deepEqual(JSON.parse(JSON.stringify(items[3].frame)), { x: 50, y: 50, z: 1, bg: '#ffffff' });
  assert.equal(items[3].plainPicture, false);
  assert.equal(items[4].img, SITE + typhoon);
  assert.deepEqual(JSON.parse(JSON.stringify(items[4].frame)), { x: 48.3, y: 51.7, z: 1.036, bg: '#ffffff' });
  assert.equal(items[4].plainPicture, false);
  const box = require('../assets/img-frame.js').rect(items[4].frame, 1200, 1200, 1);
  assert.ok(box.left >= 0 && box.top >= 0);
  assert.ok(box.left + box.width <= 1200 && box.top + box.height <= 1200);
  assert.ok(box.width < 1200);
  assert.equal(items[1].img, SITE + adopt);
  assert.equal(items[1].frame, null);
  assert.equal(items[1].plainPicture, true);
  assert.equal(items[2].img, '');
  assert.equal(items[2].frame, null);
  assert.equal(items[2].plainPicture, true);
  assert.equal(P.cardImagePath('../unit1/thumb_06.png'), '');
  assert.equal(P.cardImagePath('../oxford-6b/u1-vocab-01-1x1.png'), 'oxford-6b/u1-vocab-01-1x1.png');
  assert.equal(P.joinCardImage('media-drafts/oxford-6b-cards-u1/card.png', ''), '../media-drafts/oxford-6b-cards-u1/card.png');
  assert.equal(P.joinCardImage('media-drafts/oxford-6a-cards-u1/card.png', SITE), SITE + 'media-drafts/oxford-6a-cards-u1/card.png');
});

test('the same English prefers the card in this unit that has a picture', () => {
  const P = live();
  const cards = [
    { unit_id: 'unit1', track: 'grammar', n: 3, en: 'buy/sell flags', img: 'media-drafts/grammar.png' },
    { unit_id: 'unit1', track: 'vocab', n: 9, en: 'buy/sell flags', img: '' },
    { unit_id: 'unit1', track: 'vocab', n: 3, en: 'buy/sell flags', img: 'media-drafts/vocab.png' }
  ];
  assert.equal(P.findMatchCard(cards, 'Buy/sell flags', 'unit1').img, 'media-drafts/vocab.png');
  assert.equal(P.findMatchCard(cards, 'buy/sell flags', 'unit2'), null);
  assert.equal(P.oxfordMemory({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first' }), true);
  assert.equal(P.oxfordMemory({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second' }), true);
  assert.equal(P.oxfordMemory({ book: 'oxford', series: 'oxford', level: 'p5', term: 'first' }), false);
  assert.equal(P.oxfordMemory({ book: 'longman', series: 'elect', level: 'p6', term: 'first' }), false);
  assert.equal(P.electMemory({ book: 'longman', series: 'elect', level: 'p6', term: 'first' }), true);
  assert.equal(P.electMemory({ book: 'longman', series: 'elect', level: 'p6', term: 'second' }), true);
  assert.equal(P.electMemory({ book: 'longman', series: 'elect', level: 'p5', term: 'first' }), false);
  assert.equal(P.electMemory({ book: 'longman', series: 'mypearson-express', level: 'p6', term: 'first' }), false);
  assert.equal(P.electMemory({ book: 'oxford', series: 'oxford', level: 'p6', term: 'first' }), false);
  assert.equal(P.publishedMemory({ book: 'oxford', series: 'oxford', level: 'p6', term: 'second' }), true);
  assert.equal(P.publishedMemory({ book: 'longman', series: 'elect', level: 'p6', term: 'first' }), true);
  assert.equal(P.publishedMemory({ book: 'oxford', series: 'oxford', level: 'p5', term: 'first' }), false);
});

function clientFor(tables) {
  const seen = [];
  return {
    seen,
    supabase: {
      createClient() {
        return {
          from(table) {
            const calls = [];
            seen.push({ table, calls });
            const chain = {
              select() { return chain; },
              eq(column, value) { calls.push([column, value]); return chain; },
              order() { return chain; },
              then(onOk, onErr) {
                const result = Object.prototype.hasOwnProperty.call(tables, table)
                  ? tables[table]
                  : { data: [], error: null };
                return Promise.resolve(result).then(onOk, onErr);
              }
            };
            return chain;
          }
        };
      }
    }
  };
}

function open(search, place, document) {
  const loaded = loadScripts(['practice/practice-live.js'], {
    location: { search: search },
    document: document || { getElementsByTagName() { return [{ src: SITE + 'practice/practice-live.js?v=9' }]; } }
  });
  loaded.window.RevisionPlace = {
    read() { return place; },
    write() {}
  };
  loaded.window.SUPABASE_PUBLIC = { url: 'https://example.test', key: 'publishable' };
  return loaded.window;
}

test('Oxford 6A Memory Match asks for published cards and drops a failed lookup', async () => {
  const worried = 'media-drafts/oxford-6a-cards-u5/worried.png';
  const cruise = 'media-drafts/oxford-6a-cards-u5/cruise.png';
  const { supabase, seen } = clientFor({
    practice_items_live: {
      data: [
        { n: 1, level_name: 'easy', set_no: 1, published: { en: 'worried about', zh: '擔心', img: '../unit5/thumb_27.png', frame: { x: 9, y: 8, z: 2, bg: '#111111' } } },
        { n: 2, level_name: 'easy', set_no: 1, published: { en: 'go on a cruise', img: '../unit5/thumb_11.png', frame: { x: 50, y: 50, z: 1.2, bg: '#ffffff' } } },
        { n: 3, level_name: 'easy', set_no: 1, published: { en: 'missing word', img: '../unit5/thumb_99.png', frame: { x: 1, y: 2, z: 3, bg: '#abcdef' } } }
      ],
      error: null
    },
    lesson_cards_live: {
      data: [
        { unit_id: 'unit5', track: 'vocab', n: 11, en: 'go on a cruise', img: cruise, img_frame: null },
        { unit_id: 'unit5', track: 'grammar', n: 11, en: 'worried about', img: worried, img_frame: { x: 42, y: 43, z: 0.9, bg: '#ffffff' } }
      ],
      error: null
    }
  });
  const window = open('?unit=unit5&term=first', { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit5' });
  window.supabase = supabase;
  window.PRACTICE_UNIT5 = { matching: [] };
  await window.PracticeLive.ready('match');
  const items = window.PRACTICE_UNIT5.matching;
  assert.equal(items[0].img, SITE + worried);
  assert.deepEqual(JSON.parse(JSON.stringify(items[0].frame)), { x: 50, y: 50, z: 1, bg: '#ffffff' });
  assert.equal(items[0].plainPicture, false);
  assert.equal(items[1].img, SITE + cruise);
  assert.equal(items[1].frame, null);
  assert.equal(items[1].plainPicture, true);
  assert.equal(items[2].img, '');
  assert.equal(items[2].plainPicture, true);
  assert.equal(items[2].frame, null);
  const cardsCall = seen.filter((entry) => entry.table === 'lesson_cards_live')[0];
  assert.ok(cardsCall);
  assert.deepEqual(cardsCall.calls, [
    ['book', 'oxford'],
    ['series', 'oxford'],
    ['term', 'first'],
    ['level', 'p6'],
    ['unit_id', 'unit5']
  ]);
});

test('Oxford 6B uses the published card and a failed card list does not keep the old picture', async () => {
  const picture = 'media-drafts/oxford-6b-cards-u1/u1-vocab-01.png';
  const first = clientFor({
    practice_items_live: {
      data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'festival', img: '../oxford-6b/u1-vocab-01-1x1.png', frame: { x: 10, y: 10, z: 1.5, bg: '#000000' } } }],
      error: null
    },
    lesson_cards_live: {
      data: [{ unit_id: 'unit1', track: 'vocab', n: 1, en: 'festival', img: picture, img_frame: null }],
      error: null
    }
  });
  const window = open('?unit=unit1&term=second', { book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit1' });
  window.supabase = first.supabase;
  window.PRACTICE_UNIT1 = { matching: [] };
  await window.PracticeLive.ready('match');
  assert.equal(window.PRACTICE_UNIT1.matching[0].img, SITE + picture);
  assert.equal(window.PRACTICE_UNIT1.matching[0].plainPicture, true);
  assert.equal(window.PRACTICE_UNIT1.matching[0].frame, null);

  const failed = clientFor({
    practice_items_live: {
      data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'festival', img: '../oxford-6b/u1-vocab-01-1x1.png', frame: { x: 10, y: 10, z: 1.5 } } }],
      error: null
    },
    lesson_cards_live: { data: null, error: { message: 'unavailable' } }
  });
  const again = open('?unit=unit1&term=second', { book: 'oxford', series: 'oxford', level: 'p6', term: 'second', unit: 'unit1' });
  again.supabase = failed.supabase;
  again.PRACTICE_UNIT1 = { matching: [] };
  await again.PracticeLive.ready('match');
  assert.equal(again.PRACTICE_UNIT1.matching[0].img, '');
  assert.equal(again.PRACTICE_UNIT1.matching[0].frame, null);
  assert.equal(again.PRACTICE_UNIT1.matching[0].plainPicture, true);
});

test('Elect 6A and 6B Memory Match uses the site copy of the published card', async () => {
  const units = ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'];
  const terms = ['first', 'second'];
  for (const term of terms) {
    for (const unit of units) {
      const chapter = unit.replace('unit', '');
      const file = 'media-drafts/elect-' + (term === 'first' ? '6a' : '6b') + '-ch' + chapter + '/picture.png';
      const github = 'https://raw.githubusercontent.com/keroro3a22/revision-flashcards-preview/96207c2e0957e91dab785aaa370b97ef31f22519/' + file;
      const stored = term === 'first' && (unit === 'unit2' || unit === 'unit3') ? github : '';
      const cardFrame = { x: 40.5, y: 50, z: 1.518, bg: '#ffffff' };
      const keptFrame = { x: 3, y: 4, z: 1.1, bg: '#dddddd' };
      const keptImg = stored || '../elect/thumb.png';
      const { supabase, seen } = clientFor({
        practice_items_live: {
          data: [
            { n: 1, level_name: 'easy', set_no: 1, published: { en: 'caring', zh: '有愛心的', img: stored, frame: { x: 12, y: 13, z: 1.2, bg: '#eeeeee' } } },
            { n: 2, level_name: 'easy', set_no: 1, published: { en: 'not a card', zh: '沒有', img: keptImg, frame: keptFrame } }
          ],
          error: null
        },
        lesson_cards_live: {
          data: [
            { unit_id: unit, track: 'grammar', n: 1, en: 'caring', img: 'media-drafts/grammar-only.png', img_frame: { x: 10, y: 10, z: 1.2, bg: '#111111' } },
            { unit_id: unit, track: 'vocab', n: 1, en: 'Caring', img: file, img_frame: cardFrame },
            { unit_id: 'unit9', track: 'vocab', n: 1, en: 'caring', img: 'media-drafts/wrong-unit.png', img_frame: cardFrame }
          ],
          error: null
        }
      });
      const window = open('?unit=' + unit + '&term=' + term, { book: 'longman', series: 'elect', level: 'p6', term: term, unit: unit });
      window.supabase = supabase;
      window['PRACTICE_UNIT' + chapter] = { matching: [] };
      await window.PracticeLive.ready('match');
      const items = window['PRACTICE_UNIT' + chapter].matching;
      assert.equal(items[0].img, SITE + file, term + ' ' + unit);
      assert.equal(items[0].img.indexOf('raw.githubusercontent.com'), -1);
      assert.deepEqual(JSON.parse(JSON.stringify(items[0].frame)), cardFrame);
      assert.equal(items[0].plainPicture, false);
      assert.equal(items[1].img, keptImg, term + ' ' + unit + ' miss');
      assert.deepEqual(items[1].frame, keptFrame);
      assert.equal(items[1].plainPicture, undefined);
      const cardsCall = seen.filter((entry) => entry.table === 'lesson_cards_live')[0];
      assert.deepEqual(cardsCall.calls, [
        ['book', 'longman'],
        ['series', 'elect'],
        ['term', term],
        ['level', 'p6'],
        ['unit_id', unit]
      ]);
    }
  }
});

test('Elect keeps the stored picture when the published card list fails, and a small card fills the square', async () => {
  const P = live();
  const caring = 'media-drafts/elect-6a-ch2/elect-6a-ch2-vocab-01-caring-1x1.png';
  const github = 'https://raw.githubusercontent.com/keroro3a22/revision-flashcards-preview/96207c2e0957e91dab785aaa370b97ef31f22519/' + caring;
  const shrunk = { x: 42, y: 43, z: 0.9, bg: '#ffffff' };
  const items = [
    { en: 'caring', img: github, frame: { x: 12, y: 13, z: 1.2, bg: '#eeeeee' } },
    { en: 'patient', img: '', frame: { x: 50, y: 50, z: 1, bg: '#ffffff' } }
  ];
  P.paintMatchPictures(items, [
    { unit_id: 'unit2', track: 'vocab', n: 1, en: 'caring', img: caring, img_frame: null },
    { unit_id: 'unit2', track: 'vocab', n: 2, en: 'patient', img: 'media-drafts/elect-6a-ch2/patient.png', img_frame: shrunk }
  ], 'unit2', SITE, true);
  assert.equal(items[0].img, SITE + caring);
  assert.equal(items[0].frame, null);
  assert.equal(items[0].plainPicture, true);
  assert.deepEqual(JSON.parse(JSON.stringify(items[1].frame)), { x: 50, y: 50, z: 1, bg: '#ffffff' });
  const box = require('../assets/img-frame.js').rect(items[1].frame, 1200, 1200, 1);
  assert.equal(box.left, 0);
  assert.equal(box.top, 0);
  assert.equal(box.width, 1200);
  assert.equal(box.height, 1200);

  const failed = clientFor({
    practice_items_live: {
      data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'caring', img: github, frame: { x: 12, y: 13, z: 1.2, bg: '#eeeeee' } } }],
      error: null
    },
    lesson_cards_live: { data: null, error: { message: 'unavailable' } }
  });
  const window = open('?unit=unit2&term=first', { book: 'longman', series: 'elect', level: 'p6', term: 'first', unit: 'unit2' });
  window.supabase = failed.supabase;
  window.PRACTICE_UNIT2 = { matching: [] };
  await window.PracticeLive.ready('match');
  assert.equal(window.PRACTICE_UNIT2.matching[0].img, github);
  assert.deepEqual(window.PRACTICE_UNIT2.matching[0].frame, { x: 12, y: 13, z: 1.2, bg: '#eeeeee' });
  assert.equal(window.PRACTICE_UNIT2.matching[0].plainPicture, undefined);
});

test('other books and other practice modes keep their own pictures', async () => {
  const expressRows = {
    data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'festival', img: '../express/thumb.png', frame: { x: 12, y: 13, z: 1.2, bg: '#eeeeee' } } }],
    error: null
  };
  const express = clientFor({ practice_items_live: expressRows });
  const expressWindow = open('?unit=unit1&term=first', { book: 'longman', series: 'mypearson-express', level: 'p6', term: 'first', unit: 'unit1' });
  expressWindow.supabase = express.supabase;
  expressWindow.PRACTICE_UNIT1 = { matching: [] };
  await expressWindow.PracticeLive.ready('match');
  assert.equal(expressWindow.PRACTICE_UNIT1.matching[0].img, '../express/thumb.png');
  assert.deepEqual(expressWindow.PRACTICE_UNIT1.matching[0].frame, { x: 12, y: 13, z: 1.2, bg: '#eeeeee' });
  assert.equal(expressWindow.PRACTICE_UNIT1.matching[0].plainPicture, undefined);
  assert.equal(express.seen.some((entry) => entry.table === 'lesson_cards_live'), false);

  const electYoungRows = {
    data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'festival', img: '../elect/thumb.png', frame: { x: 12, y: 13, z: 1.2, bg: '#eeeeee' } } }],
    error: null
  };
  const electYoung = clientFor({ practice_items_live: electYoungRows });
  const electYoungWindow = open('?unit=unit1&term=first', { book: 'longman', series: 'elect', level: 'p5', term: 'first', unit: 'unit1' });
  electYoungWindow.supabase = electYoung.supabase;
  electYoungWindow.PRACTICE_UNIT1 = { matching: [] };
  await electYoungWindow.PracticeLive.ready('match');
  assert.equal(electYoungWindow.PRACTICE_UNIT1.matching[0].img, '../elect/thumb.png');
  assert.equal(electYoung.seen.some((entry) => entry.table === 'lesson_cards_live'), false);

  const electTimed = clientFor({
    practice_items_live: {
      data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'caring', img: 'https://example.test/caring.png', frame: { x: 4, y: 5, z: 1 } } }],
      error: null
    }
  });
  const electTimedWindow = open('?unit=unit2&term=first', { book: 'longman', series: 'elect', level: 'p6', term: 'first', unit: 'unit2' });
  electTimedWindow.supabase = electTimed.supabase;
  electTimedWindow.PRACTICE_UNIT2 = { matching: [{ en: 'leave me', img: '../elect/old.png' }], timed: [] };
  await electTimedWindow.PracticeLive.ready('timed');
  assert.equal(electTimedWindow.PRACTICE_UNIT2.timed[0].img, 'https://example.test/caring.png');
  assert.equal(electTimedWindow.PRACTICE_UNIT2.matching[0].img, '../elect/old.png');
  assert.equal(electTimed.seen.some((entry) => entry.table === 'lesson_cards_live'), false);

  const timed = clientFor({
    practice_items_live: {
      data: [{ n: 1, level_name: 'easy', set_no: 1, published: { en: 'adopt a pet', img: '../unit1/thumb_01.jpg', frame: { x: 4, y: 5, z: 1 } } }],
      error: null
    }
  });
  const timedWindow = open('?unit=unit1&term=first', { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit1' });
  timedWindow.supabase = timed.supabase;
  timedWindow.PRACTICE_UNIT1 = { matching: [{ en: 'leave me', img: '../unit1/thumb_02.jpg' }], timed: [] };
  await timedWindow.PracticeLive.ready('timed');
  assert.equal(timedWindow.PRACTICE_UNIT1.timed[0].img, '../unit1/thumb_01.jpg');
  assert.equal(timedWindow.PRACTICE_UNIT1.matching[0].img, '../unit1/thumb_02.jpg');
  assert.equal(timed.seen.some((entry) => entry.table === 'lesson_cards_live'), false);

  const younger = clientFor({ practice_items_live: expressRows });
  const youngerWindow = open('?unit=unit1&term=first', { book: 'oxford', series: 'oxford', level: 'p4', term: 'first', unit: 'unit1' });
  youngerWindow.supabase = younger.supabase;
  youngerWindow.PRACTICE_UNIT1 = { matching: [] };
  await youngerWindow.PracticeLive.ready('match');
  assert.equal(youngerWindow.PRACTICE_UNIT1.matching[0].img, '../express/thumb.png');
  assert.equal(younger.seen.some((entry) => entry.table === 'lesson_cards_live'), false);
});

test('the match page shows a card frame and leaves an unframed card uncropped', () => {
  const html = fs.readFileSync(path.join(root, 'practice/match/index.html'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(root, 'practice/practice-live.js'), 'utf8');
  assert.match(html, /<base href="\.\.\/">/);
  assert.match(html, /practice-live\.js\?v=12/);
  assert.match(html, /plainPicture/);
  assert.match(html, /c\.img && window\.ImgFrame && !c\.plainPicture/);
  assert.match(html, /ImgFrame\.apply\([\s\S]*?,\s*1\)/);
  assert.match(html, /<span class="mcard-photo"><\/span>/);
  assert.equal(liveSrc.split('lesson_cards_live').length - 1, 1);
  assert.match(liveSrc, /mode !== 'match' \|\| !publishedMemory\(here\)/);
  assert.match(liveSrc, /useMatchCards\(unit, cards, electMemory\(here\)\)/);
  ['practice/fill/index.html', 'practice/letters/index.html', 'practice/timed/index.html'].forEach((file) => {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(page, /practice-live\.js\?v=8/);
    assert.doesNotMatch(page, /plainPicture/);
    assert.doesNotMatch(page, /lesson_cards_live/);
  });
});
