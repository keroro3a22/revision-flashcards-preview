/* A one-page receipt saved as a PDF. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.InvoicePdf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var page = typeof globalThis !== 'undefined' ? globalThis : this;
  var encoder = new TextEncoder();

  function text(value) {
    return encoder.encode(String(value));
  }

  function join(parts) {
    var size = 0;
    parts.forEach(function (part) { size += part.length; });
    var out = new Uint8Array(size);
    var at = 0;
    parts.forEach(function (part) {
      out.set(part, at);
      at += part.length;
    });
    return out;
  }

  function jpegPdf(jpeg, imgW, imgH) {
    var pageW = 595.28;
    var pageH = Math.round(pageW * imgH / imgW * 100) / 100;
    var drawW = pageW;
    var drawH = pageH;
    var x = 0;
    var y = 0;
    var content = 'q\n' + drawW + ' 0 0 ' + drawH + ' ' + x + ' ' + y + ' cm\n/Im1 Do\nQ\n';
    var objects = [
      text('<< /Type /Catalog /Pages 2 0 R >>'),
      text('<< /Type /Pages /Count 1 /Kids [3 0 R] >>'),
      text('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW + ' ' + pageH + '] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>'),
      join([text('<< /Length ' + encoder.encode(content).length + ' >>\nstream\n'), encoder.encode(content), text('endstream')]),
      join([
        text('<< /Type /XObject /Subtype /Image /Width ' + imgW + ' /Height ' + imgH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'),
        jpeg,
        text('\nendstream')
      ])
    ];
    var chunks = [text('%PDF-1.4\n%'), new Uint8Array([0xE2, 0xE3, 0xCF, 0xD3]), text('\n')];
    var position = 0;
    chunks.forEach(function (part) { position += part.length; });
    var offsets = [0];
    objects.forEach(function (body, index) {
      var head = text((index + 1) + ' 0 obj\n');
      offsets.push(position);
      chunks.push(head, body, text('\nendobj\n'));
      position += head.length + body.length + 8;
    });
    var xrefAt = position;
    var xref = ['xref', '0 ' + (objects.length + 1), '0000000000 65535 f '];
    offsets.slice(1).forEach(function (offset) {
      xref.push(String(offset).padStart(10, '0') + ' 00000 n ');
    });
    xref.push('trailer', '<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>', 'startxref', String(xrefAt), '%%EOF');
    chunks.push(text(xref.join('\n') + '\n'));
    return join(chunks);
  }

  function whenFontReady() {
    if (!page.document || !page.FontFace) return Promise.resolve();
    var link = page.document.createElement('a');
    link.href = 'assets/fonts/jf-openhuninn.woff2';
    var face = new page.FontFace('jf-openhuninn', 'url("' + link.href + '")');
    return face.load().then(function (loaded) {
      page.document.fonts.add(loaded);
    }).catch(function () {});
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
    if (!place || !plan) {
      if (invoice.scope) blocks.push({ heading: '', items: [invoice.scope] });
      return blocks;
    }
    var term = invoice.term === 'second' ? 'second' : 'first';
    var start = Math.round(Number(invoice.start) || 1);
    if (start < 1) start = 1;
    var current = place.unitsFor('oxford', 'p6', 'oxford', term);
    var startAt = Math.min(Math.max(start - 1, 0), Math.max(current.length - 1, 0));
    var groups = [{
      name: termName(term),
      units: plan === 'unit' ? current.slice(startAt, startAt + 1) : current.slice(startAt)
    }];
    if (plan === 'year') {
      var other = term === 'second' ? 'first' : 'second';
      groups.push({ name: termName(other), units: place.unitsFor('oxford', 'p6', 'oxford', other) });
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

  function line(ctx, label, value, y) {
    ctx.font = '400 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#5a6570';
    ctx.fillText(label, 72, y);
    ctx.font = '400 24px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#243c6c';
    ctx.fillText(value || '—', 230, y);
    return y + 58;
  }

  function paintScope(ctx, blocks, y) {
    ctx.font = '400 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#5a6570';
    ctx.fillText('範圍', 72, y);
    y += 40;
    blocks.forEach(function (block) {
      if (block.heading) {
        ctx.font = '500 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
        ctx.fillStyle = '#243c6c';
        ctx.fillText(block.heading, 72, y);
        y += 32;
      }
      ctx.font = '400 20px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#243c6c';
      block.items.forEach(function (item) {
        ctx.fillText(item, 104, y);
        y += 30;
      });
    });
    return y + 24;
  }

  function draw(invoice) {
    var blocks = scopeBlocks(invoice);
    var rows = 1;
    blocks.forEach(function (block) {
      if (block.heading) rows += 1;
      rows += block.items.length;
    });
    var canvas = page.document.createElement('canvas');
    canvas.width = 794;
    canvas.height = 360 + (invoice.account ? 58 : 0) + rows * 34 + 200;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#243c6c';
    ctx.font = '500 48px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillText('收據', 72, 110);
    ctx.font = '500 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillText('Play and Learn Club', 72, 152);
    ctx.fillStyle = '#5a6570';
    ctx.fillText('Taleschamber Limited', 72, 184);
    ctx.strokeStyle = '#243c6c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(72, 214);
    ctx.lineTo(722, 214);
    ctx.stroke();
    var y = line(ctx, '日期', invoice.when, 280);
    y = line(ctx, '編號', invoice.number, y);
    if (invoice.account) y = line(ctx, '帳號', invoice.account, y);
    y = line(ctx, '項目', invoice.item, y);
    if (invoice.edition) y = line(ctx, '版本', invoice.edition, y);
    y = paintScope(ctx, blocks, y);
    y = line(ctx, '金額', invoice.amount, y);
    ctx.font = '400 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#243c6c';
    wrap(ctx, invoice.note, 72, y + 8, 650, 34);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) { reject(new Error('收據未能做成 PDF。')); return; }
        blob.arrayBuffer().then(function (buffer) {
          resolve(jpegPdf(new Uint8Array(buffer), canvas.width, canvas.height));
        }, reject);
      }, 'image/jpeg', 0.92);
    });
  }

  function wrap(ctx, value, x, y, width, gap) {
    var words = String(value || '').split('');
    var row = '';
    words.forEach(function (ch) {
      var next = row + ch;
      if (ctx.measureText(next).width > width && row) {
        ctx.fillText(row, x, y);
        y += gap;
        row = ch;
      } else row = next;
    });
    if (row) ctx.fillText(row, x, y);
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

  function download(invoice) {
    var copy = {
      number: invoice.number || '',
      amount: invoice.amount || '',
      item: invoice.item || '',
      scope: invoice.scope || '',
      plan: invoice.plan || '',
      term: invoice.term || '',
      start: invoice.start || '',
      account: invoice.account || '',
      note: invoice.note || '',
      when: when(invoice.paidAt)
    };
    var name = 'invoice-' + String(copy.number || 'receipt').replace(/[^\w.-]+/g, '') + '.pdf';
    return whenFontReady().then(function () { return draw(copy); }).then(function (bytes) {
      save(name, bytes);
    });
  }

  return { jpegPdf: jpegPdf, download: download, when: when, scopeBlocks: scopeBlocks };
});
