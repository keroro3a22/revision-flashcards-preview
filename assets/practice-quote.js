/* The price for a practice plan. The browser can show it. The server charges it. */
(function (root, factory) {
  var api = factory(function () {
    if (root && root.PayPlans && root.PayPlans.describe) return root.PayPlans;
    if (typeof module === 'object' && module && typeof module.require === 'function') {
      return module.require('./pay-plans.js');
    }
    return null;
  });
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.PracticeQuote = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (loadPlans) {
  function fail(message, status) {
    var error = new Error(message);
    error.status = status;
    return error;
  }

  function quote(input) {
    var plans = loadPlans();
    if (!plans || !plans.describe) throw fail('Prices are missing.', 500);
    var body = input || {};
    var oxford = body.book === 'oxford' && body.series === 'oxford' && (body.level === 'p5' || body.level === 'p6');
    var elect = body.book === 'longman' && body.series === 'elect' && (body.level === 'p5' || body.level === 'p6');
    if (!oxford && !elect) {
      throw fail('這本書未有收費預覽。', 400);
    }
    var term = body.term === 'second' ? 'second' : 'first';
    var quoteResult = plans.describe({
      unitsInTerm: 6,
      hasTwoBooks: true,
      term: term,
      start: body.start,
      welcomeCode: body.welcomeCode,
      inviteCode: body.inviteCode
    });
    if (!quoteResult.ready) throw fail('這本書未有收費預覽。', 400);
    var plan = null;
    (quoteResult.plans || []).forEach(function (item) {
      if (item.id === body.plan) plan = item;
    });
    if (!plan) throw fail('請再揀一個計畫。', 400);
    var amount = Math.round(Number(plan.pay) * 100) / 100;
    var list = Math.round(Number(plan.list) * 100) / 100;
    if (!isFinite(amount) || amount <= 0 || !isFinite(list) || list <= 0) throw fail('這個計畫未有價錢。', 400);
    return {
      amount: amount,
      list: list,
      title: plan.title,
      plan: plan.id,
      term: term,
      start: quoteResult.start,
      currency: 'HKD',
      book: body.book,
      series: body.series
    };
  }

  return { quote: quote };
});
