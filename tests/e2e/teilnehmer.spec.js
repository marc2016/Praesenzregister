// Teilnehmer-Übersicht (Grid / Karten), Kalender anderer Spieler, Personen-Auswahl.
// Andere Tests legen gleichzeitig Konten an: geprüft werden nur die eigenen (eindeutigen) Konten.
import crypto from 'node:crypto';
import { test, expect, neuesKonto, perfekteWoche, oeffneReiter, KW49 } from './hilfen.js';

const PORT = Number(process.env.TEST_PORT) || 3100;
const BETRIEB = `http://localhost:${PORT + 2}`; // ohne BEISPIELDATEN, HEUTE = Montag 2026-12-07
const eindeutig = (name) => `${name} ${crypto.randomUUID().slice(0, 6)}`;
const kurz = (konto) => konto.id.slice(0, 8);

// Weiteres Konto mit eigenem Cookie-Speicher (wie ein zweiter Browser)
async function zweitesKonto(playwright, baseURL, ueber) {
  const request = await playwright.request.newContext({ baseURL });
  const konto = await neuesKonto({ request }, ueber);
  return { request, konto };
}

// KW 49 als Klasse B: Dienstag auf Dienstreise
async function klasseBWoche(request) {
  for (const [i, datum] of KW49.entries()) {
    expect((await request.post('/api/logbuch', { data: { datum, art: i === 1 ? 'entsendung' : 'buero' } })).ok()).toBeTruthy();
  }
}

