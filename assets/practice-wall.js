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
        if (!isBoss && freeLeft > 0) {
          button.disabled = true;
          var openFree = function () {
            try { sessionStorage.setItem('practice-free-open', key || rel); } catch (e) {}
            location.href = card.href;
          };
          var marked = false;
          function keepOpen() {
            if (!marked && window.PracticeGifts && key && PracticeGifts.mark) {
              marked = true;
              PracticeGifts.mark(key);
            }
            openFree();
          }
          if (window.PracticeGifts && key) {
            PracticeGifts.use(key).then(openFree).catch(keepOpen);
          } else keepOpen();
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
    '.game-card.is-locked{position:relative;cursor:default}',
    '.game-card.is-locked:hover,.game-card.is-locked:active{transform:none}',
    '.practice-lock-dim{display:block;filter:grayscale(0.65) brightness(0.9)}',
    '.practice-lock-badge{position:absolute;top:0.7rem;right:0.7rem;z-index:1;display:inline-flex;align-items:center;gap:0.28rem;padding:0.28rem 0.55rem;border-radius:999px;background:#fff;color:#243c6c;font-family:Fredoka,Nunito,sans-serif;font-size:0.85rem;font-weight:650;line-height:1}',
    '.practice-lock-actions{position:relative;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem;margin-top:0.8rem}',
    '.practice-unlock,.practice-admin{display:inline-flex;align-items:center;gap:0.35rem;min-height:40px;padding:0.35rem 0.95rem;border:0;border-radius:999px;background:#fff;color:#243c6c;font:inherit;font-weight:700;white-space:nowrap;cursor:pointer}',
    '.practice-admin{background:#243c6c;color:#fff}'
  ].join('');
  document.head.appendChild(style);

  window.PracticeWall = { apply: apply };
})();
