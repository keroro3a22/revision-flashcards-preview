const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadScripts } = require('./helpers');

const root = path.join(__dirname, '..');

test('sentence fill restarts an unfinished set and rotates after it is finished', () => {
  const { window } = loadScripts(['practice/fill-sets.js']);
  const F = window.FillSets;
  const sets = F.group([
    { id: 'a', set: 1 },
    { id: 'b', set: 1 },
    { id: 'c', set: 2 },
    { id: 'd', set: 3 },
    { id: 'e' }
  ]);
  function same(actual, expected) {
    assert.equal(JSON.stringify(actual), JSON.stringify(expected));
  }
  assert.equal(sets.length, 3);
  same(sets[0].map(item => item.id), ['a', 'b', 'e']);
  same(F.resume(null, sets), { set: 0, item: 0 });
  same(F.resume({ set: 1, item: 0, finished: false }, sets), { set: 1, item: 0 });
  same(F.resume({ set: 1, item: 0, finished: true }, sets), { set: 2, item: 0 });
  same(F.resume({ set: 2, item: 0, finished: true }, sets), { set: 0, item: 0 });
  same(F.resume({ set: 0, item: 9, finished: false }, sets), { set: 0, item: 0 });
  same(F.resume({ set: 1, item: 4, finished: false }, sets), { set: 1, item: 0 });
  same(F.locate(sets, 'c'), { set: 1, item: 0 });
  const mem = { store: {}, getItem(k) { return this.store[k] || null; }, setItem(k, v) { this.store[k] = v; } };
  const storageKey = F.key('unit5', 'easy');
  assert.equal(storageKey, 'p6-fill-set-v1:unit5:easy');
  assert.equal(F.key('unit1', 'hard', 'letters'), 'p6-letters-set-v1:unit1:hard');
  assert.equal(F.several([{ set: 1 }, { set: 1 }, { id: 'plain' }]), false);
  assert.equal(F.several([{ set: 1 }, { set: 2 }]), true);
  F.write(mem, storageKey, { set: 1, item: 0, finished: false });
  same(F.read(mem, storageKey), { set: 1, item: 0, finished: false });
});

test('missing letters open the next set after a midway exit, including the first attempt', () => {
  const { window } = loadScripts(['practice/fill-sets.js']);
  const F = window.FillSets;
  const sets = F.group([
    { id: 'a', set: 1 },
    { id: 'b', set: 2 },
    { id: 'c', set: 3 },
    { id: 'd', set: 4 },
    { id: 'e', set: 5 }
  ]);
  function same(actual, expected) {
    assert.equal(JSON.stringify(actual), JSON.stringify(expected));
  }
  function visit(storage, key) {
    const place = F.resumeLetters(F.read(storage, key), sets);
    F.write(storage, key, { set: place.set, item: 0, finished: false });
    return place.set;
  }
  same(F.resumeLetters(null, sets), { set: 0, item: 0 });
  same(F.resumeLetters({ set: 0, item: 0, finished: false }, sets), { set: 1, item: 0 });
  same(F.resumeLetters({ set: 1, item: 3, finished: false }, sets), { set: 2, item: 0 });
  same(F.resumeLetters({ set: 0, item: 0, finished: true }, sets), { set: 1, item: 0 });
  same(F.resumeLetters({ set: 4, item: 0, finished: false }, sets), { set: 0, item: 0 });
  same(F.resumeLetters({ set: 4, item: 0, finished: true }, sets), { set: 0, item: 0 });
  same(F.resume({ set: 1, item: 0, finished: false }, sets), { set: 1, item: 0 });
  same(F.resume({ set: 1, item: 0, finished: true }, sets), { set: 2, item: 0 });

  const mem = { store: {}, getItem(k) { return this.store[k] || null; }, setItem(k, v) { this.store[k] = v; } };
  const easyKey = F.key('oxford:oxford:first:unit1', 'easy', 'letters');
  const hardKey = F.key('oxford:oxford:first:unit1', 'hard', 'letters');
  assert.equal(visit(mem, easyKey), 0);
  assert.equal(visit(mem, easyKey), 1);
  F.write(mem, easyKey, { set: 1, item: 0, finished: true });
  assert.equal(visit(mem, easyKey), 2);
  assert.equal(visit(mem, hardKey), 0);
  assert.equal(F.read(mem, easyKey).set, 2);
  F.write(mem, easyKey, { set: 4, item: 0, finished: false });
  assert.equal(visit(mem, easyKey), 0);
  assert.equal(visit(mem, easyKey), 1);

  const fillMem = { store: {}, getItem(k) { return this.store[k] || null; }, setItem(k, v) { this.store[k] = v; } };
  const fillKey = F.key('unit1', 'easy');
  const fillPlace = F.resume(F.read(fillMem, fillKey), sets);
  F.write(fillMem, fillKey, { set: fillPlace.set, item: 0, finished: false });
  same(F.resume(F.read(fillMem, fillKey), sets), { set: 0, item: 0 });
});

