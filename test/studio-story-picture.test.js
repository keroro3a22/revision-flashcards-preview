const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('path');
const vm = require('vm');
const { loadScripts } = require('./helpers');

function studioApi() {
  const loaded = loadScripts(['assets/img-frame.js']);
  loaded.window.STUDIO_TEST = true;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/studio.js'), 'utf8'), {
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

function row(img, extra) {
  return {
    id: extra && extra.id,
    status: extra && extra.status,
    extra: Object.assign({ item: Object.assign({ parts: ['The ', '____', ' is ready.'], answer: ['cake'] }, img ? { img: img } : {}) }, extra && extra.extra),
    published: extra && extra.published
  };
}

test('a story set with one picture stays one picture when a new question has none', () => {
  const studio = studioApi();
  const shared = studio.storyPictureShare([
    row('illust/story.png'),
    row('illust/story.png', { extra: { item: { img: 'illust/story.png', frame: { x: 50, y: 50, z: 1, bg: '#ffffff' } } } }),
    row(''),
    { extra: { item: {} }, published: null }
  ]);
  assert.equal(shared.shared, true);
  assert.equal(shared.pending, false);
  assert.equal(shared.picture.src, 'illust/story.png');
  assert.equal(shared.picture.kind, 'item');
});

test('a blank story set still has one picture to choose', () => {
  const studio = studioApi();
  const shared = studio.storyPictureShare([
    { extra: { item: {} } },
    { extra: { set: 1, item: { img: '   ' } } }
  ]);
  assert.equal(shared.shared, true);
  assert.equal(shared.picture.src, '');
});

test('different story pictures keep a picture on each question', () => {
  const studio = studioApi();
  const shared = studio.storyPictureShare([
    row('illust/one.png'),
    row('illust/two.png'),
    row('')
  ]);
  assert.equal(shared.shared, false);
  assert.equal(shared.pending, true);
  assert.deepEqual(Array.from(shared.urls), ['illust/one.png', 'illust/two.png']);
});

test('a different crop keeps the picture on each question', () => {
  const studio = studioApi();
  const shared = studio.storyPictureShare([
    row('illust/story.png'),
    row('illust/story.png', { extra: { item: { img: 'illust/story.png', frame: { x: 50.3, y: 50.2, z: 1, bg: '#ffffff' } } } })
  ]);
  assert.equal(shared.shared, false);
  assert.equal(shared.pending, false);
});

test('the same picture file at different addresses counts as one picture', () => {
  const studio = studioApi();
  const urls = [1, 2, 3, 4, 5, 6, 7].map(function (n) {
    return 'https://example.test/library/copy-' + n + '-IMG_6097.png';
  });
  const share = studio.storyPictureShare(urls.map(function (url) { return row(url); }));
  assert.equal(share.shared, false);
  assert.equal(share.pending, true);
  const hashes = {};
  urls.forEach(function (url) { hashes[url] = '392fbf71dbeb1a44'; });
  const decided = studio.storyDigestDecision(share, hashes);
  assert.equal(decided.shared, true);
  assert.equal(decided.pending, false);
  assert.equal(decided.picture.kind, 'item');
  assert.equal(studio.storyDigestDecision(share, { [urls[0]]: 'aaa', [urls[1]]: 'bbb' }).shared, false);
  const unfinished = {};
  unfinished[urls[0]] = 'aaa';
  assert.equal(studio.storyDigestDecision(share, unfinished).pending, true);
  assert.equal(studio.storyFilesMatch(['']), false);
  assert.equal(studio.storyFilesMatch(['abc', 'abc']), true);
});

test('changing the story picture writes that picture onto every question', () => {
  const studio = studioApi();
  const published = {
    id: 7,
    status: 'published',
    extra: { set: 1, meta: { sub: 'Kitchen' }, item: { img: 'old-a.png', parts: ['Stir the ', '____'], answer: ['soup'] } },
    published: { set: 1, meta: { sub: 'Kitchen', hero: 'leave-this.jpg' }, item: { img: 'old-a.png', parts: ['Stir the ', '____'], answer: ['soup'] } }
  };
  const draft = {
    id: 8,
    status: 'draft',
    extra: { set: 1, item: {} },
    published: null
  };
  const patches = studio.storySetPatches([published, draft], { src: '  new.png  ', frame: null, kind: 'item' });
  assert.equal(patches.length, 2);
  assert.equal(patches[0].extra.item.img, 'new.png');
  assert.equal(patches[0].extra.item.frame, null);
  assert.deepEqual(patches[0].extra.item.parts, ['Stir the ', '____']);
  assert.equal(patches[0].extra.meta.sub, 'Kitchen');
  assert.equal(patches[0].extra.meta.hero, undefined);
  assert.equal(patches[0].published.item.img, 'new.png');
  assert.deepEqual(patches[0].published.item.parts, ['Stir the ', '____']);
  assert.equal(patches[0].published.meta.hero, 'leave-this.jpg');
  assert.equal(patches[0].published.meta.sub, 'Kitchen');
  assert.equal(patches[1].extra.item.img, 'new.png');
  assert.equal(Object.prototype.hasOwnProperty.call(patches[1], 'published'), false);
  assert.equal(published.published.item.img, 'new.png');
  assert.equal(draft.extra.item.img, 'new.png');
});

test('student story and boss still read each question picture', () => {
  const root = path.join(__dirname, '..');
  const story = fs.readFileSync(path.join(root, 'practice/grammar/unit3-story/index.html'), 'utf8');
  const boss = fs.readFileSync(path.join(root, 'practice/grammar/boss/index.html'), 'utf8');
  assert.match(story, /art\.src = s\.img/);
  assert.match(boss, /it\.img/);
  const html = fs.readFileSync(path.join(root, 'studio/index.html'), 'utf8');
  assert.match(html, /id="chat-photo"/);
  assert.match(html, /assets\/studio\.js\?v=80/);
  const js = fs.readFileSync(path.join(root, 'assets/studio.js'), 'utf8');
  const save = js.slice(js.indexOf('function storyPicturePatch'), js.indexOf('function storySetPatches'));
  assert.equal(save.includes('hero'), false);
  assert.match(js, /mode === 'boss'/);
});
