const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');
const { loadScripts } = require('./helpers');

const root = path.join(__dirname, '..');
const SITE = 'https://keroro3a22.github.io/revision-flashcards-preview/';

function studioApi() {
  const loaded = loadScripts(['practice/practice-live.js'], {
    location: { search: '' },
    document: {
      getElementsByTagName() {
        return [{ src: SITE + 'practice/practice-live.js?v=10' }];
      }
    }
  });
  loaded.window.STUDIO_TEST = true;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/studio.js'), 'utf8'), {
    window: loaded.window,
    console,
    localStorage: loaded.localStorage,
    Date,
    Math,
    URLSearchParams,
    location: { search: '' },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    document: {
      getElementById() { return null; },
      getElementsByTagName() { return []; },
      addEventListener() {}
    }
  }, { filename: 'assets/studio.js' });
  return loaded.window.RevisionStudio;
}

function place(overrides) {
  return Object.assign({
    book: 'oxford',
    series: 'oxford',
    level: 'p6',
    term: 'first',
    unit: 'unit5',
    section: 'practice',
    mode: 'match',
    kind: 'vocab',
    source: 'unit'
  }, overrides || {});
}

const worried = 'media-drafts/oxford-6a-cards-u5/oxford-6a-cards-u5-g11-worried-about-1x1.png';
const adopt = 'media-drafts/oxford-6a-cards-u1/oxford-6a-cards-u1-v01-adopt-a-pet-1x1.png';
const kimchi = 'media-drafts/oxford-6a-cards-u6/oxford-6a-cards-u6-v12-kimchi-1x1.png';
const typhoon = 'media-drafts/oxford-6a-cards-u2/oxford-6a-cards-u2-v06-a-typhoon-1x1.png';
const festival = 'media-drafts/oxford-6b-cards-u1/u1-vocab-01.png';

function cards() {
  return [
    { unit_id: 'unit5', track: 'vocab', n: 11, en: 'go on a cruise', img: 'media-drafts/oxford-6a-cards-u5/cruise.png' },
    { unit_id: 'unit5', track: 'grammar', n: 11, en: '{{b}}Worried about{{/b}}', img: worried, img_frame: { x: 50, y: 48, z: 1.1, bg: '#fff8ee' } },
    { unit_id: 'unit6', track: 'grammar', n: 1, en: 'worried about', img: 'media-drafts/oxford-6a-cards-u6/wrong.png' },
    { unit_id: 'unit5', track: 'vocab', n: 1, en: 'adopt a pet', img: adopt, img_frame: null },
    { unit_id: 'unit1', track: 'vocab', n: 1, en: 'adopt a pet', img: 'media-drafts/wrong-unit.png' },
    { unit_id: 'unit5', track: 'vocab', n: 12, en: 'kimchi', img: kimchi, img_frame: { x: 42, y: 43, z: 0.9, bg: '#ffffff' } },
    { unit_id: 'unit5', track: 'vocab', n: 6, en: 'a typhoon', img: typhoon, img_frame: { x: 36, y: 52, z: 1.036, bg: '#ffffff' } },
    { unit_id: 'unit1', track: 'vocab', n: 1, en: 'festival', img: festival, img_frame: null }
  ];
}

