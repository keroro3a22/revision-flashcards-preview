const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadScripts } = require('./helpers');

const root = path.join(__dirname, '..');

test('sentence fill continues an unfinished set and rotates after it is finished', () => {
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
  same(F.resume({ set: 0, item: 9, finished: false }, sets), { set: 0, item: 2 });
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
  assert.match(letters, /F\.resume/);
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
  assert.match(letters, /practice-live\.js\?v=7/);
});
