// Hält den Server am Laufen und tauscht bei Updates den Programmordner. Kommt der Server mit der neuen
// Version nicht innerhalb von 30 Sekunden hoch, geht es automatisch mit der alten Version weiter.
"use strict";
const { fork } = require("node:child_process"), fs = require("node:fs"), path = require("node:path");
const ROOT = __dirname, P = n => path.join(ROOT, n), LOG = P("daten/server.log");
process.chdir(ROOT); fs.mkdirSync(P("daten"), { recursive: true });
const log = t => { try { if (fs.existsSync(LOG) && fs.statSync(LOG).size > 5e6) fs.renameSync(LOG, LOG + ".alt.log"); fs.appendFileSync(LOG, `${new Date().toLocaleString("de-DE")}  ${String(t).trimEnd()}\n`); } catch (x) {} console.log(String(t).trimEnd()); };
const del = n => fs.rmSync(P(n), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
const mv = (a, b) => { for (let i = 0; ; i++) try { return fs.renameSync(P(a), P(b)); } catch (x) { if (i > 20) throw x; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); } };   // Virenscanner halten Ordner manchmal kurz fest
function back() { log("Neue Version startet nicht, alte Version wird wiederhergestellt"); del("programm-fehler"); mv("programm", "programm-fehler"); mv("programm-alt", "programm"); }
if (!fs.existsSync(P("programm")) && fs.existsSync(P("programm-alt"))) mv("programm-alt", "programm");   // Stromausfall mitten im Tausch
let child, wait = 2000;
function run(fresh) {
  let ready = false; const t0 = Date.now();
  child = fork(P("programm/server.js"), [], { cwd: ROOT, env: { ...process.env, VTK_ORDNER: ROOT }, silent: true });
  child.stdout.on("data", log); child.stderr.on("data", log);
  const timer = setTimeout(() => { if (!ready) child.kill("SIGKILL"); }, 30000);
  child.on("message", m => { if (m === "bereit") { ready = true; clearTimeout(timer); log("Server läuft"); } });
  child.on("exit", code => {
    clearTimeout(timer);
    if (code === 42 && ready && fs.existsSync(P("programm-neu/server.js"))) {
      try { del("programm-alt"); mv("programm", "programm-alt"); mv("programm-neu", "programm"); log("Neue Version eingesetzt"); return run(true); }
      catch (x) { log("Update fehlgeschlagen: " + x.message); if (!fs.existsSync(P("programm"))) mv("programm-alt", "programm"); return run(false); }
    }
    if (fresh && !ready) { try { back(); } catch (x) { log(x.message); } return run(false); }
    wait = Date.now() - t0 > 60000 ? 2000 : Math.min(wait * 2, 60000); log(`Server beendet (${code}), Neustart in ${wait / 1000} s`); setTimeout(() => run(false), wait);
  });
}
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { child?.removeAllListeners("exit"); child?.kill(); process.exit(0); });
run(false);