test.describe('Betrieb ohne Beispieldaten', () => {
  test.use({ baseURL: BETRIEB });

  test('API /api/teilnehmer: Gäste 401, Kennzahlen und Wochenwertung beider Spieler', async ({ page, request, playwright }) => {
    expect((await request.get('/api/teilnehmer')).status()).toBe(401);

    const anna = await neuesKonto(page, { name: eindeutig('Anna Grid') });
    await perfekteWoche(page, KW49);
    const bert = await zweitesKonto(playwright, BETRIEB, { name: eindeutig('Bert Grid'), bundesland: 'BY' });
    await klasseBWoche(bert.request);
    // Bert beglaubigt Annas Woche (§ 14a), Anna kündigt die laufende Woche an (§ 15, heute ist Montag)
    expect((await bert.request.post('/api/logbuch/bestaetigen', { data: { benutzer: kurz(anna), montag: '2026-11-30' } })).ok()).toBeTruthy();
    expect((await page.request.post('/api/logbuch/ankuendigen', { data: { an: true } })).ok()).toBeTruthy();

    const d = await (await page.request.get('/api/teilnehmer')).json();
    expect(d.jahr).toBe(2026);
    expect(d.heute).toBe('2026-12-07');
    expect(d.aktuell).toBe('2026-12-07');
    expect(d.jahre).toEqual(expect.arrayContaining([2025, 2026]));
    const a = d.teilnehmer.find((t) => t.id === kurz(anna));
    const b = d.teilnehmer.find((t) => t.id === kurz(bert.konto));
    expect(a).toMatchObject({ name: anna.name, ich: true, kennzahlen: { perfekt: 1, klasseA: 1, wp: 100, serie: 1, besteSerie: 1, beglaubigt: 1 } });
    expect(b).toMatchObject({ name: bert.konto.name, ich: false, kennzahlen: { perfekt: 1, klasseA: 0, wp: 92, beglaubigt: 0 } });
    expect(a.kennzahlen.quote).toBeGreaterThan(b.kennzahlen.quote);
    expect(typeof a.titel).toBe('string');
    expect(typeof a.istMeister).toBe('boolean');
    expect(a).not.toHaveProperty('email');
    expect(a.wochen).toHaveLength(53);
    expect(a.wochen.find((w) => w.kw === 49)).toMatchObject({ montag: '2026-11-30', status: 'perfekt', klasse: 'A', wp: 100, angekuendigt: false, beglaubigt: bert.konto.name });
    expect(a.wochen.find((w) => w.kw === 50)).toMatchObject({ status: 'offen', angekuendigt: true });
    expect(b.wochen.find((w) => w.kw === 49)).toMatchObject({ status: 'perfekt', klasse: 'B', wp: 92, beglaubigt: null });
    expect(b.wochen.find((w) => w.kw === 49).tagesstatus).toEqual(['buero', 'entsendung', 'buero', 'buero', 'buero']);
    // sortiert nach Quote
    const quoten = d.teilnehmer.map((t) => t.kennzahlen.quote);
    expect(quoten).toEqual([...quoten].sort((x, y) => y - x));
    expect(d.teilnehmer.filter((t) => t.istMeister).length).toBeLessThanOrEqual(1);
    expect(Array.isArray(d.unvollstaendig)).toBe(true);

    // Vorjahr: dabei seit März 2025, aber ohne Perfekte Woche; ungültiges Jahr
    const vorjahr = await (await page.request.get('/api/teilnehmer?jahr=2025')).json();
    expect(vorjahr.teilnehmer.find((t) => t.id === kurz(anna)).kennzahlen).toMatchObject({ perfekt: 0, wp: 0, quote: 0 });
    expect((await page.request.get('/api/teilnehmer?jahr=abc')).status()).toBe(400);
  });

  test('API: fremder Kalender per Kurz-ID, unbekannt 404, Gäste 401, Personenliste', async ({ page, request, playwright }) => {
    const anna = await neuesKonto(page, { name: eindeutig('Anna Kalender') });
    const bert = await zweitesKonto(playwright, BETRIEB, { name: eindeutig('Bert Kalender'), bundesland: 'BY' });
    await perfekteWoche(bert, KW49);

    const r = await page.request.get(`/api/kalender?person=${kurz(bert.konto)}&jahr=2026`);
    expect(r.status()).toBe(200);
    const k = await r.json();
    expect(k).toMatchObject({ beispieldaten: false, jahr: 2026 });
    expect(k.feiertage['2026-01-06']).toBe('Heilige Drei Könige'); // Bayern
    const kw49 = k.wochen.find((w) => w.kw === 49);
    expect(kw49).toMatchObject({ status: 'perfekt', klasse: 'A', wp: 100 });
    expect(kw49.tagesstatus).toEqual(['buero', 'buero', 'buero', 'buero', 'buero']);

    expect((await page.request.get('/api/kalender?person=00000000&jahr=2026')).status()).toBe(404);
    expect((await request.get(`/api/kalender?person=${kurz(bert.konto)}&jahr=2026`)).status()).toBe(401);
    expect((await page.request.get(`/api/kalender?person=${kurz(bert.konto)}&jahr=1066`)).status()).toBe(400);

    const { personen } = await (await page.request.get('/api/personen')).json();
    const ids = personen.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining([kurz(anna), kurz(bert.konto)]));
    expect(personen.find((p) => p.id === kurz(bert.konto))).toEqual({ id: kurz(bert.konto), name: bert.konto.name, geschlecht: 'w', bundesland: 'BY', eintritt: '2025-03-01' });
    expect((await (await request.get('/api/personen')).json()).personen).toEqual([]);
  });

  test('Oberfläche Desktop: Grid mit beiden Spielern, KW 49 als Klasse A, Details per Klick', async ({ page, playwright, isMobile }) => {
    test.skip(isMobile, 'Grid nur auf breiten Bildschirmen');
    const anna = await neuesKonto(page, { name: eindeutig('Anna Oberfläche') });
    await perfekteWoche(page, KW49);
    const bert = await zweitesKonto(playwright, BETRIEB, { name: eindeutig('Bert Oberfläche') });
    await klasseBWoche(bert.request);

    await page.goto('/');
    await oeffneReiter(page, 'Teilnehmer');
    await expect(page).toHaveURL(/#teilnehmer$/);
    await expect(page.locator('main h2').first()).toHaveText('Teilnehmer 2026');
    const grid = page.getByRole('table', { name: 'Teilnehmer 2026' });
    await expect(grid).toBeVisible();
    await expect(page.locator('.tn-karten')).toBeHidden();

    const zeileA = grid.getByRole('row', { name: anna.name });
    const zeileB = grid.getByRole('row', { name: bert.konto.name });
    await expect(zeileA).toHaveClass(/ich/);
    await expect(zeileA.locator('[data-kw="49"]')).toHaveClass(/w-a/);
    await expect(zeileA.locator('[data-kw="49"]')).toHaveAttribute('title', `${anna.name} · KW 49 · Perfekte Woche · Klasse A · 100 WP`);
    await expect(zeileB.locator('[data-kw="49"]')).toHaveClass(/w-b/);
    await expect(zeileA.locator('[data-kw="48"]')).toHaveClass(/w-verfehlt/);
    await expect(zeileA.locator('[data-kw="50"]')).toHaveClass(/w-offen/);
    await expect(zeileA.locator('[data-kw="50"]')).toHaveClass(/aktuell/);
    await expect(zeileA.locator('.kz-wp')).toHaveText('100');
    await expect(zeileB.locator('.kz-wp')).toHaveText('92');
    await expect(zeileA.locator('.kz-perfekt')).toHaveText('1');
    await expect(zeileA.locator('.kz-klasseA')).toHaveText('1');
    await expect(zeileB.locator('.kz-klasseA')).toHaveText('0');

    // Anna steht vor Bert (höhere Quote)
    const namen = await grid.getByRole('row').evaluateAll((z) => z.map((e) => e.getAttribute('aria-label')));
    expect(namen.indexOf(anna.name)).toBeLessThan(namen.indexOf(bert.konto.name));

    await zeileA.locator('[data-kw="49"]').click();
    const akte = page.locator('.tn-grid-ansicht .wochenakte');
    await expect(akte).toContainText(`${anna.name} · KW 49`);
    await expect(akte).toContainText('30.11. – 04.12.');
    await expect(akte).toContainText('Perfekte Woche · Klasse A · 100 WP');
    await expect(akte.locator('.akte-tag.tag-buero')).toHaveCount(5);
    await akte.getByRole('button', { name: 'Schließen' }).click();
    await expect(akte).toHaveCount(0);

    // Seite selbst scrollt auf dem Desktop nicht seitlich
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('Jahresübersicht: Auswahl enthält den anderen Spieler und zeigt dessen Tage', async ({ page, playwright }) => {
    const anna = await neuesKonto(page, { name: eindeutig('Anna Auswahl') });
    const bert = await zweitesKonto(playwright, BETRIEB, { name: eindeutig('Bert Auswahl'), bundesland: 'BY', geschlecht: 'm' });
    await klasseBWoche(bert.request);

    await page.goto('/#uebersicht');
    const person = page.getByRole('combobox', { name: 'Person' });
    await expect(person).toHaveValue('selbst');
    await expect(person.locator('option').first()).toHaveText(`${anna.name} (Logbuch)`);
    await expect(person.locator('option', { hasText: bert.konto.name })).toHaveCount(1);
    await expect(person.locator('option', { hasText: anna.name })).toHaveCount(1); // nicht doppelt
    await expect(person.locator('option', { hasText: '(Beispiel)' })).toHaveCount(0);

    await person.selectOption(kurz(bert.konto));
    await expect(page.locator('.stammdaten')).toContainText('Bayern');
    await expect(page.locator('.stammdaten')).toContainText('männlich');
    await expect(page.locator('.zelle[title^="KW 49 · Mo 30.11."]')).toHaveClass(/tag-buero/);
    await expect(page.locator('.zelle[title^="KW 49 · Di 01.12."]')).toHaveClass(/tag-entsendung/);
    await expect(page.locator('.wochen-rahmen')).toHaveCount(1);
    await expect(page.locator('.zaehler').filter({ hasText: 'Perfekte Wochen' }).locator('span')).toHaveText('1');

    // Jahres-Auswahl: dabei seit März 2025
    const jahr = page.getByRole('combobox', { name: 'Jahr' });
    await expect(jahr).toHaveValue('2026');
    await jahr.selectOption('2025');
    await expect(page.locator('main h2').first()).toHaveText('Jahresübersicht 2025');
    await expect(page.locator('.zelle[title^="KW 49 · Mo 01.12."]')).toHaveClass(/tag-homeoffice/);
    await expect(page.locator('.zelle[title^="KW 2 · Mo 06.01."]')).toHaveClass(/tag-frei/); // vor dem Eintritt
    await expect(page.locator('.wochen-rahmen')).toHaveCount(0);
    // Personenwechsel springt zurück ins laufende Jahr
    await person.selectOption('selbst');
    await expect(page.locator('main h2').first()).toHaveText('Jahresübersicht 2026');
  });

  test('mobil: auf der Teilnehmer-Seite scrollt nichts seitlich', async ({ page, playwright, isMobile }) => {
    test.skip(!isMobile, 'nur auf dem Handy');
    const anna = await neuesKonto(page, { name: eindeutig('Anna Mobil mit einem ziemlich langen Namen') });
    await perfekteWoche(page, KW49);
    expect((await page.request.post('/api/logbuch/ankuendigen', { data: { an: true } })).ok()).toBeTruthy();
    const bert = await zweitesKonto(playwright, BETRIEB, { name: eindeutig('Bert Mobil') });
    await klasseBWoche(bert.request);
    expect((await bert.request.post('/api/logbuch/bestaetigen', { data: { benutzer: kurz(anna), montag: '2026-11-30' } })).ok()).toBeTruthy();

    await page.goto('/#teilnehmer');
    const karten = page.getByRole('list', { name: 'Teilnehmer 2026' });
    await expect(karten).toBeVisible();
    await expect(page.locator('.tn-grid-ansicht')).toBeHidden();
    const karte = karten.getByRole('listitem', { name: anna.name });
    await expect(karte.locator('[data-kw="49"]')).toHaveClass(/w-a/);
    await expect(karte.locator('[data-kw="49"] .tn-siegel')).toHaveCount(1);
    await expect(karte.locator('[data-kw="50"] .tn-angekuendigt')).toHaveCount(1);
    await expect(karten.getByRole('listitem', { name: bert.konto.name }).locator('[data-kw="49"]')).toHaveClass(/w-b/);
    await expect(karte.locator('.tn-q')).toHaveText(['Q1', 'Q2', 'Q3', 'Q4']);

    // Details der Woche öffnen sich in der Karte
    await karte.locator('[data-kw="49"]').click();
    await expect(karte.locator('.wochenakte')).toContainText('Perfekte Woche · Klasse A · 100 WP');
    await expect(karte.locator('.wochenakte')).toContainText(`Beglaubigt durch ${bert.konto.name}`);

    const befund = await page.evaluate(() => {
      const scrollend = [...document.querySelectorAll('main, main *')].filter((e) => {
        const o = getComputedStyle(e).overflowX;
        return (o === 'auto' || o === 'scroll') && e.scrollWidth > e.clientWidth + 1;
      }).map((e) => e.className);
      const ueberstehend = [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className);
      return { seite: document.documentElement.scrollWidth > window.innerWidth, scrollend, ueberstehend };
    });
    expect(befund).toEqual({ seite: false, scrollend: [], ueberstehend: [] });
  });
});

test.describe('mit Beispieldaten', () => {
  test('Gäste: API 401, Seite zeigt nur einen Hinweis', async ({ page, request }) => {
    expect((await request.get('/api/teilnehmer')).status()).toBe(401);
    await page.goto('/#teilnehmer');
    await expect(page.locator('main h2').first()).toHaveText('Teilnehmer');
    await expect(page.getByText('Die Übersicht aller Teilnehmer gibt es nach der Anmeldung.')).toBeVisible();
  });

  test('Angemeldet: Auswahl der Jahresübersicht mit eigenem Jahr, anderen Spielern und Beispielen', async ({ page, playwright, baseURL }) => {
    const anna = await neuesKonto(page, { name: eindeutig('Anna Beispiel') });
    const bert = await zweitesKonto(playwright, baseURL, { name: eindeutig('Bert Beispiel') });
    const { personen } = await (await page.request.get('/api/personen')).json();
    expect(personen.map((p) => p.id)).toEqual(expect.arrayContaining([kurz(anna), kurz(bert.konto), 'ich', 'kollege', 'reisende']));
    expect(personen.slice(-3).map((p) => p.id)).toEqual(['ich', 'kollege', 'reisende']);

    await page.goto('/#uebersicht');
    const person = page.getByRole('combobox', { name: 'Person' });
    await expect(person).toHaveValue('selbst');
    await expect(person.locator('option', { hasText: bert.konto.name })).toHaveCount(1);
    await person.selectOption(kurz(bert.konto));
    await expect(page.getByText(/^Beispieldaten/)).toHaveCount(0);
    await expect(page.locator('.zelle[title^="KW 49 · Mo 30.11."]')).toHaveClass(/tag-homeoffice/);
    await person.selectOption('kollege');
    await expect(page.getByText(/^Beispieldaten/)).toBeVisible();
  });
});

// GitHub-Anmeldung über die Attrappe, ohne Browser: das neue Konto hat keine Stammdaten
async function githubKontoOhneStammdaten(playwright, baseURL, name) {
  const request = await playwright.request.newContext({ baseURL });
  const start = await request.get('/api/konto/github', { maxRedirects: 0 });
  const ziel = new URL(start.headers().location);
  const n = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const erlauben = new URL('/login/oauth/erlauben', ziel.origin);
  erlauben.search = new URLSearchParams({
    redirect_uri: ziel.searchParams.get('redirect_uri'), state: ziel.searchParams.get('state'), scope: ziel.searchParams.get('scope'),
    id: n, login: `octo-${n}`, name, email: `octo-${n}@beispiel.de`, verified: 'on', aktion: 'ok',
  });
  const zurueck = await request.get(erlauben.toString(), { maxRedirects: 0 });
  await request.get(zurueck.headers().location, { maxRedirects: 0 });
  const konto = await (await request.get('/api/konto')).json();
  expect(konto.stammdatenFehlen).toBe(true);
  return request;
}

test('Konto ohne Stammdaten: unter „Stammdaten fehlen“ aufgeführt, nach dem Ergänzen sofort in den Profilen', async ({ page, playwright, baseURL, isMobile }) => {
  const name = eindeutig('Gita Github');
  const gita = await githubKontoOhneStammdaten(playwright, baseURL, name);
  await neuesKonto(page, { name: eindeutig('Anna Prüferin') });

  let d = await (await page.request.get('/api/teilnehmer')).json();
  expect(d.unvollstaendig).toContainEqual({ name, ich: false });
  expect(d.teilnehmer.some((t) => t.name === name)).toBe(false);
  expect((await (await page.request.get('/api/profile')).json()).profile.some((p) => p.name === name)).toBe(false);
  // Gita selbst sieht sich in der Liste markiert
  expect((await (await gita.get('/api/teilnehmer')).json()).unvollstaendig).toContainEqual({ name, ich: true });

  await page.goto('/#teilnehmer');
  const liste = page.getByRole('region', { name: 'Stammdaten fehlen' });
  await expect(liste).toContainText(name);
  if (!isMobile) await expect(page.getByRole('table').getByRole('row', { name })).toHaveCount(0);
  await oeffneReiter(page, 'Erfolge');
  await expect(page.getByRole('combobox', { name: 'Mitglied' }).locator('option', { hasText: name })).toHaveCount(0);

  // Stammdaten ergänzen: ab sofort ein Spieler
  expect((await gita.put('/api/konto/stammdaten', { data: { name, geschlecht: 'w', bundesland: 'HE', eintritt: '2026-01-01' } })).ok()).toBeTruthy();
  expect((await (await page.request.get('/api/profile')).json()).profile.some((p) => p.name === name)).toBe(true);
  d = await (await page.request.get('/api/teilnehmer')).json();
  expect(d.unvollstaendig.some((u) => u.name === name)).toBe(false);
  expect(d.teilnehmer.some((t) => t.name === name)).toBe(true);

  // Die App holt die Profile beim Reiterwechsel neu
  await oeffneReiter(page, 'Abzeichen');
  await expect(page.getByRole('combobox', { name: 'Mitglied' }).locator('option', { hasText: name })).toHaveCount(1);
  await oeffneReiter(page, 'Teilnehmer');
  await expect(page.getByRole('region', { name: 'Stammdaten fehlen' }).getByText(name)).toHaveCount(0);
});
