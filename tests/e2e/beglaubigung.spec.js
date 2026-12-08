// Beglaubigung durch Kollegen (§ 14a). Testserver: heute = Mi 09.12.2026, KW 49 = 30.11.–04.12.
import { test, expect, neuesKonto, perfekteWoche, KW49, stammdaten, oeffneReiter } from './hilfen.js';

const kurz = (konto) => konto.id.slice(0, 8);
const bestaetigen = (page, konto, montag = '2026-11-30') => page.request.post('/api/logbuch/bestaetigen', { data: { benutzer: kurz(konto), montag } });

// Die Liste zeigt zuerst nur die neuesten Einträge; bei vielen parallelen Tests aufklappen
async function zuBeglaubigen(page) {
  const alle = page.getByRole('button', { name: /^Alle \d+ anzeigen$/ });
  await expect(page.getByRole('heading', { name: /Zu beglaubigen/ })).toBeVisible();
  if (await alle.isVisible()) await alle.click();
  return page.locator('.beglaubigen-liste li');
}

async function zweiSpieler(browser, baseURL) {
  const seiteA = await browser.newPage({ baseURL });
  const seiteB = await browser.newPage({ baseURL });
  const a = await neuesKonto(seiteA);
  const b = await neuesKonto(seiteB);
  return { seiteA, seiteB, a, b };
}

test('Kollege bestätigt eine Perfekte Woche in der Oberfläche, Siegel erscheint überall', async ({ browser, baseURL }) => {
  const { seiteA, seiteB, a, b } = await zweiSpieler(browser, baseURL);
  await perfekteWoche(seiteA);

  await seiteB.goto('/#logbuch');
  const eintrag = (await zuBeglaubigen(seiteB)).filter({ hasText: `${a.name} · KW 49` });
  await expect(eintrag).toContainText('5 Bürotage · Klasse A · 100 WP');
  await eintrag.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(eintrag).toHaveCount(0);

  // A sieht das Siegel im Logbuch …
  await seiteA.goto('/#logbuch');
  await seiteA.getByRole('button', { name: 'Vorige Woche' }).click();
  await expect(seiteA.locator('.wochen-marken')).toContainText(`Beglaubigt von ${b.name}`);
  // … und in der Jahresübersicht
  await seiteA.goto('/#uebersicht');
  await expect(seiteA.locator('.k-kw .siegel')).toHaveCount(1);
  await seiteA.locator('.zelle[title^="KW 49 · Mo"]').click();
  await expect(seiteA.locator('.wochenakte')).toContainText(`Beglaubigt durch ${b.name} · § 14a`);

  // Profile: A hat eine beglaubigte Woche, B den Mini-Erfolg Kaffeeküchenzeuge
  const { profile } = await (await seiteA.request.get('/api/profile')).json();
  expect(profile.find((p) => p.id === kurz(a)).beglaubigt).toBe(1);
  expect(profile.find((p) => p.id === kurz(b)).minis.kaffeezeuge).toBe(1);
  await seiteA.close(); await seiteB.close();
});

test('eigene Wochen erscheinen nicht in der Liste, Selbstbestätigung wird abgelehnt', async ({ page }) => {
  const ich = await neuesKonto(page);
  await perfekteWoche(page);
  await page.goto('/#logbuch');
  await expect(page.locator('.beglaubigen-liste li').filter({ hasText: ich.name })).toHaveCount(0);
  const r = await bestaetigen(page, ich);
  expect(r.status()).toBe(400);
  expect((await r.json()).fehler).toBe('Selbstbestätigung ist ausgeschlossen (§ 14a).');
});

test('Prüfungen: keine Perfekte Woche, zweite Bestätigung, unbekannter Spieler, falsche Woche', async ({ browser, baseURL }) => {
  const { seiteA, seiteB, a } = await zweiSpieler(browser, baseURL);
  const seiteC = await browser.newPage({ baseURL });
  await neuesKonto(seiteC);

  await perfekteWoche(seiteA, KW49.slice(0, 4));
  let r = await bestaetigen(seiteB, a);
  expect(r.status()).toBe(400);
  expect((await r.json()).fehler).toBe('Nur Perfekte Wochen können beglaubigt werden.');

  await perfekteWoche(seiteA, KW49.slice(4));
  expect((await bestaetigen(seiteB, a)).status()).toBe(200);
  r = await bestaetigen(seiteC, a);
  expect(r.status()).toBe(409);
  expect((await r.json()).fehler).toContain('eine Bestätigung genügt');

  expect((await seiteB.request.post('/api/logbuch/bestaetigen', { data: { benutzer: 'ffffffff', montag: '2026-11-30' } })).status()).toBe(404);
  for (const [montag, text] of [['2026-12-01', 'Ungültige Woche.'], ['2026-10-26', 'Nur Perfekte Wochen können beglaubigt werden.'], ['2026-12-14', 'Künftige Wochen können noch nicht beglaubigt werden.']]) {
    r = await bestaetigen(seiteB, a, montag);
    expect(r.status(), montag).toBe(400);
    expect((await r.json()).fehler).toBe(text);
  }
  await seiteA.close(); await seiteB.close(); await seiteC.close();
});

