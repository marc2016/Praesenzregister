// Anmeldung mit GitHub (OAuth) gegen die GitHub-Attrappe aus github-attrappe.js.
import { test, expect, stammdaten } from './hilfen.js';

let naechsteId = 0;
const ghKonto = (ueber = {}) => {
  const n = `${Date.now()}${naechsteId++}${Math.floor(Math.random() * 1e6)}`;
  return { id: n, login: `octo-${n}`, name: 'Octo Katze', email: `octo-${n}@beispiel.de`, ...ueber };
};

async function beiGithubErlauben(page, gh, { bestaetigt = true, abbrechen = false } = {}) {
  await expect(page.getByRole('heading', { name: 'Bei GitHub anmelden' })).toBeVisible();
  await page.getByLabel('ID').fill(String(gh.id));
  await page.getByLabel('Login').fill(gh.login);
  await page.getByLabel('Name').fill(gh.name ?? '');
  await page.getByLabel('E-Mail').fill(gh.email ?? '');
  if (!bestaetigt) await page.getByLabel('bestätigt').uncheck();
  await page.getByRole('button', { name: abbrechen ? 'Cancel' : 'Authorize' }).click();
}

const githubKnopf = (page) => page.getByRole('link', { name: /Mit GitHub (anmelden|registrieren)/ });

