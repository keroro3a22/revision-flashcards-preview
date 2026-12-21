/**
 * After a practice round ends, show every question from that attempt
 * with the student's answer. Wrong answers also show the correct answer
 * and the explanation when one exists.
 */
window.AttemptReview = (function () {
  var rows = [];

  function text(value) {
    if (value == null) return '';
    if (Array.isArray(value)) return value.map(text).filter(Boolean).join(' · ');
    return String(value);
  }

  function plainExplain(value) {
    return String(value || '')
      .replace(/\s*[（(][^)）]*[)）]/g, '')
      .replace(/[\u4e00-\u9fff]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function reset() {
    rows = [];
  }

  function add(row) {
    if (!row) return;
    rows.push({
      question: text(row.question).trim(),
      given: text(row.given).trim(),
      correct: !!row.correct,
      answer: text(row.answer).trim(),
      explain: text(row.explain).trim()
    });
  }

  function line(label, value, className) {
    var p = document.createElement('p');
    p.className = className;
    var tag = document.createElement('span');
    tag.className = 'attempt-review-label';
    tag.textContent = label;
    var body = document.createElement('span');
    body.className = 'attempt-review-value';
    body.textContent = value || '—';
    p.appendChild(tag);
    p.appendChild(body);
    return p;
  }

  function render(host, list) {
    if (!host) return;
    while (host.firstChild) host.removeChild(host.firstChild);
    var items = list || rows;
    if (!items.length) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    var heading = document.createElement('h3');
    heading.className = 'attempt-review-title';
    heading.textContent = 'Your answers';
    host.appendChild(heading);
    var ol = document.createElement('ol');
    ol.className = 'attempt-review-list';
    items.forEach(function (row) {
      var item = document.createElement('li');
      item.className = 'attempt-review-item' + (row.correct ? ' is-right' : ' is-wrong');
      var mark = document.createElement('p');
      mark.className = 'attempt-review-mark';
      mark.textContent = row.correct ? 'Correct' : 'Not quite';
      item.appendChild(mark);
      if (row.question) item.appendChild(line('Question', row.question, 'attempt-review-q'));
      item.appendChild(line('Your answer', row.given, 'attempt-review-given'));
      if (!row.correct) {
        item.appendChild(line('Correct answer', row.answer, 'attempt-review-answer'));
        if (row.explain) item.appendChild(line('Explanation', row.explain, 'attempt-review-explain'));
      }
      ol.appendChild(item);
    });
    host.appendChild(ol);
  }

  function show(host) {
    render(host || document.getElementById('attempt-review'), rows);
  }

  return {
    reset: reset,
    add: add,
    show: show,
    render: render,
    text: text,
    plainExplain: plainExplain,
    rows: function () { return rows.slice(); }
  };
})();
