const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const sql = fs.readFileSync('supabase/migrations/20261109120000_lesson_cards.sql', 'utf8');
const studio = fs.readFileSync('assets/studio.js', 'utf8');
const live = fs.readFileSync('assets/lesson-live.js', 'utf8');

test('lesson cards are one row per book, series, term, level, unit, and number', () => {
  assert.match(sql, /unique \(book, series, term, level, unit_id, n\)/);
  assert.match(sql, /series in \('mypearson-express', 'elect'\)/);
  assert.match(sql, /term in \('first', 'second'\)/);
  assert.match(sql, /lesson_cards_live/);
  assert.match(sql, /status = 'published'/);
  assert.match(sql, /revoke all on public\.lesson_cards from anon/);
  assert.equal((sql.match(/\('oxford', 'oxford', 'first', 'p6', 'unit1',/g) || []).length, 10);
});

test('practice questions are stored by mode', () => {
  const practice = fs.readFileSync('supabase/migrations/20261110120000_lesson_tracks_and_practice.sql', 'utf8');
  assert.match(practice, /practice_items/);
  assert.match(practice, /'fill', 'letters', 'match', 'timed', 'story', 'chat', 'join', 'boss'/);
  assert.match(practice, /track in \('vocab', 'grammar'\)/);
});

test('the public page asks for the published series and term', () => {
  ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'].forEach((unit) => {
    const html = fs.readFileSync(unit + '/index.html', 'utf8');
    assert.match(html, /data-book="oxford" data-series="oxford" data-level="p6" data-term="first"/);
    assert.match(html, new RegExp('data-track="vocab" data-unit="' + unit + '"'));
    assert.match(html, /let CARDS/);
    assert.match(html, /function renderLesson/);
    assert.match(html, /window\.applyLessonCards/);
    assert.match(html, /lesson-live\.js\?v=20/);
    assert.match(html, /window\.renderLesson = renderLesson/);
    assert.doesNotMatch(html, /renderLesson\(\);\nwindow\.applyLessonCards/);
    assert.match(html, /card\.highlight_adv \|\| card\.highlight/);
  });
  assert.match(live, /SUPABASE_PUBLIC/);
  assert.match(live, /\.eq\('series', series\)/);
  assert.match(live, /\.eq\('term', term\)/);
  assert.match(live, /cutout/);
  assert.match(live, /highlight_adv/);
  assert.match(live, /funfact_on,funfact_text,funfact_img,funfact_frame/);
  assert.match(live, /className = 'funfact-btn'/);
  assert.match(live, /text\.indexOf\('oxford-6b\/'\) === 0/);
});

test('a revision card hides the play icon when it has no audio', () => {
  ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'].forEach((unit) => {
    ['index.html', 'grammar/index.html'].forEach((file) => {
      const html = fs.readFileSync(unit + '/' + file, 'utf8');
      assert.match(html, /const audio = String\(card\.audio \|\| ''\)\.trim\(\)/, unit + '/' + file);
      assert.match(html, /if \(audio\)/, unit + '/' + file);
      assert.match(html, /article\.classList\.add\('no-audio'\)/, unit + '/' + file);
      assert.match(html, /lbPlay\.hidden = !String\(card\.audio \|\| ''\)\.trim\(\)/, unit + '/' + file);
    });
  });
  assert.match(studio, /if \(!src\) return cell/);
  assert.match(fs.readFileSync('assets/unit.css', 'utf8'), /\.card\.no-audio \.top \{ padding-right: 0\.85rem; \}/);
});

