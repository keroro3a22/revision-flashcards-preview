/* Sandbox center billing preview. Test cards only. Does not open a public center site. */
(function () {
  var cfg = window.SUPABASE_PUBLIC || {};
  var form = document.getElementById('center-form');
  var returnStatus = document.getElementById('center-return-status');
  var PLANS = {
    10: { perSeat: 28, monthly: 280 },
    20: { perSeat: 24, monthly: 480 },
    50: { perSeat: 19, monthly: 950 },
    100: { perSeat: 15, monthly: 1500 },
    200: { perSeat: 11, monthly: 2200 }
  };
  var PLAN_LIST = [
    { seats: 10, monthly: 280, perSeat: 28 },
    { seats: 20, monthly: 480, perSeat: 24 },
    { seats: 50, monthly: 950, perSeat: 19 },
    { seats: 100, monthly: 1500, perSeat: 15 },
    { seats: 200, monthly: 2200, perSeat: 11 }
  ];
  var signupId = '';
  var current = null;
  var preview = null;
  var managing = false;

  function client() {
    if (!window.supabase || !cfg.url || !cfg.key) return null;
    return window.supabase.createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }

  function readError(error) {
    if (!error) return Promise.resolve('測試付款未能打開。');
    if (error.context && typeof error.context.json === 'function') {
      return error.context.json().then(function (body) {
        return (body && body.error) || error.message || '測試付款未能打開。';
      }).catch(function () {
        return error.message || '測試付款未能打開。';
      });
    }
    return Promise.resolve(error.message || '測試付款未能打開。');
  }

  function invoke(body) {
    var db = client();
    if (!db) return Promise.reject(new Error('測試登記未能接上。'));
    return db.functions.invoke('center-billing-sandbox', { body: body }).then(function (result) {
      if (result && result.error) {
        return readError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      if (result && result.data && result.data.error) throw new Error(result.data.error);
      return (result && result.data) || {};
    });
  }

  function formatHkd(amount) {
    var n = Math.round(Number(amount) * 100) / 100;
    if (!isFinite(n) || n <= 0) return '';
    var text = n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
    var parts = text.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return 'HK$' + parts.join('.');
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

  function chosenSeats() {
    var picked = form && form.querySelector('input[name="seats"]:checked');
    var n = picked ? Math.round(Number(picked.value)) : 0;
    return PLANS[n] ? n : 0;
  }

  function keepP6() {
    if (form && form.level) form.level.value = 'p6';
  }

  function paintPlans(selected) {
    var box = $('subscription-plans');
    if (!box) return;
    box.replaceChildren();
    PLAN_LIST.forEach(function (plan) {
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

  function paintManage() {
    var panel = $('subscription-panel');
    if (!panel) return;
    if (!current) {
      show($('subscription-summary-actions'), false);
      show($('subscription-manage-view'), false);
      show($('subscription-change'), false);
      show($('subscription-cancel'), false);
      return;
    }
    panel.hidden = false;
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
    show($('subscription-summary-actions'), !managing);
    show($('subscription-manage-view'), managing);
    var changeBox = $('subscription-change');
    var cancelBox = $('subscription-cancel');
    var canStop = !!current.canCancel || !!current.cancelAtPeriodEnd;
    show(changeBox, managing && !!current.canChange);
    show(cancelBox, managing && canStop);
    var manageNote = $('subscription-manage-note');
    if (manageNote) {
      if (managing && !current.canChange && !canStop) {
        manageNote.hidden = false;
        manageNote.textContent = current.hasSubscription
          ? 'This sandbox subscription cannot be changed from this page right now.'
          : 'There is no sandbox Airwallex subscription to manage. Nothing was cancelled.';
      } else {
        manageNote.hidden = true;
        manageNote.textContent = '';
      }
    }
    var cancelBtn = $('subscription-cancel-go');
    var keepBtn = $('subscription-keep-go');
    if (cancelBtn) cancelBtn.hidden = !!current.cancelAtPeriodEnd;
    if (keepBtn) keepBtn.hidden = !current.cancelAtPeriodEnd;
    show($('subscription-preview'), managing && !!(preview && preview.seats));
    if (preview && preview.seats) {
      setText('subscription-preview-text', preview.chargeText || '');
    }
  }

  function loadManage() {
    setText('subscription-message', 'Loading the sandbox subscription…');
    show($('subscription-message'), true);
    return invoke({ action: 'manage', signup: signupId }).then(function (data) {
      current = data;
      preview = null;
      setText('subscription-message', '');
      show($('subscription-message'), false);
      paintManage();
    }).catch(function (err) {
      current = null;
      setText('subscription-message', (err && err.message) || 'Please try again.');
      show($('subscription-message'), true);
      managing = false;
      paintManage();
    });
  }

  function choosePlan(seats) {
    if (!managing || !current || !current.canChange || seats === current.seats) return;
    setText('subscription-message', 'Checking the sandbox charge for this seat count…');
    show($('subscription-message'), true);
    invoke({ action: 'preview', signup: signupId, seats: seats }).then(function (data) {
      preview = data;
      setText('subscription-message', '');
      show($('subscription-message'), false);
      paintManage();
    }).catch(function (err) {
      preview = null;
      setText('subscription-message', (err && err.message) || 'The new seat count could not be checked.');
      show($('subscription-message'), true);
      paintManage();
    });
  }

  function applyPlan() {
    if (!managing || !preview || !preview.seats) return;
    var go = $('subscription-change-go');
    if (go) go.disabled = true;
    setText('subscription-message', 'Updating the sandbox subscription…');
    show($('subscription-message'), true);
    invoke({ action: 'changeseats', signup: signupId, seats: preview.seats }).then(function (data) {
      current = data;
      preview = null;
      if (go) go.disabled = false;
      setText('subscription-message', data.doneText || 'The sandbox seat count is updated.');
      show($('subscription-message'), true);
      paintManage();
    }).catch(function (err) {
      if (go) go.disabled = false;
      setText('subscription-message', (err && err.message) || 'The seat count could not be changed.');
      show($('subscription-message'), true);
    });
  }

  function cancelPlan() {
    if (!managing || !current || !current.canCancel) return;
    var go = $('subscription-cancel-go');
    if (go) go.disabled = true;
    setText('subscription-message', 'Stopping later sandbox months…');
    show($('subscription-message'), true);
    invoke({ action: 'cancel', signup: signupId }).then(function (data) {
      current = data;
      preview = null;
      if (go) go.disabled = false;
      setText('subscription-message', data.doneText || 'Later sandbox months will not be charged.');
      show($('subscription-message'), true);
      paintManage();
    }).catch(function (err) {
      if (go) go.disabled = false;
      setText('subscription-message', (err && err.message) || 'Later months could not be stopped.');
      show($('subscription-message'), true);
    });
  }

  function keepPlan() {
    if (!managing || !current || !current.cancelAtPeriodEnd) return;
    var go = $('subscription-keep-go');
    if (go) go.disabled = true;
    invoke({ action: 'keep', signup: signupId }).then(function (data) {
      current = data;
      if (go) go.disabled = false;
      setText('subscription-message', data.doneText || 'The sandbox subscription will continue.');
      show($('subscription-message'), true);
      paintManage();
    }).catch(function (err) {
      if (go) go.disabled = false;
      setText('subscription-message', (err && err.message) || 'The subscription could not be kept.');
      show($('subscription-message'), true);
    });
  }

  function wireManage() {
    var manageGo = $('subscription-manage-go');
    var manageBack = $('subscription-manage-back');
    var changeGo = $('subscription-change-go');
    var cancelGo = $('subscription-cancel-go');
    var keepGo = $('subscription-keep-go');
    if (manageGo) manageGo.addEventListener('click', function () {
      managing = true;
      paintManage();
    });
    if (manageBack) manageBack.addEventListener('click', function () {
      managing = false;
      preview = null;
      paintManage();
    });
    if (changeGo) changeGo.addEventListener('click', applyPlan);
    if (cancelGo) cancelGo.addEventListener('click', cancelPlan);
    if (keepGo) keepGo.addEventListener('click', keepPlan);
  }

  if (returnStatus) {
    var params = new URLSearchParams(location.search);
    signupId = params.get('signup') || '';
    if (!signupId) {
      returnStatus.textContent = '找不到這次測試登記。 No sandbox sign-up was found.';
      return;
    }
    wireManage();
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      returnStatus.textContent = '未能查看結果。請再打開此頁。 The result could not be loaded. Open this page again.';
    }, 20000);
    invoke({ action: 'status', signup: signupId }).then(function (data) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (data.paid) {
        returnStatus.textContent = (data.centerName ? data.centerName + '：' : '') +
          '測試付款已完成。沒有真實扣款，也沒有開新補習社網站。 The sandbox payment finished. No real card was charged, and no new center website was opened.';
        loadManage();
        return;
      }
      returnStatus.textContent = '尚未確認測試付款。如果已經用測試卡付款，請稍後再打開此頁。 The sandbox payment is not confirmed yet. If you already paid with a test card, open this page again in a moment.';
    }).catch(function (error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      returnStatus.textContent = (error && error.message) || '未能查看測試付款結果。';
    });
    return;
  }

  if (!form) return;

  var priceBox = document.getElementById('center-price');
  var priceValue = document.getElementById('center-price-value');
  var go = document.getElementById('center-go');
  var status = document.getElementById('center-status');
  var priceReady = false;

  var REQUIRED = '必須填寫 Required';
  var EMAIL = '電郵格式不正確 Enter a valid email.';
  var PHONE = '請填寫電話 Enter a phone number.';
  var SEATS = '請選擇 10、20、50、100 或 200 個座位 Choose 10, 20, 50, 100, or 200 seats.';

  function say(text) {
    if (status) status.textContent = text || '';
  }

  function problem(input) {
    var value = String(input.value || '').trim();
    if (input.name === 'email') {
      if (!value) return REQUIRED;
      if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return EMAIL;
      return '';
    }
    if (input.name === 'phone') {
      if (!value) return REQUIRED;
      if (!/^[0-9+()\-\s]{8,20}$/.test(value)) return PHONE;
      return '';
    }
    if (input.name === 'seats') {
      return chosenSeats() ? '' : SEATS;
    }
    if (input.name === 'level') {
      return String(input.value || '').trim().toLowerCase() === 'p6' ? '' : '請選擇小六 Choose P6.';
    }
    return value ? '' : REQUIRED;
  }

  function setError(input, text) {
    var id = input.name === 'seats' ? 'center-seats-error' : input.id + '-error';
    var note = document.getElementById(id);
    if (text) {
      input.setAttribute('aria-invalid', 'true');
      if (note) {
        note.hidden = false;
        note.textContent = text;
      }
    } else {
      input.removeAttribute('aria-invalid');
      if (note) {
        note.hidden = true;
        note.textContent = '';
      }
    }
  }

  function planText(seats) {
    var plan = PLANS[seats];
    if (!plan) return '';
    return seats + ' seats, ' + formatHkd(plan.perSeat) +
      ' per seat, ' + formatHkd(plan.monthly) + ' per month.';
  }

  var priceRequest = 0;

  function paintLoading() {
    priceReady = false;
    go.disabled = true;
    if (!priceBox) return;
    priceBox.hidden = false;
    priceBox.classList.add('is-loading');
    priceBox.setAttribute('aria-busy', 'true');
    if (priceValue) priceValue.textContent = '';
  }

  function paintPrice(ready, connected) {
    var seats = chosenSeats();
    priceReady = !!ready && !!seats;
    if (priceBox) {
      priceBox.classList.remove('is-loading');
      priceBox.removeAttribute('aria-busy');
    }
    if (!seats) {
      if (priceBox) priceBox.hidden = true;
      if (priceValue) priceValue.textContent = '';
      go.disabled = true;
      return;
    }
    if (priceBox) priceBox.hidden = false;
    if (priceValue) {
      priceValue.textContent = connected === false
        ? '測試付款還沒有接上。Sandbox keys are not added yet.'
        : planText(seats);
    }
    go.disabled = !priceReady;
  }

  function loadPrice() {
    var seats = chosenSeats();
    var request = ++priceRequest;
    if (!seats) {
      paintPrice(false);
      return;
    }
    paintLoading();
    invoke({ action: 'price', seats: seats }).then(function (data) {
      if (request !== priceRequest) return;
      paintPrice(!!(data && data.ready), data && data.connected);
    }).catch(function () {
      if (request !== priceRequest) return;
      paintPrice(false, false);
    });
  }

  form.addEventListener('input', function (event) {
    var input = event.target;
    if (!input || !input.name) return;
    if (input.getAttribute('aria-invalid') === 'true') setError(input, problem(input));
  });

  form.addEventListener('change', function (event) {
    var input = event.target;
    if (!input || !input.name) return;
    if (input.name === 'level') {
      keepP6();
      setError(input, problem(input));
      return;
    }
    if (input.name !== 'seats') return;
    setError(input, problem(input));
    loadPrice();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var firstBad = null;
    Array.prototype.forEach.call(form.elements, function (input) {
      if (!input.name) return;
      var text = problem(input);
      setError(input, text);
      if (text && !firstBad) firstBad = input;
    });
    if (firstBad) {
      say('請先填好表格。 Please complete the form.');
      firstBad.focus();
      return;
    }
    if (!priceReady) {
      say('測試付款還沒有接上，或請稍後再試。 Sandbox checkout is not ready yet.');
      return;
    }
    go.disabled = true;
    say('正在打開測試每月訂閱。 Opening the sandbox monthly subscription.');
    invoke({
      action: 'checkout',
      centerName: form.centerName.value.trim(),
      contactName: form.contactName.value.trim(),
      email: form.email.value.trim(),
      phone: form.phone.value.trim(),
      address: form.address.value.trim(),
      seats: chosenSeats()
    }).then(function (data) {
      if (!data.url) throw new Error('測試每月訂閱未能打開。');
      location.href = data.url;
    }).catch(function (error) {
      go.disabled = false;
      say((error && error.message) || '測試每月訂閱未能打開。');
    });
  });

  keepP6();
  loadPrice();
})();