test('Oxford 6A and 6B studio Memory Match uses the published card for the same English', () => {
  const studio = studioApi();
  const draft = require('../assets/studio-draft.js');
  const frame = require('../assets/img-frame.js');
  const here = place();
  const second = place({ term: 'second', unit: 'unit1' });
  const list = cards();

  const worriedRow = {
    status: 'published',
    prompt: 'worried about',
    published: { en: 'worried about', img: '../unit5/thumb_27.png?v=2', frame: { x: 9, y: 8, z: 2 } }
  };
  const worriedPicture = studio.publishedMatchPicture(worriedRow, list, here);
  assert.equal(worriedPicture.src, worried);
  assert.equal(draft.mediaSrc(worriedPicture.src, here), worried);
  assert.equal(worriedPicture.src.indexOf('..'), -1);
  assert.equal(worriedPicture.plain, false);
  assert.deepEqual(worriedPicture.frame, { x: 50, y: 48, z: 1.1, bg: '#fff8ee' });

  const kimchiPicture = studio.publishedMatchPicture({
    status: 'published',
    prompt: 'kimchi',
    published: { en: 'Kimchi' }
  }, list, here);
  assert.equal(kimchiPicture.src, kimchi);
  assert.equal(kimchiPicture.plain, false);
  assert.deepEqual(JSON.parse(JSON.stringify(kimchiPicture.frame)), { x: 50, y: 50, z: 1, bg: '#ffffff' });
  const full = frame.rect(kimchiPicture.frame, 1200, 1200, 1);
  assert.equal(full.left, 0);
  assert.equal(full.top, 0);
  assert.equal(full.width, 1200);
  assert.equal(full.height, 1200);

  const typhoonPicture = studio.publishedMatchPicture({
    status: 'published',
    prompt: 'a typhoon',
    published: { en: 'a typhoon' }
  }, list, here);
  assert.equal(typhoonPicture.src, typhoon);
  assert.deepEqual(JSON.parse(JSON.stringify(typhoonPicture.frame)), { x: 48.3, y: 51.7, z: 1.036, bg: '#ffffff' });
  const zoomed = frame.rect(typhoonPicture.frame, 1200, 1200, 1);
  assert.ok(zoomed.left >= 0 && zoomed.top >= 0);
  assert.ok(zoomed.left + zoomed.width <= 1200 && zoomed.top + zoomed.height <= 1200);
  assert.ok(zoomed.width < 1200);

  const plain = studio.publishedMatchPicture({
    status: 'draft',
    prompt: 'adopt a pet',
    extra: { en: 'adopt a pet' }
  }, list, here);
  assert.equal(plain.src, adopt);
  assert.equal(plain.frame, null);
  assert.equal(plain.plain, true);

  const miss = studio.publishedMatchPicture({
    status: 'published',
    prompt: 'not in the book',
    published: { en: 'not in the book', img: '../unit5/thumb_99.png' }
  }, list, here);
  assert.equal(miss.src, '');
  assert.equal(miss.frame, null);
  assert.equal(miss.plain, true);

  const bookB = studio.publishedMatchPicture({
    status: 'published',
    prompt: 'festival',
    published: { en: 'festival', img: '../oxford-6b/u1-vocab-01-1x1.png' }
  }, list, second);
  assert.equal(bookB.src, festival);
  assert.equal(bookB.plain, true);
  assert.equal(bookB.frame, null);

  assert.equal(studio.publishedMatchPicture(worriedRow, list, place({ level: 'p5' })), null);
  assert.equal(studio.publishedMatchPicture(worriedRow, list, place({ book: 'longman', series: 'mypearson-express' })), null);
  assert.equal(studio.publishedMatchPicture(worriedRow, list, place({ book: 'longman', series: 'elect', level: 'p5' })), null);
  assert.equal(studio.publishedMatchPicture(worriedRow, list, place({ mode: 'timed' })), null);
  assert.equal(studio.publishedMatchPicture(worriedRow, list, place({ source: 'mixed', unit: 'mixed' })), null);
  assert.equal(studio.publishedMatchPicture(worriedRow, list, place({ section: 'revision' })), null);
});

test('saving or reframing Oxford Memory Match does not write the card picture or the old crop', () => {
  const studio = studioApi();
  const draft = require('../assets/studio-draft.js');
  const oldFrame = { x: 50.3, y: 48.1, z: 1.04, bg: '#ffffff' };
  const storedImg = '../unit5/thumb_27.png?v=2';
  const extra = { img: storedImg, frame: oldFrame, en: 'worried about', zh: '擔心', kind: 'match' };
  const snapshot = JSON.parse(JSON.stringify(extra));
  const cardPath = worried;
  const data = {
    img: cardPath,
    prompt: 'worried about',
    answer: '擔心',
    explain: '',
    options: '',
    level_name: 'easy'
  };
  const here = place();
  const kept = studio.matchExtraForSave(extra, data, here);
  assert.deepEqual(extra, snapshot);
  assert.equal(kept.img, storedImg);
  assert.deepEqual(kept.frame, oldFrame);
  assert.equal(kept.en, 'worried about');
  assert.equal(kept.zh, '擔心');
  const patch = draft.practicePatch({
    prompt: data.prompt,
    answer: data.answer,
    explain: '',
    options: '',
    level_name: 'easy'
  }, kept, 'published');
  assert.equal(patch.extra.img, storedImg);
  assert.deepEqual(patch.extra.frame, oldFrame);
  assert.equal(patch.published.img, storedImg);
  assert.deepEqual(patch.published.frame, oldFrame);
  assert.notEqual(patch.published.img, cardPath);
  assert.equal(studio.matchFrameForSave({ extra: extra }, { x: 50, y: 50, z: 1, bg: '#ffffff' }, cardPath, here), null);
  assert.deepEqual(extra, snapshot);

  const cleared = studio.matchExtraForSave(extra, Object.assign({}, data, { img: '' }), here);
  assert.equal(cleared.img, storedImg);
  assert.deepEqual(cleared.frame, oldFrame);

  const elect = place({ book: 'longman', series: 'elect' });
  const electExtra = { img: '../elect/thumb.png', frame: oldFrame, en: 'festival', zh: '節日' };
  const electSaved = studio.matchExtraForSave(electExtra, { img: 'elect/new.png', prompt: 'festival', answer: '節日' }, elect);
  assert.equal(electSaved.img, 'elect/new.png');
  assert.deepEqual(electSaved.frame, oldFrame);
  const electFrame = studio.matchFrameForSave({ extra: electExtra }, { x: 12, y: 13, z: 1.2, bg: '#eeeeee' }, 'elect/new.png', elect);
  assert.equal(electFrame.img, 'elect/new.png');
  assert.deepEqual(electFrame.frame, { x: 12, y: 13, z: 1.2, bg: '#eeeeee' });
  assert.equal(electExtra.img, '../elect/thumb.png');
});

