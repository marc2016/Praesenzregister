// Offizielle Satzung der Perfekten Woche – maschinenlesbare Fassung.
// Einzige Quelle der Wahrheit für Server und Web-App.

export const WERTPUNKTE = { buerotag: 20, entsendungstag: 12 };

export function bewerteWoche({ buerotage = 0, entsendungstage = 0, homeoffice = 0, urlaub = 0, feiertage = 0, krank = 0 }) {
  if (urlaub || feiertage || krank) return { status: 'neutral', wp: 0, klasse: null };
  if (homeoffice || buerotage + entsendungstage < 5) return { status: 'verfehlt', wp: 0, klasse: null };
  const wp = buerotage * WERTPUNKTE.buerotag + entsendungstage * WERTPUNKTE.entsendungstag;
  return { status: 'perfekt', wp, klasse: entsendungstage === 0 ? 'A' : 'B' };
}

export const wertigkeitstafel = [0, 1, 2, 3, 4, 5].map((e) => ({
  entsendungstage: e,
  buerotage: 5 - e,
  ...bewerteWoche({ buerotage: 5 - e, entsendungstage: e }),
}));

// Stammdaten (§ 2a): geschlecht 'm' | 'w' | 'd'
export const GESCHLECHTER = { m: 'männlich', w: 'weiblich', d: 'divers' };

// Titel in allen Formen nach § 2a
export const TITEL = {
  praesenzmeister: { m: 'Amtierender Präsenzmeister', w: 'Amtierende Präsenzmeisterin', d: 'Amtierende:r Präsenzmeister:in' },
  jahresmeister: { m: 'Präsenzmeister', w: 'Präsenzmeisterin', d: 'Präsenzmeister:in' },
  grossmeister: { m: 'Gründungs-Großmeister', w: 'Gründungs-Großmeisterin', d: 'Gründungs-Großmeister:in' },
};
export const titel = (art, geschlecht = 'd') => TITEL[art][geschlecht] ?? TITEL[art].d;

export const EHRENTAFEL = {
  gruendungsGrossmeister: [{ name: 'Marc', geschlecht: 'm' }, { name: 'Martin', geschlecht: 'm' }],
  amtierenderPraesenzmeister: { name: 'Martin', geschlecht: 'm', stand: '7. Dezember 2026' },
};

