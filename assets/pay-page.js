/* Practice payment. The button opens an Airwallex test checkout.
   A successful test takes no real money and opens the chosen practice for this account. */
(function () {
  var P = window.RevisionPlace;
  var Prices = window.PayPlans;
  var chosen = 'year';
  var query = '';
  var place = { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit1' };
  var openMenu = '';
  var OFFERED = [
    { book: 'oxford', series: 'oxford', level: 'p5' },
    { book: 'oxford', series: 'oxford', level: 'p6' },
    { book: 'longman', series: 'elect', level: 'p5' },
    { book: 'longman', series: 'elect', level: 'p6' }
  ];
  var wallet = { welcome: 0, invite: 0, friend: 0, gift: 0, inviteCode: '', opened: [], boundCode: '', canBind: true, paid: false, invited: 0, waiting: 0 };
  var client = null;
  var openPreview = null;

  function $(id) { return document.getElementById(id); }

  function centerAccount() {
    try {
      return !!(window.DemoAccount && window.DemoAccount.centerBound && window.DemoAccount.centerBound());
    } catch (e) {
      return false;
    }
  }

  function hideCenterInvites() {
    if (!centerAccount()) return;
    wallet.invite = 0;
    wallet.friend = 0;
    wallet.inviteCode = '';
    wallet.boundCode = '';
    wallet.canBind = false;
    var fold = document.querySelector('.pay-fold');
    if (fold) fold.hidden = true;
  }

  function showGate(text) {
    document.documentElement.classList.remove('pay-locked');
    $('pay-gate').hidden = false;
    $('pay-gate').textContent = text;
    $('pay-main').hidden = true;
  }

  function usernameFrom(user) {
    var email = (user && user.email) || '';
    var name = email.split('@')[0] || '';
    return name;
  }

  function hasPlan(quote, id) {
    return quote.plans.some(function (item) { return item.id === id; });
  }

  function savedQuery() {
    if (location.search) return location.search;
    try {
      var stored = sessionStorage.getItem('pay-preview-query') || '';
      sessionStorage.removeItem('pay-preview-query');
      return stored;
    } catch (e) {
      return '';
    }
  }

  function params() {
    try { return new URLSearchParams(query); } catch (e) { return new URLSearchParams(); }
  }

  function currentPlace() {
    return place;
  }

  function booksOffered() {
    var seen = {};
    return P.books.filter(function (item) {
      if (seen[item.id]) return false;
      var ok = OFFERED.some(function (row) { return row.book === item.id; });
      if (ok) seen[item.id] = true;
      return ok;
    });
  }

  function seriesOffered(book) {
    return P.seriesFor(book).filter(function (item) {
      return OFFERED.some(function (row) { return row.book === book && row.series === item.id; });
    });
  }

  function levelsOffered(book, series) {
    return P.levels.filter(function (item) {
      return OFFERED.some(function (row) {
        return row.book === book && row.series === series && row.level === item.id;
      });
    });
  }

  function snap(raw) {
    var books = booksOffered();
    var book = listed(books, raw.book, books[0].id);
    var seriesList = seriesOffered(book);
    var series = listed(seriesList, raw.series, seriesList[0].id);
    var levels = levelsOffered(book, series);
    var level = listed(levels, raw.level, levels[0].id);
    var term = raw.term === 'second' ? 'second' : 'first';
    var units = P.unitsFor(book, level, series, term);
    var unit = listed(units, raw.unit, units[0] ? units[0].id : 'unit1');
    return { book: book, series: series, level: level, term: term, unit: unit };
  }

  function closeMenus() {
    openMenu = '';
    document.querySelectorAll('.pay-place-nav .place-menu, body > .place-menu').forEach(function (menu) {
      if (!menu.id || menu.id.indexOf('pay-') !== 0) return;
      menu.hidden = true;
      if (menu._placeHome) {
        menu._placeHome.appendChild(menu);
        menu._placeHome = null;
      }
      menu.style.position = '';
      menu.style.top = '';
      menu.style.left = '';
      menu.style.maxWidth = '';
      menu.style.zIndex = '';
    });
    document.querySelectorAll('.pay-place-nav .place-drop > button').forEach(function (button) {
      button.setAttribute('aria-expanded', 'false');
    });
  }

  function placeOpenMenu(name) {
    var button = $('pay-' + name + '-button');
    var menu = $('pay-' + name + '-menu');
    if (!button || !menu) return;
    if (!menu._placeHome) menu._placeHome = menu.parentNode;
    var edge = 32;
    var gap = 8;
    menu.style.maxWidth = Math.max(160, window.innerWidth - edge * 2) + 'px';
    var width = menu.offsetWidth || 184;
    var height = menu.offsetHeight || 0;
    document.body.appendChild(menu);
    var rect = button.getBoundingClientRect();
    var left = rect.left;
    if (left < edge) left = edge;
    if (left + width > window.innerWidth - edge) left = Math.max(edge, window.innerWidth - edge - width);
    var top = rect.bottom + gap;
    var above = rect.top - gap - height;
    if (top + height + 46 > window.innerHeight && above >= edge) top = above;
    menu.style.position = 'fixed';
    menu.style.zIndex = '80';
    menu.style.top = Math.round(top) + 'px';
    menu.style.left = Math.round(left) + 'px';
  }

  function fillMenu(name, items, selected, onPick) {
    var menu = $('pay-' + name + '-menu');
    var button = $('pay-' + name + '-button');
    if (!menu || !button) return;
    var current = null;
    items.forEach(function (item) { if (item.id === selected) current = item; });
    var label = current ? current.label : '';
    if (name === 'series') {
      button.replaceChildren();
      var seriesText = document.createElement('span');
      seriesText.className = 'place-drop-text';
      seriesText.textContent = label;
      button.appendChild(seriesText);
    } else button.textContent = label;
    button.setAttribute('aria-label', (button.getAttribute('data-label') || '') + '，' + label);
    menu.replaceChildren();
    items.forEach(function (item) {
      var option = document.createElement('button');
      option.type = 'button';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', item.id === selected ? 'true' : 'false');
      option.textContent = item.label;
      option.addEventListener('click', function (event) {
        event.stopPropagation();
        onPick(item.id);
      });
      menu.appendChild(option);
    });
  }

  function paintMenus() {
    fillMenu('book', booksOffered(), place.book, function (id) {
      place = snap({ book: id, series: '', level: '', term: place.term, unit: place.unit });
      refill(place.unit);
    });
    fillMenu('series', seriesOffered(place.book), place.series, function (id) {
      place = snap({ book: place.book, series: id, level: '', term: place.term, unit: place.unit });
      refill(place.unit);
    });
    fillMenu('level', levelsOffered(place.book, place.series), place.level, function (id) {
      place = snap({ book: place.book, series: place.series, level: id, term: place.term, unit: place.unit });
      refill(place.unit);
    });
    fillMenu('term', P.terms, place.term, function (id) {
      place = snap({ book: place.book, series: place.series, level: place.level, term: id, unit: place.unit });
      refill(place.unit);
    });
    fillMenu('start', unitChoices(place).map(function (item) {
      return { id: item.id, label: item.title ? item.label + ' · ' + item.title : item.label };
    }), place.unit, function (id) {
      place = snap({ book: place.book, series: place.series, level: place.level, term: place.term, unit: id });
      refill(place.unit);
    });
  }

  function labelOf(list, id) {
    var found = null;
    list.forEach(function (item) { if (item.id === id) found = item; });
    return found ? found.label : '';
  }

  function pricedBook(place) {
    var oxford = place.book === 'oxford' && place.series === 'oxford' && (place.level === 'p5' || place.level === 'p6');
    var elect = place.book === 'longman' && place.series === 'elect' && (place.level === 'p5' || place.level === 'p6');
    return oxford || elect;
  }

  function unitChoices(place) {
    return P.unitsFor(place.book, place.level, place.series, place.term);
  }

  function startNumber(place) {
    var units = unitChoices(place);
    var index = 0;
    units.forEach(function (unit, at) { if (unit.id === place.unit) index = at; });
    return index + 1;
  }

  function termName(term) {
    return term === 'second' ? 'Book B（下學期）' : 'Book A（上學期）';
  }

  function bookGroups(place, item) {
    var startAt = startNumber(place) - 1;
    var current = unitChoices(place);
    var groups = [{
      name: termName(place.term),
      units: item.id === 'unit' ? current.slice(startAt, startAt + 1) : current.slice(startAt)
    }];
    if (item.id === 'year') {
      var otherTerm = place.term === 'second' ? 'first' : 'second';
      groups.push({
        name: termName(otherTerm),
        units: P.unitsFor(place.book, place.level, place.series, otherTerm)
      });
    }
    return groups;
  }

  function discountIcon() {
    var icon = document.createElement('span');
    icon.className = 'pay-tag';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.6 3.4h6.2v6.2L10.2 18.2a2.2 2.2 0 0 1-3.1 0l-2.3-2.3a2.2 2.2 0 0 1 0-3.1z"/><path d="M16.2 7.2h.01"/></svg>';
    return icon;
  }

  function line(parent, text) {
    var row = document.createElement('p');
    row.textContent = text;
    parent.appendChild(row);
    return row;
  }

  function paintPlans() {
    var place = currentPlace();
    var box = $('pay-plans');
    var hint = $('pay-hint');
    var ready = pricedBook(place);
    var quote = Prices.describe({
      unitsInTerm: unitChoices(place).length,
      hasTwoBooks: ready,
      term: place.term,
      start: startNumber(place)
    });
    box.replaceChildren();
    hint.textContent = ready ? quote.hint : '這本書未有收費。';
    if (!ready) {
      $('pay-go').disabled = true;
      $('pay-go').textContent = '未有收費';
      if ($('pay-detail')) $('pay-detail').replaceChildren();
      paintBill(quote);
      return;
    }
    if (!hasPlan(quote, chosen)) {
      if (hasPlan(quote, 'year')) chosen = 'year';
      else if (hasPlan(quote, 'semester')) chosen = 'semester';
      else chosen = 'unit';
    }
    quote.plans.forEach(function (item) {
      box.appendChild(card(item, quote.bestId, place));
    });
    var detailBox = $('pay-detail');
    if (detailBox) {
      var picked = quote.plans.filter(function (item) { return item.id === chosen; })[0];
      detailBox.replaceChildren(picked ? detail(picked, place) : document.createElement('span'));
    }
    $('pay-go').disabled = false;
    $('pay-go').textContent = '確認';
    paintBill(quote);
  }

  function practiceItems(item) {
    var cover = document.createElement('div');
    cover.className = 'pay-include is-two';
    var heading = document.createElement('p');
    heading.className = 'pay-include-label';
    heading.textContent = '這些單元會解開';
    cover.appendChild(heading);
    var books = document.createElement('div');
    books.className = 'pay-include-books';
    var gift = item && item.id === 'year'
      ? ['上學期 Boss Round（學期總測驗）', '下學期 Boss Round（學期總測驗）']
      : ['Boss Round（學期總測驗）'];
    [
      ['所有生字練習', ['Sentence fill-in', 'Missing letters', 'Memory match', 'Timed challenge']],
      ['所有文法練習', ['Story Book', 'Chat Quest', 'Join the sentences']],
      ['贈送', gift]
    ].forEach(function (pair) {
      var block = document.createElement('div');
      var name = document.createElement('p');
      name.className = 'pay-include-book';
      name.textContent = pair[0];
      block.appendChild(name);
      var list = document.createElement('ul');
      list.className = 'pay-include-list';
      pair[1].forEach(function (title) {
        var row = document.createElement('li');
        row.textContent = title;
        list.appendChild(row);
      });
      block.appendChild(list);
      books.appendChild(block);
    });
    cover.appendChild(books);
    return cover;
  }

  function card(item, best, place) {
    var label = document.createElement('label');
    label.className = 'pay-plan';
    var input = document.createElement('input');
    input.type = 'radio';
    input.name = 'plan';
    input.value = item.id;
    input.checked = item.id === chosen;
    input.addEventListener('change', function () {
      chosen = item.id;
      paintPlans();
    });
    label.appendChild(input);
    var top = document.createElement('div');
    top.className = 'pay-plan-top';
    var name = document.createElement('span');
    name.textContent = item.title;
    top.appendChild(name);
    if (item.id === best) {
      var mark = document.createElement('span');
      mark.className = 'pay-best';
      mark.textContent = '最抵';
      top.appendChild(mark);
    }
    label.appendChild(top);
    var price = document.createElement('div');
    price.className = 'pay-plan-price';
    var sale = chosenSale(item);
    var now = document.createElement('span');
    now.className = 'pay-price-stack';
    if (sale) {
      var was = document.createElement('span');
      was.className = 'pay-was';
      was.textContent = Prices.format(item.pay);
      var off = document.createElement('span');
      off.className = 'pay-sale';
      off.textContent = '券後 ' + Prices.format(sale.pay);
      now.appendChild(was);
      now.appendChild(off);
    } else {
      now.textContent = Prices.format(item.pay);
    }
    price.appendChild(now);
    var each = document.createElement('span');
    each.className = 'pay-each-stack';
    var eachFull = document.createElement('span');
    eachFull.appendChild(document.createTextNode('每個單元 '));
    if (sale) {
      var eachWas = document.createElement('span');
      eachWas.className = 'pay-was';
      eachWas.textContent = Prices.format(item.each);
      eachFull.appendChild(eachWas);
    } else {
      eachFull.appendChild(document.createTextNode(Prices.format(item.each)));
    }
    each.appendChild(eachFull);
    if (sale) {
      var eachOff = document.createElement('span');
      eachOff.className = 'pay-sale';
      eachOff.textContent = '券後 ' + Prices.format(sale.each);
      each.appendChild(eachOff);
    }
    price.appendChild(each);
    label.appendChild(price);
    return label;
  }

  function couponOff() {
    var off = Number(wallet.off);
    if (!isFinite(off) || off < 0) return Prices.CODE;
    return Math.round(off * 100) / 100;
  }

  function chosenSale(item) {
    return Prices.afterCoupon(item.pay, item.units, couponOff());
  }

  function detailPrice(item) {
    var sale = chosenSale(item);
    var wrap = document.createElement('div');
    wrap.className = 'pay-detail-price';
    var total = document.createElement('p');
    total.className = 'pay-detail-total';
    var each = document.createElement('p');
    each.className = 'pay-detail-each';
    if (sale) {
      var was = document.createElement('span');
      was.className = 'pay-was';
      was.textContent = Prices.format(item.pay);
      var off = document.createElement('span');
      off.className = 'pay-sale';
      off.textContent = '券後 ' + Prices.format(sale.pay);
      total.appendChild(was);
      total.appendChild(off);
      each.appendChild(document.createTextNode('每個單元 '));
      var eachWas = document.createElement('span');
      eachWas.className = 'pay-was';
      eachWas.textContent = Prices.format(item.each);
      var eachOff = document.createElement('span');
      eachOff.className = 'pay-sale';
      eachOff.textContent = '券後 ' + Prices.format(sale.each);
      each.appendChild(eachWas);
      each.appendChild(eachOff);
    } else {
      total.textContent = Prices.format(item.pay);
      each.textContent = '每個單元 ' + Prices.format(item.each);
    }
    wrap.appendChild(total);
    wrap.appendChild(each);
    return wrap;
  }

  function detail(item, place) {
    var box = document.createElement('div');
    box.className = 'pay-detail';
    box.appendChild(detailPrice(item));
    if (item.unitTotal > item.pay) {
      var save = document.createElement('p');
      save.className = 'pay-save';
      save.appendChild(discountIcon());
      var old = document.createElement('s');
      old.textContent = '逐個單元買 ' + Prices.format(item.unitTotal);
      save.appendChild(old);
      save.appendChild(document.createTextNode('，已省 ' + Prices.format(item.unitTotal - item.pay)));
      box.appendChild(save);
    }
    if (item.priceHeld) line(box, '已過 ' + item.deductUnits + ' 個單元。下學期單獨買是 ' + Prices.format(Prices.SEMESTER) + '，連剩下的單元價錢一樣。');
    else if (item.deductAmount > 0) line(box, '已過 ' + item.deductUnits + ' 個單元，減 ' + Prices.format(item.deductAmount));
    box.appendChild(practiceItems(item));
    var groups = bookGroups(place, item);
    var cover = document.createElement('div');
    cover.className = 'pay-include' + (groups.length > 1 ? ' is-two' : '');
    var heading = document.createElement('p');
    heading.className = 'pay-include-label';
    heading.textContent = '包括';
    cover.appendChild(heading);
    var books = document.createElement('div');
    books.className = 'pay-include-books';
    groups.forEach(function (group) {
      var block = document.createElement('div');
      var book = document.createElement('p');
      book.className = 'pay-include-book';
      book.textContent = group.name;
      block.appendChild(book);
      var list = document.createElement('ul');
      list.className = 'pay-include-list';
      group.units.forEach(function (unit) {
        var row = document.createElement('li');
        var no = document.createElement('span');
        no.className = 'pay-unit-no';
        no.textContent = unit.label;
        row.appendChild(no);
        if (unit.title) row.appendChild(document.createTextNode(unit.title));
        list.appendChild(row);
      });
      block.appendChild(list);
      books.appendChild(block);
    });
    cover.appendChild(books);
    box.appendChild(cover);
    return box;
  }

  function couponCount() {
    return (Number(wallet.welcome) || 0) + (Number(wallet.invite) || 0) + (Number(wallet.friend) || 0);
  }

  function selectedKind() {
    var picked = document.querySelector('input[name="pay-coupon"]:checked');
    if (!picked) return '';
    if (picked.value === 'friend' && wallet.friend > 0) return 'friend';
    if (picked.value === 'welcome' && wallet.welcome > 0) return 'welcome';
    if (picked.value === 'invite' && wallet.invite > 0) return 'invite';
    return '';
  }

  function couponChosen() {
    return !!selectedKind();
  }

  function bestKind() {
    if (wallet.friend > 0) return 'friend';
    if (wallet.welcome > 0) return 'welcome';
    if (wallet.invite > 0) return 'invite';
    return '';
  }

  function selectKind(kind) {
    document.querySelectorAll('input[name="pay-coupon"]').forEach(function (input) {
      var on = !!kind && input.value === kind && !input.closest('label').hidden;
      if (input.checked !== on) input.checked = on;
    });
  }

  function inviteLine() {
    var parts = [];
    var invited = Number(wallet.invited) || 0;
    var waiting = Number(wallet.waiting) || 0;
    var invite = Number(wallet.invite) || 0;
    if (invited) parts.push('已有 ' + invited + ' 位朋友付了錢');
    if (waiting) parts.push(waiting + ' 位已填你的碼，他們付了錢你才得到券');
    if (invite) parts.push('邀請券 ' + invite + ' 張');
    if (invite >= 10) parts.push('已經有 10 張，不能再加');
    if (!parts.length) parts.push('還沒有人用你的邀請碼付款');
    return parts.join('。') + '。';
  }

  function selectedPlan() {
    var place = currentPlace();
    var ready = pricedBook(place);
    var quote = Prices.describe({
      unitsInTerm: unitChoices(place).length,
      hasTwoBooks: ready,
      term: place.term,
      start: startNumber(place)
    });
    var item = null;
    if (ready) quote.plans.forEach(function (plan) { if (plan.id === chosen) item = plan; });
    return { ready: ready, quote: quote, item: item };
  }

  function paintCoupons() {
    var box = $('pay-use-label');
    if (!box) return;
    ['friend', 'welcome', 'invite'].forEach(function (kind) {
      var label = box.querySelector('[data-kind="' + kind + '"]');
      if (!label) return;
      var have = Number(wallet[kind]) > 0;
      label.hidden = !have;
      if (!have) {
        var input = label.querySelector('input');
        if (input) input.checked = false;
      }
    });
    box.hidden = couponCount() < 1;
    var off = couponOff();
    var legend = box.querySelector('legend');
    if (legend) legend.textContent = '使用一張 ' + Prices.format(off) + ' 優惠券';
    box.querySelectorAll('.pay-coupon-off').forEach(function (node) {
      node.textContent = '−' + Prices.format(off);
    });
    var have = $('pay-coupon-have');
    if (have) have.textContent = wallet.invite > 0 ? '還有 ' + wallet.invite + ' 張。一次只用一張。' : '';
  }

  function paintInvite() {
    var own = $('pay-own-code');
    var stats = $('pay-invite-stats');
    var bind = $('pay-bind');
    var bound = $('pay-bound');
    var code = wallet.boundCode || '';
    if (own) own.textContent = wallet.inviteCode || '—';
    if (stats) stats.textContent = inviteLine();
    if (bind) bind.hidden = wallet.canBind === false || !!code;
    if (!bound) return;
    if (code) {
      bound.hidden = false;
      bound.textContent = '已填朋友的邀請碼 ' + code + '。你多一次 HK$15。一張單只用一張券，另一張留到下次。';
    } else if (wallet.paid) {
      bound.hidden = false;
      bound.textContent = '已付過款，不能再填邀請碼。';
    } else {
      bound.hidden = true;
      bound.textContent = '';
    }
  }

  function paintBill() {
    var picked = selectedPlan();
    paintCoupons();
    paintInvite();
    if (!picked.item) {
      $('bill-plan').textContent = '—';
      $('bill-save').textContent = '—';
      $('bill-coupon').textContent = 'HK$0';
      $('bill-coupon').classList.remove('is-sale');
      $('bill-due').textContent = '—';
      return;
    }
    var item = picked.item;
    var saved = item.unitTotal > item.pay ? item.unitTotal - item.pay : 0;
    var cut = couponChosen() ? couponOff() : 0;
    var due = Prices.afterCoupon(item.pay, item.units, cut);
    $('bill-plan').textContent = Prices.format(item.pay);
    $('bill-save').textContent = saved ? '−' + Prices.format(saved) : 'HK$0';
    $('bill-coupon').textContent = cut ? '−' + Prices.format(cut) : 'HK$0';
    $('bill-coupon').classList.toggle('is-sale', cut > 0);
    $('bill-due').textContent = Prices.format(due.pay);
  }

  function remind() {
    var text = [
      labelOf(booksOffered(), place.book),
      labelOf(seriesOffered(place.book), place.series),
      labelOf(levelsOffered(place.book, place.series), place.level),
      labelOf(P.terms, place.term)
    ].filter(Boolean).join(' · ');
    var unit = unitChoices(place).filter(function (item) { return item.id === place.unit; })[0];
    var start = unit ? (unit.title ? unit.label + ' · ' + unit.title : unit.label) : '';
    $('pay-check-now').textContent = '*請再看一次：' + text + (start ? '，由 ' + start + ' 開始' : '') + '。確認無誤才付款。';
  }

  function refill(keepStart) {
    if (keepStart) place.unit = keepStart;
    place = snap(place);
    closeMenus();
    paintMenus();
    remind();
    paintPlans();
  }

  function listed(list, id, fallback) {
    if (id && list.some(function (item) { return item.id === id; })) return id;
    return fallback;
  }

  function readFunctionError(error) {
    var context = error && error.context;
    if (context && typeof context.json === 'function') {
      return context.json().then(function (body) {
        return (body && body.error) || '付款未能打開。';
      }).catch(function () { return '付款未能打開。'; });
    }
    if (context && context.error) return Promise.resolve(context.error);
    return Promise.resolve((error && error.message) || '付款未能打開。');
  }

  function openCheckout(data) {
    var next = window.PracticeGate ? PracticeGate.practiceReturn(params().get('next') || '') : '';
    try {
      if (next) sessionStorage.setItem('practice-pay-next', next);
      else sessionStorage.removeItem('practice-pay-next');
    } catch (e) {}
    var back = document.createElement('a');
    back.href = 'payment-return/?kind=practice&id=' + encodeURIComponent(data.intentId) + (next ? '&next=' + encodeURIComponent(next) : '');
    function go(payments) {
      payments.redirectToCheckout({
        env: data.env || 'prod',
        mode: 'payment',
        intent_id: data.intentId,
        client_secret: data.clientSecret,
        currency: data.currency || 'HKD',
        country_code: data.countryCode || 'HK',
        successUrl: back.href,
        failUrl: back.href
      });
    }
    if (window.AirwallexComponentsSDK) {
      return window.AirwallexComponentsSDK.init({ env: data.env || 'prod', enabledElements: ['payments'] }).then(function (pack) {
        go(pack.payments);
      });
    }
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://static.airwallex.com/components/sdk/v1/index.js';
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('付款頁未能載入。')); };
      document.head.appendChild(script);
    }).then(function () {
      return window.AirwallexComponentsSDK.init({ env: data.env || 'prod', enabledElements: ['payments'] });
    }).then(function (pack) { go(pack.payments); });
  }

  function boot(user) {
    var saved = P.read(localStorage) || { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit1' };
    var asked = params();
    place = snap({
      book: asked.get('book') || saved.book,
      series: asked.get('series') || saved.series,
      level: asked.get('level') || saved.level,
      term: asked.get('term') || saved.term,
      unit: asked.get('unit') || saved.unit
    });
    $('pay-user').textContent = usernameFrom(user);
    refill(place.unit);
    ['book', 'series', 'level', 'term', 'start'].forEach(function (name) {
      var button = $('pay-' + name + '-button');
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        var willOpen = openMenu !== name;
        closeMenus();
        if (!willOpen) return;
        openMenu = name;
        button.setAttribute('aria-expanded', 'true');
        $('pay-' + name + '-menu').hidden = false;
        placeOpenMenu(name);
      });
    });
    document.addEventListener('click', closeMenus);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeMenus();
    });
    var placeNav = document.querySelector('.pay-place-nav');
    function followMenu() {
      if (openMenu) placeOpenMenu(openMenu);
    }
    if (placeNav) placeNav.addEventListener('scroll', followMenu, { passive: true });
    window.addEventListener('scroll', followMenu, { passive: true });
    window.addEventListener('resize', followMenu);
    hideCenterInvites();
    client.rpc('practice_offers').then(function (result) {
      if (result && result.data) wallet = result.data;
      hideCenterInvites();
      refill(place.unit);
    }).catch(function () {});
    if ($('pay-copy')) {
      $('pay-copy').addEventListener('click', function () {
        var code = wallet.inviteCode || '';
        if (!code || code === '—') return;
        var mark = function () {
          $('pay-copy').setAttribute('data-copied', 'yes');
          setTimeout(function () { $('pay-copy').removeAttribute('data-copied'); }, 1200);
        };
        var fallback = function () {
          var field = document.createElement('textarea');
          field.value = code;
          document.body.appendChild(field);
          field.select();
          try { document.execCommand('copy'); } catch (e) {}
          field.remove();
          mark();
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(mark, fallback);
        } else fallback();
      });
    }
    if ($('pay-use-label')) {
      var coupons = $('pay-use-label');
      coupons.addEventListener('change', function (event) {
        var input = event.target;
        if (input && input.name === 'pay-coupon' && input.checked) {
          coupons.querySelectorAll('input[name="pay-coupon"]').forEach(function (other) {
            if (other !== input && other.checked) other.checked = false;
          });
        }
        $('pay-ask').hidden = true;
        paintPlans();
      });
    }
    $('pay-ask-yes').addEventListener('click', function () {
      var kind = bestKind();
      var names = { friend: '朋友的優惠', welcome: '迎新券', invite: '邀請券' };
      selectKind(kind);
      $('pay-ask').hidden = true;
      $('pay-status').textContent = kind
        ? '已選' + names[kind] + '。一張單只用一張。請再按一次確認。'
        : '請再按一次確認。';
      paintPlans();
    });
    $('pay-ask-no').addEventListener('click', function () {
      $('pay-ask').hidden = true;
      startPay(true);
    });
    $('pay-go').addEventListener('click', function () { startPay(false); });
    function friendCode() {
      return String($('pay-friend').value || '').trim().toUpperCase();
    }
    if ($('pay-redeem')) {
      $('pay-redeem').addEventListener('click', function () {
        var code = friendCode();
        var status = $('pay-status');
        if (!code) {
          status.textContent = '請先輸入邀請碼。';
          return;
        }
        $('pay-redeem').disabled = true;
        status.textContent = '正在填上…';
        client.rpc('practice_redeem', { code: code }).then(function (result) {
          $('pay-redeem').disabled = false;
          var data = result && result.data;
          if (result.error || !data) {
            status.textContent = '未能填上。';
            return;
          }
          wallet = data;
          hideCenterInvites();
          status.textContent = data.message || '';
          $('pay-ask').hidden = true;
          paintPlans();
        }).catch(function () {
          $('pay-redeem').disabled = false;
          status.textContent = '未能填上。';
        });
      });
    }
    function startPay(skipAsk) {
      var button = $('pay-go');
      var status = $('pay-status');
      if (button.disabled) return;
      var place = currentPlace();
      if (!skipAsk && couponCount() > 0 && !couponChosen()) {
        $('pay-ask').hidden = false;
        status.textContent = '';
        return;
      }
      button.disabled = true;
      status.textContent = '正在打開付款…';
      client.functions.invoke('practice-checkout', {
        body: {
          book: place.book,
          series: place.series,
          level: place.level,
          term: place.term,
          start: startNumber(place),
          plan: chosen,
          coupon: selectedKind()
        }
      }).then(function (result) {
        if (!result) return;
        if (result.error) {
          return readFunctionError(result.error).then(function (message) { throw new Error(message); });
        }
        if (!result.data || !result.data.intentId || !result.data.clientSecret) {
          throw new Error('付款未能打開。');
        }
        return openCheckout(result.data);
      }).catch(function (error) {
        button.disabled = false;
        status.textContent = (error && error.message) || '付款未能打開。';
      });
    }

    openPreview = function () {
      var picked = selectedPlan();
      var here = currentPlace();
      var status = $('pay-status');
      if (!picked.item) {
        status.textContent = '請先揀一個計畫。';
        return;
      }
      var item = picked.item;
      var cut = couponChosen() ? couponOff() : 0;
      var due = Prices.afterCoupon(item.pay, item.units, cut);
      var elect = here.series === 'elect';
      var invoice = {
        number: 'PREVIEW',
        amount: Prices.format(due.pay),
        item: '練習 · ' + item.title,
        edition: elect ? '2nd edition' : '1st edition',
        plan: item.id,
        term: here.term === 'second' ? 'second' : 'first',
        start: String(startNumber(here)),
        book: here.book,
        series: here.series,
        level: here.level,
        account: $('pay-user').textContent || '',
        note: '預覽。未收款，練習未打開。',
        preview: true,
        paidAt: new Date().toISOString()
      };
      try {
        sessionStorage.setItem('practice-invoice-preview', JSON.stringify(invoice));
      } catch (e) {
        status.textContent = '預覽未能打開。';
        return;
      }
      location.href = 'payment-return/?kind=practice&preview=1';
    };
  }

  query = savedQuery();
  var raw = '';
  try { raw = localStorage.getItem('p6-sb-auth') || ''; } catch (e) {}
  if (raw.indexOf('access_token') === -1) {
    try { sessionStorage.setItem('pay-preview-query', location.search || ''); } catch (e2) {}
    location.replace('account/?next=' + encodeURIComponent('pay/'));
    return;
  }
  var cfg = window.SUPABASE_PUBLIC || {};
  if (!window.supabase || !cfg.url || !cfg.key) {
    showGate('登入未能檢查。');
    return;
  }
  var client = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { storageKey: 'p6-sb-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  client.auth.getSession().then(function (result) {
    var session = result.data && result.data.session;
    if (!session) {
      try { sessionStorage.setItem('pay-preview-query', location.search || ''); } catch (e) {}
      location.replace('account/?next=' + encodeURIComponent('pay/'));
      return;
    }
    document.documentElement.classList.remove('pay-locked');
    $('pay-main').hidden = false;
    boot(session.user);
    client.rpc('is_content_editor').then(function (check) {
      if (!check || check.error || check.data !== true) return;
      var preview = $('pay-preview');
      if (preview && openPreview) {
        preview.hidden = false;
        preview.addEventListener('click', function () { openPreview(); });
      }
      var button = $('pay-enter');
      if (!button || !window.PracticeGate) return;
      var next = PracticeGate.practiceReturn(params().get('next') || '');
      if (!next) return;
      button.hidden = false;
      button.addEventListener('click', function () {
        PracticeGate.setPass(sessionStorage);
        location.href = next;
      });
    });
  });
})();
