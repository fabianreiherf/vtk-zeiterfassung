// VTK-Zeiterfassung: gemeinsame Daten und Hilfen.
// TESTVERSION: Die Daten liegen nur im Browser dieses Geräts (localStorage, Dateien in IndexedDB).
// Später ersetzt der Server auf dem Terminal-PC den Block "Speicher"; die Ansichten bleiben gleich.
const VERSION = "0.4";
const STANDARD = ["Kommissionieren", "Laden", "Lieferung", "Montage Aufbau", "Montage Abbau", "Durchführung", "Rücklieferung", "Ausladen"];
const KEY = "vtk-zeit-demo-1";
const MIN = 60000;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Math.floor(Date.now() / MIN) * MIN;          // Stempel immer auf volle Minuten
const p2 = n => String(n).padStart(2, "0");
const hm = t => { const d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
const dayKey = t => { const d = new Date(t); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const dayName = t => { const d = new Date(t); return `${WT[d.getDay()]} ${p2(d.getDate())}.${p2(d.getMonth() + 1)}.`; };
const dateLong = t => { const d = new Date(t); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`; };
const dur = m => `${Math.floor(m / 60)}:${p2(m % 60)} h`;
const mins = e => Math.max(0, Math.round(((e.end ?? now()) - e.start) / MIN));
const sum = l => l.reduce((a, e) => a + mins(e), 0);
const span = e => `${hm(e.start)}–${e.end == null ? "läuft" : hm(e.end) + (dayKey(e.end) !== dayKey(e.start) ? " (" + dayName(e.end) + ")" : "")}`;

const mkTasks = names => names.map(name => ({ id: uid(), name }));
// ---------- Speicher ----------
let mem = null;
function demoData() {
  const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); return d.getTime(); };
  const E = (emp, proj, start, end, reason = "out") => ({ id: uid(), emp, proj, start, end, reason });
  const n = now(), t1 = mkTasks(STANDARD), t4 = mkTasks(STANDARD);
  t1[0].done = { by: "Clara T.", at: at(1, 16) }; t4.forEach(t => t.done = { by: "Ben M.", at: at(3, 1, 30) });
  const T = (e, l, ...i) => (e.tasks = i.map(x => l[x].id), e);
  return {
    tpl: [...STANDARD],
    employees: [["a", "Anna B.", "1111", "0000000001"], ["b", "Ben M.", "2222", "0000000002"], ["c", "Clara T.", "3333", "0000000003"], ["d", "David K.", "4444", "0000000004"], ["e", "Eva S.", "5555", "0000000005"], ["f", "Felix R.", "6666", "0000000006"]]
      .map(([id, name, code, chip]) => ({ id, name, code, chip, active: true })),
    projects: [
      { id: "p1", name: "Firmenfeier Halle 3", type: "Veranstaltung", note: "Anlieferung über Tor 2.", status: "open", tasks: t1, chat: [{ id: uid(), emp: "c", name: "Clara T.", at: at(1, 15, 40), text: "Eine Kiste mit Stromkabeln steht noch im Regal hinten rechts. Bitte beim Laden mitnehmen." }], files: [
        { id: "f1", name: "Lieferschein.pdf", mime: "application/pdf", url: "demo/lieferschein.pdf" },
        { id: "f2", name: "Aufbauplan.jpg", mime: "image/jpeg", url: "demo/aufbauplan.jpg" }] },
      { id: "p2", name: "Lager aufräumen", type: "Arbeit", note: "", status: "open", tasks: [], files: [] },
      { id: "p3", name: "Boxen reparieren", type: "Arbeit", note: "Defekte Boxen stehen im Regal links.", status: "open", tasks: [], files: [] },
      { id: "p4", name: "Weihnachtskonzert Stadthalle", type: "Veranstaltung", note: "", status: "closed", closedAt: at(2, 9), tasks: t4, files: [] }],
    entries: [
      T(E("a", "p4", at(6, 8), at(6, 12), "pause"), t4, 0, 1), T(E("a", "p4", at(6, 12, 30), at(6, 15, 30)), t4, 0, 1), T(E("a", "p4", at(5, 13), at(5, 16, 15)), t4, 3),
      T(E("b", "p4", at(6, 8), at(6, 12), "pause"), t4, 2), T(E("b", "p4", at(6, 12, 30), at(6, 16, 30)), t4, 3), T(E("b", "p4", at(4, 21), at(3, 1, 30)), t4, 4, 6, 7),
      T(E("c", "p4", at(5, 9), at(5, 13, 30)), t4, 5), T(E("c", "p1", at(1, 14), at(1, 16)), t1, 0),
      E("b", "p3", at(1, 9), at(1, 11), "pause"),
      E("c", "p2", at(1, 10), at(1, 12, 45)),
      T(E("a", "p1", n - 95 * MIN, null, ""), t1, 1, 2)],
  };
}
// Daten aus Version 0.1 ergänzen: offene Veranstaltungen bekommen die Standard-Unterpunkte.
function upgrade(s) {
  if (s.tpl) return s;
  s.tpl = [...STANDARD]; s.projects.forEach(p => p.tasks ||= p.status === "open" && p.type === "Veranstaltung" ? mkTasks(STANDARD) : []);
  store.put(s); return s;
}
const store = {
  get() {
    try { const t = localStorage.getItem(KEY); if (t) return upgrade(JSON.parse(t)); } catch (x) { if (mem) return mem; }
    if (mem) return mem;
    const d = demoData(); store.put(d); return d;
  },
  put(s) { mem = s; try { localStorage.setItem(KEY, JSON.stringify(s)); mem = null; } catch (x) { /* privater Modus: nur im Arbeitsspeicher */ } },
  change(fn) { const s = store.get(); const r = fn(s); if (r && r.error) return r; store.put(s); refresh(); return r; },
  reset() { try { localStorage.removeItem(KEY); } catch (x) {} mem = null; try { indexedDB.deleteDatabase("vtk-zeit-dateien"); } catch (x) {} },
};
const blobs = {
  mem: new Map(),
  db() { return new Promise((ok, no) => { const r = indexedDB.open("vtk-zeit-dateien", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async run(mode, fn) { const db = await blobs.db(); try { return await new Promise((ok, no) => { const t = db.transaction("f", mode), q = fn(t.objectStore("f")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } },
  put(id, b) { return blobs.run("readwrite", s => s.put(b, id)); },
  del(id) { return blobs.run("readwrite", s => s.delete(id)).catch(() => {}); },
  async url(f) { if (f.url) return f.url; if (blobs.mem.has(f.id)) return blobs.mem.get(f.id); const b = await blobs.run("readonly", s => s.get(f.id)); if (!b) throw new Error("fehlt"); const u = URL.createObjectURL(b); blobs.mem.set(f.id, u); return u; },
};

// ---------- Regeln ----------
const emp = (s, id) => s.employees.find(e => e.id === id);
const proj = (s, id) => s.projects.find(p => p.id === id);
const of = (s, e, p) => s.entries.filter(x => (!e || x.emp === e) && (!p || x.proj === p));
const running = (s, e) => s.entries.find(x => x.emp === e && x.end == null);
const last = (s, e, p) => of(s, e, p).reduce((a, x) => !a || x.start >= a.start ? x : a, null);
function stateOf(s, e, p) { const l = last(s, e, p); return !l ? "none" : of(s, e, p).some(x => x.end == null) ? "run" : l.reason === "pause" ? "pause" : "none"; }
const paused = (s, e) => s.projects.filter(p => p.status === "open" && stateOf(s, e, p.id) === "pause");
const today = (s, e, p) => of(s, e, p).filter(x => dayKey(x.start) === dayKey(Date.now()) || x.end == null);
const tasksOf = p => (p?.tasks || []).filter(t => !t.gone);              // gone: entfernt, bleibt nur für alte Zeiten erhalten
const taskNames = (p, ids) => (ids || []).map(i => p.tasks.find(t => t.id === i)?.name).filter(Boolean).join(", ");
const curTasks = (s, e, p) => { const ok = tasksOf(proj(s, p)).map(t => t.id); return (last(s, e, p)?.tasks || []).filter(i => ok.includes(i)); };
// Stand eines Unterpunkts: "work" (orange), "done" (grün) oder "open"
function taskState(s, p, t) {
  const l = of(s, null, p.id).filter(x => (x.tasks || []).includes(t.id)), run = l.filter(x => x.end == null).map(x => emp(s, x.emp).name);
  if (run.length) return ["work", "In Arbeit: " + run.join(", ")];
  if (t.done) return ["done", `Erledigt von ${t.done.by}, ${dayName(t.done.at)}`];
  const pz = s.employees.filter(e => stateOf(s, e.id, p.id) === "pause" && (last(s, e.id, p.id).tasks || []).includes(t.id)).map(e => e.name);
  return pz.length ? ["work", "Pausiert: " + pz.join(", ")] : l.length ? ["work", "Angefangen"] : ["open", "Offen"];
}
// Stand eines ganzen Projekts für den Punkt in der Verwaltung
function projState(s, p) {
  if (p.status !== "open") return ["", ""];
  const l = of(s, null, p.id), t = tasksOf(p), d = t.filter(x => x.done).length, prog = t.length ? ` · ${d} von ${t.length} erledigt` : "";
  if (l.some(x => x.end == null)) return ["work", "In Arbeit" + prog];
  if (s.employees.some(e => stateOf(s, e.id, p.id) === "pause")) return ["work", "Pausiert" + prog];
  if (t.length && d === t.length) return ["done", "Alle Unterpunkte erledigt"];
  return l.length || d ? ["work", (d ? "Teilweise erledigt" : "Angefangen") + prog] : ["open", "Noch nicht begonnen" + prog];
}
const dot = st => st ? `<i class="dot ${st}" aria-hidden="true"></i>` : "";
const setDone = (s, e, p, ids) => ids.forEach(i => { const t = proj(s, p).tasks.find(t => t.id === i); if (t) t.done = { by: emp(s, e).name, at: Date.now() }; });
const act = {
  start: (e, p, prev = "pause", tasks = [], done = []) => store.change(s => {
    if (proj(s, p)?.status !== "open") return { error: "Dieses Projekt ist schon abgeschlossen." };
    const r = running(s, e); if (r && r.proj === p) return { error: "Du bist hier schon eingestempelt." };
    if (tasksOf(proj(s, p)).length && !tasks.length) return { error: "Bitte erst mindestens einen Unterpunkt anhaken." };
    if (r) { r.end = now(); r.reason = prev; setDone(s, e, r.proj, done); }
    proj(s, p).tasks.forEach(t => { if (tasks.includes(t.id)) delete t.done; });
    s.entries.push({ id: uid(), emp: e, proj: p, start: now(), end: null, reason: "", tasks });
  }),
  // Unterpunkte wechseln, während die Zeit läuft: alter Abschnitt endet, neuer beginnt
  retask: (e, p, tasks, done) => store.change(s => {
    const r = running(s, e); if (!r || r.proj !== p) return { error: "Hier läuft gerade keine Zeit." };
    if (!tasks.length) return { error: "Bitte mindestens einen Unterpunkt anhaken." };
    setDone(s, e, p, done); proj(s, p).tasks.forEach(t => { if (tasks.includes(t.id)) delete t.done; });
    if (r.start === now()) { r.tasks = tasks; return; }
    r.end = now(); r.reason = "out"; s.entries.push({ id: uid(), emp: e, proj: p, start: now(), end: null, reason: "", tasks });
  }),
  stop: (e, p, reason, done = []) => store.change(s => {
    const r = running(s, e);
    if (r && r.proj === p) { r.end = now(); r.reason = reason; setDone(s, e, p, done); return; }
    const l = last(s, e, p); if (l && l.reason === "pause" && reason === "out") { l.reason = "out"; setDone(s, e, p, done); return; }
    return { error: "Hier läuft gerade keine Zeit." };
  }),
};

// ---------- Oberfläche ----------
let render = () => {};
// Neu zeichnen, ohne eine angefangene Notiz oder den Cursor zu verlieren
function refresh() {
  const a = document.activeElement, on = a?.id === "note", x = on && a.selectionStart; render();
  if (on) { const n = $("#note"); if (n) { n.focus({ preventScroll: true }); n.setSelectionRange(x, x); } }
}
addEventListener("storage", e => { if (e.key === KEY || e.key === null) refresh(); });
addEventListener("pageshow", e => { if (e.persisted) refresh(); });
const live = (s, l) => `<span data-live="${l.map(x => x.id).join(" ")}">${dur(sum(l))}</span>`;
setInterval(() => { const s = store.get(); $$("[data-live]").forEach(el => { const ids = el.dataset.live.split(" "); el.textContent = dur(sum(s.entries.filter(x => ids.includes(x.id)))); }); $$("[data-clock]").forEach(el => el.textContent = clock()); }, 5000);
const clock = () => `${dayName(Date.now())} ${hm(Date.now())}`;
let toastT;
function toast(t, bad) { let el = $("#toast"); if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.append(el); } el.textContent = t; el.className = "on" + (bad ? " bad" : ""); clearTimeout(toastT); toastT = setTimeout(() => el.className = "", 3200); }
const say = (r, ok) => { if (r && r.error) { toast(r.error, true); return false; } if (ok) toast(ok); return true; };
// Dialog: löst mit dem Wert des gedrückten Knopfs auf. submit(form) darf einen Fehlertext liefern.
function dialog(html, { submit, open, cls = "" } = {}) {
  return new Promise(ok => {
    const d = document.createElement("dialog"); d.className = cls; d.innerHTML = `<form method="dialog" novalidate>${html}<p class="err" role="alert"></p></form>`;
    document.body.append(d); let val = null;
    d.addEventListener("click", async ev => { const b = ev.target.closest("button[value]"); if (!b) return; ev.preventDefault(); if (b.value === "ok" && submit) { const er = await submit(d); if (er) { $(".err", d).textContent = er; return; } } val = b.value; d.close(); });
    d.addEventListener("submit", ev => { ev.preventDefault(); const b = $("button[value=ok]", d); if (b) b.click(); });
    d.addEventListener("close", () => { d.remove(); ok(val); });
    d.showModal(); open && open(d);
  });
}
const ask = (title, text, btns) => dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="btns col">${btns.map(([v, t, c]) => `<button class="btn ${c || ""}" value="${v}">${esc(t)}</button>`).join("")}<button class="btn" value="no">Abbrechen</button></div>`);
// Fragt beim Ausstempeln, welche Unterpunkte fertig sind. null = abgebrochen
async function askDone(p, ids, btn) {
  if (!ids.length) return []; let out = [];
  const v = await dialog(`<h2>Was ist fertig?</h2><p>Setze einen Haken bei allem, was komplett erledigt ist. Ohne Haken bleibt es offen.</p><div class="checks one">${ids.map(i => `<label class="check"><input type="checkbox" value="${i}"><span>${esc(p.tasks.find(t => t.id === i)?.name)}</span></label>`).join("")}</div><div class="btns col"><button class="btn pri" value="ok">${btn}</button><button class="btn" value="no">Abbrechen</button></div>`, { submit: d => { out = $$("input:checked", d).map(x => x.value); } });
  return v === "ok" ? out : null;
}
// Angehakte Unterpunkte auf der Projektseite
let pick = { p: null, set: new Set() };
function initPick(s, e, p) { if (pick.p !== p) pick = { p, set: new Set(stateOf(s, e, p) === "none" ? [] : curTasks(s, e, p)) }; }
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const checks = (s, e, p) => { const st = stateOf(s, e, p.id); return `<section class="stack"><h2>${st === "run" ? "Daran arbeitest du" : "Woran arbeitest du?"}</h2><div class="checks">${tasksOf(p).map(t => { const [k, tx] = taskState(s, p, t); return `<label class="check"><input type="checkbox" data-task="${t.id}" ${pick.set.has(t.id) ? "checked" : ""}><span class="f">${esc(t.name)}${k === "open" ? "" : `<small>${dot(k)}${esc(tx)}</small>`}</span></label>`; }).join("")}</div>${st === "run" ? `<button class="btn pri" data-do="retask" ${same([...pick.set], curTasks(s, e, p.id)) ? "hidden" : ""}>Auswahl übernehmen</button>` : ""}</section>`; };
function onCheck(ev, e) {
  const i = ev.target.dataset?.task; if (!i) return; pick.set[ev.target.checked ? "add" : "delete"](i);
  const b = $("[data-do=retask]"); if (b) b.hidden = same([...pick.set], curTasks(store.get(), e, pick.p));
}
// Notizen zum Projekt: who = Mitarbeiter-ID oder null für den Admin
let draft = "";
const noteCount = p => { const n = (p.chat || []).length; return n ? ` · ${n} ${n === 1 ? "Notiz" : "Notizen"}` : ""; };
const chat = (p, who) => `<section class="stack chat"><h2>Notizen zum Projekt</h2>${(p.chat || []).length ? `<ul>${p.chat.map(n => `<li class="${(n.emp ?? null) === who ? "own" : ""}"><div class="nh"><b>${esc(n.name)}</b><span class="mut">${dayName(n.at)} ${hm(n.at)} Uhr</span>${who === null || n.emp === who ? `<button class="lnk" data-delnote="${n.id}">Löschen</button>` : ""}</div><p>${esc(n.text)}</p></li>`).join("")}</ul>` : '<p class="mut">Noch keine Notizen. Schreib hier, worauf andere achten sollen.</p>'}<label>Neue Notiz<textarea id="note" rows="2" maxlength="1000">${esc(draft)}</textarea></label><button class="btn pri" data-note>Notiz speichern</button></section>`;
addEventListener("input", e => { if (e.target.id === "note") draft = e.target.value; });
async function onNote(b, id, who) {
  if ("note" in b.dataset) {
    const text = draft.trim(); if (!text) { toast("Bitte erst eine Notiz eingeben.", true); $("#note")?.focus(); return; }
    draft = ""; store.change(s => { (proj(s, id).chat ||= []).push({ id: uid(), emp: who, name: who ? emp(s, who).name : "Admin", at: Date.now(), text }); }); toast("Notiz gespeichert");
  }
  if (b.dataset.delnote) { const n = (proj(store.get(), id).chat || []).find(n => n.id === b.dataset.delnote); if (n && await ask("Notiz löschen?", n.text, [["yes", "Löschen", "st"]]) === "yes") store.change(s => { const p = proj(s, id); p.chat = p.chat.filter(x => x.id !== n.id); }); }
}
async function begin(e, p) {
  const s = store.get(), r = running(s, e), P = proj(s, p), ids = tasksOf(P).map(t => t.id); let how = "pause", done = [];
  const tasks = pick.p === p ? ids.filter(i => pick.set.has(i)) : curTasks(s, e, p);
  if (ids.length && !tasks.length) return say({ error: "Bitte erst mindestens einen Unterpunkt anhaken." });
  if (r && r.proj !== p) { how = await ask("Es läuft noch eine Arbeit", `Du bist gerade auf „${proj(s, r.proj).name}“ eingestempelt.`, [["pause", "Pausieren und wechseln", "pri"], ["out", "Ausstempeln und wechseln"]]); if (!how || how === "no") return false;
    if (how === "out") { done = await askDone(proj(s, r.proj), curTasks(s, e, r.proj), "Ausstempeln und wechseln"); if (!done) return false; } }
  return say(act.start(e, p, how, tasks, done), "Eingestempelt um " + hm(now()) + " Uhr");
}
async function showFile(f, canPrint) {
  let u; try { u = await blobs.url(f); } catch (x) { return toast("Die Datei ist auf diesem Gerät nicht mehr vorhanden.", true); }
  const img = /^image\//.test(f.mime), pdf = f.mime === "application/pdf";
  dialog(`<div class="fhead"><h2>${esc(f.name)}</h2><div class="btns">${canPrint && (img || pdf) ? '<button type="button" class="btn pri" id="prt">Drucken</button>' : ""}<a class="btn" href="${esc(u)}" target="_blank" rel="noopener" ${img || pdf ? "" : `download="${esc(f.name)}"`}>${img || pdf ? "Im neuen Fenster" : "Herunterladen"}</a><button class="btn" value="no">Schließen</button></div></div>
    ${img ? `<img class="fview" src="${esc(u)}" alt="${esc(f.name)}">` : pdf ? `<iframe class="fview" src="${esc(u)}" title="${esc(f.name)}"></iframe>` : "<p>Für diesen Dateityp gibt es keine Vorschau.</p>"}`,
  { cls: "wide", open: d => { const b = $("#prt", d); if (b) b.onclick = () => printFile(u, img, $("iframe.fview", d)); } });
}
function printFile(u, img, frame) {
  try {
    if (!img) { frame.contentWindow.focus(); frame.contentWindow.print(); return; }
    const i = document.createElement("iframe"); i.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.append(i);
    const doc = i.contentDocument; doc.body.style.margin = 0; const im = doc.createElement("img"); im.style.maxWidth = "100%";
    im.onload = () => { i.contentWindow.print(); setTimeout(() => i.remove(), 60000); }; im.src = new URL(u, location.href).href; doc.body.append(im);
  } catch (x) { toast("Bitte über „Im neuen Fenster“ drucken.", true); }
}
const logo = '<img class="logo" src="logo.png" alt="VTK Veranstaltungstechnik Koch">';
const files = (p, label) => p.files.length ? p.files.map(f => `<button class="card row file" data-file="${f.id}"><span class="f">${esc(f.name)}</span><span class="lnk">${label}</span></button>`).join("") : '<p class="mut">Keine Dateien vorhanden.</p>';
const tag = st => st === "run" ? '<span class="tag ok">Läuft</span>' : st === "pause" ? '<span class="tag wa">Pausiert</span>' : "";
const stampBtns = st => st === "run" ? '<button class="btn pa" data-do="pause">Pausieren</button><button class="btn st" data-do="out">Ausstempeln</button>' : st === "pause" ? '<button class="btn go" data-do="start">Fortsetzen</button><button class="btn" data-do="out">Ausstempeln</button>' : '<button class="btn go" data-do="start">Einstempeln</button>';
async function stamp(what, e, p) {
  if (what === "start") return begin(e, p);
  const s = store.get(), P = proj(s, p), c = curTasks(s, e, p); let done = [];
  if (what === "retask") {
    const n = tasksOf(P).map(t => t.id).filter(i => pick.set.has(i)); if (!n.length) return say({ error: "Bitte mindestens einen Unterpunkt anhaken." });
    done = await askDone(P, c.filter(i => !n.includes(i)), "Übernehmen"); return done ? say(act.retask(e, p, n, done), "Unterpunkte geändert") : false;
  }
  if (what === "out") { done = await askDone(P, c, "Ausstempeln"); if (!done) return false; }
  const ok = say(act.stop(e, p, what, done), what === "pause" ? "Arbeit pausiert" : "Ausgestempelt um " + hm(now()) + " Uhr");
  if (ok && what === "out") { pick.p = null; refresh(); }
  return ok;
}
