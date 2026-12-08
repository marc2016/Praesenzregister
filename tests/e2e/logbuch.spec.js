// Logbuch: Einchecken, Nachtragen, Wochenwertung, Statistik, Jahresübersicht aus echten Einträgen.
// Der Testserver läuft mit HEUTE=2026-12-09 (Mittwoch, KW 50) und NACHTRAGEN_TAGE=14 (ab 25.11.).
import { test, expect, stammdaten } from './hilfen.js';

const KW49 = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

async function neuesKonto(page, ueber = {}) {
  const d = stammdaten(ueber);
  const r = await page.request.post('/api/konto/registrieren', { data: d });
  expect(r.ok()).toBeTruthy();
  return d;
}
const eintragen = (page, datum, art) => page.request.post('/api/logbuch', { data: { datum, art } });
const tag = (page, label) => page.getByRole('combobox', { name: label });

test.describe('Einchecken in der Oberfläche', () => {
  test('heute im Büro einchecken und rückgängig machen', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await expect(page.locator('.einchecken-datum')).toHaveText('Heute · Mittwoch, 09.12.2026');
    await page.getByRole('button', { name: '🏢 Im Büro einchecken' }).click();
    await expect(page.locator('.eingecheckt')).toContainText('Eingecheckt: Büro');
    await expect(tag(page, 'Mi 09.12.')).toHaveValue('buero');
    await expect(page.locator('.wochen-urteil')).toHaveText('Läuft: 1 von 5 Tagen im Büro oder auf Entsendung – diese Woche wird keine Perfekte Woche mehr');

    await page.reload();
    await expect(page.locator('.eingecheckt')).toContainText('Eingecheckt: Büro');
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByRole('button', { name: '🏢 Im Büro einchecken' })).toBeVisible();
    await expect(tag(page, 'Mi 09.12.')).toHaveValue('');
  });

  test('auf Entsendung einchecken', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await page.getByRole('button', { name: '🧳 Auf Entsendung' }).click();
    await expect(page.locator('.eingecheckt')).toContainText('Eingecheckt: Entsendung');
  });

  test('Perfekte Woche nachtragen: Klasse A, dann Klasse B mit Entsendung', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await page.getByRole('button', { name: 'Vorige Woche' }).click();
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 49 · 30.11. – 04.12.');
    await expect(page.locator('.wochen-urteil')).toHaveText('Keine Perfekte Woche – 0 von 5 Tagen erfasst');
    for (const label of ['Mo 30.11.', 'Di 01.12.', 'Mi 02.12.', 'Do 03.12.', 'Fr 04.12.']) {
      await tag(page, label).selectOption('buero');
      await expect(tag(page, label)).toHaveValue('buero');
    }
    await expect(page.locator('.wochen-urteil')).toHaveText('Perfekte Woche · Klasse A · 100 WP');
    const zahl = (label) => page.locator('.kennzahlen > div').filter({ hasText: label }).locator('span');
    await expect(zahl('Perfekte Wochen')).toHaveText('1');
    await expect(zahl('Aktuelle Serie')).toHaveText('1');
    await expect(zahl('Wertpunkte')).toHaveText('100');

    await tag(page, 'Mi 02.12.').selectOption('entsendung');
    await expect(page.locator('.wochen-urteil')).toHaveText('Perfekte Woche · Klasse B · 92 WP');
    await tag(page, 'Fr 04.12.').selectOption('');
    await expect(page.locator('.wochen-urteil')).toHaveText('Keine Perfekte Woche – 4 von 5 Tagen erfasst');
    await expect(zahl('Perfekte Wochen')).toHaveText('0');
  });

  test('Tage außerhalb des Nachtrag-Zeitraums und in der Zukunft sind gesperrt', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    // Aktuelle Woche: Do/Fr liegen in der Zukunft
    await expect(tag(page, 'Mi 09.12.')).toBeVisible();
    await expect(tag(page, 'Do 10.12.')).toHaveCount(0);
    await expect(page.locator('.woche-tage .akte-tag').nth(3)).toContainText('offen');
    await page.getByRole('button', { name: 'Vorige Woche' }).click();
    await page.getByRole('button', { name: 'Vorige Woche' }).click();
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 48 · 23.11. – 27.11.');
    await expect(page.getByRole('button', { name: 'Vorige Woche' })).toBeDisabled();
    // 23. und 24.11. liegen mehr als 14 Tage zurück: Homeoffice, nicht änderbar
    await expect(tag(page, 'Mo 23.11.')).toHaveCount(0);
    await expect(tag(page, 'Mi 25.11.')).toBeVisible();
    await expect(page.locator('.woche-tage .akte-tag').first()).toContainText('Homeoffice');
    await expect(page.getByText('Nachtragen geht 14 Tage rückwirkend, also ab 25.11.2026.')).toBeVisible();
  });

  test('Einchecken an einem Feiertag wird abgelehnt (Sachsen, Buß- und Bettag)', async ({ page }) => {
    await neuesKonto(page, { bundesland: 'SN' });
    const r = await eintragen(page, '2026-11-18', 'buero');
    expect(r.status()).toBe(400);
    expect((await r.json()).fehler).toBe('An Feiertagen wird nicht eingecheckt (§ 6).');
  });

  test('Konto ohne Stammdaten wird zum Ergänzen geschickt', async ({ page }) => {
    // Über die Stammdaten-Prüfung des Servers: GitHub-Konten haben anfangs keine
    await page.route('**/api/logbuch', (r) => r.fulfill({ json: { angemeldet: true, stammdatenFehlen: true, heute: '2026-12-09' } }));
    await page.goto('/#logbuch');
    await expect(page.locator('.meldung.fehler')).toContainText('Bundesland');
    await page.getByRole('button', { name: 'Zum Konto' }).click();
    await expect(page).toHaveURL(/#konto$/);
  });

  test('Fehler des Servers werden angezeigt', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await page.route('**/api/logbuch', (r) => (r.request().method() === 'POST'
      ? r.fulfill({ status: 400, json: { fehler: 'Testfehler vom Server.' } }) : r.continue()));
    await page.getByRole('button', { name: '🏢 Im Büro einchecken' }).click();
    await expect(page.locator('.meldung.fehler')).toHaveText('Testfehler vom Server.');
    await expect(page.getByRole('button', { name: '🏢 Im Büro einchecken' })).toBeEnabled();
  });
});

