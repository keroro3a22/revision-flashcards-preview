/* Tutoring-center seat list for the center admin and the site admin.
   The same table shows student name, username, and password.
   These rows are not sign-in accounts. Reset clears the row. */
(function () {
  var AUTH_KEY = 'p6-sb-auth';
  var cfg = window.SUPABASE_PUBLIC || {};
  var client = null;
  var siteMode = document.documentElement.getAttribute('data-admin-scope') === 'site';

  function $(id) { return document.getElementById(id); }

  function show(el, on) {
    if (el) el.hidden = !on;
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text || '';
  }

  function escapeAttr(value) {
    return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function ensureClient() {
    if (!cfg.url || !cfg.key || !window.supabase || !window.supabase.createClient) {
      return Promise.reject(new Error('Sign-in is not ready on this copy of the site.'));
    }
    if (!client) {
      client = window.supabase.createClient(cfg.url, cfg.key, {
        auth: {
          storageKey: AUTH_KEY,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });
    }
    return Promise.resolve(client);
  }

  function loginName(value) {
    if (window.DemoAccount && window.DemoAccount.loginName) return window.DemoAccount.loginName(value);
    return String(value || '').trim().toLowerCase();
  }

  function emailFor(name) {
    var login = loginName(name);
    if (window.ProgressSync && window.ProgressSync.emailForUsername) {
      var email = window.ProgressSync.emailForUsername(login);
      if (email) return email;
    }
    if (window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(name)) {
      return login + '@learners.localhost';
    }
    return login ? login + '@learners.localhost' : '';
  }

  function paintGate(mode) {
    show($('admin-signin'), mode === 'signin');
    show($('admin-denied'), mode === 'denied');
    show($('admin-board'), mode === 'board');
    show($('admin-signout'), mode === 'board' || mode === 'denied');
  }

  function fieldValue(center, seatNo, field) {
    var input = document.querySelector('[data-center="' + center + '"][data-seat="' + seatNo + '"][data-field="' + field + '"]');
    return input ? input.value : '';
  }

  function paintCenter(center, rows) {
    var wrap = document.createElement('section');
    wrap.className = 'center-admin-block';
    wrap.setAttribute('data-center-block', center.slug);
    var title = document.createElement('h2');
    title.textContent = center.slug;
    wrap.appendChild(title);
    if (siteMode) {
      var links = document.createElement('p');
      var adminLink = document.createElement('a');
      adminLink.className = 'studio-back';
      adminLink.href = center.slug + '/admin/';
      adminLink.textContent = 'Open ' + center.slug + ' admin';
      links.appendChild(adminLink);
      wrap.appendChild(links);
    }
    var scroll = document.createElement('div');
    scroll.className = 'studio-scroll';
    var table = document.createElement('table');
    table.className = 'studio-table';
    table.setAttribute('data-shape', 'seats');
    table.innerHTML =
      '<thead><tr><th>#</th><th>Student name</th><th>Username</th><th>Password</th><th></th></tr></thead>';
    var body = document.createElement('tbody');
    rows.forEach(function (seat) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td class="is-num">' + seat.seat_no + '</td>' +
        '<td><input class="seat-field" data-center="' + center.slug + '" data-seat="' + seat.seat_no + '" data-field="student_name" maxlength="40" value="' + escapeAttr(seat.student_name) + '" /></td>' +
        '<td><input class="seat-field" data-center="' + center.slug + '" data-seat="' + seat.seat_no + '" data-field="username" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" value="' + escapeAttr(seat.username) + '" /></td>' +
        '<td><input class="seat-field" data-center="' + center.slug + '" data-seat="' + seat.seat_no + '" data-field="password" maxlength="72" autocapitalize="none" autocorrect="off" spellcheck="false" value="' + escapeAttr(seat.password) + '" /></td>' +
        '<td><button type="button" class="seat-reset" data-center="' + center.slug + '" data-reset="' + seat.seat_no + '">Reset</button></td>';
      body.appendChild(tr);
    });
    table.appendChild(body);
    scroll.appendChild(table);
    wrap.appendChild(scroll);
    return wrap;
  }

  function loadSeats() {
    return client.from('tutoring_centers')
      .select('slug, seat_count')
      .order('slug', { ascending: true })
      .then(function (centers) {
        if (centers.error) throw centers.error;
        return client.from('tutoring_seats')
          .select('center_slug, seat_no, student_name, username, password')
          .order('center_slug', { ascending: true })
          .order('seat_no', { ascending: true })
          .then(function (seats) {
            if (seats.error) throw seats.error;
            var board = $('admin-board');
            if (!board) return;
            board.replaceChildren();
            var list = centers.data || [];
            var rows = seats.data || [];
            list.forEach(function (center) {
              board.appendChild(paintCenter(center, rows.filter(function (seat) {
                return seat.center_slug === center.slug;
              })));
            });
            setText('admin-status', list.length === 1
              ? ((rows.length || 0) + ' accounts')
              : (list.length + ' tutoring centers'));
          });
      });
  }

  function readInvokeError(error) {
    var response = error && error.context;
    if (response && typeof response.json === 'function') {
      return response.json().then(function (body) {
        return (body && body.error) || 'Could not save that seat.';
      }).catch(function () {
        return 'Could not save that seat.';
      });
    }
    return Promise.resolve((error && error.message) || 'Could not save that seat.');
  }

  function invoke(body) {
    return client.functions.invoke('center-seats', { body: body }).then(function (result) {
      if (result.error) {
        return readInvokeError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      if (result.data && result.data.error) throw new Error(result.data.error);
      return result.data;
    });
  }

  function saveSeat(center, seatNo) {
    setText('admin-error', '');
    show($('admin-error'), false);
    return invoke({
      action: 'save',
      center_slug: center,
      seat_no: seatNo,
      student_name: fieldValue(center, seatNo, 'student_name'),
      username: fieldValue(center, seatNo, 'username'),
      password: fieldValue(center, seatNo, 'password')
    }).then(function () {
      return loadSeats();
    }).catch(function (err) {
      setText('admin-error', (err && err.message) || 'Could not save that seat.');
      show($('admin-error'), true);
    });
  }

  function resetSeat(center, seatNo, button) {
    if (button) button.disabled = true;
    setText('admin-error', '');
    show($('admin-error'), false);
    return invoke({
      action: 'reset',
      center_slug: center,
      seat_no: seatNo
    }).then(function () {
      return loadSeats();
    }).catch(function (err) {
      setText('admin-error', (err && err.message) || 'Could not reset that seat.');
      show($('admin-error'), true);
    }).then(function () {
      if (button) button.disabled = false;
    });
  }

  function wireBoard() {
    var board = $('admin-board');
    if (!board || board.getAttribute('data-wired') === 'yes') return;
    board.setAttribute('data-wired', 'yes');
    board.addEventListener('click', function (event) {
      var reset = event.target.closest('[data-reset]');
      if (!reset) return;
      resetSeat(reset.getAttribute('data-center'), Number(reset.getAttribute('data-reset')), reset);
    });
    board.addEventListener('change', function (event) {
      var field = event.target.closest('[data-field]');
      if (!field) return;
      saveSeat(field.getAttribute('data-center'), Number(field.getAttribute('data-seat')));
    });
  }

  function openBoard() {
    paintGate('board');
    wireBoard();
    return loadSeats();
  }

  function afterSession(session) {
    if (!session || !session.user) {
      if (siteMode) {
        window.location.replace('account/?next=' + encodeURIComponent('studio/centers/'));
        return Promise.resolve();
      }
      window.location.replace('/abc-tutoring/account/?next=' + encodeURIComponent('abc-tutoring/admin/'));
      return Promise.resolve();
    }
    var email = session.user.email || '';
    var name = String(email.split('@')[0] || '').toLowerCase();
    if (!siteMode && window.DemoAccount && (
      (window.DemoAccount.isSeatName && window.DemoAccount.isSeatName(name)) ||
      (window.DemoAccount.isStudentName && window.DemoAccount.isStudentName(name))
    )) {
      window.location.replace('/abc-tutoring/');
      return Promise.resolve();
    }
    var check = siteMode
      ? client.rpc('is_content_editor')
      : client.rpc('is_center_admin').then(function (center) {
        if (center && center.data === true) return center;
        return client.rpc('is_content_editor');
      });
    return check.then(function (result) {
      if (!result || result.error || result.data !== true) {
        paintGate('denied');
        return;
      }
      return openBoard();
    });
  }

  function boot() {
    paintGate(siteMode ? 'board' : 'signin');
    ensureClient().then(function () {
      return client.auth.getSession();
    }).then(function (result) {
      return afterSession(result.data && result.data.session);
    }).catch(function () {
      paintGate(siteMode ? 'denied' : 'signin');
      setText('admin-error', 'Could not open the seat list. Check the connection and try again.');
      show($('admin-error'), true);
    });

    var form = $('admin-form');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var username = $('admin-username');
        var password = $('admin-password');
        var submit = $('admin-submit');
        var email = emailFor(username && username.value);
        setText('admin-signin-error', '');
        show($('admin-signin-error'), false);
        if (!email) {
          setText('admin-signin-error', 'Use the center username.');
          show($('admin-signin-error'), true);
          return;
        }
        if (submit) submit.disabled = true;
        ensureClient().then(function () {
          return client.auth.signInWithPassword({
            email: email,
            password: password ? password.value : ''
          });
        }).then(function (result) {
          if (result.error || !result.data || !result.data.session) {
            throw new Error('That username and password do not match.');
          }
          return client.rpc('claim_session').then(function () {
            return afterSession(result.data.session);
          });
        }).catch(function (err) {
          setText('admin-signin-error', (err && err.message) || 'Sign-in failed. Try again.');
          show($('admin-signin-error'), true);
        }).then(function () {
          if (submit) submit.disabled = false;
        });
      });
    }

    var signOut = $('admin-signout');
    if (signOut) {
      signOut.addEventListener('click', function () {
        ensureClient().then(function () {
          return client.auth.signOut({ scope: 'local' });
        }).catch(function () {}).then(function () {
          window.location.reload();
        });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
