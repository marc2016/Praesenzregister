// Amtlicher Erfolgskatalog (§ 13) – 50 Erfolge.
// anim: Name der CSS-Animation in web/src/animationen.css
// pruefe(stats): automatische Prüfung, sobald das Logbuch aktiv ist.
//   Fehlt pruefe, wird der Erfolg vom Ältestenrat manuell verliehen.

export const KATEGORIEN = {
  meilenstein: 'Meilensteine',
  serie: 'Serien',
  klasse: 'Wertigkeit & Entsendung',
  kalender: 'Kalender & Jahreszeiten',
  wochentag: 'Wochentage',
  ehre: 'Ehre & Logbuch',
};

const E = (id, name, kategorie, icon, anim, bedingung, pruefe) => ({ id, name, kategorie, icon, anim, bedingung, pruefe });

export const erfolge = [
  // Meilensteine
  E('grundstein', 'Grundsteinlegung', 'meilenstein', '🏗️', 'bauen', 'Erste Perfekte Woche', (s) => s.gesamt >= 1),
  E('fuenfkampf', 'Fünfkampf', 'meilenstein', '🏅', 'glanz', '5 Perfekte Wochen in einem Kalenderjahr', (s) => s.maxImJahr >= 5),
  E('zehnkampf', 'Zehnkampf', 'meilenstein', '🏆', 'glanz', '10 Perfekte Wochen in einem Kalenderjahr', (s) => s.maxImJahr >= 10),
  E('zwanzigender', 'Zwanzigender', 'meilenstein', '🦌', 'wackeln', '20 Perfekte Wochen in einem Kalenderjahr', (s) => s.maxImJahr >= 20),
  E('halbjahr', 'Halbes Jahr Präsenz', 'meilenstein', '📅', 'blaettern', '26 Perfekte Wochen in einem Kalenderjahr', (s) => s.maxImJahr >= 26),
  E('silber', 'Silberjubiläum', 'meilenstein', '🥈', 'glanz', '25 Perfekte Wochen insgesamt', (s) => s.gesamt >= 25),
  E('gold', 'Goldjubiläum', 'meilenstein', '🥇', 'glanz', '50 Perfekte Wochen insgesamt', (s) => s.gesamt >= 50),
  E('jahrhundert', 'Jahrhundertleistung', 'meilenstein', '💯', 'puls', '100 Perfekte Wochen insgesamt', (s) => s.gesamt >= 100),

  // Serien
  E('zweiklang', 'Zweiklang', 'serie', '🎵', 'schweben', 'Serie von 2 Perfekten Wochen', (s) => s.besteSerie >= 2),
  E('dreiklang', 'Dreiklang', 'serie', '🎶', 'schweben', 'Serie von 3 Perfekten Wochen', (s) => s.besteSerie >= 3),
  E('monatsweihe', 'Monatsweihe', 'serie', '🗓️', 'blaettern', 'Serie von 4 Perfekten Wochen', (s) => s.besteSerie >= 4),
  E('achterbahn', 'Achterbahn', 'serie', '🎢', 'achterbahn', 'Serie von 8 Perfekten Wochen', (s) => s.besteSerie >= 8),
  E('quartalsfestung', 'Quartalsfestung', 'serie', '🏰', 'aufsteigen', 'Serie von 13 Perfekten Wochen', (s) => s.besteSerie >= 13),
  E('mauer', 'Halbjahresmauer', 'serie', '🧱', 'stapeln', 'Serie von 26 Perfekten Wochen', (s) => s.besteSerie >= 26),
  E('flamme', 'Ewige Flamme', 'serie', '🔥', 'flackern', 'Serie von 52 Perfekten Wochen', (s) => s.besteSerie >= 52),
  E('unbeugsam', 'Unbeugsam', 'serie', '🗿', 'stampfen', '3 Reine Perfekte Wochen in Serie', (s) => s.besteSerieA >= 3),
  E('comeback', 'Comeback', 'serie', '🔄', 'drehen', 'Neue Serie von 3 nach einer beendeten Serie', (s) => s.serienAb3 >= 2),
  E('adler', 'Bestmarkenjäger', 'serie', '🦅', 'fliegen', 'Eigene Bestmarke bei Serien übertroffen', (s) => s.bestmarkeGebrochen),

  // Wertigkeit & Entsendung
  E('reinheitsgebot', 'Reinheitsgebot', 'klasse', '💎', 'glanz', 'Erste Reine Perfekte Woche (Klasse A)', (s) => s.klasseA >= 1),
  E('hundertpunkter', 'Volltreffer', 'klasse', '🎯', 'treffer', '10 Wochen mit vollen 100 WP', (s) => s.klasseA >= 10),
  E('tausender', 'Tausendpunkter', 'klasse', '🧮', 'puls', '1.000 WP in einem Kalenderjahr', (s) => s.maxWpImJahr >= 1000),
  E('gipfel', 'Fünftausender', 'klasse', '🏔️', 'aufsteigen', '5.000 WP insgesamt', (s) => s.wpGesamt >= 5000),
  E('diplomat', 'Diplomatischer Dienst', 'klasse', '🧳', 'rollen', 'Erste Perfekte Woche unter Entsendung', (s) => s.klasseB >= 1),
  E('weltenbummler', 'Weltenbummler', 'klasse', '🌍', 'drehen', '5 Perfekte Wochen unter Entsendung', (s) => s.klasseB >= 5),
  E('vielflieger', 'Vielflieger', 'klasse', '✈️', 'fliegen', 'Perfekte Woche mit 5 Entsendungstagen', (s) => s.maxEntsendung >= 5),
  E('kurzbesuch', 'Kurzbesuch', 'klasse', '🚄', 'fahren', 'Perfekte Woche mit genau 1 Entsendungstag', (s) => s.genauEinEntsendungstag),
  E('hauptstadt', 'Hauptstadtmission', 'klasse', '🐻', 'wackeln', 'Entsendung nach Berlin', (s) => s.ziele.includes('berlin')),

  // Kalender & Jahreszeiten
  E('jahresauftakt', 'Jahresauftakt', 'kalender', '🎆', 'explodieren', 'Erste volle Arbeitswoche des Jahres als Perfekte Woche', null),
  E('winterfest', 'Winterfest', 'kalender', '❄️', 'schnee', 'Perfekte Woche im Januar oder Februar', (s) => s.monate.some((m) => m === 1 || m === 2)),
  E('fruehling', 'Frühlingserwachen', 'kalender', '🌷', 'wachsen', 'Perfekte Woche im März, April oder Mai', (s) => s.monate.some((m) => m >= 3 && m <= 5)),
  E('hitze', 'Hitzeresistent', 'kalender', '☀️', 'drehen', 'Perfekte Woche im Juli oder August', (s) => s.monate.some((m) => m === 7 || m === 8)),
  E('herbst', 'Laubbläser', 'kalender', '🍂', 'fallen', 'Perfekte Woche im Oktober oder November', (s) => s.monate.some((m) => m === 10 || m === 11)),
  E('advent', 'Adventsdisziplin', 'kalender', '🕯️', 'flackern', 'Perfekte Woche in der Adventszeit', null),
  E('schlussspurt', 'Schlussspurt', 'kalender', '🎄', 'glanz', 'Letzte Arbeitswoche vor Weihnachten als Perfekte Woche', null),
  E('jahreszeiten', 'Vier Jahreszeiten', 'kalender', '🌦️', 'drehen', 'Perfekte Wochen in allen vier Jahreszeiten eines Jahres', null),
  E('rosenmontag', 'Karnevalsresistent', 'kalender', '🎭', 'wackeln', 'Perfekte Woche nach Rosenmontag', null),
  E('ferien', 'Ferienheld', 'kalender', '🏖️', 'schweben', 'Perfekte Woche in den Sommerferien, wenn das Büro leer ist', null),

  // Wochentage
  E('montag', 'Montagsbezwinger', 'wochentag', '☕', 'dampfen', '10 Perfekte Wochen – jeder Montag zählt doppelt im Herzen', (s) => s.gesamt >= 10),
  E('dienstag', 'Dienstagsroutinier', 'wochentag', '😎', 'schweben', 'Der Easy-Tag: 25 Dienstage im Büro', null),
  E('waffel', 'Waffelweihe', 'wochentag', '🧇', 'dampfen', 'Waffelmittwoch: 10 Mittwoche im Büro mit Waffel', null),
  E('donnerstag', 'Donnerwetter', 'wochentag', '⚡', 'blitz', '20 Perfekte Wochen – der Donnerstag hat nie gesiegt', (s) => s.gesamt >= 20),
  E('freitag', 'Freitagsbezwinger', 'wochentag', '🐉', 'stampfen', 'Der Endgegner: 15 Freitage in Perfekten Wochen besiegt', (s) => s.gesamt >= 15),

  // Ehre & Logbuch
  E('wortgehalten', 'Wort gehalten', 'ehre', '🤝', 'wackeln', 'Angekündigte Perfekte Woche erfolgreich absolviert (§ 15)', (s) => s.angekuendigtGeschafft >= 1),
  E('ankuendiger', 'Seriöser Ankündiger', 'ehre', '📜', 'entrollen', '5 angekündigte Perfekte Wochen geschafft', (s) => s.angekuendigtGeschafft >= 5),
  E('grossmaul', 'Spott mit Würde', 'ehre', '📢', 'wackeln', 'Angekündigt und gescheitert – mit Haltung getragen', (s) => s.angekuendigtGescheitert >= 1),
  E('gleichzieher', 'Gleichzieher', 'ehre', '⚖️', 'wippen', 'Quote eines Kollegen anteilig eingeholt (§ 11)', null),
  E('teamgeist', 'Teamgeist', 'ehre', '👥', 'puls', 'Perfekte Woche in derselben Kalenderwoche wie ein Kollege', null),
  E('aeltestenrat', 'Ältestenrat', 'ehre', '🏛️', 'aufsteigen', 'Unter den zwei Besten des Vorjahres (§ 16)', null),
  E('logbuch', 'Logbuchführer', 'ehre', '📖', 'blaettern', '10 Wochen im Logbuch eingetragen', (s) => s.eintraege >= 10),
  E('sofa', 'Sofaflüchtling', 'ehre', '🛋️', 'wegrutschen', '3 Monate ohne einen einzigen Homeoffice-Tag', null),
];

