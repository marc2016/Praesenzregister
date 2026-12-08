// Gemeinsame Hilfen: Fixture mit Prüfung auf Konsolenfehler, eindeutige Testkonten.
import { test as basis, expect } from '@playwright/test';
import crypto from 'node:crypto';

export const test = basis.extend({
  // Regex für Konsolenmeldungen, die ein Test bewusst auslöst
  erlaubteKonsolenfehler: [null, { option: true }],
  page: async ({ page, erlaubteKonsolenfehler }, use) => {
    const fehler = [];
    page.on('pageerror', (e) => fehler.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      // 401 von /api/konto (nicht angemeldet) ist erwartetes Verhalten
      if (m.type() !== 'error') return;
      if (/status of (400|401|409|429)/.test(m.text())) return;
      if (erlaubteKonsolenfehler?.test(m.text())) return;
      fehler.push(`console: ${m.text()}`);
    });
    await use(page);
    expect(fehler, 'Keine JavaScript-Fehler im Browser').toEqual([]);
  },
});
export { expect };

export const eindeutigeEmail = (praefix = 'test') => `${praefix}-${crypto.randomUUID()}@beispiel.de`;

export const stammdaten = (ueber = {}) => ({
  email: eindeutigeEmail(),
  passwort: 'geheim-passwort-123',
  name: 'Testspielerin',
  geschlecht: 'w',
  bundesland: 'NW',
  eintritt: '2025-03-01',
  ...ueber,
});

// Reiter wählen – auf dem Handy stecken die Reiter im Menü, das dafür erst aufgeklappt wird
export async function oeffneReiter(page, name) {
  const nav = page.getByRole('navigation', { name: 'Bereiche' });
  await expect(nav).toBeVisible();
  const menue = nav.getByRole('button', { name: /^Menü/ });
  if (await menue.isVisible() && (await menue.getAttribute('aria-expanded')) !== 'true') await menue.click();
  await nav.getByRole('button', { name, exact: true }).click();
}

// Der Reiter-Button, auch wenn er im zugeklappten Menü steckt
export const reiterKnopf = (page, name) =>
  page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name, exact: true, includeHidden: true });

export const KW49 = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

// Neues Konto im Browser-Kontext der Seite (Cookie landet in page.request und page)
export async function neuesKonto(page, ueber = {}) {
  const d = stammdaten({ name: `Spieler ${crypto.randomUUID().slice(0, 6)}`, ...ueber });
  const r = await page.request.post('/api/konto/registrieren', { data: d });
  expect(r.ok(), await r.text()).toBeTruthy();
  return { ...d, ...(await r.json()) };
}

export async function perfekteWoche(page, tage = KW49, art = 'buero') {
  for (const datum of tage) expect((await page.request.post('/api/logbuch', { data: { datum, art } })).ok()).toBeTruthy();
}
