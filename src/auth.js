'use strict';
// Accounts: register, sign in, sign out, profile, password change.
// Accounts use scrypt-hashed passwords and a random server-side session token
// delivered as an HttpOnly cookie. Guests keep using a nickname + local token.
const {
  cleanText, cleanNickname, hashPassword, verifyPassword, RateLimiter, now, safeEqual,
} = require('./util');
const { normalizeNick } = require('./hub-util');

const COOKIE = 'sawalef_sid';
const USERNAME_RE = /^[\p{L}\p{N}_.]{3,24}$/u;
const MIN_PASSWORD = 8;

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function cookieHeader(token, { secure = false, maxAge = 30 * 24 * 3600 } = {}) {
  const bits = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (secure) bits.push('Secure');
  return bits.join('; ');
}

function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

module.exports = {
  // ---- WebSocket side ----
  authDispatch(s, msg) {
    if (msg.type === 'profile_update') { this.handleProfileUpdate(s, msg); return true; }
    if (msg.type === 'logout') { this.handleWsLogout(s); return true; }
    return false;
  },

  handleProfileUpdate(s, msg) {
    if (!s.ready) return s.error('not_ready', 'ابدأ بالاسم الأول.');
    if (!s.account) return s.error('guests_cannot', 'الحساب مطلوب لتعديل البروفايل. اعمل حساب أول.');
    const fields = {};
    if (msg.nickname != null) {
      const nick = cleanNickname(msg.nickname, this.maxNick);
      if (Array.from(nick).length < 2) return s.error('nickname_short', 'الاسم قصير.');
      const other = this.store.getIdentityByUsername(nick);
      if (other && other.id !== s.uid) return s.error('nickname_reserved', 'الاسم ده اسم حساب موجود.');
      fields.nickname = nick;
    }
    if (msg.color != null && require('./hub').PALETTE.includes(msg.color)) fields.color = msg.color;
    if (msg.gender != null && ['m', 'f', 'x'].includes(msg.gender)) fields.gender = msg.gender;
    if (msg.bio != null) fields.bio = cleanText(msg.bio, 160);

    if (fields.nickname && fields.nickname !== s.nick) {
      const set = this.byNick.get(normalizeNick(s.nick));
      if (set) { set.delete(s); if (!set.size) this.byNick.delete(normalizeNick(s.nick)); }
    }
    this.store.updateProfile(s.uid, fields);
    this.refreshSessionFlags(s);
    s.send('profile_saved', { me: require('./hub').publicIdentity(s.ident, { self: true }) });
    for (const roomId of s.rooms) this.sendUsers(roomId);
    this.bus.emit('profile', s.ident, s);
  },

  handleWsLogout(s) {
    const cookies = parseCookies(s.conn.req.headers.cookie);
    this.store.dropAuthSession(cookies[COOKIE]);
    s.send('logged_out', {});
    s.close(1000, 'logout');
  },

  // ---- HTTP side ----
  resolveRequestIdentity(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE];
    if (!token) return null;
    return this.store.authSessionIdentity(token) || null;
  },

  authHttp(req, res, url, body) {
    if (!this.authLimiter) this.authLimiter = new RateLimiter(0.15, 10);
    const path = url.pathname;
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
    const secure = req.headers['x-forwarded-proto'] === 'https';
    const identity = this.resolveRequestIdentity(req);

    if (req.method === 'GET' && path === '/api/me') {
      return sendJson(res, 200, {
        account: identity ? require('./hub').publicIdentity(identity, { self: true }) : null,
        settings: this.publicSettings(),
        colors: require('./hub').PALETTE,
      });
    }

    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method' });

    // Same-origin check: a cross-site form post cannot carry our JSON + origin.
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers.host || '';
      let originHost = '';
      try { originHost = new URL(origin).host; } catch { originHost = ''; }
      if (originHost && host && originHost !== host) return sendJson(res, 403, { error: 'bad_origin' });
    }
    if (!this.authLimiter.allow(ip)) {
      return sendJson(res, 429, { error: 'rate_limited', message: 'محاولات كتير، استنى شوية.' });
    }

    const fail = (status, code, message) => sendJson(res, status, { error: code, message });

    if (path === '/api/register') {
      if (this.settings.allow_register === '0') return fail(403, 'register_closed', 'التسجيل مقفول حاليًا.');
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (!USERNAME_RE.test(username)) {
        return fail(400, 'bad_username', 'اسم المستخدم 3-24 حرف، حروف وأرقام و _ و . بس، من غير مسافات.');
      }
      if (password.length < MIN_PASSWORD) return fail(400, 'weak_password', `كلمة السر ${MIN_PASSWORD} حروف على الأقل.`);
      if (password.length > 200) return fail(400, 'bad_password', 'كلمة السر طويلة أوي.');
      if (this.store.getIdentityByUsername(username)) return fail(409, 'username_taken', 'اسم المستخدم محجوز.');

      const display = cleanNickname(body.nickname || username, this.maxNick) || username;
      const color = require('./hub').PALETTE.includes(body.color) ? body.color : require('./hub').PALETTE[0];
      const gender = ['m', 'f', 'x'].includes(body.gender) ? body.gender : 'x';
      let ident;
      try {
        ident = this.store.createAccount({
          username, password_hash: hashPassword(password), nickname: display, gender, color,
        });
      } catch (err) {
        if (String(err).includes('UNIQUE')) return fail(409, 'username_taken', 'اسم المستخدم محجوز.');
        throw err;
      }
      const token = this.store.createAuthSession({
        identity_id: ident.id, ip, user_agent: req.headers['user-agent'],
      });
      this.log('register', { uid: ident.id, username });
      this.bus.emit('account:create', ident);
      if (this.pushAdminState) this.pushAdminState();
      return sendJson(res, 201, { ok: true, account: require('./hub').publicIdentity(ident, { self: true }) },
        { 'set-cookie': cookieHeader(token, { secure }) });
    }

    if (path === '/api/login') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const ident = this.store.getIdentityByUsername(username);
      if (!ident || !ident.password_hash || !verifyPassword(password, ident.password_hash)) {
        return fail(401, 'bad_credentials', 'اسم المستخدم أو كلمة السر غلط.');
      }
      const token = this.store.createAuthSession({
        identity_id: ident.id, ip, user_agent: req.headers['user-agent'],
      });
      this.store.touchIdentity(ident.id);
      this.log('login', { uid: ident.id });
      return sendJson(res, 200, { ok: true, account: require('./hub').publicIdentity(ident, { self: true }) },
        { 'set-cookie': cookieHeader(token, { secure }) });
    }

    if (path === '/api/logout') {
      const cookies = parseCookies(req.headers.cookie);
      this.store.dropAuthSession(cookies[COOKIE]);
      return sendJson(res, 200, { ok: true }, { 'set-cookie': clearCookie() });
    }

    if (path === '/api/password') {
      if (!identity) return fail(401, 'no_session', 'سجّل الدخول الأول.');
      const current = String(body.current || '');
      const next = String(body.next || '');
      if (!verifyPassword(current, identity.password_hash)) return fail(403, 'bad_password', 'كلمة السر الحالية غلط.');
      if (next.length < MIN_PASSWORD) return fail(400, 'weak_password', `كلمة السر الجديدة ${MIN_PASSWORD} حروف على الأقل.`);
      this.store.setPassword(identity.id, hashPassword(next));
      this.store.dropAuthSessionsFor(identity.id);
      const token = this.store.createAuthSession({ identity_id: identity.id, ip, user_agent: req.headers['user-agent'] });
      return sendJson(res, 200, { ok: true }, { 'set-cookie': cookieHeader(token, { secure }) });
    }

    if (path === '/api/profile') {
      if (!identity) return fail(401, 'no_session', 'سجّل الدخول الأول.');
      const fields = {};
      if (body.nickname != null) {
        const nick = cleanNickname(body.nickname, this.maxNick);
        if (Array.from(nick).length < 2) return fail(400, 'nickname_short', 'الاسم قصير.');
        const other = this.store.getIdentityByUsername(nick);
        if (other && other.id !== identity.id) return fail(409, 'nickname_reserved', 'الاسم ده اسم حساب موجود.');
        fields.nickname = nick;
      }
      if (body.color != null && require('./hub').PALETTE.includes(body.color)) fields.color = body.color;
      if (body.gender != null && ['m', 'f', 'x'].includes(body.gender)) fields.gender = body.gender;
      if (body.bio != null) fields.bio = cleanText(body.bio, 160);
      this.store.updateProfile(identity.id, fields);
      const fresh = this.store.getIdentityById(identity.id);
      for (const [sid, sess] of this.sessions) {
        if (sess.uid === identity.id) {
          this.refreshSessionFlags(sess);
          sess.send('profile_saved', { me: require('./hub').publicIdentity(fresh, { self: true }) });
          for (const roomId of sess.rooms) this.sendUsers(roomId);
        }
      }
      return sendJson(res, 200, { ok: true, account: require('./hub').publicIdentity(fresh, { self: true }) });
    }

    return sendJson(res, 404, { error: 'not_found' });
  },
};

module.exports.COOKIE = COOKIE;
module.exports.parseCookies = parseCookies;