test('clicking Easy or Hard on the same missing letters page stays on that visit set', () => {
  const { window } = loadScripts(['practice/fill-sets.js']);
  const F = window.FillSets;
  const sets = F.group([
    { id: 'a', set: 1 },
    { id: 'b', set: 2 },
    { id: 'c', set: 3 },
    { id: 'd', set: 4 },
    { id: 'e', set: 5 }
  ]);
  function same(actual, expected) {
    assert.equal(JSON.stringify(actual), JSON.stringify(expected));
  }
  function memory() {
    return { store: {}, getItem(k) { return this.store[k] || null; }, setItem(k, v) { this.store[k] = v; } };
  }
  function page(storage) {
    const visitSets = {};
    return function open(mode, sameVisit) {
      const key = F.key('oxford:oxford:first:unit1', mode, 'letters');
      const progress = F.read(storage, key);
      const staySet = (sameVisit && Object.prototype.hasOwnProperty.call(visitSets, mode))
        ? visitSets[mode]
        : null;
      const place = F.resumeLettersVisit(progress, sets, staySet);
      visitSets[mode] = place.set;
      F.write(storage, key, { set: place.set, item: 0, finished: false });
      return place.set;
    };
  }

  same(F.resumeLettersVisit({ set: 0, item: 0, finished: false }, sets, 0), { set: 0, item: 0 });
  same(F.resumeLettersVisit({ set: 1, item: 0, finished: false }, sets, 1), { set: 1, item: 0 });
  same(F.resumeLettersVisit({ set: 0, item: 0, finished: false }, sets, null), { set: 1, item: 0 });
  same(F.resumeLettersVisit({ set: 1, item: 0, finished: true }, sets, 1), { set: 2, item: 0 });

  const mem = memory();
  const open = page(mem);
  assert.equal(open('easy', false), 0);
  assert.equal(open('easy', true), 0);
  assert.equal(open('hard', true), 0);
  assert.equal(open('easy', true), 0);
  assert.equal(open('hard', true), 0);
  const nextVisit = page(mem);
  assert.equal(nextVisit('easy', false), 1);
  assert.equal(nextVisit('hard', false), 1);
  assert.equal(nextVisit('easy', true), 1);

  const finished = memory();
  const finishOpen = page(finished);
  assert.equal(finishOpen('easy', false), 0);
  F.write(finished, F.key('oxford:oxford:first:unit1', 'easy', 'letters'), { set: 0, item: 0, finished: true });
  assert.equal(finishOpen('easy', true), 1);

  const letters = fs.readFileSync(path.join(root, 'practice/letters/index.html'), 'utf8');
  const abcLetters = fs.readFileSync(path.join(root, 'abc-tutoring/practice/letters/index.html'), 'utf8');
  [letters, abcLetters].forEach((html) => {
    assert.match(html, /openRound\(mode, false\)/);
    assert.match(html, /openRound\(m, true\)/);
    assert.match(html, /F\.resumeLettersVisit/);
    assert.match(html, /function setMode\(m\)/);
  });
});

