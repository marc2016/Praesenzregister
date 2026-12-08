// Erzeugt shared/icons.js mit den SVG-Pfaden aller benutzten Material Design Icons (@mdi/js).
// So brauchen Server (Abzeichen) und App zur Laufzeit keine Abhängigkeit. Aufruf: npm run icons
import * as mdi from '@mdi/js';
import { writeFileSync } from 'node:fs';
import { erfolge, miniErfolge } from '../shared/erfolge.js';
import { KATALOG } from '../shared/errungenschaften.js';

// Icons der Oberfläche zusätzlich zu den Erfolgen
const OBERFLAECHE = [
  'office-building', 'bag-suitcase', 'bullhorn', 'check', 'check-decagram', 'star', 'play', 'close',
  'chevron-left', 'chevron-right', 'key-variant', 'github', 'star-four-points', 'snowflake', 'waves', 'menu-up',
  'account', 'account-alert', 'shield-crown', 'history',
  'crown', 'account-alert-outline',
  'menu', 'chevron-down',
];

const kamel = (name) => `mdi${name.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())}`;
const namen = [...new Set([...erfolge, ...miniErfolge, ...KATALOG].map((e) => e.icon).concat(OBERFLAECHE))].sort();
const fehlt = namen.filter((n) => !mdi[kamel(n)]);
if (fehlt.length) throw new Error(`Unbekannte Icons: ${fehlt.join(', ')}`);

const zeilen = namen.map((n) => `  '${n}': '${mdi[kamel(n)]}',`).join('\n');
writeFileSync('shared/icons.js', `// Material Design Icons (Pictogrammers, Apache License 2.0) – erzeugt von scripts/icons.js, nicht von Hand ändern.
// Jeder Eintrag ist ein SVG-Pfad für viewBox="0 0 24 24".
export const ICONS = {
${zeilen}
};

// Icon als SVG-Fragment für serverseitig erzeugte Grafiken: Mittelpunkt (x, y), Kantenlänge groesse
export function iconSvg(name, { x = 0, y = 0, groesse = 24, farbe = 'currentColor' } = {}) {
  const k = groesse / 24;
  return \`<path transform="translate(\${x - groesse / 2} \${y - groesse / 2}) scale(\${k})" d="\${ICONS[name] ?? ''}" fill="\${farbe}"/>\`;
}
`);
// Für CSS-Deko in Animationen (::before/::after): Icons als Masken-Variablen
const CSS_ICONS = ['star-four-points', 'snowflake', 'waves', 'menu-up'];
const maske = (n) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='${mdi[kamel(n)]}'/></svg>`)}")`;
writeFileSync('web/src/icons.css', `/* Material Design Icons als CSS-Masken – erzeugt von scripts/icons.js, nicht von Hand ändern. */
:root {
${CSS_ICONS.map((n) => `  --mdi-${n}: ${maske(n)};`).join('\n')}
}
`);
console.log(`shared/icons.js: ${namen.length} Icons, web/src/icons.css: ${CSS_ICONS.length} Masken`);
