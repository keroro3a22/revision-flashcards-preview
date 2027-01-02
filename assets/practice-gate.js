/* Practice for a priced book opens after that account pays.
   A page without a payment goes to the pay page. Paying opens the chosen practice. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PracticeGate = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var PASS = 'practice-pass';
  var EDITOR = 'practice-editor';

  function bare(value) {
    var path = String(value || '').split('?')[0].split('#')[0];
    path = path.replace(/\/index\.html$/i, '').replace(/\.html$/i, '');
    path = path.replace(/^\/+/, '').replace(/\/+$/, '');
    try {
      if (typeof window !== 'undefined' && window.DemoAccount && window.DemoAccount.stripCenter) {
        path = window.DemoAccount.stripCenter(path) || path;
      }
    } catch (e) {}
    if (path === 'abc-tutoring') return '';
    if (path.indexOf('abc-tutoring/') === 0) path = path.slice('abc-tutoring/'.length);
    return path;
  }

  function isPractice(value) {
    var path = bare(value);
    return path === 'practice' || path.indexOf('practice/') === 0;
  }

  function isBoss(value) {
    return bare(value) === 'practice/grammar/boss';
  }

  function isHub(value) {
    var path = bare(value);
    if (path === 'practice' || path === 'practice/grammar/grammar-hub' || path === 'practice/grammar/practice-entry') return true;
    return /^practice\/grammar\/unit[1-6]-hub$/.test(path);
  }

  function hubFor(value) {
    if (!isPractice(value)) return '';
    var path = bare(value);
    if (isHub(value)) {
      if (path === 'practice') {
        var asked = unitFrom(value);
        return asked ? 'practice/?unit=' + asked : 'practice/';
      }
      return path + '/';
    }
    var game = path.match(/^practice\/grammar\/(unit[1-6])-/);
    if (game) return 'practice/grammar/' + game[1] + '-hub/';
    if (path.indexOf('practice/grammar/') === 0) return 'practice/grammar/grammar-hub/';
    var unit = unitFrom(value);
    if (!/^unit[1-6]$/.test(unit)) unit = 'unit1';
    return 'practice/?unit=' + unit;
  }

  function practiceReturn(value) {
    var next = String(value || '').trim();
    if (!next || next.length > 500) return '';
    if (next.indexOf('..') !== -1 || next.indexOf('\\') !== -1 || next.indexOf('//') !== -1) return '';
    if (/[\s<>"']/.test(next)) return '';
    if (next.charAt(0) === '/') return '';
    try {
      if (typeof window !== 'undefined' && window.DemoAccount && window.DemoAccount.stripCenter) {
        next = window.DemoAccount.stripCenter(next) || next;
      }
    } catch (e2) {}
    if (next.indexOf('abc-tutoring/') === 0) next = next.slice('abc-tutoring/'.length);
    if (!isPractice(next)) return '';
    return next;
  }

  function unitFrom(value) {
    var text = String(value || '');
    var query = '';
    var mark = text.indexOf('?');
    if (mark !== -1) query = text.slice(mark + 1).split('#')[0];
    var found = '';
    query.split('&').forEach(function (pair) {
      if (!pair) return;
      var bits = pair.split('=');
      var key = '';
      var raw = bits.slice(1).join('=');
      try { key = decodeURIComponent(bits[0] || ''); } catch (e) { key = bits[0] || ''; }
      if (key !== 'unit') return;
      try { found = decodeURIComponent(raw); } catch (e2) { found = raw; }
    });
    if (/^unit[1-6]$/.test(found)) return found;
    var named = bare(text).match(/^practice\/grammar\/(unit[1-6])-/);
    return named ? named[1] : '';
  }

  function unitForPay(value, storage) {
    var found = unitFrom(value);
    if (found) return found;
    try {
      var data = JSON.parse(storage.getItem('revision-place-v1') || 'null');
      if (data && /^unit[1-6]$/.test(data.unit)) return data.unit;
    } catch (e) {}
    return 'unit1';
  }

  function queryValue(value, key) {
    var text = String(value || '');
    var mark = text.indexOf('?');
    if (mark === -1) return '';
    var found = '';
    text.slice(mark + 1).split('#')[0].split('&').forEach(function (pair) {
      if (!pair) return;
      var bits = pair.split('=');
      var name = '';
      try { name = decodeURIComponent(bits[0] || ''); } catch (e) { name = bits[0] || ''; }
      if (name !== key) return;
      try { found = decodeURIComponent(bits.slice(1).join('=') || ''); } catch (e2) { found = bits.slice(1).join('=') || ''; }
    });
    return found;
  }

  function unitNumber(unit) {
    var match = String(unit || '').match(/^unit([1-6])$/);
    return match ? Number(match[1]) : 1;
  }

  function salePlace(here, storage) {
    var saved = null;
    try { saved = JSON.parse(storage && storage.getItem('revision-place-v1') || 'null'); } catch (e) {}
    var elect = !!(saved && saved.book === 'longman' && saved.series === 'elect' && (saved.level === 'p5' || saved.level === 'p6'));
    var oxford = !!(saved && saved.book === 'oxford' && saved.series === 'oxford' && (saved.level === 'p5' || saved.level === 'p6'));
    var live = elect || oxford;
    var demo = false;
    try { demo = !!(typeof DemoAccount !== 'undefined' && DemoAccount.active && DemoAccount.active()); } catch (e) {}
    var asked = queryValue(here, 'term');
    var term = asked === 'first' || asked === 'second'
      ? asked
      : (saved && (saved.term === 'first' || saved.term === 'second') ? saved.term : 'first');
    var named = unitFrom(here);
    var boss = isBoss(here);
    var general = !named && !boss && isHub(here);
    var unit = named || unitForPay(here, storage);
    return {
      book: demo && saved && saved.book ? saved.book : (elect ? 'longman' : 'oxford'),
      series: demo && saved && saved.series ? saved.series : (elect ? 'elect' : 'oxford'),
      level: demo && saved && saved.level ? saved.level : (live ? saved.level : 'p6'),
      term: term,
      unit: /^unit[1-6]$/.test(unit) ? unit : 'unit1',
      unitNumber: (boss || general) ? 0 : unitNumber(unit)
    };
  }

  function payQuery(unit, next) {
    var place = unit && typeof unit === 'object' ? unit : null;
    var safeUnit = place ? place.unit : unit;
    if (!/^unit[1-6]$/.test(safeUnit)) safeUnit = 'unit1';
    var book = place && place.book === 'longman' ? 'longman' : 'oxford';
    var series = book === 'longman' ? 'elect' : 'oxford';
    var level = place && place.level === 'p5' ? 'p5' : 'p6';
    var term = place && place.term === 'second' ? 'second' : 'first';
    var back = next || '';
    return 'pay/?book=' + book + '&series=' + series + '&level=' + level + '&term=' + term + '&unit=' + safeUnit + (back ? '&next=' + encodeURIComponent(back) : '');
  }

  function userIdFromAuth(raw) {
    try {
      var data = JSON.parse(raw || '');
      if (data && data.user && data.user.id) return String(data.user.id);
      if (data && data.currentSession && data.currentSession.user && data.currentSession.user.id) {
        return String(data.currentSession.user.id);
      }
    } catch (e) {}
    return '';
  }

  function editorCache(storage, userId) {
    if (!storage || !userId) return '';
    var raw = '';
    try { raw = storage.getItem(EDITOR) || ''; } catch (e) { return ''; }
    var prefix = userId + ':';
    if (raw.indexOf(prefix) !== 0) return '';
    var value = raw.slice(prefix.length);
    return value === 'yes' || value === 'no' ? value : '';
  }

  function writeEditor(storage, userId, isEditor) {
    if (!storage || !userId) return;
    try { storage.setItem(EDITOR, userId + ':' + (isEditor ? 'yes' : 'no')); } catch (e) {}
  }

  function hasPass(storage) {
    try { return !!storage && storage.getItem(PASS) === '1'; } catch (e) { return false; }
  }

  function setPass(storage) {
    try { if (storage) storage.setItem(PASS, '1'); } catch (e) {}
  }

  function clearPass(storage) {
    try { if (storage) storage.removeItem(PASS); } catch (e) {}
  }

  function clearEditor(storage) {
    try { if (storage) storage.removeItem(EDITOR); } catch (e) {}
  }

  return {
    PASS: PASS,
    isPractice: isPractice,
    isBoss: isBoss,
    isHub: isHub,
    hubFor: hubFor,
    practiceReturn: practiceReturn,
    unitFrom: unitFrom,
    unitForPay: unitForPay,
    salePlace: salePlace,
    payQuery: payQuery,
    userIdFromAuth: userIdFromAuth,
    editorCache: editorCache,
    writeEditor: writeEditor,
    hasPass: hasPass,
    setPass: setPass,
    clearPass: clearPass,
    clearEditor: clearEditor
  };
});