test('abc-tutoring missing letters also open the next set after a midway exit', () => {
  const letters = fs.readFileSync(path.join(root, 'abc-tutoring/practice/letters/index.html'), 'utf8');
  const fill = fs.readFileSync(path.join(root, 'abc-tutoring/practice/fill/index.html'), 'utf8');
  assert.match(letters, /fill-sets\.js/);
  assert.match(letters, /F\.resumeLetters/);
  assert.doesNotMatch(letters, /F\.resume\(/);
  assert.match(fill, /F\.resume\(/);
  assert.doesNotMatch(fill, /resumeLetters/);
});

test('the fill page rotates sets without a picker and letters rotate only when a unit has several sets', () => {
  const fill = fs.readFileSync(path.join(root, 'practice/fill/index.html'), 'utf8');
  const letters = fs.readFileSync(path.join(root, 'practice/letters/index.html'), 'utf8');
  const match = fs.readFileSync(path.join(root, 'practice/match/index.html'), 'utf8');
  const timed = fs.readFileSync(path.join(root, 'practice/timed/index.html'), 'utf8');
  const live = fs.readFileSync(path.join(root, 'practice/practice-live.js'), 'utf8');
  assert.match(fill, /fill-sets\.js/);
  assert.match(fill, /PracticeLive\.ready\('fill'\)/);
  assert.match(fill, /F\.resume/);
  assert.doesNotMatch(fill, /Choose a set|set picker|<select[^>]*set/i);
  assert.match(letters, /fill-sets\.js/);
  assert.match(letters, /F\.several/);
  assert.match(letters, /F\.resumeLetters/);
  assert.doesNotMatch(letters, /F\.resume\(/);
  assert.match(fill, /F\.resume\(/);
  assert.doesNotMatch(fill, /resumeLetters/);
  assert.match(letters, /F\.key\(placeKey\(\), m, 'letters'\)/);
  assert.match(letters, /C\.shuffle\(list\)/);
  assert.doesNotMatch(letters, /Choose a set|set picker|<select[^>]*set/i);
  assert.doesNotMatch(match, /FillSets/);
  assert.doesNotMatch(timed, /FillSets/);
  const lettersAt = live.indexOf("if (mode === 'letters')");
  const lettersApply = live.slice(lettersAt, live.indexOf('return;', lettersAt));
  assert.match(lettersApply, /pack\.missingLetters = items/);
  assert.doesNotMatch(lettersApply, /delete item\.set/);
  assert.match(live.slice(live.indexOf('return;', lettersAt)), /delete item\.set/);
  assert.match(live, /set_no/);
  assert.match(live, /audio: letterAudio\(body\.audio\)/);
  assert.match(live, /if \(unit === 'mixed'\) return/);
  assert.match(live, /mode === 'letters'/);
  assert.match(live, /mode === 'match'/);
  assert.match(live, /mode === 'timed'/);
});

test('published letters audio is kept and resolved from the practice folder', () => {
  const { window } = loadScripts(['practice/practice-live.js']);
  const audio = window.PracticeLive.audioSrc;
  assert.equal(audio('../unit1/audio/audio_01.mp3'), '../unit1/audio/audio_01.mp3');
  assert.equal(
    audio('media-drafts/p6-elect-card-audio/elect-6a/u1-vocab-01.mp3'),
    '../media-drafts/p6-elect-card-audio/elect-6a/u1-vocab-01.mp3'
  );
  assert.equal(
    audio('../media-drafts/p6-elect-card-audio/elect-6a/u1-vocab-01.mp3'),
    '../media-drafts/p6-elect-card-audio/elect-6a/u1-vocab-01.mp3'
  );
  assert.equal(audio('https://example.com/a.mp3'), 'https://example.com/a.mp3');
  assert.equal(audio(''), '');
  const letters = fs.readFileSync(path.join(root, 'practice/letters/index.html'), 'utf8');
  assert.match(letters, /<base href="\.\.\/">/);
  assert.match(letters, /practice-live\.js\?v=8/);
});