test('Elect 6A and 6B studio Memory Match shows the published card and does not save it', () => {
  const studio = studioApi();
  const draft = require('../assets/studio-draft.js');
  const frame = require('../assets/img-frame.js');
  const units = ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'];
  const caring = 'media-drafts/elect-6a-ch2/elect-6a-ch2-vocab-01-caring-1x1.png';
  const github = 'https://raw.githubusercontent.com/keroro3a22/revision-flashcards-preview/96207c2e0957e91dab785aaa370b97ef31f22519/' + caring;
  const cardFrame = { x: 40.5, y: 50, z: 1.518, bg: '#ffffff' };
  const shrunk = { x: 42, y: 43, z: 0.9, bg: '#ffffff' };
  units.forEach((unit) => {
    ['first', 'second'].forEach((term) => {
      const chapter = unit.replace('unit', '');
      const file = 'media-drafts/elect-' + (term === 'first' ? '6a' : '6b') + '-ch' + chapter + '/picture.png';
      const stored = term === 'first' && (unit === 'unit2' || unit === 'unit3') ? github : '';
      const list = [
        { unit_id: unit, track: 'grammar', n: 1, en: 'caring', img: 'media-drafts/grammar-only.png', img_frame: { x: 10, y: 10, z: 1.2, bg: '#111111' } },
        { unit_id: unit, track: 'vocab', n: 1, en: 'Caring', img: file, img_frame: cardFrame }
      ];
      const here = place({ book: 'longman', series: 'elect', term: term, unit: unit });
      const shown = studio.publishedMatchPicture({
        status: 'published',
        prompt: 'caring',
        published: { en: 'caring', img: stored, frame: { x: 12, y: 13, z: 1.2, bg: '#eeeeee' } }
      }, list, here);
      assert.equal(shown.src, file, term + ' ' + unit);
      assert.equal(shown.src.indexOf('raw.githubusercontent.com'), -1);
      assert.equal(draft.mediaSrc(shown.src, here), file);
      assert.deepEqual(shown.frame, cardFrame);
      assert.equal(shown.plain, false);
      const zoomed = frame.rect(shown.frame, 1200, 1200, 1);
      assert.ok(zoomed.left >= 0 && zoomed.top >= 0);
      assert.ok(zoomed.left + zoomed.width <= 1200 && zoomed.top + zoomed.height <= 1200);
      assert.ok(zoomed.width < 1200);

      const miss = studio.publishedMatchPicture({
        status: 'published',
        prompt: 'not a card',
        published: { en: 'not a card', img: stored || '../elect/thumb.png' }
      }, list, here);
      assert.equal(miss, null, term + ' ' + unit + ' miss');
    });
  });

  const fullList = [
    { unit_id: 'unit2', track: 'vocab', n: 1, en: 'caring', img: caring, img_frame: shrunk },
    { unit_id: 'unit2', track: 'vocab', n: 2, en: 'patient', img: 'media-drafts/elect-6a-ch2/patient.png', img_frame: null }
  ];
  const here = place({ book: 'longman', series: 'elect', term: 'first', unit: 'unit2' });
  const filled = studio.publishedMatchPicture({
    status: 'published',
    prompt: 'caring',
    published: { en: 'caring', img: github }
  }, fullList, here);
  assert.equal(filled.src, caring);
  assert.deepEqual(JSON.parse(JSON.stringify(filled.frame)), { x: 50, y: 50, z: 1, bg: '#ffffff' });
  const full = frame.rect(filled.frame, 1200, 1200, 1);
  assert.equal(full.width, 1200);
  assert.equal(full.height, 1200);
  const plain = studio.publishedMatchPicture({
    status: 'draft',
    prompt: 'patient',
    extra: { en: 'patient' }
  }, fullList, here);
  assert.equal(plain.src, 'media-drafts/elect-6a-ch2/patient.png');
  assert.equal(plain.frame, null);
  assert.equal(plain.plain, true);

  const storedImg = github;
  const storedFrame = { x: 12, y: 13, z: 1.2, bg: '#eeeeee' };
  const extra = { img: storedImg, frame: storedFrame, en: 'caring', zh: '有愛心的', kind: 'match' };
  const snapshot = JSON.parse(JSON.stringify(extra));
  const kept = studio.matchExtraForSave(extra, {
    img: caring,
    prompt: 'caring',
    answer: '有愛心的'
  }, here, fullList);
  assert.deepEqual(extra, snapshot);
  assert.equal(kept.img, storedImg);
  assert.deepEqual(kept.frame, storedFrame);
  const patch = draft.practicePatch({
    prompt: 'caring',
    answer: '有愛心的',
    explain: '',
    options: '',
    level_name: 'easy'
  }, kept, 'published');
  assert.equal(patch.extra.img, storedImg);
  assert.deepEqual(patch.extra.frame, storedFrame);
  assert.equal(patch.published.img, storedImg);
  assert.deepEqual(patch.published.frame, storedFrame);
  assert.notEqual(patch.published.img, caring);
  assert.equal(studio.matchFrameForSave({
    status: 'published',
    prompt: 'caring',
    extra: extra,
    published: { en: 'caring' }
  }, { x: 50, y: 50, z: 1, bg: '#ffffff' }, caring, here, fullList), null);
  assert.deepEqual(extra, snapshot);

  assert.equal(studio.publishedMatchPicture({
    status: 'published',
    prompt: 'caring',
    published: { en: 'caring' }
  }, fullList, place({ book: 'longman', series: 'elect', level: 'p5', unit: 'unit2' })), null);
  assert.equal(studio.publishedMatchPicture({
    status: 'published',
    prompt: 'caring',
    published: { en: 'caring' }
  }, fullList, place({ book: 'longman', series: 'elect', mode: 'timed', unit: 'unit2' })), null);
  assert.equal(studio.publishedMatchPicture({
    status: 'published',
    prompt: 'caring',
    published: { en: 'caring' }
  }, fullList, place({ book: 'longman', series: 'elect', section: 'revision', unit: 'unit2' })), null);
  assert.equal(studio.usesPublishedMatchCards(place({ book: 'longman', series: 'elect', term: 'second', unit: 'unit6' })), true);
  assert.equal(studio.usesPublishedMatchCards(place({ book: 'oxford', series: 'oxford' })), true);
  assert.equal(studio.usesPublishedMatchCards(place({ book: 'oxford', level: 'p5' })), false);
});

