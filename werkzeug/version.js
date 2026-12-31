// Vor jedem Veröffentlichen ausführen: node werkzeug/version.js  (schreibt version.json für die Updates)
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), root = path.join(__dirname, "..");
const F = ["server.js", "tor.js", "tor-probe.js", "funk.js", "qr.js", "starter.js", "regeln.js", "core.js", "modus.js", "terminal.js", "app.js", "admin.js", "style.css", "terminal.html", "app.html", "admin.html", "logo.png", "logo.svg", "icon-192.png", "icon-512.png", "terminal.webmanifest", "app.webmanifest", "admin.webmanifest"];
const files = Object.fromEntries(F.map(f => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex")]));
fs.writeFileSync(path.join(root, "version.json"), JSON.stringify({ version: require("../regeln.js").VERSION, files }, null, 1) + "\n");
// Handy-App auf GitHub: jede Version bekommt einen eigenen Ordner, damit ein Handy immer genau die Fassung lädt, die auf dem PC läuft
const V = path.join(root, "v", require("../regeln.js").VERSION); fs.rmSync(V, { recursive: true, force: true }); fs.mkdirSync(V, { recursive: true });
for (const f of ["regeln.js", "core.js", "app.js", "admin.js", "qr.js", "style.css", "logo.png"]) fs.copyFileSync(path.join(root, f), path.join(V, f));