test.describe('Jahresübersicht aus dem Logbuch', () => {
  test('eigenes Jahr ist vorausgewählt und zeigt die eingetragenen Tage', async ({ page }) => {
    const d = await neuesKonto(page, { name: 'Lotte Logbuch', bundesland: 'BY', eintritt: '2026-02-01' });
    for (const datum of KW49) await eintragen(page, datum, 'buero');
    await eintragen(page, '2026-12-08', 'entsendung');
    await page.goto('/#uebersicht');
    const auswahl = page.getByRole('combobox', { name: 'Person' });
    await expect(auswahl).toHaveValue('selbst');
    await expect(auswahl.locator('option').first()).toHaveText('Lotte Logbuch (Logbuch)');
    await expect(page.getByText(/^Beispieldaten/)).toHaveCount(0);
    await expect(page.locator('.stammdaten')).toContainText('Eintritt 01.02.2026');
    await expect(page.locator('.stammdaten')).toContainText('Bayern');
    await expect(page.locator('.zelle[title^="KW 49 · Mo 30.11."]')).toHaveClass(/tag-buero/);
    await expect(page.locator('.zelle[title^="KW 50 · Di 08.12."]')).toHaveClass(/tag-entsendung/);
    await expect(page.locator('.zelle[title^="KW 50 · Mo 07.12."]')).toHaveClass(/tag-homeoffice/);
    await expect(page.locator('.zelle[title^="KW 50 · Mi 09.12."]')).toHaveClass(/tag-frei/); // heute, noch offen
    await expect(page.locator('.zelle[title^="KW 2 · Di 06.01."]')).toHaveClass(/tag-frei/); // vor Eintritt
    await expect(page.locator('.zaehler').filter({ hasText: 'Perfekte Wochen' }).locator('span')).toHaveText('1');
    await expect(page.locator('.wochen-rahmen')).toHaveCount(1);

    await page.locator('.zelle[title^="KW 49 · Mi"]').click();
    await expect(page.locator('.wochenakte')).toContainText('Lotte Logbuch (Logbuch) · KW 49');
    await expect(page.locator('.wochenakte')).toContainText('Noch nicht beglaubigt');

    // Beispielspieler bleiben auswählbar
    await auswahl.selectOption('kollege');
    await expect(page.getByText(/^Beispieldaten/)).toBeVisible();
    expect(d.email).toBeTruthy();
  });

  test('Gäste sehen nur die Beispielspieler', async ({ page }) => {
    await page.goto('/#uebersicht');
    await expect(page.getByRole('combobox', { name: 'Person' })).toHaveValue('ich');
    await expect(page.getByRole('combobox', { name: 'Person' }).locator('option')).toHaveCount(3);
  });
});

