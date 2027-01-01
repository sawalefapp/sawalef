'use strict';
// Minimal RFC 6455 WebSocket server: handshake, frame parsing, fragmentation,
// ping/pong and close. No dependencies.
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 512 * 1024;      // single frame cap
const MAX_MESSAGE = 1024 * 1024;   // reassembled message cap

const OP = { CONT: 0x0, TEXT: 0x1, BIN: 0x2, CLOSE: 0x8, PING: 0x9, PONG: 0xa };

// Optional frame trace hook (TRACE=1 in server.js) used to prove that messages
// travel as WebSocket frames rather than HTTP requests.
let traceFn = null;
function setTrace(fn) { traceFn = typeof fn === 'function' ? fn : null; }

function acceptKey(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

function encodeFrame(opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode; // FIN + opcode, never masked (server -> client)
  return Buffer.concat([header, payload]);
}

class WSConnection extends EventEmitter {
  constructor(socket, req) {
    super();
    this.socket = socket;
    this.req = req;
    this.remoteAddress = (req.socket && req.socket.remoteAddress) || '';
    this._buf = Buffer.alloc(0);
    this._fragOp = 0;
    this._fragParts = [];
    this._fragLen = 0;
    this.closed = false;
    this.isAlive = true;
    socket.setNoDelay(true);
    socket.on('data', (d) => this._onData(d));
    socket.on('close', () => this._finish());
    socket.on('error', () => this._finish());
  }

  _finish() {
    if (this.closed) return;
    this.closed = true;
    this.emit('close');
  }

  _onData(chunk) {
    if (this.closed) return;
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : chunk;
    if (this._buf.length > MAX_MESSAGE * 2) {
      this.close(1009, 'too large');
      return;
    }
    for (;;) {
      const frame = this._readFrame();
      if (!frame) break;
      this._handleFrame(frame);
      if (this.closed) return;
    }
  }

  _readFrame() {
    const b = this._buf;
    if (b.length < 2) return null;
    const fin = (b[0] & 0x80) !== 0;
    const rsv = b[0] & 0x70;
    const opcode = b[0] & 0x0f;
    const masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f;
    let off = 2;
    if (len === 126) {
      if (b.length < 4) return null;
      len = b.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      if (b.length < 10) return null;
      const big = b.readBigUInt64BE(2);
      if (big > BigInt(MAX_FRAME)) {
        this.close(1009, 'frame too large');
        return null;
      }
      len = Number(big);
      off = 10;
    }
    if (len > MAX_FRAME) {
      this.close(1009, 'frame too large');
      return null;
    }
    let mask = null;
    if (masked) {
      if (b.length < off + 4) return null;
      mask = b.subarray(off, off + 4);
      off += 4;
    }
    if (b.length < off + len) return null;
    const payload = Buffer.from(b.subarray(off, off + len));
    if (mask) for (let i = 0; i < len; i++) payload[i] ^= mask[i & 3];
    this._buf = b.subarray(off + len);
    return { fin, rsv, opcode, payload };
  }

  _handleFrame({ fin, rsv, opcode, payload }) {
    if (rsv !== 0) {
      this.close(1002, 'bad rsv');
      return;
    }
    if (opcode === OP.PING) {
      this._write(encodeFrame(OP.PONG, payload));
      return;
    }
    if (opcode === OP.PONG) {
      this.isAlive = true;
      return;
    }
    if (opcode === OP.CLOSE) {
      const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
      this.close(code, '', true);
      return;
    }
    if (opcode === OP.BIN) {
      this.close(1003, 'binary not supported');
      return;
    }
    if (opcode === OP.TEXT || opcode === OP.CONT) {
      if (opcode === OP.TEXT) {
        if (this._fragOp) {
          this.close(1002, 'nested fragment');
          return;
        }
        this._fragOp = OP.TEXT;
        this._fragParts = [];
        this._fragLen = 0;
      } else if (!this._fragOp) {
        this.close(1002, 'unexpected continuation');
        return;
      }
      this._fragLen += payload.length;
      if (this._fragLen > MAX_MESSAGE) {
        this.close(1009, 'message too large');
        return;
      }
      this._fragParts.push(payload);
      if (!fin) return;
      const full = Buffer.concat(this._fragParts);
      this._fragOp = 0;
      this._fragParts = [];
      this._fragLen = 0;
      this.isAlive = true;
      const text = full.toString('utf8');
      if (traceFn) traceFn('in', text);
      this.emit('message', text);
    }
  }

  _write(buf) {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(buf);
    } catch {
      this._finish();
    }
  }

  send(text) {
    if (this.closed) return;
    const body = String(text);
    if (traceFn) traceFn('out', body);
    this._write(encodeFrame(OP.TEXT, Buffer.from(body, 'utf8')));
  }

  ping() {
    this._write(encodeFrame(OP.PING, Buffer.alloc(0)));
  }

  close(code = 1000, reason = '', echo = false) {
    if (this.closed) return;
    if (echo) {
      this._finish();
      try { this.socket.end(); } catch { /* ignore */ }
      return;
    }
    const r = Buffer.from(String(reason).slice(0, 100), 'utf8');
    const p = Buffer.alloc(2 + r.length);
    p.writeUInt16BE(code, 0);
    r.copy(p, 2);
    this._write(encodeFrame(OP.CLOSE, p));
    this._finish();
    try {
      this.socket.end();
      setTimeout(() => { try { this.socket.destroy(); } catch { /* ignore */ } }, 1000).unref();
    } catch { /* ignore */ }
  }
}

// Attach to an http.Server. onConnection(conn, req) is called after the
// handshake succeeds.
function attach(httpServer, { path = '/ws', onConnection, verifyClient } = {}) {
  httpServer.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== path) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    const upgrade = (req.headers['upgrade'] || '').toLowerCase();
    const version = req.headers['sec-websocket-version'];
    if (!key || upgrade !== 'websocket' || version !== '13') {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    if (verifyClient && verifyClient(req) === false) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Accept: ' + acceptKey(key) + '\r\n\r\n'
    );
    const conn = new WSConnection(socket, req);
    if (onConnection) onConnection(conn, req);
  });
}

module.exports = { attach, WSConnection, encodeFrame, acceptKey, setTrace };
