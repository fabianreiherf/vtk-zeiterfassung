// Ansicht: Verwaltung für den Admin (PC und Handy)
const root = $("#root");
let tab = "home", cur = null, filt = "open", rep = { by: "proj", id: null };
const go = (t, c = null) => { tab = t; cur = c; draft = ""; render(); scrollTo(0, 0); };
const lt = t => t == null ? "" : `${dayKey(t)}T${hm(t)}`;
// Sortieren der Zeiten über die Spaltenköpfe, getrennt für Projektseite und Auswertung
const sorts = { proj: { k: "day", d: -1 }, rep: { k: "name", d: 1 } };
const sth = (t, k, label, c = "") => { const o = sorts[t], on = o.k === k; return `<th class="${c}" ${on ? `aria-sort="${o.d > 0 ? "ascending" : "descending"}"` : ""}><button class="sort" data-sort="${t}:${k}">${label}<i aria-hidden="true">${on ? (o.d > 0 ? "▲" : "▼") : "▲▼"}</i></button></th>`; };
const sorted = (t, l) => { const { k, d } = sorts[t], c = (a, b) => a.localeCompare(b, "de"), f = { name: (a, b) => c(a.name, b.name), day: (a, b) => a.start - b.start, tasks: (a, b) => c(a.tn, b.tn), dur: (a, b) => a.min - b.min }[k]; return [...l].sort((a, b) => d * f(a, b) || a.start - b.start); };
const field = (l, i) => `<label>${l}${i}</label>`;
const okBtns = (t = "Speichern") => `<div class="btns end"><button class="btn" value="no">Abbrechen</button><button class="btn pri" value="ok">${t}</button></div>`;
const entryRows = (s, l, edit) => l.map(e => `<tr><td>${esc(emp(s, e.emp)?.name)}</td><td>${dayName(e.start)}</td><td>${esc(taskNames(proj(s, e.proj), e.tasks)) || "–"}</td><td>${span(e)}${e.changed ? ' <span class="tag">korrigiert</span>' : ""}</td><td class="r">${live(s, [e])}</td>${edit ? `<td class="r"><button class="lnk" data-entry="${e.id}">Ändern</button></td>` : ""}</tr>`).join("");
render = () => {
  if (SERVER && !srv.s) {
    if (!srv.need || $("#lg")) return; const neu = srv.info.einrichten;
    root.innerHTML = `<main class="stack">${logo}${neu && !srv.info.lokal ? "<h1>Noch nicht eingerichtet</h1><p>Lege das Admin-Passwort bitte zuerst direkt am Terminal-PC fest.</p>" : `<h1>${neu ? "Admin-Passwort festlegen" : "Verwaltung"}</h1>${neu ? '<p class="mut">Mindestens 10 Zeichen. Mit diesem Passwort öffnest du die Verwaltung am PC und am Handy.</p>' : ""}<form id="lg" class="stack">${field("Passwort", `<input type="password" name="pw" autocomplete="${neu ? "new" : "current"}-password">`)}${neu ? field("Passwort wiederholen", '<input type="password" name="pw2" autocomplete="new-password">') : ""}<button class="btn pri">${neu ? "Festlegen" : "Anmelden"}</button></form>`}</main>`; return; }
  const s = store.get(); let h = "";
  if (tab === "home") { const r = s.entries.filter(e => e.end == null), t = s.entries.filter(e => dayKey(e.start) === dayKey(nowMs()) || e.end == null), pz = s.employees.flatMap(e => paused(s, e.id).map(p => [e, p]));
    h = `<h1>Übersicht</h1><div class="tiles"><div class="card"><span class="mut">Gerade eingestempelt</span><b>${r.length}</b></div><div class="card"><span class="mut">Stunden heute</span><b>${live(s, t)}</b></div><div class="card"><span class="mut">Offene Projekte</span><b>${s.projects.filter(p => p.status === "open").length}</b></div></div>
    <h2>Gerade eingestempelt</h2><div class="tw"><table><thead><tr><th>Mitarbeiter</th><th>Projekt</th><th>Unterpunkte</th><th>Seit</th><th class="r">Dauer</th></tr></thead><tbody>${r.map(e => `<tr><td>${esc(emp(s, e.emp).name)}</td><td><button class="lnk" data-open="${e.proj}">${esc(proj(s, e.proj).name)}</button></td><td>${esc(taskNames(proj(s, e.proj), e.tasks)) || "–"}</td><td>${dayKey(e.start) !== dayKey(nowMs()) ? dayName(e.start) + " " : ""}${hm(e.start)} ${mins(e) > 720 ? '<span class="tag wa">über 12 h, vergessen?</span>' : ""}</td><td class="r">${live(s, [e])}</td></tr>`).join("") || '<tr><td colspan="5" class="mut">Zurzeit ist niemand eingestempelt.</td></tr>'}</tbody></table></div>
    ${pz.length ? `<h2>Pausiert</h2><div class="tw"><table><thead><tr><th>Mitarbeiter</th><th>Projekt</th><th class="r">Bisher</th></tr></thead><tbody>${pz.map(([e, p]) => `<tr><td>${esc(e.name)}</td><td>${esc(p.name)}</td><td class="r">${dur(sum(of(s, e.id, p.id)))}</td></tr>`).join("")}</tbody></table></div>` : ""}${SERVER ? serverBox() : ""}`; }
  if (tab === "projects") { const l = s.projects.filter(p => p.status === filt);
    h = `<div class="head"><h1>Projekte und Arbeiten</h1><button class="btn pri" data-act="newproj">Neu anlegen</button></div><div class="head"><div class="seg">${[["open", "Offen"], ["closed", "Abgeschlossen"]].map(([v, n]) => `<button data-filt="${v}" aria-pressed="${v === filt}">${n}</button>`).join("")}</div><button class="lnk" data-act="tpl">Standard-Unterpunkte bearbeiten</button></div><div class="stack">${l.map(p => { const w = s.entries.filter(e => e.proj === p.id && e.end == null).map(e => emp(s, e.emp).name), [k, tx] = projState(s, p); return `<button class="card row" data-open="${p.id}">${dot(k)}<span class="f"><b>${esc(p.name)}</b>${tx ? `<span>${tx}</span>` : ""}<span class="mut">${esc(p.type)} · ${p.files.length} ${p.files.length === 1 ? "Datei" : "Dateien"}${noteCount(p)}${w.length ? ` · eingestempelt: ${esc(w.join(", "))}` : ""}</span></span><b>${live(s, of(s, null, p.id))}</b></button>`; }).join("") || `<p class="mut">${filt === "open" ? "Keine offenen Projekte. Lege oben eins an." : "Noch kein Projekt abgeschlossen."}</p>`}</div>`; }
  if (tab === "proj") { const p = proj(s, cur); if (!p) return go("projects"); const o = p.status === "open", l = sorted("proj", of(s, null, cur).map(e => ({ e, name: emp(s, e.emp)?.name || "", start: e.start, tn: taskNames(p, e.tasks), min: mins(e) }))).map(x => x.e);
    h = `<button class="lnk back" data-tab="projects">Alle Projekte</button><div class="head"><div><h1>${esc(p.name)}</h1><p class="mut">${esc(p.type)} · ${o ? "offen" : "abgeschlossen am " + dateLong(p.closedAt)}</p></div><div class="btns"><button class="btn" data-act="editproj">Bearbeiten</button>${o ? '<button class="btn pri" data-act="close">Abschließen</button>' : '<button class="btn" data-act="reopen">Wieder öffnen</button><button class="btn pri" data-act="report">Zur Auswertung</button>'}</div></div>${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}
    <div class="head"><h2>Unterpunkte${tasksOf(p).length ? ` <span class="mut">${tasksOf(p).filter(t => t.done).length} von ${tasksOf(p).length} erledigt</span>` : ""}</h2><button class="btn sm" data-act="tasks">Unterpunkte bearbeiten</button></div>${tasksOf(p).length ? `<div class="tasks">${tasksOf(p).map(t => { const [k, tx] = taskState(s, p, t); return `<div class="row">${dot(k)}<span class="f"><b>${esc(t.name)}</b><span class="mut">${esc(tx)}</span></span>${o ? `<button class="lnk" data-tdone="${t.id}">${t.done ? "Wieder öffnen" : "Abhaken"}</button>` : ""}</div>`; }).join("")}</div>` : '<p class="mut">Keine Unterpunkte. Mitarbeiter stempeln direkt auf das Projekt.</p>'}
    <div class="head"><h2>Dateien</h2><label class="btn sm up">Datei hinzufügen<input type="file" id="up" multiple></label></div>${p.files.map(f => `<div class="card row"><button class="f lnk left" data-file="${f.id}">${esc(f.name)}</button><button class="lnk" data-delfile="${f.id}">Löschen</button></div>`).join("") || '<p class="mut">Noch keine Dateien. Mitarbeiter sehen sie am Terminal und in der App.</p>'}
    <div class="head"><h2>Gestempelte Zeiten</h2><button class="btn sm" data-act="addentry">Zeit nachtragen</button></div><div class="tw"><table><thead><tr>${sth("proj", "name", "Mitarbeiter")}${sth("proj", "day", "Tag")}${sth("proj", "tasks", "Unterpunkte")}<th>Zeit</th>${sth("proj", "dur", "Dauer", "r")}<th></th></tr></thead><tbody>${entryRows(s, l, 1) || '<tr><td colspan="6" class="mut">Noch keine Zeiten.</td></tr>'}</tbody>${l.length ? `<tfoot><tr><td colspan="4">Gesamt</td><td class="r">${live(s, l)}</td><td></td></tr></tfoot>` : ""}</table></div>${chat(p, null)}`; }
  if (tab === "people") h = `<div class="head"><h1>Mitarbeiter</h1><button class="btn pri" data-act="newemp">Neu anlegen</button></div><div class="stack">${[...s.employees].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name, "de")).map(e => `<button class="card row" data-emp="${e.id}"><span class="f"><b>${esc(e.name)}</b><span class="mut">${e.chip ? "Chip " + esc(e.chip) : "Kein Chip"}${SERVER ? ` · ${e.phones ? (e.phones === 1 ? "1 Handy verbunden" : e.phones + " Handys verbunden") : "kein Handy verbunden"}` : ""}</span></span>${e.active ? '<span class="lnk">Bearbeiten</span>' : '<span class="tag">Ohne Zeiterfassung</span>'}</button>`).join("")}</div>`;
  if (tab === "report") { const isP = rep.by === "proj", opts = isP ? [...s.projects].sort((a, b) => (b.status === "closed") - (a.status === "closed")) : s.employees; if (!opts.some(o => o.id === rep.id)) rep.id = opts[0]?.id;
    const r = report(s), mx = Math.max(1, ...r.groups.map(g => g.min)), o = opts.find(x => x.id === rep.id);
    h = `<div class="head noprint"><h1>Auswertung</h1><div class="btns"><button class="btn" data-act="print">Drucken oder PDF</button><button class="btn" data-act="csv">Für Excel (CSV)</button></div></div><div class="pick noprint"><div class="seg">${[["proj", "Nach Projekt"], ["emp", "Nach Mitarbeiter"]].map(([v, n]) => `<button data-by="${v}" aria-pressed="${v === rep.by}">${n}</button>`).join("")}</div><select id="rsel" aria-label="Auswahl">${opts.map(x => `<option value="${x.id}" ${x.id === rep.id ? "selected" : ""}>${esc(x.name)}${isP && x.status === "open" ? " (offen)" : ""}</option>`).join("")}</select></div>
    <div class="onlyprint">${logo}</div>${!o ? "" : `<div class="rh"><h2>${esc(o.name)}</h2><p class="mut">${r.list.length ? `${dateLong(r.from)} bis ${dateLong(r.to)}` : "Keine Zeiten"}${isP ? ` · ${o.type} · ${o.status === "closed" ? "abgeschlossen am " + dateLong(o.closedAt) : "noch offen"}` : ""}</p></div>
    <div class="sumrow"><div class="card"><span class="mut">Gesamt</span><div class="big">${dur(r.min)}</div></div><div class="card f bars">${r.groups.map(g => `<div class="barrow"><span>${esc(g.name)}</span><i><u style="width:${100 * g.min / mx}%"></u></i><b>${dur(g.min)}</b></div>`).join("") || '<p class="mut">Hier wurde noch nichts gestempelt.</p>'}</div></div>${r.byTask.length ? `<div class="card bars"><div><b>Stunden je Unterpunkt</b><div class="mut small">Wurde auf mehrere Unterpunkte gleichzeitig gestempelt, ist die Zeit gleichmäßig aufgeteilt.</div></div>${r.byTask.map(([n, m]) => `<div class="barrow"><span>${esc(n)}</span><i><u style="width:${100 * m / Math.max(1, ...r.byTask.map(x => x[1]))}%"></u></i><b>${dur(m)}</b></div>`).join("")}</div>` : ""}
    <div class="tw"><table><thead><tr>${sth("rep", "name", isP ? "Mitarbeiter" : "Projekt")}${sth("rep", "day", "Tag")}${sth("rep", "tasks", "Unterpunkte")}<th>Gestempelt</th>${sth("rep", "dur", "Dauer", "r")}</tr></thead><tbody>${sorted("rep", r.rows).map(x => `<tr><td>${esc(x.name)}</td><td>${dayName(x.start)}</td><td>${esc(x.tn) || "–"}</td><td>${x.l.map(span).join(" · ")}</td><td class="r">${dur(x.min)}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="4">Gesamt</td><td class="r">${dur(r.min)}</td></tr></tfoot></table></div>`}`; }
  const T = [["home", "Übersicht"], ["projects", "Projekte"], ["people", "Mitarbeiter"], ["report", "Auswertung"]];
  root.innerHTML = `<nav class="side">${logo}${T.map(([t, n]) => `<button data-tab="${t}" ${t === tab || (t === "projects" && tab === "proj") ? 'aria-current="page"' : ""}>${n}</button>`).join("")}</nav><main class="stack">${h}</main>`;
};
function report(s) {
  const isP = rep.by === "proj", list = (isP ? of(s, null, rep.id) : of(s, rep.id)).sort((a, b) => a.start - b.start), k = isP ? "emp" : "proj", nm = id => (isP ? emp(s, id) : proj(s, id))?.name || "";
  const key = e => dayKey(e.start) + "|" + (e.tasks || []).join();
  const groups = [...new Set(list.map(e => e[k]))].map(id => { const l = list.filter(e => e[k] === id); return { id, name: nm(id), l, min: sum(l) }; }).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const rows = groups.flatMap(g => [...new Set(g.l.map(key))].map(d => { const l = g.l.filter(e => key(e) === d); return { name: g.name, start: l[0].start, l, min: sum(l), tn: taskNames(proj(s, l[0].proj), l[0].tasks) }; }));
  const byTask = [];
  if (isP && rep.id) { const P = proj(s, rep.id), m = new Map(); let none = 0;
    list.forEach(e => { const t = (e.tasks || []).filter(i => P.tasks.some(x => x.id === i)), n = mins(e); if (!t.length) none += n; t.forEach((i, k) => m.set(i, (m.get(i) || 0) + Math.floor(n / t.length) + (k < n % t.length ? 1 : 0))); });
    if (m.size) { P.tasks.forEach(t => { if (m.get(t.id)) byTask.push([t.name, m.get(t.id)]); }); if (none) byTask.push(["Ohne Unterpunkt", none]); } }
  return { list, byTask, groups, rows, min: sum(list), from: list[0]?.start, to: Math.max(...list.map(e => e.end ?? now())) };
}
function csv() {
  const s = store.get(), r = report(s), c = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }, dec = m => (m / 60).toFixed(2).replace(".", ",");
  const L = [["Mitarbeiter", "Projekt", "Unterpunkte", "Datum", "Von", "Bis", "Stunden", "Stunden dezimal"], ...r.groups.flatMap(g => g.l.map(e => [emp(s, e.emp).name, proj(s, e.proj).name, taskNames(proj(s, e.proj), e.tasks), dateLong(e.start), hm(e.start), e.end == null ? "läuft" : hm(e.end), dur(mins(e)).replace(" h", ""), dec(mins(e))])), ["Gesamt", "", "", "", "", "", dur(r.min).replace(" h", ""), dec(r.min)]];
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + L.map(x => x.map(c).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const n = (rep.by === "proj" ? proj(s, rep.id) : emp(s, rep.id))?.name || "Auswertung"; a.download = `Auswertung_${n.replace(/[^\wäöüÄÖÜß-]+/g, "_")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// Editor für Unterpunkte: umbenennen, sortieren, entfernen, hinzufügen
const taskRow = t => `<div class="trow" data-id="${t.id || ""}"><input value="${esc(t.name)}" maxlength="60" aria-label="Unterpunkt" autocomplete="off"><button type="button" class="btn ic" data-up aria-label="Nach oben">↑</button><button type="button" class="btn ic" data-rm aria-label="Entfernen">✕</button></div>`;
const taskEditor = l => `<div class="tedit"><div class="trows">${l.map(taskRow).join("")}</div><button type="button" class="btn sm" data-add>Unterpunkt hinzufügen</button></div>`;
function wireTasks(d) {
  const w = $(".trows", d);
  $(".tedit", d).addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const r = b.closest(".trow"); if ("rm" in b.dataset) r.remove(); if ("up" in b.dataset && r.previousElementSibling) { r.previousElementSibling.before(r); b.focus(); } if ("add" in b.dataset) { w.insertAdjacentHTML("beforeend", taskRow({ name: "" })); $("input", w.lastElementChild).focus(); } });
  w.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("[data-add]", d).click(); } });
}
const readTasks = d => $$(".trow", d).map(r => ({ id: r.dataset.id, name: $("input", r).value.trim() })).filter(t => t.name);
async function editTasks(id) {
  const p = proj(store.get(), id);
  const v = await dialog(`<h2>Unterpunkte bearbeiten</h2><p class="mut">Gilt nur für „${esc(p.name)}“.</p>${taskEditor(tasksOf(p))}${okBtns()}`, { open: wireTasks, submit: async d => {
    return (await store.op("tasksSet", { p: id, list: readTasks(d) })).error; } });
  if (v === "ok") toast("Gespeichert");
}
async function editTpl() {
  const v = await dialog(`<h2>Standard-Unterpunkte</h2><p class="mut">Diese Liste bekommt jede neue Veranstaltung. Bestehende Projekte ändern sich nicht.</p>${taskEditor(store.get().tpl.map(name => ({ name })))}${okBtns()}`, { open: wireTasks, submit: async d => (await store.op("tplSet", { list: readTasks(d).map(t => t.name) })).error });
  if (v === "ok") toast("Gespeichert");
}
async function editProj(id) {
  const p = id ? proj(store.get(), id) : { name: "", type: "Veranstaltung", note: "" }; let nid = id;
  const free = id && !of(store.get(), null, id).length;
  const v = await dialog(`<h2>${id ? "Projekt bearbeiten" : "Neues Projekt oder neue Arbeit"}</h2>${field("Name", `<input name="name" value="${esc(p.name)}" maxlength="80" autocomplete="off">`)}${field("Art", `<select name="type">${["Veranstaltung", "Arbeit"].map(t => `<option ${t === p.type ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${field("Hinweis für die Mitarbeiter (freiwillig)", `<textarea name="note" rows="3" maxlength="500">${esc(p.note)}</textarea>`)}${id ? "" : `<div class="lbl">Unterpunkte</div>${taskEditor(store.get().tpl.map(name => ({ name })))}`}${free ? '<button class="lnk danger" value="del">Projekt löschen</button>' : ""}${okBtns(id ? "Speichern" : "Anlegen")}`, { open: d => { if (id) return; wireTasks(d); const sel = $("[name=type]", d); sel.onchange = () => { const cur = readTasks(d).map(t => t.name), tpl = store.get().tpl; if (sel.value === "Arbeit" && same(cur, tpl)) $(".trows", d).innerHTML = ""; if (sel.value === "Veranstaltung" && !cur.length) $(".trows", d).innerHTML = tpl.map(name => taskRow({ name })).join(""); }; }, submit: async d => {
    const f = $("form", d).elements, r = await store.op("projSave", { id, name: f.name.value, type: f.type.value, note: f.note.value, tasks: id ? [] : readTasks(d).map(t => t.name) }); if (r.error) return r.error; nid = r.id; } });
  if (v === "del") { if (say(await store.op("projDel", { id }), "Projekt gelöscht")) go("projects"); return; }
  if (v === "ok") { toast(id ? "Gespeichert" : "Angelegt. Jetzt kannst du Dateien hinzufügen."); go("proj", nid); }
}
async function editEmp(id) {
  const e = id ? emp(store.get(), id) : { name: "", code: "", chip: "", active: true };
  const v = await dialog(`<h2>${id ? "Mitarbeiter bearbeiten" : "Neuer Mitarbeiter"}</h2>${field("Name", `<input name="name" value="${esc(e.name)}" maxlength="60" autocomplete="off">`)}${field(SERVER && id ? "Neuer Code (4 Ziffern, leer lassen = bleibt gleich)" : "Code (4 Ziffern)", `<input name="code" value="${esc(SERVER ? "" : e.code)}" inputmode="numeric" maxlength="4" autocomplete="off">`)}${field("Chipnummer: Feld antippen und Chip an den Leser halten", `<input name="chip" value="${esc(e.chip)}" maxlength="20" autocomplete="off">`)}<label class="chk"><input type="checkbox" name="active" ${e.active ? "checked" : ""}> Für die Zeiterfassung freigeschaltet</label><p class="mut small">Ohne Haken sieht diese Person am Terminal nur die Torsteuerung.</p>${SERVER && id && e.active ? `<div class="btns"><button class="btn sm" value="pair">Handy verbinden</button>${e.phones ? '<button class="btn sm" value="unpair">Handys abmelden</button>' : ""}</div>` : ""}${okBtns()}`, { submit: async d => {
    const f = $("form", d).elements;
    return (await store.op("empSave", { id, name: f.name.value, code: f.code.value.trim(), chip: f.chip.value, active: f.active.checked })).error; }, open: d => { $('[name=chip]', d).addEventListener("keydown", ev => { if (ev.key === "Enter") ev.preventDefault(); }); } });
  if (v === "ok") toast("Gespeichert");
  if (v === "pair") { const r = await api("admin/koppeln", { emp: id }); if (!say(r)) return; await dialog(`<h2>Handy von ${esc(e.name)} verbinden</h2><ol class="steps"><li>Am Handy die App-Adresse öffnen und zum Home-Bildschirm hinzufügen.</li><li>Die App vom Home-Bildschirm starten.</li><li>Diesen Code eingeben:</li></ol><p class="code">${esc(r.code)}</p><p class="mut">Gilt 30 Minuten und nur für ein Handy.</p><div class="btns end"><button class="btn pri" value="no">Fertig</button></div>`); srv.pull(true); }
  if (v === "unpair" && await ask("Handys abmelden?", `Alle verbundenen Handys von ${e.name} werden abgemeldet.`, [["yes", "Abmelden", "st"]]) === "yes") { say(await api("admin/entkoppeln", { emp: id }), "Handys abgemeldet"); srv.pull(true); }
}
async function editEntry(id) {
  const s = store.get(), e = id ? s.entries.find(x => x.id === id) : null, P = e ? e.proj : cur, TL = proj(s, P).tasks.filter(t => !t.gone || e?.tasks?.includes(t.id));
  const v = await dialog(`<h2>${e ? "Zeit ändern" : "Zeit nachtragen"}</h2>${e ? `<p>${esc(emp(s, e.emp).name)} · ${esc(proj(s, P).name)}</p>` : field("Mitarbeiter", `<select name="emp">${s.employees.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>`)}${field("Beginn", `<input type="datetime-local" name="a" value="${e ? lt(e.start) : ""}">`)}${field(e && e.end == null ? "Ende (leer lassen, wenn die Arbeit noch läuft)" : "Ende", `<input type="datetime-local" name="b" value="${e ? lt(e.end) : ""}">`)}${TL.length ? `<div class="lbl">Unterpunkte</div><div class="checks one">${TL.map(t => `<label class="check"><input type="checkbox" value="${t.id}" ${e?.tasks?.includes(t.id) ? "checked" : ""}><span>${esc(t.name)}</span></label>`).join("")}</div>` : ""}${e ? '<button class="lnk danger" value="del">Diese Zeit löschen</button>' : ""}${okBtns()}`, { submit: async d => {
    const f = $("form", d).elements, a = f.a.value ? new Date(f.a.value).getTime() : NaN, b = f.b.value ? new Date(f.b.value).getTime() : null;
    const tasks = $$(".checks input:checked", d).map(x => x.value); return (await store.op("entrySave", { id, p: P, emp: e ? e.emp : f.emp.value, a: a || null, b, tasks })).error; } });
  if (v === "ok") toast("Gespeichert");
  if (v === "del" && await ask("Zeit löschen?", `${emp(s, e.emp).name}, ${dayName(e.start)} ${span(e)}`, [["yes", "Löschen", "st"]]) === "yes") say(await store.op("entryDel", { id }), "Zeit gelöscht");
}
// ---------- Nur mit Server: Anmeldung, Version, Passwort ----------
const serverBox = () => { const i = srv.info; return `<h2>Server</h2><section class="card stack"><p>Version ${esc(i.version)}${i.neu ? ` · <b>Neue Version ${esc(i.neu)} verfügbar</b>` : ""}</p><p class="mut">Letzte Sicherung: ${i.sicherung ? esc(i.sicherung) : "noch keine"}</p><div class="btns">${i.neu ? '<button class="btn pri" data-act="update">Update installieren</button>' : '<button class="btn" data-act="check">Nach Update suchen</button>'}<button class="btn" data-act="pw">Passwort ändern</button><button class="btn" data-act="logout">Abmelden</button></div></section>`; };
const serverActs = {
  async check() { const r = await api("admin/update-suchen", { a: 1 }); if (say(r)) toast(r.neu ? `Version ${r.neu} ist verfügbar` : "Du hast die neueste Version"); srv.pull(true); },
  async update() { if (await ask("Update installieren?", "Der Server startet dabei kurz neu. Laufende Zeiten bleiben erhalten.", [["yes", "Installieren", "pri"]]) !== "yes") return; toast("Update wird geladen …"); if (say(await api("admin/update", { a: 1 }), "Der Server startet neu. Die Seite lädt gleich neu.")) setTimeout(() => location.reload(), 12000); },
  async pw() { const v = await dialog(`<h2>Passwort ändern</h2>${field("Bisheriges Passwort", '<input type="password" name="old" autocomplete="current-password">')}${field("Neues Passwort (mindestens 10 Zeichen)", '<input type="password" name="pw" autocomplete="new-password">')}${okBtns()}`, { submit: async d => { const f = $("form", d).elements; return (await api("admin/passwort", { old: f.old.value, pw: f.pw.value })).error; } }); if (v === "ok") toast("Passwort geändert, andere Geräte sind abgemeldet"); },
  async logout() { await api("abmelden", { a: 1 }); srv.pull(true); },
};
root.addEventListener("submit", async e => { if (e.target.id !== "lg") return; e.preventDefault(); const f = e.target, neu = srv.info.einrichten; if (neu && f.pw.value !== f.pw2.value) return toast("Die Passwörter sind nicht gleich.", true); const r = await api(neu ? "admin/einrichten" : "admin/anmelden", { pw: f.pw.value }); if (r.error) f.pw.value = ""; if (say(r)) srv.pull(true); });
const A = {
  newproj: () => editProj(), editproj: () => editProj(cur), newemp: () => editEmp(), addentry: () => editEntry(), tasks: () => editTasks(cur), tpl: editTpl, csv, print: () => print(),
  report: () => { rep = { by: "proj", id: cur }; go("report"); },
  reopen: async () => say(await store.op("projOpen", { id: cur }), "Projekt ist wieder offen"),
  async close() { const s = store.get(), w = of(s, null, cur).filter(e => e.end == null).map(e => emp(s, e.emp).name), id = cur, op = tasksOf(proj(s, cur)).filter(t => !t.done).length;
    if (await ask("Projekt abschließen?", (op ? `${op === 1 ? "Ein Unterpunkt ist" : op + " Unterpunkte sind"} noch nicht erledigt. ` : "") + (w.length ? `Noch eingestempelt: ${w.join(", ")}. Beim Abschließen wird die laufende Zeit jetzt beendet.` : "Danach kann niemand mehr darauf stempeln. Du kannst es später wieder öffnen."), [["yes", "Abschließen", "pri"]]) !== "yes") return;
    if (!say(await store.op("projClose", { id }), "Projekt abgeschlossen")) return; rep = { by: "proj", id }; go("report"); },
  ...serverActs,
};
root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  onNote(b, cur, null);
  if (d.sort) { const [t, k] = d.sort.split(":"), o = sorts[t]; if (o.k === k) o.d *= -1; else sorts[t] = { k, d: k === "dur" ? -1 : 1 }; render(); $(`[data-sort="${d.sort}"]`)?.focus({ preventScroll: true }); }
  if (d.tab) go(d.tab); if (d.open) go("proj", d.open); if (d.filt) { filt = d.filt; render(); } if (d.by) { rep = { by: d.by, id: null }; render(); }
  if (d.act) A[d.act](); if (d.emp) editEmp(d.emp); if (d.entry) editEntry(d.entry);
  if (d.file) showFile(proj(store.get(), cur).files.find(f => f.id === d.file), true);
  if (d.tdone) say(await store.op("taskDone", { p: cur, t: d.tdone }));
  if (d.delfile) { const f = proj(store.get(), cur).files.find(f => f.id === d.delfile); if (await ask("Datei löschen?", f.name, [["yes", "Löschen", "st"]]) === "yes") say(await store.op("fileDel", { p: cur, id: f.id })); }
});
root.addEventListener("change", async e => {
  if (e.target.id === "rsel") { rep.id = e.target.value; render(); }
  if (e.target.id === "up") { const id = cur; let n = 0; for (const f of [...e.target.files]) { if (f.size > 20e6) { toast(`${f.name} ist größer als 20 MB.`, true); continue; } if (say(await store.upload(id, f))) n++; }
    if (n) toast(n === 1 ? "Datei hinzugefügt" : n + " Dateien hinzugefügt"); }
});
boot();
