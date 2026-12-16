/**
 * MockChrome — متصفح Chrome وهمي بيتكلم CDP حقيقي فوق WebSocket.
 * بيثبت إن طبقة البروتوكول (cdp.js → page.js → reader.js) شغالة فعلًا:
 * تنقّل، planting events، تنفيذ JavaScript جوه صفحة حقيقية (jsdom).
 */
import http from 'node:http';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeFrames(buf) {
  const frames = [];
  let off = 0;
  while (off + 2 <= buf.length) {
    const b0 = buf[off];
    const b1 = buf[off + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let p = off + 2;
    if (len === 126) { if (p + 2 > buf.length) { break; } len = buf.readUInt16BE(p); p += 2; }
    else if (len === 127) { if (p + 8 > buf.length) { break; } len = Number(buf.readBigUInt64BE(p)); p += 8; }
    let mask = null;
    if (masked) { if (p + 4 > buf.length) { break; } mask = buf.subarray(p, p + 4); p += 4; }
    if (p + len > buf.length) { break; }
    const data = Buffer.from(buf.subarray(p, p + len));
    if (mask) { for (let i = 0; i < data.length; i++) { data[i] ^= mask[i % 4]; } }
    frames.push({ opcode, payload: data.toString('utf8') });
    off = p + len;
  }
  return { frames, rest: buf.subarray(off) };
}

export class MockChrome {
  /**
   * @param {object} o
   * @param {(url:string)=>{html:string, url?:string}} o.serve  بيرجّع محتوى الصفحة لأي رابط
   */
  constructor(o = {}) {
    this.serve = o.serve || (() => ({ html: '<html><body>blank</body></html>' }));
    this.targets = new Map();
    this.sockets = new Set();
    this.nextTarget = 1;
    this.calls = [];
    this.server = null;
  }

  async start() {
    this.server = http.createServer((req, res) => {
      if (req.url.startsWith('/json/version') || req.url.startsWith('/json/list')) {
        const body = JSON.stringify({
          Browser: 'MockChrome/1.0',
          'Protocol-Version': '1.3',
          webSocketDebuggerUrl: `ws://127.0.0.1:${this.port}/devtools/browser/mock`
        });
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(body);
      }
      res.writeHead(404); res.end();
    });
    this.server.on('upgrade', (req, socket) => this._upgrade(req, socket));
    await new Promise((r) => this.server.listen(0, '127.0.0.1', r));
    this.port = this.server.address().port;
    this.wsUrl = `ws://127.0.0.1:${this.port}/devtools/browser/mock`;
    return this;
  }

  _upgrade(req, socket) {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto.createHash('sha1').update(String(key) + WS_GUID).digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\n'
      + 'Upgrade: websocket\r\nConnection: Upgrade\r\n'
      + 'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    socket.parent = this;
    this.sockets.add(socket);
    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const { frames, rest } = decodeFrames(buf);
      buf = rest;
      for (const f of frames) {
        if (f.opcode === 8) { try { socket.end(); } catch (_) { /* ignore */ } continue; }
        if (f.opcode === 9) { // ping → pong
          const payload = Buffer.from(f.payload, 'utf8');
          const h = Buffer.from([0x8a, payload.length]);
          try { socket.write(Buffer.concat([h, payload])); } catch (_) { /* ignore */ }
          continue;
        }
        if (f.opcode === 1) { this._onMessage(socket, f.payload); }
      }
    });
    socket.on('close', () => this.sockets.delete(socket));
    socket.on('error', () => this.sockets.delete(socket));
  }

  _send(socket, obj) {
    const frame = encodeFrame(JSON.stringify(obj));
    try { socket.write(frame); } catch (_) { /* ignore */ }
  }

  _page(targetId) {
    let p = this.targets.get(targetId);
    if (!p) {
      p = { id: targetId, dom: null, url: 'about:blank', sessionId: 'S' + targetId, listeners: [] };
      this.targets.set(targetId, p);
    }
    return p;
  }

  _loadInto(page, url) {
    const served = this.serve(url) || {};
    const html = served.html || '<html><body></body></html>';
    const finalUrl = served.url || url;
    const dom = new JSDOM(html, { url: finalUrl, runScripts: 'outside-only' });
    // jsdom ما بيحسبش تخطيط — بنحاكي متصفح حقيقي: أي عنصر ظاهر ليه أبعاد
    try {
      dom.window.eval('(function(){Element.prototype.getBoundingClientRect=function(){'
        + 'var cs=window.getComputedStyle(this);'
        + 'var hidden=!cs||cs.display==="none"||cs.visibility==="hidden";'
        + 'return hidden?{width:0,height:0,top:0,left:0,right:0,bottom:0}'
        + ':{width:600,height:20,top:0,left:0,right:600,bottom:20};};})();');
    } catch (_) { /* تجاهل */ }
    page.dom = dom;
    page.url = finalUrl;
    // التقاط ضغطات الروابط (زرار «التالي») وتحويلها لتنقّل حقيقي
    dom.window.document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a || !a.getAttribute('href')) { return; }
      e.preventDefault();
      let next;
      try { next = new URL(a.href, dom.window.location.href).toString(); } catch (_) { return; }
      this._navigate(page, next);
    }, true);
  }

  _navigate(page, url) {
    this._loadInto(page, url);
    this._emit(page, 'Page.loadEventFired', { timestamp: Date.now() / 1000 });
  }

  _emit(page, method, params) {
    for (const s of this.sockets) {
      this._send(s, { method, params, sessionId: page.sessionId });
    }
  }

  _onMessage(socket, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (_) { return; }
    this.calls.push(msg);
    const reply = (result) => this._send(socket, { id: msg.id, result });
    const fail = (message) => this._send(socket, { id: msg.id, error: { code: -32000, message } });
    const t = msg.sessionId ? this.targets.get(msg.sessionId.replace(/^S/, '')) : null;

    try {
      switch (msg.method) {
        case 'Browser.getVersion':
          return reply({ product: 'MockChrome/1.0', protocolVersion: '1.3' });
        case 'Target.createTarget': {
          const id = 'T' + (this.nextTarget++);
          const page = this._page(id);
          this._loadInto(page, msg.params.url || 'about:blank');
          return reply({ targetId: id });
        }
        case 'Target.attachToTarget': {
          const page = this._page(msg.params.targetId);
          return reply({ sessionId: page.sessionId });
        }
        case 'Target.closeTarget':
          this.targets.delete(msg.params.targetId);
          return reply({ success: true });
        case 'Page.enable':
        case 'Runtime.enable':
        case 'Page.bringToFront':
          return reply({});
        case 'Page.navigate': {
          if (!t) { return fail('no session'); }
          this._navigate(t, msg.params.url);
          return reply({ frameId: 'F1', loaderId: 'L1' });
        }
        case 'Runtime.evaluate': {
          if (!t) { return fail('no session'); }
          if (!t.dom) { this._loadInto(t, t.url); }
          const ctx = t.dom.getInternalVMContext();
          let value;
          try {
            value = vm.runInContext(String(msg.params.expression), ctx, { timeout: 5000 });
          } catch (err) {
            return reply({
              result: { type: 'object' },
              exceptionDetails: { text: String(err && err.message), exception: { description: String(err && err.stack) } }
            });
          }
          const type = value === null ? 'object' : typeof value;
          const out = { result: { type } };
          if (type === 'object' && value !== null) {
            try { out.result.value = JSON.parse(JSON.stringify(value)); } catch (_) { out.result.value = {}; }
            out.result.subtype = Array.isArray(value) ? 'array' : 'object';
          } else if (value !== undefined) {
            out.result.value = value;
          }
          return reply(out);
        }
        default:
          return reply({});
      }
    } catch (err) {
      return fail(String(err && err.message));
    }
  }

  async stop() {
    for (const s of Array.from(this.sockets)) { try { s.destroy(); } catch (_) { /* ignore */ } }
    this.sockets.clear();
    if (this.server) { await new Promise((r) => this.server.close(r)); }
  }
}
