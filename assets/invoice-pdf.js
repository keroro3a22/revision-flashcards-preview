/* A one-page receipt saved as a PDF. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.InvoicePdf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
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
    var pageH = 841.89;
    var scale = Math.min(pageW / imgW, pageH / imgH);
    var drawW = Math.round(imgW * scale * 100) / 100;
    var drawH = Math.round(imgH * scale * 100) / 100;
    var x = Math.round(((pageW - drawW) / 2) * 100) / 100;
    var y = Math.round(((pageH - drawH) / 2) * 100) / 100;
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
    if (!root.document || !root.FontFace) return Promise.resolve();
    var link = root.document.createElement('a');
    link.href = 'assets/fonts/jf-openhuninn.woff2';
    var face = new root.FontFace('jf-openhuninn', 'url("' + link.href + '")');
    return face.load().then(function (loaded) {
      root.document.fonts.add(loaded);
    }).catch(function () {});
  }

  function line(ctx, label, value, y) {
    ctx.font = '600 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#5a6570';
    ctx.fillText(label, 72, y);
    ctx.font = '600 26px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#243c6c';
    ctx.fillText(value || '—', 230, y);
  }

  function draw(invoice) {
    var canvas = root.document.createElement('canvas');
    canvas.width = 794;
    canvas.height = 1123;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#243c6c';
    ctx.font = '600 48px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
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
    line(ctx, '日期', invoice.when, 280);
    line(ctx, '編號', invoice.number, 340);
    if (invoice.account) line(ctx, '帳號', invoice.account, 400);
    line(ctx, '項目', invoice.item, invoice.account ? 460 : 400);
    line(ctx, '範圍', invoice.scope, invoice.account ? 520 : 460);
    line(ctx, '金額', invoice.amount, invoice.account ? 580 : 520);
    ctx.font = '500 22px jf-openhuninn, "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#243c6c';
    wrap(ctx, invoice.note, 72, invoice.account ? 680 : 620, 650, 34);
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
    var link = root.document.createElement('a');
    link.href = url;
    link.download = name;
    root.document.body.appendChild(link);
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
      account: invoice.account || '',
      note: invoice.note || '',
      when: when(invoice.paidAt)
    };
    var name = 'invoice-' + String(copy.number || 'receipt').replace(/[^\w.-]+/g, '') + '.pdf';
    return whenFontReady().then(function () { return draw(copy); }).then(function (bytes) {
      save(name, bytes);
    });
  }

  return { jpegPdf: jpegPdf, download: download, when: when };
});
