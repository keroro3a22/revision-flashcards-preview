/* Locked practice cards for an editor. Unlock opens the separate payment page. */
(function () {
  function root() {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      var cut = src.indexOf('assets/practice-wall.js');
      if (cut !== -1) return src.slice(0, cut);
    }
    return '';
  }

  function relativePath(href) {
    var url;
    try { url = new URL(href, document.baseURI || location.href); } catch (e) { return ''; }
    var path = url.pathname + url.search + url.hash;
    var base = '';
    try { base = new URL(root() || location.href).pathname; } catch (e2) { return ''; }
    if (base && path.indexOf(base) === 0) path = path.slice(base.length);
    return path.replace(/^\/+/, '');
  }

  function payHref(card) {
    var rel = relativePath(card.href || card.getAttribute('href') || '');
    if (!window.PracticeGate) return root() + 'pay/';
    var next = PracticeGate.practiceReturn(rel) || 'practice/';
    return root() + PracticeGate.payQuery(PracticeGate.salePlace(next, localStorage), next);
  }

  function lockSvg() {
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  }

  var spending = false;

  function freeLeftNow() {
    var gifts = window.PracticeGifts ? PracticeGifts.read() : { gift: 0 };
    return Number(gifts.gift) || 0;
  }

  function paintFree(left) {
    var buttons = document.querySelectorAll('.game-card.is-locked .practice-unlock');
    Array.prototype.forEach.call(buttons, function (button) {
      var card = button.closest('.game-card');
      if (!card || card.classList.contains('gc-boss')) return;
      if (left > 0) button.textContent = 'free ' + left + '/2';
      else button.innerHTML = '<span>解鎖</span><span>Unlock</span>';
    });
  }

  function releaseCard(card) {
    var dim = card.querySelector('.practice-lock-dim');
    if (dim) {
      while (dim.firstChild) card.insertBefore(dim.firstChild, dim);
      dim.remove();
    }
    var badge = card.querySelector('.practice-lock-badge');
    if (badge) badge.remove();
    var actions = card.querySelector('.practice-lock-actions');
    if (actions) actions.remove();
    card.classList.remove('is-locked');
    card.removeAttribute('data-locked');
    card.setAttribute('data-free-open', 'yes');
  }

  function askFree(left, onYes) {
    if (spending || document.getElementById('practice-free-ask')) return;
    var wrap = document.createElement('div');
    wrap.id = 'practice-free-ask';
    var panel = document.createElement('div');
    panel.className = 'practice-free-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'practice-free-ask-title');
    var title = document.createElement('h2');
    title.id = 'practice-free-ask-title';
    title.textContent = '確認要用一次免費機會嗎？';
    var note = document.createElement('p');
    note.textContent = left > 1
      ? '這會解鎖這一個練習，並用掉一次。你會留在這一頁，再按才進入。之後還有 ' + (left - 1) + ' 次。'
      : '這會解鎖這一個練習，並用掉最後一次。你會留在這一頁，再按才進入。之後按鈕會改為解鎖。';
    var actions = document.createElement('div');
    actions.className = 'practice-free-actions';
    var yes = document.createElement('button');
    yes.type = 'button';
    yes.className = 'is-yes';
    yes.textContent = '使用一次';
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'is-no';
    no.textContent = '先不要';
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      wrap.remove();
    }
    function onKey(event) {
      if (event.key === 'Escape') close();
    }
    yes.addEventListener('click', function () {
      if (spending) return;
      yes.disabled = true;
      no.disabled = true;
      yes.textContent = '正在使用…';
      onYes(function (ok) {
        if (ok) {
          close();
          return;
        }
        yes.disabled = false;
        no.disabled = false;
        yes.textContent = '使用一次';
        note.textContent = '這次沒有用掉。請再試一次。';
      });
    });
    no.addEventListener('click', close);
    wrap.addEventListener('click', function (event) {
      if (event.target === wrap) close();
    });
    document.addEventListener('keydown', onKey);
    actions.appendChild(yes);
    actions.appendChild(no);
    panel.appendChild(title);
    panel.appendChild(note);
    panel.appendChild(actions);
    wrap.appendChild(panel);
    document.body.appendChild(wrap);
    no.focus();
  }

  function lockCards() {
    var cards = document.querySelectorAll('.game-grid .game-card, .entry-grid .game-card');
    Array.prototype.forEach.call(cards, function (card) {
      if (card.classList.contains('is-disabled')) return;
      var isBoss = card.classList.contains('gc-boss');
      if (card.getAttribute('data-locked') === 'yes') return;
      var rel = relativePath(card.href || card.getAttribute('href') || '');
      var guest = document.documentElement.getAttribute('data-practice-guest') === 'yes';
      var gifts = window.PracticeGifts ? PracticeGifts.read() : { gift: 0, opened: [] };
      var key = window.PracticeGifts ? PracticeGifts.key(rel) : '';
      if (!guest && !isBoss && key && gifts.opened && gifts.opened.indexOf(key) !== -1) return;
      card.setAttribute('data-locked', 'yes');
      card.classList.add('is-locked');
      var dim = document.createElement('span');
      dim.className = 'practice-lock-dim';
      while (card.firstChild) dim.appendChild(card.firstChild);
      card.appendChild(dim);
      var badge = document.createElement('span');
      badge.className = 'practice-lock-badge';
      badge.innerHTML = lockSvg() + '<span>Locked</span>';
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'practice-unlock';
      var freeLeft = Number(gifts.gift) || 0;
      if (guest && isBoss) button.innerHTML = '<span>登入</span><span>Sign in</span>';
      else if (guest) button.textContent = 'Free 2/2';
      else if (!isBoss && freeLeft > 0) button.textContent = 'free ' + freeLeft + '/2';
      else button.innerHTML = '<span>解鎖</span><span>Unlock</span>';
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (guest) {
          if (window.PracticeGuestAsk) window.PracticeGuestAsk(rel);
          return;
        }
        var left = freeLeftNow();
        if (!isBoss && left > 0) {
          askFree(left, function (done) {
            if (spending) return;
            spending = true;
            button.disabled = true;
            if (!window.PracticeGifts || !key) {
              spending = false;
              button.disabled = false;
              done(false);
              return;
            }
            PracticeGifts.use(key).then(function (data) {
              var opened = data && data.opened || [];
              if (opened.indexOf(key) === -1) throw new Error('gift');
              spending = false;
              releaseCard(card);
              paintFree(Number(data.gift) || 0);
              done(true);
            }).catch(function () {
              spending = false;
              button.disabled = false;
              done(false);
            });
          });
          return;
        }
        location.href = payHref(card);
      });
      var actions = document.createElement('div');
      actions.className = 'practice-lock-actions';
      actions.appendChild(button);
      if (document.documentElement.getAttribute('data-practice-admin') === 'yes') {
        var admin = document.createElement('button');
        admin.type = 'button';
        admin.className = 'practice-admin';
        admin.textContent = 'Enter as admin';
        admin.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          if (window.PracticeGate) PracticeGate.setPass(sessionStorage);
          location.href = card.href;
        });
        actions.appendChild(admin);
      }
      card.appendChild(badge);
      card.appendChild(actions);
      card.addEventListener('click', function (event) {
        if (card.getAttribute('data-free-open') === 'yes') return;
        if (event.target && event.target.closest && event.target.closest('.practice-unlock, .practice-admin')) return;
        event.preventDefault();
        if (guest) {
          if (window.PracticeGuestAsk) window.PracticeGuestAsk(rel);
          return;
        }
        if (isBoss) location.href = payHref(card);
      });
    });
  }

  function apply() {
    if (document.documentElement.getAttribute('data-practice-lock') !== 'yes') return Promise.resolve();
    lockCards();
    return Promise.resolve();
  }

  var style = document.createElement('style');
  style.textContent = [
    '.game-card.is-locked{position:relative;cursor:default;background-image:linear-gradient(rgba(12,18,36,.55),rgba(12,18,36,.55))}',
    '.game-card.is-locked:hover,.game-card.is-locked:active{transform:none}',
    '.practice-lock-dim{display:block;filter:grayscale(0.85) brightness(0.72)}',
    '.practice-lock-badge{position:absolute;top:0.7rem;right:0.7rem;z-index:1;display:inline-flex;align-items:center;gap:0.28rem;padding:0.28rem 0.55rem;border-radius:999px;background:#fff;color:#243c6c;font-family:Fredoka,Nunito,sans-serif;font-size:0.85rem;font-weight:650;line-height:1}',
    '.practice-lock-actions{position:relative;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem;margin-top:0.8rem}',
    '.practice-unlock,.practice-admin{display:inline-flex;align-items:center;gap:0.35rem;min-height:40px;padding:0.35rem 0.95rem;border:0;border-radius:999px;background:#fff;color:#243c6c;font:inherit;font-weight:700;white-space:nowrap;cursor:pointer}',
    '.practice-admin{background:#243c6c;color:#fff}',
    '#practice-free-ask{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:1.25rem;background:rgba(36,60,108,.46)}',
    '#practice-free-ask .practice-free-panel{width:min(100%,26rem);padding:1.2rem 1.15rem 1.15rem;border-radius:24px;background:#fcf0d8;color:#243c6c}',
    '#practice-free-ask h2{margin:0;font-family:Fredoka,Nunito,sans-serif;font-size:1.45rem;font-weight:650;line-height:1.25}',
    '#practice-free-ask p{margin:0.7rem 0 0;line-height:1.45}',
    '#practice-free-ask .practice-free-actions{display:flex;gap:0.55rem;margin-top:1rem}',
    '#practice-free-ask button{flex:1;min-height:48px;border:0;border-radius:999px;font:inherit;font-weight:700;cursor:pointer}',
    '#practice-free-ask .is-yes{background:#243c6c;color:#fff}',
    '#practice-free-ask .is-no{background:#fff;color:#243c6c;box-shadow:inset 0 0 0 2px #243c6c}',
    '#practice-free-ask button:disabled{opacity:.55;cursor:default}'
  ].join('');
  document.head.appendChild(style);

  window.PracticeWall = { apply: apply };
})();
