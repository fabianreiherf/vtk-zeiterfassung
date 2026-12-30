// Ansicht: Verwaltung für den Admin (PC und Handy)
const root = $("#root");
let tab = "home", cur = null, filt = "open", rep = { by: "proj", id: null };
const go = (t, c = null) => { tab = t; cur = c; render(); scrollTo(0, 0); };
const lt = t => t == null ? "" : `${dayKey(t)}T${hm(t)}`;
const field = (l, i) => `<label>${l}${i}</label>`;
const okBtns = (t = "Speichern") => `<div class="btns end"><button class="btn" value="no">Abbrechen</button><button class="btn pri" value="ok">${t}</button></div>`;
const entryRows = (s, l, edit) => l.map(e => `<tr><td>${esc(emp(s, e.emp)?.name)}</td><td>${dayName(e.start)}</td><td>${span(e)}${e.changed ? ' <span class="tag">korrigiert</span>' : ""}</td><td class="r">${live(s, [e])}</td>${edit ? `<td class="r"><button class="lnk" data-entry="${e.id}">Ändern</button></td>` : ""}</tr>`).join("");
render = () => {
  const s = store.get(); let h = "";
  if (tab === "home") { const r = s.entries.filter(e => e.end == null), t = s.entries.filter(e => dayKey(e.start) === dayKey(Date.now()) || e.end == null), pz = s.employees.flatMap(e => paused(s, e.id).map(p => [e, p]));
    h = `<h1>Übersicht</h1><div class="tiles"><div class="card"><span class="mut">Gerade eingestempelt</span><b>${r.length}</b></div><div class="card"><span class="mut">Stunden heute</span><b>${live(s, t)}</b></div><div class="card"><span class="mut">Offene Projekte</span><b>${s.projects.filter(p => p.status === "open").length}</b></div></div>
    <h2>Gerade eingestempelt</h2><div class="tw"><table><thead><tr><th>Mitarbeiter</th><th>Projekt</th><th>Seit</th><th class="r">Dauer</th></tr></thead><tbody>${r.map(e => `<tr><td>${esc(emp(s, e.emp).name)}</td><td><button class="lnk" data-open="${e.proj}">${esc(proj(s, e.proj).name)}</button></td><td>${dayKey(e.start) !== dayKey(Date.now()) ? dayName(e.start) + " " : ""}${hm(e.start)} ${mins(e) > 720 ? '<span class="tag wa">über 12 h, vergessen?</span>' : ""}</td><td class="r">${live(s, [e])}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Zurzeit ist niemand eingestempelt.</td></tr>'}</tbody></table></div>
    ${pz.length ? `<h2>Pausiert</h2><div class="tw"><table><thead><tr><th>Mitarbeiter</th><th>Projekt</th><th class="r">Bisher</th></tr></thead><tbody>${pz.map(([e, p]) => `<tr><td>${esc(e.name)}</td><td>${esc(p.name)}</td><td class="r">${dur(sum(of(s, e.id, p.id)))}</td></tr>`).join("")}</tbody></table></div>` : ""}`; }
  if (tab === "projects") { const l = s.projects.filter(p => p.status === filt);
    h = `<div class="head"><h1>Projekte und Arbeiten</h1><button class="btn pri" data-act="newproj">Neu anlegen</button></div><div class="seg">${[["open", "Offen"], ["closed", "Abgeschlossen"]].map(([v, n]) => `<button data-filt="${v}" aria-pressed="${v === filt}">${n}</button>`).join("")}</div><div class="stack">${l.map(p => { const w = s.entries.filter(e => e.proj === p.id && e.end == null).map(e => emp(s, e.emp).name); return `<button class="card row" data-open="${p.id}"><span class="f"><b>${esc(p.name)}</b><span class="mut">${esc(p.type)} · ${p.files.length} ${p.files.length === 1 ? "Datei" : "Dateien"}${w.length ? ` · eingestempelt: ${esc(w.join(", "))}` : ""}</span></span><b>${live(s, of(s, null, p.id))}</b></button>`; }).join("") || `<p class="mut">${filt === "open" ? "Keine offenen Projekte. Lege oben eins an." : "Noch kein Projekt abgeschlossen."}</p>`}</div>`; }
  if (tab === "proj") { const p = proj(s, cur); if (!p) return go("projects"); const o = p.status === "open", l = of(s, null, cur).sort((a, b) => b.start - a.start);
    h = `<button class="lnk back" data-tab="projects">Alle Projekte</button><div class="head"><div><h1>${esc(p.name)}</h1><p class="mut">${esc(p.type)} · ${o ? "offen" : "abgeschlossen am " + dateLong(p.closedAt)}</p></div><div class="btns"><button class="btn" data-act="editproj">Bearbeiten</button>${o ? '<button class="btn pri" data-act="close">Abschließen</button>' : '<button class="btn" data-act="reopen">Wieder öffnen</button><button class="btn pri" data-act="report">Zur Auswertung</button>'}</div></div>${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}
    <div class="head"><h2>Dateien</h2><label class="btn sm up">Datei hinzufügen<input type="file" id="up" multiple></label></div>${p.files.map(f => `<div class="card row"><button class="f lnk left" data-file="${f.id}">${esc(f.name)}</button><button class="lnk" data-delfile="${f.id}">Löschen</button></div>`).join("") || '<p class="mut">Noch keine Dateien. Mitarbeiter sehen sie am Terminal und in der App.</p>'}
    <div class="head"><h2>Gestempelte Zeiten</h2><button class="btn sm" data-act="addentry">Zeit nachtragen</button></div><div class="tw"><table><thead><tr><th>Mitarbeiter</th><th>Tag</th><th>Zeit</th><th class="r">Dauer</th><th></th></tr></thead><tbody>${entryRows(s, l, 1) || '<tr><td colspan="5" class="mut">Noch keine Zeiten.</td></tr>'}</tbody>${l.length ? `<tfoot><tr><td colspan="3">Gesamt</td><td class="r">${live(s, l)}</td><td></td></tr></tfoot>` : ""}</table></div>`; }
  if (tab === "people") h = `<div class="head"><h1>Mitarbeiter</h1><button class="btn pri" data-act="newemp">Neu anlegen</button></div><div class="stack">${[...s.employees].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name, "de")).map(e => `<button class="card row" data-emp="${e.id}"><span class="f"><b>${esc(e.name)}</b><span class="mut">${e.chip ? "Chip " + esc(e.chip) : "Kein Chip"}</span></span>${e.active ? '<span class="lnk">Bearbeiten</span>' : '<span class="tag">Gesperrt</span>'}</button>`).join("")}</div>`;
  if (tab === "report") { const isP = rep.by === "proj", opts = isP ? [...s.projects].sort((a, b) => (b.status === "closed") - (a.status === "closed")) : s.employees; if (!opts.some(o => o.id === rep.id)) rep.id = opts[0]?.id;
    const r = report(s), mx = Math.max(1, ...r.groups.map(g => g.min)), o = opts.find(x => x.id === rep.id);
    h = `<div class="head noprint"><h1>Auswertung</h1><div class="btns"><button class="btn" data-act="print">Drucken oder PDF</button><button class="btn" data-act="csv">Für Excel (CSV)</button></div></div><div class="pick noprint"><div class="seg">${[["proj", "Nach Projekt"], ["emp", "Nach Mitarbeiter"]].map(([v, n]) => `<button data-by="${v}" aria-pressed="${v === rep.by}">${n}</button>`).join("")}</div><select id="rsel" aria-label="Auswahl">${opts.map(x => `<option value="${x.id}" ${x.id === rep.id ? "selected" : ""}>${esc(x.name)}${isP && x.status === "open" ? " (offen)" : ""}</option>`).join("")}</select></div>
    <div class="onlyprint">${logo}</div>${!o ? "" : `<div class="rh"><h2>${esc(o.name)}</h2><p class="mut">${r.list.length ? `${dateLong(r.from)} bis ${dateLong(r.to)}` : "Keine Zeiten"}${isP ? ` · ${o.type} · ${o.status === "closed" ? "abgeschlossen am " + dateLong(o.closedAt) : "noch offen"}` : ""}</p></div>
    <div class="sumrow"><div class="card"><span class="mut">Gesamt</span><div class="big">${dur(r.min)}</div></div><div class="card f bars">${r.groups.map(g => `<div class="barrow"><span>${esc(g.name)}</span><i><u style="width:${100 * g.min / mx}%"></u></i><b>${dur(g.min)}</b></div>`).join("") || '<p class="mut">Hier wurde noch nichts gestempelt.</p>'}</div></div>
    <div class="tw"><table><thead><tr><th>${isP ? "Mitarbeiter" : "Projekt"}</th><th>Tag</th><th>Gestempelt</th><th class="r">Stunden</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${esc(x.name)}</td><td>${dayName(x.start)}</td><td>${x.l.map(span).join(" · ")}</td><td class="r">${dur(x.min)}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="3">Gesamt</td><td class="r">${dur(r.min)}</td></tr></tfoot></table></div>`}`; }
  const T = [["home", "Übersicht"], ["projects", "Projekte"], ["people", "Mitarbeiter"], ["report", "Auswertung"]];
  root.innerHTML = `<nav class="side">${logo}${T.map(([t, n]) => `<button data-tab="${t}" ${t === tab || (t === "projects" && tab === "proj") ? 'aria-current="page"' : ""}>${n}</button>`).join("")}</nav><main class="stack">${h}</main>`;
};
function report(s) {
  const isP = rep.by === "proj", list = (isP ? of(s, null, rep.id) : of(s, rep.id)).sort((a, b) => a.start - b.start), k = isP ? "emp" : "proj", nm = id => (isP ? emp(s, id) : proj(s, id))?.name || "";
  const groups = [...new Set(list.map(e => e[k]))].map(id => { const l = list.filter(e => e[k] === id); return { id, name: nm(id), l, min: sum(l) }; }).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const rows = groups.flatMap(g => [...new Set(g.l.map(e => dayKey(e.start)))].map(d => { const l = g.l.filter(e => dayKey(e.start) === d); return { name: g.name, start: l[0].start, l, min: sum(l) }; }));
  return { list, groups, rows, min: sum(list), from: list[0]?.start, to: Math.max(...list.map(e => e.end ?? now())) };
}
function csv() {
  const s = store.get(), r = report(s), c = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }, dec = m => (m / 60).toFixed(2).replace(".", ",");
  const L = [["Mitarbeiter", "Projekt", "Datum", "Von", "Bis", "Stunden", "Stunden dezimal"], ...r.groups.flatMap(g => g.l.map(e => [emp(s, e.emp).name, proj(s, e.proj).name, dateLong(e.start), hm(e.start), e.end == null ? "läuft" : hm(e.end), dur(mins(e)).replace(" h", ""), dec(mins(e))])), ["Gesamt", "", "", "", "", dur(r.min).replace(" h", ""), dec(r.min)]];
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + L.map(x => x.map(c).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const n = (rep.by === "proj" ? proj(s, rep.id) : emp(s, rep.id))?.name || "Auswertung"; a.download = `Auswertung_${n.replace(/[^\wäöüÄÖÜß-]+/g, "_")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function editProj(id) {
  const p = id ? proj(store.get(), id) : { name: "", type: "Veranstaltung", note: "" }; let nid = id;
  const free = id && !of(store.get(), null, id).length;
  const v = await dialog(`<h2>${id ? "Projekt bearbeiten" : "Neues Projekt oder neue Arbeit"}</h2>${field("Name", `<input name="name" value="${esc(p.name)}" maxlength="80" autocomplete="off">`)}${field("Art", `<select name="type">${["Veranstaltung", "Arbeit"].map(t => `<option ${t === p.type ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${field("Hinweis für die Mitarbeiter (freiwillig)", `<textarea name="note" rows="3" maxlength="500">${esc(p.note)}</textarea>`)}${free ? '<button class="lnk danger" value="del">Projekt löschen</button>' : ""}${okBtns(id ? "Speichern" : "Anlegen")}`, { submit: d => {
    const f = $("form", d).elements, name = f.name.value.trim(); if (!name) return "Bitte einen Namen eingeben.";
    store.change(s => { if (id) Object.assign(proj(s, id), { name, type: f.type.value, note: f.note.value.trim() }); else { nid = uid(); s.projects.unshift({ id: nid, name, type: f.type.value, note: f.note.value.trim(), status: "open", files: [] }); } }); } });
  if (v === "del") { p.files.forEach(f => blobs.del(f.id)); store.change(s => { s.projects = s.projects.filter(x => x.id !== id); }); toast("Projekt gelöscht"); return go("projects"); }
  if (v === "ok") { toast(id ? "Gespeichert" : "Angelegt. Jetzt kannst du Dateien hinzufügen."); go("proj", nid); }
}
async function editEmp(id) {
  const e = id ? emp(store.get(), id) : { name: "", code: "", chip: "", active: true };
  const v = await dialog(`<h2>${id ? "Mitarbeiter bearbeiten" : "Neuer Mitarbeiter"}</h2>${field("Name", `<input name="name" value="${esc(e.name)}" maxlength="60" autocomplete="off">`)}${field("Code (4 Ziffern)", `<input name="code" value="${esc(e.code)}" inputmode="numeric" maxlength="4" autocomplete="off">`)}${field("Chipnummer: Feld antippen und Chip an den Leser halten", `<input name="chip" value="${esc(e.chip)}" maxlength="20" autocomplete="off">`)}<label class="chk"><input type="checkbox" name="active" ${e.active ? "checked" : ""}> Darf stempeln</label>${okBtns()}`, { submit: d => {
    const f = $("form", d).elements, name = f.name.value.trim(), code = f.code.value.trim(), chip = f.chip.value.trim();
    if (!name) return "Bitte einen Namen eingeben."; if (!/^\d{4}$/.test(code)) return "Der Code muss aus 4 Ziffern bestehen.";
    const s = store.get(); if (chip && s.employees.some(x => x.id !== id && x.chip === chip)) return "Dieser Chip gehört schon zu einem anderen Mitarbeiter."; if (s.employees.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return "Diesen Namen gibt es schon.";
    if (id && !f.active.checked && running(s, id)) return "Dieser Mitarbeiter ist noch eingestempelt. Bitte erst die laufende Zeit beenden.";
    store.change(s => { const n = { name, code, chip, active: f.active.checked }; if (id) Object.assign(emp(s, id), n); else s.employees.push({ id: uid(), ...n }); }); }, open: d => { $('[name=chip]', d).addEventListener("keydown", ev => { if (ev.key === "Enter") ev.preventDefault(); }); } });
  if (v === "ok") toast("Gespeichert");
}
async function editEntry(id) {
  const s = store.get(), e = id ? s.entries.find(x => x.id === id) : null, P = e ? e.proj : cur;
  const v = await dialog(`<h2>${e ? "Zeit ändern" : "Zeit nachtragen"}</h2>${e ? `<p>${esc(emp(s, e.emp).name)} · ${esc(proj(s, P).name)}</p>` : field("Mitarbeiter", `<select name="emp">${s.employees.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>`)}${field("Beginn", `<input type="datetime-local" name="a" value="${e ? lt(e.start) : ""}">`)}${field(e && e.end == null ? "Ende (leer lassen, wenn die Arbeit noch läuft)" : "Ende", `<input type="datetime-local" name="b" value="${e ? lt(e.end) : ""}">`)}${e ? '<button class="lnk danger" value="del">Diese Zeit löschen</button>' : ""}${okBtns()}`, { submit: d => {
    const f = $("form", d).elements, a = f.a.value ? new Date(f.a.value).getTime() : NaN, b = f.b.value ? new Date(f.b.value).getTime() : null;
    if (isNaN(a)) return "Bitte den Beginn eingeben."; if (b == null && !(e && e.end == null)) return "Bitte das Ende eingeben.";
    if (b != null && b <= a) return "Das Ende muss nach dem Beginn liegen."; if (a > now() || (b != null && b > now())) return "Die Zeit darf nicht in der Zukunft liegen.";
    const who = e ? e.emp : f.emp.value, x = store.get().entries.find(o => o.id !== id && o.emp === who && (o.end ?? now()) > o.start && o.start < (b ?? now()) && (o.end ?? now()) > a);
    if (x) return `Überschneidet sich mit ${proj(store.get(), x.proj).name}, ${dayName(x.start)} ${span(x)}.`;
    store.change(s => { if (e) { const t = s.entries.find(o => o.id === id); if (t.start !== a || t.end !== b) { (t.changed ||= []).push({ at: Date.now(), start: t.start, end: t.end }); if (t.end == null && b != null) t.reason = "out"; t.start = a; t.end = b; } } else s.entries.push({ id: uid(), emp: who, proj: P, start: a, end: b, reason: "out", changed: [{ at: Date.now(), added: true }] }); }); } });
  if (v === "ok") toast("Gespeichert");
  if (v === "del" && await ask("Zeit löschen?", `${emp(s, e.emp).name}, ${dayName(e.start)} ${span(e)}`, [["yes", "Löschen", "st"]]) === "yes") { store.change(s => { s.entries = s.entries.filter(x => x.id !== id); }); toast("Zeit gelöscht"); }
}
const A = {
  newproj: () => editProj(), editproj: () => editProj(cur), newemp: () => editEmp(), addentry: () => editEntry(), csv, print: () => print(),
  report: () => { rep = { by: "proj", id: cur }; go("report"); },
  reopen: () => { store.change(s => { const p = proj(s, cur); p.status = "open"; delete p.closedAt; }); toast("Projekt ist wieder offen"); },
  async close() { const s = store.get(), w = of(s, null, cur).filter(e => e.end == null).map(e => emp(s, e.emp).name), id = cur;
    if (await ask("Projekt abschließen?", w.length ? `Noch eingestempelt: ${w.join(", ")}. Beim Abschließen wird die laufende Zeit jetzt beendet.` : "Danach kann niemand mehr darauf stempeln. Du kannst es später wieder öffnen.", [["yes", "Abschließen", "pri"]]) !== "yes") return;
    store.change(s => { of(s, null, id).forEach(e => { if (e.end == null) { e.end = now(); e.reason = "out"; } }); Object.assign(proj(s, id), { status: "closed", closedAt: Date.now() }); }); rep = { by: "proj", id }; go("report"); toast("Projekt abgeschlossen"); },
};
root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.tab) go(d.tab); if (d.open) go("proj", d.open); if (d.filt) { filt = d.filt; render(); } if (d.by) { rep = { by: d.by, id: null }; render(); }
  if (d.act) A[d.act](); if (d.emp) editEmp(d.emp); if (d.entry) editEntry(d.entry);
  if (d.file) showFile(proj(store.get(), cur).files.find(f => f.id === d.file), true);
  if (d.delfile) { const f = proj(store.get(), cur).files.find(f => f.id === d.delfile); if (await ask("Datei löschen?", f.name, [["yes", "Löschen", "st"]]) === "yes") { blobs.del(f.id); store.change(s => { const p = proj(s, cur); p.files = p.files.filter(x => x.id !== f.id); }); } }
});
root.addEventListener("change", async e => {
  if (e.target.id === "rsel") { rep.id = e.target.value; render(); }
  if (e.target.id === "up") { const id = cur, add = []; for (const f of e.target.files) { if (f.size > 20e6) { toast(`${f.name} ist größer als 20 MB.`, true); continue; } const x = { id: uid(), name: f.name, mime: f.type || "application/octet-stream" }; try { await blobs.put(x.id, f); add.push(x); } catch (err) { toast("Die Datei konnte nicht gespeichert werden.", true); } }
    if (add.length) { store.change(s => { proj(s, id).files.push(...add); }); toast(add.length === 1 ? "Datei hinzugefügt" : add.length + " Dateien hinzugefügt"); } }
});
render();
