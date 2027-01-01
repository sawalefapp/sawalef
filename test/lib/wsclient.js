'use strict';
// Tiny raw WebSocket client for tests. Uses node:http directly so it can send a
// Cookie header (the browser does this automatically, Node's global WebSocket
// cannot). Also lets the test see the exact frames on the wire.
const http = require('node:http');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

function maskedFrame(opcode, payload) {
  const len = payload.length;
  const mask = crypto.randomBytes(4);
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  const body = Buffer.from(payload);
  for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([header, mask, body]);
}

class TestClient extends EventEmitter {
  constructor({ host = '127.0.0.1', port = 3100, cookie = '', path = '/ws' } = {}) {
    super();
    this.host = host;
    this.port = port;
    this.cookie = cookie;
    this.path = path;
    this.inbox = [];
    this.waiters = [];
    this.frames = { in: [], out: [] };
    this.closed = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      const req = http.request({
        host: this.host,
        port: this.port,
        path: this.path,
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Key': key,
          'Sec-WebSocket-Version': '13',
          ...(this.cookie ? { Cookie: this.cookie } : {}),
        },
      });
      req.on('upgrade', (res, socket, head) => {
        this.socket = socket;
        this.buf = Buffer.alloc(0);
        socket.on('data', (d) => this._onData(d));
        socket.on('close', () => { this.closed = true; this.emit('close'); });
        socket.on('error', () => { this.closed = true; });
        // Node hands over any bytes that arrived with the 101 response as `head`;
        // the greeting frame is often in there.
        if (head && head.length) this._onData(head);
        resolve(this);
      });
      req.on('response', (res) => reject(new Error('handshake failed: ' + res.statusCode)));
      req.on('error', reject);
      req.end();
    });
  }

  _onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const opcode = b[0] & 0x0f;
      let len = b[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (b.length < off + len) return;
      const payload = b.subarray(off, off + len);
      this.buf = b.subarray(off + len);
      if (opcode === 0x1) {
        const text = payload.toString('utf8');
        this.frames.in.push(text);
        let msg;
        try { msg = JSON.parse(text); } catch { continue; }
        this.emit('message', msg);
        const i = this.waiters.findIndex((w) => w.match(msg));
        if (i >= 0) {
          const [w] = this.waiters.splice(i, 1);
          clearTimeout(w.timer);
          w.resolve(msg);
        } else {
          this.inbox.push(msg);
        }
      } else if (opcode === 0x8) {
        this.closed = true;
        this.emit('close');
      } else if (opcode === 0x9) {
        this.socket.write(maskedFrame(0xa, payload));
      }
    }
  }

  send(obj) {
    const text = typeof obj === 'string' ? obj : JSON.stringify(obj);
    this.frames.out.push(text);
    this.socket.write(maskedFrame(0x1, Buffer.from(text, 'utf8')));
  }

  // Wait for the next message of `type` (already-buffered ones count).
  waitFor(type, timeout = 4000) {
    const match = (m) => m.type === type;
    const idx = this.inbox.findIndex(match);
    if (idx >= 0) return Promise.resolve(this.inbox.splice(idx, 1)[0]);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const i = this.waiters.findIndex((w) => w.timer === timer);
        if (i >= 0) this.waiters.splice(i, 1);
        reject(new Error(`timeout waiting for "${type}"`));
      }, timeout);
      this.waiters.push({ match, resolve, timer });
    });
  }

  drain() { this.inbox = []; }

  close() {
    if (this.closed) return;
    try { this.socket.write(maskedFrame(0x8, Buffer.from([0x03, 0xe8]))); } catch { /* ignore */ }
    this.closed = true;
    try { this.socket.destroy(); } catch { /* ignore */ }
  }
}

function httpJson(port, method, path, body, cookie = '') {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const req = http.request({
      host: '127.0.0.1',
      port,
      method,
      path,
      headers: {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(data),
        ...(cookie ? { Cookie: cookie } : {}),
      },
    }, (res) => {
      let out = '';
      res.on('data', (c) => { out += c; });
      res.on('end', () => {
        let json = {};
        try { json = JSON.parse(out); } catch { /* ignore */ }
        resolve({ status: res.statusCode, headers: res.headers, json, cookie: (res.headers['set-cookie'] || [''])[0].split(';')[0] });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

module.exports = { TestClient, httpJson };
