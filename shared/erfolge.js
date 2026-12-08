// Amtlicher Erfolgskatalog (§ 13) – 50 Erfolge.
// icon: Name eines Material Design Icons (pictogrammers.com/library/mdi), siehe shared/icons.js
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
// Schwellenwert-Prüfung, die zugleich ihren Fortschritt kennt (z. B. „7 von 10“)
const ab = (feld, ziel) => Object.assign((s) => (s[feld] ?? 0) >= ziel, { feld, ziel });

// Fortschritt eines noch gesperrten Erfolgs als [wert, ziel], sonst null
export function erfolgFortschritt(e, s) {
  if (!e.pruefe?.ziel) return null;
  return [Math.min(s[e.pruefe.feld] ?? 0, e.pruefe.ziel), e.pruefe.ziel];
}

export const erfolge = [
  // Meilensteine
  E('grundstein', 'Grundsteinlegung', 'meilenstein', 'crane', 'bauen', 'Erste Perfekte Woche', ab('gesamt', 1)),
  E('fuenfkampf', 'Fünfkampf', 'meilenstein', 'medal', 'glanz', '5 Perfekte Wochen in einem Kalenderjahr', ab('maxImJahr', 5)),
  E('zehnkampf', 'Zehnkampf', 'meilenstein', 'trophy', 'glanz', '10 Perfekte Wochen in einem Kalenderjahr', ab('maxImJahr', 10)),
  E('zwanzigender', 'Zwanzigender', 'meilenstein', 'trophy-award', 'wackeln', '20 Perfekte Wochen in einem Kalenderjahr', ab('maxImJahr', 20)),
  E('halbjahr', 'Halbes Jahr Präsenz', 'meilenstein', 'calendar-month', 'blaettern', '26 Perfekte Wochen in einem Kalenderjahr', ab('maxImJahr', 26)),
  E('silber', 'Silberjubiläum', 'meilenstein', 'podium-silver', 'glanz', '25 Perfekte Wochen insgesamt', ab('gesamt', 25)),
  E('gold', 'Goldjubiläum', 'meilenstein', 'podium-gold', 'glanz', '50 Perfekte Wochen insgesamt', ab('gesamt', 50)),
  E('jahrhundert', 'Jahrhundertleistung', 'meilenstein', 'crown', 'puls', '100 Perfekte Wochen insgesamt', ab('gesamt', 100)),

  // Serien
  E('zweiklang', 'Zweiklang', 'serie', 'music-note', 'schweben', 'Serie von 2 Perfekten Wochen', ab('besteSerie', 2)),
  E('dreiklang', 'Dreiklang', 'serie', 'music', 'schweben', 'Serie von 3 Perfekten Wochen', ab('besteSerie', 3)),
  E('monatsweihe', 'Monatsweihe', 'serie', 'calendar-check', 'blaettern', 'Serie von 4 Perfekten Wochen', ab('besteSerie', 4)),
  E('achterbahn', 'Achterbahn', 'serie', 'sine-wave', 'achterbahn', 'Serie von 8 Perfekten Wochen', ab('besteSerie', 8)),
  E('quartalsfestung', 'Quartalsfestung', 'serie', 'castle', 'aufsteigen', 'Serie von 13 Perfekten Wochen', ab('besteSerie', 13)),
  E('mauer', 'Halbjahresmauer', 'serie', 'wall', 'stapeln', 'Serie von 26 Perfekten Wochen', ab('besteSerie', 26)),
  E('flamme', 'Ewige Flamme', 'serie', 'fire', 'flackern', 'Serie von 52 Perfekten Wochen', ab('besteSerie', 52)),
  E('unbeugsam', 'Unbeugsam', 'serie', 'arm-flex', 'stampfen', '3 Reine Perfekte Wochen in Serie', ab('besteSerieA', 3)),
  E('comeback', 'Comeback', 'serie', 'autorenew', 'drehen', 'Neue Serie von 3 nach einer beendeten Serie', (s) => s.serienAb3 >= 2),
  E('adler', 'Bestmarkenjäger', 'serie', 'bird', 'fliegen', 'Eigene Bestmarke bei Serien übertroffen', (s) => s.bestmarkeGebrochen),

  // Wertigkeit & Entsendung
  E('reinheitsgebot', 'Reinheitsgebot', 'klasse', 'diamond-stone', 'glanz', 'Erste Reine Perfekte Woche (Klasse A)', ab('klasseA', 1)),
  E('hundertpunkter', 'Volltreffer', 'klasse', 'bullseye-arrow', 'treffer', '10 Wochen mit vollen 100 WP', ab('klasseA', 10)),
  E('tausender', 'Tausendpunkter', 'klasse', 'abacus', 'puls', '1.000 WP in einem Kalenderjahr', ab('maxWpImJahr', 1000)),
  E('gipfel', 'Fünftausender', 'klasse', 'terrain', 'aufsteigen', '5.000 WP insgesamt', ab('wpGesamt', 5000)),
  E('diplomat', 'Diplomatischer Dienst', 'klasse', 'bag-suitcase', 'rollen', 'Erste Perfekte Woche unter Entsendung', ab('klasseB', 1)),
  E('weltenbummler', 'Weltenbummler', 'klasse', 'earth', 'drehen', '5 Perfekte Wochen unter Entsendung', ab('klasseB', 5)),
  E('vielflieger', 'Vielflieger', 'klasse', 'airplane', 'fliegen', 'Perfekte Woche mit 5 Entsendungstagen', ab('maxEntsendung', 5)),
  E('kurzbesuch', 'Kurzbesuch', 'klasse', 'train', 'fahren', 'Perfekte Woche mit genau 1 Entsendungstag', (s) => s.genauEinEntsendungstag),
  E('hauptstadt', 'Hauptstadtmission', 'klasse', 'teddy-bear', 'wackeln', 'Entsendung nach Berlin', (s) => s.ziele.includes('berlin')),

  // Kalender & Jahreszeiten
  E('jahresauftakt', 'Jahresauftakt', 'kalender', 'firework', 'explodieren', 'Erste volle Arbeitswoche des Jahres als Perfekte Woche', null),
  E('winterfest', 'Winterfest', 'kalender', 'snowflake', 'schnee', 'Perfekte Woche im Januar oder Februar', (s) => s.monate.some((m) => m === 1 || m === 2)),
  E('fruehling', 'Frühlingserwachen', 'kalender', 'flower', 'wachsen', 'Perfekte Woche im März, April oder Mai', (s) => s.monate.some((m) => m >= 3 && m <= 5)),
  E('hitze', 'Hitzeresistent', 'kalender', 'white-balance-sunny', 'drehen', 'Perfekte Woche im Juli oder August', (s) => s.monate.some((m) => m === 7 || m === 8)),
  E('herbst', 'Laubbläser', 'kalender', 'leaf', 'fallen', 'Perfekte Woche im Oktober oder November', (s) => s.monate.some((m) => m === 10 || m === 11)),
  E('advent', 'Adventsdisziplin', 'kalender', 'candle', 'flackern', 'Perfekte Woche in der Adventszeit', null),
  E('schlussspurt', 'Schlussspurt', 'kalender', 'pine-tree', 'glanz', 'Letzte Arbeitswoche vor Weihnachten als Perfekte Woche', null),
  E('jahreszeiten', 'Vier Jahreszeiten', 'kalender', 'weather-partly-rainy', 'drehen', 'Perfekte Wochen in allen vier Jahreszeiten eines Jahres', null),
  E('rosenmontag', 'Karnevalsresistent', 'kalender', 'drama-masks', 'wackeln', 'Perfekte Woche nach Rosenmontag', null),
  E('ferien', 'Ferienheld', 'kalender', 'beach', 'schweben', 'Perfekte Woche in den Sommerferien, wenn das Büro leer ist', null),

  // Wochentage
  E('montag', 'Montagsbezwinger', 'wochentag', 'coffee', 'dampfen', '10 Perfekte Wochen – jeder Montag zählt doppelt im Herzen', ab('gesamt', 10)),
  E('dienstag', 'Dienstagsroutinier', 'wochentag', 'sunglasses', 'schweben', 'Der Easy-Tag: 25 Dienstage im Büro', null),
  E('waffel', 'Waffelweihe', 'wochentag', 'grid-large', 'dampfen', 'Waffelmittwoch: 10 Mittwoche im Büro mit Waffel', null),
  E('donnerstag', 'Donnerwetter', 'wochentag', 'lightning-bolt', 'blitz', '20 Perfekte Wochen – der Donnerstag hat nie gesiegt', ab('gesamt', 20)),
  E('freitag', 'Freitagsbezwinger', 'wochentag', 'sword-cross', 'stampfen', 'Der Endgegner: 15 Freitage in Perfekten Wochen besiegt', ab('gesamt', 15)),

  // Ehre & Logbuch
  E('wortgehalten', 'Wort gehalten', 'ehre', 'handshake', 'wackeln', 'Angekündigte Perfekte Woche erfolgreich absolviert (§ 15)', ab('angekuendigtGeschafft', 1)),
  E('ankuendiger', 'Seriöser Ankündiger', 'ehre', 'script-text', 'entrollen', '5 angekündigte Perfekte Wochen geschafft', ab('angekuendigtGeschafft', 5)),
  E('grossmaul', 'Spott mit Würde', 'ehre', 'bullhorn', 'wackeln', 'Angekündigt und gescheitert – mit Haltung getragen', ab('angekuendigtGescheitert', 1)),
  E('gleichzieher', 'Gleichzieher', 'ehre', 'scale-balance', 'wippen', 'Quote eines Kollegen anteilig eingeholt (§ 11)', null),
  E('teamgeist', 'Teamgeist', 'ehre', 'account-group', 'puls', 'Perfekte Woche in derselben Kalenderwoche wie ein Kollege', null),
  E('aeltestenrat', 'Ältestenrat', 'ehre', 'bank', 'aufsteigen', 'Unter den zwei Besten des Vorjahres (§ 16)', null),
  E('logbuch', 'Logbuchführer', 'ehre', 'book-open-variant', 'blaettern', '10 Wochen im Logbuch eingetragen', ab('eintraege', 10)),
  E('sofa', 'Sofaflüchtling', 'ehre', 'sofa', 'wegrutschen', '3 Monate ohne einen einzigen Homeoffice-Tag', null),
];

