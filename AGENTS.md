# Arbeiten am Präsenzregister

Mehrere Personen arbeiten an diesem Projekt, jede eventuell mit eigenem KI-Agenten. Die
To-do-Liste sind die [GitHub Issues](https://github.com/marc2016/Praesenzregister/issues),
damit alle sofort sehen, wer woran arbeitet, unabhängig von Branches.

## Die To-do-Liste

Jede Aufgabe ist genau ein Issue, ein Branch und ein Pull Request. Der Zustand steht in Labels:

| Zustand   | Woran man es erkennt                                         | Board-Spalte |
| --------- | ------------------------------------------------------------ | ------------ |
| Offen     | Label `status: open`, niemand zugewiesen                     | Todo         |
| In Arbeit | Label `status: in progress`, die Person ist zugewiesen       | In Progress  |
| Im Review | Label `status: in review`, gesetzt sobald ein PR es schließt | In Review    |
| Erledigt  | Issue geschlossen, normalerweise durch den Merge des PRs     | Done         |

Jedes Issue hat außerdem genau ein Bereichs-Label:

- `area: core`: das Register selbst (Logbuch, Präsenz, Wertung, Satzung)
- `area: around`: alles drumherum (Konten, Einstellungen, Aussehen, Administration)
- `area: release`: CI, Build, Docker, Installation, Prozess

Fehler bekommen zusätzlich `bug`.

Der Workflow `.github/workflows/issue-status.yml` hält die Status-Spalte des
GitHub-Projects-Boards im Takt mit den Labels. **Label ändern, nicht die Karte:** eine von
Hand verschobene Karte springt bei der nächsten Änderung des Issues zurück.

## Regeln für Agenten (und Menschen)

Gilt für jede Aufgabe, die Code oder Doku ändert. Fragen, Reviews und Arbeit ohne Änderung
brauchen kein Issue.

1. **Erst nachsehen.** Offene Issues nach der Aufgabe durchsuchen:
   ```bash
   gh api -X GET search/issues -f q='repo:marc2016/Praesenzregister is:issue is:open <stichworte>'
   gh api 'repos/marc2016/Praesenzregister/issues?state=open&per_page=100'
   ```
2. **Arbeitet schon jemand daran** (`status: in progress` oder `status: in review`), anhalten
   und der eigenen Person sagen, wer zugewiesen ist und welcher Branch oder PR verlinkt ist.
   Nicht parallel arbeiten, außer die Person sagt es ausdrücklich.
3. **Gibt es kein Issue, eines anlegen:** kurzer Titel, ein, zwei Sätze zu Was und Warum,
   ein Bereichs-Label und `status: open`.
4. **Beim Start auf „in Arbeit“ setzen:** Label tauschen, Person zuweisen, Kommentar mit dem
   Branch hinterlassen.
   ```bash
   gh api -X DELETE 'repos/marc2016/Praesenzregister/issues/<n>/labels/status:%20open'
   gh api repos/marc2016/Praesenzregister/issues/<n>/labels -f 'labels[]=status: in progress'
   gh api repos/marc2016/Praesenzregister/issues/<n>/assignees -f 'assignees[]=<login>'
   gh api repos/marc2016/Praesenzregister/issues/<n>/comments -f body='Arbeit auf Branch `<branch>`.'
   ```
   Der Login ist der, mit dem die Sitzung handelt: `gh api user --jq .login`.
5. **Ein Branch pro Issue**, vom aktuellen `main`, benannt nach dem Issue:
   `<n>-<issue-titel-in-kebab-case>`, z. B. `42-export-als-pdf`. Keine von der Sitzung
   erfundenen Namen; schreibt die Umgebung des Agenten einen anderen Namen vor, vor dem Push
   nachfragen.
6. **Arbeit verlinken.** Commit-Nachrichten sind kurze Zusammenfassungen, die mit dem Issue
   enden, z. B. `PDF-Export ergänzen (#42)`. Der PR enthält `Closes #<n>`, damit der Merge das
   Issue schließt.
7. **Abbrechen ohne Abschluss:** Kommentar mit Erledigtem und Fehlendem hinterlassen und das
   Label zurück auf `status: open` setzen, wenn niemand weitermacht.
8. **Neue Ideen unterwegs** werden neue Issues mit `status: open`, statt nebenbei erledigt.

## Sonstiges

Code, Oberfläche, Commits und Doku sind auf Deutsch. Vor dem Commit `npm run build`, damit
`web/dist` zum Quellcode passt.
