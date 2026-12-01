/* Public contact form. Sends one message into feedback. */
(function () {
  var form = document.getElementById('contact-form');
  var status = document.getElementById('contact-status');
  if (!form || !status) return;

  function say(text) {
    status.textContent = text;
  }

  function usernameOk(value) {
    return value === '' || /^[a-z][a-z0-9_]{2,19}$/.test(value);
  }

  function emailOk(value) {
    return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var cfg = window.SUPABASE_PUBLIC || {};
    if (!window.supabase || !cfg.url || !cfg.key) {
      say('未能送出，請再試一次。 Could not send. Try again.');
      return;
    }
    var username = form.username.value.trim().toLowerCase().slice(0, 20);
    var email = form.email.value.trim().toLowerCase().slice(0, 254);
    var topic = form.topic.value;
    var message = form.message.value.trim();
    if (!usernameOk(username)) {
      say('使用者名稱要用登入時的格式，或留空。 Use the sign-in username, or leave it blank.');
      return;
    }
    if (!emailOk(email)) {
      say('請填一個電郵。 Enter an email address.');
      return;
    }
    if (message.length < 2 || message.length > 2000) {
      say('請寫一則訊息，最多 2000 字。 Write a message, up to 2,000 characters.');
      return;
    }
    if (['account', 'payment', 'privacy', 'other'].indexOf(topic) === -1) topic = 'other';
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
      if (result.error) {
        if (button) button.disabled = false;
        var detail = (result.error.message || '').toLowerCase();
        if (detail.indexOf('email') !== -1) {
          say('請填一個電郵。 Enter an email address.');
          return;
        }
        if (detail.indexOf('username') !== -1) {
          say('使用者名稱要用登入時的格式，或留空。 Use the sign-in username, or leave it blank.');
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
      if (button) button.disabled = false;
      say('已送到。我們會查看這則訊息。 Sent. We will read this message.');
    }).catch(function () {
      if (button) button.disabled = false;
      say('未能送出，請再試一次。 Could not send. Try again.');
    });
  });
})();
