// Jahresübersicht: Kalender, Zähler, Filter, Wochenakte, Abspielen.
import { test, expect } from './hilfen.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/#uebersicht');
  await expect(page.locator('.kalender')).toBeVisible();
});

test('Kalender hat 53 Wochen × 5 Tage und passende Zähler', async ({ page, request }) => {
  await expect(page.locator('.kalender .zelle')).toHaveCount(53 * 5);
  await expect(page.locator('.k-tag')).toHaveText(['Mo', 'Di', 'Mi', 'Do', 'Fr']);
  await expect(page.locator('.stammdaten')).toContainText('Eintritt 01.04.2026');
  await expect(page.locator('.stammdaten')).toContainText('Nordrhein-Westfalen');
  await expect(page.getByText(/^Beispieldaten/)).toBeVisible();

  const { wochen } = await (await request.get('/api/kalender?person=ich')).json();
  const perfekt = wochen.filter((w) => w.status === 'perfekt');
  const buero = wochen.flatMap((w) => w.tagesstatus).filter((s) => s === 'buero').length;
  const zaehler = (label) => page.locator('.zaehler').filter({ hasText: label }).locator('span');
  await expect(zaehler('Perfekte Wochen')).toHaveText(String(perfekt.length));
  await expect(zaehler('Bürotage')).toHaveText(String(buero));
  await expect(zaehler('Wertpunkte')).toHaveText(String(perfekt.reduce((n, w) => n + w.wp, 0)));
  await expect(page.locator('.wochen-rahmen')).toHaveCount(perfekt.length);
});

test('Personenwechsel lädt anderen Kalender und Stammdaten', async ({ page }) => {
  const person = page.getByRole('combobox', { name: 'Person' });
  await expect(person.locator('option')).toHaveText(['Ich', 'Kollege', 'Kollegin (Vertrieb)']);
  await person.selectOption('reisende');
  await expect(page.locator('.stammdaten')).toContainText('Bayern');
  await expect(page.locator('.stammdaten')).toContainText('weiblich');
  await expect(page.locator('.zelle.tag-entsendung').first()).toBeVisible();
  // Heilige Drei Könige (Di, 6.1.) ist in Bayern ein Feiertag
  await expect(page.locator('.zelle[title^="KW 2 · Di 06.01."]')).toHaveAttribute('title', /Feiertag \(Heilige Drei Könige\)/);
});

test('Legende filtert und dimmt andere Tage, zweiter Klick hebt auf', async ({ page }) => {
  const knopf = page.locator('.legende .leg').filter({ hasText: 'Feiertag' });
  await knopf.click();
  await expect(knopf).toHaveClass(/an/);
  await expect(page.locator('.kalender')).toHaveClass(/gefiltert/);
  await expect(page.locator('.zelle.tag-feiertag.gedimmt')).toHaveCount(0);
  await expect(page.locator('.zelle.tag-buero.gedimmt').first()).toBeAttached();
  await knopf.click();
  await expect(page.locator('.kalender')).not.toHaveClass(/gefiltert/);
  await expect(page.locator('.zelle.gedimmt')).toHaveCount(0);
});

test('Klick auf eine Woche öffnet die Wochenakte', async ({ page, request }) => {
  const { wochen } = await (await request.get('/api/kalender?person=ich')).json();
  const w = wochen.find((x) => x.status === 'perfekt');
  await page.locator(`.zelle[title^="KW ${w.kw} · Mo"]`).click();
  const akte = page.locator('.wochenakte');
  await expect(akte).toHaveClass(/perfekt/);
  await expect(akte).toContainText(`Ich · KW ${w.kw}`);
  await expect(akte).toContainText(`Perfekte Woche · Klasse ${w.klasse} · ${w.wp} WP`);
  await expect(akte.locator('.akte-tag')).toHaveCount(5);
  await expect(page.locator(`.zelle.gewaehlt`)).toHaveCount(5);
  await akte.getByRole('button', { name: 'Schließen' }).click();
  await expect(akte).toHaveCount(0);
});

test('Feiertagswoche und verfehlte Woche werden erklärt', async ({ page, request }) => {
  const { wochen } = await (await request.get('/api/kalender?person=ich')).json();
  const neutral = wochen.find((x) => x.status === 'neutral');
  const verfehlt = wochen.find((x) => x.status === 'verfehlt');
  await page.locator(`.zelle[title^="KW ${neutral.kw} · Mo"]`).click();
  await expect(page.locator('.wochenakte')).toContainText('Feiertagswoche – annulliert');
  await page.locator(`.zelle[title^="KW ${verfehlt.kw} · Mo"]`).click();
  await expect(page.locator('.wochenakte')).toContainText('Keine Perfekte Woche');
});

test('„Jahr abspielen“ blendet Wochen nacheinander ein', async ({ page }) => {
  await page.getByRole('button', { name: 'Jahr abspielen' }).click();
  await expect(page.locator('.zaehler').filter({ hasText: 'Laufende Serie' })).toBeVisible();
  await expect(page.locator('.zelle.verborgen').first()).toBeAttached();
  // 53 Wochen × 140 ms + 900 ms Nachlauf
  await expect(page.locator('.zelle.verborgen')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('.zaehler').filter({ hasText: 'Beste Serie' })).toBeVisible({ timeout: 5_000 });
});

test.describe('ohne Server-API', () => {
  test.use({ erlaubteKonsolenfehler: /status of 500/ });
  test('keine Beispieldaten, nur der Hinweis auf den Server', async ({ page }) => {
  await page.route('**/api/**', (r) => r.fulfill({ status: 500, body: 'kaputt' }));
  await page.reload();
  await expect(page.locator('.stempel')).toHaveText('Nur mit Server');
  await expect(page.locator('.kalender')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toHaveCount(0);
});
});
