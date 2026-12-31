# VTK-Zeiterfassung

Zeiterfassung auf Projekte und Arbeiten für Veranstaltungstechnik Koch.

**Stand: Testversion 0.4.** Alle Daten sind Beispiele und liegen nur im Browser des jeweiligen Geräts.
Echte Namen, Zeiten, Codes und Dateien gehören nie in dieses öffentliche Repository.

| Seite | Zweck |
|---|---|
| `terminal.html` | Touchscreen im Lager: Torsteuerung (nur nachgestellt), Anmeldung mit Chip oder Code, stempeln, Dateien |
| `app.html` | App für Mitarbeiter |
| `admin.html` | Verwaltung: Projekte, Mitarbeiter, Korrekturen, Auswertung |

- `core.js`: Datenablage (Block „Speicher“), Stempelregeln, gemeinsame Oberfläche
- `terminal.js`, `app.js`, `admin.js`: die drei Ansichten
- Beim Veröffentlichen die Versionsnummer `?v=` in den HTML-Dateien erhöhen

## Geplant
Der Terminal-PC wird der Server für Zeiten und Dateien. Dann kommen echte Anmeldung, Zugriff von unterwegs und Updates über GitHub dazu.
Die Codeprüfung im Browser ist nur für die Testversion und kein Schutz.
