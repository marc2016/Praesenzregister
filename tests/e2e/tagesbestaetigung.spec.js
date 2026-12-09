// Tagesbestätigung (§ 14b): einzelne Büro- und Entsendungstage anderer Mitglieder bestätigen.
// Testserver: heute = Mi 09.12.2026, KW 49 = 30.11.–04.12.
import { test, expect, neuesKonto, perfekteWoche, KW49, oeffneReiter } from './hilfen.js';

const kurz = (konto) => konto.id.slice(0, 8);
const tagBestaetigen = (page, konto, datum, an) => page.request.post('/api/logbuch/tag-bestaetigen', { data: { benutzer: kurz(konto), datum, ...(an === undefined ? {} : { an }) } });
const zustand = async (page) => (await page.request.get('/api/logbuch')).json();

async function konten(browser, baseURL, anzahl) {
  const liste = [];
  for (let i = 0; i < anzahl; i++) {
    const page = await browser.newPage({ baseURL });
    liste.push({ page, konto: await neuesKonto(page) });
  }
  return liste;
}

test('API: Tag bestätigen, Prüfungen, Zurücknehmen und Verfall bei Änderung', async ({ browser, baseURL }) => {
  const [a, b, c] = await konten(browser, baseURL, 3);
  await perfekteWoche(a.page, ['2026-12-08', '2026-12-09']);

  let r = await tagBestaetigen(b.page, a.konto, '2026-12-09');
  expect(r.status(), await r.text()).toBe(200);
  const heute = (await r.json()).heuteImBuero.find((k) => k.name === a.konto.name);
  expect(heute).toMatchObject({ datum: '2026-12-09', art: 'buero', bestaetigtVon: b.konto.name, vonMir: true });

  // A sieht den bestätigten Tag in der eigenen Woche
  const woche = (await zustand(a.page)).wochen.at(-1);
  expect(woche.tage.find((t) => t.datum === '2026-12-09').bestaetigtVon).toBe(b.konto.name);
  expect(woche.tage.find((t) => t.datum === '2026-12-08').bestaetigtVon).toBeNull();

  for (const [seite, ziel, datum, code, text] of [
    [c.page, a.konto, '2026-12-09', 409, 'Dieser Tag ist bereits bestätigt – eine Bestätigung genügt (§ 14b).'],
    [a.page, a.konto, '2026-12-08', 400, 'Selbstbestätigung ist ausgeschlossen (§ 14b).'],
    [b.page, a.konto, '2026-12-07', 400, 'Bestätigt werden nur eingetragene Büro- und Entsendungstage.'],
    [b.page, a.konto, '2026-12-10', 400, 'Künftige Tage können noch nicht bestätigt werden.'],
    [b.page, a.konto, '2026-13-01', 400, 'Ungültiges Datum.'],
  ]) {
    r = await tagBestaetigen(seite, ziel, datum);
    expect(r.status(), datum).toBe(code);
    expect((await r.json()).fehler).toBe(text);
  }
  expect((await b.page.request.post('/api/logbuch/tag-bestaetigen', { data: { benutzer: 'ffffffff', datum: '2026-12-09' } })).status()).toBe(404);

  // Nur die eigene Bestätigung lässt sich zurücknehmen
  r = await tagBestaetigen(c.page, a.konto, '2026-12-09', false);
  expect(r.status()).toBe(400);
  expect((await tagBestaetigen(b.page, a.konto, '2026-12-09', false)).status()).toBe(200);
  expect((await tagBestaetigen(c.page, a.konto, '2026-12-09')).status()).toBe(200);

  // Ändert A den Tag, verfällt die Bestätigung
  await perfekteWoche(a.page, ['2026-12-09'], 'entsendung');
  const nachher = (await zustand(b.page)).heuteImBuero.find((k) => k.name === a.konto.name);
  expect(nachher).toMatchObject({ art: 'entsendung', bestaetigtVon: null, vonMir: false });
  for (const x of [a, b, c]) await x.page.close();
});

