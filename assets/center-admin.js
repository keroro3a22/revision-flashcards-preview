/* Tutoring-center seat list for the center admin and the site admin.
   The same table shows student name, username, and password.
   Notes sit beside the student name on studio and on a real center admin.
   The abc-tutoring demo table does not show notes.
   These rows are not sign-in accounts. Save or Cancel is required after a change. */
(function () {
  var AUTH_KEY = 'p6-sb-auth';
  var DEFAULT_PASSWORD = 'abc-student';
  var DEFAULT_CENTER = '';
  var DEFAULT_LEVEL = 'p6';
  var LEVELS = [
    { id: 'p1', label: 'P1' },
    { id: 'p2', label: 'P2' },
    { id: 'p3', label: 'P3' },
    { id: 'p4', label: 'P4' },
    { id: 'p5', label: 'P5' },
    { id: 'p6', label: 'P6' }
  ];
  var cfg = window.SUPABASE_PUBLIC || {};
  var client = null;
  var siteMode = document.documentElement.getAttribute('data-admin-scope') === 'site';
  var centers = [];
  var seats = [];
  var filterCenter = DEFAULT_CENTER;
  var filterLevel = DEFAULT_LEVEL;
  var sortKey = 'seat_no';
  var sortDir = 1;
  var drafts = {};

  function demoBoard() {
    if (siteMode) return false;
    try { return !!(window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active()); } catch (e) { return false; }
  }

  function notesOn() {
    if (siteMode) return true;
    if (demoBoard()) return false;
    var center = String(document.documentElement.getAttribute('data-center') || '').toLowerCase();
    return center !== 'abc-tutoring';
  }

  function draftNotes(center, seatNo, seat) {
    if (!notesOn()) return (seat && seat.notes) || '';
    return fieldValue(center, seatNo, 'notes');
  }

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

  function rowKey(center, seatNo) {
    return center + ':' + seatNo;
  }

  function seatLevel(seat) {
    var raw = String((seat && seat.level) || '').toLowerCase();
    if (/^p[1-6]$/.test(raw)) return raw;
    var fromName = String((seat && seat.username) || '').toLowerCase().match(/(?:^|_)p([1-6])(?:_|$)/);
    if (fromName) return 'p' + fromName[1];
    return 'p6';
  }

  function copySeat(seat, extra) {
    var next = {
      center_slug: seat.center_slug,
      seat_no: seat.seat_no,
      student_name: seat.student_name,
      notes: seat.notes || '',
      username: seat.username,
      password: seat.password,
      password_visible: seat.password_visible,
      level: seatLevel(seat)
    };
    if (!extra) return next;
    Object.keys(extra).forEach(function (key) { next[key] = extra[key]; });
    next.level = seatLevel(next);
    return next;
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

  function storedAuth() {
    var raw = '';
    try { raw = localStorage.getItem(AUTH_KEY) || ''; } catch (e) {}
    return raw.indexOf('access_token') !== -1;
  }

  function paintGate(mode) {
    show($('admin-signin'), mode === 'signin');
    show($('admin-denied'), mode === 'denied');
    show($('admin-board'), mode === 'board');
    show($('admin-signout'), mode === 'board' || mode === 'denied');
    show($('admin-filters'), mode === 'board');
  }

  function shownPassword(seat) {
    if (seat.password_visible === false) return '';
    return seat.password || DEFAULT_PASSWORD;
  }

  function originalRow(seat) {
    return {
      student_name: seat.student_name || '',
      notes: seat.notes || '',
      username: seat.username || '',
      password: shownPassword(seat),
      password_visible: seat.password_visible !== false
    };
  }

  function currentDraft(center, seatNo) {
    return drafts[rowKey(center, seatNo)] || null;
  }

  function fieldValue(center, seatNo, field) {
    var input = document.querySelector('[data-center="' + center + '"][data-seat="' + seatNo + '"][data-field="' + field + '"]');
    return input ? input.value : '';
  }

  function rowDirty(center, seat) {
    var draft = currentDraft(center, seat.seat_no);
    var base = originalRow(seat);
    var name = draft ? draft.student_name : fieldValue(center, seat.seat_no, 'student_name');
    var notes = draft ? draft.notes : draftNotes(center, seat.seat_no, seat);
    var username = draft ? draft.username : fieldValue(center, seat.seat_no, 'username');
    var password = draft ? draft.password : fieldValue(center, seat.seat_no, 'password');
    if (!draft) {
      name = fieldValue(center, seat.seat_no, 'student_name') || base.student_name;
      notes = draftNotes(center, seat.seat_no, seat);
      username = fieldValue(center, seat.seat_no, 'username') || base.username;
      password = fieldValue(center, seat.seat_no, 'password');
      if (password === '' && base.password_visible) password = base.password;
    }
    if (!notesOn()) notes = base.notes;
    return name !== base.student_name || notes !== base.notes || username !== base.username || password !== base.password;
  }

  function compareSeats(a, b) {
    var left;
    var right;
    if (sortKey === 'center_slug') {
      left = String(a.center_slug || '');
      right = String(b.center_slug || '');
    } else if (sortKey === 'student_name' || sortKey === 'notes' || sortKey === 'username' || sortKey === 'password') {
      left = String(a[sortKey] || '').toLowerCase();
      right = String(b[sortKey] || '').toLowerCase();
    } else {
      left = Number(a.seat_no || 0);
      right = Number(b.seat_no || 0);
    }
    if (left < right) return -1 * sortDir;
    if (left > right) return 1 * sortDir;
    if (a.center_slug < b.center_slug) return -1;
    if (a.center_slug > b.center_slug) return 1;
    return Number(a.seat_no || 0) - Number(b.seat_no || 0);
  }

  function levelOffered(level) {
    return String(level || '') === DEFAULT_LEVEL;
  }

  function levelLabel(level) {
    var found = LEVELS.filter(function (item) { return item.id === level; })[0];
    return found ? found.label : String(level || '').toUpperCase();
  }

  function visibleSeats() {
    if (!levelOffered(filterLevel)) return [];
    return seats.filter(function (seat) {
      if (seatLevel(seat) !== filterLevel) return false;
      return !filterCenter || seat.center_slug === filterCenter;
    }).slice().sort(compareSeats);
  }

  function sortButton(key, label) {
    var mark = sortKey === key ? (sortDir === 1 ? ' ↑' : ' ↓') : '';
    return '<button type="button" class="seat-sort" data-sort="' + key + '">' + label + mark + '</button>';
  }

  function paintFilter() {
    var levelSelect = $('admin-level-filter');
    if (levelSelect) {
      if (!levelSelect.options.length) {
        LEVELS.forEach(function (level) {
          var option = document.createElement('option');
          option.value = level.id;
          option.textContent = level.label;
          levelSelect.appendChild(option);
        });
      }
      levelSelect.value = filterLevel;
    }
    var select = $('admin-center-filter');
    if (!select || !siteMode) return;
    var current = filterCenter || DEFAULT_CENTER;
    select.replaceChildren();
    var all = document.createElement('option');
    all.value = DEFAULT_CENTER;
    all.textContent = 'All centers';
    all.selected = !current;
    select.appendChild(all);
    centers.forEach(function (center) {
      var option = document.createElement('option');
      option.value = center.slug;
      option.textContent = center.slug;
      option.selected = current === center.slug;
      select.appendChild(option);
    });
    if (!current) {
      select.selectedIndex = 0;
      all.selected = true;
    } else {
      select.value = current;
      if (select.value !== current) {
        filterCenter = DEFAULT_CENTER;
        select.selectedIndex = 0;
        all.selected = true;
      }
    }
  }

  function paintSeatTable(rows) {
    var scroll = document.createElement('div');
    scroll.className = 'studio-scroll';
    var table = document.createElement('table');
    table.className = 'studio-table';
    table.setAttribute('data-shape', 'seats');
    table.setAttribute('data-notes', notesOn() ? 'on' : 'off');
    var notesCol = notesOn() ? '<col class="col-notes" />' : '';
    var notesHead = notesOn() ? '<th>' + sortButton('notes', 'Notes') + '</th>' : '';
    var cols = siteMode
      ? '<colgroup><col class="col-num" /><col class="col-center" /><col class="col-name" />' + notesCol + '<col class="col-user" /><col class="col-pass" /><col class="col-actions" /></colgroup>'
      : '<colgroup><col class="col-num" /><col class="col-name" />' + notesCol + '<col class="col-user" /><col class="col-pass" /><col class="col-actions" /></colgroup>';
    var heads = siteMode
      ? '<th class="is-num">' + sortButton('seat_no', '#') + '</th><th>' + sortButton('center_slug', 'Center') + '</th><th>' + sortButton('student_name', 'Student name') + '</th>' + notesHead + '<th>' + sortButton('username', 'Username') + '</th><th>' + sortButton('password', 'Password') + '</th><th></th>'
      : '<th class="is-num">' + sortButton('seat_no', '#') + '</th><th>' + sortButton('student_name', 'Student name') + '</th>' + notesHead + '<th>' + sortButton('username', 'Username') + '</th><th>' + sortButton('password', 'Password') + '</th><th></th>';
    table.innerHTML = cols + '<thead><tr>' + heads + '</tr></thead>';
    var body = document.createElement('tbody');
    rows.forEach(function (seat) {
      var draft = currentDraft(seat.center_slug, seat.seat_no);
      var base = originalRow(seat);
      var name = draft ? draft.student_name : base.student_name;
      var notes = draft ? draft.notes : base.notes;
      var username = draft ? draft.username : base.username;
      var password = draft ? draft.password : base.password;
      var dirty = draft ? (name !== base.student_name || (notesOn() && notes !== base.notes) || username !== base.username || password !== base.password) : false;
      var hidden = seat.password_visible === false && !draft;
      var tr = document.createElement('tr');
      if (dirty) tr.className = 'is-dirty';
      tr.innerHTML =
        '<td class="is-num">' + seat.seat_no + '</td>' +
        (siteMode ? '<td class="seat-center">' + escapeAttr(seat.center_slug) + '</td>' : '') +
        '<td><input class="seat-field" data-center="' + seat.center_slug + '" data-seat="' + seat.seat_no + '" data-field="student_name" maxlength="40" value="' + escapeAttr(name) + '" /></td>' +
        (notesOn() ? '<td><input class="seat-field" data-center="' + seat.center_slug + '" data-seat="' + seat.seat_no + '" data-field="notes" maxlength="200" value="' + escapeAttr(notes) + '" /></td>' : '') +
        '<td><input class="seat-field" data-center="' + seat.center_slug + '" data-seat="' + seat.seat_no + '" data-field="username" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" value="' + escapeAttr(username) + '" /></td>' +
        '<td><input class="seat-field" data-center="' + seat.center_slug + '" data-seat="' + seat.seat_no + '" data-field="password" maxlength="72" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="' + (hidden ? 'Changed by student' : '') + '" value="' + escapeAttr(password) + '" /></td>' +
        '<td class="seat-actions">' +
          (dirty
            ? '<button type="button" class="seat-save" data-center="' + seat.center_slug + '" data-save="' + seat.seat_no + '">Save</button>' +
              '<button type="button" class="seat-cancel" data-center="' + seat.center_slug + '" data-cancel="' + seat.seat_no + '">Cancel</button>'
            : '') +
          '<button type="button" class="seat-reset" data-center="' + seat.center_slug + '" data-reset="' + seat.seat_no + '">Reset password</button>' +
        '</td>';
      body.appendChild(tr);
    });
    table.appendChild(body);
    scroll.appendChild(table);
    return scroll;
  }

  function paintBoard() {
    var board = $('admin-board');
    if (!board) return;
    board.replaceChildren();
    paintFilter();
    var rows = visibleSeats();
    if (siteMode) {
      var links = document.createElement('p');
      var shownCenters = {};
      rows.forEach(function (seat) { shownCenters[seat.center_slug] = true; });
      Object.keys(shownCenters).sort().forEach(function (slug) {
        var adminLink = document.createElement('a');
        adminLink.className = 'studio-back';
        adminLink.href = slug + '/admin/';
        adminLink.textContent = 'Open ' + slug + ' admin';
        links.appendChild(adminLink);
      });
      board.appendChild(links);
    }
    var wrap = document.createElement('section');
    wrap.className = 'center-admin-block';
    wrap.setAttribute('data-level', filterLevel);
    var heading = document.createElement('h2');
    heading.textContent = levelLabel(filterLevel);
    wrap.appendChild(heading);
    if (!levelOffered(filterLevel)) {
      var closed = document.createElement('p');
      closed.className = 'center-admin-empty';
      closed.textContent = levelLabel(filterLevel) + ' is not offered yet.';
      wrap.appendChild(closed);
    } else if (!rows.length) {
      var empty = document.createElement('p');
      empty.className = 'center-admin-empty';
      empty.textContent = 'No student accounts yet.';
      wrap.appendChild(empty);
    } else {
      wrap.appendChild(paintSeatTable(rows));
    }
    board.appendChild(wrap);
    if (!levelOffered(filterLevel)) {
      setText('admin-status', levelLabel(filterLevel) + ' is not offered yet.');
    } else {
      setText('admin-status', siteMode
        ? (rows.length + ' seats' + (filterCenter ? ' at ' + filterCenter : ''))
        : (rows.length + ' accounts'));
    }
  }

  function rememberDraft(center, seatNo, fieldName) {
    var seat = seats.filter(function (row) {
      return row.center_slug === center && Number(row.seat_no) === Number(seatNo);
    })[0];
    if (!seat) return;
    drafts[rowKey(center, seatNo)] = {
      student_name: fieldValue(center, seatNo, 'student_name'),
      notes: draftNotes(center, seatNo, seat),
      username: fieldValue(center, seatNo, 'username'),
      password: fieldValue(center, seatNo, 'password')
    };
    paintBoard();
    var again = document.querySelector('[data-center="' + center + '"][data-seat="' + seatNo + '"][data-field="' + fieldName + '"]');
    if (again) {
      again.focus();
      try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) {}
    }
  }

  function loadSeats() {
    return Promise.all([
      client.from('tutoring_centers')
        .select('slug, seat_count')
        .order('slug', { ascending: true }),
      client.from('tutoring_seats')
        .select('center_slug, seat_no, student_name, notes, username, password, password_visible, level')
        .order('center_slug', { ascending: true })
        .order('seat_no', { ascending: true })
    ]).then(function (results) {
      var centerResult = results[0];
      var seatResult = results[1];
      if (centerResult.error) throw centerResult.error;
      centers = centerResult.data || [];
      if (seatResult.error && /notes/i.test(String(seatResult.error.message || ''))) {
        return client.from('tutoring_seats')
          .select('center_slug, seat_no, student_name, username, password, password_visible, level')
          .order('center_slug', { ascending: true })
          .order('seat_no', { ascending: true });
      }
      return seatResult;
    }).then(function (seatResult) {
      if (seatResult.error && /level/i.test(String(seatResult.error.message || ''))) {
        return client.from('tutoring_seats')
          .select('center_slug, seat_no, student_name, notes, username, password, password_visible')
          .order('center_slug', { ascending: true })
          .order('seat_no', { ascending: true });
      }
      return seatResult;
    }).then(function (seatResult) {
      if (seatResult.error && /notes|level/i.test(String(seatResult.error.message || ''))) {
        return client.from('tutoring_seats')
          .select('center_slug, seat_no, student_name, username, password, password_visible')
          .order('center_slug', { ascending: true })
          .order('seat_no', { ascending: true });
      }
      return seatResult;
    }).then(function (seatResult) {
      if (seatResult.error) throw seatResult.error;
      seats = (seatResult.data || []).map(function (seat) { return copySeat(seat); });
      paintBoard();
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
    var seat = seats.filter(function (row) {
      return row.center_slug === center && Number(row.seat_no) === Number(seatNo);
    })[0];
    var draft = currentDraft(center, seatNo) || {
      student_name: fieldValue(center, seatNo, 'student_name'),
      notes: draftNotes(center, seatNo, seat),
      username: fieldValue(center, seatNo, 'username'),
      password: fieldValue(center, seatNo, 'password')
    };
    setText('admin-error', '');
    show($('admin-error'), false);
    if (demoBoard()) {
      seats = seats.map(function (seat) {
        if (seat.center_slug !== center || Number(seat.seat_no) !== Number(seatNo)) return seat;
        return copySeat(seat, {
          student_name: draft.student_name,
          notes: draft.notes,
          username: draft.username,
          password: draft.password,
          password_visible: true
        });
      });
      delete drafts[rowKey(center, seatNo)];
      paintBoard();
      return Promise.resolve();
    }
    return invoke({
      action: 'save',
      center_slug: center,
      seat_no: seatNo,
      student_name: draft.student_name,
      notes: draft.notes,
      username: draft.username,
      password: draft.password
    }).then(function () {
      delete drafts[rowKey(center, seatNo)];
      return loadSeats();
    }).catch(function (err) {
      setText('admin-error', (err && err.message) || 'Could not save that seat.');
      show($('admin-error'), true);
    });
  }

  function cancelSeat(center, seatNo) {
    delete drafts[rowKey(center, seatNo)];
    paintBoard();
  }

  function resetSeat(center, seatNo, button) {
    if (!window.confirm('Reset this password? The student will need the new password to sign in.')) {
      return Promise.resolve();
    }
    if (button) button.disabled = true;
    setText('admin-error', '');
    show($('admin-error'), false);
    if (demoBoard()) {
      var localPassword = 'demo-' + String(seatNo) + '-' + String(Date.now()).slice(-4);
      seats = seats.map(function (seat) {
        if (seat.center_slug !== center || Number(seat.seat_no) !== Number(seatNo)) return seat;
        return copySeat(seat, {
          password: localPassword,
          password_visible: true
        });
      });
      delete drafts[rowKey(center, seatNo)];
      paintBoard();
      if (button) button.disabled = false;
      return Promise.resolve();
    }
    return invoke({
      action: 'reset_password',
      center_slug: center,
      seat_no: seatNo
    }).then(function () {
      delete drafts[rowKey(center, seatNo)];
      return loadSeats();
    }).catch(function (err) {
      setText('admin-error', (err && err.message) || 'Could not reset that password.');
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
      var sort = event.target.closest('[data-sort]');
      var save = event.target.closest('[data-save]');
      var cancel = event.target.closest('[data-cancel]');
      var reset = event.target.closest('[data-reset]');
      if (sort) {
        var key = sort.getAttribute('data-sort');
        if (sortKey === key) sortDir = -sortDir;
        else {
          sortKey = key;
          sortDir = 1;
        }
        paintBoard();
        return;
      }
      if (save) saveSeat(save.getAttribute('data-center'), Number(save.getAttribute('data-save')));
      if (cancel) cancelSeat(cancel.getAttribute('data-center'), Number(cancel.getAttribute('data-cancel')));
      if (reset) resetSeat(reset.getAttribute('data-center'), Number(reset.getAttribute('data-reset')), reset);
    });
    board.addEventListener('input', function (event) {
      var field = event.target.closest('[data-field]');
      if (!field) return;
      rememberDraft(field.getAttribute('data-center'), Number(field.getAttribute('data-seat')), field.getAttribute('data-field'));
    });
    var filter = $('admin-center-filter');
    if (filter && filter.getAttribute('data-wired') !== 'yes') {
      filter.setAttribute('data-wired', 'yes');
      filter.addEventListener('change', function () {
        filterCenter = filter.value || DEFAULT_CENTER;
        paintBoard();
      });
    }
    var levelFilter = $('admin-level-filter');
    if (levelFilter && levelFilter.getAttribute('data-wired') !== 'yes') {
      levelFilter.setAttribute('data-wired', 'yes');
      levelFilter.addEventListener('change', function () {
        filterLevel = /^p[1-6]$/.test(levelFilter.value) ? levelFilter.value : DEFAULT_LEVEL;
        paintBoard();
      });
    }
  }

  function openBoard() {
    if (siteMode) filterCenter = DEFAULT_CENTER;
    filterLevel = DEFAULT_LEVEL;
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
      (window.DemoAccount.isStudentName && window.DemoAccount.isStudentName(name)) ||
      (window.DemoAccount.learnerActive && window.DemoAccount.learnerActive())
    )) {
      window.location.replace('/abc-tutoring/account/?next=' + encodeURIComponent('abc-tutoring/admin/'));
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
    if (siteMode || storedAuth()) paintGate('board');
    else paintGate('signin');
    ensureClient().then(function () {
      return client.auth.getSession();
    }).then(function (result) {
      return afterSession(result.data && result.data.session);
    }).catch(function () {
      paintGate(siteMode || storedAuth() ? 'denied' : 'signin');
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
          var skipClaim = window.DemoAccount && window.DemoAccount.isDemoName && window.DemoAccount.isDemoName(username && username.value);
          var claimed = skipClaim ? Promise.resolve({ data: true }) : client.rpc('claim_session');
          return claimed.then(function () {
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
