// Ansicht: Terminal im Lager. Startbild ist die Torsteuerung (wie am Display der Blackbox),
// die Zeiterfassung erscheint nur bei Personen, die dafür freigeschaltet sind.
let me = null, page = "start", cur = null, pin = "", sel = null, idle, wrong = 0, lockTill = 0;
const root = $("#root"), IDLE = 45000;
whoami = () => ({ role: "emp", id: me });
const gateOn = () => !SERVER || box.on;   // am Server nur, wenn eine Blackbox eingerichtet ist
// ---------- Torsteuerung. Testversion: nur nachgestellt. Am Server: Zustand und Begrüßung kommen von der Blackbox (applyTor), ----------
// die auch Mastercode und Verriegelung selbst prüft.
const box = { door: "locked", gate: "closed", end: 0, on: false, probe: false, up: !SERVER, sc: 0, ml: 4 }, MOVE = 12000, DOOR_MS = 120000, ASK_MS = 60000, AFTER_CLOSE = 15000, DEMO_MASTER = "1234";
let hello = null;                       // Begrüßung: { name, id, gate, doorTill, askTill, endAt }
function applyTor(o) {
  const b0 = JSON.stringify([box, hello?.gate && [hello.hid, hello.zeit, hello.spaet, hello.dd, hello.doorTill > 0]]), h = o.hallo;
  Object.assign(box, { on: o.on, probe: !!o.probe, up: !!o.up, door: o.door || "unknown", sc: o.sc || 0, ml: o.ml || 4, gate: o.mv === 1 ? "opening" : o.mv === 2 ? "closing" : o.gate === "open" ? "open" : o.gate === "closed" ? "closed" : "unknown" });
  const sc = $("[data-sc]"); if (sc) sc.textContent = box.sc;
  if (h) {
    if (hello?.gate && hello.hid === h.hid) Object.assign(hello, pickH(h));
    else if (told !== h.hid) {
      told = h.hid;
      if (me || page === "pin" || page === "master") toast(`${h.name || "Jemand"} hat das Tor geöffnet`);           // wer gerade bedient, wird nicht unterbrochen
      else { wake(); $$("dialog").forEach(d => d.close()); hello = { gate: true, id: null, hid: h.hid, name: h.name, gr: h.gr, ...pickH(h) }; return go("menu"); }
    }
  } else if (hello?.gate) { if (page === "menu" && !me) { hello = null; return go("start"); } hello.gate = false; }
  const c = $("[data-cd]"); if (c && hello?.doorTill) c.textContent = left();
  const b1 = JSON.stringify([box, hello?.gate && [hello.hid, hello.zeit, hello.spaet, hello.dd, hello.doorTill > 0]]).replace(/"sc":\d+/, "");
  if (["start", "menu"].includes(page) && (b0.replace(/"sc":\d+/, "") !== b1 || !!sc !== box.sc > 0)) render();
}
let told = null; const pickH = h => ({ zeit: h.zeit, spaet: h.spaet, dd: h.dd, gf: h.gf, doorTill: h.auth ? Date.now() + h.auth * 1000 : 0 });
const torCmd = async b => { const r = await api("terminal/tor", b); say(r); return r; };
// Dunkel schalten nach einer Minute auf dem Startbild. Die erste Berührung weckt nur.
// Ruhebild wie am Display der Blackbox: großes Logo, darunter Uhrzeit und Datum. Wandert alle 5 Minuten ein paar Punkte gegen Einbrennen.
const ruhe = document.createElement("div"); ruhe.id = "ruhe"; ruhe.innerHTML = '<img src="logo.svg" alt="VTK Veranstaltungstechnik Koch"><p class="ru"></p><p class="rd"></p><p class="rt">Zum Starten tippen</p>'; document.body.append(ruhe);
const ruheUhr = () => { const n = nowMs(), k = Math.floor(n / 300000) % 9, x = [0, 8, 8, 0, -8, -8, -8, 0, 8][k], y = [0, 0, 6, 6, 6, 0, -6, -6, -6][k]; $(".ru", ruhe).textContent = hm(n); $(".rd", ruhe).textContent = longDate(); ruhe.style.setProperty("--x", x); ruhe.style.setProperty("--y", y); }; setInterval(ruheUhr, 5000);
let dark; const wake = () => { clearTimeout(dark); const was = document.body.classList.contains("dunkel"); document.body.classList.remove("dunkel"); if (SERVER) dark = setTimeout(() => { if (page === "start") { ruheUhr(); document.body.classList.add("dunkel"); } }, 60000); return was; };
["pointerdown", "click"].forEach(t => addEventListener(t, e => { if (document.body.classList.contains("dunkel") || wake.skip) { e.stopPropagation(); e.preventDefault(); wake.skip = e.type === "pointerdown"; wake(); } }, true)); addEventListener("keydown", wake, true); wake();
function gate(dir) {
  if (SERVER) return torCmd({ op: "gate", dir });
  if (box.door !== "locked") return toast("Erst die Tür verriegeln, dann lässt sich das Tor bedienen.", true);
  box.gate = dir === "open" ? "opening" : "closing"; box.end = Date.now() + MOVE; if (hello) hello.endAt = 0;
  toast(dir === "open" ? "Tor fährt auf" : "Tor fährt zu"); render();
}
function greet(e, viaGate) {            // e: Mitarbeiter oder { name } ohne Zeiterfassung
  const t = Date.now(); hello = { name: e.name, id: e.active ? e.id : null, gate: viaGate, doorTill: viaGate ? t + DOOR_MS : 0, askTill: viaGate ? t + ASK_MS : 0, endAt: 0 };
  if (viaGate) { box.gate = "opening"; box.end = t + MOVE; }
  login(hello.id);
}
setInterval(() => {
  if (SERVER) { const c = $("[data-cd]"); if (c && hello) c.textContent = left(); return; }
  const t = Date.now(); let ch = false;
  if (box.end && t >= box.end) { box.gate = box.gate === "opening" ? "open" : "closed"; box.end = 0; ch = true; if (hello?.gate && box.gate === "closed") hello.endAt = t + AFTER_CLOSE; }
  if (hello?.doorTill && t >= hello.doorTill) { hello.doorTill = 0; ch = true; }
  if (hello?.gate && hello.askTill && t >= hello.askTill && page === "menu") { hello.askTill = 0; me = null; ch = true; }
  if (hello?.endAt && t >= hello.endAt && page === "menu") return logout();
  const c = $("[data-cd]"); if (c && hello) c.textContent = left();
  if (ch && ["start", "menu"].includes(page)) render();
}, 500);
const left = () => { const s = Math.max(0, Math.ceil((hello.doorTill - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${p2(s % 60)}`; };
const GATE = { closed: "Tor ist zu", open: "Tor ist offen", opening: "Tor fährt auf", closing: "Tor fährt zu", unknown: "" };
// Torsymbol: solange das Tor fährt, laufen die Lamellen langsam mit. Die negative Verzögerung hält die Bewegung beim Neuzeichnen im Takt.
const gi = up => { const run = box.gate === (up ? "opening" : "closing"), id = up ? "gu" : "gd";
  return `<svg class="tor ${run ? "run" : ""}" viewBox="0 0 60 44" aria-hidden="true"><clipPath id="${id}"><path d="M8 9h44v35H8z"/></clipPath><path d="M4 42V6h52v36"/><g clip-path="url(#${id})"><path class="lam" ${run ? `style="animation-delay:-${Date.now() % 3200}ms"` : ""} d="M12 14h36M12 22h36${up && !run ? "" : "M12 30h36M12 38h36"}"/></g></svg>`; };
// Schloss: der Bügel schwenkt einmal auf, wenn die Tür gerade entriegelt wurde
let doorWas = null, doorAt = 0; const AUF = 900, doorNote = () => { if (box.door === "unlocked" && doorWas && doorWas !== "unlocked") doorAt = Date.now(); doorWas = box.door; };
const lockNew = () => { const t = Date.now() - doorAt; return t < AUF ? `<svg class="lock un auf" style="--d:-${t}ms" ` : '<svg class="lock un" '; };
// Aufteilung von Startbild und Begrüßung: a = drei kleinere Felder, b = Knöpfe rechts untereinander, c = groß
// Am Server kommt die Auswahl aus der Verwaltung, in der Testversion gibt es Knöpfe dafür
let form = "a"; if (!SERVER) try { form = localStorage.getItem("vtk-aufteilung") || "a"; } catch {}
const setForm = k => { if (!k || k === form) return; form = document.body.dataset.bild = k; render(); }; document.body.dataset.bild = form;
const formBtns = () => `<div class="btns formen"><span class="mut">Aufteilung:</span>${[["a", "Drei Felder"], ["b", "Balken"], ["c", "Groß"]].map(([k, n]) => `<button class="btn sm ${form === k ? "pri" : ""}" data-form="${k}">${n}</button>`).join("")}</div>`;
const probeBox = (s, un) => `${!box.probe ? "" : `<section class="simbox"><div class="simkopf"><p class="mut"><b class="wa">Probebetrieb.</b> Kein echtes Tor angeschlossen, der Mastercode ist 1234. Zum Ausprobieren:</p></div><div class="btns">${s.employees.filter(e => e.active).slice(0, 3).map(e => `<button class="btn sm" data-pr="hallo" data-pe="${e.id}">${esc(e.name.split(" ")[0])} öffnet das Tor</button>`).join("")}<button class="btn sm" data-pr="hallo">Gast öffnet das Tor</button>${un ? '<button class="btn sm" data-pr="lock">Tür wieder verriegeln</button>' : ""}<button class="btn sm" data-pr="sched">Zeitplan schließt das Tor</button><button class="btn sm" data-pr="aus">Verbindung fällt aus</button></div></section>`}`;
// Die drei großen Felder: Tor auf, Tür, Tor zu. Ist die Tür offen, sind die Torfelder grau (außer die Person darf es trotzdem).
const tiles = (mid, warn) => { if (!gateOn() || !box.up) return ""; const un = box.door === "unlocked", no = un && !(hello?.gate && hello.gf) ? "disabled" : "";
  return `<div class="gtiles"><button class="btn gtile up" data-gate="open" ${no}>${gi(true)}<div class="tx">Tor auf</div></button>${un ? `<div class="gtile open">${lock(true).replace("<svg class=\"lock un\" ", lockNew())}<div class="tx"><b>Tür ist offen</b>${no ? `<span>${warn}</span>` : ""}</div></div>` : mid}<button class="btn gtile dn" data-gate="close" ${no}>${gi(false)}<div class="tx">Tor zu</div></button></div>`; };
const state2 = () => `${box.up && box.door !== "unknown" ? `<span class="pill ${box.door === "unlocked" ? "wa" : "ok"}">${lock(box.door === "unlocked")}${box.door === "unlocked" ? "Entriegelt" : "Verriegelt"}</span>` : ""}${box.up && GATE[box.gate] ? `<span class="pill">${GATE[box.gate]}</span>` : ""}`;
const lock = o => `<svg class="lock ${o ? "un" : ""}" viewBox="0 0 100 100" aria-hidden="true"><path d="M32 52V32a18 18 0 0 1 36 0v14"/><rect x="22" y="46" width="56" height="40" rx="8"/></svg>`;
const go = (p, c = null) => { if (p === "start") wake(); if (["login", "master", "admpin"].includes(p)) { pin = ""; sel = null; } page = p; cur = c; pick.p = null; draft = ""; render(); };
// Verwaltung am Terminal: dieselbe Seite wie sonst, eingebettet und mit der eigenen Anmeldung
async function verwaltung(code) {
  if (busy) return; if (SERVER) { busy = true; const r = await api("terminal/verwaltung", { code }); busy = false; if (r.code) return go("admpin"); if (!say(r)) { pin = ""; return render(); } }
  clearTimeout(idle); page = "admin"; const d = document.createElement("div"); d.id = "verw"; d.innerHTML = `<div class="vkopf"><b>Verwaltung</b><span class="mut">${esc(emp(store.get(), me).name)}</span><button class="btn sm" data-vzu>Verwaltung schließen</button></div><div class="vrahmen"><iframe src="admin.html" title="Verwaltung"></iframe></div>`; document.body.append(d); $("[data-vzu]", d).onclick = () => vtkTerminal.zu(false);
}
window.vtkTerminal = { tok: () => tok, zu: raus => { if (!$("#verw")) return; $("#verw").remove(); if (raus) return logout(); go("list"); srv.pull(true); poke(); } };
function logout() { $("#verw")?.remove(); if (tok) { api("terminal/abmelden", { a: 1 }); tok = null; srv.pull(true); } hello = null; me = sel = null; pin = ""; $$("dialog").forEach(d => d.close()); go("start"); }
function login(id) { me = id; sel = null; pin = ""; wrong = 0; const t = $("#toast"); if (t) t.className = ""; go("menu"); }
// Ohne Bedienung zurück: aus der Zeiterfassung zur Begrüßung (solange das Tor offen ist), sonst zum Startbild
const poke = () => { clearTimeout(idle); if (page === "start" || page === "admin" || (page === "menu" && hello?.gate)) return; idle = setTimeout(() => { if (hello?.gate) { $$("dialog").forEach(d => d.close()); me = null; hello.askTill = 0; if (tok) { api("terminal/abmelden", { a: 1 }); tok = null; srv.pull(true); } go("menu"); } else logout(); }, IDLE); };
["pointerdown", "keydown"].forEach(t => addEventListener(t, poke));
// Anmeldung am Server: Chip oder Code prüft der Server, das Terminal bekommt eine kurze Sitzung
let busy = false;
async function enter(body) {
  if (busy) return; busy = true; const r = await api("terminal/anmelden", body); busy = false; if (r.error) { pin = ""; render(); return say(r); }
  if (tok) api("terminal/abmelden", { a: 1 }); $$("dialog").forEach(d => d.close()); tok = r.tok || null; if (tok) await srv.pull(true); greet({ id: r.id, name: r.name, active: !!r.tok }, false); poke();
}
function chip(no) { if (SERVER) return enter({ chip: no }); const e = store.get().employees.find(x => x.chip === no); if (!e) return toast("Dieser Chip ist nicht bekannt.", true); $$("dialog").forEach(d => d.close()); greet(e, false); poke(); }
const longDate = () => new Date(nowMs()).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
const need = () => page === "master" ? box.ml : 4;
const sched = () => box.sc > 0 ? `<div class="warnbox sched"><span>Zeitplan: Das Tor schließt in <b data-sc>${box.sc}</b> Sekunden.</span><button class="btn sm" data-skip>Heute nicht schließen</button></div>` : "";
const pad = () => `<div class="dots" aria-label="${pin.length} von ${need()} Ziffern">${Array.from({ length: need() }, (_, i) => i).map(i => `<i class="${i < pin.length ? "on" : ""}"></i>`).join("")}</div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "Löschen"].map(k => k === "" ? "<span></span>" : `<button class="btn" data-key="${k}">${k}</button>`).join("")}</div>`;
setInterval(() => { const t = $("[data-time]"); if (t) { t.textContent = hm(nowMs()); $(".date").textContent = longDate(); } }, 5000);
render = () => {
  if (SERVER && !srv.s) { root.innerHTML = `<header class="bar">${logo}</header><main><p class="mut">${srv.need ? esc(srv.info.error) : "Verbindung wird aufgebaut …"}</p></main>`; return; }
  doorNote();
  const s = store.get(), who = me && emp(s, me); if (page === "admin" && who?.active) return;
  if (me && !who?.active) return logout();
  const bar = `<header class="bar">${logo}<div class="mut">${who ? `${esc(who.name)} <button class="btn sm" data-go="logout">Abmelden</button>` : page === "start" ? (gateOn() ? state2() : "") : `<span data-clock>${clock()}</span>`}</div></header>`;
  let h = "";
  if (page === "start" && !gateOn()) h = `<div class="two home"><section><div class="time" data-time>${hm(nowMs())}</div><p class="mut date">${longDate()}</p></section><section class="door chipbox"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="38" cy="60" r="12"/><path d="M62 40a28 28 0 0 1 0 40M78 28a46 46 0 0 1 0 64M94 16a64 64 0 0 1 0 88"/></svg><h1>Chip vorhalten</h1></section></div><button class="btn pri" data-go="login">Ohne Chip anmelden</button>`;
  if (page === "start" && gateOn()) { const un = box.door === "unlocked"; h = `<div class="top"><div class="time" data-time>${hm(nowMs())}</div><p class="mut date" ${box.sc > 0 ? "hidden" : ""}>${longDate()}</p>${sched()}</div>
    ${box.up ? tiles(`<button class="btn pri gtile" data-go="master">${lock(true)}<div class="tx">Tür entriegeln<span>mit Mastercode</span></div></button>`, "Tor erst bei verriegelter Tür") : `<div class="gtiles"><p class="warnbox">${box.probe ? "So sieht es aus, wenn die Verbindung zur Torsteuerung ausfällt. In 10 Sekunden ist sie wieder da." : "Keine Verbindung zur Torsteuerung. Tastatur und Chips am Tor funktionieren trotzdem."} Stempeln geht weiter.</p></div>`}
    <div class="foot"><button class="btn" data-go="login">Anmelden</button></div>
    ${SERVER ? probeBox(s, un) : `<section class="simbox"><div class="simkopf"><p class="mut">Zum Ausprobieren, das echte Tor bewegt sich nicht:</p>${formBtns()}</div><div class="btns"><button class="btn sm" data-sim="b">Ben öffnet das Tor</button><button class="btn sm" data-sim="guest">Gast ohne Zeiterfassung öffnet das Tor</button>${un ? '<button class="btn sm" data-sim="lock">Tür wieder verriegeln</button>' : ""}</div></section>`}`; }
  if (page === "master") h = `<section class="pin"><h1>Mastercode</h1><p class="mut">Öffnet die Tür zum Lager</p>${pad()}<button class="btn sm" data-go="logout">Abbrechen</button>${SERVER ? "" : `<p class="mut small">Testversion: der Code ist ${DEMO_MASTER}</p>`}</section>`;
  if (page === "login") h = `<div class="head"><h1>Anmelden</h1><button class="btn sm" data-go="logout">Zurück</button></div><div class="two"><section class="card chipbox"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="38" cy="60" r="12"/><path d="M62 40a28 28 0 0 1 0 40M78 28a46 46 0 0 1 0 64M94 16a64 64 0 0 1 0 88"/></svg><h2>Chip vorhalten</h2>
      ${SERVER ? "" : `<div class="sim"><p class="mut">Zum Testen ohne Lesegerät:</p><div class="btns">${s.employees.filter(e => e.active && e.chip).slice(0, 3).map(e => `<button class="btn sm" data-chip="${esc(e.chip)}">Chip ${esc(e.name)}</button>`).join("")}</div></div>`}</section>
    <section><h2>Chip vergessen?</h2><div class="names">${s.employees.filter(e => e.active).sort((a, b) => a.name.localeCompare(b.name, "de")).map(e => `<button class="card" data-name="${e.id}">${esc(e.name)}</button>`).join("")}</div></section></div>`;
  if (page === "admpin") h = `<section class="pin"><h1>Verwaltung</h1><p class="mut">Bitte zur Sicherheit deinen Code eingeben</p>${pad()}<button class="btn sm" data-go="list">Zurück</button></section>`;
  if (page === "pin") { const e = emp(s, sel); h = `<section class="pin"><h1>${esc(e.name)}</h1><p class="mut">Bitte deinen Code eingeben</p>${pad()}<button class="btn sm" data-go="login">Zurück zu den Namen</button>${SERVER ? "" : `<p class="mut small">Testversion: der Code ist ${esc(e.code)}</p>`}</section>`; }
  if (page === "menu") { if (!hello) return logout(); const r = me && running(s, me), ps = me ? paused(s, me).filter(p => may(who, p.id)) : [], un = box.door === "unlocked", door = hello.doorTill && !un, showG = gateOn() && (!SERVER || box.up);
    h = `<div class="hi"><h1>${esc(hello.gr || (hello.name ? `Hallo ${hello.name.split(" ")[0]}!` : "Hallo!"))}</h1><p class="mut">${un ? "" : hello.gate && GATE[box.gate] ? GATE[box.gate] : "Schön, dass du da bist"}</p>${un ? '<p class="wa">Schiebetür beim Verlassen schließen</p>' : ""}</div>
    ${sched()}${showG ? tiles(door ? `<button class="btn pri gtile" data-door>${lock(true)}<div class="tx">Tür öffnen<span data-cd>${left()}</span></div></button>` : "", "Die Garage kann erst zu, wenn die Schiebetür verriegelt ist.") : ""}
    <div class="foot">${me ? '<button class="btn pri" data-go="list">Zeiterfassung</button>' : hello.gate && hello.zeit ? '<button class="btn pri" data-zeit>Zeiterfassung: Möchtest du stempeln?</button>' : hello.gate && (hello.id || hello.spaet) ? '<button class="btn" data-go="login">Zeiterfassung: Bitte neu anmelden</button>' : ""}${me ? "" : '<button class="btn" data-go="logout">Fertig</button>'}</div>
    ${r ? `<button class="card row" data-proj="${r.proj}"><span class="f"><span class="mut">Eingestempelt seit ${hm(r.start)}</span><b>${esc(proj(s, r.proj).name)}</b></span>${tag("run")}</button>` : ""}${ps.map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><span class="mut">Bisher ${dur(sum(of(s, me, p.id)))}</span><b>${esc(p.name)}</b></span>${tag("pause")}</button>`).join("")}${un && !SERVER ? '<section class="simbox"><button class="btn sm" data-sim="lock">Zum Ausprobieren: Tür wieder verriegeln</button></section>' : ""}${un && box.probe ? '<section class="simbox"><button class="btn sm" data-pr="lock">Zum Ausprobieren: Tür wieder verriegeln</button></section>' : ""}`; }
  if (page === "list") { const l = openFor(s, me); h = `<div class="head"><h1>Worauf stempelst du?</h1><div class="btns">${who.adm ? '<button class="btn sm" data-verw>Verwaltung</button>' : ""}<button class="btn sm" data-go="menu">Zurück</button></div></div><div class="stack plist">${l.map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><b>${esc(p.name)}</b><span class="mut">${esc(p.type)}${p.files.length ? ` · ${p.files.length} ${p.files.length === 1 ? "Datei" : "Dateien"}` : ""}${noteCount(p)}</span></span>${tag(stateOf(s, me, p.id)) || '<span class="lnk">Auswählen</span>'}</button>`).join("") || '<p class="mut">Dir ist zurzeit kein offenes Projekt zugeteilt.</p>'}</div>`; }
  if (page === "proj") { const p = proj(s, cur); if (!openFor(s, me).includes(p)) return go("list"); const st = stateOf(s, me, cur), r = running(s, me), T = tasksOf(p).length; initPick(s, me, cur);
    h = `<div class="head"><h1>${esc(p.name)}</h1><button class="btn sm" data-go="list">Zurück</button></div>${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}<div class="pgrid ${T ? "" : "plain"}">${T ? checks(s, me, p) : ""}<div class="mid stack"><section class="card clock">${tag(st) || '<span class="tag">Nicht eingestempelt</span>'}<div class="big">${live(s, today(s, me, cur))}</div><p class="mut">heute auf diesem Projekt${st === "run" ? `, eingestempelt seit ${hm(r.start)}` : ""}</p><div class="btns col">${stampBtns(st)}</div></section><section class="stack"><h2>Dateien</h2>${files(p, "Ansehen, drucken")}</section></div>${chat(p, me)}</div>`; }
  const top0 = root.dataset.p === page + cur ? $("main")?.scrollTop : 0;
  root.innerHTML = bar + `<main class="p-${page}">${h}</main>`; root.dataset.p = page + cur; $("main").scrollTop = top0 || 0;
  const ul = $(".chat ul"); if (ul) ul.scrollTop = ul.scrollHeight;       // neueste Notiz zeigen
  poke();
};
async function master() { if (busy) return; busy = true; const r = await torCmd({ op: "pin", pin }); busy = false; pin = ""; if (page === "master") r.error ? render() : go("start"); }
async function zeit() { if (busy) return; busy = true; const r = await api("terminal/anmelden", { tor: hello.hid }); busy = false; if (!say(r)) return render(); tok = r.tok; await srv.pull(true); me = r.id; go("list"); }
function key(k) {
  if (busy) return;
  if (Date.now() < lockTill) return toast("Zu viele Versuche. Bitte kurz warten.", true);
  if (k === "Löschen") pin = pin.slice(0, -1); else if (pin.length < need()) pin += k;
  if (pin.length === need() && SERVER) { render(); if (page === "master") return master(); if (page === "admpin") return verwaltung(pin); return enter({ emp: sel, code: pin }); }
  if (!SERVER && pin.length === 4) {
    if (page === "master") { if (pin === DEMO_MASTER) { pin = ""; wrong = 0; box.door = "unlocked"; go("start"); return toast("Tür ist entriegelt"); } }
    else if (emp(store.get(), sel)?.code === pin) return greet(emp(store.get(), sel), false);
    pin = ""; if (++wrong >= 5) { wrong = 0; lockTill = Date.now() + 30000; } toast("Der Code stimmt nicht.", true); }
  render();
}
root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  onNote(b, cur, me);
  if (d.go === "logout") logout(); else if (d.go) go(d.go);
  if (d.gate) gate(d.gate);
  if ("verw" in d) verwaltung(); if ("zeit" in d) zeit(); if ("skip" in d) torCmd({ op: "skip" }); if ("door" in d && SERVER) torCmd({ op: "door" });
  if ("door" in d && !SERVER) { box.door = "unlocked"; hello.doorTill = 0; toast("Tür ist entriegelt"); render(); }
  if (d.form) { setForm(d.form); try { localStorage.setItem("vtk-aufteilung", form); } catch {} }
  if (d.pr) torCmd({ op: "sim", was: d.pr, emp: d.pe || "" });
  if (d.sim === "lock") { box.door = "locked"; render(); } else if (d.sim) greet(d.sim === "guest" ? { name: "Gast" } : emp(store.get(), d.sim) || store.get().employees[0], true);
  if (d.chip) chip(d.chip); if (d.name) { sel = d.name; pin = ""; go("pin"); } if (d.key) key(d.key); if (d.proj) go("proj", d.proj);
  if (d.do) stamp(d.do, me, cur);
  if (d.file) showFile(proj(store.get(), cur).files.find(f => f.id === d.file), true);
});
root.addEventListener("change", e => onCheck(e, me));
// USB-Chipleser melden sich wie eine Tastatur: schnelle Ziffernfolge plus Enter.
let buf = "", bt = 0;
addEventListener("keydown", e => {
  if (e.target.matches?.("input,textarea")) return;
  const t = Date.now(); if (t - bt > 120) buf = ""; bt = t;
  if (/^[0-9A-Fa-f]$/.test(e.key)) { buf += e.key; }
  else if (e.key === "Enter" && buf.length >= 6) { e.preventDefault(); const n = buf; buf = ""; pin = ""; chip(n); }
});
boot();
if (SERVER) { const es = new EventSource("/api/strom"); es.onmessage = m => { const o = JSON.parse(m.data); if (o.bild) setForm(o.bild); if (o.tor) applyTor(o.tor); if (o.ev) { wake(); toast(o.ev.title + (o.ev.text ? ". " + o.ev.text : ""), ["warn", "err"].includes(o.ev.k)); } }; es.onerror = () => { if (box.on) applyTor({ on: true, up: false, probe: box.probe }); }; }
