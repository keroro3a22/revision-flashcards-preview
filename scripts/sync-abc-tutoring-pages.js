/* Copy the student pages into /abc-tutoring so the center keeps its own paths.
   Assets stay at the site root. Each copy points its base href at the original folder. */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'abc-tutoring');
const TREES = ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6', 'practice', 'game', 'badges', 'profile', 'watch'];
const SITE = 'https://www.playandlearnclub.org/';

function walk(dir, acc) {
  fs.readdirSync(dir).forEach(function (name) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, acc);
    else if (name.endsWith('.html')) acc.push(full);
  });
  return acc;
}

function resolvedBase(relFile, html) {
  const pageDir = '/' + path.dirname(relFile).replace(/\\/g, '/') + '/';
  const found = html.match(/<base\s+href="([^"]+)"/i);
  if (!found) return pageDir === '/./' ? '/' : pageDir;
  try {
    return new URL(found[1], 'https://www.playandlearnclub.org' + pageDir).pathname;
  } catch (e) {
    return pageDir;
  }
}

function bump(html) {
  return html
    .replace(/demo-account\.js\?v=\d+/g, 'demo-account.js?v=18')
    .replace(/(?<!demo-)account\.js\?v=\d+/g, 'account.js?v=63')
    .replace(/place\.js\?v=\d+/g, 'place.js?v=25')
    .replace(/place-ui\.js\?v=\d+/g, 'place-ui.js?v=75')
    .replace(/site-pages\.js\?v=\d+/g, 'site-pages.js?v=27')
    .replace(/practice-gate\.js\?v=\d+/g, 'practice-gate.js?v=7')
    .replace(/home-today\.js\?v=\d+/g, 'home-today.js?v=6')
    .replace(/site\.css\?v=\d+/g, 'site.css?v=99')
    .replace(/center-admin\.js\?v=\d+/g, 'center-admin.js?v=13')
    .replace(/center\.css\?v=\d+/g, 'center.css?v=6')
    .replace(/tab-auth\.js\?v=\d+/g, 'tab-auth.js?v=2')
    .replace(/badges\.js\?v=\d+/g, 'badges.js?v=11')
    .replace(/profile\.js\?v=\d+/g, 'profile.js?v=9');
}

function transform(relFile, html) {
  const redirect = /location\.replace\(/.test(html) && html.length < 800;
  const base = redirect
    ? '/abc-tutoring/' + path.dirname(relFile).replace(/\\/g, '/') + '/'
    : resolvedBase(relFile, html);
  let out = bump(html);
  if (/<html\b/i.test(out) && !/data-center=/.test(out)) {
    out = out.replace(/<html\b([^>]*)>/i, '<html$1 data-center="abc-tutoring">');
  }
  if (/<base\s+href=/i.test(out)) out = out.replace(/<base\s+href="[^"]*"\s*\/?>/i, '<base href="' + base + '">');
  else out = out.replace(/<head([^>]*)>/i, '<head$1>\n<base href="' + base + '">');
  out = out.replace(/<meta name="robots"[^>]*>/i, '<meta name="robots" content="noindex, nofollow" />');
  if (!/name="robots"/i.test(out)) {
    out = out.replace(/<title>/i, '<meta name="robots" content="noindex, nofollow" />\n<title>');
  }
  out = out.replace(/https:\/\/www\.playandlearnclub\.org\/([^"'\\\s>]*)/g, function (_, rest) {
    if (!rest || rest.indexOf('abc-tutoring/') === 0) return SITE + rest;
    if (/\.(png|jpe?g|gif|webp|svg|ico|css|js|mp3|woff2?)(\?|$)/i.test(rest)) return SITE + rest;
    if (/^(assets|covers|oxford-6b|homepage-new)\//.test(rest)) return SITE + rest;
    return SITE + 'abc-tutoring/' + rest;
  });
  out = out.replace(/Play and Learn Club/g, function (match, offset, whole) {
    const around = whole.slice(Math.max(0, offset - 48), offset + 48);
    if (/powered by|logo-on-navy|alt="Play and Learn Club"|© 2026 Play and Learn Club/.test(around)) return match;
    return 'abc-tutoring';
  });
  out = out.replace(/<link rel="preload" as="image" href="([^"]*?)assets\/logo\.png\?v=2"/g, '<link rel="preload" as="image" href="$1assets/abc-tutoring-logo.png?v=1"');
  out = out.replace(/<a class="brand"([^>]*aria-label="abc-tutoring")><img src="([^"]*?)assets\/logo\.png\?v=2"[^>]*><\/a>/g, '<a class="brand brand-center"$1><img src="$2assets/abc-tutoring-logo.png?v=1" alt="" width="764" height="518" /></a>');
  if (!/assets\/center\.css/.test(out)) {
    out = out.replace(/<\/head>/i, '  <link rel="stylesheet" href="assets/center.css?v=6" />\n</head>');
  }
  out = out.replace(/location\.replace\((['"])account\//g, 'location.replace($1abc-tutoring/account/');
  out = out.replace(/url=account\//g, 'url=abc-tutoring/account/');
  if (!/demo-account\.js/.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, '<script src="assets/demo-account.js?v=18"></script>\n</head>');
  }
  if (!/tab-auth\.js/.test(out) && /demo-account\.js|account\.js|p6-sb-auth/.test(out)) {
    out = out.replace(/<script\b/i, '<script src="assets/tab-auth.js?v=2"></script>\n<script');
  }
  return out;
}

function copyTree(tree) {
  const srcDir = path.join(ROOT, tree);
  if (!fs.existsSync(srcDir)) return 0;
  const files = walk(srcDir, []);
  files.forEach(function (file) {
    const rel = path.relative(ROOT, file);
    const dest = path.join(DEST, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const html = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(dest, transform(rel, html));
  });
  return files.length;
}

function bumpPublic() {
  const files = [];
  walk(ROOT, files);
  files.forEach(function (file) {
    if (file.indexOf(path.sep + 'abc-tutoring' + path.sep) !== -1) return;
    if (file.indexOf(path.sep + 'media-drafts' + path.sep) !== -1) return;
    const html = fs.readFileSync(file, 'utf8');
    const next = bump(html);
    if (next !== html) fs.writeFileSync(file, next);
  });
}

bumpPublic();
let count = 0;
TREES.forEach(function (tree) { count += copyTree(tree); });
['index.html', 'admin/index.html', 'account/index.html'].forEach(function (rel) {
  const file = path.join(DEST, rel);
  if (!fs.existsSync(file)) return;
  const html = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, bump(html));
});
console.log('Copied ' + count + ' abc-tutoring pages.');
