// Kopf, Reiter und Hash-Navigation.
import { test, expect, oeffneReiter, reiterKnopf, neuesKonto, perfekteWoche, KW49 } from './hilfen.js';

// Der Konto-Bereich hat für Gäste keine Überschrift, sondern den Umschalter Anmelden/Registrieren
async function pruefeBereich(page, ueberschrift) {
  if (ueberschrift) await expect(page.locator('main h2').first()).toHaveText(ueberschrift);
  else await expect(page.locator('main .umschalter')).toContainText('AnmeldenRegistrieren');
}

const REITER = [
  ['Jahresübersicht', 'uebersicht', /Jahresübersicht 2026/],
  ['Teilnehmer', 'teilnehmer', /Teilnehmer/],
  ['Präsenzmeister', 'meister', /Präsenzmeister/],
  ['Satzung', 'satzung', /Offizielle Satzung der Perfekten Woche/],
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
    await expect(reiterKnopf(page, label)).toHaveClass(/aktiv/);
    await expect(reiterKnopf(page, label)).toHaveAttribute('aria-current', 'page');
    await pruefeBereich(page, ueberschrift);
  });

  test(`Direktaufruf von /#${hash}`, async ({ page }) => {
    await page.goto(`/#${hash}`);
    await pruefeBereich(page, ueberschrift);
  });
}

test('Ehrentafel nur auf Übersicht und Satzung', async ({ page }) => {
  await page.goto('/#satzung');
  await expect(page.getByRole('region', { name: 'Ehrentafel' })).toBeVisible();
  await page.goto('/#erfolge');
  await expect(page.getByRole('region', { name: 'Ehrentafel' })).toHaveCount(0);
});

test('Hash-Änderung von außen wechselt den Bereich', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => { location.hash = 'logbuch'; });
  await expect(page.locator('main h2').first()).toHaveText(/Logbuch/);
});

