# Offene Aufgaben

Stand: 08.12.2026

## 1. Kein seitliches Scrollen auf kleinen Bildschirmen
Auf dem Handy soll nichts mehr nach links und rechts gewischt werden müssen.
Betroffen sind heute:
- **Jahresübersicht:** Der Kalender (53 Wochen × 5 Tage) ist breiter als der Bildschirm.
  Idee: auf dem Handy senkrecht als Monatsblöcke, die Wochen als Zeilen.
- **Reiterleiste:** 7 Reiter in einer Zeile. Idee: auf zwei Zeilen umbrechen oder ein Menü-Knopf.
- **Abzeichen:** Kurz-URL und Einbettcode stehen in einer Zeile. Idee: umbrechen statt scrollen.

## 2. Die anderen Leute fehlen in der Auswahl
- **Jahresübersicht:** Die Personen-Auswahl zeigt nur das eigene Jahr. Die Kalender anderer
  Spieler liefert der Server noch nicht.
- **Erfolge und Abzeichen:** Dort erscheinen nur Konten mit vollständigen Stammdaten
  (Geschlecht, Bundesland, Eintritt). Wer sich z. B. über GitHub angemeldet und die Stammdaten
  nicht ergänzt hat, fehlt.

Offen: Was genau soll man von den anderen sehen? Den ganzen Kalender oder nur die Wertung je Woche?

## 3. Neue Seite: Übersicht aller Teilnehmer als Grid
Eine Tabelle: Zeilen = Teilnehmer, Spalten = Kalenderwochen, Zelle = Wertung der Woche
(Perfekt A/B, verfehlt, Feiertagswoche, offen). Dazu Kennzahlen je Person: Perfekte Wochen, WP,
Quote, Serie.
Muss auf dem Handy ohne seitliches Scrollen funktionieren (siehe 1), z. B. als
Karten je Person oder mit wenigen Wochen je Ansicht.

## 4. Admin: Wochen für andere Benutzer nachtragen
- Admin kann für jeden Benutzer Büro- und Entsendungstage eintragen und entfernen,
  auch außerhalb der 14 Tage für das Nachtragen.
- Vermutlich wochenweise wie im Logbuch, mit Auswahl des Benutzers.
- Änderungen nachvollziehbar speichern (wer hat wann für wen eingetragen).

## 5. Admin per E-Mail in der .env
- Neue Variable, z. B. `ADMIN_EMAIL=...` (auch mehrere, durch Komma getrennt?).
- Das Konto mit dieser E-Mail ist Admin, auch wenn es sich über GitHub anmeldet und
  GitHub dieselbe E-Mail liefert.
- In `.env.example`, `compose.yaml` und README aufnehmen.
