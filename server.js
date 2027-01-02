'use strict';
/* سوالف — سيرفر التطبيق: ملفات الواجهة زي ما هي + REST + socket.io. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Server } = require('socket.io');
const { handleApi, currentUser, send } = require('./src/api');
const { store, publicUser, snapshot, restore, isEmpty, takeDirty } = require('./src/store');
const d1 = require('./src/d1');
const { attach } = require('./src/rt');
const { handleAdmin, applySiteSettings } = require('./src/admin');
const { SITE } = require('./src/config');

// معلومات النسخة اللي اللينك شغال عليها — بتتكتب وقت البناء في build-info.json
function buildInfo() {
  try {
    const raw = require('fs').readFileSync(require('path').join(__dirname, 'build-info.json'), 'utf8');
    const j = JSON.parse(raw);
    return { commit: j.commit || 'unknown', built_at: j.built_at || null, branch: j.branch || null };
  } catch {
    return {
      commit: (process.env.RENDER_GIT_COMMIT || 'unknown').slice(0, 7),
      built_at: new Date(Date.now() - Math.round(process.uptime() * 1000)).toISOString(),
      branch: process.env.RENDER_GIT_BRANCH || null,
    };
  }
}


const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

const online = new Map(); // userId -> Set(socket)

const ctx = {
  roomsWithOnline() {
    return store.rooms().map((r) => ({ ...r, online: (ctx.presence && ctx.presence.roomUsers(r.id).length) || 0 }));
  },
  roomWithOnline(id) {
    return this.roomsWithOnline().find((r) => r.id === Number(id)) || null;
  },
  roomCounts() {
    const out = {};
    for (const r of store.rooms()) out[r.id] = (ctx.presence && ctx.presence.roomUsers(r.id).length) || 0;
    return out;
  },
  countsFor(userId) {
    const uid = Number(userId) || 0;
    return {
      private: uid ? store.pmUnread(uid) : 0,
      notifs: uid ? store.notifUnread(uid) : 0,
      pm: uid ? store.pmUnread(uid) : 0,
      wall: 0,
      status: 0,
    };
  },
  onlineSample() {
    const rooms = this.roomsWithOnline();
    const sample = [];
    for (const r of rooms) {
      for (const u of (ctx.presence ? ctx.presence.roomUsers(r.id) : [])) if (sample.length < 8) sample.push({ name: u.name, avatar: u.avatar });
    }
    return sample;
  },
  isNameOnline(name) {
    const lower = String(name).toLowerCase();
    for (const r of store.rooms()) {
      for (const u of (ctx.presence ? ctx.presence.roomUsers(r.id) : [])) if (u.name.toLowerCase() === lower) return true;
    }
    return false;
  },
  emoticons() {
    // نفس شكل المرجع: base + files + short + groups (من أصولهم)
    try {
      const raw = fs.readFileSync(path.join(__dirname, 'data', 'emoticons.json'), 'utf8');
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.files) && data.files.length) return data;
    } catch { /* fallback تحت */ }
    const dir = path.join(PUBLIC_DIR, 'media', 'emoticon');
    const files = [];
    const walk = (d, prefix) => {
      let entries = [];
      try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (e.isDirectory()) walk(path.join(d, e.name), prefix + e.name + '/');
        else if (/\.(gif|png|webp)$/i.test(e.name)) files.push(prefix + e.name);
      }
    };
    walk(dir, '');
    return { base: '/media/emoticon/', files };
  },
  admin(req, res, url, user) {
    ctx.host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return handleAdmin(req, res, url, user, ctx);
  },
  upload(req, res) {
    return send(res, 415, { error: 'bad_file' });
  },
};

function safeJoin(root, urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const full = path.join(root, path.normalize(clean).replace(/^(\.\.[/\\])+/, ''));
  return full.startsWith(root) ? full : null;
}

function serveStatic(req, res, url) {
  let file = safeJoin(PUBLIC_DIR, url.pathname);
  if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
    const ext = path.extname(file).toLowerCase();
    const stat = fs.statSync(file);
    const immutable = url.pathname.startsWith('/assets/');
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    fs.createReadStream(file).pipe(res);
    return true;
  }
  // SPA fallback: كل المسارات بترجّع index.html
  const index = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(index)) {
    const buf = fs.readFileSync(index);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-length': buf.length });
    res.end(buf);
    return true;
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  try {
    if (url.pathname === '/api/health') {
      return send(res, 200, { ok: true, ...buildInfo(), ...store.counts(), uptime: Math.round(process.uptime()) });
    }
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url, ctx);
    if (serveStatic(req, res, url)) return;
    send(res, 404, { error: 'not_found' });
  } catch (err) {
    console.error('request failed', url.pathname, err && err.message);
    if (!res.headersSent) send(res, 500, { error: 'server_error' });
    else res.end();
  }
});

const io = new Server(server, {
  path: '/socket.io',
  cors: { origin: true, credentials: true },
  maxHttpBufferSize: 1e7,
});

attach(io, ctx);

// ---------- الحفظ الدائم على D1 ----------
async function bootPersistence() {
  if (!d1.enabled) {
    console.log('persistence: D1 not configured — running local-only (data is lost on restart)');
    return;
  }
  await d1.ensure();
  if (isEmpty()) {
    const snap = await d1.load('state');
    if (snap) {
      const ok = restore(snap);
      console.log(`persistence: restored from D1 — users=${snap.users ? snap.users.length : 0} messages=${snap.messages ? snap.messages.length : 0} (${ok})`);
    } else {
      console.log('persistence: D1 reachable, no snapshot yet — starting fresh');
    }
  } else {
    console.log('persistence: local data present — not restoring');
  }
  try { applySiteSettings(); } catch { /* */ }
  setInterval(async () => {
    if (!takeDirty()) return;
    try {
      await d1.save('state', snapshot());
    } catch (err) {
      console.error('persistence: save failed —', err && err.message);
    }
  }, 1000).unref();
  process.on('SIGTERM', async () => {
    try { await d1.save('state', snapshot()); } catch { /* ignore */ }
    process.exit(0);
  });
}

function ensureAdmin() {
  const user = process.env.ADMIN_USERNAME;
  const pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) return;
  const existing = store.userByName(user);
  if (existing) {
    if (existing.rank < 100) store.raw().prepare('UPDATE users SET rank = 100, rank_key = ? WHERE id = ?').run('owner', existing.id);
    return;
  }
  const created = store.createUser({ name: user, password: pass, gender: 1, isGuest: false, rank: 100 });
  console.log(`admin: created bootstrap account "${created.name}" (rank 100)`);
}

server.listen(PORT, async () => {
  console.log(`sawalef v2 listening on ${PORT} · site="${SITE.title}"`);
  try {
    // الاسترجاع الأول، وبعده إنشاء حساب الإدارة — العكس كان بيخلّي القاعدة "مش فاضية"
    // فيتخطى الاسترجاع كله (وده اللي ضيّع الجلسات بعد الريستارت).
    await bootPersistence();
    ensureAdmin();
    await d1.save('state', snapshot()).catch(() => {});
  } catch (err) {
    console.error('persistence boot failed:', err && err.message);
    ensureAdmin();
  }
  console.log('counts', JSON.stringify(store.counts()));
});
