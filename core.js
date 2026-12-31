// VTK-Zeiterfassung: Datenzugriff und gemeinsame Oberfläche. Die Regeln stehen in regeln.js.
// SERVER (modus.js): true = Daten vom Server-PC, false = Testversion, Daten nur in diesem Browser.
const KEY = "vtk-zeit-demo-1", VIEW = document.body.className.replace("v-", "");
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dur = m => `${Math.floor(m / 60)}:${p2(m % 60)} h`;
const sum = l => l.reduce((a, e) => a + mins(e), 0);
const today = (s, e, p) => of(s, e, p).filter(x => dayKey(x.start) === dayKey(nowMs()) || x.end == null);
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
const demo = {
  get() {
    try { const t = localStorage.getItem(KEY); if (t) return upgrade(JSON.parse(t)); } catch (x) { if (mem) return mem; }
    if (mem) return mem;
    const d = demoData(); store.put(d); return d;
  },
  put(s) { mem = s; try { localStorage.setItem(KEY, JSON.stringify(s)); mem = null; } catch (x) { /* privater Modus: nur im Arbeitsspeicher */ } },
  change(fn) { const s = store.get(); const r = fn(s); if (r && r.error) return r; store.put(s); refresh(); return r; },
  async op(name, args) { return store.change(s => { const r = runOp(s, name, args, whoami()); if (name === "empSave" && !r.error && args.code) emp(s, r.id).code = args.code; (r.files || []).forEach(blobs.del); return r; }) || {}; },
  async upload(p, f) { const id = uid(); try { await blobs.put(id, f); } catch (x) { return { error: "Die Datei konnte nicht gespeichert werden." }; } return store.op("fileAdd", { p, id, name: f.name, mime: f.type || "application/octet-stream" }); },
  reset() { try { localStorage.removeItem(KEY); } catch (x) {} mem = null; try { indexedDB.deleteDatabase("vtk-zeit-dateien"); } catch (x) {} },
};
// Server: get() liefert den zuletzt geholten Stand, jede Aktion läuft über den Server-PC
const FERN = globalThis.VTK_FERN || null;                       // Handy über den Vermittler (handy/start.js), sonst direkt beim Server
let tok = null, ptr = 0;                                       // tok: Anmeldung am Terminal
async function api(path, body, raw) {
  if (FERN) {
    try { const r = await FERN.frage({ m: body ? "POST" : "GET", p: path }, body ? raw ? new Uint8Array(await body.arrayBuffer()) : new TextEncoder().encode(JSON.stringify(body)) : null); offline(false); return { ...(r.o.j || { error: "Der Server hat nicht richtig geantwortet." }), http: r.o.s }; }
    catch { offline(true); return { error: "Der PC ist gerade nicht erreichbar. Bitte prüfe gleich, ob es gespeichert wurde.", http: 0 }; }
  }
  const h = { "X-VTK": "1", "X-Ansicht": VIEW }; if (tok) h["X-Sitzung"] = tok; if (body && !raw) h["Content-Type"] = "application/json";
  try {
    const r = await fetch("/api/" + path, { method: body ? "POST" : "GET", headers: h, body: body ? raw ? body : JSON.stringify(body) : undefined, cache: "no-store", credentials: "same-origin" });
    offline(false); const j = await r.json().catch(() => ({ error: "Der Server hat nicht richtig geantwortet." })); j.http = r.status; return j;
  } catch (x) { offline(true); return { error: "Keine Verbindung zum Server.", http: 0 }; }
}
function offline(on) { let el = $("#net"); if (!on) return el?.remove(); if (!el) { el = document.createElement("div"); el.id = "net"; el.setAttribute("role", "alert"); el.textContent = "Keine Verbindung zum Server. Gerade kann nicht gestempelt werden."; document.body.prepend(el); } }
const srv = {
  s: null, v: "", me: null, info: {}, need: false,
  get() { return srv.s; },
  async pull(force) {
    const r = await api(`stand?v=${force ? "" : srv.v}`);
    if (r.http === 401) { const first = !srv.need; srv.need = true; srv.s = null; srv.v = ""; srv.me = null; srv.info = r; if (first || force) refresh(); return; }
    if (r.error || r.gleich) return;
    clockOff = Math.abs(r.now - Date.now()) > 2000 ? r.now - Date.now() : 0; srv.need = false; srv.s = r.s; srv.v = r.v; srv.me = r.me; srv.info = r.info || {};
    while (ptr && Date.now() - ptr < 1500) await new Promise(ok => setTimeout(ok, 50));   // nicht mitten in einem Fingertipp neu zeichnen
    refresh();
  },
  async op(name, args) { const r = await api("aktion", { name, args }); await srv.pull(true); return r; },
  async upload(p, f) { const r = await api(`datei?p=${encodeURIComponent(p)}&name=${encodeURIComponent(f.name)}`, f, true); await srv.pull(true); return r; },
};
const store = SERVER ? srv : demo;
addEventListener("pointerdown", () => ptr = Date.now(), true); addEventListener("pointerup", () => setTimeout(() => ptr = 0, 0), true);
function boot() {
  if (!SERVER) return render();
  srv.pull(true); setInterval(() => document.hidden || srv.pull(), FERN ? 15000 : VIEW === "app" ? 10000 : 4000);
  document.addEventListener("visibilitychange", () => document.hidden || srv.pull());
}
let whoami = () => ({ role: "admin" });                        // jede Ansicht setzt hier, wer gerade handelt (nur Testversion)
const blobs = {
  mem: new Map(),
  db() { return new Promise((ok, no) => { const r = indexedDB.open("vtk-zeit-dateien", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async run(mode, fn) { const db = await blobs.db(); try { return await new Promise((ok, no) => { const t = db.transaction("f", mode), q = fn(t.objectStore("f")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } },
  put(id, b) { return blobs.run("readwrite", s => s.put(b, id)); },
  del(id) { return blobs.run("readwrite", s => s.delete(id)).catch(() => {}); },
  async url(f) {
    if (FERN) { if (blobs.mem.has(f.id)) return blobs.mem.get(f.id); toast("Datei wird geladen …"); const r = await FERN.frage({ m: "GET", p: "datei/" + f.id }); if (r.o.s !== 200) throw new Error("fehlt"); const u = URL.createObjectURL(new Blob([r.data], { type: r.o.t })); blobs.mem.set(f.id, u); return u; }
    if (SERVER) return `/api/datei/${f.id}?ansicht=${VIEW}${tok ? "&t=" + tok : ""}`; if (f.url) return f.url; if (blobs.mem.has(f.id)) return blobs.mem.get(f.id); const b = await blobs.run("readonly", s => s.get(f.id)); if (!b) throw new Error("fehlt"); const u = URL.createObjectURL(b); blobs.mem.set(f.id, u); return u; },
};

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
// ---------- Oberfläche ----------
let render = () => {};
// Neu zeichnen, ohne eine angefangene Notiz oder den Cursor zu verlieren
function refresh() {
  const a = document.activeElement, on = a?.id === "note", x = on && a.selectionStart; render();
  if (on) { const n = $("#note"); if (n) { n.focus({ preventScroll: true }); n.setSelectionRange(x, x); } }
}
addEventListener("storage", e => { if (!SERVER && (e.key === KEY || e.key === null)) refresh(); });
addEventListener("pageshow", e => { if (e.persisted) refresh(); });
const live = (s, l) => `<span data-live="${l.map(x => x.id).join(" ")}">${dur(sum(l))}</span>`;
setInterval(() => { const s = store.get(); if (!s) return; $$("[data-live]").forEach(el => { const ids = el.dataset.live.split(" "); el.textContent = dur(sum(s.entries.filter(x => ids.includes(x.id)))); }); $$("[data-clock]").forEach(el => el.textContent = clock()); }, 5000);
const clock = () => `${dayName(nowMs())} ${hm(nowMs())}`;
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
const checks = (s, e, p) => { const st = stateOf(s, e, p.id); return `<section class="stack"><h2>${st === "run" ? "Daran arbeitest du" : "Woran arbeitest du?"}</h2><div class="checks">${tasksOf(p).map(t => { const [k, tx] = taskState(s, p, t); return `<label class="check"><input type="checkbox" data-task="${t.id}" ${pick.set.has(t.id) ? "checked" : ""}><span class="f">${esc(t.name)}${k === "open" ? "" : `<small>${dot(k)}${esc(tx)}</small>`}</span></label>`; }).join("")}</div>${st === "run" ? `<button class="btn pri" data-do="retask" ${same([...pick.set], curTasks(s, e, p.id)) ? "hidden" : ""}>Auswahl übernehmen</button>` : ""}</section>`; };
function onCheck(ev, e) {
  const i = ev.target.dataset?.task; if (!i) return; pick.set[ev.target.checked ? "add" : "delete"](i);
  const b = $("[data-do=retask]"); if (b) b.hidden = same([...pick.set], curTasks(store.get(), e, pick.p));
}
// Notizen zum Projekt: who = Mitarbeiter-ID oder null für den Admin
let draft = "";
const noteCount = p => { const n = (p.chat || []).length; return n ? ` · ${n} ${n === 1 ? "Notiz" : "Notizen"}` : ""; };
// Notizen aus älteren Versionen haben noch keine Farbe: dann nach der Reihenfolge im Projekt
const noteColor = (p, n) => (n.c ?? [...new Set(p.chat.filter(x => x.emp).map(x => x.emp))].indexOf(n.emp)) % 10;
const chat = (p, who) => `<section class="stack chat"><h2>Notizen zum Projekt</h2>${(p.chat || []).length ? `<ul>${p.chat.map(n => `<li class="${n.emp ? "c" + noteColor(p, n) : ""}"><div class="nh"><b>${esc(n.name)}${(n.emp ?? null) === who ? " (du)" : ""}</b><span class="mut">${dayName(n.at)} ${hm(n.at)} Uhr</span>${who === null || n.emp === who ? `<button class="lnk" data-delnote="${n.id}">Löschen</button>` : ""}</div><p>${esc(n.text)}</p></li>`).join("")}</ul>` : '<p class="mut">Noch keine Notizen. Schreib hier, worauf andere achten sollen.</p>'}<label>Neue Notiz<textarea id="note" rows="2" maxlength="1000">${esc(draft)}</textarea></label><button class="btn pri" data-note>Notiz speichern</button></section>`;
addEventListener("input", e => { if (e.target.id === "note") draft = e.target.value; });
async function onNote(b, id, who) {
  if ("note" in b.dataset) {
    const text = draft.trim(); if (!text) { toast("Bitte erst eine Notiz eingeben.", true); $("#note")?.focus(); return; }
    draft = ""; const r = await store.op("noteAdd", { p: id, text }); if (r.error) { draft = text; refresh(); } say(r, "Notiz gespeichert");
  }
  if (b.dataset.delnote) { const n = (proj(store.get(), id).chat || []).find(n => n.id === b.dataset.delnote); if (n && await ask("Notiz löschen?", n.text, [["yes", "Löschen", "st"]]) === "yes") say(await store.op("noteDel", { p: id, id: n.id })); }
}
async function begin(e, p) {
  const s = store.get(), r = running(s, e), P = proj(s, p), ids = tasksOf(P).map(t => t.id); let how = "pause", done = [];
  const tasks = pick.p === p ? ids.filter(i => pick.set.has(i)) : curTasks(s, e, p);
  if (ids.length && !tasks.length) return say({ error: "Bitte erst mindestens einen Unterpunkt anhaken." });
  if (r && r.proj !== p) { how = await ask("Es läuft noch eine Arbeit", `Du bist gerade auf „${proj(s, r.proj).name}“ eingestempelt.`, [["pause", "Pausieren und wechseln", "pri"], ["out", "Ausstempeln und wechseln"]]); if (!how || how === "no") return false;
    if (how === "out") { done = await askDone(proj(s, r.proj), curTasks(s, e, r.proj), "Ausstempeln und wechseln"); if (!done) return false; } }
  return say(await store.op("start", { p, prev: how, tasks, done }), "Eingestempelt um " + hm(now()) + " Uhr");
}
async function showFile(f, canPrint) {
  let u; try { u = await blobs.url(f); } catch (x) { return toast(FERN ? "Die Datei konnte gerade nicht geladen werden." : "Die Datei ist auf diesem Gerät nicht mehr vorhanden.", true); }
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
const logo = `<img class="logo" src="${FERN ? FERN.basis : ""}logo.png" alt="VTK Veranstaltungstechnik Koch">`;
const files = (p, label) => p.files.length ? p.files.map(f => `<button class="card row file" data-file="${f.id}"><span class="f">${esc(f.name)}</span><span class="lnk">${label}</span></button>`).join("") : '<p class="mut">Keine Dateien vorhanden.</p>';
const tag = st => st === "run" ? '<span class="tag ok">Läuft</span>' : st === "pause" ? '<span class="tag wa">Pausiert</span>' : "";
const stampBtns = st => st === "run" ? '<button class="btn pa" data-do="pause">Pausieren</button><button class="btn st" data-do="out">Ausstempeln</button>' : st === "pause" ? '<button class="btn go" data-do="start">Fortsetzen</button><button class="btn" data-do="out">Ausstempeln</button>' : '<button class="btn go" data-do="start">Einstempeln</button>';
async function stamp(what, e, p) {
  if (what === "start") return begin(e, p);
  const s = store.get(), P = proj(s, p), c = curTasks(s, e, p); let done = [];
  if (what === "retask") {
    const n = tasksOf(P).map(t => t.id).filter(i => pick.set.has(i)); if (!n.length) return say({ error: "Bitte mindestens einen Unterpunkt anhaken." });
    done = await askDone(P, c.filter(i => !n.includes(i)), "Übernehmen"); return done ? say(await store.op("retask", { p, tasks: n, done }), "Unterpunkte geändert") : false;
  }
  if (what === "out") { done = await askDone(P, c, "Ausstempeln"); if (!done) return false; }
  const ok = say(await store.op("stop", { p, reason: what, done }), what === "pause" ? "Arbeit pausiert" : "Ausgestempelt um " + hm(now()) + " Uhr");
  if (ok && what === "out") { pick.p = null; refresh(); }
  return ok;
}
