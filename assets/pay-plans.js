/* Prices for the parent payment page. One unit, the rest of this book, or through the school year. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PayPlans = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var UNIT = 38;
  var SEMESTER = 128;
  var SEMESTER_EACH = 21;
  var YEAR = 168;
  var YEAR_EACH = 14;
  var CODE = 15;
  var WELCOME = 'WELCOME';
  var INVITE = 'FRIEND';

  function format(amount) {
    var n = Math.round(Number(amount) * 100) / 100;
    if (!isFinite(n)) return 'HK$0';
    return 'HK$' + n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  }

  function afterCoupon(pay, units, off) {
    var cut = Math.round(Number(off) * 100) / 100;
    if (!isFinite(cut) || cut < 0) cut = 0;
    var next = Math.round((Number(pay) - cut) * 100) / 100;
    if (!isFinite(next) || next < 0) next = 0;
    var count = Math.round(Number(units) || 0);
    return {
      pay: next,
      each: count ? Math.round((next / count) * 100) / 100 : 0
    };
  }

  function plan(partial) {
    var units = partial.units;
    var pay = Math.round(Number(partial.pay) * 100) / 100;
    return {
      id: partial.id,
      title: partial.title,
      available: partial.available !== false,
      units: units,
      pay: pay,
      each: units ? Math.round((pay / units) * 100) / 100 : 0,
      list: partial.list,
      unitTotal: UNIT * units,
      deductUnits: partial.deductUnits || 0,
      deductAmount: partial.deductAmount || 0,
      reviewUnits: partial.reviewUnits || 0,
      aheadUnits: partial.aheadUnits || 0,
      priceHeld: !!partial.priceHeld
    };
  }

  function bestId(plans) {
    var best = null;
    plans.forEach(function (item) {
      if (!best || item.each < best.each - 0.001 || (Math.abs(item.each - best.each) < 0.001 && item.pay > best.pay)) best = item;
    });
    return best ? best.id : '';
  }

  function describe(input) {
    var source = input || {};
    var count = Math.round(Number(source.unitsInTerm) || 0);
    var two = !!source.hasTwoBooks;
    var ready = count === 6 && two;
    var start = Math.round(Number(source.start) || 1);
    if (start < 1) start = 1;
    if (start > 6) start = 6;
    var second = source.term === 'second';
    var left = 6 - start + 1;
    var skipped = start - 1;
    var plans = [];
    var hint = '';

    if (!ready) {
      return { ready: false, start: start, left: 0, bestId: '', hint: '', plans: plans };
    }

    plans.push(plan({
      id: 'unit',
      title: '這一個單元',
      units: 1,
      pay: UNIT,
      list: UNIT
    }));

    if (left > 1) {
      plans.push(plan({
        id: 'semester',
        title: '用到該書最後',
        units: left,
        pay: SEMESTER - skipped * SEMESTER_EACH,
        list: SEMESTER,
        deductUnits: skipped,
        deductAmount: skipped * SEMESTER_EACH
      }));
    }

    if (!second) {
      var deduct = skipped * YEAR_EACH;
      var base = YEAR - deduct;
      var priceHeld = base < SEMESTER;
      if (priceHeld) base = SEMESTER;
      plans.push(plan({
        id: 'year',
        title: '用到學年尾',
        units: left + 6,
        pay: base,
        list: YEAR,
        deductUnits: skipped,
        deductAmount: priceHeld ? 0 : deduct,
        aheadUnits: 6,
        priceHeld: priceHeld
      }));
    }

    if (left === 1) hint = second ? '這個學期只剩一個單元。' : '這個學期只剩一個單元。全年計畫包括下學期。';

    return {
      ready: true,
      start: start,
      left: left,
      bestId: bestId(plans),
      hint: hint,
      plans: plans
    };
  }

  return {
    UNIT: UNIT,
    SEMESTER: SEMESTER,
    YEAR: YEAR,
    CODE: CODE,
    WELCOME: WELCOME,
    INVITE: INVITE,
    format: format,
    afterCoupon: afterCoupon,
    describe: describe
  };
});
