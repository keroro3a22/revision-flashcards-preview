/* Public contact form. Empty fields get a red border and a short note. */
(function () {
  var form = document.getElementById('contact-form');
  var status = document.getElementById('contact-status');
  if (!form || !status) return;

  var REQUIRED = '必須填寫 Required';
  var USERNAME = '要用登入時的格式 Use the sign-in username.';
  var EMAIL = '電郵格式不正確 Enter a valid email.';
  var LONG = '最多 500 字 Up to 500 characters.';

  function say(text) {
    status.textContent = text;
  }

  function problem(input) {
    if (input.name === 'username') {
      var user = input.value.trim().toLowerCase();
      if (!user) return REQUIRED;
      if (!/^[a-z][a-z0-9_]{2,19}$/.test(user)) return USERNAME;
      return '';
    }
    if (input.name === 'email') {
      var email = input.value.trim();
      if (!email) return REQUIRED;
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return EMAIL;
      return '';
    }
    if (input.name === 'topic') return input.value ? '' : REQUIRED;
    if (input.name === 'message') {
      if (!input.value.trim()) return REQUIRED;
      if (input.value.length > 500) return LONG;
      return '';
    }
    return '';
  }

  function setError(input, text) {
    var note = document.getElementById(input.id + '-error');
    if (text) {
      input.setAttribute('aria-invalid', 'true');
      if (note) {
        note.hidden = false;
        note.textContent = text;
      }
      return false;
    }
    input.removeAttribute('aria-invalid');
    if (note) {
      note.hidden = true;
      note.textContent = '';
    }
    return true;
  }

  function paintCount() {
    var count = document.getElementById('contact-message-count');
    var field = document.getElementById('contact-message');
    if (!count || !field) return;
    var n = field.value.length;
    count.textContent = n + ' / 500';
    count.classList.toggle('is-full', n >= 500);
  }

  function check(input) {
    return setError(input, problem(input));
  }

  function checkAll() {
    var fields = form.querySelectorAll('input, select, textarea');
    var first = null;
    var ok = true;
    Array.prototype.forEach.call(fields, function (input) {
      if (!check(input)) {
        ok = false;
        if (!first) first = input;
      }
    });
    if (!ok && first) first.focus();
    return ok;
  }

  form.addEventListener('input', function (event) {
    var input = event.target;
    if (!input.name) return;
    if (input.name === 'message') paintCount();
    if (form.dataset.tried === 'true' || input.getAttribute('aria-invalid') === 'true') check(input);
  });

  form.addEventListener('change', function (event) {
    var input = event.target;
    if (!input.name) return;
    if (form.dataset.tried === 'true' || input.getAttribute('aria-invalid') === 'true') check(input);
  });

  form.addEventListener('focusout', function (event) {
    var input = event.target;
    if (!input.name || !form.contains(input)) return;
    check(input);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    form.dataset.tried = 'true';
    say('');
    if (!checkAll()) return;

    var cfg = window.SUPABASE_PUBLIC || {};
    if (!window.supabase || !cfg.url || !cfg.key) {
      say('未能送出，請再試一次。 Could not send. Try again.');
      return;
    }
    var username = form.username.value.trim().toLowerCase();
    var email = form.email.value.trim().toLowerCase();
    var topic = form.topic.value;
    var message = form.message.value.trim();
    var button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    say('送出中… Sending…');
    var client = window.supabase.createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    client.rpc('submit_feedback', {
      p_email: email,
      p_username: username,
      p_topic: topic,
      p_message: message
    }).then(function (result) {
      if (button) button.disabled = false;
      if (result.error) {
        say('');
        var detail = (result.error.message || '').toLowerCase();
        if (detail.indexOf('email') !== -1) {
          setError(form.email, EMAIL);
          form.email.focus();
          return;
        }
        if (detail.indexOf('username') !== -1) {
          setError(form.username, USERNAME);
          form.username.focus();
          return;
        }
        if (detail.indexOf('topic') !== -1) {
          setError(form.topic, REQUIRED);
          form.topic.focus();
          return;
        }
        if (detail.indexOf('message') !== -1) {
          setError(form.message, message ? LONG : REQUIRED);
          form.message.focus();
          return;
        }
        if (detail.indexOf('busy') !== -1) {
          say('現在送出的人太多，請稍後再試。 Too many messages just now. Try again later.');
          return;
        }
        say('未能送出，請再試一次。 Could not send. Try again.');
        return;
      }
      form.reset();
      paintCount();
      Array.prototype.forEach.call(form.querySelectorAll('input, select, textarea'), function (input) {
        setError(input, '');
      });
      form.dataset.tried = '';
      say('已送到。我們會查看這則訊息。 Sent. We will read this message.');
    }).catch(function () {
      if (button) button.disabled = false;
      say('未能送出，請再試一次。 Could not send. Try again.');
    });
  });

  paintCount();
})();