if (erfolge.length !== 50) throw new Error(`Erfolgskatalog hat ${erfolge.length} statt 50 Einträge`);

// Mini-Erfolge: kleine Etappen innerhalb einer Woche, um die Crew bei Laune zu halten.
// Sie zählen ausdrücklich NICHT zu den 50 großen Erfolgen des amtlichen Katalogs.
export const miniErfolge = [
  E('schritt', 'Erster Schritt', 'mini', '👣', 'huepfen', 'Ein Bürotag in der Woche'),
  E('doppeltag', 'Doppeltag', 'mini', '✌️', 'wackeln', 'Zwei Bürotage hintereinander'),
  E('dreisprung', 'Dreisprung', 'mini', '🦘', 'huepfen', 'Drei Bürotage hintereinander'),
  E('zielgerade', 'Zielgerade', 'mini', '🏁', 'wippen', 'Vier Bürotage hintereinander – nur noch einer'),
  E('bergfest', 'Bergfest', 'mini', '⛰️', 'aufsteigen', 'Montag bis Mittwoch im Büro'),
  E('montagsstart', 'Montagsstarter', 'mini', '☕', 'dampfen', 'Die Woche im Büro begonnen'),
  E('easytag', 'Easy-Dienstag', 'mini', '😎', 'schweben', 'Dienstag im Büro – der leichteste Tag der Woche'),
  E('waffeltag', 'Waffelmittwoch', 'mini', '🧇', 'dampfen', 'Mittwoch im Büro – es gibt Waffeln'),
  E('freitagsmut', 'Freitagsmut', 'mini', '🐉', 'stampfen', 'Freitag im Büro – dem Endgegner gestellt'),
  E('fruehaufsteher', 'Frühaufsteher', 'mini', '🌅', 'aufsteigen', 'Vor 8 Uhr im Büro'),
  E('lichtaus', 'Licht aus', 'mini', '💡', 'flackern', 'Als Letzter das Büro verlassen'),
  E('kaffeezeuge', 'Kaffeeküchenzeuge', 'mini', '👀', 'puls', 'Einem Kollegen die Anwesenheit bezeugt (§ 14)'),
];
