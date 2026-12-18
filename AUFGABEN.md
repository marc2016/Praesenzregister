# Aufgaben

> Neue Aufgaben stehen als [GitHub Issues](https://github.com/marc2016/Praesenzregister/issues),
> siehe [AGENTS.md](AGENTS.md). Diese Datei ist nur noch das Archiv der ersten Runde.

Stand: 08.12.2026 – alle fünf Punkte erledigt.

## 1. Kein seitliches Scrollen auf kleinen Bildschirmen (erledigt)
Auf dem Handy soll nichts mehr nach links und rechts gewischt werden müssen.
Betroffen sind heute:
- **Jahresübersicht:** Der Kalender (53 Wochen × 5 Tage) ist breiter als der Bildschirm.
  Idee: auf dem Handy senkrecht als Monatsblöcke, die Wochen als Zeilen.
- **Reiterleiste:** 7 Reiter in einer Zeile. Idee: auf zwei Zeilen umbrechen oder ein Menü-Knopf.
- **Abzeichen:** Kurz-URL und Einbettcode stehen in einer Zeile. Idee: umbrechen statt scrollen.

## 2. Die anderen Leute fehlen in der Auswahl (erledigt)
- **Jahresübersicht:** Die Personen-Auswahl zeigt nur das eigene Jahr. Die Kalender anderer
  Spieler liefert der Server noch nicht.
- **Erfolge und Abzeichen:** Dort erscheinen nur Konten mit vollständigen Stammdaten
  (Geschlecht, Bundesland, Eintritt). Wer sich z. B. über GitHub angemeldet und die Stammdaten
  nicht ergänzt hat, fehlt.

Entschieden: Angemeldete sehen den ganzen Kalender der anderen Spieler.

## 3. Neue Seite: Übersicht aller Teilnehmer als Grid (erledigt)
Eine Tabelle: Zeilen = Teilnehmer, Spalten = Kalenderwochen, Zelle = Wertung der Woche
(Perfekt A/B, verfehlt, Feiertagswoche, offen). Dazu Kennzahlen je Person: Perfekte Wochen, WP,
Quote, Serie.
Muss auf dem Handy ohne seitliches Scrollen funktionieren (siehe 1), z. B. als
Karten je Person oder mit wenigen Wochen je Ansicht.

## 4. Admin: Wochen für andere Benutzer nachtragen (erledigt)
- Admin kann für jeden Benutzer Büro- und Entsendungstage eintragen und entfernen,
  auch außerhalb der 14 Tage für das Nachtragen.
- Vermutlich wochenweise wie im Logbuch, mit Auswahl des Benutzers.
- Änderungen nachvollziehbar speichern (wer hat wann für wen eingetragen).

## 5. Admin per E-Mail in der .env (erledigt)
- Neue Variable, z. B. `ADMIN_EMAIL=...` (auch mehrere, durch Komma getrennt?).
- Das Konto mit dieser E-Mail ist Admin, auch wenn es sich über GitHub anmeldet und
  GitHub dieselbe E-Mail liefert.
- In `.env.example`, `compose.yaml` und README aufnehmen.

## Umsetzung
1. Handy: Reiter im Menü, Jahresübersicht als gedrehtes Raster in zwei Halbjahresblöcken,
   Abzeichen-Code und Tabellen brechen um. Test prüft alle Reiter auf 412 und 360 px.
2. Jahresübersicht mit allen echten Spielern und Jahres-Auswahl (`/api/kalender?person=<Kurz-ID>`).
3. Reiter „Teilnehmer“ (`/api/teilnehmer`): Grid ab 1200 px, darunter Karten je Person.
4. Reiter „Verwaltung“ für Admins: Tage nachtragen ohne 14-Tage-Grenze, Protokoll, Stammdaten ergänzen.
5. `ADMIN_EMAILS` (mehrere durch Komma), auch für die Anmeldung über GitHub.
