/* Paid-center teacher subscription tab.
   The abc-tutoring demo does not use this tab.
   Seat changes and cancel talk to the real Airwallex subscription when one exists. */
(function () {
  var AUTH_KEY = 'p6-sb-auth';
  var cfg = window.SUPABASE_PUBLIC || {};
  var PLANS = [
    { seats: 10, monthly: 280, perSeat: 28 },
    { seats: 20, monthly: 480, perSeat: 24 },
    { seats: 50, monthly: 950, perSeat: 19 },
    { seats: 100, monthly: 1500, perSeat: 15 },
    { seats: 200, monthly: 2200, perSeat: 11 }
  ];
  var client = null;
  var loaded = false;
  var current = null;
  var preview = null;

  function paidTeacher() {
    try {
      return !!(window.DemoAccount && window.DemoAccount.paidAdmin && window.DemoAccount.paidAdmin());
    } catch (e) {
      return false;
    }
  }

  function money(value) {
    var n = Math.round(Number(value) * 100) / 100;
    if (!Number.isFinite(n)) return '';
    return 'HK$' + n.toLocaleString('en-HK');
  }

  function planLabel(seats) {
    return 'P6 · ' + seats + ' seats';
  }

  function $(id) {
    return document.getElementById(id);
  }

  function show(el, on) {
    if (el) el.hidden = !on;
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text || '';
  }

  function ensureTab() {
    var tabs = document.querySelector('.profile-tabs');
    if (!tabs || $('tab-subscription')) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.id = 'tab-subscription';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', 'false');
    button.setAttribute('aria-controls', 'subscription-panel');
    button.textContent = 'Subscription';
    button.hidden = true;
    tabs.appendChild(button);
  }

  function clientReady() {
    if (client) return Promise.resolve(client);
    if (!window.supabase || !cfg.url || !cfg.key) {
      return Promise.reject(new Error('The subscription page could not load.'));
    }
    client = window.supabase.createClient(cfg.url, cfg.key, {
      auth: {
        storageKey: AUTH_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    });
    return Promise.resolve(client);
  }

  function readError(error) {
    if (!error) return Promise.resolve('The subscription could not be loaded.');
    if (error.context && typeof error.context.json === 'function') {
      return error.context.json().then(function (body) {
        return (body && body.error) || error.message || 'The subscription could not be loaded.';
      }).catch(function () {
        return error.message || 'The subscription could not be loaded.';
      });
    }
    return Promise.resolve(error.message || 'The subscription could not be loaded.');
  }

  function invoke(body) {
    return clientReady().then(function (db) {
      return db.auth.getSession().then(function (sessionResult) {
        var session = sessionResult && sessionResult.data && sessionResult.data.session;
        var token = session && session.access_token;
        if (!token) throw new Error('Sign in with the center teacher account.');
        return db.functions.invoke('center-billing', {
          body: body,
          headers: { Authorization: 'Bearer ' + token }
        });
      });
    }).then(function (result) {
      if (result && result.error) {
        return readError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      if (result && result.data && result.data.error) throw new Error(result.data.error);
      return (result && result.data) || {};
    });
  }

  function paintPlans(selected) {
    var box = $('subscription-plans');
    if (!box) return;
    box.replaceChildren();
    PLANS.forEach(function (plan) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'subscription-plan' + (plan.seats === selected ? ' is-on' : '');
      button.setAttribute('aria-pressed', plan.seats === selected ? 'true' : 'false');
      button.disabled = !current || !current.canChange || plan.seats === current.seats;
      button.innerHTML =
        '<span class="subscription-plan-name">' + planLabel(plan.seats) + '</span>' +
        '<span class="subscription-plan-price">' + money(plan.monthly) + ' / month</span>' +
        '<span class="subscription-plan-seat">' + money(plan.perSeat) + ' per seat</span>';
      button.addEventListener('click', function () { choosePlan(plan.seats); });
      box.appendChild(button);
    });
  }

  function paint() {
    var tab = $('tab-subscription');
    var panel = $('subscription-panel');
    if (!paidTeacher()) {
      if (tab) tab.hidden = true;
      if (panel) panel.hidden = true;
      return;
    }
    if (tab) tab.hidden = false;
    if (!current) {
      show($('subscription-change'), false);
      show($('subscription-cancel'), false);
      return;
    }
    setText('subscription-state', current.statusLabel || '—');
    setText('subscription-plan', planLabel(current.seats));
    setText('subscription-seats', String(current.seats));
    setText('subscription-price', money(current.monthlyHkd) + ' / month');
    setText('subscription-renewal', current.nextRenewalText || 'No renewal date');
    setText('subscription-card', current.cardText || '');
    show($('subscription-card-row'), !!current.showCard);
    setText('subscription-level', 'P6');
    setText('subscription-status', current.statusText || '');
    setText('subscription-note', current.note || '');
    paintPlans(preview && preview.seats ? preview.seats : current.seats);
    var changeBox = $('subscription-change');
    var cancelBox = $('subscription-cancel');
    show(changeBox, !!current.canChange);
    show(cancelBox, !!current.canCancel || !!current.cancelAtPeriodEnd);
    var cancelBtn = $('subscription-cancel-go');
    var keepBtn = $('subscription-keep-go');
    if (cancelBtn) cancelBtn.hidden = !!current.cancelAtPeriodEnd;
    if (keepBtn) keepBtn.hidden = !current.cancelAtPeriodEnd;
    show($('subscription-preview'), !!(preview && preview.seats));
    if (preview && preview.seats) {
      setText('subscription-preview-text', preview.chargeText || '');
    }
  }

  function load() {
    if (!paidTeacher()) {
      paint();
      return Promise.resolve();
    }
    setText('subscription-message', 'Loading the subscription…');
    show($('subscription-message'), true);
    return invoke({ action: 'manage' }).then(function (data) {
      current = data;
      preview = null;
      loaded = true;
      setText('subscription-message', '');
      show($('subscription-message'), false);
      paint();
    }).catch(function (err) {
      current = null;
      loaded = true;
      setText('subscription-state', '—');
      setText('subscription-plan', 'P6');
      setText('subscription-seats', '—');
      setText('subscription-price', '—');
      setText('subscription-renewal', '—');
      show($('subscription-card-row'), false);
      setText('subscription-status', 'The subscription details could not be loaded.');
      setText('subscription-note', (err && err.message) || 'Please try again.');
      setText('subscription-message', (err && err.message) || 'Please try again.');
      show($('subscription-message'), true);
      show($('subscription-change'), false);
      show($('subscription-cancel'), false);
      paint();
    });
  }

  function choosePlan(seats) {
    if (!current || !current.canChange || seats === current.seats) return;
    setText('subscription-message', 'Checking the charge for this seat count…');
    show($('subscription-message'), true);
    invoke({ action: 'preview', seats: seats }).then(function (data) {
      preview = data;
      setText('subscription-message', '');
      show($('subscription-message'), false);
      paint();
    }).catch(function (err) {
      preview = null;
      setText('subscription-message', (err && err.message) || 'The new seat count could not be checked.');
      show($('subscription-message'), true);
      paint();
    });
  }

  function applyPlan() {
    if (!preview || !preview.seats) return;
    var go = $('subscription-change-go');
    if (go) go.disabled = true;
    setText('subscription-message', 'Updating the subscription…');
    show($('subscription-message'), true);
    invoke({ action: 'changeseats', seats: preview.seats }).then(function (data) {
      current = data;
      preview = null;
      if (go) go.disabled = false;
      setText('subscription-message', data.doneText || 'The seat count is updated.');
      show($('subscription-message'), true);
      paint();
    }).catch(function (err) {
      if (go) go.disabled = false;
      setText('subscription-message', (err && err.message) || 'The seat count could not be changed.');
      show($('subscription-message'), true);
    });
  }

  function cancelPlan() {
    var go = $('subscription-cancel-go');
    if (go) go.disabled = true;
    setText('subscription-message', 'Cancelling the subscription…');
    show($('subscription-message'), true);
    invoke({ action: 'cancel' }).then(function (data) {
      current = data;
      preview = null;
      if (go) go.disabled = false;
      setText('subscription-message', data.doneText || 'The subscription will stop after this paid month.');
      show($('subscription-message'), true);
      paint();
    }).catch(function (err) {
      if (go) go.disabled = false;
      setText('subscription-message', (err && err.message) || 'The subscription could not be cancelled.');
      show($('subscription-message'), true);
    });
  }

  function keepPlan() {
    var go = $('subscription-keep-go');
    if (go) go.disabled = true;
    invoke({ action: 'keep' }).then(function (data) {
      current = data;
      if (go) go.disabled = false;
      setText('subscription-message', data.doneText || 'The subscription will continue.');
      show($('subscription-message'), true);
      paint();
    }).catch(function (err) {
      if (go) go.disabled = false;
      setText('subscription-message', (err && err.message) || 'The subscription could not be kept.');
      show($('subscription-message'), true);
    });
  }

  function wire() {
    ensureTab();
    var tab = $('tab-subscription');
    var changeGo = $('subscription-change-go');
    var cancelGo = $('subscription-cancel-go');
    var keepGo = $('subscription-keep-go');
    if (tab) {
      tab.addEventListener('click', function () {
        if (!loaded) load();
        else paint();
      });
    }
    if (changeGo) changeGo.addEventListener('click', applyPlan);
    if (cancelGo) cancelGo.addEventListener('click', cancelPlan);
    if (keepGo) keepGo.addEventListener('click', keepPlan);
    paint();
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      paint();
      if (paidTeacher() && !loaded) load();
      if ((paidTeacher() && loaded) || tries > 40) clearInterval(timer);
    }, 250);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