test.describe('Logbuch-API', () => {
  test('Prüfungen beim Eintragen', async ({ page }) => {
    await neuesKonto(page, { eintritt: '2026-12-01' });
    const faelle = [
      [{ datum: '2026-12-10', art: 'buero' }, 'Einchecken geht nicht im Voraus.'],
      [{ datum: '2026-12-05', art: 'buero' }, 'Am Wochenende wird nicht gewertet.'],
      [{ datum: '2026-11-30', art: 'buero' }, 'Vor dem Eintritt ins Unternehmen wird nicht gewertet.'],
      [{ datum: '2026-12-09', art: 'homeoffice' }, 'Eingetragen werden nur Büro- und Entsendungstage (§ 14).'],
      [{ datum: '2026-02-30', art: 'buero' }, 'Ungültiges Datum.'],
      [{ datum: 'gestern', art: 'buero' }, 'Ungültiges Datum.'],
      [{ datum: '2026-12-25', art: 'buero' }, 'Einchecken geht nicht im Voraus.'],
    ];
    for (const [daten, text] of faelle) {
      const r = await page.request.post('/api/logbuch', { data: daten });
      expect(r.status(), JSON.stringify(daten)).toBe(400);
      expect((await r.json()).fehler).toBe(text);
    }
  });

  test('zu weit zurück wird abgelehnt', async ({ page }) => {
    await neuesKonto(page);
    const r = await eintragen(page, '2026-11-24', 'buero');
    expect(r.status()).toBe(400);
    expect((await r.json()).fehler).toBe('Nachtragen geht nur 14 Tage rückwirkend.');
    expect((await eintragen(page, '2026-11-25', 'buero')).status()).toBe(200);
  });

  test('Eintrag überschreiben und entfernen, Antwort enthält den neuen Stand', async ({ page }) => {
    await neuesKonto(page);
    let d = await (await eintragen(page, '2026-12-08', 'buero')).json();
    const di = () => d.wochen.at(-1).tage[1];
    expect(di()).toMatchObject({ datum: '2026-12-08', status: 'buero', aenderbar: true });
    d = await (await eintragen(page, '2026-12-08', 'entsendung')).json();
    expect(di().status).toBe('entsendung');
    d = await (await eintragen(page, '2026-12-08', null)).json();
    expect(di().status).toBe('homeoffice');
    expect(d.statistik.eintraege).toBe(0);
  });

  test('Einträge sind pro Konto getrennt', async ({ browser, baseURL }) => {
    const a = await browser.newPage({ baseURL });
    const b = await browser.newPage({ baseURL });
    await neuesKonto(a);
    await neuesKonto(b);
    for (const datum of KW49) await eintragen(a, datum, 'buero');
    const sa = await (await a.request.get('/api/logbuch')).json();
    const sb = await (await b.request.get('/api/logbuch')).json();
    expect(sa.statistik.gesamt).toBe(1);
    expect(sb.statistik.gesamt).toBe(0);
    await a.close(); await b.close();
  });

  test('gleichzeitiges Einchecken vieler Tage geht nicht verloren', async ({ page }) => {
    await neuesKonto(page);
    const tage = ['2026-11-25', '2026-11-26', '2026-11-27', ...KW49, '2026-12-07', '2026-12-08', '2026-12-09'];
    const antworten = await Promise.all(tage.map((datum) => eintragen(page, datum, 'buero')));
    expect(antworten.every((r) => r.ok())).toBe(true);
    const d = await (await page.request.get('/api/logbuch')).json();
    const erfasst = d.wochen.flatMap((w) => w.tage).filter((t) => t.status === 'buero').map((t) => t.datum);
    expect(erfasst.sort()).toEqual(tage.sort());
    expect(d.statistik.gesamt).toBe(1); // nur KW 49 ist vollständig (KW 48 ab 25.11. erfassbar)
  });
});
