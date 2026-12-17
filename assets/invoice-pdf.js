/* A one-page invoice saved as a PDF, with real text. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.InvoicePdf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var page = typeof globalThis !== 'undefined' ? globalThis : this;

  var disclaimer = '本練習是 Play and Learn Club 的練習，供配合該書使用。本練習只按該書的課程範圍編寫，並不複製該書的篇章、題目或句子。本練習並非該出版社的產品，亦未經該出版社授權。';

  function bookOf(invoice) {
    var level = invoice.level || 'p6';
    if (invoice.book && invoice.series) return { book: invoice.book, series: invoice.series, level: level };
    if (invoice.series === 'elect' || invoice.edition === '2nd edition') {
      return { book: 'longman', series: 'elect', level: level };
    }
    if (invoice.book === 'oxford' || invoice.series === 'oxford' || invoice.edition === '1st edition') {
      return { book: 'oxford', series: 'oxford', level: level };
    }
    return null;
  }

  function labelFrom(list, id) {
    var found = (list || []).filter(function (item) { return item.id === id; })[0];
    return found ? found.label : '';
  }

  function bookText(invoice) {
    var place = page.RevisionPlace;
    var book = bookOf(invoice);
    if (!place || !book) return '';
    var seriesLabel = labelFrom(place.seriesFor(book.book), book.series);
    var series = seriesLabel.replace(/\s*\((?:1st|2nd) edition\)\s*$/i, '');
    var edition = book.series === 'elect' ? '2nd edition' : (book.series === 'oxford' ? '1st edition' : '');
    var level = book.level === 'p6' ? 'Primary 6' : labelFrom(place.levels, book.level);
    var term = invoice.term === 'second' ? 'Book B' : 'Book A';
    var units = place.unitsFor(book.book, book.level, book.series, invoice.term);
    var start = Math.round(Number(invoice.start) || 1);
    if (start < 1) start = 1;
    var unit = units.length ? units[Math.min(start, units.length) - 1] : null;
    var startName = unit ? (unit.title ? unit.label + ' ' + unit.title : unit.label) : '';
    var head = [labelFrom(place.books, book.book), series, edition, level, term].filter(Boolean).join(' · ');
    return startName ? head + '，由 ' + startName + ' 開始' : head;
  }

  function termName(term) {
    return term === 'second' ? 'Book B（下學期）' : 'Book A（上學期）';
  }

  function scopeBlocks(invoice) {
    var blocks = [
      { heading: '這些單元會解開', items: [] },
      { heading: '所有生字練習', items: ['Sentence fill-in', 'Missing letters', 'Memory match', 'Timed challenge'] },
      { heading: '所有文法練習', items: ['Story Book', 'Chat Quest', 'Join the sentences'] },
      { heading: '包括', items: [] }
    ];
    var place = page.RevisionPlace;
    var plan = invoice.plan || '';
    var book = bookOf(invoice);
    if (!place || !plan || !book) {
      if (invoice.scope) blocks.push({ heading: '', items: [invoice.scope] });
      return blocks;
    }
    var term = invoice.term === 'second' ? 'second' : 'first';
    var start = Math.round(Number(invoice.start) || 1);
    if (start < 1) start = 1;
    var current = place.unitsFor(book.book, book.level, book.series, term);
    var startAt = Math.min(Math.max(start - 1, 0), Math.max(current.length - 1, 0));
    var groups = [{
      name: termName(term),
      units: plan === 'unit' ? current.slice(startAt, startAt + 1) : current.slice(startAt)
    }];
    if (plan === 'year') {
      var other = term === 'second' ? 'first' : 'second';
      groups.push({ name: termName(other), units: place.unitsFor(book.book, book.level, book.series, other) });
    }
    groups.forEach(function (group) {
      blocks.push({
        heading: group.name,
        items: group.units.map(function (unit) {
          return unit.title ? unit.label + ' ' + unit.title : unit.label;
        })
      });
    });
    return blocks;
  }

  function money(value) {
    var n = Number(String(value || '').replace(/[^0-9.]/g, ''));
    if (!isFinite(n)) return String(value || '');
    return 'HK$' + n.toFixed(2);
  }

  function isCjk(ch) {
    var code = ch.charCodeAt(0);
    return (code >= 0x2e80 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xff00 && code <= 0xffef);
  }

  function wrap(font, value, size, width) {
    var rows = [];
    var row = '';
    var source = String(value || '');
    for (var i = 0; i < source.length; i++) {
      var ch = source.charAt(i);
      var next = row + ch;
      if (font.widthOfTextAtSize(next, size) <= width) {
        row = next;
        continue;
      }
      if (!row) {
        rows.push(ch);
        continue;
      }
      var space = row.lastIndexOf(' ');
      if (space > 0 && ch !== ' ') {
        rows.push(row.slice(0, space));
        row = row.slice(space + 1) + ch;
      } else {
        rows.push(row.replace(/\s+$/, ''));
        row = ch === ' ' ? '' : ch;
      }
    }
    if (row.replace(/\s+$/, '')) rows.push(row.replace(/\s+$/, ''));
    return rows;
  }

  function wrapAtPause(font, value, size, width) {
    var rows = [];
    var row = '';
    var source = String(value || '');
    var pauses = '。！？；，：';

    function fits(text) {
      return font.widthOfTextAtSize(text, size) <= width;
    }

    function cut(text, marks) {
      for (var i = text.length - 1; i > 0; i--) {
        var ch = text.charAt(i);
        var line = '';
        var rest = '';
        if (ch === ' ' && marks.indexOf(' ') !== -1) {
          var after = text.charAt(i + 1);
          if (!after || isCjk(after)) continue;
          line = text.slice(0, i).replace(/\s+$/, '');
          rest = text.slice(i + 1);
          if (!line) continue;
        } else if (ch !== ' ' && marks.indexOf(ch) !== -1) {
          line = text.slice(0, i + 1);
          rest = text.slice(i + 1);
        } else {
          continue;
        }
        if (fits(line)) return { line: line, rest: rest.replace(/^\s+/, '') };
      }
      return null;
    }

    function place(text) {
      var pending = text;
      while (pending && !fits(pending)) {
        var split = cut(pending, pauses) || cut(pending, '、 ');
        if (!split) break;
        rows.push(split.line);
        pending = split.rest;
      }
      return pending;
    }

    for (var n = 0; n < source.length; n++) {
      var ch = source.charAt(n);
      if (ch === ' ' && !row) continue;
      var next = row + ch;
      if (fits(next)) {
        row = next;
        continue;
      }
      if (!row) {
        rows.push(ch);
        continue;
      }
      if (pauses.indexOf(ch) !== -1 || ch === '、') {
        var held = cut(row, pauses) || cut(row, '、 ');
        if (held) {
          rows.push(held.line);
          row = place(held.rest + ch);
          continue;
        }
        row = next;
        continue;
      }
      var split = cut(row, pauses) || cut(row, '、 ');
      if (split) {
        rows.push(split.line);
        row = place(split.rest + (ch === ' ' ? '' : ch));
      } else {
        rows.push(row.replace(/\s+$/, ''));
        row = ch === ' ' ? '' : ch;
      }
    }
    var last = row.replace(/\s+$/, '');
    if (last) rows.push(last);
    return rows;
  }

  function makePdf(lib, fontkit, fontBytes, logoBytes, invoice) {
    var black = lib.rgb(0, 0, 0);
    var white = lib.rgb(1, 1, 1);
    var pageW = 595.28;
    var pageH = 841.89;
    var left = 50;
    var right = pageW - 50;
    var bottom = 54;
    return lib.PDFDocument.create().then(function (doc) {
      doc.registerFontkit(fontkit);
      doc.setTitle('Invoice ' + (invoice.number || ''));
      doc.setAuthor('Taleschamber Limited');
      doc.setCreator('Play and Learn Club');
      return Promise.all([
        doc.embedFont(fontBytes, { subset: true }),
        doc.embedPng(logoBytes)
      ]).then(function (embedded) {
        var font = embedded[0];
        var logo = embedded[1];
        var sheet = doc.addPage([pageW, pageH]);
        var y = pageH - 48;

        function fresh() {
          sheet = doc.addPage([pageW, pageH]);
          sheet.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: white });
          y = pageH - 54;
        }

        function need(height) {
          if (y - height < bottom) fresh();
        }

        function write(value, x, size) {
          sheet.drawText(String(value), { x: x, y: y, size: size, font: font, color: black });
        }

        function writeRight(value, size) {
          var width = font.widthOfTextAtSize(String(value), size);
          write(value, right - width, size);
        }

        function rule(weight) {
          sheet.drawLine({
            start: { x: left, y: y },
            end: { x: right, y: y },
            thickness: weight,
            color: black
          });
        }

        sheet.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: white });
        var logoW = 156;
        var logoH = logoW * logo.height / logo.width;
        sheet.drawImage(logo, { x: left, y: y - logoH, width: logoW, height: logoH });
        var title = 'INVOICE';
        sheet.drawText(title, {
          x: right - font.widthOfTextAtSize(title, 22),
          y: y - 22,
          size: 22,
          font: font,
          color: black
        });
        var sub = '收據';
        sheet.drawText(sub, {
          x: right - font.widthOfTextAtSize(sub, 12),
          y: y - 40,
          size: 12,
          font: font,
          color: black
        });
        if (invoice.preview) {
          var mark = 'PREVIEW  預覽';
          sheet.drawText(mark, {
            x: right - font.widthOfTextAtSize(mark, 10),
            y: y - 56,
            size: 10,
            font: font,
            color: black
          });
        }
        y = y - logoH - 26;
        need(20);
        write('Taleschamber Limited', left, 12);
        y -= 16;
        write('Play and Learn Club', left, 10);
        y -= 18;
        rule(1);
        y -= 20;

        function meta(label, value) {
          if (!value) return;
          need(16);
          write(label, left, 10);
          write(String(value), left + 72, 10);
          y -= 15;
        }

        meta('編號', invoice.number);
        meta('日期', invoice.when);
        meta('帳號', invoice.account);
        var bookLine = bookText(invoice);
        if (bookLine) {
          wrap(font, bookLine, 10, right - left - 72).forEach(function (line, index) {
            need(16);
            if (index === 0) write('書', left, 10);
            write(line, left + 72, 10);
            y -= 15;
          });
        } else if (invoice.edition) {
          meta('版本', invoice.edition);
        }
        y -= 8;
        need(22);
        rule(1);
        y -= 16;
        write('項目', left, 10);
        writeRight('金額', 10);
        y -= 6;
        rule(0.4);
        y -= 18;

        var amount = money(invoice.amount);
        need(18);
        write(invoice.item || '練習', left, 11);
        writeRight(amount, 11);
        y -= 16;

        var width = right - left;
        scopeBlocks(invoice).forEach(function (block) {
          if (block.heading) {
            need(15);
            write(block.heading, left, 10);
            y -= 14;
          }
          block.items.forEach(function (item) {
            wrap(font, item, 10, width - 16).forEach(function (line) {
              need(14);
              write(line, left + 12, 10);
              y -= 13;
            });
          });
        });

        y -= 8;
        if (invoice.listPrice) {
          need(16);
          write('定價', left, 10);
          writeRight(money(invoice.listPrice), 10);
          y -= 16;
        }
        if (invoice.couponAmount) {
          need(16);
          write('優惠券', left, 10);
          writeRight(money(invoice.couponAmount), 10);
          y -= 16;
        }
        need(40);
        rule(1);
        y -= 18;
        write('合計', left, 12);
        writeRight(amount, 12);
        y -= 26;
        if (invoice.note) {
          wrap(font, invoice.note, 10, width).forEach(function (line) {
            need(14);
            write(line, left, 10);
            y -= 14;
          });
          y -= 6;
        }
        wrapAtPause(font, disclaimer, 9, width).forEach(function (line) {
          need(14);
          write(line, left, 9);
          y -= 13;
        });

        var pages = doc.getPages();
        if (pages.length > 1) {
          pages.forEach(function (item, index) {
            var label = String(index + 1);
            item.drawText(label, {
              x: right - font.widthOfTextAtSize(label, 9),
              y: 32,
              size: 9,
              font: font,
              color: black
            });
          });
        }
        return doc.save();
      });
    });
  }

  function asset(path) {
    var link = page.document.createElement('a');
    link.href = path;
    return fetch(link.href).then(function (response) {
      if (!response.ok) throw new Error('收據未能做成 PDF。');
      return response.arrayBuffer();
    });
  }

  function save(name, bytes) {
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var link = page.document.createElement('a');
    link.href = url;
    link.download = name;
    page.document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function when(value) {
    var date = new Date(value || '');
    if (!isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('zh-HK', {
      timeZone: 'Asia/Hong_Kong',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date);
  }

  function copyOf(invoice) {
    return {
      number: invoice.number || '',
      amount: invoice.amount || '',
      listPrice: invoice.listPrice || '',
      couponAmount: invoice.couponAmount || '',
      item: invoice.item || '',
      scope: invoice.scope || '',
      plan: invoice.plan || '',
      term: invoice.term || '',
      start: invoice.start || '',
      account: invoice.account || '',
      note: invoice.note || '',
      edition: invoice.edition || '',
      book: invoice.book || '',
      series: invoice.series || '',
      level: invoice.level || '',
      preview: !!invoice.preview,
      when: when(invoice.paidAt)
    };
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var script = page.document.createElement('script');
      var link = page.document.createElement('a');
      link.href = src;
      script.src = link.href;
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('收據未能做成 PDF。')); };
      page.document.head.appendChild(script);
    });
  }

  function pdfBytes(invoice) {
    var copy = copyOf(invoice);
    if (!page.document) return Promise.reject(new Error('收據未能做成 PDF。'));
    var ready = page.PDFLib && page.fontkit
      ? Promise.resolve()
      : loadScript('assets/vendor/fontkit.umd.min.js?v=1').then(function () {
        return loadScript('assets/vendor/pdf-lib.min.js?v=1');
      });
    return ready.then(function () {
      var lib = page.PDFLib;
      if (!lib || !page.fontkit) throw new Error('收據未能做成 PDF。');
      return Promise.all([
        asset('assets/fonts/NotoSansTC-Regular.ttf?v=3'),
        asset('assets/logo.png?v=2')
      ]).then(function (files) {
        return makePdf(lib, page.fontkit, files[0], files[1], copy);
      });
    });
  }

  function download(invoice) {
    var copy = copyOf(invoice);
    var name = 'invoice-' + String(copy.number || 'receipt').replace(/[^\w.-]+/g, '') + '.pdf';
    return pdfBytes(invoice).then(function (bytes) {
      save(name, bytes);
    });
  }

  function showInTab(tab, bytes) {
    var doc = tab.document;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Invoice</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#525659}iframe{border:0;display:block;width:100%;height:100%}</style></head><body></body></html>');
    doc.close();
    if (!doc.body) throw new Error('收據未能打開。');
    var blob = new tab.Blob([bytes], { type: 'application/pdf' });
    var url = tab.URL.createObjectURL(blob);
    var frame = doc.createElement('iframe');
    frame.title = 'Invoice';
    frame.src = url;
    doc.body.appendChild(frame);
  }

  function open(invoice, tab) {
    return pdfBytes(invoice).then(function (bytes) {
      if (!tab || tab.closed) throw new Error('收據未能打開。');
      showInTab(tab, bytes);
    });
  }

  return { download: download, open: open, when: when, scopeBlocks: scopeBlocks, bookText: bookText, disclaimer: disclaimer, makePdf: makePdf };
});
