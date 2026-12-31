# VTK-Zeiterfassung

Zeiterfassung auf Projekte und Arbeiten für Veranstaltungstechnik Koch.

**Stand: Testversion 0.4.** Alle Daten sind Beispiele und liegen nur im Browser des jeweiligen Geräts.
Echte Namen, Zeiten, Codes und Dateien gehören nie in dieses öffentliche Repository.

| Seite | Zweck |
|---|---|
| `terminal.html` | Touchscreen im Lager: Torsteuerung (nur nachgestellt), Anmeldung mit Chip oder Code, stempeln, Dateien |
| `app.html` | App für Mitarbeiter |
| `admin.html` | Verwaltung: Projekte, Mitarbeiter, Korrekturen, Auswertung |

- `regeln.js`: Stempelregeln, laufen im Browser (Testversion) und auf dem Server
- `core.js`: Datenzugriff (Testversion oder Server) und gemeinsame Oberfläche
- `terminal.js`, `app.js`, `admin.js`: die drei Ansichten
- `server.js`: Server für den Terminal-PC (Windows, Node.js, keine weiteren Pakete). Port 8081 nur am PC selbst, Port 8080 im Netzwerk
- `starter.js`: hält den Server am Laufen, setzt Updates ein und geht bei Fehlern auf die alte Version zurück
- `installation/`: Installation und Entfernen unter Windows

## Veröffentlichen
1. `VERSION` in `regeln.js` und `?v=` in den HTML-Dateien erhöhen
2. `node werkzeug/version.js` ausführen (schreibt `version.json` mit Prüfsummen)
3. Nach `main` hochladen. Der Admin sieht das Update in der Verwaltung und installiert es dort.

Die Daten liegen auf dem PC in `C:\VTK-Zeiterfassung\daten`, nie auf GitHub.
