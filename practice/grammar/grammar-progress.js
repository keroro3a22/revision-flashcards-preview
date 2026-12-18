/**
 * Shows badges earned at the end of a Grammar round.
 * Recording stays in practice/badges.js.
 * The shared note still writes "Saved. Open Badges…" for Memory Match and other pages.
 * Grammar results only keep a new badge or saved progress, under the replay button.
 */
window.GrammarProgress = (function () {
  function noteEl() {
    var done = document.getElementById('done');
    if (!done) return null;
    var note = document.getElementById('badge-note');
    if (!note) {
      note = document.createElement('div');
      note.id = 'badge-note';
      note.className = 'badge-note';
      note.hidden = true;
      var replay = done.querySelector('.result-replay');
      if (replay && replay.parentNode) replay.parentNode.insertBefore(note, replay.nextSibling);
      else done.appendChild(note);
    }
    return note;
  }

  function keepEarnedNote(note) {
    if (!note) return;
    var text = (note.textContent || '').replace(/\s+/g, ' ').trim();
    var savedLine = text === 'Saved. Open Badges to see what you have earned.'
      || text === 'Open Badges to see what you have earned!';
    if (!text || savedLine) {
      note.textContent = '';
      note.hidden = true;
      return;
    }
    note.hidden = false;
  }

  function show(result) {
    if (!window.Badges || typeof Badges.writeResult !== 'function') return;
    var note = noteEl();
    Badges.writeResult(note, result || { newBadges: [] });
    keepEarnedNote(note);
  }

  function showMany(results) {
    var fresh = [];
    var nudges = [];
    (results || []).forEach(function (result) {
      ((result && result.newBadges) || []).forEach(function (badge) {
        fresh.push(badge);
      });
      ((result && result.nudges) || []).forEach(function (nudge) {
        nudges.push(nudge);
      });
    });
    show({ newBadges: fresh, nudges: nudges });
  }

  return { show: show, showMany: showMany };
})();
