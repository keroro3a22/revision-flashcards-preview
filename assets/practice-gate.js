/* Editor preview of the Practice lock.
   The payment wall sits inside a practice hub. Exercise pages return there.
   「仍要進入」sets a pass for this tab. Other accounts are unchanged. */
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
    return path;
  }

  function isPractice(value) {
    var path = bare(value);
    if (path === 'practice/grammar/boss' || path.indexOf('practice/grammar/boss/') === 0) return false;
    return path === 'practice' || path.indexOf('practice/') === 0;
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

  function payQuery(unit, next) {
    var safeUnit = /^unit[1-6]$/.test(unit) ? unit : 'unit1';
    return 'pay/?book=oxford&series=oxford&level=p6&term=first&unit=' + safeUnit + '&next=' + encodeURIComponent(next);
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
    isHub: isHub,
    hubFor: hubFor,
    practiceReturn: practiceReturn,
    unitFrom: unitFrom,
    unitForPay: unitForPay,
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
