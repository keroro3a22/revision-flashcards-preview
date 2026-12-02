/* Payment preview for a lesson editor. The pay button opens an Airwallex test checkout.
   A test payment does not unlock practice. 「仍要進入」returns to that practice. */
(function () {
  var P = window.RevisionPlace;
  var Prices = window.PayPlans;
  var chosen = 'year';
  var query = '';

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
      start: startNumber(place),
      welcomeCode: $('pay-welcome').value,
      inviteCode: $('pay-invite').value
    });
    box.replaceChildren();
    hint.textContent = ready ? quote.hint : '這本書未有收費預覽。請揀 Oxford、Living Oxford English、P6。';
    if (!ready) {
      $('pay-go').disabled = true;
      $('pay-go').textContent = '未有收費';
      paintCodes(quote);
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
    var selected = quote.plans.filter(function (item) { return item.id === chosen; })[0];
    $('pay-go').disabled = false;
    $('pay-go').textContent = '付 ' + Prices.format(selected.pay) + '，' + selected.title;
    paintCodes(quote);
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
    var now = document.createElement('span');
    now.textContent = Prices.format(item.pay);
    price.appendChild(now);
    var each = document.createElement('span');
    each.appendChild(document.createTextNode('每個單元 '));
    var amount = document.createElement('span');
    amount.className = 'pay-each';
    amount.textContent = Prices.format(item.each);
    each.appendChild(amount);
    price.appendChild(each);
    label.appendChild(price);
    if (item.unitTotal > item.pay) {
      var save = document.createElement('p');
      save.className = 'pay-save';
      save.appendChild(discountIcon());
      var old = document.createElement('s');
      old.textContent = '逐個單元買 ' + Prices.format(item.unitTotal);
      save.appendChild(old);
      save.appendChild(document.createTextNode('，已省 ' + Prices.format(item.unitTotal - item.pay)));
      label.appendChild(save);
    }
    if (item.priceHeld) line(label, '已過 ' + item.deductUnits + ' 個單元。下學期單獨買是 ' + Prices.format(Prices.SEMESTER) + '，連剩下的單元價錢一樣。');
    else if (item.deductAmount > 0) line(label, '已過 ' + item.deductUnits + ' 個單元，減 ' + Prices.format(item.deductAmount));
    if (item.welcomeOff) line(label, '迎新碼減 ' + Prices.format(item.welcomeOff));
    if (item.inviteOff) line(label, '邀請碼再減 ' + Prices.format(item.inviteOff));
    label.appendChild(practiceItems());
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
    label.appendChild(cover);
    return label;
  }

  function paintCodes(quote) {
    note('pay-welcome-note', welcomeText(quote));
    note('pay-invite-note', inviteText(quote));
  }

  function note(id, item) {
    var node = $(id);
    node.dataset.state = item.state;
    node.textContent = item.text;
  }

  function welcomeText(quote) {
    if (!quote.ready) return { state: '', text: '每個小朋友帳號可以用一次。' };
    if (quote.welcome === 'ok' && !hasPlan(quote, 'semester') && !hasPlan(quote, 'year')) {
      return { state: 'ok', text: '迎新碼用在學期或學年。而家只剩一個單元，這個碼用不到。' };
    }
    if (quote.welcome === 'ok') return { state: 'ok', text: '已減 HK$15。學期同學年都可以用，每個帳號用一次。' };
    if (quote.welcome === 'bad') return { state: 'bad', text: '這個迎新碼用不了。預覽碼是 WELCOME。' };
    return { state: '', text: '學期同學年都可以用，每個帳號用一次。預覽碼是 WELCOME。' };
  }

  function inviteText(quote) {
    if (!quote.ready) return { state: '', text: '朋友付款後，你會得到一張 HK$15 扣減券，最多兩張。' };
    if (quote.invite === 'welcome') return { state: 'bad', text: '請輸入朋友的邀請碼。' };
    if (quote.invite === 'ok' && !hasPlan(quote, 'year')) {
      return { state: 'ok', text: '邀請碼只減學年計畫。由 Book B 開始沒有學年計畫。' };
    }
    if (quote.invite === 'ok') return { state: 'ok', text: '再減 HK$15。朋友用你的碼付款後，你得到一張 HK$15 扣減券，這一頁不會再用那張券減價。' };
    if (quote.invite === 'bad') return { state: 'bad', text: '這個邀請碼用不了。預覽碼是 FRIEND。' };
    return { state: '', text: '預覽碼是 FRIEND。朋友用你的碼付款後，你得到一張 HK$15 扣減券，最多兩張，留給第二個小朋友或日後升級。' };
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
    ['pay-book', 'pay-series', 'pay-level', 'pay-term', 'pay-start', 'pay-welcome', 'pay-invite'].forEach(function (id) {
      $(id).addEventListener('input', function () { refill($('pay-start').value); });
      $(id).addEventListener('change', function () { refill($('pay-start').value); });
    });
    $('pay-go').addEventListener('click', function () {
      var button = $('pay-go');
      var status = $('pay-status');
      if (button.disabled) return;
      var place = currentPlace();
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
          welcomeCode: $('pay-welcome').value,
          inviteCode: $('pay-invite').value
        }
      }).then(function (result) {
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
    });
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
