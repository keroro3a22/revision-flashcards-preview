/* Teacher page for the center name and logo.
   The site sets the browser tab title. Demo edits stay on this page. */
(function () {
  var AUTH_KEY = 'p6-sb-auth';
  var cfg = window.SUPABASE_PUBLIC || {};
  var client = null;
  var slug = document.documentElement.getAttribute('data-center') || 'abc-tutoring';
  var saved = { display_name: slug, logo_url: '' };
  var pendingLogo = '';
  var clearLogo = false;

  function $(id) { return document.getElementById(id); }

  function show(el, on) {
    if (el) el.hidden = !on;
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text || '';
  }

  function demoBoard() {
    try { return !!(window.DemoAccount && window.DemoAccount.active && window.DemoAccount.active()); } catch (e) { return false; }
  }

  function storedAuth() {
    var raw = '';
    try { raw = localStorage.getItem(AUTH_KEY) || ''; } catch (e) {}
    return raw.indexOf('access_token') !== -1;
  }

  function paintGate(mode) {
    show($('admin-signin'), mode === 'signin');
    show($('admin-denied'), mode === 'denied');
    show($('brand-board'), mode === 'board');
    show($('admin-signout'), mode === 'board' || mode === 'denied');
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
    return login ? login + '@learners.localhost' : '';
  }

  function currentName() {
    var input = $('brand-name');
    return String((input && input.value) || '').trim();
  }

  function paintPreview() {
    var preview = $('brand-preview');
    var name = currentName() || saved.display_name || slug;
    var logo = clearLogo ? '' : (pendingLogo || saved.logo_url || '');
    if (!preview) return;
    preview.replaceChildren();
    if (logo) {
      var img = document.createElement('img');
      img.src = logo;
      img.alt = '';
      preview.appendChild(img);
    }
    var label = document.createElement('span');
    label.textContent = name;
    preview.appendChild(label);
    var titleNote = $('brand-tab-preview');
    if (titleNote) titleNote.textContent = 'Center details · ' + name;
  }

  function fillForm() {
    var input = $('brand-name');
    if (input) input.value = saved.display_name || slug;
    pendingLogo = '';
    clearLogo = false;
    var file = $('brand-logo');
    if (file) file.value = '';
    paintPreview();
  }

  function loadBrand() {
    return client.from('tutoring_centers')
      .select('slug, display_name, logo_url')
      .eq('slug', slug)
      .maybeSingle()
      .then(function (result) {
        if (result.error) throw result.error;
        var row = result.data || {};
        saved = {
          display_name: String(row.display_name || slug),
          logo_url: String(row.logo_url || '')
        };
        fillForm();
      });
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        resolve('');
        return;
      }
      if (!/^image\/(png|jpeg|webp)$/.test(file.type || '')) {
        reject(new Error('Use a PNG, JPEG, or WebP logo.'));
        return;
      }
      if (file.size > 400000) {
        reject(new Error('Use a logo under 400 KB.'));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('That logo could not be read.')); };
      reader.readAsDataURL(file);
    });
  }

  function readInvokeError(error) {
    var response = error && error.context;
    if (response && typeof response.json === 'function') {
      return response.json().then(function (body) {
        return (body && body.error) || 'Could not save the center details.';
      }).catch(function () {
        return 'Could not save the center details.';
      });
    }
    return Promise.resolve((error && error.message) || 'Could not save the center details.');
  }

  function saveBrand() {
    var name = currentName();
    setText('admin-error', '');
    show($('admin-error'), false);
    if (!name) {
      setText('admin-error', 'Enter the center name.');
      show($('admin-error'), true);
      return Promise.resolve();
    }
    if (demoBoard()) {
      saved = {
        display_name: name,
        logo_url: clearLogo ? '' : (pendingLogo || saved.logo_url || '')
      };
      pendingLogo = '';
      clearLogo = false;
      fillForm();
      setText('admin-status', 'On this demo, those changes stay on this page. Refresh brings the original name and logo back.');
      return Promise.resolve();
    }
    var save = $('brand-save');
    if (save) save.disabled = true;
    return client.functions.invoke('center-brand', {
      body: {
        action: 'save',
        center_slug: slug,
        display_name: name,
        logo_data: pendingLogo || '',
        clear_logo: clearLogo
      }
    }).then(function (result) {
      if (result.error) {
        return readInvokeError(result.error).then(function (message) {
          throw new Error(message);
        });
      }
      if (result.data && result.data.error) throw new Error(result.data.error);
      saved = {
        display_name: String((result.data && result.data.display_name) || name),
        logo_url: String((result.data && result.data.logo_url) || '')
      };
      pendingLogo = '';
      clearLogo = false;
      fillForm();
      setText('admin-status', 'Center name and logo saved.');
      if (window.DemoAccount && window.DemoAccount.applyBrand) window.DemoAccount.applyBrand(saved);
    }).catch(function (err) {
      setText('admin-error', (err && err.message) || 'Could not save the center details.');
      show($('admin-error'), true);
    }).then(function () {
      if (save) save.disabled = false;
    });
  }

  function afterSession(session) {
    if (!session || !session.user) {
      window.location.replace('/abc-tutoring/account/?next=' + encodeURIComponent('abc-tutoring/admin/center/'));
      return Promise.resolve();
    }
    var email = session.user.email || '';
    var name = String(email.split('@')[0] || '').toLowerCase();
    if (window.DemoAccount && (
      (window.DemoAccount.isSeatName && window.DemoAccount.isSeatName(name)) ||
      (window.DemoAccount.isStudentName && window.DemoAccount.isStudentName(name)) ||
      (window.DemoAccount.learnerActive && window.DemoAccount.learnerActive())
    )) {
      window.location.replace('/abc-tutoring/account/?next=' + encodeURIComponent('abc-tutoring/admin/center/'));
      return Promise.resolve();
    }
    return client.rpc('is_center_admin').then(function (center) {
      if (center && center.data === true) return center;
      return client.rpc('is_content_editor');
    }).then(function (result) {
      if (!result || result.error || result.data !== true) {
        paintGate('denied');
        return;
      }
      paintGate('board');
      return loadBrand();
    });
  }

  function boot() {
    if (storedAuth()) paintGate('board');
    else paintGate('signin');
    ensureClient().then(function () {
      return client.auth.getSession();
    }).then(function (result) {
      return afterSession(result.data && result.data.session);
    }).catch(function () {
      paintGate(storedAuth() ? 'denied' : 'signin');
      setText('admin-error', 'Could not open the center details. Check the connection and try again.');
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

    var nameInput = $('brand-name');
    if (nameInput) nameInput.addEventListener('input', paintPreview);

    var logoInput = $('brand-logo');
    if (logoInput) {
      logoInput.addEventListener('change', function () {
        var file = logoInput.files && logoInput.files[0];
        setText('admin-error', '');
        show($('admin-error'), false);
        readFile(file).then(function (data) {
          pendingLogo = data;
          if (data) clearLogo = false;
          paintPreview();
        }).catch(function (err) {
          pendingLogo = '';
          logoInput.value = '';
          setText('admin-error', (err && err.message) || 'That logo could not be read.');
          show($('admin-error'), true);
        });
      });
    }

    var remove = $('brand-logo-clear');
    if (remove) {
      remove.addEventListener('click', function () {
        pendingLogo = '';
        clearLogo = true;
        if (logoInput) logoInput.value = '';
        paintPreview();
      });
    }

    var save = $('brand-save');
    if (save) save.addEventListener('click', saveBrand);
    var cancel = $('brand-cancel');
    if (cancel) {
      cancel.addEventListener('click', function () {
        fillForm();
        setText('admin-status', '');
        setText('admin-error', '');
        show($('admin-error'), false);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
