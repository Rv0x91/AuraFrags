#!/usr/bin/env node
'use strict';

/*
  AuraFrags Design Manager (local dashboard)
  - Run with: node manage.js   (or double-click Start-Dashboard.bat)
  - Add / delete / recolor designs in index.html
  - One-click publish: git add + commit + push
  - No external dependencies required
*/

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync, exec } = require('child_process');

const ROOT = __dirname;
const HTML_FILE = path.join(ROOT, 'index.html');
const DATA_FILE = path.join(ROOT, 'assets', 'js', 'data.js');
const THEME_FILE = path.join(ROOT, 'assets', 'css', 'brand.css');
const IMG_DIR = path.join(ROOT, 'images');
const DASH_FILE = path.join(ROOT, 'dashboard.html');
const PORT = process.env.PORT || 4173;
const MAX_UPLOAD = 25 * 1024 * 1024;

const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif'
};
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

/* ---------- html/data <-> designs ---------- */
function readHtml() { return fs.readFileSync(HTML_FILE, 'utf8'); }
function writeHtml(s) { fs.writeFileSync(HTML_FILE, s, 'utf8'); }
function readData() { return fs.readFileSync(DATA_FILE, 'utf8'); }
function writeData(s) { fs.writeFileSync(DATA_FILE, s, 'utf8'); }

function parseDesigns(src) {
  const block = src.match(/const DESIGNS=\[([\s\S]*?)\];/);
  if (!block) throw new Error('DESIGNS array not found in data.js');
  const designs = [];
  const re = /\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(block[1]))) {
    const o = m[1];
    const id = (o.match(/id:'([^']+)'/) || [])[1];
    const bg = (o.match(/bg:'([^']+)'/) || [])[1];
    const f = (o.match(/f:'([^']+)'/) || [])[1] || null;
    const out = /out:true/.test(o);
    if (id && bg) designs.push({ id, bg, f, out });
  }
  return designs;
}

function serializeDesigns(arr) {
  const items = arr.map(d => `{id:'${d.id}',bg:'${d.bg}'${d.f ? `,f:'${d.f}'` : ''}${d.out ? ',out:true' : ''}}`);
  const lines = [];
  for (let i = 0; i < items.length; i += 4) lines.push('  ' + items.slice(i, i + 4).join(','));
  return 'const DESIGNS=[\n' + lines.join(',\n') + '\n];';
}

function saveDesigns(arr) {
  const src = readData();
  if (!/const DESIGNS=\[[\s\S]*?\];/.test(src)) throw new Error('DESIGNS block not found in data.js');
  writeData(src.replace(/const DESIGNS=\[[\s\S]*?\];/, serializeDesigns(arr)));
}

function saveDesignsAndRefs(arr, mapping) {
  saveDesigns(arr);
  if (mapping) {
    const fallback = arr.length ? arr[0].id : null;
    for (const file of fs.readdirSync(ROOT)) {
      if (!file.toLowerCase().endsWith('.html')) continue;
      const p = path.join(ROOT, file);
      let out = fs.readFileSync(p, 'utf8');
      const before = out;
      out = out.replace(/images\/design-(\d+)(\.[a-z0-9]+)/gi, (m, id, ext) => {
        const nid = mapping[id];
        if (nid) return `images/design-${nid}${ext}`;
        if (fallback) return `images/design-${fallback}${ext}`;
        return m;
      });
      if (out !== before) fs.writeFileSync(p, out, 'utf8');
    }
  }
}

// Renumber all designs to 01..N and rename their image files to match.
// Returns a map of oldId -> newId so hard-coded <img> references can be fixed.
function renumberDesigns(arr) {
  const mapping = {};
  const moves = [];
  arr.forEach((d, i) => {
    const oldId = d.id;
    const newId = String(i + 1).padStart(2, '0');
    mapping[oldId] = newId;
    const oldFile = d.f ? path.basename(d.f) : `design-${oldId}.jpg`;
    const ext = (path.extname(oldFile) || '.jpg').toLowerCase();
    const newFile = `design-${newId}${ext}`;
    if (oldFile !== newFile) moves.push([oldFile, newFile]);
    d.id = newId;
    if (ext === '.jpg') delete d.f; else d.f = newFile;
  });

  const temps = [];
  moves.forEach(([from, to], i) => {
    const src = path.join(IMG_DIR, from);
    if (!fs.existsSync(src)) return;
    const tmp = path.join(IMG_DIR, `.__ren-${process.pid}-${i}-${from}`);
    try { fs.renameSync(src, tmp); temps.push([tmp, path.join(IMG_DIR, to)]); } catch {}
  });
  temps.forEach(([tmp, dest]) => {
    try {
      if (fs.existsSync(dest)) fs.unlinkSync(dest);
      fs.renameSync(tmp, dest);
    } catch {}
  });
  return mapping;
}

