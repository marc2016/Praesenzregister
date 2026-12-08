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

test('Mobil: Kalender senkrecht in zwei Halbjahresblöcken, ohne seitliches Scrollen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur auf dem Handy');
  await page.emulateMedia({ reducedMotion: 'reduce' }); // Lage ohne Einblend-Animation messen
  const box = (titel) => page.locator(`.zelle[title^="${titel}"]`).boundingBox();
  const [mo1, fr1, mo2, mo27] = await Promise.all([box('KW 1 · Mo'), box('KW 1 · Fr'), box('KW 2 · Mo'), box('KW 27 · Mo')]);
  // Mo–Fr nebeneinander in einer Zeile, Wochen untereinander
  expect(Math.abs(fr1.y - mo1.y)).toBeLessThan(1);
  expect(fr1.x).toBeGreaterThan(mo1.x);
  expect(Math.abs(mo2.x - mo1.x)).toBeLessThan(1);
  expect(mo2.y).toBeGreaterThan(mo1.y);
  // Juli beginnt den zweiten Block rechts daneben, wieder oben
  expect(mo27.x).toBeGreaterThan(fr1.x);
  expect(Math.abs(mo27.y - mo1.y)).toBeLessThan(1);
  await expect(page.locator('.kalender .k-monat').filter({ hasText: 'Jul' })).toBeVisible();
  // nach dem Einblenden (Rahmen wachsen kurz über ihre Zeile hinaus)
  await expect.poll(() => page.locator('.kalender-huelle').evaluate((el) => el.scrollWidth - el.clientWidth), { timeout: 5000 }).toBeLessThanOrEqual(0);
  // Rahmen einer Perfekten Woche liegt waagerecht über ihren fünf Tagen
  const rahmen = await page.locator('.wochen-rahmen').first().boundingBox();
  expect(rahmen.width).toBeGreaterThan(rahmen.height * 3);
  // Auswahl einer Woche holt die Wochenakte ins Bild
  await page.locator('.zelle[title^="KW 20 · Mo"]').click();
  await expect(page.locator('.wochenakte')).toBeInViewport();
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
