'use strict';
// Sawalef chat server: one process, no external services.
//   HTTP: static files from public/, a small JSON auth API, health/stats
//   WS:   every live action (chat, presence, private messages, moderation, admin)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Store } = require('./src/db');
const { Hub } = require('./src/hub');
const ws = require('./src/ws');
const { hashPassword, token } = require('./src/util');
const { seedIfEmpty } = require('./src/seed-core');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const LOG_FILE = process.env.LOG_FILE || path.join(DATA_DIR, 'server.log');
const TRACE = process.env.TRACE === '1';
const MAX_BODY = 32 * 1024;
const MAX_UPLOAD = 3 * 1024 * 1024;      // سقف جسم الرفع (base64)
const MEDIA_CHUNK = 32 * 1024;          // كل جزء في الداتابيز

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'avatars'), { recursive: true });

function log(event, data = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), event, ...data });
  if (LOG_FILE) {
    try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch { /* ignore */ }
  }
  if (process.env.QUIET !== '1') process.stdout.write(line + '\n');
}

if (TRACE) {
  const frameLog = path.join(DATA_DIR, 'frames.log');
  ws.setTrace((dir, text) => {
    try { fs.appendFileSync(frameLog, `${new Date().toISOString()} ${dir} ${text.slice(0, 400)}\n`); } catch { /* ignore */ }
  });
}

const store = new Store(path.join(DATA_DIR, 'chat.db'), { log });
const hub = new Hub(store, { log });
hub.dataDir = DATA_DIR;

// Demo presence: a seeded list of showcase members so the room's member list has
// a realistic rhythm. They are labelled as demo accounts in the UI and never
// receive messages.
try {
  const demoFile = path.join(DATA_DIR, 'demo-members.json');
  if (fs.existsSync(demoFile)) {
    hub.setDemoMembers(JSON.parse(fs.readFileSync(demoFile, 'utf8')));
    log('demo-members', { count: JSON.parse(fs.readFileSync(demoFile, 'utf8')).length });
  }
} catch (e) { log('demo-members-error', { error: e.message }); }

// ---- admin bootstrap -------------------------------------------------------
function ensureAdmin() {
  const existing = store.prep('SELECT * FROM identities WHERE is_admin = 1 LIMIT 1').get();
  if (existing) return;
  const username = process.env.ADMIN_USERNAME || 'admin';
  let password = process.env.ADMIN_PASSWORD;
  const pwFile = path.join(DATA_DIR, 'admin-password.txt');
  if (!password) {
    if (fs.existsSync(pwFile)) password = fs.readFileSync(pwFile, 'utf8').trim();
    else {
      password = token(9).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
      fs.writeFileSync(pwFile, password + '\n', { mode: 0o600 });
      try { fs.chmodSync(pwFile, 0o600); } catch { /* بعض أنظمة الملفات بتتجاهل الصلاحيات */ }
    }
  }
  const taken = store.getIdentityByUsername(username);
  if (taken) {
    store.setAdmin(taken.id, true);
    return;
  }
  const admin = store.createAccount({
    username,
    password_hash: hashPassword(password),
    nickname: 'الإدارة',
    gender: 'x',
    color: '#fbbf24',
  });
  store.setAdmin(admin.id, true);
  log('admin_bootstrap', { username, passwordFile: password ? pwFile : null });
  if (process.env.QUIET !== '1') {
    process.stdout.write(`\n  حساب الإدارة: ${username} / ${password}\n  (محفوظ في ${pwFile})\n\n`);
  }
}

// ---- static files ---------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self'; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

// بصمة الملفات: بتتغيّر مع كل نشر فالمتصفح ميقدرش يخدم نسخة قديمة من app.js/الستايل
const BUILD_ID = (() => {
  const files = ['app.js', 'suwalif.css', 'their-main.css', 'their-header.css', 'admin.js']
    .map((f) => path.join(PUBLIC_DIR, f));
  let t = 0;
  for (const f of files) { try { t = Math.max(t, fs.statSync(f).mtimeMs); } catch { /* ignore */ } }
  return Math.floor(t).toString(36) || '1';
})();

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('forbidden');
    return;
  }
  // صفحات HTML: بنحقن بصمة الملفات في مكان __V__
  if (rel === '/index.html' || rel === '/admin.html') {
    fs.readFile(filePath, 'utf8', (err, html) => {
      if (err) { res.writeHead(404, SECURITY_HEADERS); res.end('مش موجود'); return; }
      const buf = Buffer.from(html.replace(/__V__/g, BUILD_ID));
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-cache',
        'content-length': buf.length,
      });
      if (req.method === 'HEAD') return res.end();
      res.end(buf);
    });
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' });
      res.end('مش موجود');
      log('http', { method: req.method, path: rel, status: 404 });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      ...SECURITY_HEADERS,
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      'content-length': stat.size,
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
    log('http', { method: req.method, path: rel, status: 200, bytes: stat.size });
  });
}

function readBodyLimit(req, limit, cb) {
  let size = 0;
  const chunks = [];
  let done = false;
  req.on('data', (c) => {
    if (done) return;
    size += c.length;
    if (size > limit) { done = true; req.destroy(); cb('too_large'); return; }
    chunks.push(c);
  });
  req.on('end', () => {
    if (done) return;
    const raw = Buffer.concat(chunks).toString('utf8');
    if (!raw) return cb(null, {});
    try {
      const parsed = JSON.parse(raw);
      cb(null, parsed && typeof parsed === 'object' ? parsed : {});
    } catch { cb('bad_json'); }
  });
}