test('Fünf bestätigte Tage beglaubigen die Perfekte Woche (§ 14b → § 14a)', async ({ browser, baseURL }) => {
  const [a, b, c] = await konten(browser, baseURL, 3);
  await perfekteWoche(a.page);
  for (const [i, datum] of KW49.entries()) {
    const zeuge = i < 3 ? b : c;
    expect((await tagBestaetigen(zeuge.page, a.konto, datum)).status()).toBe(200);
    // Erst mit dem fünften Tag ist die Woche beglaubigt
    const offen = (await zustand(zeuge.page)).zuBeglaubigen.some((x) => x.name === a.konto.name && x.montag === KW49[0]);
    expect(offen, datum).toBe(i < 4);
  }
  const woche = (await zustand(a.page)).wochen.find((w) => w.montag === KW49[0]);
  expect(woche.bestaetigtVon).toBe([b.konto.name, c.konto.name].join(', '));
  // Eine zusätzliche Wochen-Beglaubigung ist nicht mehr nötig
  const r = await b.page.request.post('/api/logbuch/bestaetigen', { data: { benutzer: kurz(a.konto), montag: KW49[0] } });
  expect(r.status()).toBe(409);
  // Die Teilnehmer-Übersicht zeigt Siegel und Tagesbestätigungen
  const tn = (await (await b.page.request.get('/api/teilnehmer')).json()).teilnehmer.find((t) => t.name === a.konto.name);
  const kw49 = tn.wochen.find((w) => w.montag === KW49[0]);
  expect(kw49.beglaubigt).toBe(woche.bestaetigtVon);
  expect(kw49.tagesbestaetigt).toEqual([b.konto.name, b.konto.name, b.konto.name, c.konto.name, c.konto.name]);
  for (const x of [a, b, c]) await x.page.close();
});

test('Oberfläche: „Heute im Büro“ im Logbuch und Tage in der Wochenakte bestätigen', async ({ browser, baseURL }) => {
  const [a, b] = await konten(browser, baseURL, 2);
  await perfekteWoche(a.page, ['2026-12-07', '2026-12-08', '2026-12-09']);

  // Logbuch: heute bestätigen und wieder zurücknehmen
  await b.page.goto('/#logbuch');
  const zeile = b.page.locator('.heute-liste li').filter({ hasText: a.konto.name });
  await expect(zeile).toContainText('Im Büro');
  await zeile.getByRole('button', { name: `${a.konto.name} heute bestätigen` }).click();
  await expect(zeile).toContainText('bestätigt von dir');
  await zeile.getByRole('button', { name: `Bestätigung für ${a.konto.name} zurücknehmen` }).click();
  await expect(zeile.getByRole('button', { name: `${a.konto.name} heute bestätigen` })).toBeVisible();
  await zeile.getByRole('button', { name: `${a.konto.name} heute bestätigen` }).click();
  await expect(zeile).toContainText('bestätigt von dir');

  // Teilnehmer: Dienstag der KW 50 in der Wochenakte bestätigen
  await oeffneReiter(b.page, 'Teilnehmer');
  await b.page.locator(`[aria-label="${a.konto.name}"]:visible`).first().getByRole('button', { name: /KW 50/ }).first().click();
  const akte = b.page.getByRole('region', { name: `Woche 50 von ${a.konto.name}` });
  await akte.getByRole('button', { name: `${a.konto.name} Di 08.12. bestätigen` }).click();
  await expect(akte.locator('.akte-tag').nth(1)).toContainText(b.konto.name);
  await expect(akte.locator('.akte-tag').nth(2)).toContainText(b.konto.name); // heute, aus dem Logbuch
  await expect(akte.getByRole('button', { name: /Mo 07\.12\. bestätigen/ })).toBeVisible();
  await expect(akte).toContainText('2 von 5 Tagen einzeln bestätigt (§ 14b)');

  // A sieht die Bestätigungen in der eigenen Woche
  await a.page.goto('/#logbuch');
  await expect(a.page.locator('.woche-tage .akte-tag').nth(1)).toContainText(b.konto.name);
  await expect(a.page.locator('.woche-tage .akte-tag').nth(0).locator('.tag-bestaetigt')).toHaveCount(0);
  await expect(a.page.locator('.wochen-marken')).toContainText('2 von 5 Tagen bestätigt');
  await a.page.close(); await b.page.close();
});

