// Wertigkeitstafel und Quotenrechner (§ 10a, § 11).
import { test, expect } from './hilfen.js';

test.beforeEach(async ({ page }) => { await page.goto('/#nachschlagewerk'); });

test('Wertigkeitstafel: Regler markiert Zeile und bewertet', async ({ page }) => {
  const tafel = page.locator('table.tafel').first();
  await expect(tafel.locator('tbody tr')).toHaveCount(6);
  await expect(page.locator('.urteil')).toContainText('100 WP');
  await expect(page.locator('.urteil')).toContainText('Klasse A · Reine Perfekte Woche');
  const regler = page.getByRole('slider');
  const erwartet = [100, 92, 84, 76, 68, 60];
  for (let e = 0; e <= 5; e++) {
    await regler.fill(String(e));
    await expect(page.locator('.urteil .wp')).toHaveText(`${erwartet[e]} WP`);
    await expect(tafel.locator('tr.markiert td').first()).toHaveText(String(e));
  }
  await expect(page.locator('.urteil')).toHaveClass(/klasse-B/);
  await expect(page.locator('.urteil')).toContainText('Perfekte Woche unter Entsendung');
});

test('Quotenrechner: gleichziehen und Rückstand', async ({ page }) => {
  await page.getByLabel('Stichtag').fill('2026-12-31');
  const ich = page.locator('fieldset.spieler').filter({ hasText: 'Ich' });
  const kollege = page.locator('fieldset.spieler').filter({ hasText: 'Kollege' });
  // Ganzes Jahr beide: gleiche Wochen, nur WP zählen
  await ich.getByLabel('Eintritt ins Unternehmen').fill('2026-01-01');
  await kollege.getByLabel('Eintritt ins Unternehmen').fill('2026-01-01');
  await ich.getByLabel('Reine Perfekte Wochen (Klasse A)').fill('3');
  await kollege.getByLabel('Reine Perfekte Wochen (Klasse A)').fill('5');
  const zeilen = page.locator('table.tafel').nth(1).locator('tbody tr');
  await expect(zeilen.nth(0).locator('td').nth(2)).toHaveText('300');
  await expect(zeilen.nth(1).locator('td').nth(2)).toHaveText('500');
  await expect(zeilen.nth(0).locator('td').nth(1)).toHaveText('52,1');
  await expect(page.locator('.verdikt')).toHaveText('Zum Gleichziehen fehlen 200 WP – das entspricht 2,0 Reinen Perfekten Wochen.');

  // Klasse B mit Entsendungstagen: 100 − 8 je Tag
  await ich.getByLabel('Perfekte Wochen unter Entsendung (Klasse B)').fill('2');
  await ich.getByLabel('Entsendungstage gesamt in Klasse-B-Wochen').fill('3');
  await expect(zeilen.nth(0).locator('td').nth(2)).toHaveText('476');

  await ich.getByLabel('Reine Perfekte Wochen (Klasse A)').fill('6');
  await expect(page.locator('.verdikt')).toContainText('Gleichgezogen');
});

test('Quotenrechner: späterer Eintritt wird anteilig gewertet', async ({ page }) => {
  await page.getByLabel('Stichtag').fill('2026-12-31');
  const ich = page.locator('fieldset.spieler').filter({ hasText: 'Ich' });
  const kollege = page.locator('fieldset.spieler').filter({ hasText: 'Kollege' });
  await ich.getByLabel('Eintritt ins Unternehmen').fill('2026-07-03');
  await kollege.getByLabel('Eintritt ins Unternehmen').fill('2026-01-01');
  await ich.getByLabel('Reine Perfekte Wochen (Klasse A)').fill('1');
  await kollege.getByLabel('Reine Perfekte Wochen (Klasse A)').fill('2');
  // 182 Tage = 26,0 Wochen (3,85 WP/W.) vs. 365 Tage = 52,1 Wochen (3,84 WP/W.)
  await expect(page.locator('.verdikt')).toContainText('Gleichgezogen');
  // Zwei Tage früher (184 Tage) eingetreten: knapp dahinter
  await ich.getByLabel('Eintritt ins Unternehmen').fill('2026-07-01');
  await expect(page.locator('.verdikt')).toHaveText(/^Zum Gleichziehen fehlen 1 WP/);
});
