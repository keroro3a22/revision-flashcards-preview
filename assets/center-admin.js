/* abc-tutoring seat list. Passwords are shown once, then only reset. */
(function () {
  var AUTH_KEY = 'p6-sb-auth';
  var cfg = window.SUPABASE_PUBLIC || {};
  var client = null;
  var shown = {};

  function $(id) { return document.getElementById(id); }

  function show(el, on) {
    if (el) el.hidden = !on;
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text || '';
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
    return '';
  }

  function paintGate(mode) {
    show($('admin-signin'), mode === 'signin');
    show($('admin-denied'), mode === 'denied');
    show($('admin-board'), mode === 'board');
    show($('admin-signout'), mode === 'board' || mode === 'denied');
  }

  function passwordCell(seat) {
    if (shown[seat.seat_no]) {
      return '<p class="seat-password" data-password="' + seat.seat_no + '">' + shown[seat.seat_no] + '</p>' +
        '<button type="button" class="btn seat-copy" data-copy="' + seat.seat_no + '">Copy</button>' +
        '<button type="button" class="btn seat-hide" data-hide="' + seat.seat_no + '">Hide</button>';
    }
    if (seat.password_set) return '<span class="seat-set">Password set</span>';
    return '<span class="seat-empty">Not set yet</span>';
  }

  function actionCell(seat) {
    var label = seat.password_set || shown[seat.seat_no] ? 'Reset' : 'Generate password';
    return '<button type="button" class="btn btn-primary seat-reset" data-reset="' + seat.seat_no + '">' + label + '</button>';
  }

  function paintRows(rows) {
    var body = $('seat-rows');
    if (!body) return;
    body.replaceChildren();
    rows.forEach(function (seat) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td><label class="sr-only" for="seat-name-' + seat.seat_no + '">Student name for seat ' + seat.seat_no + '</label>' +
        '<input id="seat-name-' + seat.seat_no + '" class="seat-name" data-name="' + seat.seat_no + '" maxlength="40" value="' +
        String(seat.student_name || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '" /></td>' +
        '<td class="seat-account">' + seat.username + '</td>' +
        '<td class="seat-pass">' + passwordCell(seat) + '</td>' +
        '<td>' + actionCell(seat) + '</td>';
      body.appendChild(tr);
    });
  }

  function loadSeats() {
    return client.from('tutoring_seats')
      .select('seat_no, student_name, username, password_set')
      .eq('center_slug', 'abc-tutoring')
      .order('seat_no', { ascending: true })
      .then(function (result) {
        if (result.error) throw result.error;
        paintRows(result.data || []);
        setText('admin-status', (result.data || []).length + ' P6 accounts');
      });
  }

  function saveName(seatNo, value) {
    var name = String(value || '').trim().slice(0, 40);
    return client.from('tutoring_seats')
      .update({ student_name: name, updated_at: new Date().toISOString() })
      .eq('center_slug', 'abc-tutoring')
      .eq('seat_no', seatNo)
      .then(function (result) {
        if (result.error) throw result.error;
      });
  }

  function readInvokeError(error) {
    var response = error && error.context;
    if (response && typeof response.json === 'function') {
      return response.json().then(function (body) {
        return (body && body.error) || 'Could not make that password.';
      }).catch(function () {
        return 'Could not make that password.';
      });
    }
    return Promise.resolve((error && error.message) || 'Could not make that password.');
  }

  function resetSeat(seatNo, button) {
    if (button) button.disabled = true;
    setText('admin-error', '');
    return client.functions.invoke('center-seats', {
      body: { action: 'reset', seat_no: seatNo }
    }).then(function (result) {
      if (result.error) {
        return readInvokeError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      if (result.data && result.data.error) throw new Error(result.data.error);
      shown[seatNo] = result.data.password;
      return loadSeats();
    }).then(function () {
      setText('admin-note', 'Copy the new password now. After you hide it, the table will not show it again.');
    }).catch(function (err) {
      setText('admin-error', (err && err.message) || 'Could not make that password.');
      show($('admin-error'), true);
    }).then(function () {
      if (button) button.disabled = false;
    });
  }

  function copyPassword(seatNo) {
    var text = shown[seatNo] || '';
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
  }

  function wireBoard() {
    var board = $('admin-board');
    if (!board || board.getAttribute('data-wired') === 'yes') return;
    board.setAttribute('data-wired', 'yes');
    board.addEventListener('click', function (event) {
      var reset = event.target.closest('[data-reset]');
      var copy = event.target.closest('[data-copy]');
      var hide = event.target.closest('[data-hide]');
      if (reset) resetSeat(Number(reset.getAttribute('data-reset')), reset);
      if (copy) copyPassword(Number(copy.getAttribute('data-copy')));
      if (hide) {
        delete shown[Number(hide.getAttribute('data-hide'))];
        loadSeats().catch(function () {});
        setText('admin-note', '');
      }
    });
    board.addEventListener('change', function (event) {
      var field = event.target.closest('[data-name]');
      if (!field) return;
      saveName(Number(field.getAttribute('data-name')), field.value).catch(function () {
        setText('admin-error', 'Could not save that student name.');
        show($('admin-error'), true);
      });
    });
  }

  function afterSession(session) {
    if (!session || !session.user) {
      window.location.replace('/abc-tutoring/account/?next=' + encodeURIComponent('abc-tutoring/admin/'));
      return Promise.resolve();
    }
    var email = session.user.email || '';
    var name = String(email.split('@')[0] || '').toLowerCase();
    if (window.DemoAccount && window.DemoAccount.isSeatName && window.DemoAccount.isSeatName(name)) {
      window.location.replace('/abc-tutoring/');
      return Promise.resolve();
    }
    return client.rpc('is_center_admin').then(function (check) {
      if (!check || check.error || check.data !== true) {
        paintGate('denied');
        return;
      }
      paintGate('board');
      wireBoard();
      return loadSeats();
    });
  }

  function boot() {
    paintGate('signin');
    ensureClient().then(function () {
      return client.auth.getSession();
    }).then(function (result) {
      return afterSession(result.data && result.data.session);
    }).catch(function () {
      paintGate('signin');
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
          shown = {};
          window.location.reload();
        });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
