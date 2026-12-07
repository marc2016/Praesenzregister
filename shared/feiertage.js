// Gesetzliche Feiertage je Bundesland (§ 6) – automatisch berechnet, ohne Pflege.
// Bewegliche Feiertage hängen am Ostersonntag (Gaußsche Osterformel, gregorianisch).

export const BUNDESLAENDER = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg',
  HE: 'Hessen', MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
};

function ostersonntag(j) {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(j, monat - 1, tag);
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function feiertage(jahr, land = 'NW') {
  const o = ostersonntag(jahr);
  const liste = [
    [new Date(jahr, 0, 1), 'Neujahr'],
    [plus(o, -2), 'Karfreitag'],
    [plus(o, 1), 'Ostermontag'],
    [new Date(jahr, 4, 1), 'Tag der Arbeit'],
    [plus(o, 39), 'Christi Himmelfahrt'],
    [plus(o, 50), 'Pfingstmontag'],
    [new Date(jahr, 9, 3), 'Tag der Deutschen Einheit'],
    [new Date(jahr, 11, 25), '1. Weihnachtstag'],
    [new Date(jahr, 11, 26), '2. Weihnachtstag'],
  ];
  const nur = (laender, datum, name) => { if (laender.includes(land)) liste.push([datum, name]); };
  nur(['BW', 'BY', 'ST'], new Date(jahr, 0, 6), 'Heilige Drei Könige');
  nur(['BE', 'MV'], new Date(jahr, 2, 8), 'Internationaler Frauentag');
  nur(['BW', 'BY', 'HE', 'NW', 'RP', 'SL'], plus(o, 60), 'Fronleichnam');
  nur(['SL'], new Date(jahr, 7, 15), 'Mariä Himmelfahrt');
  nur(['TH'], new Date(jahr, 8, 20), 'Weltkindertag');
  nur(['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH'], new Date(jahr, 9, 31), 'Reformationstag');
  nur(['BW', 'BY', 'NW', 'RP', 'SL'], new Date(jahr, 10, 1), 'Allerheiligen');
  if (land === 'SN') { // Buß- und Bettag: Mittwoch vor dem 23. November
    const d = new Date(jahr, 10, 22);
    while (d.getDay() !== 3) d.setDate(d.getDate() - 1);
    liste.push([d, 'Buß- und Bettag']);
  }
  return Object.fromEntries(liste.map(([d, n]) => [iso(d), n]).sort());
}
