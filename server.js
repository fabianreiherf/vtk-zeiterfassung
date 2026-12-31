// VTK-Zeiterfassung: Server für den Terminal-PC. Braucht nur Node.js, keine weiteren Pakete.
// Zwei Eingänge:  LOKAL (nur dieser PC, 127.0.0.1): Terminal und Verwaltung
//                 NETZ  (WLAN bzw. später Tunnel):   Handy-App und Verwaltung
"use strict";
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const R = require("./regeln.js"), { Tor, cleanKey, okKey } = require("./tor.js"), { Probe } = require("./tor-probe.js"), Funk = require("./funk.js"), { Readable, Writable } = require("node:stream");
const PROG = __dirname, ROOT = process.env.VTK_ORDNER || path.dirname(PROG), DATA = path.join(ROOT, "daten"), FILES = path.join(DATA, "dateien"), BACK = path.join(DATA, "sicherung");
for (const d of [DATA, FILES, BACK]) fs.mkdirSync(d, { recursive: true });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (x) { if (x.code === "ENOENT") return d; throw x; } };
function writeSafe(f, o) {                    // erst daneben schreiben, dann tauschen: kein halber Stand bei Stromausfall
  const t = f + ".neu", h = fs.openSync(t, "w"); try { fs.writeSync(h, JSON.stringify(o)); fs.fsyncSync(h); } finally { fs.closeSync(h); } fs.renameSync(t, f);
}
const CFG = { portNetz: 8080, portLokal: 8081, netz: true, sicherungsOrdner: "", ...readJson(path.join(DATA, "einstellungen.json"), {}) };
const F_STATE = path.join(DATA, "daten.json"), F_ACC = path.join(DATA, "konten.json");
let S, K, ver = 1; const START = crypto.randomBytes(4).toString("hex");
function loadOr(f, fresh, check) {
  try { const o = readJson(f, null); if (!o) return fresh; if (!check(o)) throw new Error("unvollständig"); return o; }
  catch (x) {                                  // beschädigt: nie überschreiben, sondern beiseitelegen und letzte Sicherung nehmen
    console.error(`${path.basename(f)} ist beschädigt: ${x.message}`); fs.renameSync(f, `${f}.defekt-${Date.now()}`);
    for (const d of fs.readdirSync(BACK).sort().reverse()) try { const o = readJson(path.join(BACK, d, path.basename(f)), null); if (o && check(o)) { console.error("Sicherung geladen: " + d); return o; } } catch (y) {}
    throw new Error("Keine brauchbare Sicherung gefunden. Bitte den Ordner daten prüfen.");
  }
}
S = loadOr(F_STATE, { tpl: [...R.STANDARD], employees: [], projects: [], entries: [], log: [] }, o => Array.isArray(o.employees) && Array.isArray(o.projects) && Array.isArray(o.entries));
K = loadOr(F_ACC, { admin: null, pins: {}, sessions: [] }, o => o.pins && Array.isArray(o.sessions));
const saveK = () => writeSafe(F_ACC, K);

// ---------- Sicherung: ein Ordner je Tag (stündlich aufgefrischt), 30 Tage ----------
let lastBackup = fs.readdirSync(BACK).sort().pop() || "", backAt = 0;
function backup() {
  const d = R.dayKey(Date.now()); if (!fs.existsSync(F_STATE)) return;
  try {
    if (lastBackup !== d || Date.now() - backAt > 3500e3) {
      const z = path.join(BACK, d); fs.mkdirSync(z, { recursive: true }); for (const f of [F_STATE, F_ACC]) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(z, path.basename(f))); lastBackup = d; backAt = Date.now();
      for (const o of fs.readdirSync(BACK).sort().slice(0, -30)) fs.rmSync(path.join(BACK, o), { recursive: true, force: true });
      if (CFG.sicherungsOrdner && fs.existsSync(CFG.sicherungsOrdner)) fs.cpSync(DATA, path.join(CFG.sicherungsOrdner, "VTK-Zeiterfassung"), { recursive: true, filter: q => !q.endsWith(".log") });
    }
  } catch (x) { console.error("Sicherung fehlgeschlagen: " + x.message); }
}
backup(); setInterval(backup, 3600e3).unref();

