// Logo des Präsenzregisters: Würfel-Fünfer (Montag bis Freitag) im Kranz aus 14 Sternen,
// umrahmt von zwei Ringen und der Bogenschrift. Koordinaten im 120 × 120-Raster, Mitte 60/60.
// Dasselbe Motiv trägt der Schlüsselanhänger (scripts/schluesselanhaenger.py).
// Erzeugt web/public/logo.svg und docs/logo.svg: npm run logo

const r2 = (n) => Math.round(n * 100) / 100;

// Fünf Felder wie beim Würfel, je 12,5 Einheiten, genau in der Mitte
export const FELDER = [[40, 40], [67.5, 40], [53.75, 53.75], [40, 67.5], [67.5, 67.5]];
export const FELD = 12.5;

// Fünfzackiger Stern um (cx, cy), Spitze zeigt in Richtung `winkel` (Grad, mathematisch, 90 = oben)
export function sternPfad(cx, cy, r, winkel = 90, innen = 0.45) {
  const p = [];
  for (let k = 0; k < 10; k++) {
    const a = ((winkel + k * 36) * Math.PI) / 180;
    const rr = k % 2 ? r * innen : r;
    p.push(`${r2(cx + rr * Math.cos(a))} ${r2(cy - rr * Math.sin(a))}`);
  }
  return `M${p.join('L')}Z`;
}

// Sternenkranz: 14 Sterne auf dem Radius 34, der erste oben, alle Spitzen nach außen
export const KRANZ = Array.from({ length: 14 }, (_, i) => 90 + (360 * i) / 14);
export const kranzPfad = () => KRANZ.map((w) => {
  const a = (w * Math.PI) / 180;
  return sternPfad(60 + 34 * Math.cos(a), 60 - 34 * Math.sin(a), 3.4, w);
}).join('');

// Innenteil (Würfel + Sterne) ohne Ringe und Schrift – für Abzeichen und kleine Größen
export function logoMitte(fuellung = 'url(#g)') {
  const felder = FELDER.map(([x, y]) => `<rect x="${x}" y="${y}" width="${FELD}" height="${FELD}" rx="3"/>`).join('');
  return `<g fill="${fuellung}">${felder}<path d="${kranzPfad()}"/></g>`;
}

export function logoSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="Präsenzregister – Die Perfekte Woche">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset=".45" stop-color="#E0AE3E"/><stop offset="1" stop-color="#9A6B12"/></linearGradient>
    <radialGradient id="bg" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#2A8A4E"/><stop offset="1" stop-color="#0F3D22"/></radialGradient>
    <path id="oben" d="M 15.4 60 A 44.6 44.6 0 0 1 104.6 60"/>
    <path id="unten" d="M 9.6 60 A 50.4 50.4 0 0 0 110.4 60"/>
  </defs>
  <circle cx="60" cy="60" r="58" fill="url(#bg)"/>
  <circle cx="60" cy="60" r="55" fill="none" stroke="url(#g)" stroke-width="2.4"/>
  <circle cx="60" cy="60" r="40.5" fill="none" stroke="url(#g)" stroke-width="1.2"/>
  <text font-family="'IBM Plex Sans', Arial, Helvetica, sans-serif" font-weight="700" font-size="8.4" letter-spacing="1.1" fill="url(#g)"><textPath href="#oben" startOffset="50%" text-anchor="middle">DIE PERFEKTE WOCHE</textPath></text>
  <text font-family="'IBM Plex Sans', Arial, Helvetica, sans-serif" font-weight="700" font-size="8.4" letter-spacing="1.1" fill="url(#g)"><textPath href="#unten" startOffset="50%" text-anchor="middle">PRÄSENZREGISTER</textPath></text>
  <g fill="url(#g)"><path d="M12.5 60 l1.6 -1.6 1.6 1.6 -1.6 1.6z"/><path d="M104.3 60 l1.6 -1.6 1.6 1.6 -1.6 1.6z"/></g>
  ${logoMitte()}
</svg>
`;
}