test('Satzung zeigt Präambel, vier Teile und alle Paragraphen', async ({ page, request }) => {
  const regelwerk = await (await request.get('/api/regelwerk')).json();
  const anzahl = regelwerk.teile.reduce((n, t) => n + t.paragraphen.length, 0);
  await page.goto('/#satzung');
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

// Weder die Seite noch ein Element darin darf seitlich scrollen
async function pruefeKeinSeitlichesScrollen(page, wo) {
  const breite = page.viewportSize().width;
  const befund = await page.evaluate(() => ({
    seite: document.documentElement.scrollWidth,
    innen: innerWidth,
    scroller: [...document.querySelectorAll('body *')]
      .filter((el) => el.getClientRects().length && ['auto', 'scroll'].includes(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} (${el.scrollWidth} > ${el.clientWidth})`),
  }));
  expect(befund.seite, `${wo}: die Seite läuft seitlich über`).toBeLessThanOrEqual(befund.innen);
  // Auf dem Handy zoomt der Browser bei Überbreite heraus, dann wächst auch innerWidth
  expect(befund.innen, `${wo}: die Seite ist breiter als der Bildschirm`).toBeLessThanOrEqual(breite);
  expect(befund.scroller, `${wo}: Elemente scrollen seitlich`).toEqual([]);
}

const ALLE = REITER.map(([, hash]) => hash);

async function pruefeAlleReiter(page) {
  for (const id of ALLE) {
    await page.goto(`/#${id}`);
    await page.reload();
    await expect(page.locator('main > *').first()).toBeVisible();
    if (id === 'uebersicht') await expect(page.locator('.kalender .zelle').first()).toBeVisible();
    if (id === 'erfolge' || id === 'abzeichen') await expect(page.getByRole('combobox', { name: 'Mitglied' })).toBeVisible();
    if (id === 'logbuch') await expect(page.locator('main .laden')).toHaveCount(0);
    await pruefeKeinSeitlichesScrollen(page, `#${id}`);
    // Menü aufgeklappt
    await page.getByRole('button', { name: /^Menü/ }).click();
    await expect(page.locator('.reiter-liste')).toBeVisible();
    await pruefeKeinSeitlichesScrollen(page, `#${id} mit offenem Menü`);
    await page.keyboard.press('Escape');
    await expect(page.locator('.reiter-liste')).toBeHidden();
  }
  // Dialoge und Details
  await page.goto('/#uebersicht');
  await page.locator('.kalender .zelle').nth(200).click();
  await expect(page.locator('.wochenakte')).toBeVisible();
  await pruefeKeinSeitlichesScrollen(page, 'Wochenakte');
  await page.goto('/#erfolge');
  // Unter Last baut sich die Seite noch auf, wenn der erste Klick kommt: bis der Dialog da ist erneut klicken
  const oeffne = (ziel) => expect(async () => {
    await ziel.click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass();
  await oeffne(page.locator('.errungenschaft').first());
  await pruefeKeinSeitlichesScrollen(page, 'Urkunde einer Errungenschaft');
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  await oeffne(page.locator('.erfolg').first());
  await pruefeKeinSeitlichesScrollen(page, 'Urkunde eines Erfolgs');
}

const LANGER_NAME = 'Maximiliane-Friederike Langnamige-Superkalifragilistisch';

for (const [titel, viewport] of [['Pixel 7', null], ['360 px', { width: 360, height: 740 }]]) {
  test.describe(`Mobil (${titel}): nichts scrollt seitlich`, () => {
    if (viewport) test.use({ viewport });
    test.beforeEach(({ isMobile }) => { test.skip(!isMobile, 'nur auf dem Handy'); });

    test('als Gast in allen Reitern', async ({ page }) => {
      await pruefeAlleReiter(page);
    });

    test('angemeldet mit Logbuch-Einträgen in allen Reitern', async ({ page }) => {
      await neuesKonto(page, { name: `${LANGER_NAME} ${Date.now() % 1000}` });
      await perfekteWoche(page, KW49.slice(0, 4));
      await perfekteWoche(page, ['2026-12-07', '2026-12-08'], 'entsendung');
      await pruefeAlleReiter(page);
      // „Neu verdient“: der Freitag macht KW 49 perfekt
      await page.goto('/#logbuch');
      await page.getByRole('button', { name: 'Vorige Woche' }).click();
      await page.getByRole('combobox', { name: 'Fr 04.12.' }).selectOption('buero');
      await expect(page.getByRole('dialog', { name: /^Neu verdient/ })).toBeVisible();
      await pruefeKeinSeitlichesScrollen(page, 'Neu verdient');
    });
  });
}

test('Mobil: Menü-Knopf zeigt den Bereich und klappt die Reiter auf', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur auf dem Handy');
  await page.goto('/#satzung');
  const nav = page.getByRole('navigation', { name: 'Bereiche' });
  const menue = nav.getByRole('button', { name: /^Menü/ });
  await expect(menue).toHaveText('Satzung');
  await expect(menue).toHaveAttribute('aria-expanded', 'false');
  // Zugeklappt sind die Reiter verborgen
  await expect(nav.getByRole('button', { name: 'Erfolge', exact: true })).toBeHidden();

  await menue.click();
  await expect(menue).toHaveAttribute('aria-expanded', 'true');
  for (const [label] of REITER) await expect(nav.getByRole('button', { name: label, exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Satzung', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  // Die Liste liegt im Bild
  await expect(nav.getByRole('button', { name: 'Konto', exact: true })).toBeInViewport();

  await nav.getByRole('button', { name: 'Erfolge', exact: true }).click();
  await expect(page).toHaveURL(/#erfolge$/);
  await expect(page.locator('main h2').first()).toHaveText(/Amtlicher Erfolgskatalog/);
  await expect(menue).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('button', { name: 'Erfolge', exact: true })).toBeHidden();
  await expect(menue).toHaveText('Erfolge');
  await expect(menue).toHaveAccessibleName('Menü, aktueller Bereich: Erfolge');

  // Schließen ohne Auswahl: Tippen neben das Menü und Escape
  await menue.click();
  await expect(page.locator('.reiter-liste')).toBeVisible();
  await page.mouse.click(200, 600);
  await expect(page.locator('.reiter-liste')).toBeHidden();
  await expect(page).toHaveURL(/#erfolge$/);
  await menue.click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.reiter-liste')).toBeHidden();
  await expect(menue).toBeInViewport();
});

test('Desktop: Reiterleiste ohne Menü-Knopf', async ({ page, isMobile }) => {
  test.skip(isMobile, 'nur auf dem Desktop');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Bereiche' });
  await expect(nav.getByRole('button', { name: /^Menü/ })).toBeHidden();
  for (const [label] of REITER) await expect(nav.getByRole('button', { name: label, exact: true })).toBeVisible();
  await pruefeKeinSeitlichesScrollen(page, 'Desktop');
});

test('alte Links auf #nachschlagewerk landen in der Satzung', async ({ page }) => {
  await page.goto('/#nachschlagewerk');
  await expect(page).toHaveURL(/#satzung$/);
  await expect(page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Nachschlagewerk' })).toHaveCount(0);
});
