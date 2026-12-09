/* Payment preview for a lesson editor. The pay button opens an Airwallex test checkout.
   A test payment does not unlock practice. 「仍要進入」returns to that practice. */
(function () {
  var P = window.RevisionPlace;
  var Prices = window.PayPlans;
  var chosen = 'year';
  var query = '';
  var wallet = { welcome: 0, invite: 0, friend: 0, gift: 0, inviteCode: '', opened: [], boundCode: '', canBind: true, paid: false, invited: 0, waiting: 0 };
  var client = null;

  function $(id) { return document.getElementById(id); }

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

  function fillSelect(select, list, value) {
    select.replaceChildren();
    list.forEach(function (item) {
      var option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.label;
      select.appendChild(option);
    });
    select.value = value;
  }

  function currentPlace() {
    return {
      book: $('pay-book').value,
      series: $('pay-series').value,
      level: $('pay-level').value,
      term: $('pay-term').value,
      unit: $('pay-start').value
    };
  }

  function labelOf(list, id) {
    var found = null;
    list.forEach(function (item) { if (item.id === id) found = item; });
    return found ? found.label : '';
  }

  function oxfordP6(place) {
    return place.book === 'oxford' && place.series === 'oxford' && place.level === 'p6';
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
    var ready = oxfordP6(place);
    var quote = Prices.describe({
      unitsInTerm: unitChoices(place).length,
      hasTwoBooks: ready,
      term: place.term,
      start: startNumber(place)
    });
    box.replaceChildren();
    hint.textContent = ready ? quote.hint : '這本書未有收費預覽。請揀 Oxford、Living Oxford English、P6。';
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

  function practiceItems() {
    var cover = document.createElement('div');
    cover.className = 'pay-include is-two';
    var heading = document.createElement('p');
    heading.className = 'pay-include-label';
    heading.textContent = '這些單元會解開';
    cover.appendChild(heading);
    var books = document.createElement('div');
    books.className = 'pay-include-books';
    [
      ['所有生字練習', ['Sentence fill-in', 'Missing letters', 'Memory match', 'Timed challenge']],
      ['所有文法練習', ['Story Book', 'Chat Quest', 'Join the sentences']]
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
    var sale = couponCount() ? Prices.afterCoupon(item.pay, item.units, Prices.CODE) : null;
    var now = document.createElement('span');
    now.className = 'pay-price-stack';
    if (sale) {
      var was = document.createElement('span');
      was.className = 'pay-was';
      was.textContent = Prices.format(item.pay);
      var off = document.createElement('span');
      off.className = 'pay-sale';
      off.textContent = '卷後 ' + Prices.format(sale.pay);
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
      eachOff.textContent = '卷後 ' + Prices.format(sale.each);
      each.appendChild(eachOff);
    }
    price.appendChild(each);
    label.appendChild(price);
    return label;
  }

  function detailPrice(item) {
    var sale = couponCount() ? Prices.afterCoupon(item.pay, item.units, Prices.CODE) : null;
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
      off.textContent = '卷後 ' + Prices.format(sale.pay);
      total.appendChild(was);
      total.appendChild(off);
      each.appendChild(document.createTextNode('每個單元 '));
      var eachWas = document.createElement('span');
      eachWas.className = 'pay-was';
      eachWas.textContent = Prices.format(item.each);
      var eachOff = document.createElement('span');
      eachOff.className = 'pay-sale';
      eachOff.textContent = '卷後 ' + Prices.format(sale.each);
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
    box.appendChild(practiceItems());
    line(box, '每個練習都有不同題型，可以重覆做。一個單元的全部題型做完一次，以 1 分半至 2 分鐘一題計算，平均大概需時 2 小時至 2 小時 40 分鐘。');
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
    var input = document.querySelector('input[name="pay-coupon"][value="' + kind + '"]');
    if (input && !input.closest('[hidden]')) input.checked = true;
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
    var ready = oxfordP6(place);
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
    var cut = couponChosen() ? Prices.CODE : 0;
    var due = Prices.afterCoupon(item.pay, item.units, cut);
    $('bill-plan').textContent = Prices.format(item.pay);
    $('bill-save').textContent = saved ? '−' + Prices.format(saved) : 'HK$0';
    $('bill-coupon').textContent = cut ? '−' + Prices.format(cut) : 'HK$0';
    $('bill-coupon').classList.toggle('is-sale', cut > 0);
    $('bill-due').textContent = Prices.format(due.pay);
  }

  function remind() {
    var place = currentPlace();
    var text = [
      labelOf(P.books, place.book),
      labelOf(P.seriesFor(place.book), place.series),
      labelOf(P.levels, place.level),
      labelOf(P.terms, place.term)
    ].filter(Boolean).join(' · ');
    $('pay-check-now').textContent = '請再看一次：' + text + '。確認無誤才付款。';
    if ($('pay-place-line')) $('pay-place-line').textContent = text;
  }

  function refill(keepStart) {
    var place = currentPlace();
    var series = P.seriesFor(place.book);
    if (!series.some(function (item) { return item.id === place.series; })) place.series = series[0].id;
    fillSelect($('pay-series'), series, place.series);
    place = currentPlace();
    var units = unitChoices(place);
    var unit = keepStart;
    if (!units.some(function (item) { return item.id === unit; })) unit = units[0].id;
    fillSelect($('pay-start'), units.map(function (item) {
      return { id: item.id, label: item.title ? item.label + ' · ' + item.title : item.label };
    }), unit);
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
        return (body && body.error) || '測試付款未能打開。';
      }).catch(function () { return '測試付款未能打開。'; });
    }
    if (context && context.error) return Promise.resolve(context.error);
    return Promise.resolve((error && error.message) || '測試付款未能打開。');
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
        env: data.env || 'demo',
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
      return window.AirwallexComponentsSDK.init({ env: data.env || 'demo', enabledElements: ['payments'] }).then(function (pack) {
        go(pack.payments);
      });
    }
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://static.airwallex.com/components/sdk/v1/index.js';
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('測試付款頁未能載入。')); };
      document.head.appendChild(script);
    }).then(function () {
      return window.AirwallexComponentsSDK.init({ env: data.env || 'demo', enabledElements: ['payments'] });
    }).then(function (pack) { go(pack.payments); });
  }

  function showEnter() {
    var button = $('pay-enter');
    if (!button) return;
    var next = window.PracticeGate ? PracticeGate.practiceReturn(params().get('next') || '') : '';
    button.hidden = !next;
  }

  function boot(user) {
    var saved = P.read(localStorage) || { book: 'oxford', series: 'oxford', level: 'p6', term: 'first', unit: 'unit1' };
    var asked = params();
    var book = listed(P.books, asked.get('book'), saved.book);
    var seriesList = P.seriesFor(book);
    var seriesId = listed(seriesList, asked.get('series'), seriesList.some(function (item) { return item.id === saved.series; }) ? saved.series : seriesList[0].id);
    var level = listed(P.levels, asked.get('level'), saved.level);
    var term = asked.get('term') === 'second' ? 'second' : (asked.get('term') === 'first' ? 'first' : saved.term);
    var unit = asked.get('unit') || saved.unit;
    $('pay-user').textContent = usernameFrom(user);
    fillSelect($('pay-book'), P.books, book);
    fillSelect($('pay-level'), P.levels, level);
    fillSelect($('pay-term'), P.terms, term);
    fillSelect($('pay-series'), seriesList, seriesId);
    var units = P.unitsFor(book, level, $('pay-series').value, term);
    if (!units.some(function (item) { return item.id === unit; })) unit = units[0].id;
    refill(unit);
    showEnter();
    client.rpc('practice_offers').then(function (result) {
      if (result && result.data) wallet = result.data;
      refill($('pay-start').value);
    }).catch(function () {});
    if ($('pay-place-edit')) {
      $('pay-place-edit').addEventListener('click', function () {
        var panel = $('pay-place-panel');
        panel.hidden = !panel.hidden;
        this.textContent = panel.hidden ? '更改' : '收起';
      });
    }
    ['pay-book', 'pay-series', 'pay-level', 'pay-term', 'pay-start'].forEach(function (id) {
      $(id).addEventListener('input', function () { refill($('pay-start').value); });
      $(id).addEventListener('change', function () { refill($('pay-start').value); });
    });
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
      $('pay-use-label').addEventListener('change', function () {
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
      status.textContent = '正在打開測試付款…';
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
          throw new Error('測試付款未能打開。');
        }
        return openCheckout(result.data);
      }).catch(function (error) {
        button.disabled = false;
        status.textContent = (error && error.message) || '測試付款未能打開。練習沒有上鎖。';
      });
    }
    if ($('pay-enter')) {
      $('pay-enter').addEventListener('click', function () {
        var next = window.PracticeGate ? PracticeGate.practiceReturn(params().get('next') || '') : '';
        if (!next) return;
        PracticeGate.setPass(sessionStorage);
        location.href = next;
      });
    }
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
    client.rpc('is_content_editor').then(function (check) {
      if (check.error || check.data !== true) showGate('這個帳號看不到這頁。');
      else {
        document.documentElement.classList.remove('pay-locked');
        $('pay-main').hidden = false;
        boot(session.user);
      }
    });
  });
})();
