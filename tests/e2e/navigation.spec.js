// Kopf, Reiter und Hash-Navigation.
import { test, expect, oeffneReiter } from './hilfen.js';

// Der Konto-Bereich hat für Gäste keine Überschrift, sondern den Umschalter Anmelden/Registrieren
async function pruefeBereich(page, ueberschrift) {
  if (ueberschrift) await expect(page.locator('main h2').first()).toHaveText(ueberschrift);
  else await expect(page.locator('main .umschalter')).toContainText('AnmeldenRegistrieren');
}

const REITER = [
  ['Jahresübersicht', 'uebersicht', /Jahresübersicht 2026/],
  ['Spielordnung', 'spielordnung', /Offizielle Spielordnung der Perfekten Woche/],
  ['Nachschlagewerk', 'nachschlagewerk', /Wertigkeitstafel/],
  ['Erfolge', 'erfolge', /Amtlicher Erfolgskatalog/],
  ['Abzeichen', 'abzeichen', /Abzeichen/],
  ['Logbuch', 'logbuch', /Logbuch/],
  ['Konto', 'konto', null],
];

test('Startseite zeigt Kopf, Ehrentafel und Jahresübersicht', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Präsenzregister/);
  await expect(page.getByRole('heading', { level: 1, name: 'Präsenzregister' })).toBeVisible();
  await expect(page.getByText('Amtliches Register der Perfekten Woche')).toBeVisible();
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

test('Logbuch ist vorbereitet, Eingaben gesperrt', async ({ page }) => {
  await page.goto('/#logbuch');
  await expect(page.locator('.stempel')).toHaveText('In Vorbereitung');
  await expect(page.locator('.kennzahlen > div')).toHaveCount(4);
  await expect(page.locator('.kennzahlen span').first()).toHaveText('0');
  await expect(page.locator('form.eintrag fieldset')).toHaveAttribute('disabled', '');
  for (const feld of await page.locator('form.eintrag').locator('input, select').all()) await expect(feld).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Eintragen' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Bestätigen' })).toBeDisabled();
});
