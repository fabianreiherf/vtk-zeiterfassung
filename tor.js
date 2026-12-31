// Verbindung zur Tor-Blackbox im selben WLAN. Gegenstück zu pclink.h in der Blackbox-Firmware (ab 16.0).
// Der PC meldet sich bei der Blackbox an, beide weisen sich mit dem gemeinsamen Schlüssel aus, danach ist alles verschlüsselt.
"use strict";
const net = require("node:net"), os = require("node:os"), crypto = require("node:crypto"), { EventEmitter } = require("node:events");
const PORT = Number(process.env.VTK_TOR_PORT) || 8765, hmac = (k, ...p) => crypto.createHmac("sha256", k).update(Buffer.concat(p.map(x => Buffer.from(x)))).digest();
const cleanKey = k => String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const okKey = k => /^[A-HJ-NP-Z2-9]{20}$/.test(k);

class Tor extends EventEmitter {
  constructor() { super(); this.key = ""; this.host = ""; this.up = false; this.st = null; this.why = ""; this.stopT = null; this.run = 0; }
  start(key, host) { this.stop(); this.key = key; this.host = host || ""; if (okKey(key)) { this.want = true; this.loop(++this.run); } }
  stop() { this.want = false; this.run++; this.sock?.destroy(); this.sock = null; this.setUp(false); }
  setUp(v) { if (v !== this.up) { this.up = v; if (!v) this.st = null; this.emit("up", v); } }
  async loop(run) {
    let miss = 0;
    while (this.want && run === this.run) {
      let ok = false; if (this.host) ok = await this.link(this.host, run);
      if (!this.want || run !== this.run) return;
      if (ok) { miss = 0; await wait(1000); continue; }           // war verbunden: gleich wieder versuchen
      if (!this.host || ++miss >= 3) {                              // Adresse unbekannt oder geändert: im eigenen Netz suchen
        miss = 0; const h = await this.search(run); if (h && run === this.run) { this.host = h; this.emit("host", h); continue; }
        if (!this.why || this.why === "weg") this.why = "nicht gefunden"; this.emit("info");
      }
      await wait(this.host ? 5000 : 20000);
    }
  }
  // Alle Adressen des eigenen Netzes kurz ansprechen; nur wer sich als Blackbox meldet und den Schlüssel kennt, zählt
  async search(run) {
    const list = new Set(process.env.VTK_TOR_SUCHE ? process.env.VTK_TOR_SUCHE.split(",") : []);
    if (!list.size) for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === "IPv4" && !a.internal && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)) { const b = a.address.split(".").slice(0, 3).join("."); for (let i = 1; i < 255; i++) if (`${b}.${i}` !== a.address) list.add(`${b}.${i}`); }
    const all = [...list], found = []; let i = 0;
    await Promise.all(Array.from({ length: 48 }, async () => { while (i < all.length && run === this.run) { const h = all[i++]; if (await hail(h)) found.push(h); } }));
    for (const h of found) if (await this.shake(h).then(x => { x.s.destroy(); return true; }, () => false)) return h;
    return "";
  }
  shake(host) {                                                    // Anmeldung; liefert Socket und Schlüssel
    return new Promise((ok, no) => {
      const s = net.connect({ host, port: PORT }); let buf = "", nP = crypto.randomBytes(16), nB; s.setNoDelay(true);
      const bad = w => { clearTimeout(t); s.destroy(); no(new Error(w)); }, t = setTimeout(() => bad("weg"), 6000);
      s.on("error", () => bad("weg")); s.on("close", () => bad(nB ? "schluessel" : "weg"));
      const on = d => {
        buf += d.toString("latin1"); if (buf.length > 4096) return bad("weg"); let e;
        while ((e = buf.indexOf("\n")) >= 0) {
          const l = buf.slice(0, e).trim(); buf = buf.slice(e + 1);
          if (!nB) { const m = /^VTK1 ([0-9a-f]{32})$/.exec(l); if (!m) return bad("weg"); nB = Buffer.from(m[1], "hex"); s.write(`H ${nP.toString("hex")} ${hmac(this.key, "pc", nB, nP).toString("hex")}\n`); }
          else { const m = /^OK ([0-9a-f]{64})$/.exec(l); if (!m || !crypto.timingSafeEqual(Buffer.from(m[1], "hex"), hmac(this.key, "box", nP, nB))) return bad("schluessel"); clearTimeout(t); s.removeAllListeners(); s.on("error", () => {}); return ok({ s, rest: buf, tx: hmac(this.key, "c2b", nB, nP), rx: hmac(this.key, "b2c", nB, nP) }); }
        }
      }; s.on("data", on);
    });
  }
  async link(host, run) {
    let x; try { x = await this.shake(host); } catch (e) { this.why = e.message; this.emit("info"); return false; }
    if (run !== this.run) { x.s.destroy(); return false; }
    const s = x.s; let buf = x.rest, crx = 0n, ctx = 0n, last = Date.now(); this.sock = s; this.why = "";
    const iv = n => { const b = Buffer.alloc(12); b.writeBigUInt64BE(n, 4); return b; };
    this.tx = o => { const p = Buffer.from(JSON.stringify(o)); if (p.length > 700) return false; const c = crypto.createCipheriv("aes-256-gcm", x.tx, iv(ctx++)), e = Buffer.concat([c.update(p), c.final(), c.getAuthTag()]); s.write(`F ${e.toString("base64")}\n`); return true; };
    const hi = setInterval(() => { if (Date.now() - last > 12000) s.destroy(); else this.hi(); }, 3000);
    const feed = () => {
      let e; while ((e = buf.indexOf("\n")) >= 0) {
        const l = buf.slice(0, e).trim(); buf = buf.slice(e + 1); let o;
        try { if (!l.startsWith("F ")) throw 0; const b = Buffer.from(l.slice(2), "base64"), d = crypto.createDecipheriv("aes-256-gcm", x.rx, iv(crx++)); d.setAuthTag(b.subarray(-16)); o = JSON.parse(Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString("utf8")); } catch (y) { return s.destroy(); }
        last = Date.now(); try { this.emit("msg", o); } catch (y) { console.error("Torsteuerung: " + y.message); }
      }
      if (buf.length > 8192) s.destroy();
    };
    this.setUp(true); this.tx({ op: "persons" });
    return new Promise(ok => { s.on("data", d => { buf += d.toString("latin1"); feed(); }); s.on("close", () => { clearInterval(hi); this.tx = null; if (this.sock === s) this.sock = null; this.why = "weg"; if (run === this.run) this.setUp(false); ok(true); }); feed(); });
  }
  hi() { if (this.up && this.tx) this.tx({ op: "hi", term: !!this.bildschirm?.() }); }   // Lebenszeichen: ist der Terminal-Bildschirm offen? Wenn nicht, springt das Display der Blackbox ein
  send(o) { return !!(this.up && this.tx && this.tx(o)); }
}
const wait = t => new Promise(ok => setTimeout(ok, t).unref());
const hail = host => new Promise(ok => { const s = net.connect({ host, port: PORT }); let b = ""; const end = v => { clearTimeout(t); s.destroy(); ok(v); }, t = setTimeout(() => end(false), 900); s.on("error", () => end(false)); s.on("close", () => end(false)); s.on("data", d => { b += d.toString("latin1"); if (b.startsWith("VTK1 ")) end(true); else if (b.length > 5) end(false); }); });
module.exports = { Tor, cleanKey, okKey };