test('Änderung an einer beglaubigten Woche lässt das Siegel verfallen', async ({ browser, baseURL }) => {
  const { seiteA, seiteB, a } = await zweiSpieler(browser, baseURL);
  await perfekteWoche(seiteA);
  expect((await bestaetigen(seiteB, a)).status()).toBe(200);

  // Gleicher Wert erneut: keine Änderung, Siegel bleibt
  await perfekteWoche(seiteA, ['2026-12-02']);
  let w = (await (await seiteA.request.get('/api/logbuch')).json()).wochen.find((x) => x.montag === '2026-11-30');
  expect(w.bestaetigtVon).toBeTruthy();

  // Echte Änderung (Büro → Entsendung): Siegel verfällt, Woche ist wieder zu beglaubigen
  await perfekteWoche(seiteA, ['2026-12-02'], 'entsendung');
  w = (await (await seiteA.request.get('/api/logbuch')).json()).wochen.find((x) => x.montag === '2026-11-30');
  expect(w).toMatchObject({ status: 'perfekt', klasse: 'B', bestaetigtVon: null });
  const liste = (await (await seiteB.request.get('/api/logbuch')).json()).zuBeglaubigen;
  expect(liste.find((x) => x.benutzer === kurz(a) && x.montag === '2026-11-30')).toMatchObject({ klasse: 'B', wp: 92 });
  await seiteA.close(); await seiteB.close();
});

test('gleichzeitige Bestätigungen: genau eine zählt', async ({ browser, baseURL }) => {
  const seiten = await Promise.all(Array.from({ length: 5 }, () => browser.newPage({ baseURL })));
  const [ziel, ...andere] = await Promise.all(seiten.map((s) => neuesKonto(s)));
  await perfekteWoche(seiten[0]);
  const status = await Promise.all(seiten.slice(1).map(async (s) => (await bestaetigen(s, ziel)).status()));
  expect(status.filter((x) => x === 200)).toHaveLength(1);
  expect(status.filter((x) => x === 409)).toHaveLength(andere.length - 1);
  await Promise.all(seiten.map((s) => s.close()));
});

test('Beglaubigen geht jederzeit rückwirkend – im Logbuch und im Reiter Teilnehmer', async ({ browser, baseURL }) => {
  const { seiteA, seiteB, a, b } = await zweiSpieler(browser, baseURL);
  // Alte Wochen kann nur die Verwaltung nachtragen (Nachtragen sonst 14 Tage)
  const admin = await browser.newPage({ baseURL });
  const email = 'admin@beispiel.de'; // fest, mit verwaltung.spec.js geteilt
  const d = stammdaten({ email, passwort: 'admin-passwort-123', name: 'Amtsleitung', eintritt: '2020-01-01' });
  let r = await admin.request.post('/api/konto/registrieren', { data: d });
  if (r.status() === 409) r = await admin.request.post('/api/konto/anmelden', { data: { email, passwort: d.passwort } });
  expect(r.ok(), await r.text()).toBeTruthy();
  const kw37 = ['2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11'];
  const kw11 = ['2025-03-10', '2025-03-11', '2025-03-12', '2025-03-13', '2025-03-14'];
  for (const datum of [...kw37, ...kw11]) {
    r = await admin.request.post('/api/admin/tag', { data: { benutzer: a.id, datum, art: 'buero' } });
    expect(r.ok(), await r.text()).toBeTruthy();
  }

  // Logbuch: auch die Woche aus dem Vorjahr steht zur Beglaubigung an
  await seiteB.goto('/#logbuch');
  const liste = await zuBeglaubigen(seiteB);
  await expect(liste.filter({ hasText: `${a.name} · KW 11` })).toContainText('10.03.2025');
  await liste.filter({ hasText: `${a.name} · KW 11` }).getByRole('button', { name: 'Bestätigen' }).click();
  await expect(liste.filter({ hasText: `${a.name} · KW 11` })).toHaveCount(0);
  // Erste Bestätigung verdient „Kaffeeküchenzeuge“: Dialog wegklicken
  const dialog = seiteB.getByRole('dialog', { name: /^Neu verdient/ });
  await expect(dialog).toBeVisible();
  while (await dialog.isVisible()) await dialog.getByRole('button', { name: /Weiter|Schließen/ }).click();
  await expect(liste.filter({ hasText: `${a.name} · KW 37` })).toHaveCount(1);

  // Teilnehmer: Woche antippen → Bestätigen
  await oeffneReiter(seiteB, 'Teilnehmer');
  const zeile = seiteB.locator(`[aria-label="${a.name}"]:visible`).first();
  await zeile.getByRole('button', { name: /KW 37/ }).first().click();
  const akte = seiteB.getByRole('region', { name: `Woche 37 von ${a.name}` });
  await expect(akte).toContainText('Noch nicht beglaubigt');
  await akte.getByRole('button', { name: `${a.name} KW 37 bestätigen` }).click();
  await expect(akte).toContainText(`Beglaubigt durch ${b.name}`);

  // Die eigene Woche bietet keinen Knopf an
  await seiteA.goto('/');
  await oeffneReiter(seiteA, 'Teilnehmer');
  const eigene = seiteA.locator(`[aria-label="${a.name}"]:visible`).first();
  await eigene.getByRole('button', { name: /KW 37/ }).first().click();
  await expect(seiteA.getByRole('region', { name: `Woche 37 von ${a.name}` })).toContainText(`Beglaubigt durch ${b.name}`);
  await expect(seiteA.getByRole('button', { name: /bestätigen$/ })).toHaveCount(0);
  await seiteA.close(); await seiteB.close(); await admin.close();
});