test('the studio asks for the same published cards as the student Memory Match', () => {
  const src = fs.readFileSync(path.join(root, 'assets/studio.js'), 'utf8');
  const live = fs.readFileSync(path.join(root, 'practice/practice-live.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'studio/index.html'), 'utf8');
  const loader = src.slice(src.indexOf('function loadMatchCards'), src.indexOf('function load('));
  assert.match(loader, /lesson_cards_live/);
  assert.match(loader, /\.select\('unit_id,track,n,en,img,img_frame'\)/);
  assert.match(loader, /\.eq\('book', here\.book\)/);
  assert.match(loader, /\.eq\('series', here\.series\)/);
  assert.match(loader, /\.eq\('term', here\.term\)/);
  assert.match(loader, /\.eq\('level', here\.level\)/);
  assert.match(loader, /\.eq\('unit_id', here\.unit\)/);
  assert.doesNotMatch(loader, /eq\('track'/);
  assert.match(src, /paintMatchPictures/);
  assert.match(html, /practice\/practice-live\.js\?v=11/);
  assert.match(html, /assets\/studio\.js\?v=78/);
  assert.match(src, /publishedMemory\(here\)/);
  assert.match(src, /electMemory\(here\)/);
  assert.equal(live.split('lesson_cards_live').length - 1, 1);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'practice/match/index.html'), 'utf8'), /studio\.js/);
});