// ---------- Anmeldung ----------
const sha = t => crypto.createHash("sha256").update(t).digest("hex"), rnd = n => crypto.randomBytes(n).toString("base64url");
const hashPw = p => { const s = crypto.randomBytes(16); return s.toString("hex") + ":" + crypto.scryptSync(p, s, 32).toString("hex"); };
const okPw = (p, h) => { if (!h) return false; const [s, x] = h.split(":"); return crypto.timingSafeEqual(crypto.scryptSync(p, Buffer.from(s, "hex"), 32), Buffer.from(x, "hex")); };
const fails = new Map();                       // Fehlversuche: ab 5 wird gesperrt, jedes Mal doppelt so lange, höchstens 15 Minuten
const lockedFor = k => { const f = fails.get(k); return f && f.till > Date.now() ? Math.ceil((f.till - Date.now()) / 1000) : 0; };
const failed = k => { const f = fails.get(k) || { n: 0, till: 0 }; f.n++; if (f.n >= 5) f.till = Date.now() + Math.min(900, 30 * 2 ** (f.n - 5)) * 1000; fails.set(k, f); };
const lockMsg = s => ({ error: `Zu viele Versuche. Bitte ${s > 90 ? Math.ceil(s / 60) + " Minuten" : s + " Sekunden"} warten.` });
const pairs = new Map(), term = new Map(), ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // Verbindungscodes und Terminal-Sitzungen, nur im Arbeitsspeicher
let pairTry = { t: 0, n: 0 };
const cookies = q => Object.fromEntries((q.headers.cookie || "").split(/; */).map(c => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)]; }));
const DAY = 864e5;
function session(role, id) { const t = rnd(32); K.sessions = K.sessions.filter(x => x.until > Date.now()); K.sessions.push({ h: sha(t), role, id, until: Date.now() + (role === "admin" ? 30 : 400) * DAY }); saveK(); return t; }
function setCookie(q, a, name, val, days) { if (q.fern) return; a.setHeader("Set-Cookie", `${name}=${val}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${days * 86400}${q.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""}`); }
const findS = (q, name, role) => { const t = cookies(q)[name]; if (!t) return null; const h = sha(t); return K.sessions.find(x => x.h === h && x.role === role && x.until > Date.now()) || null; };
// Wer fragt an? Ansicht "terminal" gibt es nur am lokalen Eingang
function whoIs(q, local, view, token) {
  if (q.fern) {                              // Handy über den Vermittler: jedes Gerät hat eine feste Rolle
    const g = q.fern; if (view === "app" && g.role === "emp") return R.emp(S, g.emp)?.active ? { role: "emp", id: g.emp, app: true } : null;
    return view === "admin" && g.role === "admin" && g.bis > Date.now() ? { role: "admin" } : null;
  }
  if (view === "admin" && token) {         // Verwaltung am Terminal: persönliche Sitzung einer Person mit Admin-Recht, nur direkt am PC
    const t = local && term.get(token), e = t && t.adm && t.till > Date.now() && R.emp(S, t.id); if (!e?.active || !e.adm) return null; t.till = Date.now() + 10 * 60000; return { role: "admin", name: e.name };
  }
  if (view === "admin") return findS(q, "vtk_admin", "admin") ? { role: "admin" } : null;
  if (view === "app") { const s = findS(q, "vtk_handy", "emp"), e = s && R.emp(S, s.id); return e?.active ? { role: "emp", id: e.id, app: true } : null; }
  if (view === "terminal" && local) { const t = token && term.get(token); if (t && t.till > Date.now() && R.emp(S, t.id)?.active) { t.till = Date.now() + 10 * 60000; return { role: "emp", id: t.id }; } return { role: "terminal" }; }
  return null;
}
// Jeder bekommt nur, was er sehen darf
function viewState(w) {
  if (w.role === "admin") return { tpl: S.tpl, projects: S.projects, entries: S.entries, torNeu: S.torNeu || [], employees: S.employees.map(e => ({ ...e, pin: !!K.pins[e.id], phones: K.sessions.filter(x => x.role === "emp" && x.id === e.id && x.until > Date.now()).length + (K.handys || []).filter(g => g.emp === e.id).length })) };
  if (w.role === "terminal") return { projects: [], entries: [], employees: S.employees.filter(e => e.active).map(names) };
  const mine = R.of(S, w.id), used = new Set(mine.map(e => e.proj)), vis = new Set(R.openFor(S, w.id).map(p => p.id)), ich = R.emp(S, w.id);
  return {
    ...(w.app && (ich.darfTor || ich.darfTuer) && torOn() && { tor: { tor: !!ich.darfTor, tuer: !!ich.darfTuer, up: !!(tor.up && T), ...(tor.up && T && { door: T.door, gate: T.mv === 1 ? "opening" : T.mv === 2 ? "closing" : T.gate }), probe: probeOn() } }),
    entries: mine, employees: [{ ...names(ich), ...(ich.projs && { projs: ich.projs }), ...(ich.adm && { adm: true }) }],
    projects: S.projects.filter(p => vis.has(p.id) || used.has(p.id)).map(p => vis.has(p.id) ? { ...p, tasks: p.tasks.map(t => ({ ...t, st: R.taskState(S, p, t) })) } : { id: p.id, name: p.name, type: p.type, status: p.status, tasks: p.tasks.map(t => ({ id: t.id, name: t.name })), files: [], chat: [] }),
  };
}
const names = e => ({ id: e.id, name: e.name, active: e.active });

