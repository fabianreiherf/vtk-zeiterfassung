// VTK-Zeiterfassung: Daten-Regeln. Diese Datei läuft im Browser (Testversion) UND auf dem Server-PC.
const VERSION = "0.18";
const STANDARD = ["Kommissionieren", "Laden", "Lieferung", "Montage Aufbau", "Montage Abbau", "Durchführung", "Rücklieferung", "Ausladen"];
const MIN = 60000;
let clockOff = 0;                                              // Abweichung der Geräteuhr zur Server-Uhr
const nowMs = () => Date.now() + clockOff;
const now = () => Math.floor(nowMs() / MIN) * MIN;             // Stempel immer auf volle Minuten
const uid = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join("") + Date.now().toString(36);
const p2 = n => String(n).padStart(2, "0");
const hm = t => { const d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
const dayKey = t => { const d = new Date(t); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const dayName = t => { const d = new Date(t); return `${WT[d.getDay()]} ${p2(d.getDate())}.${p2(d.getMonth() + 1)}.`; };
const dateLong = t => { const d = new Date(t); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`; };
const mins = e => Math.max(0, Math.round(((e.end ?? now()) - e.start) / MIN));
const span = e => `${hm(e.start)}–${e.end == null ? "läuft" : hm(e.end) + (dayKey(e.end) !== dayKey(e.start) ? " (" + dayName(e.end) + ")" : "")}`;
const mkTasks = names => names.map(name => ({ id: uid(), name }));
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

const emp = (s, id) => s.employees.find(e => e.id === id);
const proj = (s, id) => s.projects.find(p => p.id === id);
const of = (s, e, p) => s.entries.filter(x => (!e || x.emp === e) && (!p || x.proj === p));
const running = (s, e) => s.entries.find(x => x.emp === e && x.end == null);
const last = (s, e, p) => of(s, e, p).reduce((a, x) => !a || x.start >= a.start ? x : a, null);
function stateOf(s, e, p) { const l = last(s, e, p); return !l ? "none" : of(s, e, p).some(x => x.end == null) ? "run" : l.reason === "pause" ? "pause" : "none"; }
const paused = (s, e) => s.projects.filter(p => p.status === "open" && stateOf(s, e, p.id) === "pause");
// Zuteilung: e.projs fehlt = alle Projekte (auch künftige), sonst Liste der erlaubten Projekt-IDs
const may = (e, p) => !e?.projs || e.projs.includes(p);
// Offene Projekte, die ein Mitarbeiter sieht. Läuft dort noch seine Zeit, bleibt es zum Ausstempeln sichtbar.
const openFor = (s, id) => { const e = emp(s, id), r = running(s, id); return s.projects.filter(p => p.status === "open" && (may(e, p.id) || r?.proj === p.id)); };
const tasksOf = p => (p?.tasks || []).filter(t => !t.gone);              // gone: entfernt, bleibt nur für alte Zeiten erhalten
const taskNames = (p, ids) => (ids || []).map(i => p?.tasks.find(t => t.id === i)?.name).filter(Boolean).join(", ");
const curTasks = (s, e, p) => { const ok = tasksOf(proj(s, p)).map(t => t.id); return (last(s, e, p)?.tasks || []).filter(i => ok.includes(i)); };
// Stand eines Unterpunkts: "work" (orange), "done" (grün) oder "open". Für Mitarbeiter rechnet ihn der Server aus (t.st).
function taskState(s, p, t) {
  if (t.st) return t.st;
  const l = of(s, null, p.id).filter(x => (x.tasks || []).includes(t.id)), run = l.filter(x => x.end == null).map(x => emp(s, x.emp).name);
  if (run.length) return ["work", "In Arbeit: " + run.join(", ")];
  if (t.done) return ["done", `Erledigt von ${t.done.by}, ${dayName(t.done.at)}`];
  const pz = s.employees.filter(e => stateOf(s, e.id, p.id) === "pause" && (last(s, e.id, p.id).tasks || []).includes(t.id)).map(e => e.name);
  return pz.length ? ["work", "Pausiert: " + pz.join(", ")] : l.length ? ["work", "Angefangen"] : ["open", "Offen"];
}

// ---------- Aktionen: OPS[name](Daten, Angaben, wer) ----------
// wer = { role: "admin" } oder { role: "emp", id }. Rückgabe { error } = abgelehnt, nichts wird gespeichert.
const txt = (v, max) => String(v ?? "").trim().slice(0, max);
const ids = v => Array.isArray(v) ? [...new Set(v.map(String))] : [];
const setDone = (s, e, p, l) => l.forEach(i => { const t = proj(s, p)?.tasks.find(t => t.id === i); if (t) t.done = { by: emp(s, e).name, at: nowMs() }; });
const note = (s, text) => { (s.log ||= []).push({ at: nowMs(), text }); if (s.log.length > 2000) s.log.splice(0, s.log.length - 2000); };
const dupeName = l => { const n = l.map(t => t.name.toLowerCase()), i = n.findIndex((x, k) => n.indexOf(x) !== k); return i < 0 ? "" : `„${l[i].name}“ kommt doppelt vor.`; };
// Feste Farbe je Person für die Notizen: die erste, die noch niemand hat
function colorOf(s, id) {
  const e = emp(s, id); if (!e) return 0;
  if (e.col == null) { const used = s.employees.map(x => x.col); let i = 0; while (used.includes(i)) i++; e.col = i; }
  return e.col;
}
const newSeg = (e, p, tasks) => ({ id: uid(), emp: e, proj: p, start: now(), end: null, reason: "", tasks });
const E = error => ({ error });
const MINE = {                                                 // darf jeder angemeldete Mitarbeiter, immer nur für sich selbst
  start(s, a, w) {
    const e = w.id, P = proj(s, a.p), ok = tasksOf(P).map(t => t.id), tasks = ids(a.tasks).filter(i => ok.includes(i));
    if (P?.status !== "open") return E("Dieses Projekt ist schon abgeschlossen."); if (!may(emp(s, e), P.id)) return E("Dieses Projekt ist dir nicht zugeteilt.");
    const r = running(s, e); if (r && r.proj === P.id) return E("Du bist hier schon eingestempelt.");
    if (ok.length && !tasks.length) return E("Bitte erst mindestens einen Unterpunkt anhaken.");
    if (r) { r.end = now(); r.reason = a.prev === "out" ? "out" : "pause"; if (r.reason === "out") setDone(s, e, r.proj, ids(a.done).filter(i => (r.tasks || []).includes(i))); }
    P.tasks.forEach(t => { if (tasks.includes(t.id)) delete t.done; });
    s.entries.push(newSeg(e, P.id, tasks));
  },
  retask(s, a, w) {                                            // Unterpunkte wechseln: alter Abschnitt endet, neuer beginnt
    const e = w.id, r = running(s, e), P = proj(s, a.p), tasks = ids(a.tasks).filter(i => tasksOf(P).some(t => t.id === i));
    if (!r || !P || r.proj !== P.id) return E("Hier läuft gerade keine Zeit.");
    if (!tasks.length) return E("Bitte mindestens einen Unterpunkt anhaken.");
    setDone(s, e, P.id, ids(a.done).filter(i => (r.tasks || []).includes(i))); P.tasks.forEach(t => { if (tasks.includes(t.id)) delete t.done; });
    if (r.start === now()) { r.tasks = tasks; return; }
    r.end = now(); r.reason = "out"; s.entries.push(newSeg(e, P.id, tasks));
  },
  stop(s, a, w) {
    const e = w.id, r = running(s, e), reason = a.reason === "pause" ? "pause" : "out", d = x => reason === "out" && setDone(s, e, x.proj, ids(a.done).filter(i => (x.tasks || []).includes(i)));
    if (r && r.proj === a.p) { r.end = now(); r.reason = reason; d(r); return; }
    const l = last(s, e, String(a.p)); if (l && l.reason === "pause" && reason === "out") { l.reason = "out"; d(l); return; }
    return E("Hier läuft gerade keine Zeit.");
  },
  noteAdd(s, a, w) {
    const P = proj(s, a.p), text = txt(a.text, 1000); if (!P || (w.role !== "admin" && !openFor(s, w.id).includes(P))) return E("Dieses Projekt ist dir nicht zugeteilt oder schon abgeschlossen."); if (!text) return E("Bitte erst eine Notiz eingeben.");
    (P.chat ||= []).forEach(n => { if (n.emp && n.c == null) n.c = colorOf(s, n.emp); });
    P.chat.push({ id: uid(), emp: w.role === "admin" ? null : w.id, c: w.role === "admin" ? null : colorOf(s, w.id), name: w.role === "admin" ? w.name || "Admin" : emp(s, w.id).name, at: nowMs(), text });
  },
  noteDel(s, a, w) {
    const P = proj(s, a.p), n = P?.chat?.find(n => n.id === a.id); if (!n) return E("Diese Notiz gibt es nicht mehr.");
    if (w.role !== "admin" && n.emp !== w.id) return E("Du kannst nur deine eigenen Notizen löschen."); P.chat = P.chat.filter(x => x !== n);
  },
};
const ADMIN = {
  projSave(s, a) {
    const name = txt(a.name, 80), f = { name, type: a.type === "Arbeit" ? "Arbeit" : "Veranstaltung", note: txt(a.note, 500) }; if (!name) return E("Bitte einen Namen eingeben.");
    if (a.id) { const P = proj(s, a.id); if (!P) return E("Dieses Projekt gibt es nicht mehr."); Object.assign(P, f); return { id: P.id }; }
    const tl = (Array.isArray(a.tasks) ? a.tasks : []).map(n => ({ name: txt(n, 60) })).filter(t => t.name).slice(0, 60), er = dupeName(tl); if (er) return E(er);
    const id = uid(); s.projects.unshift({ id, ...f, status: "open", tasks: mkTasks(tl.map(t => t.name)), chat: [], files: [] }); return { id };
  },
  projDel(s, a) { const P = proj(s, a.id); if (!P) return; if (of(s, null, P.id).length) return E("Auf dieses Projekt wurde schon gestempelt, es lässt sich nur abschließen."); s.projects = s.projects.filter(x => x !== P); note(s, `Projekt gelöscht: ${P.name}`); return { files: P.files.map(f => f.id) }; },
  projClose(s, a) { const P = proj(s, a.id); if (!P) return E("Dieses Projekt gibt es nicht mehr."); of(s, null, P.id).forEach(e => { if (e.end == null) { e.end = now(); e.reason = "out"; } }); P.status = "closed"; P.closedAt = nowMs(); },
  projDel(s, a, w) {                                           // endgültig: Projekt mit allen Zeiten, Unterpunkten, Notizen und Dateien
    const P = proj(s, a.id); if (!P) return E("Dieses Projekt gibt es nicht mehr."); if (a.sicher !== true) return E("Bitte das Löschen erst bestätigen.");
    const l = of(s, null, P.id), files = P.files.map(f => f.id); s.entries = s.entries.filter(e => e.proj !== P.id); s.projects = s.projects.filter(p => p !== P);
    s.employees.forEach(e => { if (e.projs) e.projs = e.projs.filter(i => i !== P.id); });
    note(s, `Projekt gelöscht: ${P.name}, ${l.length} Zeiten, ${files.length} Dateien, durch ${w?.name || "Admin"}`); return { files };
  },
  projOpen(s, a) { const P = proj(s, a.id); if (!P) return E("Dieses Projekt gibt es nicht mehr."); P.status = "open"; delete P.closedAt; },
  tasksSet(s, a) {
    const P = proj(s, a.p); if (!P) return E("Dieses Projekt gibt es nicht mehr.");
    const l = (Array.isArray(a.list) ? a.list : []).map(t => ({ id: String(t?.id || ""), name: txt(t?.name, 60) })).filter(t => t.name).slice(0, 60), er = dupeName(l); if (er) return E(er);
    const keep = l.map(t => t.id), en = of(s, null, P.id), busy = tasksOf(P).find(t => !keep.includes(t.id) && en.some(e => e.end == null && (e.tasks || []).includes(t.id)));
    if (busy) return E(`Auf „${busy.name}“ ist gerade jemand eingestempelt.`);
    const old = P.tasks, used = new Set(en.flatMap(e => e.tasks || []));
    P.tasks = [...l.map(t => ({ ...(old.find(o => o.id === t.id) || { id: uid() }), name: t.name })), ...old.filter(o => !keep.includes(o.id) && used.has(o.id)).map(o => ({ ...o, gone: true }))];
  },
  projStaff(s, a) {                                            // Zuteilung vom Projekt aus. Wer alle Projekte hat, bleibt unverändert
    const P = proj(s, a.p), l = ids(a.emps); if (!P) return E("Dieses Projekt gibt es nicht mehr.");
    s.employees.forEach(e => { if (!e.projs) return; e.projs = e.projs.filter(i => i !== P.id); if (l.includes(e.id)) e.projs.push(P.id); });
  },
  tplSet(s, a) { const l = (Array.isArray(a.list) ? a.list : []).map(n => ({ name: txt(n, 60) })).filter(t => t.name).slice(0, 60), er = dupeName(l); if (er) return E(er); s.tpl = l.map(t => t.name); },
  taskDone(s, a) { const t = proj(s, a.p)?.tasks.find(t => t.id === a.t); if (!t) return E("Diesen Unterpunkt gibt es nicht mehr."); if (t.done) delete t.done; else t.done = { by: "Admin", at: nowMs() }; },
  empSave(s, a) {
    const name = txt(a.name, 60), chip = txt(a.chip, 20), active = a.active === true, adm = a.adm === true, darfTor = a.darfTor === true, darfTuer = a.darfTuer === true, id = a.id ? String(a.id) : null, x = id && emp(s, id);
    if (id && !x) return E("Diesen Mitarbeiter gibt es nicht mehr."); if (!name) return E("Bitte einen Namen eingeben.");
    const projs = Array.isArray(a.projs) ? ids(a.projs).filter(i => proj(s, i)) : null;
    if (a.code ? !/^\d{4}$/.test(a.code) : !id) return E("Der Code muss aus 4 Ziffern bestehen.");
    if (chip && s.employees.some(x => x.id !== id && x.chip === chip)) return E("Dieser Chip gehört schon zu einem anderen Mitarbeiter.");
    if (s.employees.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return E("Diesen Namen gibt es schon.");
    if (id && !active && running(s, id)) return E("Dieser Mitarbeiter ist noch eingestempelt. Bitte erst die laufende Zeit beenden.");
    if (x) { if (active && x.torAus) ["torAus", "tor", "torName", "tch"].forEach(k => delete x[k]);   /* von Hand wieder freigegeben: ab jetzt unabhängig von der Torsteuerung */ Object.assign(x, { name, chip, active }); for (const [k, v] of Object.entries({ adm, darfTor, darfTuer })) if (v) x[k] = true; else delete x[k]; if (projs) x.projs = projs; else delete x.projs; return { id }; }
    const n = { id: uid(), name, chip, active, ...(adm && { adm }), ...(darfTor && { darfTor }), ...(darfTuer && { darfTuer }), ...(projs && { projs }) }; s.employees.push(n); return { id: n.id };
  },
  torNote(s, a) { note(s, txt(a.text, 200)); },
  empAdm(s, a) { const e = emp(s, String(a.id)); if (!e) return E("Diesen Mitarbeiter gibt es nicht mehr."); if (a.adm === true) e.adm = true; else delete e.adm; },
  // ---------- Personen aus der Torsteuerung. Verknüpft wird über die feste Nummer dort (e.tor), nie über den Namen ----------
  torSync(s, a) {                                              // vollständige Liste der Blackbox: [{ id, n, zt, ch }]
    const l = (Array.isArray(a.list) ? a.list : []).map(p => ({ id: Number(p.id), n: txt(p.n, 60), zt: p.zt === true, ch: (Array.isArray(p.ch) ? p.ch : []).map(Number).filter(Number.isInteger) }));
    if (!l.length && s.employees.some(e => e.tor)) return;     // leere Liste: eher ein Fehler der Blackbox, niemanden sperren
    s.employees.filter(e => e.tor).forEach(e => {
      let p = l.find(p => p.id === e.tor); if (p && a.neu && p.n !== e.torName) p = null;   // Die Blackbox vergibt Nummern neu: anderer Name nach einer Unterbrechung = andere Person, nie das alte Konto übernehmen
      if (!p?.zt) {
        if (p) e.tch = []; else ["tor", "torName", "tch"].forEach(k => delete e[k]);   // gelöscht: Verknüpfung lösen, Zeiten bleiben
        if (e.active) e.torWeg = true; return;
      }
      delete e.torWeg; if (e.torAus) { e.active = true; delete e.torAus; }
      if (e.torName !== p.n) { if (e.name === e.torName && !s.employees.some(x => x !== e && x.name.toLowerCase() === p.n.toLowerCase())) e.name = p.n; e.torName = p.n; }
      e.tch = p.ch;
    });
    s.employees.filter(e => e.torWeg && !running(s, e.id)).forEach(e => { delete e.torWeg; if (e.active) { e.active = false; e.torAus = true; note(s, `Gesperrt, weil nicht mehr in der Torsteuerung: ${e.name}`); } });   // wer noch stempelt, wird erst danach gesperrt
    s.torNeu = l.filter(p => p.zt && !s.employees.some(e => e.tor === p.id)).map(({ id, n, ch }) => ({ id, n, ch }));
  },
  torTake(s, a) {                                              // neue Person anlegen (emp fehlt) oder mit vorhandenem Mitarbeiter verknüpfen
    const id = Number(a.id), t = (s.torNeu || []).find(t => t.id === id) || (a.n ? { id, n: txt(a.n, 60), ch: [] } : null), projs = Array.isArray(a.projs) ? ids(a.projs).filter(i => proj(s, i)) : null; let e = s.employees.find(e => e.tor === id);
    if (!e) {
      if (!t || !id) return E("Diese Person gibt es in der Torsteuerung nicht mehr.");
      if (a.emp) { e = emp(s, String(a.emp)); if (!e || e.tor) return E("Dieser Mitarbeiter ist schon verknüpft."); }
      else { if (s.employees.some(x => x.name.toLowerCase() === t.n.toLowerCase())) return E(`„${t.n}“ gibt es in der Zeiterfassung schon. Bitte in der Verwaltung verknüpfen.`); e = { id: uid(), name: t.n, chip: "", active: true }; s.employees.push(e); }
      Object.assign(e, { tor: id, torName: t.n, tch: t.ch }); if (e.torAus) { e.active = true; delete e.torAus; } s.torNeu = (s.torNeu || []).filter(x => x !== t);
    }
    if (!a.emp) { if (projs) e.projs = projs; else delete e.projs; } return { id: e.id };
  },
  entrySave(s, a) {
    const e = a.id ? s.entries.find(x => x.id === a.id) : null; if (a.id && !e) return E("Diese Zeit gibt es nicht mehr.");
    const P = proj(s, e ? e.proj : a.p), who = e ? e.emp : String(a.emp), A = Number(a.a), B = a.b == null ? null : Number(a.b); if (!P || !emp(s, who)) return E("Projekt oder Mitarbeiter fehlt.");
    if (!a.a || !Number.isFinite(A)) return E("Bitte den Beginn eingeben."); if (B == null ? !(e && e.end == null) : !Number.isFinite(B)) return E("Bitte das Ende eingeben.");
    if (B != null && B <= A) return E("Das Ende muss nach dem Beginn liegen."); if (A > now() || (B != null && B > now())) return E("Die Zeit darf nicht in der Zukunft liegen.");
    const TL = P.tasks.filter(t => !t.gone || e?.tasks?.includes(t.id)), tasks = ids(a.tasks).filter(i => TL.some(t => t.id === i)); if (!e && TL.length && !tasks.length) return E("Bitte mindestens einen Unterpunkt anhaken.");
    const x = s.entries.find(o => o !== e && o.emp === who && (o.end ?? now()) > o.start && o.start < (B ?? now()) && (o.end ?? now()) > A);
    if (x) return E(`Überschneidet sich mit ${proj(s, x.proj)?.name}, ${dayName(x.start)} ${span(x)}.`);
    if (!e) { s.entries.push({ id: uid(), emp: who, proj: P.id, start: A, end: B, reason: "out", tasks, changed: [{ at: nowMs(), added: true }] }); return; }
    if (e.start === A && e.end === B && same(e.tasks || [], tasks)) return;
    (e.changed ||= []).push({ at: nowMs(), start: e.start, end: e.end, tasks: e.tasks }); e.tasks = tasks; if (e.end == null && B != null) e.reason = "out"; e.start = A; e.end = B;
  },
  entryDel(s, a) { const e = s.entries.find(x => x.id === a.id); if (!e) return; s.entries = s.entries.filter(x => x !== e); note(s, `Zeit gelöscht: ${emp(s, e.emp)?.name}, ${proj(s, e.proj)?.name}, ${dateLong(e.start)} ${span(e)}`); },
  fileAdd(s, a) { const P = proj(s, a.p); if (!P) return E("Dieses Projekt gibt es nicht mehr."); P.files.push({ id: String(a.id), name: txt(a.name, 150) || "Datei", mime: String(a.mime) }); },
  fileDel(s, a) { const P = proj(s, a.p); if (!P) return; P.files = P.files.filter(f => f.id !== a.id); return { files: [String(a.id)] }; },
};
function runOp(s, name, args, who) {
  const adm = who.role === "admin", a = args && typeof args === "object" ? args : {};
  const f = Object.hasOwn(MINE, name) && (!adm || name.startsWith("note")) ? MINE[name] : adm && Object.hasOwn(ADMIN, name) ? ADMIN[name] : null;
  return f ? f(s, a, who) || {} : E("Das ist hier nicht erlaubt.");
}
if (typeof module !== "undefined") module.exports = { VERSION, STANDARD, uid, now, nowMs, dayKey, emp, proj, of, running, stateOf, tasksOf, taskState, openFor, runOp };
