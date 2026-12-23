// „Passwort vergessen?“: Link per E-Mail (SMTP-Attrappe), neues Passwort, Schutz vor Missbrauch.
import { test, expect, stammdaten, neuesKonto, eindeutigeEmail } from './hilfen.js';

const PORT = Number(process.env.TEST_PORT) || 3100;
const MAILS = `http://localhost:${PORT + 4}/mails`;
const OHNE_EMAIL = `http://localhost:${PORT + 2}`; // Server ohne SMTP

const mailsAn = async (email) => (await fetch(`${MAILS}?an=${encodeURIComponent(email)}`)).json();
// Wartet auf die n-te E-Mail und liefert den Link daraus
async function linkAus(email, n = 1) {
  await expect.poll(async () => (await mailsAn(email)).length).toBe(n);
  return (await mailsAn(email)).at(-1).text.match(/http\S+/)[0];
}
const tokenAus = (link) => link.split('#passwort=')[1];
const anfordern = (request, email, optionen = {}) => request.post('/api/konto/passwort-vergessen', { data: { email }, ...optionen });
const setzen = (request, token, passwort) => request.post('/api/konto/passwort-neu', { data: { token, passwort } });

test('Durchlauf: Link anfordern, neues Passwort setzen, angemeldet', async ({ page, request, baseURL }) => {
  const d = stammdaten();
  await request.post('/api/konto/registrieren', { data: d });
  await page.goto('/#konto');
  await page.getByRole('button', { name: 'Passwort vergessen?' }).click();
  await page.getByLabel('E-Mail').fill(d.email);
  await page.getByRole('button', { name: 'Link anfordern' }).click();
  await expect(page.locator('.meldung.ok')).toContainText('ist ein Link unterwegs');

  const link = await linkAus(d.email);
  expect(link.startsWith(`${baseURL}/#passwort=`)).toBe(true);
  await page.goto(link); // gleicher Tab: nur der Teil hinter # ändert sich
  await expect(page.getByRole('heading', { name: 'Neues Passwort festlegen' })).toBeVisible();
  await expect(page).toHaveURL(/\/#konto$/);
  await page.getByLabel(/Neues Passwort/).fill('ganz-neues-passwort');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  await expect(page.locator('.meldung.ok')).toContainText('Neues Passwort gespeichert');

  // Die alte Sitzung und das alte Passwort gelten nicht mehr, das neue schon
  expect((await request.get('/api/konto')).status()).toBe(401);
  expect((await request.post('/api/konto/anmelden', { data: { email: d.email, passwort: d.passwort } })).status()).toBe(401);
  expect((await request.post('/api/konto/anmelden', { data: { email: d.email, passwort: 'ganz-neues-passwort' } })).status()).toBe(200);
});

test('benutzter Link: Fehlermeldung und neuen Link anfordern', async ({ page, request }) => {
  const d = stammdaten();
  await request.post('/api/konto/registrieren', { data: d });
  await anfordern(request, d.email);
  const link = await linkAus(d.email);
  expect((await setzen(request, tokenAus(link), 'ganz-neues-passwort')).status()).toBe(200);
  await page.goto(link); // frisch geöffnet
  await page.getByLabel(/Neues Passwort/).fill('noch-ein-passwort');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.locator('.meldung.fehler')).toContainText('abgelaufen oder wurde schon benutzt');
  await page.getByRole('button', { name: 'Neuen Link anfordern' }).click();
  await expect(page.getByRole('button', { name: 'Link anfordern' })).toBeVisible();
});

test('Server ohne E-Mail-Versand verweist auf die Verwaltung', async ({ page }) => {
  await page.goto(`${OHNE_EMAIL}/`);
  await expect(page.getByText('Passwort vergessen? Die Verwaltung kann es zurücksetzen.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Passwort vergessen?' })).toHaveCount(0);
  expect((await page.request.post(`${OHNE_EMAIL}/api/konto/passwort-vergessen`, { data: { email: 'a@b.de' } })).status()).toBe(404);
});

test.describe('API', () => {
  test.skip(({ isMobile }) => isMobile, 'API-Tests nur einmal (Desktop)');

  test('Antwort verrät nicht, ob es das Konto gibt', async ({ request }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    const fremd = eindeutigeEmail('niemand');
    const [a, b] = [await anfordern(request, d.email.toUpperCase()), await anfordern(request, fremd)];
    expect([a.status(), await a.json()]).toEqual([b.status(), await b.json()]);
    await linkAus(d.email);
    expect(await mailsAn(fremd)).toHaveLength(0);
  });

  test('Link zeigt immer auf ORIGIN, auch bei gefälschtem Host', async ({ request, baseURL }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    await anfordern(request, d.email, { headers: { 'X-Forwarded-Host': 'boese.example', 'X-Forwarded-Proto': 'https' } });
    expect(await linkAus(d.email)).toContain(`${baseURL}/#passwort=`);
  });

  test('ein neuer Link ersetzt den alten, höchstens drei je Stunde', async ({ request }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    await anfordern(request, d.email);
    const erster = tokenAus(await linkAus(d.email, 1));
    await anfordern(request, d.email);
    const zweiter = tokenAus(await linkAus(d.email, 2));
    expect((await setzen(request, erster, 'ganz-neues-passwort')).status()).toBe(400);
    expect((await setzen(request, zweiter, 'zu-kurz')).status()).toBe(400); // Link bleibt dabei gültig
    await anfordern(request, d.email);
    const dritter = tokenAus(await linkAus(d.email, 3));
    expect((await anfordern(request, d.email)).status()).toBe(200);
    // Ein danach verschicktes anderes Konto zeigt, dass die vierte Anfrage abgearbeitet ist
    const e = stammdaten();
    await request.post('/api/konto/registrieren', { data: e });
    await anfordern(request, e.email);
    await linkAus(e.email);
    expect(await mailsAn(d.email)).toHaveLength(3);
    expect((await setzen(request, dritter, 'ganz-neues-passwort')).status()).toBe(200);
    for (const token of [dritter, '', undefined, 'erfunden']) expect((await setzen(request, token, 'ganz-neues-passwort')).status()).toBe(400);
  });

  test('Zurücksetzen durch einen Admin macht offene Links ungültig', async ({ page, browser, baseURL }) => {
    const n = await neuesKonto(page);
    await anfordern(page.request, n.email);
    const token = tokenAus(await linkAus(n.email));
    const admin = await browser.newPage({ baseURL });
    const d = stammdaten({ email: 'admin@beispiel.de', passwort: 'admin-passwort-123', name: 'Amtsleitung', eintritt: '2020-01-01' });
    if ((await admin.request.post('/api/konto/registrieren', { data: d })).status() === 409) await admin.request.post('/api/konto/anmelden', { data: d });
    expect((await admin.request.post('/api/admin/passwort', { data: { benutzer: n.id } })).ok()).toBeTruthy();
    expect((await setzen(page.request, token, 'ganz-neues-passwort')).status()).toBe(400);
    await admin.close();
  });
});