// ---------- Updates über GitHub ----------
const UP = process.env.VTK_UPDATE_URL || "https://raw.githubusercontent.com/fabianreiherf/vtk-zeiterfassung/main/", NEU = path.join(ROOT, "programm-neu");
let neu = "", updating = false; const num = v => String(v).split(".").map(Number), newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const load = async f => { const r = await fetch(UP + f, { cache: "no-store", signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
async function checkUpdate() { const m = JSON.parse(await load("version.json")); const v = String(m.version); if ((newer(v, R.VERSION) ? v : "") !== neu) { neu = newer(v, R.VERSION) ? v : ""; ver++; } return m; }
async function fetchUpdate() {
  const m = await checkUpdate(); if (!neu) throw new Error("Es gibt keine neuere Version.");
  fs.rmSync(NEU, { recursive: true, force: true });
  for (const [f, h] of Object.entries(m.files)) {
    if (!/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(f)) throw new Error("Unerlaubter Dateiname im Update.");
    const b = await load(f); if (crypto.createHash("sha256").update(b).digest("hex") !== h) throw new Error("Das Update ist gerade unvollständig. Bitte in 10 Minuten noch einmal versuchen.");
    const z = path.join(NEU, f); fs.mkdirSync(path.dirname(z), { recursive: true }); fs.writeFileSync(z, b);
  }
  if (!fs.existsSync(path.join(NEU, "server.js"))) throw new Error("Das Update ist unvollständig.");
}
if (!process.env.VTK_KEIN_UPDATE) { setTimeout(() => checkUpdate().catch(() => {}), 20000).unref(); setInterval(() => checkUpdate().catch(() => {}), 6 * 3600e3).unref(); }

// ---------- Torsteuerung (Blackbox im selben WLAN), nur wenn in der Verwaltung ein Schlüssel eingetragen ist ----------
const echt = new Tor(), probe = new Probe(); let tor = echt; const streams = new Set(), ASK = 60000; let T = null, hid = null, fresh = true, ask = null, plist = [], pinWait = null;
const probeOn = () => !!K.tor?.probe, torOn = () => !!K.tor?.key || probeOn();
const personOf = o => o.emp && probeOn() ? S.employees.find(e => e.id === o.emp && e.active) : o.pid && S.employees.find(e => e.tor === o.pid && e.active);
const bild = () => ["a", "b", "c"].includes(K.bild) ? K.bild : "a";   // Aufteilung am Terminal, wählbar in der Verwaltung
function torStart() { echt.stop(); probe.stop(); ask = T = lastList = null; tor = probeOn() ? probe : echt; if (torOn()) tor.start(K.tor.key, K.tor.host); ver++; push({ bild: bild(), tor: torView() }); }
function torView() {
  if (!torOn()) return { on: false }; if (!tor.up || !T) return { on: true, up: false, probe: probeOn() };
  const s = T, z = ask && ask.hid === s.hid && ask.till > Date.now() && R.emp(S, ask.emp)?.active, hallo = s.hs && { hid: s.hid, name: String(s.name || ""), gr: String(s.gr || ""), dd: !!s.dd, gf: !!s.gf, auth: s.auth || 0, zeit: !!z, spaet: !z && !!personOf(s) };
  return { on: true, up: true, probe: probeOn(), door: s.door, gate: s.gate, mv: s.mv || 0, sc: s.sc || 0, ml: s.ml || 4, hallo: hallo || null };
}
const push = o => { const d = `data: ${JSON.stringify(o)}\n\n`; for (const a of streams) a.write(d); };
echt.bildschirm = () => streams.size > 0;
for (const x of [echt, probe]) x.on("up", v => { if (x !== tor) return; T = null; fresh = listNeu = true; ver++; console.log(v ? "Torsteuerung verbunden" : "Torsteuerung getrennt"); if (!v) push({ bild: bild(), tor: torView() }); });
echt.on("info", () => ver++); echt.on("host", h => { if (K.tor?.key) { K.tor.host = h; saveK(); } });
for (const x of [echt, probe]) x.on("msg", o => {
  if (x !== tor) return;
  if (o.t === "st") {
    if (o.hs && o.hid !== hid) { hid = o.hid; const e = !fresh && personOf(o); ask = e ? { hid, emp: e.id, till: Date.now() + ASK } : null; }   // nach einem Verbindungsaufbau ist unklar, wie alt die Begrüßung ist
    const w0 = T && [T.door, T.gate, T.mv].join(), w1 = [o.door, o.gate, o.mv].join(); fresh = false; T = o; if (w0 !== w1) ver++; push({ bild: bild(), tor: torView() });
  } else if (o.t === "ev") push({ ev: { k: String(o.k), title: String(o.title), text: String(o.text || "") } });
  else if (o.t === "app") { appWait.get(o.id)?.(o); appWait.delete(o.id); }
  else if (o.t === "pin") { pinWait?.(o); pinWait = null; }
  else if (o.t === "p") { if (o.i === 0) plist = []; plist.push(o); }
  else if (o.t === "pe") { if (plist.length === o.c || !o.c) { if (!o.c) plist = []; torSync(); } }
  else if (o.t === "zq") tor.send({ op: "zr", id: o.id, ...torFrage(o.q || {}) });
});
const appWait = new Map(), appZeit = new Map();   // Tor und Tür aus der Handy-App: wartende Antworten, letzter Befehl je Person
let lastList = null, lastNeu = false, listNeu = true;
const torOffen = c => c.employees.some(e => e.torWeg);
function torSync(l = plist, neu = listNeu) { lastList = l; lastNeu = neu; listNeu = false; const c = structuredClone(S); R.runOp(c, "torSync", { list: l, neu }, { role: "admin" }); if (JSON.stringify(c) !== JSON.stringify(S)) commit("torSync", { list: l, neu }, { role: "admin" }); }
// Fragen der Torcode-App, weitergereicht von der Blackbox. Antworten müssen klein bleiben (700 Zeichen)
function torFrage(q) {
  const e = S.employees.find(e => e.tor === Number(q.pid)), adm = { role: "admin" };
  if (q.op === "projekte") { const l = S.projects.filter(p => p.status === "open"), d = { p: [], alle: !e?.projs, da: !!e, pin: !!(e && K.pins[e.id]), adm: !!e?.adm }; let i = Math.max(0, Number(q.ab) || 0); for (; i < l.length; i++) { d.p.push([l[i].id, l[i].name.slice(0, 40), e?.projs?.includes(l[i].id) ? 1 : 0]); if (Buffer.byteLength(JSON.stringify(d)) > 520) { d.p.pop(); break; } } if (i < l.length) d.mehr = i; return { d }; }
  if (q.op === "setzen") {
    if (q.code && !/^\d{4}$/.test(q.code)) return { err: "Der Stempelcode muss aus 4 Ziffern bestehen." };
    const r = commit("torTake", { id: q.pid, n: q.n, projs: q.alle ? null : q.projs || [] }, adm); if (r.error) return { err: r.error };
    if (typeof q.adm === "boolean") commit("empAdm", { id: r.id, adm: q.adm }, adm);
    if (q.code) { K.pins[r.id] = hashPw(String(q.code)); saveK(); } ver++; tor.send({ op: "persons" }); return { d: { ok: true } };
  }
  return { err: "Unbekannte Frage" };
}

// ---------- Schnittstelle ----------
const MIME = { ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" };
const send = (a, code, o) => { const b = JSON.stringify(o); a.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); a.end(b); };
const body = (q, max = 65536) => new Promise((ok, no) => { let n = 0; const c = []; q.on("data", d => { n += d.length; if (n > max) { no(Object.assign(new Error("zu groß"), { http: 413 })); q.destroy(); } else c.push(d); }); q.on("end", () => { try { const o = JSON.parse(Buffer.concat(c)); if (!o || typeof o !== "object") throw 0; ok(o); } catch (x) { no(Object.assign(new Error("Ungültige Anfrage"), { http: 400 })); } }); q.on("error", no); });
function commit(name, args, who) {             // Aktion auf einer Kopie ausführen, erst nach dem Speichern übernehmen
  const c = structuredClone(S), r = R.runOp(c, name, args, who); if (r.error) return r;
  writeSafe(F_STATE, c); S = c; ver++; backup(); if (name !== "torSync" && lastList && tor.up && torOffen(c)) setImmediate(torSync, lastList, lastNeu); (r.files || []).forEach(f => /^\w+$/.test(f) && fs.rm(path.join(FILES, f), { force: true }, () => {})); return r;
}
const dropPhones = id => { if (K.handys) K.handys = K.handys.filter(g => g.emp !== id); K.sessions = K.sessions.filter(x => !(x.role === "emp" && x.id === id)); for (const [t, x] of term) if (x.id === id) term.delete(t); };
async function handle(q, a, u, local) {
  const p = u.pathname.slice(5), view = q.headers["x-ansicht"] || u.searchParams.get("ansicht"), w = whoIs(q, local, view, q.headers["x-sitzung"] || u.searchParams.get("t")), adm = w?.role === "admin";
  if (q.method === "GET") {
    if (p === "stand") {
      if (!w) return send(a, 401, { error: view === "terminal" ? "Das Terminal läuft nur direkt am Server-PC." : "Bitte anmelden.", einrichten: !K.admin, lokal: local });
      const v = [START, ver, w.role, w.id || ""].join("-"); if (u.searchParams.get("v") === v) return send(a, 200, { gleich: true });
      return send(a, 200, { v, now: Date.now(), me: w.id || null, s: viewState(w), info: adm ? { version: R.VERSION, neu, sicherung: lastBackup && lastBackup.split("-").reverse().join("."), lokal: local, bild: bild(), tor: { on: torOn(), probe: probeOn(), up: tor.up, why: tor.why }, fern: { on: !!K.fern, up: !!fern?.up, why: fern?.why || "", b: K.fern?.b || "", verw: (K.handys || []).filter(g => g.role === "admin").length, hier: !!q.fern } } : {} });
    }
    if (p === "strom" && local) {            // laufende Meldungen der Torsteuerung an das Terminal
      a.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" }); a.write(`data: ${JSON.stringify({ bild: bild(), tor: torView() })}\n\n`); streams.add(a); echt.hi(); const t = setInterval(() => a.write(": da\n\n"), 15000); q.on("close", () => { clearInterval(t); streams.delete(a); echt.hi(); }); return;
    }
    if (p.startsWith("datei/")) {
      const id = p.slice(6), P = w && w.role !== "terminal" && (adm ? S.projects : R.openFor(S, w.id)).find(x => x.files.some(f => f.id === id)), f = P?.files.find(f => f.id === id), z = path.join(FILES, f ? f.id : "-"); if (!f || !/^\w+$/.test(id) || !fs.existsSync(z)) return send(a, 404, { error: "Die Datei gibt es nicht." });
      const inline = Object.values(MIME).includes(f.mime);
      a.writeHead(200, { "Content-Type": inline ? f.mime : "application/octet-stream", "Content-Length": fs.statSync(z).size, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16))}`, "Cache-Control": "private, no-store", "Content-Security-Policy": "frame-ancestors 'self'" });
      return fs.createReadStream(z).on("error", () => a.destroy()).pipe(a);
    }
    return send(a, 404, { error: "Unbekannt" });
  }
  if (q.method !== "POST" || q.headers["x-vtk"] !== "1") return send(a, 405, { error: "Nicht erlaubt" });
  if (p === "datei") {
    if (!adm) return send(a, 403, { error: "Nur für den Admin." }); if (!R.proj(S, u.searchParams.get("p"))) return send(a, 404, { error: "Dieses Projekt gibt es nicht mehr." });
    const id = R.uid(), z = path.join(FILES, id), t = z + ".neu", name = u.searchParams.get("name") || "Datei"; let n = 0;
    try { await new Promise((ok, no) => { const o = fs.createWriteStream(t); q.on("data", d => { n += d.length; if (n > 20e6 + 1) no(Object.assign(new Error("Die Datei ist größer als 20 MB."), { http: 413 })); }); q.on("aborted", () => no(new Error("abgebrochen"))); q.on("error", no); o.on("error", no); o.on("finish", ok); q.pipe(o); }); fs.renameSync(t, z); }
    catch (x) { fs.rm(t, { force: true }, () => {}); throw x; }
    const r = commit("fileAdd", { p: u.searchParams.get("p"), id, name, mime: MIME[path.extname(name).toLowerCase()] || "application/octet-stream" }, w); if (r.error) fs.rm(z, { force: true }, () => {}); return send(a, 200, r);
  }
  const b = await body(q);
  if (p === "aktion") {
    if (!w || w.role === "terminal") return send(a, 401, { error: "Bitte neu anmelden." });
    const n = String(b.name), args = b.args && typeof b.args === "object" ? b.args : {}; if (n === "fileAdd") return send(a, 403, { error: "Nicht erlaubt" });
    const r = commit(n, args, w);
    if (n === "empSave" && !r.error) { if (args.code) K.pins[r.id] = hashPw(String(args.code)); if (args.active !== true) dropPhones(r.id); if (args.code || args.active !== true) { saveK(); ver++; } }
    return send(a, 200, r);
  }
  if (p === "terminal/anmelden" && local) {
    let e; if (b.tor != null) { e = ask && ask.hid === b.tor && T?.hs && T.hid === b.tor && ask.till > Date.now() && R.emp(S, ask.emp); if (!e?.active) return send(a, 200, { error: "Bitte neu anmelden." }); ask = null; }
    else if (b.chip) { const c = String(b.chip); e = S.employees.find(x => x.chip && x.chip === c);
      if (!e && /^\d{4,10}$/.test(c)) { const n = Number(c) % 0x1000000, l = S.employees.filter(x => x.tch?.some(t => t % 0x1000000 === n)); if (l.length === 1) e = l[0]; }   // Chips aus der Torsteuerung: Leser melden dieselbe Nummer unterschiedlich lang, die unteren 24 Bit sind gleich
      if (!e) return send(a, 200, { error: "Dieser Chip ist nicht bekannt." }); if (!e.active) return send(a, 200, { id: null, name: e.name }); }
    else { e = R.emp(S, String(b.emp)); const k = "pin-" + b.emp, l = lockedFor(k); if (l) return send(a, 200, lockMsg(l)); if (!e?.active || !okPw(String(b.code), K.pins[e.id])) { failed(k); return send(a, 200, { error: "Der Code stimmt nicht." }); } fails.delete(k); }
    for (const [t, x] of term) if (x.till < Date.now()) term.delete(t); const t = rnd(24); term.set(t, { id: e.id, till: Date.now() + 10 * 60000, direkt: b.tor == null }); return send(a, 200, { id: e.id, name: e.name, tok: t });
  }
  if (p === "terminal/verwaltung" && local) {   // wer nur über das Tor begrüßt wurde, muss sich dafür noch mit Code ausweisen
    const x = term.get(q.headers["x-sitzung"]), e = w?.role === "emp" && x && R.emp(S, w.id); if (!e?.adm) return send(a, 200, { error: "Dafür fehlt dir das Admin-Recht." });
    if (!x.direkt) {
      if (!K.pins[e.id]) return send(a, 200, { error: "Bitte melde dich für die Verwaltung mit deinem Chip an. Einen Code hast du noch nicht." }); if (!b.code) return send(a, 200, { code: true });
      const k = "pin-" + e.id, l = lockedFor(k); if (l) return send(a, 200, lockMsg(l)); if (!okPw(String(b.code), K.pins[e.id])) { failed(k); return send(a, 200, { error: "Der Code stimmt nicht." }); } fails.delete(k); x.direkt = true;
    }
    x.adm = true; return send(a, 200, {});
  }
  if (p === "terminal/tor" && local) {       // Bedienung wie am Display der Blackbox. Ob etwas erlaubt ist, entscheidet immer die Blackbox
    const nix = { error: "Keine Verbindung zur Torsteuerung." }, op = b.op;
    if (op === "sim") { if (!probeOn()) return send(a, 403, { error: "Nur im Probebetrieb" }); const e = R.emp(S, String(b.emp)); probe.sim(String(b.was), e?.active ? { id: e.id, name: e.name } : { name: "Gast" }); return send(a, 200, {}); }
    if (op === "gate" && ["open", "close"].includes(b.dir)) return send(a, 200, tor.send({ op, dir: b.dir }) ? {} : nix);
    if (op === "door" || op === "skip") return send(a, 200, tor.send({ op }) ? {} : nix);
    if (op === "pin" && /^\d{4,8}$/.test(b.pin)) { if (pinWait) return send(a, 200, { error: "Einen Moment bitte." }); if (!tor.send({ op, pin: b.pin })) return send(a, 200, nix); const r = await new Promise(ok => { pinWait = ok; setTimeout(() => { if (pinWait === ok) { pinWait = null; ok(null); } }, 4000); }); return send(a, 200, !r ? { error: "Die Torsteuerung antwortet nicht." } : r.ok ? {} : { error: String(r.msg || "Falscher Code") }); }
    return send(a, 400, { error: "Ungültige Anfrage" });
  }
  if (p === "terminal/abmelden" && local) { term.delete(q.headers["x-sitzung"]); return send(a, 200, {}); }
  if (p === "handy/tor") {                 // Tor und Tür aus der App. Das Recht gibt der Admin je Person, die Blackbox prüft zusätzlich ihre eigenen Regeln
    const e = w?.app && R.emp(S, w.id), act = String(b.act), was = { open: "Tor auf", close: "Tor zu", stop: "Tor gestoppt", door: "Tür entriegelt" }[act];
    if (!e || !was || !(act === "door" ? e.darfTuer : e.darfTor)) return send(a, 200, { error: "Das ist dir nicht erlaubt." });
    if (act !== "stop" && Date.now() - (appZeit.get(e.id) || 0) < 1500) return send(a, 200, { error: "Einen Moment bitte." }); appZeit.set(e.id, Date.now());
    const id = rnd(6); if (!torOn() || !tor.send({ op: "app", id, act, n: e.name.slice(0, 27), ...(e.tor && { pid: e.tor }) })) return send(a, 200, { error: "Die Torsteuerung ist gerade nicht erreichbar." });
    const r = await new Promise(ok => { appWait.set(id, ok); setTimeout(() => { appWait.delete(id); ok(null); }, 4000); });
    if (r?.ok) { commit("torNote", { text: `${was} mit der App: ${e.name}` }, { role: "admin" }); push({ ev: { k: "info", title: `${was}: ${e.name} mit der App`, text: "" } }); }
    return send(a, 200, !r ? { error: "Die Torsteuerung antwortet nicht. Bitte schau nach, ob sich etwas getan hat." } : r.ok ? {} : { error: String(r.msg || "Das geht gerade nicht.") });
  }
  if (p === "handy/verbinden") {
    if (Date.now() - pairTry.t > 60000) pairTry = { t: Date.now(), n: 0 }; if (++pairTry.n > 30) return send(a, 200, lockMsg(60));
    const c = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), x = pairs.get(c); if (!x || x.till < Date.now() || !R.emp(S, x.id)?.active) return send(a, 200, { error: "Dieser Code ist falsch oder abgelaufen." });
    pairs.delete(c); setCookie(q, a, "vtk_handy", session("emp", x.id), 400); ver++; return send(a, 200, {});
  }
  if (p === "abmelden" && q.fern) { if (q.fern.role === "admin") q.fern.bis = 0; else K.handys = K.handys.filter(g => g !== q.fern); saveK(); ver++; return send(a, 200, {}); }
  if (p === "abmelden") { const nm = view === "app" ? "vtk_handy" : "vtk_admin", s = findS(q, nm, view === "app" ? "emp" : "admin"); if (s) { K.sessions = K.sessions.filter(x => x !== s); saveK(); ver++; } setCookie(q, a, nm, "", 0); return send(a, 200, {}); }
  if (p === "admin/einrichten") {
    if (K.admin || !local) return send(a, 403, { error: "Das geht nur bei der ersten Einrichtung direkt am Server-PC." }); if (String(b.pw || "").length < 10) return send(a, 200, { error: "Das Passwort braucht mindestens 10 Zeichen." });
    K.admin = hashPw(String(b.pw)); setCookie(q, a, "vtk_admin", session("admin"), 30); return send(a, 200, {});
  }
  if (p === "admin/anmelden") {
    if (q.fern && q.fern.role !== "admin") return send(a, 403, { error: "Nicht erlaubt" }); const k = local ? "admin-lokal" : "admin-netz", l = lockedFor(k); if (l) return send(a, 200, lockMsg(l)); if (!okPw(String(b.pw || ""), K.admin)) { failed(k); return send(a, 200, { error: "Das Passwort stimmt nicht." }); }
    fails.delete(k); if (q.fern) { q.fern.bis = Date.now() + 30 * DAY; saveK(); return send(a, 200, {}); }
    setCookie(q, a, "vtk_admin", session("admin"), 30); return send(a, 200, {});
  }
  if (p.startsWith("admin/")) {
    if (!adm) return send(a, 401, { error: "Bitte anmelden." });
    if (p === "admin/passwort") { const k = "admin-pw", l = lockedFor(k); if (l) return send(a, 200, lockMsg(l)); if (!okPw(String(b.old || ""), K.admin)) { failed(k); return send(a, 200, { error: "Das bisherige Passwort stimmt nicht." }); } if (String(b.pw || "").length < 10) return send(a, 200, { error: "Das Passwort braucht mindestens 10 Zeichen." }); fails.delete(k); K.admin = hashPw(String(b.pw)); K.sessions = K.sessions.filter(x => x.role !== "admin"); (K.handys || []).forEach(g => { if (g.role === "admin" && g !== q.fern) g.bis = 0; }); if (q.fern) saveK(); else setCookie(q, a, "vtk_admin", session("admin"), 30); return send(a, 200, {}); }
    if (p === "admin/bild") { if (!["a", "b", "c"].includes(b.bild)) return send(a, 400, { error: "Ungültige Anfrage" }); K.bild = b.bild; saveK(); ver++; push({ bild: bild(), tor: torView() }); return send(a, 200, {}); }
    if (p === "admin/tor") {
      if (b.probe) { if (K.tor?.key) return send(a, 200, { error: "Es ist schon eine echte Torsteuerung verbunden." }); K.tor = { probe: true }; saveK(); torStart(); return send(a, 200, {}); }
      if (!b.key) { delete K.tor; saveK(); torStart(); return send(a, 200, {}); }
      const k = cleanKey(b.key); if (!okKey(k)) return send(a, 200, { error: "Der Schlüssel hat 20 Zeichen. Bitte genau aus der Torcode-App übernehmen." });
      K.tor = { key: k, host: "" }; saveK(); torStart(); return send(a, 200, {});
    }
    if (p === "admin/fern") {              // Zugang von überall einrichten oder entfernen
      if (q.fern) return send(a, 200, { error: "Das geht nur im Firmennetz oder direkt am PC." });
      if (b.aus) { delete K.fern; K.handys = []; saveK(); fernStart(); return send(a, 200, {}); }
      const h = String(b.b || "").trim().toLowerCase().replace(/^\w+:\/\//, "").replace(/[:/].*$/, ""), pw = String(b.w || "") || (K.fern?.b === h ? K.fern.w : "");
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) return send(a, 200, { error: "Die Adresse sieht nicht richtig aus. Sie endet zum Beispiel auf .emqxsl.com" });
      const pt = Number(b.p) || 8084; if (pt < 1 || pt > 65535) return send(a, 200, { error: "Der Port stimmt nicht." }); if (!b.u || !pw) return send(a, 200, { error: "Bitte Benutzer und Passwort eintragen." });
      if (K.fern && K.fern.b !== h) K.handys = [];   // anderer Vermittler: alte Handys kämen nicht mehr an
      K.fern = { b: h, p: pt, u: String(b.u).trim(), w: pw, r: K.fern?.r || crypto.randomBytes(12).toString("hex") }; saveK(); fernStart(); return send(a, 200, {});
    }
    if (p === "admin/fern-handy") {        // Link für ein neues Handy, 30 Minuten gültig, nur einmal
      if (!K.fern) return send(a, 200, { error: "Der Zugang von überall ist noch nicht eingerichtet." }); const e = b.emp && R.emp(S, String(b.emp)); if (b.emp && !e?.active) return send(a, 200, { error: "Dieser Mitarbeiter ist nicht freigeschaltet." });
      for (const [c, x] of fernPairs) if (x.emp === (e ? e.id : null) || x.till < Date.now()) fernPairs.delete(c);
      const id = rnd(8), key = rnd(32); fernPairs.set(id, { key, emp: e ? e.id : null, till: Date.now() + 30 * 60000 }); const { b: h, p: pt, u: us, w: pw, r: rm } = K.fern;
      return send(a, 200, { link: `${SEITE}${e ? "" : "verwaltung.html"}#${Buffer.from(JSON.stringify([h, pt, us, pw, rm, id, key])).toString("base64url")}` });
    }
    if (p === "admin/fern-weg") { K.handys = (K.handys || []).filter(g => g.role !== "admin" || g === q.fern); saveK(); ver++; return send(a, 200, {}); }
    if (p === "admin/koppeln") { const e = R.emp(S, String(b.emp)); if (!e?.active) return send(a, 200, { error: "Dieser Mitarbeiter ist nicht freigeschaltet." }); for (const [c, x] of pairs) if (x.id === e.id || x.till < Date.now()) pairs.delete(c); const c = Array.from(crypto.randomBytes(8), x => ABC[x % 32]).join(""); pairs.set(c, { id: e.id, till: Date.now() + 30 * 60000 }); return send(a, 200, { code: c.slice(0, 4) + "-" + c.slice(4) }); }
    if (p === "admin/entkoppeln") { dropPhones(String(b.emp)); saveK(); ver++; return send(a, 200, {}); }
    if (p === "admin/update-suchen") { try { await checkUpdate(); return send(a, 200, { neu }); } catch (x) { return send(a, 200, { error: "GitHub ist gerade nicht erreichbar." }); } }
    if (p === "admin/update") {
      if (!process.send) return send(a, 200, { error: "Updates gehen nur, wenn der Server über starter.js läuft." }); if (updating) return send(a, 200, { error: "Das Update läuft schon." }); updating = true;
      try { await fetchUpdate(); } catch (x) { updating = false; return send(a, 200, { error: x.message }); }
      send(a, 200, {}); console.log("Update auf " + neu + " wird installiert"); return setTimeout(() => process.exit(42), 500);
    }
  }
  send(a, 404, { error: "Unbekannt" });
}
// ---------- Zugang von überall: Handys über einen Vermittler (MQTT), Ende zu Ende verschlüsselt (funk.js) ----------
const SEITE = process.env.VTK_SEITE || "https://fabianreiherf.github.io/vtk-zeiterfassung/handy/"; let fern = null; const fernPairs = new Map();
const handy = id => (K.handys || []).find(g => g.id === id);
function fernStart() {
  fern?.end(); fern = null; ver++; if (!K.fern) return;
  fern = new Funk.FunkServer({ ...K.fern, url: process.env.VTK_FUNK_URL }, {
    key: id => { const g = handy(id) || fernPairs.get(id); return g && !(g.till < Date.now()) ? Funk.un64(g.key) : null; },
    info: () => ({ v: R.VERSION }), why: () => { ver++; }, frage: fernFrage });
}
async function fernFrage(dev, o, data) {
  const pr = fernPairs.get(dev);
  if (pr) {                                  // Handy koppeln: es bekommt einen eigenen, dauerhaften Schlüssel. Geht die Antwort verloren, darf es noch einmal fragen
    if (o.m !== "KOPPELN" || (pr.emp && !R.emp(S, pr.emp)?.active)) return { o: { s: 403, j: { error: "Nicht erlaubt" } } };
    K.handys = (K.handys || []).filter(g => g.id !== pr.neu); const g = { id: rnd(8), key: rnd(32), role: pr.emp ? "emp" : "admin", emp: pr.emp, bis: 0, at: Date.now() }; K.handys.push(g); pr.neu = g.id; saveK(); ver++; return { o: { s: 200, j: { id: g.id, key: g.key } } };
  }
  const g = handy(dev); if (!g) return { o: { s: 401, j: { error: "Nicht verbunden" } } }; for (const [c, x] of fernPairs) if (x.neu === g.id) fernPairs.delete(c);   // der neue Schlüssel funktioniert: Link ist verbraucht
  const q = Readable.from(data.length ? [Buffer.from(data)] : []); q.method = o.m === "POST" ? "POST" : "GET"; q.url = "/api/" + String(o.p); q.headers = { "x-ansicht": g.role === "admin" ? "admin" : "app", "x-vtk": "1" }; q.fern = g;
  const teile = []; let st = 200, hd = {}; const a = new Writable({ write(c, _, ok) { teile.push(c); ok(); } }); a.setHeader = () => {}; a.headersSent = false; a.writeHead = (s, h) => { st = s; hd = h || {}; a.headersSent = true; };
  const fertig = new Promise((ok, no) => { a.on("finish", ok); a.on("close", ok); a.on("error", no); });
  try { await handle(q, a, new URL(q.url, "http://x"), false); }
  catch (x) { if (!x.http) console.error(new Date().toISOString(), "Handy", q.url.split("?")[0], x.message); if (!a.headersSent) send(a, x.http || 500, { error: x.http ? x.message : "Auf dem Server ist ein Fehler aufgetreten. Es wurde nichts gespeichert." }); else a.destroy(); }
  await fertig; const b = Buffer.concat(teile); return /json/.test(hd["Content-Type"] || "") ? { o: { s: st, j: JSON.parse(b) } } : { o: { s: st, t: hd["Content-Type"] }, data: b };
}
const STATIC = { "app.html": 1, "admin.html": 1, "terminal.html": 2, "core.js": 1, "regeln.js": 1, "app.js": 1, "admin.js": 1, "terminal.js": 2, "style.css": 1, "logo.png": 1, "logo.svg": 1, "qr.js": 1, "icon-192.png": 1, "icon-512.png": 1, "app.webmanifest": 1, "admin.webmanifest": 1, "terminal.webmanifest": 2 };   // 2 = nur lokal
const TYPE = { ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const listener = local => async (q, a) => {
  try {
    const host = q.headers.host || "", u = new URL(q.url, "http://x"), f = u.pathname.slice(1);
    a.setHeader("X-Content-Type-Options", "nosniff"); a.setHeader("Referrer-Policy", "no-referrer");
    a.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");
    if (local && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return send(a, 403, { error: "Nicht erlaubt" });
    const o = q.headers.origin; if (o && o !== "null" && new URL(o).host !== host) return send(a, 403, { error: "Nicht erlaubt" });
    if (f.startsWith("api/")) return await handle(q, a, u, local);
    if (q.method !== "GET" && q.method !== "HEAD") return send(a, 405, { error: "Nicht erlaubt" });
    if (!f) { a.writeHead(302, { Location: local ? "/terminal.html" : "/app.html" }); return a.end(); }
    if (f === "modus.js") { a.writeHead(200, { "Content-Type": TYPE[".js"], "Cache-Control": "no-cache" }); return a.end('const SERVER = true;\ndocument.documentElement.classList.add("srv");\n'); }
    if (!STATIC[f] || (STATIC[f] === 2 && !local)) return send(a, 404, { error: "Nicht gefunden" });
    const b = fs.readFileSync(path.join(PROG, f)); a.writeHead(200, { "Content-Type": TYPE[path.extname(f)], "Cache-Control": "no-cache" }); a.end(b);
  } catch (x) { if (!x.http) console.error(new Date().toISOString(), q.method, q.url.split("?")[0], x.message); if (!a.headersSent) send(a, x.http || 500, { error: x.http ? x.message : "Auf dem Server ist ein Fehler aufgetreten. Es wurde nichts gespeichert." }); else a.destroy(); }
};
const list = [[true, CFG.portLokal, "127.0.0.1"]]; if (CFG.netz) list.push([false, CFG.portNetz, "0.0.0.0"]);
if (torOn()) torStart();
fernStart();
let open = 0;
for (const [local, port, h] of list) http.createServer(listener(local)).on("error", x => { console.error(`Port ${port}: ${x.message}`); process.exit(1); }).listen(port, h, () => {
  console.log(`${local ? "Terminal und Verwaltung (dieser PC)" : "App und Verwaltung (Netzwerk)"}: http://${local ? "localhost" : "<Adresse dieses PCs>"}:${port}`);
  if (++open === list.length && process.send) process.send("bereit");
});
