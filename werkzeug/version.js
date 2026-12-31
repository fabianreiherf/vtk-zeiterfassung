// Vor jedem Veröffentlichen ausführen: node werkzeug/version.js  (schreibt version.json für die Updates)
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), root = path.join(__dirname, "..");
const F = ["server.js", "tor.js", "tor-probe.js", "starter.js", "regeln.js", "core.js", "modus.js", "terminal.js", "app.js", "admin.js", "style.css", "terminal.html", "app.html", "admin.html", "logo.png", "logo.svg", "icon-192.png", "icon-512.png", "terminal.webmanifest", "app.webmanifest", "admin.webmanifest"];
const files = Object.fromEntries(F.map(f => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex")]));
fs.writeFileSync(path.join(root, "version.json"), JSON.stringify({ version: require("../regeln.js").VERSION, files }, null, 1) + "\n");
