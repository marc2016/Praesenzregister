// Mini-Erfolge (§ 13b): Zähler je Woche aus dem Tagesstatus.
import { miniErfolge } from './erfolge.js';

// Zählt Mini-Erfolge je Woche. Gezählt werden nur echte Bürotage.
export function zaehleMinis(wochen) {
  const z = Object.fromEntries(miniErfolge.map((m) => [m.id, 0]));
  for (const w of wochen) {
    const b = w.tagesstatus.map((s) => s === 'buero');
    let lauf = 0, maxLauf = 0;
    for (const x of b) { lauf = x ? lauf + 1 : 0; maxLauf = Math.max(maxLauf, lauf); }
    if (b.some(Boolean)) z.schritt++;
    if (maxLauf >= 2) z.doppeltag++;
    if (maxLauf >= 3) z.dreisprung++;
    if (maxLauf >= 4) z.zielgerade++;
    if (b[0] && b[1] && b[2]) z.bergfest++;
    if (b[0]) z.montagsstart++;
    if (b[1]) z.easytag++;
    if (b[2]) z.waffeltag++;
    if (b[4]) z.freitagsmut++;
  }
  return z;
}
