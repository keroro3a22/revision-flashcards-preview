/* Self-serve tutoring-center signup. P6 seat plans are 10, 20, 50, 100, or 200 seats.
   The plan prices stay on the page even if monthly checkout is not connected. */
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

  function client() {
    if (!window.supabase || !cfg.url || !cfg.key) return null;
    return window.supabase.createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }

  function readError(error) {
    if (!error) return Promise.resolve('付款未能打開。');
    if (error.context && typeof error.context.json === 'function') {
      return error.context.json().then(function (body) {
        return (body && body.error) || error.message || '付款未能打開。';
      }).catch(function () {
        return error.message || '付款未能打開。';
      });
    }
    return Promise.resolve(error.message || '付款未能打開。');
  }

  function invoke(body) {
    var db = client();
    if (!db) return Promise.reject(new Error('登記未能接上。'));
    return db.functions.invoke('center-billing', { body: body }).then(function (result) {
      if (result && result.error) {
        return readError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      return (result && result.data) || {};
    });
  }

  function returnDetailsText(details) {
    var password = details.adminPassword || 'already shown once. Use the password you copied.';
    return [
      'Website 網站地址:',
      details.siteUrl || '',
      '',
      'Admin username 管理員用戶名:',
      details.adminUsername || '',
      '',
      'Admin password 管理員密碼:',
      password
    ].join('\n');
  }

  function copyReturnText(text) {
    var field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.setAttribute('aria-hidden', 'true');
    field.style.position = 'fixed';
    field.style.top = '0';
    field.style.left = '0';
    field.style.width = '2em';
    field.style.height = '2em';
    field.style.padding = '0';
    field.style.border = '0';
    field.style.outline = 'none';
    field.style.boxShadow = 'none';
    field.style.background = 'transparent';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.focus();
    field.select();
    try { field.setSelectionRange(0, text.length); } catch (eRange) {}
    var copied = false;
    try { copied = document.execCommand('copy'); } catch (eCopy) { copied = false; }
    field.remove();
    if (window.getSelection) {
      try { window.getSelection().removeAllRanges(); } catch (eSel) {}
    }
    return copied;
  }

  function wireReturnSave(details) {
    var text = returnDetailsText(details);
    var status = document.getElementById('center-return-save-status');
    var download = document.getElementById('center-return-download');
    var copy = document.getElementById('center-return-copy');
    var copyLabel = copy ? copy.innerHTML : '';
    var copyTimer = 0;
    function say(message) {
      if (status) status.textContent = message || '';
    }
    function markCopied() {
      say('已複製。 Copied.');
      if (!copy) return;
      copy.textContent = 'Copied';
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(function () {
        copy.innerHTML = copyLabel;
      }, 1600);
    }
    if (download) {
      download.onclick = function () {
        var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'center-login.txt';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
        say('已下載。 Downloaded.');
      };
    }
    if (copy) {
      copy.onclick = function () {
        var copied = copyReturnText(text);
        if (copied) markCopied();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            markCopied();
          }, function () {
            if (!copied) say('未能複製。請再按一次 Copy。 Copy did not work. Press Copy again.');
          });
          return;
        }
        if (!copied) say('未能複製。請再按一次 Copy。 Copy did not work. Press Copy again.');
      };
    }
  }

  function formatHkd(amount) {
    var n = Math.round(Number(amount) * 100) / 100;
    if (!isFinite(n) || n <= 0) return '';
    var text = n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
    var parts = text.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return 'HK$' + parts.join('.');
  }

  function chosenSeats() {
    var picked = form && form.querySelector('input[name="seats"]:checked');
    var n = picked ? Math.round(Number(picked.value)) : 0;
    return PLANS[n] ? n : 0;
  }

  function clip(value, max) {
    var text = String(value || '').trim();
    if (text.length > max) text = text.slice(0, max);
    return text;
  }

  function keepP6() {
    if (form && form.level) form.level.value = 'p6';
  }

  function fillFromLink() {
    var params;
    try {
      params = new URLSearchParams(location.search);
    } catch (err) {
      keepP6();
      return false;
    }
    var filled = false;
    [
      ['centerName', 80],
      ['contactName', 80],
      ['email', 254],
      ['phone', 20],
      ['address', 200]
    ].forEach(function (row) {
      if (!params.has(row[0]) || !form[row[0]]) return;
      var value = clip(params.get(row[0]), row[1]);
      if (!value) return;
      form[row[0]].value = value;
      filled = true;
    });
    if (params.has('level')) {
      var level = String(params.get('level') || '').trim().toLowerCase();
      if (level === 'p6') filled = true;
    }
    keepP6();
    if (params.has('seats')) {
      var seats = String(params.get('seats') || '').trim();
      if (PLANS[seats]) {
        var radio = form.querySelector('input[name="seats"][value="' + seats + '"]');
        if (radio) {
          radio.checked = true;
          filled = true;
        }
      }
    }
    if (filled) {
      var note = document.getElementById('center-from-link');
      if (note) note.hidden = false;
      if (!document.querySelector('meta[name="robots"]')) {
        var robots = document.createElement('meta');
        robots.name = 'robots';
        robots.content = 'noindex, nofollow';
        document.head.appendChild(robots);
      }
    }
    return filled;
  }

  if (returnStatus) {
    var params = new URLSearchParams(location.search);
    if (params.get('demo') === '1') {
      returnStatus.textContent = '這是付款完成頁的示範。沒有開新補習社，也沒有收款。 This is a sample of the payment result. No new center was opened, and no card was charged.';
      var sampleBox = document.getElementById('center-return-open');
      var sampleSite = document.getElementById('center-return-site');
      var sampleUser = document.getElementById('center-return-user');
      var samplePass = document.getElementById('center-return-pass');
      if (sampleBox) sampleBox.hidden = false;
      if (sampleSite) {
        sampleSite.href = 'https://www.playandlearnclub.org/sample-center/';
        sampleSite.textContent = sampleSite.href;
      }
      if (sampleUser) sampleUser.textContent = 'csampleadmin';
      if (samplePass) samplePass.textContent = 'SamplePass12';
      wireReturnSave({
        siteUrl: 'https://www.playandlearnclub.org/sample-center/',
        adminUsername: 'csampleadmin',
        adminPassword: 'SamplePass12'
      });
      return;
    }
    var signup = params.get('signup') || '';
    if (!signup) {
      returnStatus.textContent = '找不到這次登記。 No sign-up was found.';
      return;
    }
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      returnStatus.textContent = '未能查看結果。請再打開此頁。 The result could not be loaded. Open this page again.';
    }, 20000);
    invoke({ action: 'status', signup: signup }).then(function (data) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (data.paid) {
        returnStatus.textContent = (data.centerName ? data.centerName + '：' : '') +
          (data.testSkip
            ? '這是測試，沒有收款。 This is a test. No card was charged.'
            : '已收到第一次付款。之後每個月會自動扣款。 The first payment was received. Later months will be charged automatically.');
        var box = document.getElementById('center-return-open');
        var site = document.getElementById('center-return-site');
        var user = document.getElementById('center-return-user');
        var pass = document.getElementById('center-return-pass');
        if (box && data.activated && data.siteUrl) {
          box.hidden = false;
          if (site) {
            site.href = data.siteUrl;
            site.textContent = data.siteUrl;
          }
          if (user) user.textContent = data.adminUsername || '';
          if (pass) {
            pass.textContent = data.adminPassword ||
              '這個密碼已經顯示過。請用你剛才記下的密碼。 This password was already shown. Use the password you copied.';
          }
          wireReturnSave({
            siteUrl: data.siteUrl || '',
            adminUsername: data.adminUsername || '',
            adminPassword: data.adminPassword || ''
          });
        } else if (box) {
          returnStatus.textContent += ' 補習社網站尚未開好。請稍後再打開此頁。 The center website is not ready yet. Open this page again in a moment.';
        }
        return;
      }
      returnStatus.textContent = '尚未確認付款。如果已經付款，請稍後再打開此頁。 Payment is not confirmed yet. If you already paid, open this page again in a moment.';
    }).catch(function (error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      returnStatus.textContent = (error && error.message) || '未能查看付款結果。';
    });
    return;
  }

  if (!form) return;

  var priceBox = document.getElementById('center-price');
  var priceValue = document.getElementById('center-price-value');
  var go = document.getElementById('center-go');
  var testSkip = document.getElementById('center-test-skip');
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

  function paintPrice(ready) {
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
    if (priceValue) priceValue.textContent = planText(seats);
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
      paintPrice(!!(data && data.ready));
    }).catch(function () {
      if (request !== priceRequest) return;
      paintPrice(false);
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
      say('請稍後再試。 Please try again.');
      return;
    }
    go.disabled = true;
    say('正在打開每月訂閱。 Opening the monthly subscription.');
    invoke({
      action: 'checkout',
      centerName: form.centerName.value.trim(),
      contactName: form.contactName.value.trim(),
      email: form.email.value.trim(),
      phone: form.phone.value.trim(),
      address: form.address.value.trim(),
      seats: chosenSeats()
    }).then(function (data) {
      if (!data.url) throw new Error('每月訂閱未能打開。');
      location.href = data.url;
    }).catch(function (error) {
      go.disabled = false;
      say((error && error.message) || '每月訂閱未能打開。');
    });
  });

  /* TEMPORARY TEST SKIP. Remove this block, the test button, and the testskip action before official launch. */
  if (testSkip) {
    testSkip.addEventListener('click', function () {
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
      testSkip.disabled = true;
      go.disabled = true;
      say('正在打開測試結果，不會收款。 Opening the test result. No card will be charged.');
      invoke({
        action: 'testskip',
        centerName: form.centerName.value.trim(),
        contactName: form.contactName.value.trim(),
        email: form.email.value.trim(),
        phone: form.phone.value.trim(),
        address: form.address.value.trim(),
        seats: chosenSeats()
      }).then(function (data) {
        if (!data.signup) throw new Error('測試未能打開。');
        location.href = '/centers/return/?signup=' + encodeURIComponent(data.signup);
      }).catch(function (error) {
        testSkip.disabled = false;
        go.disabled = !priceReady;
        say((error && error.message) || '測試未能打開。');
      });
    });
  }
  /* END TEMPORARY TEST SKIP */

  keepP6();
  fillFromLink();
  loadPrice();
})();
