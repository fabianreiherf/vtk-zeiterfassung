// Ansicht: App für Mitarbeiter
const root = $("#root"), MEKEY = "vtk-zeit-ich";
let me = null, tab = "home", cur = null; if (!SERVER) try { me = localStorage.getItem(MEKEY); } catch (x) {}
whoami = () => ({ role: "emp", id: me });
const setMe = v => { me = v; try { v ? localStorage.setItem(MEKEY, v) : localStorage.removeItem(MEKEY); } catch (x) {} };
const go = (t, c = null) => { tab = t; cur = c; pick.p = null; draft = ""; render(); scrollTo(0, 0); };
render = () => {
  if (SERVER) { me = srv.me; if (!srv.s) {
    if (!srv.need || $("#kp")) return; if (FERN) return FERN.weg();
    root.innerHTML = `<header class="bar">${logo}</header><main><h1>Handy verbinden</h1><p class="mut">Gib den Verbindungscode ein, den du vom Admin bekommst. Danach bleibt die App auf deinen Namen angemeldet.</p><form id="kp" class="stack"><label>Verbindungscode<input name="c" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn pri">Verbinden</button></form></main>`; return; } }
  const s = store.get(), who = me && emp(s, me);
  if (!who || !who.active) {
    if (me) setMe(null); if ($("#lg")) return;
    root.innerHTML = `<header class="bar">${logo}</header><main><h1>Anmelden</h1><p class="mut">Das machst du nur einmal, danach bleibt die App auf deinen Namen angemeldet.</p><form id="lg" class="stack"><label>Name<select name="n">${s.employees.filter(e => e.active).map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join("")}</select></label><label>Code<input name="c" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label><button class="btn pri">Anmelden</button><p class="mut small">Testversion: Anna 1111, Ben 2222, Clara 3333</p></form></main>`;
    return;
  }
  let h = "";
  // Tor und Tür, nur mit Recht vom Admin
  const T = s.tor, torBox = !T ? "" : `<section class="card stack torapp"><div><h2>${T.tor ? T.tuer ? "Tor und Tür" : "Tor" : "Tür"}</h2><p class="mut">${T.up ? [T.tor && { closed: "Tor ist zu", open: "Tor ist offen", opening: "Tor fährt auf", closing: "Tor fährt zu", between: "Tor steht halb offen" }[T.gate], { locked: "Tür verriegelt", unlocked: "Tür entriegelt" }[T.door]].filter(Boolean).join(" · ") : ""}</p></div>${T.probe ? '<p class="wa small">Probebetrieb, kein echtes Tor</p>' : ""}${!T.up ? '<p class="mut">Die Torsteuerung ist gerade nicht erreichbar.</p>' : `<div class="btns even">${!T.tor ? "" : /ing$/.test(T.gate) ? '<button class="btn st" data-tor="stop">Stopp</button>' : '<button class="btn go" data-tor="open">Tor auf</button><button class="btn st" data-tor="close">Tor zu</button>'}</div>${T.tuer ? '<button class="btn pri" data-tor="door">Tür entriegeln</button>' : ""}`}</section>`;
  if (tab === "home") { const r = running(s, me), ps = paused(s, me).filter(p => may(who, p.id));
    h = (r ? `<section class="card clock"><span class="tag ok">Läuft seit ${hm(r.start)}</span><h2>${esc(proj(s, r.proj).name)}</h2><div class="big">${live(s, today(s, me, r.proj))}</div>${r.tasks?.length ? `<p>${esc(taskNames(proj(s, r.proj), r.tasks))}</p>` : ""}<p class="mut">heute auf diesem Projekt</p><div class="btns even" data-p="${r.proj}">${stampBtns("run")}</div><button class="lnk pad" data-proj="${r.proj}">${tasksOf(proj(s, r.proj)).length ? "Unterpunkte ändern, Dateien" : "Dateien und Hinweise"}</button></section>` : `<section class="card clock"><h2>Du bist nicht eingestempelt</h2><p class="mut">Wähle ein Projekt oder eine Arbeit aus.</p></section>`)
      + `<button class="btn pri" data-tab="list">${r ? "Anderes Projekt wählen" : "Projekt wählen"}</button>`
      + (ps.length ? `<h2>Pausiert</h2>${ps.map(p => `<section class="card stack"><div><b>${esc(p.name)}</b><div class="mut">bisher ${dur(sum(of(s, me, p.id)))}${curTasks(s, me, p.id).length ? " · " + esc(taskNames(p, curTasks(s, me, p.id))) : ""}</div></div><div class="btns even" data-p="${p.id}">${stampBtns("pause")}</div></section>`).join("")}` : "") + torBox; }
  if (tab === "list") h = `<h1>Projekte</h1>${openFor(s, me).map(p => `<button class="card row" data-proj="${p.id}"><span class="f"><b>${esc(p.name)}</b><span class="mut">${esc(p.type)}${p.files.length ? ` · ${p.files.length} ${p.files.length === 1 ? "Datei" : "Dateien"}` : ""}${noteCount(p)}</span></span>${tag(stateOf(s, me, p.id))}</button>`).join("") || '<p class="mut">Dir ist zurzeit kein offenes Projekt zugeteilt.</p>'}`;
  if (tab === "proj") { const p = proj(s, cur); if (!openFor(s, me).includes(p)) return go("list"); const st = stateOf(s, me, cur); initPick(s, me, cur);
    h = `<button class="lnk back" data-tab="list">Alle Projekte</button><h1>${esc(p.name)}</h1><p class="mut">${esc(p.type)}</p>${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}${tasksOf(p).length ? checks(s, me, p) : ""}<section class="card clock">${tag(st)}<div class="big">${live(s, today(s, me, cur))}</div><p class="mut">heute auf diesem Projekt</p><div class="btns even" data-p="${p.id}">${stampBtns(st)}</div></section><h2>Dateien</h2>${files(p, "Öffnen")}${chat(p, me)}`; }
  if (tab === "times") { const l = of(s, me).sort((a, b) => b.start - a.start), days = [...new Set(l.map(e => dayKey(e.start)))];
    h = `<h1>Meine Zeiten</h1>${days.map(k => { const d = l.filter(e => dayKey(e.start) === k), ps = [...new Set(d.map(e => e.proj))]; return `<section class="card stack"><div class="row"><b class="f">${dayName(d[0].start)}</b><b>${live(s, d)}</b></div>${ps.map(p => `<div>${esc(proj(s, p)?.name)}<div class="mut">${d.filter(e => e.proj === p).sort((a, b) => a.start - b.start).map(span).join(" · ")}</div></div>`).join("")}</section>`; }).join("") || '<p class="mut">Noch keine Zeiten gestempelt.</p>'}`; }
  root.innerHTML = `<header class="bar">${logo}<div class="mut">${esc(who.name)} <button class="btn sm" data-tab="logout">Abmelden</button></div></header><main class="stack">${h}</main><nav class="tabs">${[["home", "Start"], ["list", "Projekte"], ["times", "Meine Zeiten"]].map(([t, n]) => `<button data-tab="${t}" ${t === tab || (t === "list" && tab === "proj") ? 'aria-current="page"' : ""}>${n}</button>`).join("")}</nav>`;
};
root.addEventListener("submit", async e => { e.preventDefault(); const f = e.target; if (SERVER) { if (say(await api("handy/verbinden", { code: f.c.value }))) { go("home"); srv.pull(true); } return; } const x = emp(store.get(), f.n.value); if (x && x.code === f.c.value) { setMe(x.id); go("home"); } else { f.c.value = ""; toast("Der Code stimmt nicht.", true); } });
root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  onNote(b, cur, me);
  if (d.tab === "logout") { if (SERVER) { if (await ask("Handy abmelden?", FERN ? "Zum Anmelden brauchst du danach einen neuen Link vom Admin." : "Zum Anmelden brauchst du danach einen neuen Verbindungscode vom Admin.", [["yes", "Abmelden", "st"]]) !== "yes") return; await api("abmelden", { a: 1 }); return srv.pull(true); } setMe(null); go("home"); } else if (d.tab) go(d.tab);
  if (d.tor) {
    const [t, x, k] = { open: ["Tor jetzt öffnen?", "Das Tor fährt sofort auf, auch wenn du nicht dort bist.", "Tor öffnen"], close: ["Tor jetzt schließen?", "Bitte nur, wenn du siehst oder sicher weißt, dass niemand im Tor steht und nichts im Weg ist.", "Tor schließen"], door: ["Tür entriegeln?", "Die Tür zum Lager lässt sich danach öffnen, auch wenn du nicht dort bist.", "Tür entriegeln"], stop: [] }[d.tor];
    if (t && await ask(t, x, [["yes", k, "pri"]]) !== "yes") return; b.disabled = true; say(await api("handy/tor", { act: d.tor }), { open: "Tor fährt auf", close: "Tor fährt zu", stop: "Tor gestoppt", door: "Tür ist entriegelt" }[d.tor]); await srv.pull(true); for (let i = 1; i < 11; i++) setTimeout(() => srv.pull(), i * 2000); return;   // kurz öfter nachsehen, damit der Zustand stimmt
  }
  if (d.proj) go("proj", d.proj);
  if (d.do) { if (await stamp(d.do, me, b.closest("[data-p]")?.dataset.p || cur) && d.do === "start") go("home"); }
  if (d.file) showFile(proj(store.get(), cur).files.find(f => f.id === d.file), true);
});
root.addEventListener("change", e => onCheck(e, me));
boot();
