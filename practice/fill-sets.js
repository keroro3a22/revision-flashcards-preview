/* Sentence-fill sets. Missing letters uses the same grouping when a unit
   has more than one set. Students never pick a set.
   Fill: opening a practice again starts that unfinished set from the first
   question. A finished Fill set opens the next set on the next visit.
   Letters: any previous visit, finished or left midway, opens the next set.
   Clicking Easy or Hard on the same letters page stays on that visit's set.
   A single set is the whole list, as letters works today. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FillSets = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function setNumber(item) {
    var n = Number(item && item.set);
    if (!isFinite(n) || n < 1) return 1;
    return Math.floor(n);
  }

  function group(items) {
    var buckets = [];
    (items || []).forEach(function (item) {
      var n = setNumber(item);
      if (!buckets[n - 1]) buckets[n - 1] = [];
      buckets[n - 1].push(item);
    });
    return buckets.filter(function (bucket) { return bucket && bucket.length; });
  }

  function several(items) {
    return group(items).length > 1;
  }

  function key(unitId, mode, activity) {
    var kind = activity === 'letters' ? 'letters' : 'fill';
    return 'p6-' + kind + '-set-v1:' + (unitId || 'unit') + ':' + (mode || 'easy');
  }

  function read(storage, storageKey) {
    try {
      var raw = storage.getItem(storageKey);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function write(storage, storageKey, progress) {
    try {
      storage.setItem(storageKey, JSON.stringify({
        set: Number(progress.set) || 0,
        item: Number(progress.item) || 0,
        finished: !!progress.finished
      }));
    } catch (e) { /* private mode */ }
  }

  function resume(progress, sets) {
    var count = (sets || []).length;
    if (!count) return { set: 0, item: 0 };
    var set = 0;
    if (progress) {
      set = Number(progress.set) || 0;
      if (progress.finished) set += 1;
    }
    set = ((set % count) + count) % count;
    return { set: set, item: 0 };
  }

  function resumeLetters(progress, sets) {
    var count = (sets || []).length;
    if (!count) return { set: 0, item: 0 };
    var set = 0;
    if (progress) set = (Number(progress.set) || 0) + 1;
    set = ((set % count) + count) % count;
    return { set: set, item: 0 };
  }

  function resumeLettersVisit(progress, sets, staySet) {
    var count = (sets || []).length;
    if (!count) return { set: 0, item: 0 };
    if (staySet != null && !(progress && progress.finished)) {
      var stay = Number(staySet) || 0;
      stay = ((stay % count) + count) % count;
      return { set: stay, item: 0 };
    }
    return resumeLetters(progress, sets);
  }

  function locate(sets, focusId) {
    if (!focusId) return null;
    for (var s = 0; s < (sets || []).length; s++) {
      for (var i = 0; i < sets[s].length; i++) {
        if (sets[s][i] && sets[s][i].id === focusId) return { set: s, item: i };
      }
    }
    return null;
  }

  return {
    group: group,
    several: several,
    key: key,
    read: read,
    write: write,
    resume: resume,
    resumeLetters: resumeLetters,
    resumeLettersVisit: resumeLettersVisit,
    locate: locate
  };
});
