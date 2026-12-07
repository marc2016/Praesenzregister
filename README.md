# Präsenzregister – Amtliches Register der Perfekten Woche

Web-App zur Offiziellen Spielordnung der Perfekten Woche: Jahresübersicht pro Person,
Spielordnung, Nachschlagewerk (Wertigkeitstafel, Quotenrechner nach § 11), 50 animierte
Erfolge plus Mini-Erfolge und das vorbereitete Logbuch.

## Starten

```bash
npm install
npm run build     # baut die React-App nach web/dist
npm start         # http://localhost:3000
```

Der fertige Build liegt bereits in `web/dist` – `npm start` läuft auch ohne `npm install`.
Für die Entwicklung: `npm run dev` (Neubau bei jeder Änderung) und parallel `npm start`.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `shared/regelwerk.js` | Spielordnung, Wertpunkte, Wertigkeitstafel, Quote (§ 11) |
| `shared/erfolge.js` | 50 Erfolge + 12 Mini-Erfolge, je mit Icon, Animation und Prüfregel |
| `shared/statistik.js` | Serien (§ 13a), Zählungen, automatische Erfolgsprüfung |
| `shared/kalender.js` | Kalenderwochen, Feiertage NRW 2026, Beispieldaten |
| `server/index.js` | Node.js-Server ohne Abhängigkeiten, API + statische Auslieferung |
| `web/src/` | React-App (`main.jsx`, `Jahresuebersicht.jsx`) und Styles |
| `web/public/logo.svg` | Logo: fünf Säulen, Montag bis Freitag |

## API

- `GET /api/personen` – Spieler
- `GET /api/kalender?person=ich&jahr=2026` – Tagesstatus und Wertung je Kalenderwoche
- `GET /api/logbuch` – Einträge, Statistik, freigeschaltete Erfolge
- `POST /api/logbuch` – vorgesehen, antwortet derzeit mit 501

## Tracking (vorgesehen)

Das Logbuch ist vorbereitet, aber noch nicht freigeschaltet. Nächste Schritte:
1. `POST /api/logbuch` implementieren und Einträge in `data/logbuch.json` (oder einer DB) speichern.
2. `/api/kalender` aus echten Einträgen statt aus `demoKalender()` speisen.
3. Mit `TRACKING=1 npm start` freischalten; Erfolge werden dann über `berechneStatistik()` automatisch verliehen.

## Neu

- `GET /b/<person>` bzw. `/b/<person>.svg` – einbettbares Abzeichen (Kurz-URL), z. B. `<img src="https://euer-server/b/ich.svg">`
- `GET /api/profile` – Profile mit Erfolgen, Mini-Erfolgen (mit Zähler) und Titel
- Feiertage je Bundesland werden in `shared/feiertage.js` automatisch berechnet (Osterformel), keine externe Datenbank nötig
- Erfasst werden nur Büro- und Entsendungstage; alles andere gilt als Homeoffice

## Docker

Bei jedem Push auf `main` (und bei Tags wie `v1.0.0`) baut eine GitHub Action ein Image für
amd64 und arm64 und lädt es in die GitHub Container Registry. Pull Requests werden nur gebaut, nicht hochgeladen.

```bash
docker run -d --name praesenzregister -p 3000:3000 \
  -v praesenzregister-daten:/app/data \
  ghcr.io/marc2016/praesenzregister:latest
```

Ein Image reicht: Der Server liefert App und API gemeinsam aus. Das Logbuch liegt im Volume `/app/data`.
Mit `-e TRACKING=1` wird das Logbuch freigeschaltet, sobald es implementiert ist.
