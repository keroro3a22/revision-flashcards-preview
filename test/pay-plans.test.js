const test = require('node:test');
const assert = require('node:assert/strict');
const prices = require('../assets/pay-plans.js');

function quote(extra) {
  return prices.describe(Object.assign({
    unitsInTerm: 6,
    hasTwoBooks: true,
    term: 'first',
    start: 1,
    welcomeCode: '',
    inviteCode: ''
  }, extra));
}

function plan(result, id) {
  return result.plans.filter(function (item) { return item.id === id; })[0];
}

test('a full year from unit 1 is HK$168, and both codes bring it to HK$138', () => {
  const plain = quote();
  assert.equal(plan(plain, 'year').pay, 168);
  assert.equal(plan(plain, 'year').each, 14);
  assert.equal(plan(plain, 'semester').pay, 128);
  assert.equal(plan(plain, 'unit').pay, 38);
  assert.equal(plain.bestId, 'year');

  const coded = quote({ welcomeCode: 'welcome', inviteCode: 'friend' });
  assert.equal(plan(coded, 'year').pay, 138);
  assert.equal(plan(coded, 'semester').pay, 113);
  assert.equal(plan(coded, 'semester').welcomeOff, 15);
  assert.equal(coded.welcome, 'ok');
  assert.equal(coded.invite, 'ok');
});

test('joining at unit 3 deducts passed units inside the plan price', () => {
  const result = quote({ start: 3, welcomeCode: 'WELCOME', inviteCode: 'FRIEND' });
  assert.equal(plan(result, 'semester').pay, 71);
  assert.equal(plan(result, 'semester').deductAmount, 42);
  assert.equal(plan(result, 'year').pay, 110);
  assert.equal(plan(result, 'year').deductAmount, 28);
  assert.equal(plan(result, 'year').units, 10);
});

test('book B has no year plan', () => {
  const plain = quote({ term: 'second', start: 1 });
  assert.equal(plan(plain, 'year'), undefined);
  assert.equal(plan(plain, 'semester').pay, 128);

  const coded = quote({ term: 'second', start: 1, welcomeCode: 'WELCOME', inviteCode: 'FRIEND' });
  assert.equal(plan(coded, 'year'), undefined);
  assert.equal(plan(coded, 'semester').pay, 113);
  assert.equal(plan(coded, 'semester').inviteOff, 0);
});

test('a late Book A year plan stays at the Book B term price', () => {
  const late = quote({ start: 6 });
  assert.equal(plan(late, 'semester'), undefined);
  assert.equal(plan(late, 'year').pay, 128);
  assert.equal(plan(late, 'year').priceHeld, true);
  assert.equal(plan(late, 'year').units, 7);

  const coded = quote({ start: 6, welcomeCode: 'WELCOME', inviteCode: 'FRIEND' });
  assert.equal(plan(coded, 'year').pay, 98);

  const earlier = quote({ start: 3 });
  assert.equal(plan(earlier, 'year').pay, 140);
  assert.equal(plan(earlier, 'year').priceHeld, false);
});

test('the last unit of the year is only the single-unit price', () => {
  const result = quote({ term: 'second', start: 6 });
  assert.deepEqual(result.plans.map(function (item) { return item.id; }), ['unit']);
  assert.equal(plan(result, 'unit').pay, 38);
});

test('a welcome code typed as the invite code is refused', () => {
  const result = quote({ inviteCode: 'WELCOME' });
  assert.equal(result.invite, 'welcome');
  assert.equal(plan(result, 'year').pay, 168);
});

test('other books do not use the Oxford P6 prices', () => {
  const result = quote({ unitsInTerm: 4, hasTwoBooks: false });
  assert.equal(result.ready, false);
  assert.equal(result.plans.length, 0);
});
