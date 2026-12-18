/* Shared draft rules for people and agents.
   Add a row with status "draft" and leave published empty.
   A person checks that row in the studio.
   Publish only when a person, or an agent who was asked to publish, is ready.
   Publish sets status to "published" and stores the snapshot students read. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.StudioDraft = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var STATIC_LAST = {
    'oxford|oxford|first|p6|unit1|vocab': 10,
    'oxford|oxford|first|p6|unit1|grammar': 4,
    'oxford|oxford|first|p6|unit2|vocab': 10,
    'oxford|oxford|first|p6|unit2|grammar': 2,
    'oxford|oxford|first|p6|unit3|vocab': 12,
    'oxford|oxford|first|p6|unit3|grammar': 3,
    'oxford|oxford|first|p6|unit4|vocab': 14,
    'oxford|oxford|first|p6|unit4|grammar': 2,
    'oxford|oxford|first|p6|unit5|vocab': 16,
    'oxford|oxford|first|p6|unit5|grammar': 17,
    'oxford|oxford|first|p6|unit6|vocab': 19,
    'oxford|oxford|first|p6|unit6|grammar': 4
  };

  function placeKey(place) {
    var track = place && place.kind === 'grammar' ? 'grammar' : 'vocab';
    return [place.book, place.series, place.term, place.level, place.unit, track].join('|');
  }

  function nextNumber(place, existingNumbers) {
    var max = 0;
    (existingNumbers || []).forEach(function (n) {
      var value = Number(n) || 0;
      if (value > max) max = value;
    });
    if (!place || place.section !== 'practice') {
      var known = STATIC_LAST[placeKey(place || {})] || 0;
      if (known > max) max = known;
    }
    return max + 1;
  }

  function difficulty(place) {
    if (place && place.section === 'practice' && place.mode === 'fill') {
      return place.difficulty === 'hard' ? 'hard' : 'easy';
    }
    return 'easy';
  }

  function unitId(place) {
    if (place && place.section === 'practice' && place.mode === 'boss') return 'mixed';
    return place.unit;
  }

  function revisionInsert(place, n) {
    return {
      book: place.book,
      series: place.series,
      term: place.term,
      level: place.level,
      unit_id: place.unit,
      track: place.kind === 'grammar' ? 'grammar' : 'vocab',
      n: n,
      en: '',
      zh: '',
      pos: '',
      syllables: '',
      pattern: '',
      note_zh: '',
      highlight: '',
      ex_en: '',
      ex_zh: '',
      adv_en: '',
      adv_zh: '',
      img: '',
      audio: '',
      video: '',
      funfact_on: false,
      funfact_text: '',
      funfact_img: '',
      funfact_frame: null,
      published: null,
      status: 'draft'
    };
  }

  function practiceInsert(place, n) {
    return {
      book: place.book,
      series: place.series,
      term: place.term,
      level: place.level,
      unit_id: unitId(place),
      track: place.kind === 'grammar' ? 'grammar' : 'vocab',
      mode: place.mode,
      level_name: difficulty(place),
      set_no: (place.kind === 'grammar' || place.mode === 'fill') ? (Number(place.set) || 1) : 1,
      n: n,
      prompt: '',
      answer: '',
      explain: '',
      options: '',
      extra: place.kind === 'grammar' ? { set: Number(place.set) || 1, item: {} } : {},
      published: null,
      status: 'draft'
    };
  }

  function letterRules() {
    if (typeof globalThis !== 'undefined' && globalThis.LetterRules) return globalThis.LetterRules;
    if (typeof require === 'function') return require('./letter-rules.js');
    return null;
  }

  function letterExample(phrase, mode, random, ignoreWords) {
    return letterRules().hiddenIndexes(phrase, mode, random, ignoreWords);
  }

  function fillParts(sentence, answer, blank) {
    var token = blank || '______';
    var text = String(sentence || '');
    var at = text.indexOf(token);
    if (at < 0) return { before: text, missing: String(answer || ''), after: '' };
    return {
      before: text.slice(0, at),
      missing: String(answer || ''),
      after: text.slice(at + token.length)
    };
  }

  function fillStored(before, missing, after) {
    return {
      sentence: String(before || '') + '______' + String(after || ''),
      answer: String(missing || '').trim()
    };
  }

  function exampleHighlight(row) {
    return (row && row.highlight) || '';
  }

  function advancedHighlight(row) {
    if (!row) return '';
    if (row.highlight_adv == null || String(row.highlight_adv).trim() === '') return row.highlight || '';
    return row.highlight_adv;
  }

  function rememberSideHighlight(row, side, chosen) {
    var next = {
      highlight: (row && row.highlight) || '',
      highlight_adv: row ? row.highlight_adv : null
    };
    if (side === 'adv') {
      next.highlight_adv = chosen;
      return next;
    }
    if (next.highlight_adv == null) next.highlight_adv = next.highlight;
    next.highlight = chosen;
    return next;
  }

  function revisionPatch(data, status, previous) {
    var patch = Object.assign({ status: status }, data);
    if (status === 'published') {
      var keep = previous && previous.published ? previous.published : (previous || {});
      patch.published = Object.assign({}, data);
      if (keep.cutout) patch.published.cutout = true;
      if (keep.chips) patch.published.chips = keep.chips;
    }
    return patch;
  }

  function splitList(value) {
    return String(value || '').split(/\s*\|\s*/).filter(function (part) { return part !== ''; });
  }

  function optionList(value) {
    return splitList(value).map(function (part) { return part.trim(); }).filter(function (part) { return part !== ''; });
  }

  function joinOptions(list) {
    return (list || []).map(function (part) { return String(part || '').trim(); }).filter(function (part) { return part !== ''; }).join(' | ');
  }

  function syncItem(item, patch) {
    var next = Object.assign({}, item || {});
    next.explain = patch.explain;
    if (Array.isArray(next.parts)) {
      var pieces = String(patch.prompt || '').split('____');
      var parts = [];
      pieces.forEach(function (piece, index) {
        parts.push(piece);
        if (index < pieces.length - 1) parts.push('____');
      });
      next.parts = parts;
    }
    if (Array.isArray(next.preview)) {
      var previewBits = String(patch.prompt || '').split('____');
      var preview = [];
      previewBits.forEach(function (piece, index) {
        preview.push(piece);
        if (index < previewBits.length - 1) preview.push('REL');
      });
      next.preview = preview;
    }
    if (Array.isArray(next.answer)) next.answer = splitList(patch.answer);
    else next.answer = patch.answer;
    if (next.q) next.q = patch.prompt || '';
    if (Array.isArray(next.options) || patch.options) next.options = splitList(patch.options);
    if (Array.isArray(next.optionPairs)) {
      if (next.options.every(function (opt) { return opt.indexOf('·') !== -1; })) {
        next.optionPairs = next.options.map(function (opt) { return opt.split(/\s*·\s*/); });
      }
    }
    if (Array.isArray(next.preview)) {
      var filled = Array.isArray(next.answer) ? next.answer.join(' ') : next.answer;
      next.full = next.preview.map(function (part) { return part === 'REL' ? filled : part; }).join('');
    } else if (next.full && String(patch.prompt || '').indexOf('____') >= 0) {
      var token = Array.isArray(next.answer) ? next.answer[0] : next.answer;
      next.full = String(patch.prompt).replace('____', token);
    }
    return next;
  }

  function compactNumbers(rows) {
    return (rows || []).slice().sort(function (a, b) {
      return (Number(a.n) || 0) - (Number(b.n) || 0);
    }).map(function (row, index) {
      return { id: row.id, from: Number(row.n) || 0, n: index + 1 };
    }).filter(function (row) {
      return row.from !== row.n;
    });
  }

  var STUDIO_PLACE_KEY = 'revision-studio-place';
  var STUDIO_WIDTH_KEY = 'revision-studio-widths';
  var MIN_COLUMN_PX = 48;
  var MAX_COLUMN_PX = 4000;

  function readColumnWidths(storage) {
    try {
      var raw = storage && storage.getItem(STUDIO_WIDTH_KEY);
      if (!raw) return {};
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      return data;
    } catch (e) {
      return {};
    }
  }

  function shapeWidths(storage, shape) {
    var group = readColumnWidths(storage)[shape];
    if (!group || typeof group !== 'object' || Array.isArray(group)) return {};
    var out = {};
    Object.keys(group).forEach(function (key) {
      if (!/^[a-z0-9-]+$/.test(key)) return;
      var px = Math.round(Number(group[key]));
      if (px >= MIN_COLUMN_PX && px <= MAX_COLUMN_PX) out[key] = px;
    });
    return out;
  }

  function writeColumnWidth(storage, shape, key, px) {
    var all = readColumnWidths(storage);
    var next = Math.round(Number(px));
    if (!isFinite(next)) next = MIN_COLUMN_PX;
    next = Math.min(MAX_COLUMN_PX, Math.max(MIN_COLUMN_PX, next));
    if (!all[shape] || typeof all[shape] !== 'object' || Array.isArray(all[shape])) all[shape] = {};
    all[shape][key] = next;
    try { storage.setItem(STUDIO_WIDTH_KEY, JSON.stringify(all)); } catch (e) {}
    return next;
  }

  function clearColumnWidth(storage, shape, key) {
    var all = readColumnWidths(storage);
    if (all[shape] && typeof all[shape] === 'object' && !Array.isArray(all[shape])) delete all[shape][key];
    try { storage.setItem(STUDIO_WIDTH_KEY, JSON.stringify(all)); } catch (e) {}
  }

  function dragColumnWidth(start, delta) {
    var next = Math.round(Number(start) + Number(delta));
    if (!isFinite(next)) return MIN_COLUMN_PX;
    return Math.min(MAX_COLUMN_PX, Math.max(MIN_COLUMN_PX, next));
  }

  function columnResizeLabel(column) {
    var text = String(column && column.label || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return 'Resize ' + (text || (column && column.key) || 'column');
  }

  function columnLayout(columns, saved, measured) {
    var custom = false;
    var widths = columns.map(function (column, index) {
      var chosen = saved && Number(saved[column.key]);
      if (chosen >= MIN_COLUMN_PX && chosen <= MAX_COLUMN_PX) {
        custom = true;
        return Math.round(chosen);
      }
      var current = Number(measured && measured[index]);
      if (isFinite(current) && current > 0) return Math.round(current);
      return 0;
    });
    return { widths: widths, custom: custom };
  }

  function mountStudioColumns(table, head, columns, shape, storage) {
    var doc = table.ownerDocument;
    table.dataset.shape = shape;
    var group = table.querySelector('colgroup');
    group.replaceChildren();
    var cols = columns.map(function (column) {
      var col = doc.createElement('col');
      col.className = column.col;
      col.dataset.key = column.key;
      group.appendChild(col);
      return col;
    });
    var row = doc.createElement('tr');
    var cells = columns.map(function (column) {
      var cell = doc.createElement('th');
      cell.dataset.key = column.key;
      cell.innerHTML = column.label;
      var grip = doc.createElement('button');
      grip.type = 'button';
      grip.className = 'studio-col-resize';
      grip.setAttribute('aria-label', columnResizeLabel(column));
      cell.appendChild(grip);
      row.appendChild(cell);
      return cell;
    });
    head.replaceChildren(row);

    function measuredWidths() {
      return cells.map(function (cell) {
        var box = cell.getBoundingClientRect();
        var current = box && Number(box.width);
        return isFinite(current) && current > 0 ? Math.round(current) : 0;
      });
    }
    function paint(widths, custom) {
      if (!custom || widths.some(function (px) { return !(px > 0); })) {
        cols.forEach(function (col) { col.style.width = ''; });
        table.style.width = '';
        table.style.minWidth = '';
        return;
      }
      var sum = 0;
      cols.forEach(function (col, index) {
        var px = Math.round(widths[index]);
        col.style.width = px + 'px';
        sum += px;
      });
      table.style.width = sum + 'px';
      table.style.minWidth = sum + 'px';
    }
    function applySaved() {
      var saved = shapeWidths(storage, shape);
      cols.forEach(function (col) { col.style.width = ''; });
      table.style.width = '';
      table.style.minWidth = '';
      if (!Object.keys(saved).length) return;
      var layout = columnLayout(columns, saved, measuredWidths());
      paint(layout.widths, layout.custom);
    }
    function explicitWidths() {
      return cols.map(function (col, index) {
        var inline = parseFloat(col.style.width);
        if (inline > 0) return Math.round(inline);
        var box = cells[index].getBoundingClientRect();
        var current = box && Number(box.width);
        if (isFinite(current) && current > 0) return Math.round(current);
        return MIN_COLUMN_PX;
      });
    }
    function dragging(on) {
      var body = doc.body;
      if (!body || !body.classList) return;
      if (on) body.classList.add('studio-col-dragging');
      else body.classList.remove('studio-col-dragging');
    }

    cells.forEach(function (cell, index) {
      var grip = cell.querySelector('.studio-col-resize');
      var key = columns[index].key;
      grip.addEventListener('dblclick', function (event) {
        event.preventDefault();
        event.stopPropagation();
        clearColumnWidth(storage, shape, key);
        applySaved();
      });
      grip.addEventListener('keydown', function (event) {
        var step = event.key === 'ArrowRight' ? 8 : (event.key === 'ArrowLeft' ? -8 : 0);
        if (!step) return;
        event.preventDefault();
        var widths = explicitWidths();
        widths[index] = dragColumnWidth(widths[index], step);
        paint(widths, true);
        writeColumnWidth(storage, shape, key, widths[index]);
      });
      grip.addEventListener('pointerdown', function (event) {
        if (event.button != null && event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        var widths = explicitWidths();
        var startX = event.clientX;
        var start = widths[index];
        var moved = false;
        dragging(true);
        grip.classList.add('is-dragging');
        if (grip.setPointerCapture && event.pointerId != null) {
          try { grip.setPointerCapture(event.pointerId); } catch (e) {}
        }
        function move(e) {
          if (e.clientX === startX) return;
          moved = true;
          widths[index] = dragColumnWidth(start, e.clientX - startX);
          paint(widths, true);
        }
        function up() {
          grip.classList.remove('is-dragging');
          dragging(false);
          grip.removeEventListener('pointermove', move);
          grip.removeEventListener('pointerup', up);
          grip.removeEventListener('pointercancel', up);
          if (moved) writeColumnWidth(storage, shape, key, widths[index]);
        }
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', up);
        grip.addEventListener('pointercancel', up);
      });
    });
    applySaved();
  }
  var STUDIO_BOOKS = ['oxford', 'longman'];
  var STUDIO_SERIES = {
    oxford: ['oxford'],
    longman: ['mypearson-express', 'elect']
  };
  var STUDIO_TERMS = ['first', 'second'];
  var STUDIO_LEVELS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  var STUDIO_UNITS = ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'];
  var STUDIO_MODES = {
    vocab: ['fill', 'letters', 'match', 'timed'],
    grammar: ['story', 'chat', 'join', 'boss']
  };

  function oneOf(list, value, fallback) {
    return list.indexOf(value) >= 0 ? value : fallback;
  }

  function studioPlace(input) {
    var raw = input || {};
    var book = oneOf(STUDIO_BOOKS, raw.book, 'oxford');
    var series = oneOf(STUDIO_SERIES[book], raw.series, STUDIO_SERIES[book][0]);
    var open = oneOf(['home', 'unit', 'resources', 'site'], raw.open, '');
    var part = oneOf(['doors', 'revision', 'practice'], raw.part, '');
    var siteItem = oneOf(['badges', 'ignore', 'onboarding'], raw.site, '');
    var source = oneOf(['unit', 'mixed', 'boss'], raw.source, '');
    var legacy = raw.section;
    if (!open) {
      if (legacy === 'resources') open = 'resources';
      else if (legacy === 'site') open = 'site';
      else if (legacy === 'pages' && raw.unit === 'home') open = 'home';
      else if (legacy === 'pages') { open = 'unit'; part = 'doors'; }
      else if (legacy === 'practice') { open = 'unit'; part = 'practice'; }
      else { open = 'unit'; part = 'revision'; }
    }
    if (open === 'unit' && !part) part = 'revision';
    if (open === 'site' && !siteItem) siteItem = raw.site === 'ignore' ? 'ignore' : 'badges';
    if (open === 'unit' && part === 'practice' && !source) {
      if (raw.mode === 'boss') source = 'boss';
      else if (raw.unit === 'mixed') source = 'mixed';
      else source = 'unit';
    }
    if (!(open === 'unit' && part === 'practice')) source = 'unit';
    var kind = raw.kind === 'grammar' ? 'grammar' : 'vocab';
    if (source === 'boss') kind = 'grammar';
    if (source === 'mixed') kind = 'vocab';
    var mode = oneOf(STUDIO_MODES[kind], raw.mode, STUDIO_MODES[kind][0]);
    if (source === 'boss') mode = 'boss';
    var unit = raw.unit;
    if (open === 'home') unit = 'home';
    else if (source === 'mixed' || source === 'boss') unit = 'mixed';
    else if (open === 'unit') unit = oneOf(STUDIO_UNITS, unit, 'unit1');
    else unit = oneOf(STUDIO_UNITS, unit === 'home' || unit === 'mixed' ? '' : unit, 'unit1');
    var section = open === 'home' || part === 'doors' ? 'pages'
      : (open === 'resources' ? 'resources' : (open === 'site' ? 'site' : (part === 'practice' ? 'practice' : 'revision')));
    return {
      book: book,
      series: series,
      term: oneOf(STUDIO_TERMS, raw.term, 'first'),
      level: oneOf(STUDIO_LEVELS, raw.level, 'p6'),
      unit: unit,
      open: open,
      part: open === 'unit' ? part : 'revision',
      site: open === 'site' ? siteItem : 'badges',
      source: source,
      section: section,
      kind: kind,
      mode: mode,
      difficulty: raw.difficulty === 'hard' ? 'hard' : 'easy',
      set: oneOf(['1', '2', '3', '4', '5'], String(raw.set || ''), '1'),
      review: raw.review === 'draft' || raw.review === 'published' ? raw.review : 'all',
      badgeId: raw.badgeId || '',
      slot: raw.slot || '',
      n: raw.n || '',
      levelRow: raw.levelRow || ''
    };
  }

  function readStudioPlace(storage) {
    try {
      var raw = storage && storage.getItem(STUDIO_PLACE_KEY);
      return studioPlace(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return studioPlace(null);
    }
  }

  function writeStudioPlace(storage, input) {
    var next = studioPlace(input);
    storage.setItem(STUDIO_PLACE_KEY, JSON.stringify(next));
    return next;
  }

  var PATH_SERIES = { oxford: 'Living Oxford English', 'mypearson-express': 'Primary Longman Express', elect: 'Primary Longman Elect' };

  function mediaSrc(path, place) {
    var value = String(path || '').trim().replace(/\u00a0/g, ' ');
    if (!value) return '';
    if (/^https?:\/\//i.test(value)) return value;
    value = value.replace(/^(\.\.\/)+/, '');
    var here = place || {};
    if (here.section === 'practice' && here.kind === 'grammar' && /^(?:\.\/)?illust\//.test(value)) {
      return 'practice/grammar/' + value.replace(/^\.\//, '');
    }
    if (value.indexOf('/') >= 0) return value;
    return (here.unit ? here.unit + '/' : '') + value.replace(/^\.\//, '');
  }

  var photoSizeCache = {};
  var photoSizePending = {};

  function formatPhotoSize(bytes) {
    if (bytes == null || bytes === '') return '';
    var n = Number(bytes);
    if (!isFinite(n) || n < 0) return '';
    if (n < 1024) return Math.round(n) + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    var mb = n / (1024 * 1024);
    var text = mb >= 10 ? String(Math.round(mb)) : String(Math.round(mb * 10) / 10);
    return text + ' MB';
  }

  function photoStorageRef(src) {
    var value = String(src || '').trim();
    if (!value) return null;
    var named = value.match(/\/storage\/v1\/object\/(public|sign|authenticated)\/([^/]+)\/([^?]+)/i);
    if (named) {
      return {
        access: named[1].toLowerCase() === 'public' ? 'public' : 'private',
        bucket: decodeURIComponent(named[2]),
        path: decodeURIComponent(named[3])
      };
    }
    var plain = value.match(/\/storage\/v1\/object\/([^/]+)\/([^?]+)/i);
    if (!plain) return null;
    return {
      access: 'private',
      bucket: decodeURIComponent(plain[1]),
      path: decodeURIComponent(plain[2])
    };
  }

  function bytesFromResponse(res) {
    if (!res || !res.headers || !res.headers.get) return null;
    var raw = res.headers.get('content-length');
    if (raw == null || raw === '') return null;
    var n = Number(raw);
    return isFinite(n) && n >= 0 ? n : null;
  }

  function fetchPhotoBytes(url) {
    if (!url || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch(url, { method: 'HEAD', credentials: 'omit', cache: 'force-cache' }).then(function (res) {
      if (!res || !res.ok) throw new Error('head');
      var size = bytesFromResponse(res);
      if (size != null) return size;
      throw new Error('nolen');
    }).catch(function () {
      return fetch(url, { credentials: 'omit', cache: 'force-cache' }).then(function (res) {
        if (!res || !res.ok) return null;
        var size = bytesFromResponse(res);
        if (size != null) return size;
        if (!res.blob) return null;
        return res.blob().then(function (blob) {
          return blob && isFinite(blob.size) && blob.size >= 0 ? blob.size : null;
        });
      });
    }).catch(function () { return null; });
  }

  function listedPhotoBytes(client, ref) {
    if (!client || !client.storage || !ref || !ref.bucket || !ref.path) return Promise.resolve(null);
    var slash = ref.path.lastIndexOf('/');
    var folder = slash >= 0 ? ref.path.slice(0, slash) : '';
    var name = slash >= 0 ? ref.path.slice(slash + 1) : ref.path;
    return client.storage.from(ref.bucket).list(folder, { limit: 100, search: name }).then(function (result) {
      if (!result || result.error) return null;
      var items = result.data || [];
      for (var i = 0; i < items.length; i++) {
        if (!items[i] || items[i].name !== name) continue;
        var size = items[i].metadata && items[i].metadata.size;
        var n = Number(size);
        return isFinite(n) && n >= 0 ? n : null;
      }
      return null;
    }).catch(function () { return null; });
  }

  function signedPhotoUrl(client, ref) {
    if (!client || !client.storage || !ref || !ref.bucket || !ref.path) return Promise.resolve('');
    return client.storage.from(ref.bucket).createSignedUrl(ref.path, 120).then(function (signed) {
      return (signed && signed.data && signed.data.signedUrl) || '';
    }).catch(function () { return ''; });
  }

  function absolutePhotoSrc(src) {
    var value = String(src || '').trim();
    if (!value) return '';
    if (/^(?:https?:|blob:|data:)/i.test(value)) return value;
    if (typeof document !== 'undefined' && document.baseURI) {
      try { return new URL(value, document.baseURI).href; } catch (error) {}
    }
    return value;
  }

  function lookupPhotoBytes(src, client) {
    var value = absolutePhotoSrc(src);
    if (!value) return Promise.resolve(null);
    if (Object.prototype.hasOwnProperty.call(photoSizeCache, value)) return Promise.resolve(photoSizeCache[value]);
    if (photoSizePending[value]) return photoSizePending[value];
    var ref = photoStorageRef(value);
    var work;
    if (ref) {
      work = listedPhotoBytes(client, ref).then(function (listed) {
        if (listed != null) return listed;
        if (ref.access === 'private' || ref.bucket === 'lesson-inbox') {
          return signedPhotoUrl(client, ref).then(function (signed) {
            return signed ? fetchPhotoBytes(signed) : fetchPhotoBytes(value);
          });
        }
        return fetchPhotoBytes(value);
      });
    } else {
      work = fetchPhotoBytes(value);
    }
    photoSizePending[value] = work.then(function (bytes) {
      if (bytes != null) photoSizeCache[value] = bytes;
      delete photoSizePending[value];
      return bytes;
    }, function () {
      delete photoSizePending[value];
      return null;
    });
    return photoSizePending[value];
  }

  function photoSizeLine() {
    if (typeof document === 'undefined') return null;
    var line = document.createElement('p');
    line.className = 'studio-photo-size';
    return line;
  }

  function paintPhotoSize(line, src, client) {
    if (!line) return;
    var ticket = String((Number(line.dataset.ticket) || 0) + 1);
    line.dataset.ticket = ticket;
    line.textContent = '';
    var value = String(src || '').trim();
    if (!value) return;
    lookupPhotoBytes(value, client).then(function (bytes) {
      if (!line.dataset || line.dataset.ticket !== ticket) return;
      line.textContent = formatPhotoSize(bytes);
    });
  }

  function seriesSlug(id) {
    var name = PATH_SERIES[id] || id || '';
    var compact = String(name).replace(/[^A-Za-z0-9]+/g, '');
    if (!compact) return '';
    return compact.charAt(0).toUpperCase() + compact.slice(1).toLowerCase();
  }

  var SERIES_FROM_SLUG = {
    oxford: 'oxford',
    livingoxfordenglish: 'oxford',
    'mypearson-express': 'mypearson-express',
    primarylongmanexpress: 'mypearson-express',
    elect: 'elect',
    primarylongmanelect: 'elect'
  };
  var MODES = {
    fill: 1, letters: 1, match: 1, timed: 1,
    story: 1, chat: 1, join: 1, boss: 1
  };

  var PAGE_SLOTS = {
    title: 1, hero: 1, hear: 1, see: 1, read: 1,
    packs: 1,
    'pack-unit1': 1, 'pack-unit2': 1, 'pack-unit3': 1,
    'pack-unit4': 1, 'pack-unit5': 1, 'pack-unit6': 1,
    'revision-vocab': 1, 'revision-grammar': 1, 'practice-vocab': 1, 'practice-grammar': 1
  };

  function termSlug(term) {
    if (term === 'second') return 'bookB';
    if (term === 'first') return 'bookA';
    return term || '';
  }

  function pathTail(here, row) {
    var bits = [];
    if (here.section === 'practice' && (here.kind === 'grammar' || here.mode === 'fill') && String(here.set || '1') !== '1') bits.push('set' + here.set);
    if (row && row.n) bits.push(String(row.n));
    if (row && (row.level === 'easy' || row.level === 'hard')) bits.push(row.level);
    return bits;
  }

  var ONBOARDING_SLOTS = {
    'book-longman': 1,
    'book-oxford': 1,
    'series-oxford': 1,
    'series-mypearson-express': 1,
    'series-elect': 1,
    'level-p1': 1,
    'level-p2': 1,
    'level-p3': 1,
    'level-p4': 1,
    'level-p5': 1,
    'level-p6': 1
  };

  function studioPath(place, row) {
    var here = studioPlace(place || {});
    if (here.open === 'site') {
      if (here.site === 'ignore') return 'site/letter-ignore';
      if (here.site === 'onboarding') {
        var picture = (row && (row.id || row.slot)) || here.slot;
        return picture ? 'site/onboarding/' + picture : 'site/onboarding';
      }
      var badge = (row && row.id) || here.badgeId;
      return badge ? 'site/badges/' + badge : 'site/badges';
    }
    var bits = [here.book, seriesSlug(here.series), termSlug(here.term), here.level];
    if (here.open === 'resources') return bits.concat(['resources']).join('/');
    if (here.open === 'home') {
      bits.push('home');
      var homeSlot = row && row.slot ? row.slot : here.slot;
      if (PAGE_SLOTS[homeSlot]) bits.push(homeSlot);
      return bits.filter(Boolean).join('/');
    }
    if (here.source === 'mixed') return bits.concat(['practice', 'vocab', 'mixed', here.mode]).concat(pathTail(here, row)).filter(Boolean).join('/');
    if (here.source === 'boss') return bits.concat(['practice', 'grammar', 'boss']).concat(pathTail(here, row)).filter(Boolean).join('/');
    if (here.part === 'doors') {
      bits.push(here.unit, 'doors');
      var door = row && row.slot ? row.slot : here.slot;
      if (PAGE_SLOTS[door]) bits.push(door);
      return bits.filter(Boolean).join('/');
    }
    bits.push(here.unit, here.section, here.kind || 'vocab');
    if (here.section === 'practice' && here.mode) bits.push(here.mode);
    return bits.concat(pathTail(here, row)).filter(Boolean).join('/');
  }

  function parseStudioPath(text) {
    var raw = String(text || '').trim();
    if (!raw) return null;
    var lines = raw.split(/\n/).map(function (line) { return line.trim(); }).filter(Boolean);
    var line = lines.filter(function (part) { return /^(oxford|longman)\//i.test(part); })[0] || raw;
    var parts = line.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    if (parts[0] && parts[0].toLowerCase() === 'site') {
      if (parts[1] === 'letter-ignore') return studioPlace({ open: 'site', site: 'ignore' });
      if (parts[1] === 'badges') return studioPlace({ open: 'site', site: 'badges', badgeId: parts[2] || '' });
      if (parts[1] === 'onboarding') {
        var picture = parts[2] || '';
        if (parts.length > (picture ? 3 : 2)) return null;
        if (picture && !ONBOARDING_SLOTS[picture]) return null;
        return studioPlace({ open: 'site', site: 'onboarding', slot: picture });
      }
      return null;
    }
    if (parts.length < 5) return null;
    var book = parts[0].toLowerCase();
    if (book !== 'oxford' && book !== 'longman') return null;
    var series = SERIES_FROM_SLUG[parts[1].toLowerCase()];
    if (!series || (book === 'oxford' && series !== 'oxford') || (book === 'longman' && series === 'oxford')) return null;
    var termName = parts[2].toLowerCase().replace(/\s+/g, '');
    var term = termName === 'first' || termName === 'booka' || termName === 'a' ? 'first'
      : (termName === 'second' || termName === 'bookb' || termName === 'b' ? 'second' : '');
    if (!term) return null;
    var levelName = parts[3].toLowerCase();
    var level = /^p[1-6]$/.test(levelName) ? levelName : (/^[1-6]$/.test(levelName) ? 'p' + levelName : '');
    if (!level) return null;
    if (parts[4] && parts[4].toLowerCase() === 'resources') {
      if (parts.length !== 5) return null;
      return studioPlace({ book: book, series: series, term: term, level: level, open: 'resources' });
    }
    if (parts[4] && parts[4].toLowerCase() === 'home' && parts[5] !== 'pages' && parts[5] !== 'revision' && parts[5] !== 'practice') {
      var homeSlot = parts[5] || '';
      if (homeSlot && !PAGE_SLOTS[homeSlot]) return null;
      if (parts.length > (homeSlot ? 6 : 5)) return null;
      return studioPlace({
        book: book, series: series, term: term, level: level,
        unit: 'home', section: 'pages', slot: homeSlot
      });
    }
    if (parts.length < 6) return null;
    if (parts[4] && parts[4].toLowerCase() === 'practice') {
      var practiceKind = parts[5];
      if (practiceKind === 'vocab' && parts[6] === 'mixed' && MODES[parts[7]]) {
        return studioPlace({
          book: book, series: series, term: term, level: level,
          open: 'unit', part: 'practice', source: 'mixed', kind: 'vocab', mode: parts[7]
        });
      }
      if (practiceKind === 'grammar' && parts[6] === 'boss') {
        var bossSet = '1';
        var bossRow = '';
        var bossIndex = 7;
        while (bossIndex < parts.length) {
          var bossPart = parts[bossIndex];
          var bossSetMatch = /^set([1-5])$/i.exec(bossPart);
          if (bossSetMatch) { bossSet = bossSetMatch[1]; bossIndex += 1; continue; }
          if (/^\d+$/.test(bossPart)) { bossRow = bossPart; bossIndex += 1; continue; }
          return null;
        }
        return studioPlace({
          book: book, series: series, term: term, level: level,
          open: 'unit', part: 'practice', source: 'boss', kind: 'grammar', mode: 'boss',
          set: bossSet, n: bossRow
        });
      }
      return null;
    }
    var unitName = parts[4].toLowerCase();
    var unit = unitName === 'home' || unitName === 'mixed' ? unitName
      : (/^unit[1-6]$/.test(unitName) ? unitName : (/^[1-6]$/.test(unitName) ? 'unit' + unitName : ''));
    if (!unit) return null;
    var sectionName = parts[5].toLowerCase();
    var section = sectionName === 'revision' || sectionName === 'practice' || sectionName === 'pages' || sectionName === 'doors'
      ? sectionName
      : '';
    if (sectionName === 'resources') {
      return studioPlace({ book: book, series: series, term: term, level: level, open: 'resources' });
    }
    if (!section) return null;
    if (section === 'doors') section = 'pages';
    var kind = 'vocab';
    var mode = section === 'practice' ? (kind === 'grammar' ? 'story' : 'fill') : (kind === 'grammar' ? 'story' : 'fill');
    var set = '1';
    var n = '';
    var levelRow = '';
    var slot = '';
    var index = 6;
    if (section !== 'pages') {
      if (parts[index] !== 'vocab' && parts[index] !== 'grammar') return null;
      kind = parts[index];
      index += 1;
      mode = kind === 'grammar' ? 'story' : 'fill';
    }
    if (section === 'practice' && MODES[parts[index]]) {
      mode = parts[index];
      index += 1;
    }
    if (section === 'pages' && PAGE_SLOTS[parts[index]]) {
      slot = parts[index];
      index += 1;
    }
    while (index < parts.length) {
      var part = parts[index];
      var setMatch = /^set([1-5])$/i.exec(part);
      if (setMatch) { set = setMatch[1]; index += 1; continue; }
      if (part === 'easy' || part === 'hard') { levelRow = part; index += 1; continue; }
      if (/^\d+$/.test(part)) { n = part; index += 1; continue; }
      return null;
    }
    return studioPlace({
      book: book,
      series: series,
      term: term,
      level: level,
      unit: unit,
      section: section,
      kind: kind,
      mode: mode,
      set: set,
      difficulty: 'easy',
      review: 'all',
      n: n,
      levelRow: levelRow,
      slot: slot
    });
  }

  function practicePatch(data, extra, status) {
    var patch = {
      prompt: data.prompt || '',
      answer: data.answer || '',
      explain: data.explain || '',
      options: data.options || '',
      level_name: data.level_name === 'hard' ? 'hard' : 'easy',
      status: status
    };
    if (extra) patch.extra = extra;
    if (status === 'published') {
      var published = Object.assign({}, extra || {}, {
        prompt: patch.prompt,
        answer: patch.answer,
        explain: patch.explain,
        options: patch.options,
        sentence: patch.prompt,
        zh: patch.answer
      });
      if (published.item) published.item = syncItem(extra.item, patch);
      else if (published.kind === 'letters') published.word = patch.prompt;
      else if (published.kind === 'match') {
        published.en = patch.prompt;
        published.zh = patch.answer;
      } else if (published.accept) published.accept = [patch.answer];
      patch.published = published;
    }
    return patch;
  }

  function foldSearch(text) {
    return String(text || '').replace(/\{\{\/?(?:sub|sup|[bhimsu])\}\}/g, '').replace(/\s+/g, ' ').trim();
  }

  function searchSnippet(text, query) {
    var source = foldSearch(text);
    var q = foldSearch(query);
    if (!source || q.length < 2) return null;
    var at = source.toLowerCase().indexOf(q.toLowerCase());
    if (at < 0) return null;
    var start = Math.max(0, at - 28);
    var end = Math.min(source.length, at + q.length + 42);
    return {
      before: (start > 0 ? '…' : '') + source.slice(start, at),
      match: source.slice(at, at + q.length),
      after: source.slice(at + q.length, end) + (end < source.length ? '…' : ''),
      rank: at === 0 ? 0 : 1 + at / 10000
    };
  }

  function bestSnippet(texts, query) {
    var best = null;
    (texts || []).forEach(function (text) {
      var found = searchSnippet(text, query);
      if (!found) return;
      if (!best || found.rank < best.rank) best = found;
    });
    return best;
  }

  function lessonSearchTexts(row) {
    return [
      [row.en, row.zh].filter(Boolean).join(' — '),
      [row.ex_en, row.ex_zh].filter(Boolean).join(' '),
      [row.adv_en, row.adv_zh].filter(Boolean).join(' '),
      row.pattern,
      row.note_zh,
      row.funfact_text
    ];
  }

  function practiceSearchTexts(row) {
    return [
      [row.prompt, row.answer].filter(Boolean).join(' '),
      row.explain
    ];
  }

  function pageSearchTexts(row) {
    return [[row.label, row.note].filter(Boolean).join(' — ')];
  }

  function searchSuggestions(groups, query) {
    var q = foldSearch(query);
    if (q.length < 2) return [];
    var found = [];
    function add(texts, place, row) {
      var snippet = bestSnippet(texts, q);
      if (!snippet) return;
      found.push({ snippet: snippet, place: place, row: row, rank: snippet.rank });
    }
    ((groups && groups.lessons) || []).forEach(function (row) {
      add(lessonSearchTexts(row), {
        book: row.book,
        series: row.series,
        term: row.term,
        level: row.level,
        unit: row.unit_id,
        section: 'revision',
        kind: row.track === 'grammar' ? 'grammar' : 'vocab'
      }, { n: String(row.n || '') });
    });
    ((groups && groups.practice) || []).forEach(function (row) {
      add(practiceSearchTexts(row), {
        book: row.book,
        series: row.series,
        term: row.term,
        level: row.level,
        unit: row.unit_id,
        section: 'practice',
        kind: row.track === 'grammar' ? 'grammar' : 'vocab',
        mode: row.mode,
        set: String(row.set_no || '1')
      }, {
        n: String(row.n || ''),
        level: row.level_name === 'hard' ? 'hard' : (row.level_name === 'easy' ? 'easy' : '')
      });
    });
    ((groups && groups.pages) || []).forEach(function (row) {
      add(pageSearchTexts(row), {
        book: row.book,
        series: row.series,
        term: row.term,
        level: row.level,
        unit: row.unit_id,
        section: 'pages',
        kind: 'vocab'
      }, { slot: row.slot });
    });
    found.sort(function (a, b) { return a.rank - b.rank; });
    return found;
  }

  return {
    STATIC_LAST: STATIC_LAST,
    nextNumber: nextNumber,
    difficulty: difficulty,
    unitId: unitId,
    revisionInsert: revisionInsert,
    practiceInsert: practiceInsert,
    exampleHighlight: exampleHighlight,
    advancedHighlight: advancedHighlight,
    rememberSideHighlight: rememberSideHighlight,
    revisionPatch: revisionPatch,
    practicePatch: practicePatch,
    compactNumbers: compactNumbers,
    letterExample: letterExample,
    STUDIO_PLACE_KEY: STUDIO_PLACE_KEY,
    STUDIO_WIDTH_KEY: STUDIO_WIDTH_KEY,
    MIN_COLUMN_PX: MIN_COLUMN_PX,
    MAX_COLUMN_PX: MAX_COLUMN_PX,
    shapeWidths: shapeWidths,
    writeColumnWidth: writeColumnWidth,
    clearColumnWidth: clearColumnWidth,
    dragColumnWidth: dragColumnWidth,
    mountStudioColumns: mountStudioColumns,
    readStudioPlace: readStudioPlace,
    writeStudioPlace: writeStudioPlace,
    studioPlace: studioPlace,
    studioPath: studioPath,
    parseStudioPath: parseStudioPath,
    searchSuggestions: searchSuggestions,
    seriesSlug: seriesSlug,
    mediaSrc: mediaSrc,
    formatPhotoSize: formatPhotoSize,
    photoStorageRef: photoStorageRef,
    photoSizeLine: photoSizeLine,
    paintPhotoSize: paintPhotoSize,
    optionList: optionList,
    joinOptions: joinOptions,
    fillParts: fillParts,
    fillStored: fillStored
  };
});
