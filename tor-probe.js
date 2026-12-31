// Probebetrieb: nachgestellte Torsteuerung zum Ansehen am Terminal. Kein Netzwerk, kein Kontakt zu einer echten Blackbox.
// Gleiche Schnittstelle wie Tor in tor.js, damit Server und Terminal genau denselben Weg benutzen.
const { EventEmitter } = require("node:events");
const MOVE = 12000, AUTH = 120000, AFTER = 15000, MASTER = "1234";
class Probe extends EventEmitter {
  constructor() { super(); this.up = false; this.why = ""; this.reset(); }
  reset() { Object.assign(this, { door: "locked", gate: "closed", mv: 0, mvEnd: 0, hs: null, authEnd: 0, helloEnd: 0, sc: 0, off: 0 }); this.hid = (this.hid || Date.now() % 1e9) + 1; }
  start() { this.stop(); this.reset(); this.setUp(true); this.t = setInterval(() => this.tick(), 1000); this.t.unref(); this.st(); }
  stop() { clearInterval(this.t); this.setUp(false); }
  setUp(v) { if (v !== this.up) { this.up = v; this.emit("up", v); } }
  st() { const t = Date.now(), h = this.hs; if (this.up) this.emit("msg", { t: "st", door: this.door, gate: this.mv ? "between" : this.gate, mv: this.mv, sc: this.sc, ml: MASTER.length, ...(h && { hs: true, name: h.name, emp: h.emp, hid: this.hid, dd: h.dd, auth: Math.max(0, Math.ceil((this.authEnd - t) / 1000)) }) }); }
  ev(k, title, text = "") { this.emit("msg", { t: "ev", k, title, text }); }
  move(d) { this.mv = d; this.mvEnd = Date.now() + MOVE; this.helloEnd = 0; }
  tick() {
    const t = Date.now();
    if (this.off) { if (t < this.off) return; this.off = 0; this.setUp(true); }
    if (this.mv && t >= this.mvEnd) { this.gate = this.mv === 1 ? "open" : "closed"; this.mv = 0; if (this.gate === "closed" && this.hs) this.helloEnd = t + AFTER; }
    if (this.hs && this.helloEnd && t >= this.helloEnd) this.hs = null;
    if (this.sc && !--this.sc) this.door === "locked" ? this.move(2) : this.ev("warn", "Zeitplan: Tor bleibt offen", "Die Tür ist nicht verriegelt");
    this.st();
  }
  send(o) { if (!this.up) return false; setTimeout(() => this.up && this.run(o), 120); return true; }   // wie echt: die Antwort kommt etwas später
  run(o) {
    if (o.op === "gate") { if (this.door !== "locked") this.ev("warn", "Erst die Tür verriegeln", "Dann lässt sich das Tor bedienen"); else this.move(o.dir === "open" ? 1 : 2); }
    else if (o.op === "door") { if (this.hs && this.authEnd > Date.now()) { this.door = "unlocked"; this.hs.dd = true; this.authEnd = 0; } else this.ev("err", "Keine Berechtigung"); }
    else if (o.op === "pin") { const ok = o.pin === MASTER; if (ok) this.door = "unlocked"; this.emit("msg", { t: "pin", ok, msg: ok ? "" : "Falscher Code" }); }
    else if (o.op === "app") {
      let msg = ""; if (o.act === "door") this.door = "unlocked"; else if (o.act === "stop") { this.mv = 0; this.gate = "between"; } else if (this.door !== "locked") msg = "Erst muss die Tür zum Lager verriegelt sein."; else this.move(o.act === "open" ? 1 : 2);
      this.emit("msg", { t: "app", id: o.id, ok: !msg, msg });
    }
    else if (o.op === "skip") this.sc = 0;
    this.st();
  }
  sim(was, p) {                                   // Knöpfe "Zum Ausprobieren" am Terminal
    if (!this.up) return;
    if (was === "hallo") { this.hid++; this.hs = { name: p.name, emp: p.id, dd: false }; this.authEnd = Date.now() + AUTH; this.door = "locked"; this.move(1); }
    else if (was === "lock") this.door = "locked"; else if (was === "sched") this.sc = 60;
    else if (was === "aus") { this.off = Date.now() + 10000; this.hs = null; return this.setUp(false); }
    this.st();
  }
}
module.exports = { Probe };
