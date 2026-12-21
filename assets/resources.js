/* The Resources shelf for the current book. Prices are visible. Files stay locked. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Resources = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  function text(value) {
    return String(value || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function formatPrice(value) {
    var amount = Number(value);
    if (!isFinite(amount)) return 'HK$0';
    var rounded = Math.round(amount * 100) / 100;
    return 'HK$' + (rounded % 1 ? rounded.toFixed(2) : String(rounded));
  }

  function kindLabel(kind) {
    return kind === 'practice-paper' ? 'Practice paper' : 'Mock test';
  }

  function client() {
    var cfg = root && root.SUPABASE_PUBLIC;
    if (!cfg || !cfg.url || !cfg.key || !root.supabase || !root.supabase.createClient) return null;
    var opts = root.DemoAccount && root.DemoAccount.clientOptions
      ? root.DemoAccount.clientOptions()
      : { auth: { persistSession: false, autoRefreshToken: false } };
    return root.supabase.createClient(cfg.url, cfg.key, opts);
  }

  function paint(box, rows) {
    box.replaceChildren();
    if (!rows.length) {
      var empty = document.createElement('p');
      empty.className = 'resource-empty';
      empty.textContent = 'No papers for this book yet.';
      box.appendChild(empty);
      return;
    }
    var list = document.createElement('div');
    list.className = 'resource-list';
    rows.forEach(function (row) {
      var card = document.createElement('article');
      card.className = 'resource-card';
      var title = document.createElement('h3');
      title.textContent = row.title || 'Untitled paper';
      var meta = document.createElement('p');
      meta.className = 'resource-meta';
      meta.textContent = kindLabel(row.kind) + ' · ' + formatPrice(row.price);
      card.appendChild(title);
      card.appendChild(meta);
      if (row.note) {
        var note = document.createElement('p');
        note.textContent = row.note;
        card.appendChild(note);
      }
      var button = document.createElement('button');
      button.type = 'button';
      var demo = false;
      try { demo = !!(root.DemoAccount && root.DemoAccount.active && root.DemoAccount.active()); } catch (e) {}
      if (demo) {
        button.disabled = false;
        button.textContent = 'Download';
        button.addEventListener('click', function () { openDemoPaper(button, row); });
      } else {
        button.disabled = true;
        button.textContent = 'Download locked';
        enableTestPay(button, row);
      }
      card.appendChild(button);
      list.appendChild(card);
    });
    box.appendChild(list);
  }

  function openDemoPaper(button, row) {
    var path = String(row && row.file_path || '').trim();
    if (!path) {
      button.textContent = 'No file yet';
      return;
    }
    var db = client();
    if (!db || !db.storage) {
      button.textContent = 'Download';
      return;
    }
    button.disabled = true;
    button.textContent = 'Opening…';
    db.storage.from('lesson-inbox').createSignedUrl(path, 60).then(function (result) {
      button.disabled = false;
      button.textContent = 'Download';
      var href = result && result.data && result.data.signedUrl;
      if (!href) {
        button.textContent = 'Could not open';
        return;
      }
      window.open(href, '_blank', 'noopener');
    }).catch(function () {
      button.disabled = false;
      button.textContent = 'Could not open';
    });
  }

  function paymentBase() {
    if (typeof root.PAYMENT_API === 'string') return root.PAYMENT_API.replace(/\/$/, '');
    return '';
  }

  function enableTestPay(button, row) {
    fetch(paymentBase() + '/api/payments/health').then(function (response) {
      if (!response.ok) return null;
      return response.json();
    }).then(function (body) {
      if (!body || !body.ok) return;
      button.disabled = false;
      button.textContent = 'Test payment';
      button.addEventListener('click', function () { startTestPay(button, row); });
    }).catch(function () {});
  }

  function startTestPay(button, row) {
    button.disabled = true;
    button.textContent = 'Opening test payment…';
    fetch(paymentBase() + '/api/payments/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ resourceId: row.id })
    }).then(function (response) {
      return response.json().then(function (body) { return { ok: response.ok, body: body }; });
    }).then(function (result) {
      if (!result.ok) throw new Error(result.body.error || 'The test payment could not be started.');
      return openCheckout(result.body);
    }).catch(function (error) {
      button.disabled = false;
      button.textContent = 'Test payment';
      window.alert(error.message || 'The test payment could not be started.');
    });
  }

  function openCheckout(data) {
    var success = location.origin + '/payment-return/';
    function go(payments) {
      payments.redirectToCheckout({
        env: 'sandbox',
        mode: 'payment',
        intent_id: data.intentId,
        client_secret: data.clientSecret,
        currency: data.currency || 'HKD',
        country_code: data.countryCode || 'HK',
        successUrl: success
      });
    }
    if (root.AirwallexComponentsSDK) {
      return root.AirwallexComponentsSDK.init({ env: 'sandbox', enabledElements: ['payments'] }).then(function (pack) {
        go(pack.payments);
      });
    }
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://static.airwallex.com/components/sdk/v1/index.js';
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('The payment page did not load.')); };
      document.head.appendChild(script);
    }).then(function () {
      return root.AirwallexComponentsSDK.init({ env: 'sandbox', enabledElements: ['payments'] });
    }).then(function (pack) { go(pack.payments); });
  }

  function mount(place, box) {
    if (!box) return;
    box.replaceChildren();
    var waiting = document.createElement('p');
    waiting.className = 'resource-empty';
    waiting.textContent = 'Loading papers…';
    box.appendChild(waiting);
    var db = client();
    if (!db) {
      waiting.textContent = 'No papers for this book yet.';
      return;
    }
    var table = root.DemoAccount && root.DemoAccount.resourcesTable ? root.DemoAccount.resourcesTable() : 'resources_live';
    var fields = table === 'resources_demo' ? 'id,title,kind,price,note,file_path' : 'id,title,kind,price,note';
    db.from(table).select(fields)
      .eq('book', place.book).eq('series', place.series).eq('term', place.term).eq('level', place.level)
      .order('id', { ascending: true })
      .then(function (result) {
        paint(box, result.error ? [] : (result.data || []));
      }).catch(function () { paint(box, []); });
  }

  return { formatPrice: formatPrice, kindLabel: kindLabel, mount: mount };
});
