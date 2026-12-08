// Ankündigung am Montag (§ 15). Für die Oberfläche läuft ein zweiter Server, an dem heute Montag, der 07.12.2026, ist.
import { test, expect, neuesKonto } from './hilfen.js';
import { statistikAus } from '../../shared/logbuch.js';

const MONTAG = `http://localhost:${(Number(process.env.TEST_PORT) || 3100) + 2}`;

test.describe('am Montag', () => {
  test.use({ baseURL: MONTAG });

  test('ankündigen, Liste der Woche, zurückziehen', async ({ page, browser }) => {
    const ich = await neuesKonto(page);
    await page.goto('/#logbuch');
    await expect(page.locator('.einchecken-datum')).toHaveText('Heute · Montag, 07.12.2026');
    await page.getByRole('button', { name: '📣 Perfekte Woche ankündigen' }).click();
    await expect(page.locator('.ankuendigung.an')).toContainText('Perfekte Woche angekündigt');
    await expect(page.locator('.angekuendigt-liste')).toContainText(`${ich.name} (du)`);
    await expect(page.locator('.wochen-marken')).toContainText('📣 Angekündigt');

    // Kollegen sehen die Ankündigung
    const kollege = await browser.newPage({ baseURL: MONTAG });
    await neuesKonto(kollege);
    await kollege.goto('/#logbuch');
    await expect(kollege.locator('.angekuendigt-liste')).toContainText(ich.name);
    await expect(kollege.locator('.angekuendigt-liste')).not.toContainText(`${ich.name} (du)`);
    await kollege.close();

    await page.reload();
    await expect(page.locator('.ankuendigung.an')).toBeVisible();
    await page.getByRole('button', { name: 'Zurückziehen' }).click();
    await expect(page.getByRole('button', { name: '📣 Perfekte Woche ankündigen' })).toBeVisible();
    await expect(page.locator('.wochen-marken')).toHaveCount(0);
  });

  test('Einchecken und Ankündigen am selben Tag', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await page.getByRole('button', { name: '🏢 Im Büro einchecken' }).click();
    await page.getByRole('button', { name: '📣 Perfekte Woche ankündigen' }).click();
    await expect(page.locator('.eingecheckt')).toContainText('Eingecheckt: Büro');
    await expect(page.locator('.ankuendigung.an')).toBeVisible();
  });

  test('Ankündigung vor dem Eintritt nicht möglich', async ({ page }) => {
    await neuesKonto(page, { eintritt: '2026-12-08' });
    const r = await page.request.post('/api/logbuch/ankuendigen', { data: { an: true } });
    expect(r.status()).toBe(400);
    await page.goto('/#logbuch');
    await expect(page.getByRole('button', { name: '📣 Perfekte Woche ankündigen' })).toHaveCount(0);
  });
});

test('an anderen Tagen kein Knopf, API lehnt ab', async ({ page }) => {
  await neuesKonto(page);
  await page.goto('/#logbuch');
  await expect(page.locator('.einchecken-datum')).toContainText('Mittwoch');
  await expect(page.getByRole('button', { name: '📣 Perfekte Woche ankündigen' })).toHaveCount(0);
  const r = await page.request.post('/api/logbuch/ankuendigen', { data: { an: true } });
  expect(r.status()).toBe(400);
  expect((await r.json()).fehler).toBe('Angekündigt wird am Montag (§ 15).');
});

test('Statistik: angekündigt und geschafft bzw. gescheitert schaltet Erfolge frei', () => {
  const tage = Object.fromEntries(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-11-23'].map((d) => [d, 'buero']));
  const ctx = { tage, eintritt: '2025-01-01', bundesland: 'NW', heute: '2026-12-09', angekuendigt: new Set(['2026-11-30', '2026-11-23', '2026-12-07']) };
  const s = statistikAus(ctx);
  expect(s.angekuendigtGeschafft).toBe(1); // KW 49
  expect(s.angekuendigtGescheitert).toBe(1); // KW 48 (nur Montag im Büro); KW 50 läuft noch
  expect(s.freigeschaltet).toEqual(expect.arrayContaining(['wortgehalten', 'grossmaul']));
});