function getDesigns() { return parseDesigns(readData()); }

function nextId(arr) {
  let max = 0;
  for (const d of arr) { const n = parseInt(d.id, 10); if (!isNaN(n) && n > max) max = n; }
  return String(max + 1).padStart(2, '0');
}

function extOf(name) {
  const e = path.extname(name || '').toLowerCase();
  return ALLOWED_EXT.includes(e) ? (e === '.jpeg' ? '.jpg' : e) : '.jpg';
}

/* ---------- git ---------- */
function run(cmd, timeout = 120000) {
  try {
    return { ok: true, out: execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout }).trim() };
  } catch (e) {
    return { ok: false, out: ((e.stdout || '') + (e.stderr || '')).trim() || e.message };
  }
}

function syncPull() {
  const r = run('git pull --rebase --autostash', 60000);
  const conflict = !r.ok && /CONFLICT|unmerged|could not apply|needs merge/i.test(r.out);
  return { ok: r.ok, conflict, out: r.out };
}

function requireFresh(res) {
  const s = syncPull();
  if (s.conflict) {
    sendJson(res, 409, {
      error: 'GitHub has conflicting changes. Open a terminal in the project folder, run "git pull", resolve any conflicts, then retry.',
      detail: s.out
    });
    return false;
  }
  return true;
}

function gitState() {
  const branch = run('git rev-parse --abbrev-ref HEAD');
  const status = run('git status --porcelain');
  return {
    branch: branch.ok ? branch.out : '-',
    dirty: status.ok ? status.out.length > 0 : false
  };
}

function publish() {
  const log = [];
  const add = run('git add -A');
  log.push('$ git add -A');
  if (!add.ok) { log.push(add.out); return { ok: false, output: log.join('\n') }; }

  // exit code 0 from --quiet => nothing staged
  const diff = run('git diff --cached --quiet');
  if (diff.ok) {
    log.push('Nothing new to publish — everything is already saved.');
    return { ok: true, output: log.join('\n'), nochanges: true };
  }

  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const commit = run(`git commit -m "Dashboard update: designs synced (${stamp})"`);
  log.push('$ git commit');
  log.push(commit.out);

  let push = run('git push');
  log.push('$ git push');
  log.push(push.out || '(pushed)');

  if (!push.ok) {
    log.push('$ git pull --rebase --autostash');
    const pull = run('git pull --rebase --autostash', 60000);
    log.push(pull.out || '(up to date)');
    if (pull.ok) {
      push = run('git push');
      log.push('$ git push (retry)');
      log.push(push.out || '(pushed)');
    }
  }

  return { ok: push.ok, output: log.join('\n') };
}

/* ---------- http helpers ---------- */
function sendJson(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length, 'Cache-Control': 'no-store' });
  res.end(b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_UPLOAD) { reject(new Error('File too large (max 25MB)')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new Error('Invalid request body')); }
    });
    req.on('error', reject);
  });
}

/* ---------- api handlers ---------- */
async function handleAdd(req, res) {
  const body = await readBody(req);
  const bg = body.bg === 'white' ? 'white' : 'black';
  const match = /^data:image\/[a-z0-9.+-]+;base64,(.+)$/i.exec(body.data || '');
  if (!match) return sendJson(res, 400, { error: 'Please choose a valid image file.' });

  const buf = Buffer.from(match[1], 'base64');
  if (buf.length < 100) return sendJson(res, 400, { error: 'Image looks empty or invalid.' });

  if (!requireFresh(res)) return;

  const designs = getDesigns();
  let id = nextId(designs);
  let ext = extOf(body.name);
  // avoid filename collision
  while (fs.existsSync(path.join(IMG_DIR, `design-${id}${ext}`))) {
    id = String(parseInt(id, 10) + 1).padStart(2, '0');
  }
  const filename = `design-${id}${ext}`;
  fs.writeFileSync(path.join(IMG_DIR, filename), buf);

  designs.push({ id, bg, f: filename });
  saveDesigns(designs);
  sendJson(res, 200, { ok: true, added: { id, bg, f: filename } });
}

