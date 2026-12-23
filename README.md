<p align="center">
  <img src="web/public/logo.svg" width="150" alt="Logo des Präsenzregisters">
</p>

<h1 align="center">Präsenzregister</h1>

<p align="center">
  <strong>Amtliches Register der Perfekten Woche.</strong><br>
  Fünf Tage im Büro. Am Stück. Mit Satzung, Siegel und Präsenzmeister-Würde.
</p>

<p align="center">
  <a href="https://marc2016.github.io/Praesenzregister/"><strong>Produktseite</strong></a> ·
  <a href="#schnellstart">Schnellstart</a> ·
  <a href="#docker-compose">Docker Compose</a> ·
  <a href="#api">API</a>
</p>

<p align="center">
  <a href="https://github.com/marc2016/Praesenzregister/actions/workflows/docker.yml"><img src="https://github.com/marc2016/Praesenzregister/actions/workflows/docker.yml/badge.svg" alt="Docker-Image"></a>
  <a href="https://github.com/marc2016/Praesenzregister/actions/workflows/tests.yml"><img src="https://github.com/marc2016/Praesenzregister/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/ghcr.io-praesenzregister-14213d?logo=docker&logoColor=white" alt="ghcr.io">
  <img src="https://img.shields.io/badge/amd64%20%7C%20arm64-c9962e" alt="amd64 und arm64">
  <img src="https://img.shields.io/badge/Abh%C3%A4ngigkeiten%20im%20Server-0-1f7a3f" alt="Server ohne Abhängigkeiten">
</p>

---

Homeoffice ist bequem. Die **Perfekte Woche** ist es nicht: Montag bis Freitag im Büro, ohne Ausnahme.
Das Präsenzregister macht daraus eine Disziplin mit allem, was dazugehört – einer Satzung in Paragraphen,
Wertpunkten, Klasse A und B, Kollegen, die deine Woche beglaubigen, Plaketten wie bei der Fitness-Uhr und
einer amtierenden Präsenzmeisterin, die den Titel so lange trägt, bis jemand eine bessere Quote hat.

Selbst gehostet, ein Docker-Container, die Daten bleiben bei euch.

<p align="center">
  <img src="docs/screenshots/jahresuebersicht.png" alt="Jahresübersicht mit allen Wochen eines Jahres">
</p>

## Was drin ist

| | |
| --- | --- |
| **Logbuch** | Morgens ein Tipp auf „Im Büro einchecken“ oder „Auf Entsendung“ – oder auf den schwebenden Knopf rechts unten, von jeder Seite aus. Nicht erfasste Tage gelten als Homeoffice, Feiertage je Bundesland rechnet die App selbst aus. |
| **Jahresübersicht** | Jede Woche des Jahres auf einen Blick: Klasse A, Klasse B, Feiertage, Siegel. Auch für die Kalender der Kolleginnen und Kollegen – und als Animation („Jahr abspielen“). |
| **Teilnehmer** | Alle Mitglieder in einem Raster, sortiert nach Quote (§ 11), mit Serien, Wertpunkten und Siegeln. |
| **Ruhmeshalle** | Je Kalenderjahr: Präsenzmeister des Jahres mit Podest, am 31. Dezember festgeschrieben (§ 12c); das laufende Jahr vorläufig. |
| **Beglaubigung** | Kollegen bestätigen deine Perfekte Woche oder einzelne Tage – jederzeit rückwirkend. Die Woche bekommt das Siegel (§ 14a, § 14b). |
| **Erfolge & Plaketten** | 50 Erfolge, Mini-Erfolge mit Zähler, Monats-Challenges und limitierte Auszeichnungen als echte Plaketten in Bronze, Silber, Gold und Platin. |
| **Abzeichen** | Dein Stand als SVG unter einer Kurz-URL – zum Einbetten in Wiki, Intranet oder Signatur. |
| **Satzung** | 18 Paragraphen von „Perfekte Woche“ bis „Inkrafttreten“. |
| **Verwaltung** | Admins (per E-Mail in `.env`) tragen Wochen nach und ergänzen Stammdaten, alles mit Protokoll. |
| **Anmeldung** | E-Mail und Passwort, Passkeys oder GitHub. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/logbuch.png" alt="Logbuch"><br><sub><b>Logbuch</b> – einchecken, Monatsziel, laufende Woche</sub></td>
    <td width="50%"><img src="docs/screenshots/erfolge.png" alt="Erfolge und Plaketten"><br><sub><b>Erfolge</b> – Plaketten, Monats-Challenges, limitierte Auszeichnungen</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/teilnehmer.png" alt="Teilnehmer-Übersicht"><br><sub><b>Teilnehmer</b> – alle Mitglieder, alle Wochen, sortiert nach Quote</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/logbuch-raster.png" alt="Raster der zu bestätigenden Tage"><br><sub><b>Zu bestätigende Tage</b> – Mitglieder × Wochentage, ein Tipp bestätigt (§ 14b)</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/satzung.png" alt="Satzung"><br><sub><b>Satzung</b> – mit Präambel und Ältestenrat</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/abzeichen.png" alt="Abzeichen"><br><sub><b>Abzeichen</b> – zum Einbetten</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/handy-logbuch.png" width="260" alt="Logbuch auf dem Handy">
  &nbsp;&nbsp;
  <img src="docs/screenshots/handy-jahresuebersicht.png" width="260" alt="Jahresübersicht auf dem Handy">
  <br><sub>Fürs Handy gemacht: Einchecken geht auf dem Weg vom Parkhaus ins Büro.</sub>
