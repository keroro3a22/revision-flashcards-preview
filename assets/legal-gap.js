/* On a short page, leave the footer below the first screen. */
(function () {
  if (window.LegalGap) return;

  function skip(body) {
    if (!body) return true;
    if (body.classList.contains('boss-round')) return true;
    if (body.classList.contains('studio-page')) return true;
    if (body.querySelector(':scope > .app')) return true;
    if (body.classList.contains('match-fit') && window.matchMedia('(max-width: 760px)').matches) return true;
    var root = document.documentElement;
    if (root.getAttribute('data-asc') === 'map' || root.getAttribute('data-mmi') === 'map') return true;
    return false;
  }

  function park() {
    var body = document.body;
    if (skip(body)) {
      var stale = document.getElementById('legal-gap');
      if (stale) stale.style.minHeight = '0px';
      return;
    }
    var bar = document.getElementById('legal-bar');
    if (!bar) return;
    var style = window.getComputedStyle(bar);
    if (style.display === 'none' || style.visibility === 'hidden') return;

    var gap = document.getElementById('legal-gap');
    if (!gap) {
      gap = document.createElement('div');
      gap.id = 'legal-gap';
      gap.className = 'legal-gap';
      gap.setAttribute('aria-hidden', 'true');
      bar.parentNode.insertBefore(gap, bar);
    }

    var current = gap.offsetHeight || 0;
    var view = window.innerHeight || document.documentElement.clientHeight || 0;
    var top = bar.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
    var topWithout = top - current;
    var pad = Math.max(32, Math.round(view * 0.06));
    var need = Math.ceil(view - topWithout + pad);
    if (need < 0) need = 0;
    if (Math.abs(need - current) > 1) gap.style.minHeight = need + 'px';
  }

  var scheduled = 0;
  function schedule() {
    if (scheduled) return;
    scheduled = window.requestAnimationFrame(function () {
      scheduled = 0;
      park();
    });
  }

  window.LegalGap = { park: park };

  function boot() {
    park();
    window.addEventListener('resize', schedule);
    window.addEventListener('load', schedule);
    window.addEventListener('hashchange', schedule);
    if (window.ResizeObserver && document.body) {
      var ro = new ResizeObserver(schedule);
      ro.observe(document.body);
    }
    if (window.MutationObserver) {
      var mo = new MutationObserver(schedule);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-asc', 'data-mmi'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
