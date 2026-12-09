// Schwebender Knopf zum Einbuchen (rechts unten auf allen Seiten). Testserver: heute = Mi 09.12.2026.
import { test, expect, neuesKonto, oeffneReiter } from './hilfen.js';

const knopf = (page) => page.getByRole('region', { name: 'Schnell einbuchen' }).getByRole('button');

// Falls der Tag etwas verdient, erscheint „Neu verdient“ – wegklicken, sonst weiter
async function dialogWegklicken(page) {
  const dialog = page.getByRole('dialog', { name: /^Neu verdient/ });
  await dialog.waitFor({ timeout: 1500 }).catch(() => {});
  while (await dialog.isVisible()) await dialog.getByRole('button', { name: /Weiter|Schließen/ }).click();
}

test('einbuchen von jeder Seite, Stand bleibt mit dem Logbuch abgeglichen', async ({ page }) => {
  await neuesKonto(page);
  await page.goto('/#satzung');
  await expect(knopf(page)).toHaveAccessibleName('Heute im Büro einbuchen');
  await knopf(page).click();
  await dialogWegklicken(page);
  await expect(knopf(page)).toHaveAccessibleName('Heute eingebucht: Im Büro. Zum Logbuch');
  await expect(knopf(page)).toContainText('Eingebucht');
  expect((await (await page.request.get('/api/logbuch')).json()).heuteInfo.art).toBe('buero');

  // Auf einer anderen Seite bleibt der Stand, ein Tipp führt ins Logbuch
  await oeffneReiter(page, 'Teilnehmer');
  await expect(knopf(page)).toContainText('Im Büro');
  await knopf(page).click();
  await expect(page).toHaveURL(/#logbuch$/);

  // Rückgängig im Logbuch → der Knopf bietet wieder das Einbuchen an
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(knopf(page)).toHaveAccessibleName('Heute im Büro einbuchen');
  // Einbuchen per Knopf → das Logbuch zieht sofort nach
  await knopf(page).click();
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
  await expect(knopf(page)).toContainText('Im Büro');
});

test('Entsendung wird angezeigt, Gäste sehen keinen Knopf', async ({ page, browser, baseURL }) => {
  const gast = await browser.newPage({ baseURL });
  await gast.goto('/#satzung');
  await expect(gast.getByRole('heading', { name: /Satzung/ }).first()).toBeVisible();
  await expect(gast.getByRole('region', { name: 'Schnell einbuchen' })).toHaveCount(0);
  await gast.close();

  await neuesKonto(page);
  await page.goto('/#logbuch');
  await page.getByRole('button', { name: 'Auf Entsendung' }).click();
  await dialogWegklicken(page);
  await expect(knopf(page)).toHaveAccessibleName('Heute eingebucht: Auf Entsendung. Zum Logbuch');
});

test('der Knopf verdeckt auf dem Handy nichts am Seitenende', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur auf dem Handy');
  await neuesKonto(page);
  await page.goto('/#satzung');
  await expect(knopf(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const fuss = await page.locator('footer').boundingBox();
  const k = await knopf(page).boundingBox();
  // Der Text des Fußes endet oberhalb des Knopfs
  const textUnten = await page.locator('footer').evaluate((f) => { const r = document.createRange(); r.selectNodeContents(f); return r.getBoundingClientRect().bottom; });
  expect(textUnten).toBeLessThan(k.y);
  expect(fuss).not.toBeNull();
});