</p>

## Schnellstart

```bash
mkdir praesenzregister && cd praesenzregister
curl -fsSL -o compose.yaml https://raw.githubusercontent.com/marc2016/Praesenzregister/main/compose.yaml
echo "ADMIN_EMAILS=du@firma.de" > .env
docker compose up -d      # → http://localhost:3000
```

Mehr Einstellungen (Domain, HTTPS, GitHub-Anmeldung) unter [Docker Compose](#docker-compose).
Die Screenshots entstehen mit erfundenen Mitgliedern über `node scripts/screenshots.mjs`.

---

## Starten (Entwicklung)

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

Der Haupt-Testserver startet mit `BEISPIELDATEN=1` und hat damit drei Beispielmitglieder.
Der zweite Testserver läuft ohne diese Einstellung, also wie im Docker-Image (`tests/e2e/ohne-beispiele.spec.js`).
Passkeys werden über einen virtuellen WebAuthn-Authenticator (Chromium) getestet.
Die GitHub-Anmeldung läuft gegen ein nachgebautes GitHub (`tests/e2e/github-attrappe.js`).

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `shared/regelwerk.js` | Satzung, Wertpunkte, Wertigkeitstafel, Quote (§ 11) |
| `shared/erfolge.js` | 50 Erfolge + 12 Mini-Erfolge, je mit Icon, Animation und Prüfregel |
| `shared/statistik.js` | Serien (§ 13a), Zählungen, automatische Erfolgsprüfung |
| `shared/kalender.js` | Kalenderwochen und Wochenwertung (Beispieldaten nur für die Tests) |
| `server/index.js` | Node.js-Server ohne Abhängigkeiten, API + statische Auslieferung |
| `web/src/` | React-App (`main.jsx`, `Jahresuebersicht.jsx`, `Teilnehmer.jsx`) und Styles (`app.css`, `teilnehmer.css`) |
| `shared/icons.js` | Material Design Icons (Pictogrammers, Apache 2.0) als SVG-Pfade, erzeugt mit `npm run icons` aus `@mdi/js` |
| `shared/logo.js` | Logo: Würfel-Fünfer (Montag bis Freitag) im Sternenkranz; `npm run logo` schreibt `web/public/logo.svg` und `docs/logo.svg` |

## API

- `GET /api/konfig` – `{ beispieldaten }`, im Betrieb immer `false`
- `GET /api/personen` – angemeldet: alle echten Mitglieder mit vollständigen Stammdaten (`id` = Kurz-ID, `name`, `geschlecht`, `bundesland`, `eintritt`);
  ohne Anmeldung eine leere Liste (Status 200, dient auch als Healthcheck). Mit `BEISPIELDATEN=1` zusätzlich die Beispielmitglieder.
- `GET /api/kalender?person=selbst&jahr=2026` – Tagesstatus und Wertung je Kalenderwoche, dazu `jahr` und `jahre` (wählbar: vom Eintritt
  bzw. ersten Eintrag bis heute). `person=selbst` = eigenes Jahr, `person=<Kurz-ID>` = Kalender eines anderen Mitglieds.
  Nur angemeldet (sonst 401), unbekanntes Mitglied 404, ungültiges Jahr 400. Ohne `jahr` gilt das laufende Jahr.
- `GET /api/ruhmeshalle` – Ruhmeshalle, Präsenzmeister der Jahre (§ 12c, nur angemeldet): `jahre` neuestes zuerst, je Jahr `jahr`, `abgeschlossen` und `podest` (bis zu drei Plätze mit `name`, `titel`, `quote`, `perfekt`, `klasseA`, `wp`).
- `GET /api/teilnehmer?jahr=2026` – Übersicht aller Teilnehmer (nur angemeldet, sonst 401): je Mitglied `id`, `name`, `titel`, `istMeister`, `ich`,
  `kennzahlen` (`perfekt`, `klasseA`, `wp`, `quote`, `serie`, `besteSerie`, `beglaubigt`) und `wochen` (je KW `status`
  perfekt/verfehlt/neutral/offen, `klasse`, `wp`, `angekuendigt`, `beglaubigt` = Name oder `null`, `tagesstatus`), sortiert nach Quote (§ 11, § 12).
  Dazu `unvollstaendig` (Konten ohne Stammdaten, nur Name), `jahre`, `heute` und `aktuell` (Montag der laufenden Woche).
- `GET /api/logbuch` – eigener Stand: heute, Wochen im Nachtrag-Zeitraum, Statistik (ohne Anmeldung `{ angemeldet: false }`)
- `POST /api/logbuch` – `{ datum: "2026-12-09", art: "buero" | "entsendung" | null }` einchecken, ändern oder entfernen
- `POST /api/logbuch/ankuendigen` – `{ an: true | false }` Perfekte Woche am Montag ankündigen (§ 15)
- `POST /api/logbuch/bestaetigen` – `{ benutzer: "<Kurz-ID>", montag: "2026-11-30" }` Woche eines Kollegen beglaubigen (§ 14a)
- `POST /api/logbuch/tag-bestaetigen` – `{ benutzer: "<Kurz-ID>", datum: "2026-12-09", an?: false }` einzelnen Büro- oder Entsendungstag
  eines Kollegen bestätigen (§ 14b), auch rückwirkend; `an: false` nimmt die eigene Bestätigung zurück
- `GET /api/logbuch/raster?montag=2026-12-07` – Raster der Woche: alle anderen Mitglieder mit Eintrag × Mo–Fr, je Tag Art und Bestätigung; `offen` zählt unbestätigte Tage, `frueherOffen` nennt die letzte frühere Woche mit offenen Tagen; `ich` zeigt die eigenen Tage mit Bestätigung. Nur angemeldet.
- `GET /api/logbuch/anwesend?datum=2026-12-07` – wer außer mir an dem Tag im Büro oder auf Entsendung eingetragen war, mit Bestätigungsstand (ohne `datum`: heute). Nur angemeldet.
- `GET /api/profile` – echte Mitglieder aus dem Logbuch mit Erfolgen, Mini-Erfolgen, Errungenschaften und Titel; `ich` = eigene Kurz-ID. Nur angemeldet.
- `GET /api/konto` – eigenes Konto, mit `admin: true | false` (siehe *Verwaltung (Admin)*)
- `/api/admin/…` – Verwaltung, nur für Admins (siehe unten)

## Logbuch (§ 14)

Angemeldete Mitglieder checken im Reiter *Logbuch* für heute ein („Im Büro“ oder „Auf Entsendung“) und können
Tage nachtragen. Jeder vergangene Arbeitstag ohne Eintrag gilt als Homeoffice, Feiertage kommen aus dem Bundesland.
Die Jahresübersicht zeigt angemeldeten Mitgliedern ihr eigenes Jahr aus dem Logbuch (vorausgewählt) und in der Auswahl
die vollständigen Kalender aller anderen Mitglieder; über die Jahres-Auswahl lassen sich frühere Jahre ansehen.
Einträge liegen in `data/logbuch.json`.

| Variable | Zweck |
| --- | --- |
| `NACHTRAGEN_TAGE` | Wie viele Tage rückwirkend nachgetragen werden darf (Standard 14) |
| `ZEITZONE` | Zeitzone für „heute“ (Standard `Europe/Berlin`) |

**Ankündigung (§ 15):** Montags lässt sich die laufende Woche ankündigen (am selben Tag zurückziehbar).
Alle sehen, wer angekündigt hat. Geschafft schaltet „Wort gehalten“ frei, gescheitert „Spott mit Würde“.

**Beglaubigung (§ 14a):** Unter *Zu beglaubigen* stehen alle noch unbeglaubigten Perfekten Wochen der Kollegen – rückwirkend ohne Frist bis zum Eintritt.
Eine Bestätigung genügt, Selbstbestätigung ist ausgeschlossen. Ändert jemand einen Tag einer beglaubigten
Woche, verfällt das Siegel. Bestätigen geht auch im Reiter *Teilnehmer*: Woche antippen → *Bestätigen*. Bestätigungen zählen für den Mini-Erfolg „Kaffeeküchenzeuge“ und in der Rangfolge (§ 12).

**Schnell einbuchen:** Rechts unten schwebt auf jeder Seite ein Knopf „Ins Büro einbuchen“. Ein Tipp trägt den
heutigen Tag als Bürotag ein; danach zeigt der Knopf „Eingebucht · Im Büro“ (bzw. „Auf Entsendung“) und führt
ins Logbuch. Am Wochenende, an Feiertagen und ohne Stammdaten ist er ausgeblendet. Knopf und Logbuch bleiben
gegenseitig auf Stand, und beim Zurückkehren in den Tab lädt der Knopf neu – am nächsten Morgen steht er wieder auf „Einbuchen“.

**Tagesbestätigung (§ 14b):** Unter *Im Büro* im Logbuch stehen alle Kollegen, die heute eingecheckt haben – ein Tipp
bestätigt den Tag (und lässt sich zurücknehmen). Mit ‹ › oder dem Datumsfeld blättert man zu früheren Arbeitstagen
und bestätigt dort rückwirkend. Den Überblick gibt das Raster *Zu bestätigende Tage*: Mitglieder × Wochentage, offene Tage als Kachel zum Antippen, bestätigte mit Siegel; per ‹ › oder *Frühere offene Tage* geht es zurück. Alternativ im Reiter *Teilnehmer*: Woche antippen, in der Wochenakte beim Tag auf *Bestätigen*. Eine Bestätigung je Tag genügt, eigene Tage sind ausgeschlossen, und
ändert sich der Eintrag, verfällt die Bestätigung. Sind alle fünf Tage einer Perfekten Woche bestätigt, gilt die Woche
als beglaubigt (§ 14a) – auch wenn die Tage von verschiedenen Kollegen bestätigt wurden.

**Anmeldung nötig:** Ohne Anmeldung zeigt die App nur die Anmeldeseite. Es gibt keine Beispielmitglieder,
alles kommt aus echten Konten und dem Logbuch.

**Erfolge und Abzeichen** zeigen die echten Mitglieder aus dem Logbuch, das eigene Profil ist vorausgewählt.
Die Ehrentafel zeigt den echten Präsenzmeister. Den Titel Präsenzmeister trägt die beste Quote
unter den echten Mitgliedern (§ 12a). Das eigene Abzeichen liegt unter `/b/<Kurz-ID>.svg`
(die ersten 8 Zeichen der Konto-ID). Mitglieder ohne vollständige Stammdaten erscheinen nicht, denn ohne Bundesland
gibt es keine Feiertage und damit keine Wertung; sobald die Stammdaten ergänzt sind, erscheinen sie sofort
(die App holt die Profile bei jedem Reiterwechsel neu). Auf der Seite *Teilnehmer* stehen sie unter „Stammdaten fehlen“.

## Teilnehmer

Der Reiter *Teilnehmer* zeigt angemeldeten Mitgliedern alle Teilnehmer eines Jahres, sortiert nach Quote:

- **Breite Bildschirme (ab 1200 px):** ein Grid mit einer Zeile je Teilnehmer und einer Spalte je Kalenderwoche.
  Die Zellen sind farbig nach Wertung (Klasse A grün mit Goldrand, Klasse B blau, verfehlt sandfarben,
  Feiertagswoche violett, offen bzw. Zukunft gestreift), mit Siegel für beglaubigte und Ecke für angekündigte Wochen;
  die laufende Woche ist rot umrandet. Rechts die Kennzahlen: Quote, WP, Perfekte Wochen, davon Klasse A, laufende
  und beste Serie, Beglaubigungen. Ein Klick auf eine Zelle öffnet die Wochenakte mit den fünf Tagen.
- **Schmale Bildschirme:** je Teilnehmer eine Karte mit Kennzahlen und einer Wochenleiste, die nach Quartalen umbricht
  (eine Zeile je Quartal). Nichts scrollt seitlich.

Darunter stehen Konten ohne vollständige Stammdaten („Stammdaten fehlen“). Beispielmitglieder erscheinen hier nicht.

## Errungenschaften

Neben den 50 Erfolgen (§ 13) und den Mini-Erfolgen gibt es Errungenschaften nach dem Vorbild von Apple Fitness:

- **Monats-Challenges**: jeden Kalendermonat neu, z. B. das *Monatsziel*. Es wächst mit:
  zwei Präsenztage mehr als im Vormonat, mindestens 8, höchstens 18.
- **Limitierte Auszeichnungen**: nur in ihrem Zeitraum zu verdienen (z. B. *Adventsendspurt 2026*).
  Sie werden vorher mit „ab …“ angekündigt. Wer sie verpasst hat, sieht sie danach nicht mehr.
- **Auszeichnungen mit Stufen**: z. B. *Büroveteran* mit 25, 50, 100 … Bürotagen.

Jede Errungenschaft ist eine eigene Plakette (`shared/plakette.js`):
- Monats-Challenges sind Münzen mit Monat und Jahr auf dem Band.
- Limitierte Auszeichnungen sind Sechsecke mit dem Jahr.
- Stufen sind Wappenschilde mit der Zielzahl. Ihr Rand steigt von Bronze über Silber und Gold bis Platin.

Noch nicht verdiente Plaketten sind grau und zeigen ihren Fortschritt. Jede kann mehrfach verdient werden,
mit Zähler und Datum jeder Verleihung. Gesperrte Erfolge zeigen ihren Fortschritt („1 / 2“). Wer im Logbuch etwas Neues
verdient, bekommt sofort eine Urkunde („Neu verdient“). Die laufenden Monats-Challenges stehen im Logbuch.

### Eigene Errungenschaft hinzufügen

Alles steht in `shared/errungenschaften.js`. Dort in `KATALOG` einen Eintrag ergänzen:

```js
monatsChallenge({
  id: 'mittwochs-waffeln', name: 'Waffelabo', icon: 'cupcake', farbe: '#c9962e',
  zaehlt: ZAEHLT.bueroAm(3), ziel: 3,               // 3 Mittwoche im Büro
  text: (ziel, z) => `${ziel} Mittwoche im Büro im ${z.label}`,
}),
limitiert({
  id: 'sommerfest-2027', name: 'Sommerfest', icon: 'party-popper', farbe: '#f08c2e',
  zaehlt: 'bueroTage', von: '2027-07-02', bis: '2027-07-02', text: () => 'Am Sommerfest im Büro',
}),
dauerhaft({
  id: 'serientaeter', name: 'Serientäter', icon: 'star', farbe: '#1f6f5c',
  zaehlt: 'perfekteWochen', stufen: [5, 10, 20], text: (ziel) => `${ziel} Perfekte Wochen`,
}),
```

- **zaehlt**: Was gezählt wird. Möglich sind `bueroTage`, `entsendungsTage`, `praesenzTage`, `perfekteWochen`,
  `reineWochen`, `beglaubigteWochen`, `angekuendigtGeschafft`, `gegebeneBestaetigungen` und `ZAEHLT.bueroAm(1–5)`.
  Alternativ eine eigene Funktion `(basis) => [Datum, …]`.
- **ziel**: Bei Monats-Challenges geht auch eine Funktion `({ vorher }) => Zahl`. `vorher` ist der Wert des Vormonats.
- **farbe**: Farbe der Plakette. Optional `band: 'Text'` für das Band einer limitierten Auszeichnung (Standard: das Jahr).
- **icon**: Name aus der [MDI-Bibliothek](https://pictogrammers.com/library/mdi/). Danach `npm run icons` und `npm run build`.

Vergeben wird automatisch aus dem Logbuch, auch rückwirkend für alle bisherigen Einträge.

## Verwaltung (Admin)

Admins sind die Konten, deren E-Mail in `ADMIN_EMAILS` steht – eine oder mehrere Adressen, durch Komma getrennt,
Groß- und Kleinschreibung egal. Das gilt unabhängig von der Anmeldung (Passwort, Passkey oder GitHub; bei GitHub
zählt die bestätigte primäre E-Mail, mit der das Konto angelegt oder verknüpft wurde). Gespeichert wird der
Admin-Status nicht, er folgt bei jeder Anfrage aus der Variable.

| Variable | Zweck |
| --- | --- |
| `ADMIN_EMAILS` | z. B. `chefin@firma.de, it@firma.de` – diese Konten sehen den Reiter *Verwaltung* |

Im Reiter *Verwaltung* wählen Admins einen Benutzer, blättern beliebig weit zurück (bis zum Eintritt) und tragen
je Tag Büro, Entsendung oder Homeoffice ein – ohne die Frist von `NACHTRAGEN_TAGE`. Weiterhin gesperrt sind
Zukunft, Wochenenden, Feiertage und Tage vor dem Eintritt. Ändert sich eine beglaubigte Woche, verfällt das Siegel.
Konten ohne Stammdaten (z. B. nach der GitHub-Anmeldung) sind markiert; ihre Stammdaten lassen sich dort ergänzen,
danach erscheinen sie im Register.

**Passwort vergessen:** Über *Passwort zurücksetzen* bekommt das gewählte Konto ein zufälliges Passwort. Es wird
nur einmal angezeigt, der Admin gibt es selbst weiter. Das alte Passwort und alle bestehenden Sitzungen des Kontos
gelten danach nicht mehr; Passkeys und GitHub-Verknüpfung bleiben. Auch Konten ohne Passwort bekommen so eines.

Nachvollziehbar: Jeder von der Verwaltung gesetzte Tag trägt in `data/logbuch.json` die Konto-ID des Admins
(`eingetragenVon`), dazu kommt ein Eintrag in `adminProtokoll` (`admin`, `benutzerId`, `datum`, `art`, `vorher`, `zeit`).

API (ohne Anmeldung 401, ohne Admin-Recht 403; schreibende Aufrufe nur vom eigenen Ursprung):

- `GET /api/admin/konten` – alle Konten: `id`, `kurzId`, Name, E-Mail, `stammdatenVollstaendig`, Eintritt, Bundesland, GitHub-Login, `admin`
- `GET /api/admin/wochen?benutzer=<Konto-ID>&montag=2026-03-09&wochen=1` – Wochen ab Montag wie im Logbuch, dazu `vorige`/`naechste`, Statistik und Protokoll des Benutzers
- `POST /api/admin/tag` – `{ benutzer, datum, art: "buero" | "entsendung" | null }`
- `PUT /api/admin/stammdaten` – `{ benutzer, name, geschlecht, bundesland, eintritt }` (die E-Mail bleibt)
- `POST /api/admin/passwort` – `{ benutzer }`, Antwort `{ passwort }` mit dem neuen Zufallspasswort (gespeichert wird nur der Hash)
- `GET`, `PUT`, `DELETE /api/admin/mailserver` – `{ host, port, benutzer, passwort, absender, unverschluesselt, adresse }`; die Antwort enthält statt des Passworts nur `passwortGesetzt`
- `POST /api/admin/mailserver/test` – Test-E-Mail an die eigene Adresse
- `GET /api/admin/protokoll?benutzer=<Konto-ID>` – letzte 50 Einträge, neueste zuerst, mit Namen (`benutzer` optional)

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
Die Daten (Konten, Logbuch, Sitzungsschlüssel) liegen im Ordner `./data` neben der `compose.yaml`
und überstehen Neustarts und Updates. Zum Sichern genügt es, diesen Ordner zu kopieren.
Der Container startet als root, übergibt `./data` an den Benutzer `node` (UID 1000) und läuft danach
als `node` weiter (`server/rechte.js`). Ein `chown` von Hand ist also nicht nötig.
`.env` enthält Geheimnisse und wird nicht eingecheckt.

**Umzug aus dem früheren Volume:** Bis Dezember 2026 lagen die Daten im Docker-Volume
`<ordnername>_daten`, z. B. `praesenzregister_daten`. So kommen sie nach `./data`:

```bash
docker compose down
docker volume ls | grep daten                     # Namen des alten Volumes suchen
mkdir -p data
docker run --rm -v praesenzregister_daten:/alt -v "$PWD/data":/neu alpine cp -a /alt/. /neu/
docker compose up -d
```
Hinter einem Reverse Proxy mit HTTPS `RP_ID`, `ORIGIN` und `COOKIE_SECURE=1` setzen.

## Konten und Passkeys

Registrierung mit E-Mail und Passwort (scrypt-gehasht), dazu die Stammdaten nach § 2a.
Nach der Anmeldung lassen sich Passkeys hinterlegen (Face ID, Touch ID, Windows Hello, Sicherheitsschlüssel);
danach geht die Anmeldung ohne Passwort. Das eigene Passwort lässt sich im Konto ändern, alle anderen
Sitzungen enden dabei. Alles ohne zusätzliche Abhängigkeiten.

Daten: `data/benutzer.json`. Sitzungen: signiertes HttpOnly-Cookie (30 Tage).

| Variable | Zweck |
| --- | --- |
| `SESSION_SECRET` | Schlüssel für Sitzungs-Cookies (sonst automatisch erzeugt in `data/`) |
| `RP_ID` | Domain für Passkeys, z. B. `praesenzregister.example.de` |
| `ORIGIN` | Vollständiger Ursprung, z. B. `https://praesenzregister.example.de` |
| `COOKIE_SECURE=1` | Cookie nur über HTTPS senden |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Anmeldung mit GitHub (siehe unten); ohne diese Werte erscheint kein GitHub-Knopf |
| `ADMIN_EMAILS` | E-Mail-Adressen der Admins, durch Komma getrennt (siehe *Verwaltung (Admin)*) |
| `SMTP_HOST`, `SMTP_FROM` … | E-Mail-Versand für *Passwort vergessen?* (siehe unten) |
| `DATA_DIR` | Datenordner (Standard `data/`) |

### Passwort vergessen (E-Mail-Versand)

Mit einem SMTP-Server können Mitglieder ihr Passwort selbst zurücksetzen: *Passwort vergessen?* auf der Anmeldeseite
schickt einen Link, der 60 Minuten und nur einmal gilt (höchstens drei Links je Konto und Stunde). Mit dem neuen
Passwort enden alle anderen Sitzungen des Kontos. Ohne SMTP-Server verweist die Anmeldeseite auf die Verwaltung.

**Einrichten in der App:** Admins tragen den Mailserver im Reiter *Verwaltung* unter *E-Mail-Versand* ein und schicken
sich dort eine Test-E-Mail. Die Angaben samt Passwort liegen in `data/mailserver.json` (nur für den Server lesbar);
das Passwort zeigt die App nie wieder an.

**Oder über die Umgebung.** Ein Eintrag in der Verwaltung hat Vorrang:

| Variable | Zweck |
| --- | --- |
| `SMTP_HOST` | Mailserver, z. B. `smtp.firma.de` |
| `SMTP_PORT` | `587` mit STARTTLS (Standard) oder `465` mit TLS |
| `SMTP_USER`, `SMTP_PASSWORD` | Zugangsdaten, falls der Server eine Anmeldung verlangt |
| `SMTP_FROM` | Absender, z. B. `Präsenzregister <register@firma.de>` |
| `SMTP_UNVERSCHLUESSELT=1` | ohne Verschlüsselung senden, nur für einen Mailserver im eigenen Netz |

Auf diesem Weg muss auch `ORIGIN` gesetzt sein, denn daraus entsteht der Link. Schlägt der Versand fehl, steht der Grund im
Protokoll des Servers; die Anmeldeseite verrät nicht, ob es zu einer Adresse ein Konto gibt.

### Anmeldung mit GitHub

1. Auf GitHub unter *Settings → Developer settings → OAuth Apps → New OAuth App* eine App anlegen.
2. *Homepage URL*: `https://euer-server`, *Authorization callback URL*: `https://euer-server/api/konto/github/callback`.
3. Client-ID und ein neu erzeugtes Client-Secret als `GITHUB_CLIENT_ID` und `GITHUB_CLIENT_SECRET` setzen,
   z. B. `docker run … -e GITHUB_CLIENT_ID=… -e GITHUB_CLIENT_SECRET=…`.

Neue Mitglieder legen so ohne Passwort ein Konto an und ergänzen danach Geschlecht, Bundesland und Eintritt.
Gibt es schon ein Konto mit derselben bestätigten E-Mail-Adresse, wird es mit GitHub verknüpft;
angemeldete Mitglieder können GitHub im Konto auch selbst verknüpfen.

Passkeys funktionieren nur über HTTPS (oder `localhost`). Hinter einem Reverse Proxy bitte
`X-Forwarded-Proto` und `X-Forwarded-Host` setzen oder `RP_ID`/`ORIGIN` angeben.

## Schlüsselanhänger (3D-Druck)

In `3d/` liegt ein Schlüsselanhänger mit dem Logo: grüne Grundplatte (51 × 60,5 × 3,2 mm) mit Öse,
darauf das Logo 0,8 mm erhaben in Gold.

- `schluesselanhaenger.3mf` – ein Objekt mit zwei Teilen (Grundplatte, Logo) für Mehrfarbdruck (AMS, MMU)
- `schluesselanhaenger-basis.stl` / `schluesselanhaenger-logo.stl` – die Teile einzeln
- Ohne Mehrfarb-Einheit: beide STL zusammen als ein Objekt laden und bei **3,2 mm** einen Filamentwechsel einfügen

Neu erzeugen: `python3 scripts/schluesselanhaenger.py` (Kranz aus 14 kleinen Sternen um den Würfel-Fünfer) oder
`python3 scripts/schluesselanhaenger.py vier` (vier Sterne oben, rechts, unten, links).
