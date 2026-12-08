// Erfolge und Abzeichen aus echten Logbuch-Einträgen.
import { test, expect, neuesKonto, perfekteWoche } from './hilfen.js';

test('Erfolge: eigenes Profil vorausgewählt, Freischaltungen aus dem Logbuch', async ({ page }) => {
  const ich = await neuesKonto(page);
  await perfekteWoche(page);
  await page.goto('/#erfolge');
  const wahl = page.getByRole('combobox', { name: 'Spieler' });
  await expect(wahl).toHaveValue(ich.id.slice(0, 8));
  await expect(page.locator('.hinweis').first()).toContainText(`${ich.name}: 2 von 50 Erfolgen verliehen (aus dem Logbuch)`);
  await expect(page.locator('.erfolg.frei').filter({ hasText: 'Grundsteinlegung' })).toHaveCount(1);
  await expect(page.locator('.erfolg.frei').filter({ hasText: 'Reinheitsgebot' })).toHaveCount(1);
  await expect(page.locator('.erfolg.gesperrt').filter({ hasText: 'Zweiklang' })).toHaveCount(1);
  await expect(page.locator('.mini-raster .erfolg').filter({ hasText: 'Montagsstarter' }).locator('.zaehlmarke')).toHaveText('×1');
  await expect(page.locator('.mini-raster .erfolg').filter({ hasText: 'Frühaufsteher' }).locator('.zaehlmarke')).toHaveText('×0');

  // Beispielspieler sind gekennzeichnet und weiter wählbar
  await expect(wahl.locator('option', { hasText: 'Kollege (Beispiel)' })).toHaveCount(1);
  await wahl.selectOption('kollege');
  await expect(page.locator('.hinweis').first()).toContainText('(Beispieldaten)');
  // Auswahl bleibt beim Wechsel zum Abzeichen erhalten
  await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Abzeichen', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Abzeichen von Kollege' })).toBeVisible();
});

test('Abzeichen: eigene Kurz-URL liefert das echte Abzeichen', async ({ page, baseURL, request }) => {
  const ich = await neuesKonto(page);
  await perfekteWoche(page);
  await page.goto('/#abzeichen');
  const kurz = ich.id.slice(0, 8);
  await expect(page.getByRole('img', { name: `Abzeichen von ${ich.name}` })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Kurz-URL' }).locator('code')).toHaveText(`${baseURL}/b/${kurz}`);
  const svg = await (await request.get(`/b/${kurz}.svg`)).text();
  expect(svg).toContain(ich.name);
  expect(svg).toContain('2/50 Erfolge · 1 Perfekte Wochen · 0 beglaubigt · 100 WP');
  expect(svg).not.toContain(ich.email);
});

test('ohne Logbuch-Einträge: keine Erfolge, kein Präsenzmeister-Titel', async ({ page }) => {
  const ich = await neuesKonto(page);
  const { ich: id, profile } = await (await page.request.get('/api/profile')).json();
  const p = profile.find((x) => x.id === id);
  expect(id).toBe(ich.id.slice(0, 8));
  expect(p).toMatchObject({ erfolge: [], quote: 0, istMeister: false, titel: 'Spielerin', beispiel: false });
});

test('Konto ohne Stammdaten erscheint nicht in den Profilen', async ({ page }) => {
  // GitHub-Konten haben anfangs keine Stammdaten: über die Attrappe anlegen
  await page.goto('/#konto');
  await page.getByRole('link', { name: 'Mit GitHub anmelden' }).click();
  const n = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  await page.getByLabel('ID').fill(n);
  await page.getByLabel('Login').fill(`profil-${n}`);
  await page.getByLabel('Name').fill(`Ohne Stammdaten ${n}`);
  await page.getByLabel('E-Mail').fill(`profil-${n}@beispiel.de`);
  await page.getByRole('button', { name: 'Authorize' }).click();
  await expect(page.getByRole('form', { name: 'Stammdaten ergänzen' })).toBeVisible();
  const d = await (await page.request.get('/api/profile')).json();
  expect(d.ich).toBeNull();
  expect(d.profile.some((p) => p.name === `Ohne Stammdaten ${n}`)).toBe(false);
});
