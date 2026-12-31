// Verschlüsselte Verbindung zwischen Handy und Terminal-PC über einen Vermittler (MQTT-Broker). Läuft im Browser und in Node.js.
// Der Vermittler sieht nur zufällige Kennungen und verschlüsselte Pakete. Jedes Handy hat einen eigenen Schlüssel.
(() => {
"use strict";
const S = globalThis.crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const rnd = n => globalThis.crypto.getRandomValues(new Uint8Array(n));
const join = (...l) => { const o = new Uint8Array(l.reduce((s, a) => s + a.length, 0)); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return o; };
const u32 = n => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n]), r32 = (a, i) => ((a[i] << 24) | (a[i + 1] << 16) | (a[i + 2] << 8) | a[i + 3]) >>> 0;
const b64 = a => { let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const un64 = t => Uint8Array.from(atob(String(t).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const hex = a => Array.from(a, x => x.toString(16).padStart(2, "0")).join("");

// ---------- Kleiner MQTT-3.1.1-Client über WebSocket, nur QoS 0 ----------
class Mqtt {
  constructor({ url, user, pass, sub, msg, up, why }) { Object.assign(this, { url, user, pass, sub, msg, onup: up, onwhy: why || (() => {}) }); this.on = true; this.ok = false; this.wait = 1000; this.open(); }
  open() {
    if (!this.on) return; this.lastWhy = ""; let w; try { w = this.w = new WebSocket(this.url, "mqtt"); } catch { this.onwhy("adresse"); return this.again(); } w.binaryType = "arraybuffer"; let buf = new Uint8Array(0);
    const to = setTimeout(() => w.close(), 15000);
    w.onopen = () => { const s = t => { const b = enc.encode(t); return join(new Uint8Array([b.length >> 8, b.length]), b); }; w.send(this.pkt(0x10, join(s("MQTT"), new Uint8Array([4, 0xC2, 0, 60]), s("vz" + hex(rnd(8))), s(this.user), s(this.pass)))); };
    w.onmessage = e => {
      buf = join(buf, new Uint8Array(e.data)); this.seen = Date.now();
      for (;;) {
        if (buf.length < 2) return; let n = 0, k = 1, m = 1; for (;;) { if (k >= buf.length) return; const x = buf[k++]; n += (x & 127) * m; m *= 128; if (!(x & 128)) break; if (k > 4) return w.close(); }
        if (n > 2e6) return w.close(); if (buf.length < k + n) return; const t = buf[0], b = buf.subarray(k, k + n); buf = buf.slice(k + n);
        if (t >> 4 === 2) { if (b[1]) { this.lastWhy = b[1] === 4 || b[1] === 5 ? "anmeldung" : "abgelehnt"; return w.close(); } const f = this.sub.map(s => { const x = enc.encode(s); return join(new Uint8Array([x.length >> 8, x.length]), x, new Uint8Array([0])); }); w.send(this.pkt(0x82, join(new Uint8Array([0, 1]), ...f))); }
        else if (t >> 4 === 9) { clearTimeout(to); if (b[2] > 2) { this.lastWhy = "rechte"; return w.close(); } this.ok = true; this.wait = 1000; this.onwhy(""); this.onup(true); }
        else if (t >> 4 === 3) { const l = (b[0] << 8) | b[1]; this.msg(dec.decode(b.subarray(2, 2 + l)), b.slice(2 + l)); }
      }
    };
    w.onerror = () => {}; w.onclose = () => { clearTimeout(to); clearInterval(this.ping); if (this.w !== w) return; const was = this.ok; this.ok = false; if (was) this.onup(false); else this.onwhy(this.lastWhy || "weg"); this.again(); };
    this.seen = Date.now(); clearInterval(this.ping); this.ping = setInterval(() => { if (Date.now() - this.seen > 70000) return w.close(); if (this.ok) w.send(new Uint8Array([0xC0, 0])); }, 25000); this.ping.unref?.();
  }
  again() { if (this.on) { this.t = setTimeout(() => this.open(), this.wait + Math.random() * 500); this.wait = Math.min(this.wait * 2, 60000); } }
  now() { if (this.on && !this.ok && (!this.w || this.w.readyState > 1)) { clearTimeout(this.t); this.wait = 1000; this.open(); } }
  pkt(t, b) { const l = []; let n = b.length; do { let x = n % 128; n = Math.floor(n / 128); if (n) x |= 128; l.push(x); } while (n); return join(new Uint8Array([t, ...l]), b); }
  send(topic, data) { if (!this.ok || this.w.readyState !== 1) return false; const t = enc.encode(topic); this.w.send(this.pkt(0x30, join(new Uint8Array([t.length >> 8, t.length]), t, data))); return true; }
  end() { this.on = false; clearTimeout(this.t); clearInterval(this.ping); try { this.w?.close(); } catch {} }
}

// ---------- Verschlüsselung ----------
async function derive(key, salt, info) { const k = await S.importKey("raw", key, "HKDF", false, ["deriveKey"]); return S.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: enc.encode("vtk-zeit " + info) }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
const iv = n => { const b = new Uint8Array(12); b.set(u32(n), 8); return b; };
const seal = async (k, n, head, d) => new Uint8Array(await S.encrypt({ name: "AES-GCM", iv: iv(n), additionalData: head }, k, d));
const unseal = async (k, n, head, d) => new Uint8Array(await S.decrypt({ name: "AES-GCM", iv: iv(n), additionalData: head }, k, d));
async function pack(d) { if (d.length < 600) return join(new Uint8Array([0]), d); const s = new Blob([d]).stream().pipeThrough(new CompressionStream("gzip")); return join(new Uint8Array([1]), new Uint8Array(await new Response(s).arrayBuffer())); }
async function unpack(d, max) { if (!d[0]) return d.slice(1); const r = new Blob([d.subarray(1)]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), l = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) return join(...l); if ((n += value.length) > max) throw new Error("zu groß"); l.push(value); } }
// Nachricht = JSON-Kopf und beliebige Daten
const build = (o, data) => { const j = enc.encode(JSON.stringify(o)); return join(u32(j.length), j, data || new Uint8Array(0)); };
const parse = m => { const n = r32(m, 0); if (n > m.length - 4) throw new Error("kaputt"); return { o: JSON.parse(dec.decode(m.subarray(4, 4 + n))), data: m.slice(4 + n) }; };
const PART = 48000;
// Teilt eine Nachricht auf und verschlüsselt jedes Stück. Zähler dürfen sich je Schlüssel nie wiederholen.
async function frames(sess, type, id, msg) { const p = await pack(msg), n = Math.max(1, Math.ceil(p.length / PART)), out = []; if (n > 1000) throw new Error("zu groß"); for (let i = 0; i < n; i++) { const c = ++sess.tx; const h = join(new Uint8Array([type]), u32(c)); out.push(join(h, await seal(sess.out, c, h, join(u32(id), new Uint8Array([i >> 8, i, n >> 8, n]), p.subarray(i * PART, (i + 1) * PART))))); } return out; }
class Parts {
  constructor(max) { this.m = new Map(); this.max = max; }
  add(d) { const id = r32(d, 0), i = (d[4] << 8) | d[5], n = (d[6] << 8) | d[7]; if (!n || i >= n || n * PART > this.max * 1.1 + PART) return null; let e = this.m.get(id); if (!e) { if (this.m.size > 7) this.m.delete(this.m.keys().next().value); this.m.set(id, e = { l: [], c: 0, n }); } if (e.n !== n || e.l[i]) return null; e.l[i] = d.slice(8); if (++e.c < n) return null; this.m.delete(id); return { id, d: join(...e.l) }; }
}
const wss = c => `wss://${c.b}${c.p === 443 ? "" : ":" + c.p}/mqtt`;

// ---------- Handy-Seite ----------
class FunkClient {
  constructor(cfg, on = {}) { this.cfg = cfg; this.on = on; this.cid = hex(rnd(8)); this.id = 0; this.wartet = new Map(); this.q = Promise.resolve(); this.m = new Mqtt({ url: cfg.url || wss(cfg), user: cfg.u, pass: cfg.w, sub: [`vz/${cfg.r}/d/${this.cid}`], msg: (t, d) => { this.q = this.q.then(() => this.rx(d)).catch(() => {}); }, up: v => { if (v) { this.mal = 0; this.hallo(); } else this.lose(); }, why: w => on.why?.(w) }); }
  lose() { this.s = this.neu = null; clearTimeout(this.ht); this.on.up?.(false); for (const [, x] of this.wartet) x.no(); this.wartet.clear(); }
  async hallo() {
    if (!this.m.ok) return; this.s = null; clearTimeout(this.ht); this.ht = setTimeout(() => { if (++this.mal > 2) this.on.why?.("pc"); this.hallo(); }, Math.min(6000, 1500 * 2 ** (this.mal || 0))); const k = un64(this.cfg.key), id = un64(this.cfg.id), nA = rnd(16), h = join(new Uint8Array([1]), id, nA); this.neu = { k, nA };
    this.m.send(`vz/${this.cfg.r}/u/${this.cid}`, join(h, await seal(await derive(k, nA, "hallo"), 0, h, enc.encode("{}"))));
  }
  async rx(d) {
    if (d[0] === 3 && this.neu && hex(d.subarray(1, 17)) === hex(this.neu.nA)) { this.fremd = true; clearTimeout(this.ht); this.on.why?.("unbekannt"); return; }
    if (d[0] === 2 && this.neu && hex(d.subarray(1, 17)) === hex(this.neu.nA)) {
      const { k, nA } = this.neu, h = d.slice(0, 33), nB = d.slice(17, 33), z = join(nA, nB), info = JSON.parse(dec.decode(await unseal(await derive(k, z, "antwort"), 0, h, d.slice(33))));
      this.s = { out: await derive(k, z, "hoch"), in: await derive(k, z, "runter"), tx: 0, seen: new Set(), parts: new Parts(3e7) }; this.neu = null; this.mal = 0; this.fremd = false; clearTimeout(this.ht); this.info = info; this.on.why?.(""); this.on.up?.(true, info); return;
    }
    if (d[0] === 0x11 && this.s) { const s = this.s, c = r32(d, 1), p = await unseal(s.in, c, d.slice(0, 5), d.slice(5)); if (s.seen.has(c)) return; s.seen.add(c); const id = r32(p, 0), w = this.wartet.get(id); if (!w) return; w.at = Date.now(); const r = s.parts.add(p); if (r) { this.wartet.delete(id); w.ok(parse(await unpack(r.d, 5e7))); } }
  }
  bereit(ms) { if (this.s) return Promise.resolve(true); this.m.now(); return new Promise(ok => { const t0 = Date.now(), t = setInterval(() => { if (this.s || this.fremd || Date.now() - t0 > ms) { clearInterval(t); ok(!!this.s); } }, 60); }); }
  // Eine Frage an den PC. Kommt nichts zurück, wird genau dasselbe Paket noch einmal geschickt; der PC führt es trotzdem nur einmal aus.
  async frage(o, data) {
    if (!await this.bereit(9000)) throw new Error("weg"); const s = this.s, id = ++this.id, f = await frames(s, 0x10, id, build(o, data)), T = `vz/${this.cfg.r}/u/${this.cid}`;
    return new Promise((ok, no) => {
      const w = { at: Date.now(), ok: v => { clearInterval(t); ok(v); }, no: () => { clearInterval(t); no(new Error("weg")); } }; let n = 0; this.wartet.set(id, w); const send = () => f.forEach(x => this.m.send(T, x)); send();
      const t = setInterval(() => { if (Date.now() - w.at < 5000 + f.length * 400) return; if (++n > 2 || this.s !== s) { this.wartet.delete(id); w.no(); if (this.s === s) this.hallo(); } else { w.at = Date.now(); send(); } }, 500);
    });
  }
  end() { this.m.end(); this.lose(); }
}

// ---------- PC-Seite ----------
class FunkServer {
  // key(id) liefert den Schlüssel zu einer Gerätekennung (oder null), frage(gerät, o, data) beantwortet eine Anfrage
  constructor(cfg, { key, info, frage, why }) { Object.assign(this, { cfg, key, info, frage, up: false, why: "", c: new Map() }); this.m = new Mqtt({ url: cfg.url || wss(cfg), user: cfg.u, pass: cfg.w, sub: [`vz/${cfg.r}/u/+`], msg: (t, d) => { const cid = t.split("/").pop(); if (/^[0-9a-f]{16}$/.test(cid)) this.in(cid, d); }, up: v => { this.up = v; why(); }, why: w => { if (w !== this.why) { this.why = w; why(); } } }); }
  in(cid, d) { let x = this.c.get(cid); if (!x) { if (d[0] !== 1) return; if (this.c.size > 300) this.c.delete(this.c.keys().next().value); x = { l: [], q: Promise.resolve(), n: 0 }; } this.c.delete(cid); this.c.set(cid, x); if (x.n > 1200) return; x.n++; x.q = x.q.then(() => this.rx(cid, x, d)).catch(() => {}).finally(() => { x.n--; }); }
  out(cid, d) { this.m.send(`vz/${this.cfg.r}/d/${cid}`, d); }
  async rx(cid, x, d) {
    if (d[0] === 1 && d.length < 200) {
      const id = b64(d.slice(1, 9)), h = d.slice(0, 25), nA = d.slice(9, 25), k = this.key(id); if (!k) return this.out(cid, join(new Uint8Array([3]), nA));
      await unseal(await derive(k, nA, "hallo"), 0, h, d.slice(25)); const nB = rnd(16), z = join(nA, nB), hh = join(new Uint8Array([2]), nA, nB);
      x.l.unshift({ dev: id, in: await derive(k, z, "hoch"), out: await derive(k, z, "runter"), tx: 0, parts: new Parts(2.2e7), done: new Map(), max: 0 }); x.l.length = Math.min(x.l.length, 2);   // die alte Sitzung gilt weiter, bis sie verdrängt wird: ein abgespieltes Hallo stört nicht
      return this.out(cid, join(hh, await seal(await derive(k, z, "antwort"), 0, hh, enc.encode(JSON.stringify(this.info())))));
    }
    if (d[0] !== 0x10) return; const c = r32(d, 1);
    for (const s of x.l) {
      let p; try { p = await unseal(s.in, c, d.slice(0, 5), d.slice(5)); } catch { continue; }
      const id = r32(p, 0);                // ob das Gerät noch darf, prüft frage(): ein abgemeldetes Handy bekommt so eine klare Antwort
      if (s.done.has(id)) { const f = s.done.get(id); if (f) f.forEach(y => this.out(cid, y)); return; }       // Wiederholung: dieselbe Antwort, nicht noch einmal ausführen
      if (id <= s.max - 60) return; const r = s.parts.add(p); if (!r) return; s.max = Math.max(s.max, id); s.done.set(id, null); for (const y of s.done.keys()) if (y <= s.max - 60) s.done.delete(y);
      (async () => { let a; try { const q = parse(await unpack(r.d, 2.2e7)); a = await this.frage(s.dev, q.o, q.data); } catch { a = { o: { s: 500, j: { error: "Auf dem Server ist ein Fehler aufgetreten." } } }; } const f = await frames(s, 0x11, id, build(a.o, a.data)); if (s.done.has(id)) s.done.set(id, f.length < 5 ? f : null); for (const y of f) this.out(cid, y); if (f.length >= 5) s.done.delete(id); })().catch(() => {});
      return;
    }
  }
  end() { this.m.end(); this.up = false; }
}
const api = { FunkClient, FunkServer, rnd, b64, un64, hex, Mqtt };
if (typeof module !== "undefined" && module.exports) module.exports = api; else globalThis.Funk = api;
})();