test('the studio edits the same place and publishes a snapshot', () => {
  assert.match(studio, /mypearson-express/);
  assert.match(studio, /elect/);
  assert.match(studio, /Living Oxford English/);
  assert.match(studio, /Primary Longman Express/);
  assert.match(studio, /Primary Longman Elect/);
  assert.match(studio, /Book A/);
  assert.match(studio, /Book B/);
  assert.doesNotMatch(studio, /上學期|下學期/);
  assert.match(studio, /New draft|studio-new/);
  assert.match(studio, /Drafts to check|filter-review/);
  assert.match(studio, /Students do not see it yet/);
  const draft = fs.readFileSync('assets/studio-draft.js', 'utf8');
  assert.match(draft, /status: 'draft'/);
  assert.match(draft, /published: null/);
  assert.match(draft, /patch\.published = Object\.assign\(\{\}, data\)/);
  assert.doesNotMatch(studio, /data\.highlight = data\.en/);
  assert.match(studio, /contentEditable = 'true'/);
  assert.match(studio, /\['ex_en', 'ex_zh'\]/);
  assert.match(studio, /\['adv_en', 'adv_zh'\]/);
  assert.match(studio, /Change photo/);
  assert.match(studio, /RevisionStudioLibrary\.open/);
  assert.doesNotMatch(studio, /type = 'file'/);
  assert.match(studio, /SUPABASE_PUBLIC/);
  assert.match(studio, /is_content_editor/);
  assert.match(studio, /Back to website|revision-studio-from/);
  const page = fs.readFileSync('studio/index.html', 'utf8');
  assert.match(page, />Back to website</);
  assert.doesNotMatch(page, /<th>Highlight<\/th>/);
  assert.match(studio, /Highlight this/);
  const css = fs.readFileSync('assets/studio.css', 'utf8');
  assert.match(css, /\.studio-pair:focus-within \.studio-mark \{ display: block; \}/);
  assert.match(css, /\.studio-scroll \{[^}]*overflow-x:\s*auto/);
  assert.match(css, /body\.studio-page \{[^}]*overflow-x:\s*clip/);
  assert.match(css, /min-width: 94\.9rem/);
  assert.match(css, /label\[hidden\] \{ display: none; \}/);
  assert.match(studio, /data\.highlight = row && row\.highlight/);
  assert.match(page, /Example<br>例句/);
  assert.match(page, /Advanced<br>進階例句/);
  assert.doesNotMatch(page, />Video</);
  assert.doesNotMatch(page, />Audio</);
  assert.doesNotMatch(studio, /pathCell\('audio'/);
  assert.match(studio, /data\.audio = row && row\.audio/);
  const head = page.slice(page.indexOf('<thead'), page.indexOf('</thead>'));
  assert.match(page, /id="filter-section"/);
  assert.match(page, /id="filter-mode"/);
  assert.match(page, /id="studio-new"/);
  assert.match(page, /id="filter-review"/);
  assert.match(page, /Drafts to check/);
  assert.match(fs.readFileSync('practice/practice-live.js', 'utf8'), /RevisionPlace\.read/);
  assert.match(fs.readFileSync('supabase/migrations/20261110143000_practice_boss_mixed.sql', 'utf8'), /'mixed'/);
  assert.match(studio, /Sentence fill-in/);
  assert.match(studio, /Story/);
  assert.match(studio, /Mixed topic/);
  assert.match(studio, /published/);
  assert.ok(head.indexOf('>#<') < head.indexOf('>Photo<'));
  const render = studio.slice(studio.indexOf('function render'), studio.indexOf('function readRow'));
  assert.ok(render.indexOf("number.className = 'is-num'") < render.indexOf('photoCell(row)'));
  assert.doesNotMatch(studio, /pathCell\('video'/);
  assert.match(fs.readFileSync('assets/account.js', 'utf8'), /id = 'edit-lessons'/);
  assert.match(fs.readFileSync('assets/account.js', 'utf8'), /revision-studio-from/);
  assert.match(fs.readFileSync('supabase/migrations/20261109140000_cynthia_editor.sql', 'utf8'), /cynthiasumyi/);
});

test('a chosen phrase is marked in the example and left alone when the words differ', () => {
  const start = studio.indexOf('function escapeHtml');
  const end = studio.indexOf('function paintField');
  const highlightHtml = new Function(studio.slice(start, end) + '\nreturn highlightHtml;')();
  assert.equal(
    highlightHtml('The girl does voluntary work at the elderly home.', 'does voluntary work'),
    'The girl <span class="studio-hl">does voluntary work</span> at the elderly home.'
  );
  assert.equal(highlightHtml('the disaster injured people nearby.', 'injure people'), 'the disaster injured people nearby.');
  assert.equal(highlightHtml('<b>', ''), '&lt;b&gt;');
  assert.equal(
    highlightHtml('Yesterday she did voluntary work.', 'does voluntary work\ndid voluntary work'),
    'Yesterday she <span class="studio-hl">did voluntary work</span>.'
  );
  assert.equal(
    highlightHtml('Tom would rather go rock climbing than play air hockey.', 'would rather | than'),
    'Tom <span class="studio-hl">would rather</span> go rock climbing <span class="studio-hl">than</span> play air hockey.'
  );
});

test('a highlight marks whole English words, including phrases and punctuation', () => {
  const cases = [
    [
      'You can either make a card or bake some biscuits for the sale.',
      'either\nor',
      'You can <span class="CLASS">either</span> make a card <span class="CLASS">or</span> bake some biscuits for the sale.'
    ],
    [
      'We sell flags on Saturday morning or after school.',
      'or',
      'We sell flags on Saturday morning <span class="CLASS">or</span> after school.'
    ],
    [
      'I will neither wait nor call, so you can either write or visit.',
      'either\nor',
      'I will neither wait nor call, so you can <span class="CLASS">either</span> write <span class="CLASS">or</span> visit.'
    ],
    [
      'Cake or, tea or. Juice or? Coffee or!',
      'or',
      'Cake <span class="CLASS">or</span>, tea <span class="CLASS">or</span>. Juice <span class="CLASS">or</span>? Coffee <span class="CLASS">or</span>!'
    ],
    [
      'Say "or" and \'or\' and “or” and ‘or’ now.',
      'or',
      'Say "<span class="CLASS">or</span>" and \'<span class="CLASS">or</span>\' and “<span class="CLASS">or</span>” and ‘<span class="CLASS">or</span>’ now.'
    ],
    [
      'Shall we bake a cake?',
      'Shall we',
      '<span class="CLASS">Shall we</span> bake a cake?'
    ],
    [
      'Shall we, please?',
      'Shall we',
      '<span class="CLASS">Shall we</span>, please?'
    ],
    [
      'I want to be a cook.',
      'want to be',
      'I <span class="CLASS">want to be</span> a cook.'
    ],
    [
      'I want to become a cook.',
      'want to be',
      'I want to become a cook.'
    ],
    [
      'You can EITHER stay OR go for a walk this morning.',
      'either\nor',
      'You can <span class="CLASS">EITHER</span> stay <span class="CLASS">OR</span> go for a walk this morning.'
    ],
    [
      'Room 2or and or2 stay plain, but or stays marked.',
      'or',
      'Room 2or and or2 stay plain, but <span class="CLASS">or</span> stays marked.'
    ]
  ];
  function expectMarked(html, className) {
    return html.replaceAll('CLASS', className);
  }
  ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'].forEach((unit) => {
    ['index.html', 'grammar/index.html'].forEach((file) => {
      const page = fs.readFileSync(unit + '/' + file, 'utf8');
      const start = page.indexOf('function hl(text, target)');
      const end = page.indexOf('function playCard');
      const hl = new Function(page.slice(start, end) + '\nreturn hl;')();
      cases.forEach((row) => {
        assert.equal(hl(row[0], row[1]), expectMarked(row[2], 'hl'), unit + '/' + file);
      });
    });
  });
  const start = studio.indexOf('function escapeHtml');
  const end = studio.indexOf('function paintField');
  const highlightHtml = new Function(studio.slice(start, end) + '\nreturn highlightHtml;')();
  cases.forEach((row) => {
    assert.equal(highlightHtml(row[0], row[1]), expectMarked(row[2], 'studio-hl'));
  });
});

