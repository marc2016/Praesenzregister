// Plaketten für Errungenschaften – echte Abzeichen statt Ringe, nach dem Vorbild von Apple Fitness.
// Form nach Art: Monats-Challenge = Münze mit Zackenrand, limitiert = Sechseck, Stufen = Wappenschild.
// Metallrand: Monat und limitiert Gold, Stufen steigen auf von Bronze über Silber und Gold zu Platin.
// Gesperrte Plaketten sind grau, damit man sieht, was es noch zu holen gibt.
import { iconSvg } from './icons.js';

const MON = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];
export const METALLE = {
  bronze: ['#f7d6ae', '#c27c3e', '#6f3d14'],
  silber: ['#ffffff', '#c5cbd6', '#737d8f'],
  gold: ['#fff1b8', '#e0ae3e', '#8a5c0c'],
  platin: ['#f4fbff', '#a9d6ec', '#3f6f96'],
};
const STUFEN_METALL = ['bronze', 'silber', 'gold', 'platin'];
const GRAU = { metall: ['#f4f5f8', '#c9ced8', '#9ba3b2'], flaeche: ['#e9ecf1', '#c7cdd7'], icon: '#9ea7b6', band: '#a8b0bd' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Farbe aufhellen (t > 0, Richtung Weiß) oder abdunkeln (t < 0, Richtung Schwarz)
function toenen(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const k = (v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => k(v).toString(16).padStart(2, '0')).join('')}`;
}

function zacken(n = 32, aussen = 46, innen = 43.2) {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? innen : aussen, w = (Math.PI * i) / n - Math.PI / 2;
    p.push(`${(50 + r * Math.cos(w)).toFixed(2)} ${(48 + r * Math.sin(w)).toFixed(2)}`);
  }
  return `M${p.join('L')}Z`;
}
const FORMEN = {
  monat: zacken(),
  limitiert: 'M50 2 L90.7 25.5 V70.5 L50 94 L9.3 70.5 V25.5 Z',
  dauerhaft: 'M50 3 L88 14 V44 C88 68 72 84 50 94 C28 84 12 68 12 44 V14 Z',
};

// Text auf dem Band: Monat und Jahr, Jahr der limitierten Auszeichnung, Zielzahl der Stufe
export function bandText(e, schluessel) {
  if (e.art === 'monat') return `${MON[Number(schluessel.slice(5, 7)) - 1]} ${schluessel.slice(0, 4)}`;
  if (e.art === 'limitiert') return e.band ?? e.von.slice(0, 4);
  return String(schluessel);
}
export const metallFuer = (e, ziel) => (e.art === 'dauerhaft' ? STUFEN_METALL[Math.min(e.stufen.indexOf(Number(ziel)), 3)] ?? 'bronze' : 'gold');

// { e: Katalogeintrag, band: Text, verdient, metall, id: eindeutig je Seite, titel }
export function plaketteSvg({ e, band, verdient = true, metall = 'gold', id = e.id, titel }) {
  const m = verdient ? METALLE[metall] : GRAU.metall;
  const f = verdient ? [toenen(e.farbe, 0.35), e.farbe, toenen(e.farbe, -0.35)] : [...GRAU.flaeche, GRAU.flaeche[1]];
  const form = FORMEN[e.art];
  const innen = (s) => `transform="translate(50 48) scale(${s}) translate(-50 -48)"`;
  const k = `p-${String(id).replace(/[^a-z0-9-]/gi, '')}`;
  const bandFarbe = verdient ? toenen(e.farbe, -0.55) : GRAU.band;
  const bandLang = band.length > 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" class="plakette-svg"${titel ? ` role="img" aria-label="${esc(titel)}"` : ' aria-hidden="true"'}>
<defs>
<linearGradient id="${k}-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset=".5" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[2]}"/></linearGradient>
<linearGradient id="${k}-f" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="${f[0]}"/><stop offset=".55" stop-color="${f[1]}"/><stop offset="1" stop-color="${f[2]}"/></linearGradient>
<clipPath id="${k}-c"><path d="${form}" ${innen(0.84)}/></clipPath>
</defs>
<path d="${form}" fill="url(#${k}-m)" stroke="${m[2]}" stroke-width="1" stroke-linejoin="round"/>
<path d="${form}" ${innen(0.84)} fill="url(#${k}-f)" stroke="${m[2]}" stroke-width=".8"/>
<path d="${form}" ${innen(0.76)} fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".9"/>
<g clip-path="url(#${k}-c)"><ellipse cx="34" cy="20" rx="34" ry="16" transform="rotate(-28 34 20)" fill="#fff" opacity="${verdient ? 0.22 : 0.4}"/></g>
<g ${verdient ? 'opacity=".25"' : 'opacity="0"'} transform="translate(.8 1.2)">${iconSvg(e.icon, { x: 50, y: 42, groesse: 36, farbe: '#000' })}</g>
${iconSvg(e.icon, { x: 50, y: 42, groesse: 36, farbe: verdient ? '#ffffff' : GRAU.icon })}
<path d="M10 66 H90 L85 74 L90 82 H10 L15 74 Z" fill="${bandFarbe}" stroke="url(#${k}-m)" stroke-width="1.6" stroke-linejoin="round"/>
<text x="50" y="77.6" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="10" font-weight="700" letter-spacing=".8" fill="#fff"${bandLang ? ' textLength="64" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(band)}</text>
</svg>`;
}
