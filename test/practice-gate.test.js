const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gate = require('../assets/practice-gate.js');

function memory(initial) {
  const data = Object.assign({}, initial);
  return {
    getItem: function (key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem: function (key, value) { data[key] = String(value); },
    removeItem: function (key) { delete data[key]; }
  };
}

test('vocab, grammar practice, and Boss Round count', () => {
  assert.equal(gate.isPractice('practice/?unit=unit3'), true);
  assert.equal(gate.isPractice('practice/fill/?unit=unit2&diff=hard'), true);
  assert.equal(gate.isPractice('practice/grammar/unit1-hub/'), true);
  assert.equal(gate.isPractice('practice/grammar/unit6-chat/?set=2'), true);
  assert.equal(gate.isBoss('practice/grammar/boss/'), true);
  assert.equal(gate.isBoss('practice/grammar/boss/?set=1'), true);
  assert.equal(gate.isBoss('practice/grammar/grammar-hub/'), false);
  assert.equal(gate.isPractice('practice/grammar/boss/'), true);
  assert.equal(gate.isPractice('practice/grammar/boss/?set=1'), true);
  assert.equal(gate.isPractice('unit1/'), false);
  assert.equal(gate.isPractice('game/clue-hunt/'), false);
});

test('exercise pages return to the practice hub', () => {
  assert.equal(gate.isHub('practice/?unit=unit3'), true);
  assert.equal(gate.isHub('practice/grammar/unit1-hub/'), true);
  assert.equal(gate.isHub('practice/fill/?unit=unit3'), false);
  assert.equal(gate.hubFor('practice/fill/?unit=unit4&diff=hard'), 'practice/?unit=unit4');
  assert.equal(gate.hubFor('practice/grammar/unit2-story/?set=1'), 'practice/grammar/unit2-hub/');
  assert.equal(gate.hubFor('practice/grammar/boss/'), 'practice/grammar/grammar-hub/');
});

test('the return path stays inside practice', () => {
  assert.equal(gate.practiceReturn('practice/fill/?unit=unit4&diff=hard'), 'practice/fill/?unit=unit4&diff=hard');
  assert.equal(gate.practiceReturn('practice/grammar/boss/'), 'practice/grammar/boss/');
  assert.equal(gate.practiceReturn('https://example.com/practice/'), '');
  assert.equal(gate.practiceReturn('practice/../../pay/'), '');
  assert.equal(gate.practiceReturn('/practice/'), '');
});

test('the payment page opens on the practice unit', () => {
  assert.equal(gate.unitFrom('practice/?unit=unit5'), 'unit5');
  assert.equal(gate.unitFrom('practice/grammar/unit3-join/?set=4'), 'unit3');
  const store = memory({ 'revision-place-v1': JSON.stringify({ unit: 'unit2' }) });
  assert.equal(gate.unitForPay('practice/grammar/grammar-hub/', store), 'unit2');
  assert.equal(
    gate.payQuery('unit3', 'practice/grammar/unit3-hub/'),
    'pay/?book=oxford&series=oxford&level=p6&term=first&unit=unit3&next=' + encodeURIComponent('practice/grammar/unit3-hub/')
  );
});

test('the pass and the editor memory belong to one tab and one account', () => {
  const store = memory();
  assert.equal(gate.hasPass(store), false);
  gate.setPass(store);
  assert.equal(gate.hasPass(store), true);
  gate.clearPass(store);
  assert.equal(gate.hasPass(store), false);
  const auth = JSON.stringify({ access_token: 'token', user: { id: 'editor-1' } });
  assert.equal(gate.userIdFromAuth(auth), 'editor-1');
  gate.writeEditor(store, 'editor-1', true);
  assert.equal(gate.editorCache(store, 'editor-1'), 'yes');
  assert.equal(gate.editorCache(store, 'learner-2'), '');
  gate.clearEditor(store);
  assert.equal(gate.editorCache(store, 'editor-1'), '');
});

test('the payment page and sign-in use this gate', () => {
  const root = path.join(__dirname, '..');
  const pay = fs.readFileSync(path.join(root, 'pay/index.html'), 'utf8');
  const account = fs.readFileSync(path.join(root, 'assets/account.js'), 'utf8');
  const practice = fs.readFileSync(path.join(root, 'practice/index.html'), 'utf8');
  assert.match(pay, /每個計畫列出會打開的練習/);
  const plans = fs.readFileSync(path.join(root, 'assets/pay-page.js'), 'utf8');
  assert.match(plans, /所有生字練習/);
  assert.match(plans, /所有文法練習/);
  assert.match(plans, /Sentence fill-in/);
  assert.match(plans, /Missing letters/);
  assert.match(plans, /Memory match/);
  assert.match(plans, /Timed challenge/);
  assert.match(plans, /Story Book/);
  assert.match(plans, /Chat Quest/);
  assert.match(plans, /Join the sentences/);
  assert.match(pay, /回到網站/);
  assert.doesNotMatch(pay, /這次會收取真錢/);
  assert.match(pay, /會收取頁面上的金額/);
  assert.match(pay, /practice-gate\.js/);
  assert.match(account, /practice_open/);
  assert.match(account, /sendToPay/);
  assert.match(practice, /practice-gate\.js/);
});

test('the pay link keeps the book and the unit', () => {
  const store = memory({
    'revision-place-v1': JSON.stringify({ book: 'longman', series: 'elect', level: 'p6', term: 'second', unit: 'unit2' })
  });
  const sale = gate.salePlace('practice/?unit=unit2&term=second', store);
  assert.equal(sale.book, 'longman');
  assert.equal(sale.series, 'elect');
  assert.equal(sale.term, 'second');
  assert.equal(sale.unitNumber, 2);
  assert.equal(
    gate.payQuery(sale, 'practice/?unit=unit2&term=second'),
    'pay/?book=longman&series=elect&level=p6&term=second&unit=unit2&next=' + encodeURIComponent('practice/?unit=unit2&term=second')
  );
  const boss = gate.salePlace('practice/grammar/boss/?term=first', store);
  assert.equal(boss.unitNumber, 0);
});
