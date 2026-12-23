// Live-Aktualisierung: Einbuchen erscheint sofort in der eigenen Ansicht und in offenen Seiten anderer
// Mitglieder (Server-Sent Events über /api/ereignisse). Testserver: heute = Mi 09.12.2026 (KW 50).
import { test, expect, neuesKonto, oeffneReiter } from './hilfen.js';

const heute = (page) => page.locator('.zelle[title^="KW 50 · Mi 09.12."]');
const knopf = (page) => page.getByRole('region', { name: 'Schnell einbuchen' }).getByRole('button');

test('Einbuchen per Knopf aktualisiert die Jahresübersicht sofort', async ({ page }) => {
  await neuesKonto(page);
  await page.goto('/#uebersicht');
  await expect(heute(page)).toBeVisible();
  await expect(heute(page)).not.toHaveAttribute('title', /Büro/);
  await knopf(page).click();
  await expect(heute(page)).toHaveAttribute('title', /· Büro$/);
});

test('Einbuchen eines Kollegen erscheint ohne Neuladen in offenen Seiten', async ({ page, browser, baseURL }) => {
  await neuesKonto(page);
  const kollegeSeite = await browser.newPage({ baseURL });
  const kollege = await neuesKonto(kollegeSeite);
  const kurz = kollege.id.slice(0, 8);

  // Jahresübersicht mit dem Kalender des Kollegen; die Verbindung für Live-Ereignisse steht, bevor er einbucht
  const strom = page.waitForResponse((r) => r.url().endsWith('/api/ereignisse') && r.status() === 200);
  await page.goto('/#uebersicht');
  await strom;
  await page.getByRole('combobox', { name: 'Person' }).selectOption(kurz);
  await expect(heute(page)).toBeVisible();
  await expect(heute(page)).not.toHaveAttribute('title', /Büro/);

  expect((await kollegeSeite.request.post('/api/logbuch', { data: { datum: '2026-12-09', art: 'buero' } })).ok()).toBeTruthy();
  await expect(heute(page)).toHaveAttribute('title', /· Büro$/);

  // Logbuch: Kollege steht sofort in der Liste von heute
  await oeffneReiter(page, 'Logbuch');
  await expect(page.getByText(kollege.name).first()).toBeVisible();
  expect((await kollegeSeite.request.post('/api/logbuch', { data: { datum: '2026-12-09', art: null } })).ok()).toBeTruthy();
  await expect(page.getByText(kollege.name)).toHaveCount(0);
  await kollegeSeite.close();
});

test('Ereignisstrom nur für Angemeldete', async ({ request }) => {
  expect((await request.get('/api/ereignisse')).status()).toBe(401);
});
