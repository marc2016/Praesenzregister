// Erfolgskatalog und Abzeichen.
import { test, expect } from './hilfen.js';

test.describe('Erfolge', () => {
  test.beforeEach(async ({ page }) => { await page.goto('/#erfolge'); });

  test('zeigt 50 Erfolge in 6 Kategorien und 12 Mini-Erfolge', async ({ page }) => {
    await expect(page.locator('.raster:not(.mini-raster) .erfolg')).toHaveCount(50);
    await expect(page.locator('.mini-raster .erfolg')).toHaveCount(12);
    for (const k of ['Meilensteine', 'Serien', 'Wertigkeit & Entsendung', 'Kalender & Jahreszeiten', 'Wochentage', 'Ehre & Logbuch']) {
      await expect(page.getByRole('heading', { name: new RegExp(`^${k.replace('&', '\\&')}`) })).toBeVisible();
    }
  });

  test('Hinweis und Freischaltungen passen zum Profil, Spielerwechsel', async ({ page, request }) => {
    const profile = (await (await request.get('/api/profile')).json()).profile.filter((p) => p.beispiel);
    const spieler = page.getByRole('combobox', { name: 'Mitglied' });
    for (const p of profile) {
      await spieler.selectOption(p.id);
      await expect(page.locator('.hinweis').first()).toContainText(`${p.name}: ${p.erfolge.length} von 50 Erfolgen verliehen`);
      await expect(page.locator('.raster:not(.mini-raster) .erfolg.frei')).toHaveCount(p.erfolge.length);
      const freieMinis = Object.values(p.minis).filter((n) => n > 0).length;
      await expect(page.locator('.mini-raster .erfolg.frei')).toHaveCount(freieMinis);
    }
  });

  test('Urkunde öffnen, per Knopf und per Schleier schließen', async ({ page }) => {
    await page.locator('.erfolg').filter({ hasText: 'Grundsteinlegung' }).click();
    const dialog = page.getByRole('dialog', { name: 'Grundsteinlegung' });
    await expect(dialog).toContainText('Erfolg gemäß § 13');
    await expect(dialog).toContainText('Erste Perfekte Woche');
    await expect(dialog).toContainText('automatisch aus dem Logbuch');
    await dialog.getByRole('button', { name: 'Schließen' }).click();
    await expect(dialog).toHaveCount(0);

    await page.locator('.erfolg').filter({ hasText: 'Adventsdisziplin' }).click();
    await expect(page.getByRole('dialog')).toContainText('auf Antrag durch den Ältestenrat');
    await page.getByRole('dialog').click(); // Klick in die Urkunde schließt nicht
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.locator('.schleier').click({ position: { x: 5, y: 5 } });
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.locator('.mini-raster .erfolg').filter({ hasText: 'Waffelmittwoch' }).click();
    await expect(page.getByRole('dialog')).toContainText('Mini-Erfolg');
  });

  test('Vitrine abspielen und anhalten', async ({ page }) => {
    const knopf = page.getByRole('button', { name: 'Vitrine abspielen' });
    await knopf.click();
    await expect(page.locator('.medaille.spielt')).toHaveCount(62);
    await page.getByRole('button', { name: 'Vitrine anhalten' }).click();
    await expect(page.locator('.medaille.spielt')).toHaveCount(0);
  });

  test('Fokus auf einem Erfolg startet dessen Animation', async ({ page }) => {
    const karte = page.locator('.erfolg').filter({ hasText: 'Zweiklang' });
    await karte.focus();
    await expect(karte.locator('.medaille')).toHaveClass(/spielt/);
    await karte.blur();
    await expect(karte.locator('.medaille')).not.toHaveClass(/spielt/);
  });
});

test.describe('Abzeichen', () => {
  test('Vorschau, Kurz-URL und Einbettcode mit Server-Adresse', async ({ page, baseURL }) => {
    await page.goto('/#abzeichen');
    await expect(page.getByRole('img', { name: 'Abzeichen von Ich' })).toBeVisible();
    await expect(page.locator('.code-feld code').first()).toHaveText(`${baseURL}/b/ich`);
    await expect(page.locator('.code-feld code').nth(1)).toContainText(`<img src="${baseURL}/b/ich.svg"`);
    await page.getByRole('combobox', { name: 'Mitglied' }).selectOption('kollege');
    await expect(page.getByRole('img', { name: 'Abzeichen von Kollege' })).toBeVisible();
    await expect(page.locator('.code-feld code').first()).toHaveText(`${baseURL}/b/kollege`);
  });

  test('Kurz-URL im Einbettcode liefert das Abzeichen', async ({ page, request }) => {
    await page.goto('/#abzeichen');
    const url = await page.locator('.code-feld code').first().textContent();
    const r = await request.get(`${url}.svg`);
    expect(r.ok()).toBeTruthy();
    expect(await r.text()).toContain('Ich');
  });

  test('Kopieren in die Zwischenablage', async ({ page, context, baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'Zwischenablage-Rechte nur in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/#abzeichen');
    const zeile = page.getByRole('group', { name: 'Kurz-URL' });
    await zeile.getByRole('button', { name: 'Kopieren' }).click();
    await expect(zeile.getByRole('button', { name: 'Kopiert' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/b/ich`);
    await page.getByRole('group', { name: 'Einbettcode (HTML)' }).getByRole('button', { name: 'Kopieren' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^<a href=.*<img src=.*ich\.svg/);
  });

  test('Herunterladen liefert eine SVG-Datei', async ({ page }) => {
    await page.goto('/#abzeichen');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Abzeichen als SVG herunterladen' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('praesenzregister-ich.svg');
    const pfad = await download.path();
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(pfad, 'utf8')).toMatch(/^<svg/);
  });
});

test.describe('Icons', () => {
  test('keine Emojis in der Oberfläche, Erfolge mit Material-Design-Icons', async ({ page }) => {
    const emoji = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
    for (const reiter of ['uebersicht', 'erfolge', 'abzeichen', 'logbuch', 'konto', 'nachschlagewerk']) {
      await page.goto(`/#${reiter}`);
      await expect(page.locator('main h2, main .umschalter').first()).toBeVisible();
      const text = await page.locator('body').innerText();
      expect(text.match(emoji)?.[0], `Emoji im Reiter ${reiter}`).toBeUndefined();
    }
    await page.goto('/#erfolge');
    await expect(page.locator('.erfolg .medaille svg.mdi path')).toHaveCount(62);
    // Abzeichen-SVG enthält Icon-Pfade statt Emoji-Text
    const svg = await (await page.request.get('/b/ich.svg')).text();
    expect(svg.match(emoji)).toBeNull();
    expect(svg).toContain('<path transform=');
  });
});
