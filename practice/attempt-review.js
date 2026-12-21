/**
 * After a practice round ends, show every question from that attempt
 * in the same layout used while answering. The student's answer stays
 * visible. Wrong answers also show the correct answer and the
 * explanation when one exists.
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

  function copyList(value) {
    return Array.isArray(value) ? value.slice() : [];
  }

  function reset() {
    rows = [];
  }

  function add(row) {
    if (!row) return;
    rows.push({
      kind: text(row.kind).trim(),
      question: text(row.question).trim(),
      given: text(row.given).trim(),
      correct: !!row.correct,
      answer: text(row.answer).trim(),
      explain: text(row.explain).trim(),
      sentence: text(row.sentence),
      blank: text(row.blank) || '______',
      options: copyList(row.options),
      mode: text(row.mode),
      word: text(row.word),
      pattern: text(row.pattern),
      hint: text(row.hint),
      givenLetters: copyList(row.givenLetters),
      en: text(row.en),
      zh: text(row.zh),
      img: text(row.img),
      form: text(row.form),
      frame: row.frame || null,
      plainPicture: !!row.plainPicture,
      preview: copyList(row.preview),
      fillMap: row.fillMap && typeof row.fillMap === 'object' ? row.fillMap : null,
      hard: !!row.hard,
      parts: copyList(row.parts),
      speaker: row.speaker || null,
      names: row.names && typeof row.names === 'object' ? row.names : null,
      hero: text(row.hero),
      heroFrame: row.heroFrame || null,
      inference: !!row.inference,
      optionPairs: Array.isArray(row.optionPairs) ? row.optionPairs.map(copyList) : null,
      givenValues: copyList(row.givenValues),
      answerValues: copyList(row.answerValues),
      label: text(row.label),
      blanks: Number(row.blanks) || 0,
      bossKind: text(row.bossKind),
      a: text(row.a),
      b: text(row.b),
      full: text(row.full)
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

  function usesGrammarBanner() {
    return !!document.querySelector('link[href*="grammar.css"]');
  }

  function wrongBanner(row) {
    var banner = document.createElement('div');
    var title = document.createElement('div');
    var body = document.createElement('div');
    var art = document.createElement('img');
    title.className = 'toast-title';
    title.textContent = 'Correct: ' + (row.answer || '—');
    body.className = 'toast-body';
    body.appendChild(title);
    if (row.explain) {
      var explain = document.createElement('div');
      explain.className = 'toast-explain';
      explain.textContent = row.explain;
      body.appendChild(explain);
    }
    art.alt = '';
    if (usesGrammarBanner()) {
      banner.className = 'toast toast-feedback has-art bad';
      art.className = 'toast-art';
      art.src = 'illust/feedback-bad.png';
    } else {
      banner.className = 'toast bad toast-explain-panel';
      art.className = 'toast-cat';
      art.src = 'icons/feedback-bad.png';
    }
    banner.appendChild(art);
    banner.appendChild(body);
    return banner;
  }

  function hardBadge() {
    var badge = document.createElement('span');
    badge.className = 'hard-badge';
    badge.textContent = 'Harder';
    return badge;
  }

  function applyFrame(img, frame, ratio) {
    if (!img || !window.ImgFrame || !frame) return;
    try { ImgFrame.apply(img, frame, ratio); } catch (e) {}
  }

  function picture(src, frame, className, alt) {
    if (!src) return null;
    var wrap = document.createElement('div');
    wrap.className = className;
    var img = document.createElement('img');
    img.src = src;
    img.alt = alt || '';
    img.width = 640;
    img.height = 440;
    img.decoding = 'async';
    wrap.appendChild(img);
    applyFrame(img, frame);
    return wrap;
  }

  function choiceButtons(options, given, answer, correct, extraClass) {
    var box = document.createElement('div');
    box.className = extraClass || 'choices';
    (options || []).forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = extraClass === 'mc-options' ? 'mc-opt' : 'choice';
      btn.disabled = true;
      btn.textContent = opt;
      var isGiven = String(opt) === String(given);
      var isAnswer = String(opt).toLowerCase() === String(answer).toLowerCase();
      if (correct && isGiven) btn.classList.add(extraClass === 'mc-options' ? 'correct' : 'correct');
      else if (!correct && isGiven) btn.classList.add('wrong');
      else if (!correct && isAnswer) btn.classList.add('correct');
      else if (isGiven) btn.classList.add('selected');
      box.appendChild(btn);
    });
    return box;
  }

  function fillPrompt(parts, values, mode, blankToken) {
    var prompt = document.createElement('p');
    prompt.className = 'prompt';
    var bi = 0;
    (parts || []).forEach(function (part) {
      if (part === blankToken) {
        var blank = document.createElement('span');
        var shown = values && values[bi] != null ? values[bi] : blankToken;
        blank.className = 'blank' + (values && values[bi] != null
          ? (mode === 'ok' ? ' ok' : ' filled')
          : '');
        blank.textContent = shown;
        prompt.appendChild(blank);
        bi += 1;
      } else {
        prompt.appendChild(document.createTextNode(part));
      }
    });
    return prompt;
  }

  function joinStem(preview, given, fillMap, mode, hard) {
    var prompt = document.createElement('p');
    prompt.className = 'prompt join-stem';
    (preview || []).forEach(function (part) {
      if (part === 'REL') {
        var shown = '________';
        if (given) {
          shown = (fillMap && fillMap[given]) ? fillMap[given] : given;
        }
        var blank = document.createElement('span');
        blank.className = 'blank' + (given ? (mode === 'ok' ? ' ok' : ' filled') : '');
        blank.textContent = shown;
        prompt.appendChild(blank);
      } else {
        prompt.appendChild(document.createTextNode(part));
      }
    });
    if (hard) prompt.appendChild(hardBadge());
    return prompt;
  }

  function bossJoinParts(row) {
    var token = ' ' + row.answer + ' ';
    var full = row.full || '';
    var at = full.indexOf(token);
    if (at < 0) return [full || [row.a, row.b].filter(Boolean).join(' ')];
    return [full.slice(0, at + 1), 'REL', full.slice(at + token.length - 1)];
  }

  function renderFill(item, row) {
    if (row.mode !== 'hard' && row.options.length) {
      var label = document.createElement('p');
      label.className = 'section-label';
      label.textContent = 'Word bank';
      item.appendChild(label);
      var bank = document.createElement('div');
      bank.className = 'word-bank';
      row.options.forEach(function (opt) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'bank-chip' + (opt === row.given ? ' used' : '');
        chip.disabled = true;
        chip.textContent = opt;
        bank.appendChild(chip);
      });
      item.appendChild(bank);
    }
    var sentence = document.createElement('p');
    sentence.className = 'sentence';
    var source = row.sentence || row.question;
    var parts = String(source).split(row.blank || '______');
    sentence.appendChild(document.createTextNode(parts[0] || ''));
    var slot = document.createElement('span');
    slot.className = 'blank-slot filled' + (row.mode === 'hard' ? ' blank-slot-hard' : '')
      + (row.correct ? ' is-correct' : ' is-wrong');
    slot.textContent = row.given || '…';
    sentence.appendChild(slot);
    sentence.appendChild(document.createTextNode(parts[1] || ''));
    item.appendChild(sentence);
  }

  function renderLetters(item, row) {
    var hint = document.createElement('p');
    hint.className = 'hint-word';
    hint.textContent = row.hint || row.question || 'Spell the phrase';
    item.appendChild(hint);
    var letters = document.createElement('div');
    letters.className = 'letter-row';
    var C = window.PracticeCommon;
    var word = row.word || row.answer;
    if (C && C.patternToSlots && C.groupLetterSlots && word) {
      var slots = C.patternToSlots(word, row.pattern || word);
      var groups = C.groupLetterSlots(slots);
      var bi = 0;
      groups.forEach(function (group) {
        var wrapWord = document.createElement('span');
        wrapWord.className = 'letter-word' + (group.trail === 'space' ? ' is-spaced' : '');
        group.slots.forEach(function (slot) {
          var cell = document.createElement('div');
          cell.className = 'letter-slot' + (slot.type === 'show' ? ' show' : '');
          if (slot.type === 'show') {
            cell.textContent = slot.char;
          } else {
            var typed = row.givenLetters[bi] != null ? row.givenLetters[bi] : '';
            bi += 1;
            cell.textContent = typed || '_';
            if (row.correct) cell.classList.add('is-correct');
            else if (String(typed).toLowerCase() !== String(slot.answer || '').toLowerCase()) {
              cell.classList.add('is-wrong');
            }
          }
          wrapWord.appendChild(cell);
        });
        letters.appendChild(wrapWord);
        if (group.trail === 'space') {
          var gap = document.createElement('span');
          gap.className = 'letter-slot is-space';
          gap.setAttribute('aria-hidden', 'true');
          letters.appendChild(gap);
        }
      });
    } else {
      letters.textContent = row.given || '—';
    }
    item.appendChild(letters);
  }

  function matchCard(side, row) {
    var card = document.createElement('div');
    card.className = 'mcard is-flipped is-matched';
    var inner = document.createElement('div');
    inner.className = 'mcard-inner';
    var back = document.createElement('div');
    back.className = 'mcard-face mcard-back';
    back.textContent = '?';
    var front = document.createElement('div');
    if (side === 'en') {
      front.className = 'mcard-face mcard-front face-en';
      var badge = document.createElement('span');
      badge.className = 'face-badge';
      badge.textContent = 'EN';
      var en = document.createElement('span');
      en.className = 'en';
      en.textContent = row.en || row.answer;
      front.appendChild(badge);
      front.appendChild(en);
      if (row.form) {
        var form = document.createElement('span');
        form.className = 'en-form';
        form.textContent = '(' + row.form + ')';
        front.appendChild(form);
      }
    } else {
      front.className = 'mcard-face mcard-front face-zh';
      var picBadge = document.createElement('span');
      picBadge.className = 'face-badge';
      picBadge.textContent = 'Picture';
      var photo = document.createElement('span');
      photo.className = 'mcard-photo';
      if (row.img) {
        var img = document.createElement('img');
        img.src = row.img;
        img.alt = '';
        img.width = 240;
        img.height = 240;
        img.decoding = 'async';
        photo.appendChild(img);
        if (!row.plainPicture) applyFrame(img, row.frame, 1);
      }
      var zh = document.createElement('span');
      zh.className = 'zh';
      zh.textContent = row.zh || '';
      front.appendChild(picBadge);
      front.appendChild(photo);
      front.appendChild(zh);
    }
    inner.appendChild(back);
    inner.appendChild(front);
    card.appendChild(inner);
    return card;
  }

  function renderMatch(item, row) {
    var pair = document.createElement('div');
    pair.className = 'attempt-review-match';
    pair.appendChild(matchCard('en', row));
    pair.appendChild(matchCard('zh', row));
    item.appendChild(pair);
  }

  function renderTimed(item, row) {
    var prompt = document.createElement('p');
    prompt.className = 'sentence';
    prompt.textContent = row.question;
    item.appendChild(prompt);
    item.appendChild(choiceButtons(row.options, row.given, row.answer, row.correct, 'mc-options'));
  }

  function renderJoin(item, row) {
    var preview = row.preview.length
      ? row.preview
      : [row.question];
    item.appendChild(joinStem(preview, row.given, row.fillMap, row.correct ? 'ok' : '', row.hard));
    var options = row.options.length ? row.options : ['who', 'which'];
    var choices = choiceButtons(options, row.given, row.answer, row.correct, 'choices join-choices');
    item.appendChild(choices);
  }

  function chatBubble(row) {
    var bubble = document.createElement('div');
    var speaker = row.speaker || { speaker: '' };
    if (window.ChatNames) ChatNames.paint(bubble, speaker);
    else bubble.className = 'bubble';
    var who = document.createElement('span');
    who.className = 'who';
    who.textContent = window.ChatNames
      ? ChatNames.display(speaker, row.names)
      : (row.names && speaker.speaker && row.names[speaker.speaker]) || speaker.speaker || '';
    bubble.appendChild(who);
    var mode = row.correct ? 'ok' : '';
    (row.parts || []).forEach(function (part) {
      if (part === '____') {
        var holder = document.createElement('span');
        if (window.ChatNames) holder.innerHTML = ChatNames.blank(row.given, mode, row.answer);
        else holder.textContent = row.given;
        while (holder.firstChild) bubble.appendChild(holder.firstChild);
      } else {
        bubble.appendChild(document.createTextNode(part));
      }
    });
    if (row.hard) bubble.appendChild(hardBadge());
    return bubble;
  }

  function renderChat(item, row, hostState) {
    var stage = document.createElement('div');
    stage.className = 'chat-stage';
    if (row.hero && !hostState.heroShown) {
      var hero = picture(row.hero, row.heroFrame, 'illust sky chat-hero attempt-review-hero', '');
      if (hero) stage.appendChild(hero);
      hostState.heroShown = true;
    }
    if (row.inference) {
      var label = document.createElement('p');
      label.className = 'chat-reply-label';
      label.textContent = row.question;
      stage.appendChild(label);
      var infer = choiceButtons(row.options, row.given, row.answer, row.correct, 'choices');
      Array.prototype.forEach.call(infer.children, function (btn) { btn.classList.add('block'); });
      stage.appendChild(infer);
      item.appendChild(stage);
      return;
    }
    var thread = document.createElement('div');
    thread.className = 'chat-thread';
    thread.appendChild(chatBubble(row));
    stage.appendChild(thread);
    var qLabel = document.createElement('p');
    qLabel.className = 'chat-reply-label';
    var speakerName = window.ChatNames
      ? ChatNames.display(row.speaker, row.names)
      : '';
    qLabel.textContent = speakerName
      ? ('Fill the blank in ' + speakerName + '’s message')
      : 'Fill the blank';
    stage.appendChild(qLabel);
    stage.appendChild(choiceButtons(row.options, row.given, row.answer, row.correct, 'choices'));
    item.appendChild(stage);
  }

  function storyValues(row) {
    if (row.givenValues.length) return row.givenValues;
    return String(row.given || '').split(' · ').filter(Boolean);
  }

  function renderStory(item, row) {
    var page = document.createElement('div');
    page.className = 'story-page';
    if (row.label) {
      var beat = document.createElement('div');
      beat.className = 'story-beat-label';
      beat.textContent = row.label;
      page.appendChild(beat);
    }
    var art = picture(row.img, row.frame, 'story-panel-art', row.label);
    if (art) page.appendChild(art);
    var prompt = fillPrompt(row.parts, storyValues(row), row.correct ? 'ok' : '', '____');
    if (row.hard) prompt.appendChild(hardBadge());
    page.appendChild(prompt);
    var choices = choiceButtons(row.options, row.given, row.answer, row.correct, 'choices');
    if ((row.blanks || 0) > 1 || (row.optionPairs && row.optionPairs.length)) {
      Array.prototype.forEach.call(choices.children, function (btn) { btn.classList.add('block'); });
    }
    page.appendChild(choices);
    item.appendChild(page);
  }

  function renderBoss(item, row) {
    var q = document.createElement('div');
    q.className = 'battle-q';
    if (row.img) {
      var art = document.createElement('div');
      art.className = 'battle-art attempt-review-boss-art';
      var img = document.createElement('img');
      img.src = row.img;
      img.alt = '';
      img.width = 640;
      img.height = 440;
      img.decoding = 'async';
      art.appendChild(img);
      applyFrame(img, row.frame);
      q.appendChild(art);
    }
    var copy = document.createElement('div');
    copy.className = 'battle-copy';
    if (row.bossKind === 'join') {
      copy.appendChild(joinStem(bossJoinParts(row), row.given, null, row.correct ? 'ok' : '', row.hard));
    } else {
      var values = String(row.given || '').split(' · ');
      var prompt = fillPrompt(row.parts, values, row.correct ? 'ok' : '', '____');
      if (row.hard) prompt.appendChild(hardBadge());
      copy.appendChild(prompt);
    }
    q.appendChild(copy);
    item.appendChild(q);
    var choices = document.createElement('div');
    choices.className = 'choices';
    (row.options || []).forEach(function (opt, i) {
      var lineEl = document.createElement('div');
      lineEl.className = 'choice-line';
      var letter = document.createElement('span');
      letter.className = 'choice-letter';
      letter.textContent = 'ABCD'.charAt(i) + '.';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice';
      btn.disabled = true;
      btn.textContent = opt;
      var isGiven = String(opt) === String(row.given);
      var isAnswer = String(opt) === String(row.answer);
      if (row.correct && isGiven) btn.classList.add('correct');
      else if (!row.correct && isGiven) btn.classList.add('wrong');
      else if (!row.correct && isAnswer) btn.classList.add('correct');
      lineEl.appendChild(letter);
      lineEl.appendChild(btn);
      choices.appendChild(lineEl);
    });
    item.appendChild(choices);
  }

  function renderFallback(item, row) {
    if (row.question) item.appendChild(line('Question', row.question, 'attempt-review-q'));
    item.appendChild(line('Your answer', row.given, 'attempt-review-given'));
  }

  function renderLayout(item, row, hostState) {
    if (row.kind === 'fill') renderFill(item, row);
    else if (row.kind === 'letters') renderLetters(item, row);
    else if (row.kind === 'match') renderMatch(item, row);
    else if (row.kind === 'timed') renderTimed(item, row);
    else if (row.kind === 'join') renderJoin(item, row);
    else if (row.kind === 'chat') renderChat(item, row, hostState);
    else if (row.kind === 'story') renderStory(item, row);
    else if (row.kind === 'boss') renderBoss(item, row);
    else renderFallback(item, row);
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
    var chatHero = null;
    items.forEach(function (row) {
      if (!chatHero && row.kind === 'chat' && row.hero) chatHero = row;
    });
    if (chatHero) {
      var hero = picture(chatHero.hero, chatHero.heroFrame, 'illust sky chat-hero attempt-review-hero', '');
      if (hero) host.appendChild(hero);
    }
    var ol = document.createElement('ol');
    ol.className = 'attempt-review-list';
    var hostState = { heroShown: true };
    items.forEach(function (row) {
      var item = document.createElement('li');
      item.className = 'attempt-review-item' + (row.correct ? ' is-right' : ' is-wrong');
      if (row.correct) {
        var mark = document.createElement('p');
        mark.className = 'attempt-review-mark';
        mark.textContent = 'Correct';
        item.appendChild(mark);
      }
      renderLayout(item, row, hostState);
      if (!row.correct) item.appendChild(wrongBanner(row));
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
