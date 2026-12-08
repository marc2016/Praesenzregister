// Einbettbares Abzeichen (SVG) – Name, Titel, Erfolge und Mini-Erfolge.
// Wird vom Server unter /b/<person>.svg ausgeliefert und in der App als Vorschau gezeigt.
import { erfolge, miniErfolge } from './erfolge.js';
import { iconSvg } from './icons.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function abzeichenSvg(profil) {
  const B = 520, H = 200;
  const icons = profil.erfolge.slice(-12).map((e, i) =>
    `<g transform="translate(${150 + i * 30} 118)"><circle r="13" fill="#1e2d52" stroke="#c9962e" stroke-width="1.2"/>${iconSvg(e.icon, { groesse: 16, farbe: '#F3D27A' })}</g>`).join('');
  // Mini-Erfolge: Icon und Zähler nebeneinander, so viele wie in die Zeile passen
  let mx = 232;
  const topMinis = miniErfolge
    .map((m) => ({ ...m, n: profil.minis[m.id] || 0 }))
    .filter((m) => m.n > 0).sort((a, b) => b.n - a.n).slice(0, 7)
    .map((m) => {
      const breite = 22 + String(m.n).length * 7;
      if (mx + breite > B - 12) return '';
      const teil = `${iconSvg(m.icon, { x: mx + 7, y: 166, groesse: 14, farbe: '#c9d1e3' })}<text x="${mx + 16}" y="170" font-family="Arial, sans-serif" font-size="12" fill="#c9d1e3">×${m.n}</text>`;
      mx += breite + 8;
      return teil;
    }).join('');
  const s = profil.statistik;
  // Lange Titel (z. B. „Amtierende Präsenzmeisterin“) dürfen nicht unter den Meisterstern laufen
  const kopfzeile = `PRÄSENZREGISTER · ${profil.titel.toUpperCase()}`;
  const kopfzeileZuLang = kopfzeile.length * 8.7 > 300;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}" viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(profil.name)} – ${esc(profil.titel)} – ${profil.erfolge.length} von ${erfolge.length} Erfolgen">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset=".5" stop-color="#E0AE3E"/><stop offset="1" stop-color="#9A6B12"/></linearGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a52"/><stop offset="1" stop-color="#0e1630"/></linearGradient>
  </defs>
  <rect x="1.5" y="1.5" width="${B - 3}" height="${H - 3}" rx="14" fill="url(#bg)" stroke="url(#g)" stroke-width="3"/>
  <g transform="translate(70 92)">
    <circle r="50" fill="#0e1630" stroke="url(#g)" stroke-width="3"/>
    <circle r="43" fill="none" stroke="url(#g)" stroke-width=".8" stroke-dasharray="2 3"/>
    <g fill="url(#g)">${[[-14, -9], [14, -9], [0, 5], [-14, 19], [14, 19]].map(([x, y]) => `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2.8"/>`).join('')}</g>
    <path d="M0 -38 l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="url(#g)"/>
  </g>
  <text x="150" y="40" font-family="Arial, sans-serif" font-size="11" letter-spacing="2" fill="#F3D27A"${kopfzeileZuLang ? ' textLength="300" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(kopfzeile)}</text>
  <text x="150" y="72" font-family="'IBM Plex Sans', Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="#ffffff">${esc(profil.name)}</text>
  <text x="150" y="96" font-family="Arial, sans-serif" font-size="13" fill="#c9d1e3">${profil.erfolge.length}/${erfolge.length} Erfolge · ${s.gesamt} Perfekte Wochen · ${profil.beglaubigt ?? 0} beglaubigt · ${s.wpGesamt} WP</text>
  ${icons || '<text x="150" y="123" font-family="Arial, sans-serif" font-size="12" fill="#9aa4b8">Noch keine Erfolge – die erste Perfekte Woche wartet.</text>'}
  <text x="150" y="170" font-family="Arial, sans-serif" font-size="12" fill="#c9d1e3">Mini-Erfolge${topMinis ? '' : '  folgen'}</text>${topMinis}
  ${profil.istMeister ? `<g class="meisterstern" transform="translate(${B - 40} 34)"><circle r="18" fill="url(#g)"/>${iconSvg('star', { groesse: 22, farbe: '#14213d' })}</g>` : ''}
</svg>`;
}