if (erfolge.length !== 50) throw new Error(`Erfolgskatalog hat ${erfolge.length} statt 50 Einträge`);

// Mini-Erfolge: kleine Etappen innerhalb einer Woche, um die Crew bei Laune zu halten.
// Sie zählen ausdrücklich NICHT zu den 50 großen Erfolgen des amtlichen Katalogs.
export const miniErfolge = [
  E('schritt', 'Erster Schritt', 'mini', 'shoe-print', 'huepfen', 'Ein Bürotag in der Woche'),
  E('doppeltag', 'Doppeltag', 'mini', 'hand-peace', 'wackeln', 'Zwei Bürotage hintereinander'),
  E('dreisprung', 'Dreisprung', 'mini', 'kangaroo', 'huepfen', 'Drei Bürotage hintereinander'),
  E('zielgerade', 'Zielgerade', 'mini', 'flag-checkered', 'wippen', 'Vier Bürotage hintereinander – nur noch einer'),
  E('bergfest', 'Bergfest', 'mini', 'image-filter-hdr', 'aufsteigen', 'Montag bis Mittwoch im Büro'),
  E('montagsstart', 'Montagsstarter', 'mini', 'coffee-outline', 'dampfen', 'Die Woche im Büro begonnen'),
  E('easytag', 'Easy-Dienstag', 'mini', 'sunglasses', 'schweben', 'Dienstag im Büro – der leichteste Tag der Woche'),
  E('waffeltag', 'Waffelmittwoch', 'mini', 'grid-large', 'dampfen', 'Mittwoch im Büro – es gibt Waffeln'),
  E('freitagsmut', 'Freitagsmut', 'mini', 'sword-cross', 'stampfen', 'Freitag im Büro – dem Endgegner gestellt'),
  E('fruehaufsteher', 'Frühaufsteher', 'mini', 'weather-sunset-up', 'aufsteigen', 'Vor 8 Uhr im Büro'),
  E('lichtaus', 'Licht aus', 'mini', 'lightbulb-off', 'flackern', 'Als Letzter das Büro verlassen'),
  E('kaffeezeuge', 'Kaffeeküchenzeuge', 'mini', 'eye', 'puls', 'Einem Kollegen die Anwesenheit bezeugt (§ 14)'),
];
