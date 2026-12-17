/* Orders and sales for lesson editors.
   Real payments only. A missing money column stays blank. */
(function () {
  var PLAN = {
    unit: '這一個單元',
    semester: '用到該書最後',
    year: '用到學年尾'
  };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var db = null;

  function client() {
    var cfg = window.SUPABASE_PUBLIC || {};
    if (!window.supabase || !cfg.url || !cfg.key) return null;
    return window.supabase.createClient(cfg.url, cfg.key, {
      auth: { storageKey: 'p6-sb-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
  }

  function when(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-HK', {
      timeZone: 'Asia/Hong_Kong',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date);
  }

  function day(value) {
    var match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return '';
    return Number(match[3]) + ' ' + MONTHS[Number(match[2]) - 1] + ' ' + match[1];
  }

  function money(value) {
    if (value === null || value === undefined || value === '') return '';
    var n = Math.round(Number(value) * 100) / 100;
    if (!isFinite(n)) return '';
    return n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  }

  function dollars(value) {
    var text = money(value);
    return text ? 'HK$' + text : '';
  }

  function planName(value) {
    if (!value) return '';
    return PLAN[value] || value;
  }

  function charge(order) {
    if (!order || order.charged === null || order.charged === undefined || order.charged === '') return null;
    var n = Number(order.charged);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  function hkdAmount(order) {
    var code = String(order && order.currency || '').trim().toUpperCase();
    if (code && code !== 'HKD') return null;
    return charge(order);
  }

  function unitsText(units) {
    var list = [];
    (units || []).forEach(function (unit) {
      var n = Math.round(Number(unit));
      if (n >= 1 && n <= 6 && list.indexOf(n) === -1) list.push(n);
    });
    list.sort(function (a, b) { return a - b; });
    if (!list.length) return '';
    var parts = [];
    var start = list[0];
    var prev = list[0];
    var i;
    for (i = 1; i <= list.length; i++) {
      var n = list[i];
      if (n === prev + 1) {
        prev = n;
        continue;
      }
      parts.push(start === prev ? String(start) : start + '–' + prev);
      start = n;
      prev = n;
    }
    return parts.join(', ');
  }

  function booksOf(order) {
    return Array.isArray(order && order.books) ? order.books : [];
  }

  function lines(cell, values) {
    var any = values.some(function (value) { return value; });
    if (!any) {
      cell.textContent = '';
      return;
    }
    cell.replaceChildren();
    values.forEach(function (value, index) {
      if (index) cell.appendChild(document.createElement('br'));
      cell.appendChild(document.createTextNode(value || ''));
    });
  }

  function paragraph(parent, text) {
    var row = document.createElement('p');
    row.textContent = text;
    parent.appendChild(row);
    return row;
  }

  function splitTable(host, rows, label, emptyText) {
    if (!host) return;
    host.replaceChildren();
    if (!rows.length) {
      paragraph(host, emptyText || 'None yet.');
      return;
    }
    var table = document.createElement('table');
    table.className = 'orders-split-table';
    var head = document.createElement('tr');
    [label, 'Paid orders', 'Charged'].forEach(function (title) {
      var cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = title;
      head.appendChild(cell);
    });
    var thead = document.createElement('thead');
    thead.appendChild(head);
    var body = document.createElement('tbody');
    rows.forEach(function (row) {
      var line = document.createElement('tr');
      [row.label, String(row.count), dollars(row.total)].forEach(function (value) {
        var cell = document.createElement('td');
        cell.textContent = value;
        line.appendChild(cell);
      });
      body.appendChild(line);
    });
    table.appendChild(thead);
    table.appendChild(body);
    host.appendChild(table);
  }

  function group(orders, keyOf) {
    var map = {};
    var list = [];
    orders.forEach(function (order) {
      var key = keyOf(order);
      if (!key) return;
      if (!map[key]) {
        map[key] = { label: key, count: 0, total: null };
        list.push(map[key]);
      }
      map[key].count += 1;
      var amount = hkdAmount(order);
      if (amount === null) return;
      map[key].total = Math.round(((map[key].total || 0) + amount) * 100) / 100;
    });
    list.sort(function (a, b) { return a.label < b.label ? -1 : a.label > b.label ? 1 : 0; });
    return list;
  }

  function bookKey(order) {
    var seen = {};
    var labels = [];
    booksOf(order).forEach(function (book) {
      var publisher = String(book.publisher || '').trim();
      var edition = String(book.edition || '').trim();
      var level = String(book.level || '').trim();
      if (!publisher && !edition && !level) return;
      var id = [publisher, edition, level].join('|');
      if (seen[id]) return;
      seen[id] = true;
      labels.push([publisher, edition, level].filter(Boolean).join(' · '));
    });
    return labels.join('; ');
  }

  function paintSummary(orders) {
    var count = document.getElementById('orders-count');
    var total = document.getElementById('orders-total');
    var note = document.getElementById('orders-total-note');
    var known = 0;
    var missing = 0;
    var sum = null;
    orders.forEach(function (order) {
      var amount = hkdAmount(order);
      var code = String(order.currency || '').trim().toUpperCase();
      if (amount === null) {
        if (!code || code === 'HKD') missing += 1;
        return;
      }
      known += 1;
      sum = Math.round(((sum || 0) + amount) * 100) / 100;
    });
    if (count) count.textContent = String(orders.length);
    if (total) total.textContent = dollars(sum);
    if (note) {
      note.hidden = !(known > 0 && missing > 0);
      note.textContent = note.hidden ? '' : 'Orders with no charged amount are not in this total.';
    }
    var empty = orders.length ? 'Not recorded yet.' : 'None yet.';
    splitTable(document.getElementById('orders-by-plan'), group(orders, function (order) {
      return planName(order.plan);
    }), 'Plan', empty);
    splitTable(document.getElementById('orders-by-book'), group(orders, bookKey), 'Book', empty);
  }

  function cell(row, className) {
    var item = document.createElement('td');
    if (className) item.className = className;
    row.appendChild(item);
    return item;
  }

  function invoiceNote(cell, text) {
    var old = cell.querySelector('.orders-invoice-note');
    if (old) old.remove();
    if (!text) return;
    var line = document.createElement('p');
    line.className = 'orders-invoice-note';
    line.textContent = text;
    cell.appendChild(line);
  }

  function openInvoice(order, button) {
    var paymentId = String(order.paymentId || '');
    var cell = button.parentNode;
    if (button.disabled) return;
    if (!db || !window.InvoicePdf || !window.InvoicePdf.open) {
      invoiceNote(cell, 'The invoice could not be made.');
      return;
    }
    var tab = window.open('', '_blank');
    if (!tab) {
      invoiceNote(cell, 'Allow a new tab, then press Invoice again.');
      return;
    }
    try {
      tab.document.title = 'Invoice';
      tab.document.body.textContent = 'Making the invoice…';
    } catch (e) {}
    button.disabled = true;
    invoiceNote(cell, 'Making the invoice…');
    db.functions.invoke('practice-checkout', {
      body: { id: paymentId, invoice: true }
    }).then(function (result) {
      var data = result && result.data;
      var invoice = data && data.invoice;
      if (!result || result.error || !invoice) throw new Error('missing');
      if (!invoice.account) invoice.account = order.username || '';
      return window.InvoicePdf.open(invoice, tab);
    }).then(function () {
      button.disabled = false;
      invoiceNote(cell, '');
    }).catch(function () {
      button.disabled = false;
      invoiceNote(cell, 'The invoice could not be made.');
      try {
        if (tab && !tab.closed) tab.document.body.textContent = 'The invoice could not be made.';
      } catch (e) {}
    });
  }

  function paintOrders(orders) {
    var host = document.getElementById('orders-list');
    if (!host) return;
    host.replaceChildren();
    if (!orders.length) {
      paragraph(host, 'No paid orders yet.');
      return;
    }
    var table = document.createElement('table');
    table.className = 'orders-table';
    var head = document.createElement('tr');
    [
      'Date and time',
      'Username',
      'Publisher',
      'Edition',
      'Level',
      'Term',
      'Unit',
      'Plan',
      'List price',
      'Coupon amount',
      'Amount charged',
      'Currency',
      'Airwallex payment',
      'Open until',
      'Invoice'
    ].forEach(function (title) {
      var item = document.createElement('th');
      item.scope = 'col';
      item.textContent = title;
      head.appendChild(item);
    });
    var thead = document.createElement('thead');
    thead.appendChild(head);
    var body = document.createElement('tbody');
    orders.forEach(function (order) {
      var books = booksOf(order);
      var row = document.createElement('tr');
      cell(row).textContent = when(order.at);
      cell(row).textContent = order.username || '';
      lines(cell(row), books.map(function (book) { return book.publisher || ''; }));
      lines(cell(row), books.map(function (book) { return book.edition || ''; }));
      lines(cell(row), books.map(function (book) { return book.level || ''; }));
      lines(cell(row), books.map(function (book) { return book.term || ''; }));
      lines(cell(row), books.map(function (book) { return unitsText(book.units); }));
      cell(row).textContent = planName(order.plan);
      cell(row).textContent = money(order.listPrice);
      cell(row).textContent = money(order.couponAmount);
      cell(row).textContent = money(order.charged);
      cell(row).textContent = order.currency || '';
      cell(row, 'orders-id').textContent = order.paymentId || '';
      var untils = [];
      books.forEach(function (book) {
        var text = day(book.openUntil);
        if (text && untils.indexOf(text) === -1) untils.push(text);
      });
      lines(cell(row), untils);
      var invoice = cell(row);
      var paymentId = String(order.paymentId || '');
      if (/^int_[A-Za-z0-9]+$/.test(paymentId)) {
        var open = document.createElement('button');
        open.type = 'button';
        open.className = 'orders-invoice';
        open.textContent = 'Invoice';
        open.addEventListener('click', function () {
          openInvoice(order, open);
        });
        invoice.appendChild(open);
      }
      body.appendChild(row);
    });
    table.appendChild(thead);
    table.appendChild(body);
    var scroll = document.createElement('div');
    scroll.className = 'orders-scroll';
    scroll.appendChild(table);
    host.appendChild(scroll);
  }

  function show(data) {
    var main = document.getElementById('orders-main');
    var orders = data && Array.isArray(data.orders) ? data.orders : [];
    if (main) main.hidden = false;
    paintSummary(orders);
    paintOrders(orders);
  }

  function boot() {
    db = client();
    var gate = document.getElementById('orders-gate');
    if (!db) {
      if (gate) {
        gate.hidden = false;
        gate.textContent = 'The database script did not load.';
      }
      return;
    }
    db.auth.getSession().then(function (result) {
      var session = result.data && result.data.session;
      if (!session) {
        window.location.replace('account/?next=' + encodeURIComponent('studio/orders/'));
        return;
      }
      db.rpc('is_content_editor').then(function (check) {
        if (check.error || check.data !== true) {
          if (gate) gate.hidden = false;
          return;
        }
        db.rpc('practice_orders').then(function (loaded) {
          var data = loaded && loaded.data;
          if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch (e) { data = null; }
          }
          if (loaded.error || !data || data.allowed !== true) {
            if (gate) {
              gate.hidden = false;
              gate.textContent = loaded.error ? 'Orders could not be loaded.' : 'This account cannot see orders.';
            }
            return;
          }
          show(data);
        });
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