async function handleDelete(req, res) {
  const { id } = await readBody(req);
  if (!requireFresh(res)) return;
  const designs = getDesigns();
  const idx = designs.findIndex(d => d.id === id);
  if (idx === -1) return sendJson(res, 404, { error: 'Design not found' });

  const [removed] = designs.splice(idx, 1);

  // remove the deleted design's image file first (frees its number for reuse)
  const candidates = [];
  if (removed.f) candidates.push(removed.f);
  for (const e of ALLOWED_EXT) candidates.push(`design-${id}${e}`);
  for (const c of candidates) {
    const p = path.join(IMG_DIR, path.basename(c));
    try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
  }

  // renumber the rest to 01..N so there are no gaps, and rename files to match
  const mapping = renumberDesigns(designs);
  saveDesignsAndRefs(designs, mapping);

  sendJson(res, 200, { ok: true, removed });
}

async function handleUpdate(req, res) {
  const { id, bg, out } = await readBody(req);
  if (!requireFresh(res)) return;
  const designs = getDesigns();
  const d = designs.find(x => x.id === id);
  if (!d) return sendJson(res, 404, { error: 'Design not found' });
  if (bg !== undefined) {
    if (!['black', 'white'].includes(bg)) return sendJson(res, 400, { error: 'Invalid color' });
    d.bg = bg;
  }
  if (out !== undefined) d.out = !!out;
  saveDesigns(designs);
  sendJson(res, 200, { ok: true, design: d });
}

/* ---------- side banner ---------- */
function getBanner() {
  const html = readHtml();
  const m = html.match(/id="sideBanner"[^>]*src="([^"]+)"/) || html.match(/class="sd-bg"><img src="([^"]+)"/);
  return m ? m[1] : 'images/banner.png';
}

