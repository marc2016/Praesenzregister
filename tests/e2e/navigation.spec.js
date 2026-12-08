// Kopf, Reiter und Hash-Navigation.
import { test, expect, oeffneReiter } from './hilfen.js';

// Der Konto-Bereich hat für Gäste keine Überschrift, sondern den Umschalter Anmelden/Registrieren
async function pruefeBereich(page, ueberschrift) {
  if (ueberschrift) await expect(page.locator('main h2').first()).toHaveText(ueberschrift);
  else await expect(page.locator('main .umschalter')).toContainText('AnmeldenRegistrieren');
}

const REITER = [
  ['Jahresübersicht', 'uebersicht', /Jahresübersicht 2026/],
  ['Teilnehmer', 'teilnehmer', /Teilnehmer/],
  ['Spielordnung', 'spielordnung', /Offizielle Spielordnung der Perfekten Woche/],
  ['Nachschlagewerk', 'nachschlagewerk', /Wertigkeitstafel/],
  ['Erfolge', 'erfolge', /Amtlicher Erfolgskatalog/],
  ['Abzeichen', 'abzeichen', /Abzeichen/],
  ['Logbuch', 'logbuch', /Logbuch/],
  ['Konto', 'konto', null],
];

test('Startseite zeigt Kopf, Ehrentafel und Jahresübersicht', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Präsenzregister/);
  await expect(page.getByRole('heading', { level: 1, name: 'Präsenzregister' })).toBeVisible();
  // Auf dem Handy ist der Kopf kompakt: ohne Untertitel
  if (isMobile) await expect(page.getByText('Amtliches Register der Perfekten Woche')).toBeHidden();
  else await expect(page.getByText('Amtliches Register der Perfekten Woche')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ehrentafel' })).toContainText('Amtierender Präsenzmeister');
  await expect(page).toHaveURL(/#uebersicht$/);
  await expect(page.locator('footer')).toContainText('§ 18');
});

for (const [label, hash, ueberschrift] of REITER) {
  test(`Reiter „${label}“ öffnet den Bereich und setzt #${hash}`, async ({ page }) => {
    await page.goto('/');
    await oeffneReiter(page, label);
    await expect(page).toHaveURL(new RegExp(`#${hash}$`));
    await expect(page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: label, exact: true })).toHaveClass(/aktiv/);
    await pruefeBereich(page, ueberschrift);
  });

  test(`Direktaufruf von /#${hash}`, async ({ page }) => {
    await page.goto(`/#${hash}`);
    await pruefeBereich(page, ueberschrift);
  });
}

test('Ehrentafel nur auf Übersicht und Spielordnung', async ({ page }) => {
  await page.goto('/#spielordnung');
  await expect(page.getByRole('region', { name: 'Ehrentafel' })).toBeVisible();
  await page.goto('/#erfolge');
  await expect(page.getByRole('region', { name: 'Ehrentafel' })).toHaveCount(0);
});

test('Hash-Änderung von außen wechselt den Bereich', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => { location.hash = 'logbuch'; });
  await expect(page.locator('main h2').first()).toHaveText(/Logbuch/);
});

test('Spielordnung zeigt Präambel, vier Teile und alle Paragraphen', async ({ page, request }) => {
  const regelwerk = await (await request.get('/api/regelwerk')).json();
  const anzahl = regelwerk.teile.reduce((n, t) => n + t.paragraphen.length, 0);
  await page.goto('/#spielordnung');
  await expect(page.getByRole('heading', { name: 'Präambel' })).toBeVisible();
  for (const t of regelwerk.teile) await expect(page.getByRole('heading', { name: t.titel })).toBeVisible();
  await expect(page.locator('.paragraph')).toHaveCount(anzahl);
  await expect(page.locator('.paragraph').filter({ hasText: '§ 12b' })).toContainText('Gründungs-Großmeister');
});

test('Logbuch verlangt für Gäste eine Anmeldung und führt zum Konto', async ({ page }) => {
  await page.goto('/#logbuch');
  await expect(page.locator('.stempel')).toHaveText('Anmeldung nötig');
  await page.getByRole('button', { name: 'Anmelden oder registrieren' }).click();
  await expect(page).toHaveURL(/#konto$/);
  await expect(page.locator('main .umschalter')).toBeVisible();
});

test('Mobil: kein Reiter ist breiter als der Bildschirm, der aktive Reiter ist sichtbar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur auf dem Handy');
  for (const id of ['uebersicht', 'spielordnung', 'nachschlagewerk', 'erfolge', 'abzeichen', 'logbuch', 'konto']) {
    await page.goto(`/#${id}`);
    await page.reload();
    await expect(page.locator('main > *').first()).toBeVisible();
    const breite = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(breite[0], `#${id} läuft seitlich über`).toBeLessThanOrEqual(breite[1]);
    await expect(page.getByRole('navigation', { name: 'Bereiche' }).locator('button.aktiv')).toBeInViewport();
  }
});