function readBody(req, cb) {
  let size = 0;
  const chunks = [];
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY) {
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => {
    const raw = Buffer.concat(chunks).toString('utf8');
    if (!raw) return cb({});
    try {
      const parsed = JSON.parse(raw);
      cb(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      cb(null);
    }
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  if (p === '/api/health') {
    const body = JSON.stringify({ ok: true, ...hub.stats() });
    res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
    return;
  }
  if (p === '/api/stats') {
    const body = JSON.stringify(hub.stats());
    res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
    return;
  }
  if (p.startsWith('/avatars/')) {
    const name = p.slice('/avatars/'.length);
    if (!/^[A-Za-z0-9_-]{6,64}\.(png|jpg|webp)$/.test(name)) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' });
      res.end('مش موجود');
      return;
    }
    const file = path.join(DATA_DIR, 'avatars', name);
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' });
        res.end('مش موجود');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'content-type': MIME[ext] || 'application/octet-stream',
        'cache-control': 'no-cache',
        'content-length': buf.length,
      });
      if (req.method === 'HEAD') return res.end();
      res.end(buf);
    });
    return;
  }

  // ---- الوسائط: صور/ملفات محفوظة في D1 على أجزاء ----
  if (p.startsWith('/media/')) {
    const id = p.slice('/media/'.length).replace(/[^A-Za-z0-9_-]/g, '');
    const m = id && store.getMedia(id);
    if (!m) { res.writeHead(404, SECURITY_HEADERS); res.end('not found'); return; }
    const b64 = store.getMediaChunks(id).join('');
    const buf = Buffer.from(b64, 'base64');
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': m.mime || 'application/octet-stream',
      'content-length': buf.length,
      'cache-control': 'public, max-age=31536000, immutable',
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(m.name || id)}`,
    });
    res.end(buf);
    return;
  }

  if (p === '/api/upload' && req.method === 'POST') {
    const identity = hub.resolveRequestIdentity(req);
    if (!identity) {
      res.writeHead(401, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'no_session', message: 'سجّل الدخول الأول.' }));
      return;
    }
    readBodyLimit(req, MAX_UPLOAD, (err, body) => {
      const bad = (code, msg) => {
        res.writeHead(code, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: code, message: msg }));
      };
      if (err === 'too_large') return bad(413, 'الملف كبير. الحد ٢ ميجا.');
      if (err) return bad(400, 'الطلب مش مفهوم.');
      const data = String(body.data || '');
      const mime = String(body.mime || '').slice(0, 80);
      const name = String(body.name || '').slice(0, 120);
      if (!data) return bad(400, 'مفيش ملف.');
      if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/plain)$/.test(mime)) return bad(415, 'النوع ده مش مدعوم.');
      const buf = Buffer.from(data, 'base64');
      if (!buf.length) return bad(400, 'الملف فاضي.');
      if (buf.length > 2 * 1024 * 1024) return bad(413, 'الملف كبير. الحد ٢ ميجا.');
      const chunks = [];
      for (let i = 0; i < data.length; i += MEDIA_CHUNK) chunks.push(data.slice(i, i + MEDIA_CHUNK));
      const id = 'm' + token(10).replace(/[^A-Za-z0-9]/g, '').slice(0, 14);
      const kind = mime.startsWith('image/') ? 'image' : 'file';
      store.addMedia({ id, owner_id: identity.id, kind, mime, name, size: buf.length, chunks });
      log('upload', { uid: identity.id, kind, size: buf.length });
      res.writeHead(201, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, media: { id, kind, name, size: buf.length, url: '/media/' + id } }));
    });
    return;
  }

  if (p.startsWith('/api/')) {
    if (req.method === 'POST') {
      readBody(req, (body) => {
        if (body === null) {
          res.writeHead(400, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'bad_json' }));
          return;
        }
        hub.authHttp(req, res, url, body);
        log('api', { method: req.method, path: p });
      });
      return;
    }
    hub.authHttp(req, res, url, {});
    log('api', { method: req.method, path: p });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, SECURITY_HEADERS);
    res.end('method not allowed');
    return;
  }
  serveStatic(req, res, url);
});

ws.attach(server, {
  path: '/ws',
  onConnection: (conn, req) => {
    const identity = hub.resolveRequestIdentity(req);
    log('ws_open', { account: !!identity, ip: req.socket.remoteAddress });
    hub.onConnection(conn, req, identity);
  },
});

const ticker = setInterval(() => {
  try { hub.tick(); } catch (err) { log('tick_error', { err: String(err) }); }
}, 25000);

(async () => {
  let durability;
  try {
    durability = await store.init();
  } catch (err) {
    log('journal_boot_failed', { err: String(err).slice(0, 300) });
    process.stderr.write('journal_boot_failed: ' + String(err).slice(0, 400) + '\n');
    process.stderr.write('قاعدة البيانات البعيدة مش متاحة — السيرفر مش هيبدأ.\n');
    process.exit(1);
  }
  ensureAdmin();
  if (process.env.SEED_ON_BOOT !== '0') {
    try { seedIfEmpty(store, log); } catch (err) { log('seed_failed', { err: String(err).slice(0, 200) }); }
  }
  server.listen(PORT, HOST, () => {
    log('listen', { host: HOST, port: PORT, dataDir: DATA_DIR, trace: TRACE, durable: durability.durable, replayed: durability.replayed });
    if (process.env.QUIET !== '1') {
      process.stdout.write(`\n  سوالف شغالة على http://${HOST}:${PORT}${durability.durable ? '  (تخزين دائم)' : '  (تخزين محلي مؤقت)'}\n\n`);
    }
  });
})();

function shutdown(sig) {
  log('shutdown', { sig });
  clearInterval(ticker);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = { server, hub, store };
