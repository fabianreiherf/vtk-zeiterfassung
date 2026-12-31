// Ansicht: Terminal im Lager. Startbild ist die Torsteuerung (wie am Display der Blackbox),
// die Zeiterfassung erscheint nur bei Personen, die dafür freigeschaltet sind.
let me = null, page = "start", cur = null, pin = "", sel = null, idle, wrong = 0, lockTill = 0;
const root = $("#root"), IDLE = 45000;
whoami = () => ({ role: "emp", id: me });
const GATE_ON = !SERVER;                // echte Verbindung zur Blackbox folgt, bis dahin am Server ohne Torsteuerung
// ---------- Torsteuerung: NUR NACHGESTELLT, ohne Verbindung zur echten Blackbox ----------
// Später kommen Zustand und Begrüßung von der Blackbox. Sie prüft auch Mastercode und Verriegelung selbst.
const box = { door: "locked", gate: "closed", end: 0 }, MOVE = 12000, DOOR_MS = 120000, ASK_MS = 60000, AFTER_CLOSE = 15000, DEMO_MASTER = "1234";
let hello = null;                       // Begrüßung: { name, id, gate, doorTill, askTill, endAt }
function gate(dir) {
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
  const t = Date.now(); let ch = false;
  if (box.end && t >= box.end) { box.gate = box.gate === "opening" ? "open" : "closed"; box.end = 0; ch = true; if (hello?.gate && box.gate === "closed") hello.endAt = t + AFTER_CLOSE; }
  if (hello?.doorTill && t >= hello.doorTill) { hello.doorTill = 0; ch = true; }
  if (hello?.gate && hello.askTill && t >= hello.askTill && page === "menu") { hello.askTill = 0; me = null; ch = true; }
  if (hello?.endAt && t >= hello.endAt && page === "menu") return logout();
  const c = $("[data-cd]"); if (c && hello) c.textContent = left();
  if (ch && ["start", "menu"].includes(page)) render();
}, 500);
const left = () => { const s = Math.max(0, Math.ceil((hello.doorTill - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${p2(s % 60)}`; };
const GATE = { closed: "Tor ist zu", open: "Tor ist offen", opening: "Tor fährt auf", closing: "Tor fährt zu" };
const gi = up => `<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M4 42V6h52v36M12 14h36M12 22h36${up ? "" : "M12 30h36M12 38h36"}"/></svg>`;
const gateBtns = () => !GATE_ON ? "" : box.door === "locked" ? `<button class="btn gbtn up" data-gate="open">${gi(true)}Tor auf</button><button class="btn gbtn dn" data-gate="close">${gi(false)}Tor zu</button>` : "";
const lock = o => `<svg class="lock ${o ? "un" : ""}" viewBox="0 0 100 100" aria-hidden="true"><path d="${o ? "M32 46V30a18 18 0 0 1 35-6" : "M32 46V32a18 18 0 0 1 36 0v14"}"/><rect x="22" y="46" width="56" height="40" rx="8"/></svg>`;
const go = (p, c = null) => { if (["login", "master"].includes(p)) { pin = ""; sel = null; } page = p; cur = c; pick.p = null; draft = ""; render(); };
function logout() { if (tok) { api("terminal/abmelden", { a: 1 }); tok = null; srv.pull(true); } hello = null; me = sel = null; pin = ""; $$("dialog").forEach(d => d.close()); go("start"); }
function login(id) { me = id; sel = null; pin = ""; wrong = 0; const t = $("#toast"); if (t) t.className = ""; go("menu"); }
// Ohne Bedienung zurück: aus der Zeiterfassung zur Begrüßung (solange das Tor offen ist), sonst zum Startbild
const poke = () => { clearTimeout(idle); if (page === "start" || (page === "menu" && hello?.gate)) return; idle = setTimeout(() => { if (hello?.gate) { $$("dialog").forEach(d => d.close()); me = null; hello.askTill = 0; go("menu"); } else logout(); }, IDLE); };
["pointerdown", "keydown"].forEach(t => addEventListener(t, poke));
// Anmeldung am Server: Chip oder Code prüft der Server, das Terminal bekommt eine kurze Sitzung
let busy = false;
async function enter(body) {
  if (busy) return; busy = true; const r = await api("terminal/anmelden", body); busy = false; if (r.error) { pin = ""; render(); return say(r); }
  if (tok) api("terminal/abmelden", { a: 1 }); $$("dialog").forEach(d => d.close()); tok = r.tok || null; if (tok) await srv.pull(true); greet({ id: r.id, name: r.name, active: !!r.tok }, false); poke();
}
function chip(no) { if (SERVER) return enter({ chip: no }); const e = store.get().employees.find(x => x.chip === no); if (!e) return toast("Dieser Chip ist nicht bekannt.", true); $$("dialog").forEach(d => d.close()); greet(e, false); poke(); }
const longDate = () => new Date(nowMs()).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
const pad = () => `<div class="dots" aria-label="${pin.length} von 4 Ziffern">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? "on" : ""}"></i>`).join("")}</div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "Löschen"].map(k => k === "" ? "<span></span>" : `<button class="btn" data-key="${k}">${k}</button>`).join("")}</div>`;
setInterval(() => { const t = $("[data-time]"); if (t) { t.textContent = hm(nowMs()); $(".date").textContent = longDate(); } }, 5000);
render = () => {
  if (SERVER && !srv.s) { root.innerHTML = `<header class="bar">${logo}</header><main><p class="mut">${srv.need ? esc(srv.info.error) : "Verbindung wird aufgebaut …"}</p></main>`; return; }
  const s = store.get(), who = me && emp(s, me);
  if (me && !who?.active) return logout();
  const bar = `<header class="bar">${logo}<div class="mut">${who ? `${esc(who.name)} <button class="btn sm" data-go="logout">Abmelden</button>` : page === "start" ? (GATE_ON ? GATE[box.gate] : "") : `<span data-clock>${clock()}</span>`}</div></header>`;
  let h = "";
  if (page === "start" && !GATE_ON) h = `<div class="two home"><section><div class="time" data-time>${hm(nowMs())}</div><p class="mut date">${longDate()}</p></section><section class="door chipbox"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="38" cy="60" r="12"/><path d="M62 40a28 28 0 0 1 0 40M78 28a46 46 0 0 1 0 64M94 16a64 64 0 0 1 0 88"/></svg><h1>Chip vorhalten</h1></section></div><button class="btn pri" data-go="login">Ohne Chip anmelden</button>`;
  if (page === "start" && GATE_ON) { const un = box.door !== "locked"; h = `<div class="two home"><section><div class="time" data-time>${hm(nowMs())}</div><p class="mut date">${longDate()}</p><div class="gates">${gateBtns() || '<p class="warnbox">Tor erst bei verriegelter Tür</p>'}</div></section>
    <section class="door">${lock(un)}<h1 class="${un ? "wa" : "ok"}">${un ? "Entriegelt" : "Verriegelt"}</h1><p class="mut">${un ? "Die Tür ist offen" : "Die Tür zum Lager ist zu"}</p></section></div>
    <div class="two foot"><button class="btn" data-go="login">Anmelden</button><button class="btn" data-go="master">Mastercode</button></div>
    <section class="simbox"><p class="mut">Zum Ausprobieren, das echte Tor bewegt sich nicht:</p><div class="btns"><button class="btn sm" data-sim="b">Ben öffnet das Tor</button><button class="btn sm" data-sim="guest">Gast ohne Zeiterfassung öffnet das Tor</button>${un ? '<button class="btn sm" data-sim="lock">Tür wieder verriegeln</button>' : ""}</div></section>`; }
  if (page === "master") h = `<section class="pin"><h1>Mastercode</h1><p class="mut">Öffnet die Tür zum Lager</p>${pad()}<button class="btn sm" data-go="logout">Abbrechen</button><p class="mut small">Testversion: der Code ist ${DEMO_MASTER}</p></section>`;
  if (page === "login") h = `<div class="head"><h1>Anmelden</h1><button class="btn sm" data-go="logout">Zurück</button></div><div class="two"><section class="card chipbox"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="38" cy="60" r="12"/><path d="M62 40a28 28 0 0 1 0 40M78 28a46 46 0 0 1 0 64M94 16a64 64 0 0 1 0 88"/></svg><h2>Chip vorhalten</h2>
      ${SERVER ? "" : `<div class="sim"><p class="mut">Zum Testen ohne Lesegerät:</p><div class="btns">${s.employees.filter(e => e.active && e.chip).slice(0, 3).map(e => `<button class="btn sm" data-chip="${esc(e.chip)}">Chip ${esc(e.name)}</button>`).join("")}</div></div>`}</section>
    <section><h2>Chip vergessen?</h2><div class="names">${s.employees.filter(e => e.active).sort((a, b) => a.name.localeCompare(b.name, "de")).map(e => `<button class="card" data-name="${e.id}">${esc(e.name)}</button>`).join("")}</div></section></div>`;
  if (page === "pin") { const e = emp(s, sel); h = `<section class="pin"><h1>${esc(e.name)}</h1><p class="mut">Bitte deinen Code eingeben</p>${pad()}<button class="btn sm" data-go="login">Zurück zu den Namen</button>${SERVER ? "" : `<p class="mut small">Testversion: der Code ist ${esc(e.code)}</p>`}</section>`; }
  if (page === "menu") { if (!hello) return logout(); const r = me && running(s, me), ps = me ? paused(s, me).filter(p => may(who, p.id)) : [], un = box.door !== "locked", door = hello.doorTill && !un;
    h = `<div class="hi"><h1>Hallo ${esc(hello.name.split(" ")[0])}!</h1><p class="mut">${un ? "Tür ist entriegelt" : hello.gate ? GATE[box.gate] : "Schön, dass du da bist"}</p>${un ? '<p class="wa">Schiebetür beim Verlassen schließen</p>' : ""}</div>
    <div class="gates big3" ${GATE_ON ? "" : "hidden"}>${un ? '<p class="warnbox">Die Garage kann erst geschlossen werden, wenn die Schiebetür geschlossen und verriegelt ist.</p>' : gateBtns().replace("</button><button", `</button>${door ? `<button class="btn pri gbtn" data-door>${lock(true)}Tür öffnen<span data-cd>${left()}</span></button>` : ""}<button`)}</div>
    ${me ? `<button class="btn pri huge" data-go="list">${r || ps.length ? "Zeiterfassung" : "Zeiterfassung<small>Möchtest du stempeln?</small>"}</button>` : hello.gate && hello.id ? '<button class="btn" data-go="login">Für die Zeiterfassung bitte neu anmelden</button>' : ""}
    ${r ? `<button class="card row" data-proj="${r.proj}"><span class="f"><span class="mut">Eingestempelt seit ${hm(r.start)}</span><b>${esc(proj(s, r.proj).name)}</b></span>${tag("run")}</button>` : ""}${ps.map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><span class="mut">Bisher ${dur(sum(of(s, me, p.id)))}</span><b>${esc(p.name)}</b></span>${tag("pause")}</button>`).join("")}${me ? "" : '<button class="btn sm end" data-go="logout">Fertig</button>'}${un ? '<section class="simbox"><button class="btn sm" data-sim="lock">Zum Ausprobieren: Tür wieder verriegeln</button></section>' : ""}`; }
  if (page === "list") { const l = openFor(s, me); h = `<div class="head"><h1>Worauf stempelst du?</h1><button class="btn sm" data-go="menu">Zurück</button></div><div class="stack plist">${l.map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><b>${esc(p.name)}</b><span class="mut">${esc(p.type)}${p.files.length ? ` · ${p.files.length} ${p.files.length === 1 ? "Datei" : "Dateien"}` : ""}${noteCount(p)}</span></span>${tag(stateOf(s, me, p.id)) || '<span class="lnk">Auswählen</span>'}</button>`).join("") || '<p class="mut">Dir ist zurzeit kein offenes Projekt zugeteilt.</p>'}</div>`; }
  if (page === "proj") { const p = proj(s, cur); if (!openFor(s, me).includes(p)) return go("list"); const st = stateOf(s, me, cur), r = running(s, me), T = tasksOf(p).length; initPick(s, me, cur);
    h = `<div class="head"><h1>${esc(p.name)}</h1><button class="btn sm" data-go="list">Zurück</button></div>${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}<div class="pgrid ${T ? "" : "plain"}">${T ? checks(s, me, p) : ""}<div class="mid stack"><section class="card clock">${tag(st) || '<span class="tag">Nicht eingestempelt</span>'}<div class="big">${live(s, today(s, me, cur))}</div><p class="mut">heute auf diesem Projekt${st === "run" ? `, eingestempelt seit ${hm(r.start)}` : ""}</p><div class="btns col">${stampBtns(st)}</div></section><section class="stack"><h2>Dateien</h2>${files(p, "Ansehen, drucken")}</section></div>${chat(p, me)}</div>`; }
  const top0 = root.dataset.p === page + cur ? $("main")?.scrollTop : 0;
  root.innerHTML = bar + `<main class="p-${page}">${h}</main>`; root.dataset.p = page + cur; $("main").scrollTop = top0 || 0;
  const ul = $(".chat ul"); if (ul) ul.scrollTop = ul.scrollHeight;       // neueste Notiz zeigen
  poke();
};
function key(k) {
  if (Date.now() < lockTill) return toast("Zu viele Versuche. Bitte kurz warten.", true);
  if (k === "Löschen") pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
  if (pin.length === 4 && SERVER) { render(); return enter({ emp: sel, code: pin }); }
  if (pin.length === 4) {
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
  if ("door" in d) { box.door = "unlocked"; hello.doorTill = 0; toast("Tür ist entriegelt"); render(); }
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
