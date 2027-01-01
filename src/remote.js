'use strict';
// Durable write-behind journal over Turso's SQL-over-HTTP pipeline.
//
// Why this shape: the whole server calls the store synchronously (node:sqlite).
// A network database has an async driver, and rewriting ~150 call sites to async
// is a bigger change than this problem needs. So the local SQLite file stays the
// hot path, and every mutating statement is appended to a remote journal in order.
// On boot with an empty local database the journal is replayed, which restores
// accounts, rooms, messages and settings exactly.
//
// Failure policy: if a remote is configured and unreachable, the app refuses to
// start (or exits after repeated flush failures). It never silently degrades to
// "local only" — that is the difference between durable and pretending.

const WRITE_RE = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i;

function isMutation(sql) { return WRITE_RE.test(sql); }

function encArg(v) {
  if (v === null || v === undefined) return { type: 'null' };
  if (typeof v === 'number') return Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v };
  if (typeof v === 'boolean') return { type: 'integer', value: v ? '1' : '0' };
  if (v instanceof Date) return { type: 'text', value: v.toISOString() };
  return { type: 'text', value: String(v) };
}

class Journal {
  constructor({ url, token, log, required = true, batch = 50, intervalMs = 1000, kind = 'turso', accountId, databaseId }) {
    this.kind = kind;
    this.accountId = accountId;
    this.databaseId = databaseId;
    const d1Base = process.env.D1_BASE_URL || 'https://api.cloudflare.com/client/v4';
    this.url = kind === 'd1'
      ? `${d1Base}/accounts/${accountId}/d1/database/${databaseId}`
      : url.replace(/\/+$/, '') + '/v2/pipeline';
    this.token = token;
    this.log = log || (() => {});
    this.required = required;
    this.batch = batch;
    this.queue = [];
    this.failures = 0;
    this.flushing = null;
    this.timer = setInterval(() => { this.flush().catch(() => {}); }, intervalMs);
    this.timer.unref();
  }

  // One HTTP call to D1. D1's REST API has a single query route; it takes either
  // one statement ({sql, params}) or many ({batch: [{sql, params}]}). There is no
  // /batch route — asking for one is what returned 404 "Route not found".
  async d1Post(payload) {
    const res = await fetch(this.url + '/query', {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    if (!res.ok || !body || body.success === false) {
      const detail = body ? JSON.stringify(body.errors || body) : text;
      throw new Error(`d1 /query http ${res.status} at ${this.url}: ${String(detail).slice(0, 300)}`);
    }
    return Array.isArray(body.result) ? body.result : [];
  }

  // Runs a list of {sql, args} statements. Turso takes a pipeline, D1 takes a batch.
  async runBatch(statements) {
    if (this.kind === 'd1') {
      return this.d1Post({ batch: statements.map((st) => ({ sql: st.sql, params: st.args || [] })) });
    }
    return this.exec(statements.map((st) => ({
      type: 'execute',
      stmt: { sql: st.sql, args: (st.args || []).map(encArg) },
    })));
  }

  async exec(requests) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ requests }),
    });
    if (!res.ok) throw new Error(`turso http ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = await res.json();
    const out = [];
    for (const r of body.results || []) {
      if (r.type === 'error') throw new Error('turso error: ' + JSON.stringify(r.error).slice(0, 200));
      out.push(r.response && r.response.result ? r.response.result : null);
    }
    return out;
  }

  async init() {
    await this.runBatch([{ sql:
      'CREATE TABLE IF NOT EXISTS _journal (id INTEGER PRIMARY KEY AUTOINCREMENT, sql TEXT NOT NULL, args TEXT NOT NULL, ts INTEGER NOT NULL)' }]);
    this.log('journal_ready', { kind: this.kind });
  }

  async append(sql, args) {
    this.queue.push({ sql, args: JSON.stringify(args || []), ts: Date.now() });
    if (this.queue.length >= this.batch) await this.flush();
  }

  async flush() {
    if (this.flushing) return this.flushing;
    if (!this.queue.length) return null;
    const take = this.queue.splice(0, this.batch);
    this.flushing = (async () => {
      try {
        await this.runBatch(take.map((e) => ({
          sql: 'INSERT INTO _journal(sql, args, ts) VALUES(?,?,?)',
          args: [e.sql, e.args, e.ts],
        })));
        this.failures = 0;
      } catch (err) {
        this.queue.unshift(...take);
        this.failures += 1;
        this.log('journal_flush_failed', { err: String(err).slice(0, 200), pending: this.queue.length, failures: this.failures });
        if (this.required && this.failures >= 10) {
          this.log('journal_fatal', { pending: this.queue.length });
          process.exit(1);
        }
        throw err;
      } finally {
        this.flushing = null;
      }
    })();
    return this.flushing;
  }

  async replay(db, log) {
    let rows = [];
    if (this.kind === 'd1') {
      // Page through the journal so a long history cannot hit a response cap.
      const page = 500;
      for (let offset = 0; ; offset += page) {
        const result = await this.d1Post({
          sql: 'SELECT sql, args FROM _journal ORDER BY id ASC LIMIT ? OFFSET ?',
          params: [page, offset],
        });
        const got = ((result[0] || {}).results) || [];
        for (const r of got) rows.push([r.sql, r.args]);
        if (got.length < page) break;
      }
    } else {
      const res = await this.exec([{ type: 'execute', stmt: { sql: 'SELECT sql, args FROM _journal ORDER BY id ASC' } }]);
      const result = res[0] || {};
      const cols = (result.cols || []).map((c) => c.name);
      const iSql = cols.indexOf('sql');
      const iArgs = cols.indexOf('args');
      rows = (result.rows || []).map((r) => [r[iSql] && r[iSql].value, r[iArgs] && r[iArgs].value]);
    }
    if (!rows.length) return 0;
    const iSql = 0, iArgs = 1;
    let n = 0;
    const skipped = [];
    db.exec('BEGIN');
    for (const row of rows) {
      const sql = row[iSql];
      const raw = row[iArgs];
      if (!sql) continue;
      let args = [];
      try { args = raw ? JSON.parse(raw) : []; } catch { skipped.push('bad-args'); continue; }
      try {
        db.prepare(sql).run(...args);
        n += 1;
      } catch (err) {
        const msg = String((err && err.message) || err);
        // A journal is append-only: the same row can legitimately appear twice
        // (two boots before the first replay, a retried flush). A duplicate must
        // never stop the site from booting — skip it and say so.
        if (/UNIQUE constraint failed/i.test(msg)) { skipped.push(msg.slice(0, 120)); continue; }
        db.exec('ROLLBACK');
        log('journal_replay_failed', { err: msg.slice(0, 300), applied: n });
        throw err;
      }
    }
    db.exec('COMMIT');
    if (skipped.length) log('journal_replay_skipped', { count: skipped.length, first: skipped.slice(0, 3) });
    return n;
  }
}

function fromEnv(log) {
  const required = process.env.DURABLE_REQUIRED !== '0' && process.env.TURSO_REQUIRED !== '0';
  const cfToken = String(process.env.CF_API_TOKEN || '').trim();
  const accountId = String(process.env.CF_ACCOUNT_ID || '').trim();
  const databaseId = String(process.env.CF_D1_DATABASE_ID || '').trim();
  if (cfToken && accountId && databaseId) {
    return new Journal({ kind: 'd1', token: cfToken, accountId, databaseId, log, required });
  }
  const url = process.env.TURSO_URL || '';
  const token = process.env.TURSO_TOKEN || '';
  if (!url || !token) return null;
  return new Journal({ url, token, log, required });
}

module.exports = { Journal, fromEnv, isMutation, encArg };
