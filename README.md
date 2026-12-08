# Präsenzregister – Amtliches Register der Perfekten Woche

Web-App zur Offiziellen Spielordnung der Perfekten Woche: Jahresübersicht pro Person,
Spielordnung, Nachschlagewerk (Wertigkeitstafel, Quotenrechner nach § 11), 50 animierte
Erfolge plus Mini-Erfolge und das Logbuch zum Einchecken für Bürotage.

## Starten

```bash
npm install
npm run build     # baut die React-App nach web/dist
npm start         # http://localhost:3000
```

Der fertige Build liegt bereits in `web/dist` – `npm start` läuft auch ohne `npm install`.
Für die Entwicklung: `npm run dev` (Neubau bei jeder Änderung) und parallel `npm start`.

## Tests

End-to-End-Tests mit Playwright in `tests/e2e/` (API, Konten, Passkeys, alle Bereiche der Oberfläche,
Desktop und Mobil). Sie laufen parallel in 4 Workern gegen einen eigenen Testserver auf Port 3100
mit leerem Datenordner (`test-results/.daten`), `data/` bleibt unberührt.

```bash
npm install
npx playwright install chromium   # einmalig
npm test                          # alle Tests, 4 Worker
PW_WORKERS=8 npm test             # mehr Worker
npm test -- --project=desktop konto   # Auswahl
```

Passkeys werden über einen virtuellen WebAuthn-Authenticator (Chromium) getestet.
Die GitHub-Anmeldung läuft gegen ein nachgebautes GitHub (`tests/e2e/github-attrappe.js`).

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `shared/regelwerk.js` | Spielordnung, Wertpunkte, Wertigkeitstafel, Quote (§ 11) |
| `shared/erfolge.js` | 50 Erfolge + 12 Mini-Erfolge, je mit Icon, Animation und Prüfregel |
| `shared/statistik.js` | Serien (§ 13a), Zählungen, automatische Erfolgsprüfung |
| `shared/kalender.js` | Kalenderwochen, Feiertage NRW 2026, Beispieldaten |
| `server/index.js` | Node.js-Server ohne Abhängigkeiten, API + statische Auslieferung |
| `web/src/` | React-App (`main.jsx`, `Jahresuebersicht.jsx`) und Styles |
| `shared/icons.js` | Material Design Icons (Pictogrammers, Apache 2.0) als SVG-Pfade, erzeugt mit `npm run icons` aus `@mdi/js` |
| `web/public/logo.svg` | Logo: fünf Säulen, Montag bis Freitag |

## API

- `GET /api/personen` – Beispielspieler
- `GET /api/kalender?person=ich&jahr=2026` – Tagesstatus und Wertung je Kalenderwoche; `person=selbst` liefert das eigene Jahr aus dem Logbuch (Anmeldung nötig)
- `GET /api/logbuch` – eigener Stand: heute, Wochen im Nachtrag-Zeitraum, Statistik (ohne Anmeldung `{ angemeldet: false }`)
- `POST /api/logbuch` – `{ datum: "2026-12-09", art: "buero" | "entsendung" | null }` einchecken, ändern oder entfernen
- `POST /api/logbuch/ankuendigen` – `{ an: true | false }` Perfekte Woche am Montag ankündigen (§ 15)
- `POST /api/logbuch/bestaetigen` – `{ benutzer: "<Kurz-ID>", montag: "2026-11-30" }` Woche eines Kollegen beglaubigen (§ 14a)
- `GET /api/profile` – echte Spieler aus dem Logbuch und Beispielspieler mit Erfolgen, Mini-Erfolgen, Titel; `ich` = eigene Kurz-ID

## Logbuch (§ 14)

Angemeldete Spieler checken im Reiter *Logbuch* für heute ein („Im Büro“ oder „Auf Entsendung“) und können
Tage nachtragen. Jeder vergangene Arbeitstag ohne Eintrag gilt als Homeoffice, Feiertage kommen aus dem Bundesland.
Die Jahresübersicht zeigt angemeldeten Spielern ihr eigenes Jahr aus dem Logbuch. Einträge liegen in `data/logbuch.json`.

| Variable | Zweck |
| --- | --- |
| `NACHTRAGEN_TAGE` | Wie viele Tage rückwirkend nachgetragen werden darf (Standard 14) |
| `ZEITZONE` | Zeitzone für „heute“ (Standard `Europe/Berlin`) |

