// Start der Handy-App: koppelt das Handy über den Link vom Admin, verbindet sich mit dem PC und lädt genau die Programmfassung, die dort läuft.
(() => {
"use strict";
const ADM = document.body.className === "v-admin", KEY = ADM ? "vtk-funk-verwaltung" : "vtk-funk-app", root = document.getElementById("root"), BASIS = new URL("../", location.href).href;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), alsApp = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const lies = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, merke = o => { try { o ? localStorage.setItem(KEY, JSON.stringify(o)) : localStorage.removeItem(KEY); return true; } catch { return false; } };
const code = t => { try { const l = JSON.parse(new TextDecoder().decode(Funk.un64(String(t).trim().replace(/^.*#/, "")))); return l.length === 7 && /^[a-z0-9.-]+$/.test(l[0]) ? { b: l[0], p: l[1], u: l[2], w: l[3], r: l[4], id: l[5], key: l[6] } : null; } catch { return null; } };
const el = (t, x, c) => { const e = document.createElement(t); if (x) e.textContent = x; if (c) e.className = c; return e; };
function zeige(titel, ...teile) { const h = el("header", "", "bar"), i = el("img", "", "logo"), m = el("main", "", "stack"); i.src = BASIS + "logo.png"; i.alt = "VTK Veranstaltungstechnik Koch"; h.append(i); m.append(el("h1", titel), ...teile.map(t => typeof t === "string" ? el("p", t, "mut") : t)); root.replaceChildren(h, m); }
const knopf = (t, f, c = "btn") => { const b = el("button", t, c); b.type = "button"; b.onclick = f; return b; };
const liste = l => { const o = el("ol", "", "steps"); l.forEach(t => o.append(el("li", t))); return o; };
let c = null, geladen = false, stand = "";

function einfuegen(fehler) {
  const f = el("form", "", "stack"), l = el("label", "Link oder Code vom Admin"), i = el("input"); i.autocomplete = "off"; i.autocapitalize = "off"; i.spellcheck = false; l.append(i); const b = el("button", "Verbinden", "btn pri"); f.append(l, b);
  f.onsubmit = e => { e.preventDefault(); const x = code(i.value); x ? koppeln(x) : einfuegen("Das ist kein gültiger Link. Bitte noch einmal komplett kopieren."); };
  zeige("Handy verbinden", ...(fehler ? [el("p", fehler, "wa")] : []), ADM ? "Öffne am PC die Verwaltung und tippe bei „Zugang von überall“ auf „Verwaltung aufs Handy holen“. Scanne den Code mit der Kamera oder füge den Link hier ein." : "Du bekommst vom Admin einen Code zum Scannen oder einen Link. Du kannst den Link auch hier einfügen.", f);
}
function anleitung(x) {
  zeige("Fast geschafft", "Hol dir die App jetzt auf den Home-Bildschirm:", liste(["Unten auf Teilen tippen (Kästchen mit Pfeil nach oben).", "„Zum Home-Bildschirm“ wählen und hinzufügen.", "Diese Seite schließen und die App über das neue Symbol öffnen."]),
    "Fragt die App dort nach einem Code, kopiere ihn hier und füge ihn ein:", knopf("Code kopieren", async e => { const b = e.target; try { await navigator.clipboard.writeText(location.hash.slice(1)); b.textContent = "Kopiert"; } catch { b.textContent = "Kopieren ging nicht"; } }), knopf("Ohne Home-Bildschirm im Browser benutzen", () => koppeln(x), "lnk"));
}
async function koppeln(x) {
  zeige("Handy wird verbunden …"); let warum = ""; const k = new Funk.FunkClient({ ...x, url: testUrl(x) }, { why: w => { warum = w || warum; } });
  try {
    if (!await k.bereit(20000)) throw 0; const r = (await k.frage({ m: "KOPPELN" })).o.j; if (!r || !r.key) throw 0;
    if (!merke({ ...x, id: r.id, key: r.key })) return zeige("Das geht hier nicht", "Der Browser darf nichts speichern. Bitte schalte den privaten Modus aus."); history.replaceState(null, "", location.pathname); k.end(); start();
  } catch { k.end(); einfuegen(warum === "unbekannt" ? "Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte lass dir einen neuen geben." : warum === "pc" || warum === "" ? "Der PC in der Firma ist gerade nicht erreichbar. Bitte später noch einmal versuchen." : "Keine Verbindung. Bitte prüfe das Internet und versuche es noch einmal."); }
}
const testUrl = x => x.b === "test.lokal" && location.hostname === "127.0.0.1" ? `ws://127.0.0.1:${x.p}` : undefined;
function neu() { if (confirm("Verbindung auf diesem Handy löschen? Danach brauchst du einen neuen Link vom Admin.")) { merke(null); location.replace(location.pathname); } }
function start() {
  const x = lies(); if (!x) return einfuegen(); zeige("Verbindung zum PC …");
  c = new Funk.FunkClient({ ...x, url: testUrl(x) }, { why: w => { stand = w; if (w === "unbekannt") weg(); else if (!geladen) status(); }, up: (v, info) => { if (!v) return; if (!geladen) laden(info.v); else if (info.v !== geladen) location.reload(); } });
  setTimeout(() => { if (!geladen && !stand) { stand = "langsam"; status(); } }, 9000);
}
function status() {
  if (!stand) return; if (stand === "unbekannt") return weg();
  zeige("Keine Verbindung", stand === "pc" ? "Der PC in der Firma antwortet gerade nicht. Vielleicht ist er aus oder hat kein Internet. Die App versucht es weiter." : stand === "anmeldung" ? "Die Zugangsdaten gelten nicht mehr. Bitte lass dir vom Admin einen neuen Link geben." : "Die App versucht es weiter. Bitte prüfe, ob dein Handy Internet hat.", knopf("Jetzt noch einmal", () => location.reload()), knopf("Handy neu verbinden", neu, "lnk"));
}
function weg() { geladen = "weg"; zeige("Handy ist abgemeldet", "Dieses Handy ist nicht mehr mit der Zeiterfassung verbunden. Lass dir vom Admin einen neuen Link geben.", knopf("Neu verbinden", () => { merke(null); location.replace(location.pathname); }, "btn pri")); }
async function laden(v) {
  if (!/^\d+(\.\d+)+$/.test(v)) return; geladen = v; const b = `${BASIS}v/${v}/`;
  globalThis.VTK_FERN = { basis: b, weg, frage: (o, d) => c.frage(o, d) };
  const lade = (t, a) => new Promise((ok, no) => { const e = Object.assign(document.createElement(t), a); e.onload = ok; e.onerror = no; document.head.append(e); });
  try { await lade("link", { rel: "stylesheet", href: b + "style.css" }); for (const f of ["regeln.js", "core.js", ADM ? "admin.js" : "app.js"]) await lade("script", { src: b + f, async: false }); }
  catch { geladen = false; zeige("Die App konnte nicht geladen werden", `Version ${v} fehlt noch. Bitte in ein paar Minuten noch einmal versuchen.`, knopf("Noch einmal", () => location.reload())); }
}
let versteckt = 0; document.addEventListener("visibilitychange", () => { if (document.hidden) { versteckt = Date.now(); return; } if (c && Date.now() - versteckt > 20000) { c.m.wait = 50; try { c.m.w.close(); } catch {} } c?.m.now(); });
addEventListener("online", () => c?.m.now()); addEventListener("hashchange", () => location.reload());

const x = code(location.hash);
if (!(iOS && x)) { const m = el("link"); m.rel = "manifest"; m.href = ADM ? "verwaltung.webmanifest" : "app.webmanifest"; document.head.append(m); }   // ohne Manifest merkt sich das iPhone beim Hinzufügen die ganze Adresse samt Code
if (lies() && !(x && !alsApp)) start(); else if (x && iOS && !alsApp) anleitung(x); else if (x) koppeln(x); else start();
})();
