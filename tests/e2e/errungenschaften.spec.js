// Errungenschaften nach dem Vorbild von Apple Fitness: Monats-Challenges, limitierte und
// dauerhafte Auszeichnungen, Fortschritt, Mehrfachverleihung und der „Neu verdient“-Moment.
// Testserver: HEUTE=2026-12-09 (Mittwoch, KW 50).
import { test, expect, neuesKonto, perfekteWoche, KW49 } from './hilfen.js';
import { bewerteErrungenschaften, zuletztVerdient, monatsChallenge, limitiert, dauerhaft } from '../../shared/errungenschaften.js';

const ctx = (tage, ueber = {}) => ({ tage, eintritt: '2026-01-01', bundesland: 'NW', heute: '2026-12-09', ...ueber });
const buero = (...daten) => Object.fromEntries(daten.map((d) => [d, 'buero']));
const tag = (page, label) => page.getByRole('combobox', { name: label });

test.describe('Auswertung', () => {
  test('Monats-Challenge mit wachsendem Ziel, mehrfach verliehen', () => {
    const tage = buero(
      ...['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-12'], // 8 im Oktober
      ...['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'], // 10 im November
      '2026-12-01',
    );
    const r = bewerteErrungenschaften(ctx(tage)).monatsziel;
    expect(r.verliehen.map((v) => [v.label, v.ziel, v.am])).toEqual([['Oktober 2026', 8, '2026-10-12'], ['November 2026', 10, '2026-11-13']]);
    expect(r.anzahl).toBe(2);
    // Dezember: zwei mehr als die 10 aus dem November
    expect(r.aktuell).toMatchObject({ label: 'Dezember 2026', wert: 1, ziel: 12, tageUebrig: 22 });
  });

  test('limitierte Auszeichnungen: demnächst, aktiv, abgelaufen', () => {
    const e = [
      limitiert({ id: 'vorbei', name: 'Vorbei', icon: 'gift', zaehlt: 'bueroTage', von: '2026-12-01', bis: '2026-12-02', text: () => '' }),
      limitiert({ id: 'jetzt', name: 'Jetzt', icon: 'gift', zaehlt: 'bueroTage', ziel: 2, von: '2026-12-07', bis: '2026-12-11', text: () => '' }),
      limitiert({ id: 'bald', name: 'Bald', icon: 'gift', zaehlt: 'bueroTage', von: '2027-01-04', bis: '2027-01-04', text: () => '' }),
    ];
    const r = bewerteErrungenschaften(ctx(buero('2026-12-01', '2026-12-08')), e);
    expect(r.vorbei).toMatchObject({ status: 'abgelaufen', anzahl: 1, aktuell: null });
    expect(r.jetzt).toMatchObject({ status: 'aktiv', anzahl: 0, aktuell: { wert: 1, ziel: 2, tageUebrig: 2 } });
    expect(r.bald).toMatchObject({ status: 'demnaechst', aktuell: { label: '4.1.2027' } });
  });

  test('Stufen und eigene Zählfunktion; „Zuletzt verdient“ neueste zuerst', () => {
    const katalog = [
      dauerhaft({ id: 'stufen', name: 'Stufen', icon: 'star', zaehlt: 'bueroTage', stufen: [1, 2, 5], text: (z) => `${z} Tage` }),
      monatsChallenge({ id: 'dienstag', name: 'Dienstag', icon: 'star', zaehlt: (b) => b.tage.filter((t) => t.datum.endsWith('-01')).map((t) => t.datum), ziel: 1, text: () => '' }),
    ];
    const r = bewerteErrungenschaften(ctx(buero('2026-12-01', '2026-12-02', '2026-12-03')), katalog);
    expect(r.stufen.verliehen.map((v) => v.label)).toEqual(['1 Tage', '2 Tage']);
    expect(r.stufen.aktuell).toMatchObject({ label: 'Stufe 3', wert: 3, ziel: 5 });
    expect(r.dienstag.anzahl).toBe(1);
    expect(zuletztVerdient(r).map((v) => `${v.id}:${v.am}`)).toEqual(['stufen:2026-12-02', 'dienstag:2026-12-01', 'stufen:2026-12-01']);
  });
});

