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

test('a full year from unit 1 is HK$168, and one coupon takes HK$15 off', () => {
  const plain = quote();
  assert.equal(plan(plain, 'year').pay, 168);
  assert.equal(plan(plain, 'year').each, 14);
  assert.equal(plan(plain, 'semester').pay, 128);
  assert.equal(plan(plain, 'unit').pay, 38);
  assert.equal(plain.bestId, 'year');

  const year = prices.afterCoupon(168, 12, 15);
  assert.equal(year.pay, 153);
  assert.equal(year.each, 12.75);
  const unit = prices.afterCoupon(38, 1, 15);
  assert.equal(unit.pay, 23);
  assert.equal(unit.each, 23);
});

test('joining at unit 3 deducts passed units inside the plan price', () => {
  const result = quote({ start: 3 });
  assert.equal(plan(result, 'semester').pay, 86);
  assert.equal(plan(result, 'semester').deductAmount, 42);
  assert.equal(plan(result, 'year').pay, 140);
  assert.equal(plan(result, 'year').deductAmount, 28);
  assert.equal(plan(result, 'year').units, 10);
});

test('book B has no year plan', () => {
  const plain = quote({ term: 'second', start: 1 });
  assert.equal(plan(plain, 'year'), undefined);
  assert.equal(plan(plain, 'semester').pay, 128);

  const later = quote({ term: 'second', start: 1 });
  assert.equal(plan(later, 'year'), undefined);
  assert.equal(plan(later, 'semester').pay, 128);
});

test('a late Book A year plan stays at the Book B term price', () => {
  const late = quote({ start: 6 });
  assert.equal(plan(late, 'semester'), undefined);
  assert.equal(plan(late, 'year').pay, 128);
  assert.equal(plan(late, 'year').priceHeld, true);
  assert.equal(plan(late, 'year').units, 7);

  const earlier = quote({ start: 3 });
  assert.equal(plan(earlier, 'year').pay, 140);
  assert.equal(plan(earlier, 'year').priceHeld, false);
});

test('the last unit of the year is only the single-unit price', () => {
  const result = quote({ term: 'second', start: 6 });
  assert.deepEqual(result.plans.map(function (item) { return item.id; }), ['unit']);
  assert.equal(plan(result, 'unit').pay, 38);
});

test('other books do not use the Oxford P6 prices', () => {
  const result = quote({ unitsInTerm: 4, hasTwoBooks: false });
  assert.equal(result.ready, false);
  assert.equal(result.plans.length, 0);
});
