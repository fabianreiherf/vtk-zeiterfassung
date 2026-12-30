// Ansicht: Terminal im Lager
let me = null, page = "start", cur = null, pin = "", sel = null, idle, wrong = 0, lockTill = 0;
const root = $("#root"), IDLE = 45000;
const go = (p, c = null) => { page = p; cur = c; pick.p = null; draft = ""; render(); };
function logout() { me = sel = null; pin = ""; $$("dialog").forEach(d => d.close()); go("start"); }
function login(id) { me = id; sel = null; pin = ""; wrong = 0; const t = $("#toast"); if (t) t.className = ""; go("menu"); }
const poke = () => { clearTimeout(idle); if (me || sel) idle = setTimeout(logout, IDLE); };
["pointerdown", "keydown"].forEach(t => addEventListener(t, poke));
function chip(no) { const e = store.get().employees.find(x => x.active && x.chip === no); if (!e) return toast("Dieser Chip ist nicht bekannt.", true); $$("dialog").forEach(d => d.close()); login(e.id); poke(); }
render = () => {
  const s = store.get(), who = me && emp(s, me);
  if (me && !who?.active) return logout();
  const bar = `<header class="bar">${logo}<div class="mut">${who ? `${esc(who.name)} <button class="btn sm" data-go="logout">Abmelden</button>` : `<span data-clock>${clock()}</span>`}</div></header>`;
  let h = "";
  if (page === "start") h = `<div class="two"><section class="card chipbox"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="38" cy="60" r="12"/><path d="M62 40a28 28 0 0 1 0 40M78 28a46 46 0 0 1 0 64M94 16a64 64 0 0 1 0 88"/></svg><h1>Chip vorhalten</h1>
      <div class="sim"><p class="mut">Zum Testen ohne Lesegerät:</p><div class="btns">${s.employees.filter(e => e.active && e.chip).slice(0, 3).map(e => `<button class="btn sm" data-chip="${esc(e.chip)}">Chip ${esc(e.name)}</button>`).join("")}</div></div></section>
    <section><h2>Chip vergessen?</h2><div class="names">${s.employees.filter(e => e.active).sort((a, b) => a.name.localeCompare(b.name, "de")).map(e => `<button class="card" data-name="${e.id}">${esc(e.name)}</button>`).join("")}</div></section></div>`;
  if (page === "pin") { const e = emp(s, sel); h = `<section class="pin"><h1>${esc(e.name)}</h1><p class="mut">Bitte deinen Code eingeben</p><div class="dots" aria-label="${pin.length} von 4 Ziffern">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? "on" : ""}"></i>`).join("")}</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "Löschen"].map(k => k === "" ? "<span></span>" : `<button class="btn" data-key="${k}">${k}</button>`).join("")}</div><button class="btn sm" data-go="logout">Zurück zu den Namen</button><p class="mut small">Testversion: der Code ist ${esc(e.code)}</p></section>`; }
  if (page === "menu") { const r = running(s, me), ps = paused(s, me); h = `<h1>Hallo ${esc(who.name.split(" ")[0])}</h1><button class="btn pri huge" data-go="list">Zeiterfassung</button>
    ${r ? `<button class="card row" data-proj="${r.proj}"><span class="f"><span class="mut">Eingestempelt seit ${hm(r.start)}</span><b>${esc(proj(s, r.proj).name)}</b></span>${tag("run")}</button>` : ""}${ps.map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><span class="mut">Bisher ${dur(sum(of(s, me, p.id)))}</span><b>${esc(p.name)}</b></span>${tag("pause")}</button>`).join("")}`; }
  if (page === "list") { const l = s.projects.filter(p => p.status === "open"); h = `<div class="head"><h1>Worauf stempelst du?</h1><button class="btn sm" data-go="menu">Zurück</button></div><div class="stack">${l.map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><b>${esc(p.name)}</b><span class="mut">${esc(p.type)}${p.files.length ? ` · ${p.files.length} ${p.files.length === 1 ? "Datei" : "Dateien"}` : ""}${noteCount(p)}</span></span>${tag(stateOf(s, me, p.id)) || '<span class="lnk">Auswählen</span>'}</button>`).join("") || '<p class="mut">Zurzeit gibt es keine offenen Projekte.</p>'}</div>`; }
  if (page === "proj") { const p = proj(s, cur); if (!p || p.status !== "open") return go("list"); const st = stateOf(s, me, cur), r = running(s, me), T = tasksOf(p).length; initPick(s, me, cur);
    h = `<div class="head"><h1>${esc(p.name)}</h1><button class="btn sm" data-go="list">Zurück</button></div>${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}<div class="two">${T ? checks(s, me, p) : ""}<section class="card clock">${tag(st) || '<span class="tag">Nicht eingestempelt</span>'}<div class="big">${live(s, today(s, me, cur))}</div><p class="mut">heute auf diesem Projekt${st === "run" ? `, eingestempelt seit ${hm(r.start)}` : ""}</p><div class="btns col">${stampBtns(st)}</div></section>${T ? "</div>" : ""}<section class="stack"><h2>Dateien</h2><div class="${T ? "filegrid" : "stack"}">${files(p, "Ansehen, drucken")}</div></section>${T ? "" : "</div>"}${chat(p, me)}`; }
  root.innerHTML = bar + `<main>${h}</main>`; poke();
};
function key(k) {
  if (Date.now() < lockTill) return toast("Zu viele Versuche. Bitte kurz warten.", true);
  if (k === "Löschen") pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
  if (pin.length === 4) { if (emp(store.get(), sel)?.code === pin) return login(sel); pin = ""; if (++wrong >= 5) { wrong = 0; lockTill = Date.now() + 30000; } toast("Der Code stimmt nicht.", true); }
  render();
}
root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  onNote(b, cur, me);
  if (d.go === "logout") logout(); else if (d.go) go(d.go);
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
render();
