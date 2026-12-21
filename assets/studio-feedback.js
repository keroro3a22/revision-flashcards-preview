/* Feedback inbox for lesson editors.
   The studio button shows how many messages are still open.
   Read moves a message from 未處理 to 已處理. */
(function () {
  var TOPICS = {
    account: '帳號',
    payment: '付款',
    privacy: '個人資料',
    other: '其他'
  };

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
    return new Intl.DateTimeFormat('zh-HK', {
      timeZone: 'Asia/Hong_Kong',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date);
  }

  function paintCount(sb) {
    var node = document.getElementById('studio-feedback-count');
    var link = document.getElementById('studio-feedback');
    if (!node) return;
    sb.from('feedback').select('id').eq('status', 'open').then(function (result) {
      var count = result.error || !result.data ? 0 : result.data.length;
      if (!count) {
        node.hidden = true;
        node.textContent = '';
        if (link) link.setAttribute('aria-label', 'Feedback');
        return;
      }
      node.hidden = false;
      node.textContent = count > 99 ? '99+' : String(count);
      if (link) link.setAttribute('aria-label', 'Feedback, ' + count + ' unread');
    });
  }

  function line(parent, text, className) {
    var row = document.createElement('p');
    if (className) row.className = className;
    row.textContent = text;
    parent.appendChild(row);
    return row;
  }

  function mountList(sb) {
    var list = document.getElementById('feedback-list');
    var openTab = document.getElementById('feedback-open');
    var doneTab = document.getElementById('feedback-done');
    var main = document.getElementById('feedback-main');
    if (!list || !openTab || !doneTab || !main) return;
    var status = 'open';

    function showTab(next) {
      status = next;
      openTab.setAttribute('aria-selected', next === 'open' ? 'true' : 'false');
      doneTab.setAttribute('aria-selected', next === 'done' ? 'true' : 'false');
      load();
    }

    function card(row) {
      var article = document.createElement('article');
      article.className = 'feedback-card';
      var who = [row.username, row.email].filter(Boolean).join(' · ') || '（沒有聯絡資料）';
      line(article, when(row.created_at) + ' · ' + (TOPICS[row.topic] || row.topic) + ' · ' + who, 'feedback-meta');
      line(article, row.message, 'feedback-message');
      if (status === 'done' && row.read_at) line(article, '已於 ' + when(row.read_at) + ' 讀過', 'feedback-meta');
      if (status === 'open') {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'feedback-read';
        button.textContent = 'Read';
        button.addEventListener('click', function () {
          button.disabled = true;
          sb.from('feedback').update({
            status: 'done',
            read_at: new Date().toISOString()
          }).eq('id', row.id).eq('status', 'open').select('id').then(function (result) {
            if (result.error || !result.data || !result.data.length) {
              button.disabled = false;
              line(article, '未能標記。請再試一次。', 'feedback-meta');
              return;
            }
            paintCount(sb);
            load();
          });
        });
        article.appendChild(button);
      }
      return article;
    }

    function load() {
      list.replaceChildren();
      var waiting = document.createElement('p');
      waiting.textContent = '載入中…';
      list.appendChild(waiting);
      sb.from('feedback').select('id,username,email,topic,message,status,read_at,created_at').eq('status', status).order('created_at', { ascending: false }).then(function (result) {
        list.replaceChildren();
        if (result.error) {
          line(list, '未能載入訊息。');
          return;
        }
        var rows = result.data || [];
        if (!rows.length) {
          line(list, status === 'open' ? '沒有未處理的訊息。' : '沒有已處理的訊息。');
          return;
        }
        rows.forEach(function (row) { list.appendChild(card(row)); });
      });
    }

    openTab.addEventListener('click', function () { showTab('open'); });
    doneTab.addEventListener('click', function () { showTab('done'); });
    main.hidden = false;
    load();
  }

  function boot() {
    var sb = client();
    var gate = document.getElementById('feedback-gate');
    if (!sb) {
      if (gate) {
        gate.hidden = false;
        gate.textContent = 'The database script did not load.';
      }
      return;
    }
    sb.auth.getSession().then(function (result) {
      var session = result.data && result.data.session;
      if (!session) {
        if (document.getElementById('feedback-list')) {
          window.location.replace('account/?next=' + encodeURIComponent('studio/feedback/'));
        }
        return;
      }
      sb.rpc('is_content_editor').then(function (check) {
        if (check.error || check.data !== true) {
          if (gate) gate.hidden = false;
          return;
        }
        var link = document.getElementById('studio-feedback');
        if (link) link.hidden = false;
        var orders = document.getElementById('studio-orders');
        if (orders) orders.hidden = false;
        var centers = document.getElementById('studio-centers');
        if (centers) centers.hidden = false;
        paintCount(sb);
        mountList(sb);
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