test('rückwirkend im Logbuch: zu früheren Tagen blättern und bestätigen', async ({ browser, baseURL }) => {
  const [a, b] = await konten(browser, baseURL, 2);
  await perfekteWoche(a.page, ['2026-12-04', '2026-12-07']); // Fr der KW 49, Mo der KW 50

  // API: wer war an einem Tag da?
  let r = await b.page.request.get('/api/logbuch/anwesend?datum=2026-12-04');
  expect(r.status()).toBe(200);
  expect((await r.json()).liste.find((k) => k.name === a.konto.name)).toMatchObject({ art: 'buero', bestaetigtVon: null });
  expect((await b.page.request.get('/api/logbuch/anwesend?datum=2026-12-10')).status()).toBe(400);
  expect((await b.page.request.get('/api/logbuch/anwesend?datum=kaputt')).status()).toBe(400);
  expect((await browser.newPage({ baseURL }).then((g) => g.request.get('/api/logbuch/anwesend'))).status()).toBe(401);

  await b.page.goto('/#logbuch');
  await expect(b.page.getByRole('button', { name: 'Nächster Arbeitstag' })).toBeDisabled();
  // Mi → Di → Mo: Montag bestätigen
  await b.page.getByRole('button', { name: 'Voriger Arbeitstag' }).click();
  await b.page.getByRole('button', { name: 'Voriger Arbeitstag' }).click();
  const montag = b.page.getByRole('list', { name: 'Im Büro am 07.12.2026' }).locator('li').filter({ hasText: a.konto.name });
  await montag.getByRole('button', { name: `${a.konto.name} am 07.12. bestätigen` }).click();
  await expect(montag).toContainText('bestätigt von dir');
  // Vom Montag springt „zurück“ über das Wochenende auf den Freitag
  await b.page.getByRole('button', { name: 'Voriger Arbeitstag' }).click();
  await expect(b.page.getByLabel('Tag wählen')).toHaveValue('2026-12-04');
  const freitag = b.page.getByRole('list', { name: 'Im Büro am 04.12.2026' }).locator('li').filter({ hasText: a.konto.name });
  await freitag.getByRole('button', { name: `${a.konto.name} am 04.12. bestätigen` }).click();
  await expect(freitag).toContainText('bestätigt von dir');
  // Direkt ein Datum wählen: Tag ohne Eintrag
  await b.page.getByLabel('Tag wählen').fill('2026-11-03');
  await expect(b.page.locator('.heute-liste li').filter({ hasText: a.konto.name })).toHaveCount(0);
  await b.page.getByRole('button', { name: 'Zu heute' }).click();
  await expect(b.page.getByRole('list', { name: 'Heute im Büro' }).or(b.page.getByText('Heute hat noch niemand sonst eingecheckt.'))).toBeVisible();

  // A sieht beide Tage als bestätigt
  const z = await zustand(a.page);
  const tage = z.wochen.flatMap((w) => w.tage).filter((t) => ['2026-12-04', '2026-12-07'].includes(t.datum));
  expect(tage.map((t) => t.bestaetigtVon)).toEqual([b.konto.name, b.konto.name]);
  await a.page.close(); await b.page.close();
});

test('bestätigte Tage sind im Logbuch, in der Wochenakte und im Raster markiert', async ({ browser, baseURL }) => {
  const [a, b] = await konten(browser, baseURL, 2);
  await perfekteWoche(a.page, ['2026-12-07', '2026-12-08']);
  const r = await tagBestaetigen(b.page, a.konto, '2026-12-07');
  expect(r.status()).toBe(200);

  await a.page.goto('/#logbuch');
  const tage = a.page.locator('.woche-tage .akte-tag');
  await expect(tage.nth(0)).toHaveClass(/bestaetigt/);
  await expect(tage.nth(0).locator('.tag-ecke')).toBeVisible();
  await expect(tage.nth(1)).not.toHaveClass(/bestaetigt/);

  await b.page.goto('/#teilnehmer');
  await expect(b.page.locator('.tn-teil').first()).toBeAttached();
  await expect(b.page.getByText('Tage bestätigt', { exact: true })).toBeVisible();
  await a.page.close(); await b.page.close();
});

