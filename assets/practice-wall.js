/* Payment wall inside a practice hub. Practice cards look locked until 「仍要進入」. */
(function () {
  var chosen = '';

  function root() {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('assets/practice-wall.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  function placePath() {
    var path = (location.pathname || '') + (location.search || '');
    var at = path.indexOf('/practice');
    return at === -1 ? 'practice/' : path.slice(at + 1);
  }

  function startNumber() {
    var id = window.PracticeGate ? PracticeGate.unitFrom(placePath()) : '';
    if (!id && window.PracticeGate) id = PracticeGate.unitForPay(placePath(), localStorage);
    var n = parseInt(String(id || '').replace(/^unit/, ''), 10);
    return n >= 1 && n <= 6 ? n : 1;
  }

  function loadPrices() {
    if (window.PayPlans) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = root() + 'assets/pay-plans.js?v=3';
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(); };
      document.head.appendChild(script);
    });
  }

  function quote() {
    return window.PayPlans.describe({
      unitsInTerm: 6,
      hasTwoBooks: true,
      term: 'first',
      start: startNumber(),
      welcomeCode: '',
      inviteCode: ''
    });
  }

  function selectedPlan(plans) {
    var found = null;
    plans.forEach(function (item) {
      if (item.id === chosen) found = item;
    });
    return found || plans[0];
  }

  function lockSvg() {
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  }

  function lockCards() {
    var cards = document.querySelectorAll('.game-grid .game-card, .entry-grid .game-card');
    Array.prototype.forEach.call(cards, function (card) {
      if (card.classList.contains('gc-boss') || card.getAttribute('data-locked') === 'yes') return;
      card.setAttribute('data-locked', 'yes');
      card.classList.add('is-locked');
      card.setAttribute('aria-disabled', 'true');
      var badge = document.createElement('span');
      badge.className = 'practice-lock-badge';
      badge.innerHTML = lockSvg() + '<span>Locked</span>';
      card.appendChild(badge);
      card.addEventListener('click', function (event) {
        event.preventDefault();
        var wall = document.getElementById('practice-wall');
        if (wall && wall.scrollIntoView) wall.scrollIntoView({ block: 'start' });
      });
    });
  }

  function paintPlans(box, payButton) {
    var plans = quote();
    box.replaceChildren();
    if (!plans.ready || !plans.plans.length) {
      payButton.disabled = true;
      payButton.textContent = '未有收費';
      return;
    }
    if (!chosen) chosen = plans.bestId || plans.plans[0].id;
    plans.plans.forEach(function (item) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'practice-wall-plan' + (item.id === chosen ? ' is-chosen' : '');
      var name = document.createElement('span');
      name.textContent = item.title;
      var price = document.createElement('strong');
      price.textContent = window.PayPlans.format(item.pay);
      button.appendChild(name);
      if (item.id === plans.bestId) {
        var mark = document.createElement('span');
        mark.className = 'practice-wall-best';
        mark.textContent = '最抵';
        button.appendChild(mark);
      }
      button.appendChild(price);
      button.addEventListener('click', function () {
        chosen = item.id;
        paintPlans(box, payButton);
      });
      box.appendChild(button);
    });
    var selected = selectedPlan(plans.plans);
    payButton.disabled = false;
    payButton.textContent = '付 ' + window.PayPlans.format(selected.pay) + '，' + selected.title;
  }

  function render() {
    if (document.getElementById('practice-wall')) {
      lockCards();
      return;
    }
    var grid = document.querySelector('.game-grid, .entry-grid');
    var parent = grid ? grid.parentNode : (document.querySelector('main') || document.body);
    var before = grid;
    if (grid && grid.previousElementSibling && grid.previousElementSibling.classList.contains('section-label')) {
      before = grid.previousElementSibling;
    }
    var wall = document.createElement('section');
    wall.id = 'practice-wall';
    wall.className = 'practice-wall';
    var note = document.createElement('p');
    note.className = 'practice-wall-note';
    note.textContent = '預覽。只有編輯帳號看得到。小朋友仍然進得去。這個按鈕不會收款。';
    var title = document.createElement('h2');
    title.textContent = '開練習';
    var lead = document.createElement('p');
    lead.textContent = '下面的練習已鎖上。揀範圍後可以預覽價錢。';
    var box = document.createElement('div');
    box.className = 'practice-wall-plans';
    var pay = document.createElement('button');
    pay.type = 'button';
    pay.className = 'practice-wall-pay';
    var status = document.createElement('p');
    status.className = 'practice-wall-status';
    status.setAttribute('role', 'status');
    var enter = document.createElement('button');
    enter.type = 'button';
    enter.className = 'practice-wall-enter';
    enter.textContent = '仍要進入';
    var legal = document.createElement('p');
    legal.className = 'practice-wall-legal';
    legal.textContent = '而家這個按鈕不會收款。';
    wall.appendChild(note);
    wall.appendChild(title);
    wall.appendChild(lead);
    wall.appendChild(box);
    wall.appendChild(pay);
    wall.appendChild(status);
    wall.appendChild(enter);
    wall.appendChild(legal);
    if (before && before.parentNode === parent) parent.insertBefore(wall, before);
    else parent.appendChild(wall);
    paintPlans(box, pay);
    pay.addEventListener('click', function () {
      status.textContent = '付款尚未接通。練習沒有上鎖。';
    });
    enter.addEventListener('click', function () {
      if (window.PracticeGate) PracticeGate.setPass(sessionStorage);
      location.reload();
    });
    lockCards();
  }

  function apply() {
    if (document.documentElement.getAttribute('data-practice-lock') !== 'yes') return Promise.resolve();
    return loadPrices().then(render).catch(function () {});
  }

  var style = document.createElement('style');
  style.textContent = [
    '.practice-wall{margin:0 0 1.25rem;padding:1rem 1.05rem 1.1rem;border-radius:18px;background:#fff;color:#243c6c}',
    '.practice-wall-note,.practice-wall-legal{margin:0 0 0.7rem;color:#5a6570;font-size:0.92rem}',
    '.practice-wall h2{margin:0 0 0.35rem;font-family:Fredoka,Nunito,sans-serif;font-size:1.7rem;font-weight:600;color:#243c6c}',
    '.practice-wall p{margin:0 0 0.85rem}',
    '.practice-wall-plans{display:flex;flex-direction:column;gap:0.55rem;margin:0 0 0.85rem}',
    '.practice-wall-plan{display:flex;align-items:center;gap:0.55rem;width:100%;min-height:52px;padding:0.55rem 0.8rem;border:2px solid transparent;border-radius:14px;background:#f4f7fb;color:#243c6c;font:inherit;text-align:left;cursor:pointer}',
    '.practice-wall-plan strong{margin-left:auto}',
    '.practice-wall-plan.is-chosen{border-color:#243c6c;background:#fff}',
    '.practice-wall-best{padding:0.1rem 0.45rem;border-radius:999px;background:#fcc03c;font-size:0.82rem}',
    '.practice-wall-pay,.practice-wall-enter{display:block;width:100%;min-height:52px;border:0;border-radius:14px;font:inherit;font-weight:650;cursor:pointer}',
    '.practice-wall-pay{background:#243c6c;color:#fff}',
    '.practice-wall-pay:disabled{opacity:0.55;cursor:default}',
    '.practice-wall-enter{margin-top:0.65rem;background:#fff;color:#243c6c;box-shadow:inset 0 0 0 2px #243c6c}',
    '.practice-wall-status{min-height:1.2em;margin:0.55rem 0 0;color:#243c6c}',
    '.game-card.is-locked{position:relative;filter:grayscale(0.65) brightness(0.9);cursor:default}',
    '.game-card.is-locked:hover,.game-card.is-locked:active{transform:none}',
    '.practice-lock-badge{position:absolute;top:0.7rem;right:0.7rem;display:inline-flex;align-items:center;gap:0.28rem;padding:0.28rem 0.55rem;border-radius:999px;background:#fff;color:#243c6c;font-family:Fredoka,Nunito,sans-serif;font-size:0.85rem;font-weight:650;line-height:1}'
  ].join('');
  document.head.appendChild(style);

  window.PracticeWall = { apply: apply };
})();
