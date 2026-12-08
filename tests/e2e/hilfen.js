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

export async function oeffneReiter(page, name) {
  await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name, exact: true }).click();
}