export const regelwerk = {
  titel: 'Offizielle Satzung der Perfekten Woche',
  app: 'Präsenzregister',
  fassung: '7. Dezember 2026',
  praeambel: [
    'Die Perfekte Woche ist die höchste Disziplin der hybriden Arbeitswelt. Sie verlangt fünf Bürotage am Stück, obwohl das heimische Sofa jederzeit rechtlich zulässig wäre.',
    'Diese Satzung schafft verbindliche Regeln für Wertung, Sonderfälle und Auszeichnungen. Sie schützt die Disziplin vor Verwässerung und ihre Ausübenden vor Belächeln.',
  ],
  teile: [
    {
      titel: 'Teil I – Begriffsbestimmungen und Wertungszeitraum',
      paragraphen: [
        ['§ 1', 'Perfekte Woche', 'Eine Perfekte Woche liegt vor, wenn ein Mitglied an allen fünf Arbeitstagen einer Kalenderwoche (Montag bis Freitag) im Büro anwesend ist.'],
        ['§ 2', 'Mitglieder', 'Mitglied ist jede Person, deren Arbeitsvertrag Homeoffice erlaubt. Wer ohnehin jeden Tag ins Büro muss, ist nicht teilnahmeberechtigt; er erbringt keine Leistung, sondern erfüllt eine Pflicht.'],
        ['§ 2a', 'Stammdaten', 'Für jedes Mitglied werden Name, Eintrittsdatum, Geschlecht (männlich, weiblich, divers) und Bundesland erfasst. Titel und Anreden werden in der jeweils passenden Form geführt, etwa Amtierender Präsenzmeister, Amtierende Präsenzmeisterin oder Amtierende:r Präsenzmeister:in. Wo diese Satzung von Mitgliedern spricht, sind alle Geschlechter gemeint.'],
        ['§ 3', 'Anwesenheit', 'Ein Bürotag zählt, wenn das Mitglied den überwiegenden Teil seiner Arbeitszeit vor Ort verbringt. Kurzbesuche zum Kaffeeholen begründen keine Anwesenheit.'],
        ['§ 4', 'Wertungszeitraum', 'Gewertet wird je Kalenderjahr. Mit dem 1. Januar beginnt jedes Mitglied wieder bei null.'],
      ],
    },
    {
      titel: 'Teil II – Abwesenheiten und Entsendung',
      paragraphen: [
        ['§ 5', 'Urlaub', 'Urlaubstage werden nicht erfasst. Sie gelten wie jeder nicht eingetragene Tag als Homeoffice und annullieren die Perfekte Woche. Die Erholung sei dem Mitglied gegönnt, die Wertung nicht.'],
        ['§ 6', 'Gesetzliche Feiertage', 'Feiertage werden automatisch aus dem Bundesland der Stammdaten ermittelt und müssen nicht eingetragen werden. Ein Feiertag annulliert die Perfekte Woche; das Mitglied trifft keine Schuld, doch gewertet werden nur volle fünf Arbeitstage.'],
        ['§ 7', 'Krankheit', 'Krankheitstage werden nicht erfasst und gelten als Homeoffice. Wer krank ins Büro kommt, um die Wertung zu retten, wird nicht geehrt, sondern nach Hause geschickt.'],
        ['§ 8', 'Entsendung', 'Ein Arbeitstag auf Dienstreise gilt als Entsendungstag. Eine Woche mit Entsendung ist eine Perfekte Woche, jedoch von niederer Wertigkeit. Die genaue Abwertung regelt die Wertigkeitstafel in § 10a.'],
        ['§ 9', 'Externe Termine', 'Schulungen, Konferenzen und Kundentermine vor Ort gelten als Entsendung. Online-Schulungen von zu Hause gelten als Homeoffice.'],
      ],
    },
    {
      titel: 'Teil III – Wertung, Quote, Erfolge und Serien',
      paragraphen: [
        ['§ 10', 'Wertigkeitsklassen', 'Klasse A, Reine Perfekte Woche: fünf Bürotage ohne jede Entsendung – die höchste Form der Disziplin. Klasse B, Perfekte Woche unter Entsendung: mindestens ein Entsendungstag, alle übrigen Tage im Büro.'],
        ['§ 10a', 'Wertpunkte', 'Jeder Bürotag zählt 20 Wertpunkte (WP), jeder Entsendungstag 12 WP.'],
        ['§ 10b', 'Vorrang der Klasse A', 'Die Reine Perfekte Woche steht über allem. Keine Woche einer niederen Klasse kann ihr gleichgestellt werden, auch nicht durch Gutachten des Ältestenrats.'],
        ['§ 10c', 'Jahreswertung', 'Maßgeblich ist die Summe der Wertpunkte im Kalenderjahr.'],
        ['§ 11', 'Quote', 'Wer nicht das ganze Jahr im Unternehmen ist, wird anteilig gewertet: Quote = Summe der Wertpunkte geteilt durch die Beschäftigungswochen im Kalenderjahr. So tritt ein Neuzugang ab 1. April fair gegen ein Mitglied an, das seit Januar dabei ist. Gewertet wird bis zum Stichtag, höchstens bis 31. Dezember.'],
        ['§ 12', 'Rangfolge', 'Bei Gleichstand in der Quote entscheidet die Zahl der Wochen der Klasse A, danach die Zahl der beglaubigten Perfekten Wochen (§ 14a), danach die Summe der Wertpunkte.'],
        ['§ 12a', 'Amtierender Präsenzmeister', 'Den Titel – in der Form nach § 2a – trägt das Mitglied mit der besten Quote nach § 11, bei Gleichstand nach § 12. Der Titel wandert: Wer überholt wird, gibt ihn ohne Zeremonie, aber mit Würde ab.'],
        ['§ 12c', 'Präsenzmeister des Jahres', 'Mit Ablauf des 31. Dezember wird der Titel nach § 12a für das abgelaufene Kalenderjahr festgeschrieben. Wer ihn zu diesem Zeitpunkt trägt, wird als Präsenzmeister des Jahres – in der Form nach § 2a – in die Ruhmeshalle eingetragen, gemeinsam mit den Plätzen zwei und drei. Der Eintrag ist dauerhaft; danach beginnt die Wertung nach § 4 von vorn.'],
        ['§ 12b', 'Gründungs-Großmeister', 'Die Gründer des Präsenzregisters tragen den Ehrentitel Gründungs-Großmeister auf Lebenszeit. Der Titel ist nicht übertragbar, nicht erwerbbar und von jeder Quote unabhängig. Er berechtigt ausdrücklich dazu, beim Mittagessen auf ihn hinzuweisen.'],
        ['§ 13', 'Erfolge', 'Für besondere Leistungen werden Erfolge nach dem amtlichen Erfolgskatalog verliehen. Ein Erfolg gilt dauerhaft und überdauert den Jahreswechsel.'],
        ['§ 13b', 'Mini-Erfolge', 'Zur Hebung der Moral werden innerhalb einer Woche Mini-Erfolge verliehen. Sie zählen ausdrücklich nicht zu den 50 Erfolgen des Katalogs.'],
        ['§ 13c', 'Mehrfachverleihung', 'Jeder der 50 Erfolge wird nur einmal verliehen; das macht ihn wertvoll. Mini-Erfolge können beliebig oft errungen werden und werden mit Zähler geführt, etwa „Waffelmittwoch ×12“.'],
        ['§ 13d', 'Abzeichen', 'Jedes Mitglied erhält ein Abzeichen mit Name, aktuellem Titel, Erfolgen und Mini-Erfolgen. Es ist unter einer Kurz-URL abrufbar und darf auf anderen Webseiten eingebettet werden, um die eigene Überlegenheit angemessen zu dokumentieren.'],
        ['§ 13a', 'Serien', 'Eine Serie zählt aufeinanderfolgende Kalenderwochen mit Perfekter Woche. Eine Woche mit Homeoffice-Tag – auch mit nicht erfasstem Urlaubs- oder Krankheitstag – beendet die Serie. Wochen mit gesetzlichem Feiertag sind neutral: Sie zählen nicht, unterbrechen die Serie aber auch nicht.'],
      ],
    },
    {
      titel: 'Teil IV – Nachweis, Streitfälle, Schlussbestimmungen',
      paragraphen: [
        ['§ 14', 'Logbuch', 'Eingetragen werden ausschließlich Bürotage und Entsendungstage. Jeder Arbeitstag ohne Eintrag gilt als Homeoffice. Als Nachweis genügen Zeiterfassung, Parkhausbelege oder glaubwürdige Zeugen aus der Kaffeeküche.'],
        ['§ 14a', 'Beglaubigung', 'Eine Perfekte Woche kann freiwillig von einem anderen Mitglied bestätigt werden. Eine einzige Bestätigung genügt; weitere werden nicht gezählt, und Selbstbestätigung ist ausgeschlossen. Die beglaubigte Woche erhält das Siegel des Präsenzregisters. Unbeglaubigte Wochen zählen voll.'],
        ['§ 14b', 'Tagesbestätigung', 'Auch einzelne Büro- und Entsendungstage können von einem anderen Mitglied bestätigt werden, gern noch am selben Tag in der Kaffeeküche und jederzeit rückwirkend. Eine Bestätigung je Tag genügt. Sind alle fünf Tage einer Perfekten Woche bestätigt, gilt die Woche als beglaubigt nach § 14a; einzelne bestätigte Tage zählen für sich weder in der Wertung noch in der Rangfolge. Ändert sich der Eintrag, verfällt die Bestätigung des Tages.'],
        ['§ 15', 'Ankündigung', 'Eine geplante Perfekte Woche darf am Montag angekündigt werden. Eine Pflicht besteht nicht. Wer ankündigt und scheitert, trägt den Spott mit Würde.'],
        ['§ 16', 'Streitfälle', 'Bei Unstimmigkeiten wird stets ein Gründungs-Großmeister zu Rate gezogen. Ist ein Gründungs-Großmeister selbst Partei des Streits, berät der andere. Die Entscheidung trifft der Ältestenrat, bestehend aus den beiden Mitgliedern mit den meisten Perfekten Wochen des Vorjahres. Sie ist endgültig und wird nicht im Homeoffice gefällt.'],
        ['§ 17', 'Fairplay', 'Druck auf Kollegen, eine Perfekte Woche zu absolvieren, ist unzulässig. Die Teilnahme ist freiwillig; der Ruhm ist es auch.'],
        ['§ 18', 'Inkrafttreten', 'Diese Satzung tritt mit ihrer Veröffentlichung in Kraft. Änderungen beschließt der Ältestenrat.'],
      ],
    },
  ],
};

// § 11 – anteilige Wertung für Mitglieder, die nicht das ganze Jahr beschäftigt sind.
// Beschäftigungswochen = Wochen zwischen max(Eintritt, 1. Januar) und min(Stichtag, 31. Dezember).
export function beschaeftigungsWochen(eintritt, stichtag = new Date()) {
  const ende = new Date(stichtag);
  const jahresbeginn = new Date(ende.getFullYear(), 0, 1);
  const jahresende = new Date(ende.getFullYear(), 11, 31);
  const start = new Date(Math.max(new Date(eintritt), jahresbeginn));
  const bis = new Date(Math.min(ende, jahresende));
  const tage = (bis - start) / 86400000 + 1;
  return Math.max(0, tage / 7);
}

export function quote({ wertpunkte, eintritt, stichtag }) {
  const wochen = beschaeftigungsWochen(eintritt, stichtag);
  return { wochen, quote: wochen > 0 ? wertpunkte / wochen : 0 };
}