function setBannerSrc(newSrc) {
  let html = readHtml();
  if (/id="sideBanner"[^>]*src="[^"]+"/.test(html)) {
    html = html.replace(/(id="sideBanner"[^>]*src=")[^"]+(")/, `$1${newSrc}$2`);
  } else {
    html = html.replace(/(class="sd-bg"><img src=")[^"]+(")/, `$1${newSrc}$2`);
  }
  writeHtml(html);
}

async function handleBanner(req, res) {
  const body = await readBody(req);
  const match = /^data:image\/[a-z0-9.+-]+;base64,(.+)$/i.exec(body.data || '');
  if (!match) return sendJson(res, 400, { error: 'Please choose a valid image file.' });
  const buf = Buffer.from(match[1], 'base64');
  if (buf.length < 100) return sendJson(res, 400, { error: 'Image looks empty or invalid.' });

  if (!requireFresh(res)) return;

  const ext = extOf(body.name);
  const filename = `banner${ext}`;
  fs.writeFileSync(path.join(IMG_DIR, filename), buf);

  const old = getBanner();
  setBannerSrc('images/' + filename);

  // remove previous banner file (only if it was a banner, never a design image)
  const oldBase = path.basename(old || '');
  if (oldBase.startsWith('banner') && oldBase !== filename) {
    try { const p = path.join(IMG_DIR, oldBase); if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
  }
  sendJson(res, 200, { ok: true, banner: 'images/' + filename });
}

/* ---------- site theme ---------- */
const THEME_KEYS = ['bg', 'surface', 'surface-2', 'ink', 'ink-2', 'muted', 'line', 'line-strong', 'accent', 'accent-deep', 'charcoal', 'ivory', 'success', 'sale'];
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function readThemeFile() { return fs.readFileSync(THEME_FILE, 'utf8'); }
function writeThemeFile(s) { fs.writeFileSync(THEME_FILE, s, 'utf8'); }

function getTheme() {
  const m = readThemeFile().match(/:root\{([\s\S]*?)\}/);
  const theme = {};
  if (m) {
    const re = /--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})/g;
    let x;
    while ((x = re.exec(m[1]))) theme[x[1]] = x[2];
  }
  return theme;
}

function setTheme(theme) {
  let css = readThemeFile();
  const m = css.match(/:root\{([\s\S]*?)\}/);
  if (!m) throw new Error(':root block not found in brand.css');
  let block = m[0];
  for (const k of THEME_KEYS) {
    if (theme[k] === undefined) continue;
    const v = String(theme[k]).trim();
    if (!HEX_RE.test(v)) throw new Error('Invalid colour for --' + k);
    const re = new RegExp('--' + k.replace(/[-]/g, '\\-') + '\\s*:\\s*#[0-9a-fA-F]{3,6}');
    if (re.test(block)) block = block.replace(re, '--' + k + ':' + v);
  }
  css = css.replace(/:root\{[\s\S]*?\}/, block);
  writeThemeFile(css);
}

async function handleTheme(req, res) {
  const body = await readBody(req);
  if (!requireFresh(res)) return;
  setTheme(body.theme || {});
  sendJson(res, 200, { ok: true, theme: getTheme() });
}

/* ---------- server ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const parts = url.pathname.split('/').filter(Boolean);

  try {
    if (req.method === 'GET' && url.pathname === '/') {
      const html = fs.readFileSync(DASH_FILE);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(html);
    }

    if (req.method === 'GET' && url.pathname === '/api/state') {
      const designs = getDesigns();
      const black = designs.filter(d => d.bg === 'black').length;
      return sendJson(res, 200, {
        designs,
        total: designs.length,
        black,
        white: designs.length - black,
        banner: getBanner(),
        theme: getTheme(),
        ...gitState()
      });
    }

    if (req.method === 'GET' && parts[0] === 'images' && parts.length >= 2) {
      const rel = parts.slice(1).map(p => decodeURIComponent(p)).join('/');
      const file = path.join(IMG_DIR, rel);
      const inside = file === IMG_DIR || file.startsWith(IMG_DIR + path.sep);
      let stat = null;
      try { stat = fs.statSync(file); } catch {}
      if (!inside || !stat || stat.isDirectory()) { res.writeHead(404); return res.end('Not found'); }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      return fs.createReadStream(file).pipe(res);
    }

    if (req.method === 'GET') {
      const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      const file = path.join(ROOT, rel);
      const inside = file === ROOT || file.startsWith(ROOT + path.sep);
      const ext = path.extname(file).toLowerCase();
      const STATIC_MIME = {
        '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8', '.png': 'image/png',
        '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
        '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
      };
      if (rel && inside && STATIC_MIME[ext]) {
        let st = null;
        try { st = fs.statSync(file); } catch {}
        if (st && st.isFile()) {
          res.writeHead(200, { 'Content-Type': STATIC_MIME[ext], 'Cache-Control': 'no-store' });
          return fs.createReadStream(file).pipe(res);
        }
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/add') return await handleAdd(req, res);    if (req.method === 'POST' && url.pathname === '/api/delete') return await handleDelete(req, res);
    if (req.method === 'POST' && url.pathname === '/api/update') return await handleUpdate(req, res);
    if (req.method === 'POST' && url.pathname === '/api/banner') return await handleBanner(req, res);
    if (req.method === 'POST' && url.pathname === '/api/theme') return await handleTheme(req, res);
    if (req.method === 'POST' && url.pathname === '/api/publish') {
      const result = publish();
      return sendJson(res, result.ok ? 200 : 500, { ...result, ...gitState() });
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
});

const bootSync = syncPull();
if (bootSync.ok) {
  if (bootSync.out && !/Already up.to.date|up to date/i.test(bootSync.out)) {
    console.log('\n  Synced with GitHub:\n  ' + bootSync.out.replace(/\n/g, '\n  '));
  }
} else {
  console.log('\n  (Auto-sync skipped: ' + (bootSync.out.split('\n')[0] || 'offline') + ')');
}

server.listen(PORT, '127.0.0.1', () => {
  const link = `http://localhost:${PORT}`;
  console.log('\n  AuraFrags Design Manager');
  console.log('  ------------------------');
  console.log('  Dashboard: ' + link);
  console.log('  Press Ctrl+C to stop.\n');
  if (process.platform === 'win32' && process.env.NO_OPEN !== '1') exec(`start "" "${link}"`);
});