test('styled sentences still render while highlights stay on whole words', () => {
  const cases = [
    [
      '{{b}}morning{{/b}}',
      '',
      '<span class="STYLE-b">morning</span>'
    ],
    [
      'We sell flags on Saturday {{b}}morning{{/b}} or after school.',
      'or',
      'We sell flags on Saturday <span class="STYLE-b">morning</span> <span class="STYLE-h">or</span> after school.'
    ],
    [
      'You can either make a card {{b}}or{{/b}} bake some biscuits for the sale.',
      'either\nor',
      'You can <span class="STYLE-h">either</span> make a card <span class="STYLE-h STYLE-b">or</span> bake some biscuits for the sale.'
    ],
    [
      'You can either make a card or bake some biscuits {{b}}for{{/b}} the sale.',
      'either\nor',
      'You can <span class="STYLE-h">either</span> make a card <span class="STYLE-h">or</span> bake some biscuits <span class="STYLE-b">for</span> the sale.'
    ],
    [
      'I {{b}}want to become{{/b}} a cook.',
      'want to be',
      'I <span class="STYLE-b">want to become</span> a cook.'
    ],
    [
      '{{i}}Shall we{{/i}}, please?',
      'Shall we',
      '<span class="STYLE-h STYLE-i">Shall we</span>, please?'
    ],
    [
      'See {{u}}want to be{{/u}} there.',
      'want to be',
      'See <span class="STYLE-h STYLE-u">want to be</span> there.'
    ],
    [
      'Call {{s}}or{{/s}} now.',
      'or',
      'Call <span class="STYLE-h STYLE-s">or</span> now.'
    ],
    [
      'H{{sub}}2{{/sub}}O or water',
      'or',
      'H<span class="STYLE-sub">2</span>O <span class="STYLE-h">or</span> water'
    ],
    [
      'x{{sup}}2{{/sup}} or y',
      'or',
      'x<span class="STYLE-sup">2</span> <span class="STYLE-h">or</span> y'
    ],
    [
      'Cake {{b}}or{{/b}}, tea {{i}}or{{/i}}. Juice or? Coffee or!',
      'or',
      'Cake <span class="STYLE-h STYLE-b">or</span>, tea <span class="STYLE-h STYLE-i">or</span>. Juice <span class="STYLE-h">or</span>? Coffee <span class="STYLE-h">or</span>!'
    ]
  ];
  function expectStyled(html, names) {
    return html
      .replaceAll('STYLE-sub', names.sub)
      .replaceAll('STYLE-sup', names.sup)
      .replaceAll('STYLE-h', names.h)
      .replaceAll('STYLE-b', names.b)
      .replaceAll('STYLE-i', names.i)
      .replaceAll('STYLE-u', names.u)
      .replaceAll('STYLE-s', names.s);
  }
  const student = { h: 'hl', b: 'is-bold', i: 'is-italic', u: 'is-underline', s: 'is-strike', sub: 'is-sub', sup: 'is-sup' };
  const studioNames = { h: 'studio-hl', b: 'studio-bold', i: 'studio-italic', u: 'studio-underline', s: 'studio-strike', sub: 'studio-sub', sup: 'studio-sup' };
  ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'].forEach((unit) => {
    ['index.html', 'grammar/index.html'].forEach((file) => {
      const page = fs.readFileSync(unit + '/' + file, 'utf8');
      const start = page.indexOf('function styledSentence');
      const end = page.indexOf('function playCard');
      const hl = new Function(page.slice(start, end) + '\nreturn hl;')();
      cases.forEach((row) => {
        assert.equal(hl(row[0], row[1]), expectStyled(row[2], student), unit + '/' + file + ' ' + row[0]);
      });
    });
  });
  const start = studio.indexOf('function cellText');
  const end = studio.indexOf('function rowById');
  const richHtml = new Function(studio.slice(start, end) + '\nreturn richHtml;')();
  cases.forEach((row) => {
    assert.equal(richHtml(row[0], row[1]), expectStyled(row[2], studioNames), row[0]);
  });
});