**Ankündigung (§ 15):** Montags lässt sich die laufende Woche ankündigen (am selben Tag zurückziehbar).
Alle sehen, wer angekündigt hat. Geschafft schaltet „Wort gehalten“ frei, gescheitert „Spott mit Würde“.

**Beglaubigung (§ 14a):** Unter *Zu beglaubigen* stehen Perfekte Wochen der Kollegen aus den letzten 4 Wochen.
Eine Bestätigung genügt, Selbstbestätigung ist ausgeschlossen. Ändert jemand einen Tag einer beglaubigten
Woche, verfällt das Siegel. Bestätigungen zählen für den Mini-Erfolg „Kaffeeküchenzeuge“ und in der Rangfolge (§ 12).

**Erfolge und Abzeichen** zeigen echte Spieler aus dem Logbuch, angemeldet das eigene Profil vorausgewählt;
die Beispielspieler sind als „(Beispiel)“ gekennzeichnet. Den Titel Präsenzmeister trägt die beste Quote
unter den echten Spielern (§ 12a). Das eigene Abzeichen liegt unter `/b/<Kurz-ID>.svg`
(die ersten 8 Zeichen der Konto-ID). Spieler ohne vollständige Stammdaten erscheinen nicht.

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

Ein Image reicht: Der Server liefert App und API gemeinsam aus. Konten und Logbuch liegen im Volume `/app/data`.

### Docker Compose

```bash
cp .env.example .env      # Einstellungen anpassen (Port, Domain, GitHub …)
docker compose up -d      # Image von ghcr.io holen und starten
docker compose logs -f    # Protokoll ansehen
docker compose pull && docker compose up -d   # auf neue Version aktualisieren
```

Mit `docker compose up -d --build` wird das Image stattdessen aus dem Quellcode gebaut.
Die Daten liegen im Volume `praesenzregister_daten` und überstehen Neustarts und Updates
(`docker compose down -v` löscht sie). `.env` enthält Geheimnisse und wird nicht eingecheckt.
Hinter einem Reverse Proxy mit HTTPS `RP_ID`, `ORIGIN` und `COOKIE_SECURE=1` setzen.

## Konten und Passkeys

Registrierung mit E-Mail und Passwort (scrypt-gehasht), dazu die Stammdaten nach § 2a.
Nach der Anmeldung lassen sich Passkeys hinterlegen (Face ID, Touch ID, Windows Hello, Sicherheitsschlüssel);
danach geht die Anmeldung ohne Passwort. Alles ohne zusätzliche Abhängigkeiten.

Daten: `data/benutzer.json`. Sitzungen: signiertes HttpOnly-Cookie (30 Tage).

| Variable | Zweck |
| --- | --- |
| `SESSION_SECRET` | Schlüssel für Sitzungs-Cookies (sonst automatisch erzeugt in `data/`) |
| `RP_ID` | Domain für Passkeys, z. B. `praesenzregister.example.de` |
| `ORIGIN` | Vollständiger Ursprung, z. B. `https://praesenzregister.example.de` |
| `COOKIE_SECURE=1` | Cookie nur über HTTPS senden |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Anmeldung mit GitHub (siehe unten); ohne diese Werte erscheint kein GitHub-Knopf |
| `DATA_DIR` | Datenordner (Standard `data/`) |

### Anmeldung mit GitHub

1. Auf GitHub unter *Settings → Developer settings → OAuth Apps → New OAuth App* eine App anlegen.
2. *Homepage URL*: `https://euer-server`, *Authorization callback URL*: `https://euer-server/api/konto/github/callback`.
3. Client-ID und ein neu erzeugtes Client-Secret als `GITHUB_CLIENT_ID` und `GITHUB_CLIENT_SECRET` setzen,
   z. B. `docker run … -e GITHUB_CLIENT_ID=… -e GITHUB_CLIENT_SECRET=…`.

Neue Spieler legen so ohne Passwort ein Konto an und ergänzen danach Geschlecht, Bundesland und Eintritt.
Gibt es schon ein Konto mit derselben bestätigten E-Mail-Adresse, wird es mit GitHub verknüpft;
angemeldete Spieler können GitHub im Konto auch selbst verknüpfen.

Passkeys funktionieren nur über HTTPS (oder `localhost`). Hinter einem Reverse Proxy bitte
`X-Forwarded-Proto` und `X-Forwarded-Host` setzen oder `RP_ID`/`ORIGIN` angeben.