test('neues Konto per GitHub, Stammdaten ergänzen, erneut anmelden', async ({ page }) => {
  const gh = ghKonto();
  await page.goto('/#konto');
  await githubKnopf(page).click();
  await beiGithubErlauben(page, gh);

  await expect(page).toHaveURL(/\/#konto$/); // Parameter sind aus der Adresse entfernt
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  await expect(page.locator('.kontokarte')).toContainText('Octo Katze');
  await expect(page.locator('.kontokarte')).toContainText(gh.email);
  await expect(page.locator('.github-verknuepft')).toContainText(`@${gh.login}`);

  const form = page.getByRole('form', { name: 'Stammdaten ergänzen' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Name')).toHaveValue('Octo Katze');
  await form.getByLabel('Geschlecht').selectOption('w');
  await form.getByLabel('Bundesland').selectOption('HE');
  await form.getByLabel('Eintritt ins Unternehmen').fill('2023-05-02');
  await form.getByRole('button', { name: 'Stammdaten speichern' }).click();
  await expect(page.locator('.meldung.ok')).toContainText('Stammdaten gespeichert');
  await expect(form).toHaveCount(0);
  await expect(page.locator('.kontokarte .stammdaten')).toHaveText('Stammdaten § 2a · weiblich · Hessen · Eintritt 02.05.2023');

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await githubKnopf(page).click();
  await beiGithubErlauben(page, { ...gh, login: `${gh.login}-neu` });
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  // Gleiche GitHub-ID: dasselbe Konto, Login-Name aktualisiert, keine Stammdaten-Abfrage mehr
  await expect(page.locator('.github-verknuepft')).toContainText(`@${gh.login}-neu`);
  await expect(page.getByRole('form', { name: 'Stammdaten ergänzen' })).toHaveCount(0);
});

test('GitHub-Konto ohne Passwort: Passwort-Anmeldung schlägt fehl', async ({ page, request }) => {
  const gh = ghKonto();
  await page.goto('/#konto');
  await githubKnopf(page).click();
  await beiGithubErlauben(page, gh);
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  const r = await request.post('/api/konto/anmelden', { data: { email: gh.email, passwort: 'irgendwas-langes' } });
  expect(r.status()).toBe(401);
  expect((await (await page.request.get('/api/konto')).json()).hatPasswort).toBe(false);

  // Im Konto ein Passwort festlegen, danach klappt es
  await page.getByRole('button', { name: 'Passwort festlegen' }).click();
  await page.getByLabel(/Neues Passwort/).fill('ganz-neues-passwort');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.getByRole('button', { name: 'Passwort ändern' })).toBeVisible();
  expect((await request.post('/api/konto/anmelden', { data: { email: gh.email, passwort: 'ganz-neues-passwort' } })).status()).toBe(200);
});

test('bestehendes Konto mit gleicher bestätigter E-Mail wird verknüpft', async ({ page, request }) => {
  const d = stammdaten();
  await request.post('/api/konto/registrieren', { data: d });
  await page.goto('/#konto');
  await githubKnopf(page).click();
  await beiGithubErlauben(page, ghKonto({ email: d.email.toUpperCase() }));
  await expect(page.locator('.kontokarte')).toContainText(d.name);
  await expect(page.locator('.kontokarte .stammdaten')).toContainText('Nordrhein-Westfalen');
  await expect(page.getByRole('form', { name: 'Stammdaten ergänzen' })).toHaveCount(0);
  // Passwort-Anmeldung funktioniert weiterhin
  const an = await request.post('/api/konto/anmelden', { data: { email: d.email, passwort: d.passwort } });
  expect(an.status()).toBe(200);
});

test('angemeldet: GitHub im Konto verknüpfen, danach Anmeldung per GitHub', async ({ page }) => {
  const d = stammdaten();
  await page.request.post('/api/konto/registrieren', { data: d });
  await page.goto('/#konto');
  const gh = ghKonto({ email: 'ganz-andere@beispiel.de' });
  await page.getByRole('link', { name: 'Mit GitHub verknüpfen' }).click();
  await beiGithubErlauben(page, gh);
  await expect(page.locator('.github-verknuepft')).toContainText(`@${gh.login}`);
  await expect(page.locator('.kontokarte')).toContainText(d.email);

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await githubKnopf(page).click();
  await beiGithubErlauben(page, gh);
  await expect(page.locator('.kontokarte')).toContainText(d.email);
});

test('GitHub-Konto, das schon woanders verknüpft ist, wird nicht übernommen', async ({ page, browser, baseURL }) => {
  const gh = ghKonto();
  const andere = await browser.newPage({ baseURL });
  await andere.goto('/#konto');
  await githubKnopf(andere).click();
  await beiGithubErlauben(andere, gh);
  await expect(andere.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  await andere.close();

  await page.request.post('/api/konto/registrieren', { data: stammdaten() });
  await page.goto('/#konto');
  await page.getByRole('link', { name: 'Mit GitHub verknüpfen' }).click();
  await beiGithubErlauben(page, gh);
  await expect(page.locator('.meldung.fehler')).toHaveText('Dieses GitHub-Konto ist bereits mit einem anderen Konto verknüpft.');
});

test('Abbruch bei GitHub zeigt Meldung', async ({ page }) => {
  await page.goto('/#konto');
  await githubKnopf(page).click();
  await beiGithubErlauben(page, ghKonto(), { abbrechen: true });
  await expect(page.locator('.meldung.fehler')).toHaveText('Anmeldung bei GitHub abgebrochen.');
  await expect(page.locator('.umschalter')).toBeVisible();
  await expect(page).toHaveURL(/\/#konto$/);
});

test('ohne bestätigte E-Mail kein neues Konto', async ({ page }) => {
  await page.goto('/#konto');
  await githubKnopf(page).click();
  await beiGithubErlauben(page, ghKonto(), { bestaetigt: false });
  await expect(page.locator('.meldung.fehler')).toHaveText('Bei GitHub ist keine bestätigte E-Mail-Adresse hinterlegt.');
});

test('Registrieren-Modus zeigt „Mit GitHub registrieren“', async ({ page }) => {
  await page.goto('/#konto');
  await page.locator('.umschalter').getByRole('button', { name: 'Registrieren' }).click();
  await expect(page.getByRole('link', { name: 'Mit GitHub registrieren' })).toHaveAttribute('href', '/api/konto/github');
});

test.describe('GitHub-API ohne Browser', () => {
  test('Start leitet mit state-Cookie zu GitHub weiter', async ({ request, baseURL }) => {
    const r = await request.get('/api/konto/github', { maxRedirects: 0 });
    expect(r.status()).toBe(302);
    const ziel = new URL(r.headers().location);
    expect(ziel.pathname).toBe('/login/oauth/authorize');
    expect(ziel.searchParams.get('client_id')).toBe('test-client');
    expect(ziel.searchParams.get('redirect_uri')).toBe(`${baseURL}/api/konto/github/callback`);
    expect(ziel.searchParams.get('scope')).toBe('read:user user:email');
    const state = ziel.searchParams.get('state');
    expect(r.headers()['set-cookie']).toContain(`pr_github=${state}; HttpOnly; SameSite=Lax; Path=/api/konto/github; Max-Age=600`);
    expect((await (await request.get('/api/konto/anbieter')).json())).toMatchObject({ github: true });
  });

  test('Rückkehr ohne passenden state wird abgewiesen (CSRF)', async ({ playwright, baseURL }) => {
    const ctx = await playwright.request.newContext({ baseURL });
    const code = Buffer.from(JSON.stringify({ id: 1, login: 'x', email: 'x@beispiel.de', verified: true })).toString('base64url');
    for (const pfad of [`/api/konto/github/callback?code=${code}&state=erfunden`, `/api/konto/github/callback?code=${code}`]) {
      const r = await ctx.get(pfad, { maxRedirects: 0 });
      expect(r.status()).toBe(302);
      expect(decodeURIComponent(r.headers().location)).toContain('Sicherheitsprüfung fehlgeschlagen');
      expect(r.headers()['set-cookie']).not.toContain('pr_sitzung=');
    }
    expect((await ctx.get('/api/konto')).status()).toBe(401);
    await ctx.dispose();
  });

  test('ungültiger Code führt zu Fehlermeldung, nicht zur Anmeldung', async ({ playwright, baseURL }) => {
    const ctx = await playwright.request.newContext({ baseURL });
    const start = await ctx.get('/api/konto/github', { maxRedirects: 0 });
    const state = new URL(start.headers().location).searchParams.get('state');
    const r = await ctx.get(`/api/konto/github/callback?code=kaputt&state=${state}`, { maxRedirects: 0 });
    expect(decodeURIComponent(r.headers().location)).toContain('GitHub hat die Anmeldung nicht bestätigt.');
    expect((await ctx.get('/api/konto')).status()).toBe(401);
    await ctx.dispose();
  });
});