test.describe('Neu verdient', () => {
  test('Perfekte Woche nachtragen zeigt die neuen Erfolge nacheinander', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await page.getByRole('button', { name: 'Vorige Woche' }).click();
    for (const label of ['Mo 30.11.', 'Di 01.12.', 'Mi 02.12.', 'Do 03.12.']) {
      await tag(page, label).selectOption('buero');
      await expect(tag(page, label)).toHaveValue('buero');
    }
    await expect(page.locator('.neu-verdient')).toHaveCount(0);
    await tag(page, 'Fr 04.12.').selectOption('buero');

    const dialog = page.getByRole('dialog', { name: /^Neu verdient/ });
    await expect(dialog).toBeVisible();
    const namen = [];
    for (;;) {
      namen.push(await dialog.locator('h3').textContent());
      const knopf = dialog.getByRole('button', { name: /Weiter|Schließen/ });
      const letzter = (await knopf.textContent()) === 'Schließen';
      await knopf.click();
      if (letzter) break;
    }
    expect(namen).toEqual(expect.arrayContaining(['Grundsteinlegung', 'Reinheitsgebot']));
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.wochen-urteil')).toHaveText('Perfekte Woche · Klasse A · 100 WP');
  });

  test('API meldet Neues nur einmal; Beglaubigen verleiht den Notar', async ({ page, browser, baseURL }) => {
    const a = await neuesKonto(page);
    await perfekteWoche(page, KW49.slice(0, 4));
    let r = await (await page.request.post('/api/logbuch', { data: { datum: KW49[4], art: 'buero' } })).json();
    expect(r.neu.map((n) => n.id)).toEqual(expect.arrayContaining(['grundstein', 'reinheitsgebot']));
    expect(r.neu.find((n) => n.id === 'grundstein')).toMatchObject({ art: 'erfolg', name: 'Grundsteinlegung', icon: 'crane' });
    r = await (await page.request.post('/api/logbuch', { data: { datum: KW49[4], art: 'buero' } })).json();
    expect(r.neu).toEqual([]);

    const seiteB = await browser.newPage({ baseURL });
    await neuesKonto(seiteB);
    r = await (await seiteB.request.post('/api/logbuch/bestaetigen', { data: { benutzer: a.id.slice(0, 8), montag: KW49[0] } })).json();
    expect(r.neu).toEqual([expect.objectContaining({ art: 'errungenschaft', id: 'notar', name: 'Notar der Kaffeeküche', anzahl: 1 })]);
    expect(r.errungenschaften.notar.verliehen).toHaveLength(1);
    await seiteB.close();
  });
});

test.describe('Oberfläche', () => {
  test('Logbuch zeigt die laufenden Monats-Challenges als Ringe', async ({ page }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    const ringe = page.getByLabel('Monats-Challenges');
    await expect(ringe.locator('.monats-ring').filter({ hasText: 'Monatsziel' })).toContainText('0 / 8');
    await expect(ringe.locator('.monats-ring').filter({ hasText: 'Perfekter Monat' })).toContainText('0 / 2');
    await page.getByRole('button', { name: 'Im Büro einchecken' }).click();
    await expect(ringe.getByRole('img', { name: 'Monatsziel: 1 von 8' })).toBeVisible();
  });

  test('Erfolge: Errungenschaften mit Fortschritt, Zeitraum und Urkunde', async ({ page }) => {
    await neuesKonto(page);
    await perfekteWoche(page);
    await page.goto('/#erfolge');
    const karte = (name) => page.locator('.errungenschaft').filter({ hasText: name });

    await expect(page.getByRole('heading', { name: /Monats-Challenges/ })).toBeVisible();
    await expect(karte('Monatsziel')).toContainText('4 / 8'); // 1.–4.12.; der 30.11. zählt zum November
    await expect(karte('Adventsendspurt 2026')).toContainText('ab 14.12.');
    await expect(karte('Adventsendspurt 2026')).toHaveClass(/status-demnaechst/);
    await expect(karte('Sommerpräsenz 2026')).toHaveCount(0); // abgelaufen und nicht verdient
    await expect(karte('Büroveteran')).toContainText('5 / 25');

    // Fortschritt auf gesperrten Erfolgen
    await expect(page.getByRole('progressbar', { name: 'Fortschritt Zweiklang' })).toHaveAttribute('aria-valuenow', '1');
    await expect(page.locator('.erfolg').filter({ hasText: 'Zweiklang' }).locator('.fortschritt-text')).toHaveText('1 / 2');

    await karte('Büroveteran').click();
    const urkunde = page.getByRole('dialog', { name: 'Büroveteran' });
    await expect(urkunde).toContainText('Auszeichnung mit Stufen');
    await expect(urkunde).toContainText('Stufe 1: 5 von 25');
    await expect(urkunde).toContainText('Noch nicht verliehen.');
    await urkunde.getByRole('button', { name: 'Schließen' }).click();
    await expect(urkunde).toHaveCount(0);
  });

  test('Beispielspieler: Zuletzt verdient und mehrfach verliehene Monatsziele', async ({ page }) => {
    await page.goto('/#erfolge');
    await page.getByRole('combobox', { name: 'Mitglied' }).selectOption('ich');
    await expect(page.locator('.zuletzt-liste li').first()).toBeVisible();
    const monatsziel = page.locator('.errungenschaft').filter({ hasText: 'Monatsziel' });
    await expect(monatsziel.locator('.zaehlmarke.an')).toHaveText('×4');
    // Plaketten: Stufen zeigen die höchste erreichte Stufe, Kommendes ist grau
    const veteran = page.locator('.errungenschaft').filter({ hasText: 'Büroveteran' }).locator('.plakette');
    await expect(veteran).toHaveClass(/verdient/);
    await expect(veteran.locator('text')).toHaveText('100');
    await expect(page.locator('.errungenschaft').filter({ hasText: 'Adventsendspurt' }).locator('.plakette')).toHaveClass(/gesperrt/);
    await expect(monatsziel.locator('.plakette text')).toHaveText('DEZ 2026');
    await monatsziel.click();
    const urkunde = page.getByRole('dialog', { name: 'Monatsziel' });
    await expect(urkunde).toContainText('4× verliehen');
    await expect(urkunde.locator('.verleihungen li')).toHaveCount(4);
    await expect(urkunde.locator('.verleihungen .plakette.verdient')).toHaveCount(4);
  });
});