test('Raster der zu bestätigenden Tage: Woche wählen, Tag bestätigen und zurücknehmen', async ({ browser, baseURL }) => {
  const [a, b] = await konten(browser, baseURL, 2);
  await perfekteWoche(a.page, ['2026-11-30', '2026-12-01', '2026-12-07']);
  await perfekteWoche(a.page, ['2026-12-08'], 'entsendung');

  // API
  let r = await b.page.request.get('/api/logbuch/raster');
  expect(r.status()).toBe(200);
  let d = await r.json();
  expect(d.montag).toBe('2026-12-07');
  const zeile = d.mitglieder.find((m) => m.name === a.konto.name);
  expect(zeile.tage.map((t) => t.art)).toEqual(['buero', 'entsendung', null, null, null]);
  expect(d.frueherOffen).toBe('2026-11-30');
  expect((await b.page.request.get('/api/logbuch/raster?montag=2026-12-14')).status()).toBe(400);
  expect((await b.page.request.get('/api/logbuch/raster?montag=quatsch')).status()).toBe(400);

  // Oberfläche
  await b.page.goto('/#logbuch');
  const raster = () => b.page.getByRole('table', { name: /^Zu bestätigende Tage/ });
  await raster().getByRole('button', { name: `${a.konto.name} Di 08.12. bestätigen` }).click();
  const zurueck = raster().getByRole('button', { name: `${a.konto.name} Di 08.12.: von dir bestätigt – zurücknehmen` });
  await expect(zurueck).toBeVisible();
  await zurueck.click();
  await expect(raster().getByRole('button', { name: `${a.konto.name} Di 08.12. bestätigen` })).toBeVisible();
  // Zur früheren Woche mit offenen Tagen springen
  await b.page.getByRole('button', { name: 'Frühere offene Tage' }).click();
  await expect(b.page.getByRole('table', { name: 'Zu bestätigende Tage 30.11.2026 bis 04.12.2026' })).toBeVisible();
  await raster().getByRole('button', { name: `${a.konto.name} Mo 30.11. bestätigen` }).click();
  await expect(raster().getByRole('img', { name: `${a.konto.name} Mo 30.11.: bestätigt von` }).or(raster().getByRole('button', { name: /Mo 30\.11\.: von dir bestätigt/ }))).toBeVisible();
  await b.page.getByRole('button', { name: 'Diese Woche' }).click();
  await expect(b.page.getByRole('button', { name: 'Spätere Woche im Raster' })).toBeDisabled();
  expect((await zustand(a.page)).wochen.flatMap((w) => w.tage).find((t) => t.datum === '2026-11-30').bestaetigtVon).toBe(b.konto.name);
  await a.page.close(); await b.page.close();
});

test('eigene Zeile im Raster zeigt, wer meine Tage bestätigt hat; Einbuchen-Knopf nennt den Namen', async ({ browser, baseURL }) => {
  const [a, b] = await konten(browser, baseURL, 2);
  await perfekteWoche(a.page, ['2026-12-07', '2026-12-08', '2026-12-09']);
  expect((await tagBestaetigen(b.page, a.konto, '2026-12-07')).status()).toBe(200);
  expect((await tagBestaetigen(b.page, a.konto, '2026-12-09')).status()).toBe(200);

  const d = await (await a.page.request.get('/api/logbuch/raster')).json();
  expect(d.ich.tage.map((t) => t.bestaetigtVon ?? null)).toEqual([b.konto.name, null, b.konto.name, null, null]);
  expect(d.mitglieder.some((m) => m.name === a.konto.name)).toBe(false);

  await a.page.goto('/#logbuch');
  const raster = a.page.getByRole('table', { name: /^Zu bestätigende Tage/ });
  await expect(raster.getByRole('img', { name: `Du Mo 07.12.: bestätigt von ${b.konto.name}` })).toBeVisible();
  await expect(raster.getByRole('img', { name: 'Du Di 08.12.: noch nicht bestätigt' })).toBeVisible();
  await expect(a.page.getByRole('button', { name: `Heute eingebucht: Im Büro, bestätigt von ${b.konto.name}. Zum Logbuch` })).toBeVisible();
  await a.page.close(); await b.page.close();
});
