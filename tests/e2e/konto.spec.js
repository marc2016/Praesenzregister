// Konto-Oberfläche: Registrierung, An-/Abmeldung, Fehlermeldungen, Passkeys.
import { test, expect, stammdaten, oeffneReiter } from './hilfen.js';

async function registriere(page, d = stammdaten()) {
  await page.goto('/#konto');
  await page.locator('.umschalter').getByRole('button', { name: 'Registrieren' }).click();
  const form = page.locator('form.kontoform');
  await form.getByLabel('E-Mail').fill(d.email);
  await form.getByLabel(/Passwort/).fill(d.passwort);
  await form.getByLabel('Name').fill(d.name);
  await form.getByLabel('Geschlecht').selectOption(d.geschlecht);
  await form.getByLabel('Bundesland').selectOption(d.bundesland);
  await form.getByLabel('Eintritt ins Unternehmen').fill(d.eintritt);
  await form.getByRole('button', { name: 'Registrieren' }).click();
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  return d;
}

async function meldeAn(page, email, passwort) {
  const form = page.locator('form.kontoform');
  await form.getByLabel('E-Mail').fill(email);
  await form.getByLabel('Passwort').fill(passwort);
  await form.getByRole('button', { name: 'Anmelden' }).click();
}

test('Registrierung zeigt Konto mit Stammdaten, Sitzung überlebt Neuladen', async ({ page }) => {
  const d = await registriere(page, stammdaten({ name: 'zora Beispiel', geschlecht: 'd', bundesland: 'SN', eintritt: '2024-02-29' }));
  await expect(page.locator('.meldung.ok')).toContainText('Willkommen im Präsenzregister');
  await expect(page.locator('.konto-avatar')).toHaveText('Z');
  await expect(page.locator('.kontokarte')).toContainText(d.email);
  await expect(page.locator('.kontokarte .stammdaten')).toHaveText('Stammdaten § 2a · divers · Sachsen · Eintritt 29.02.2024');
  await expect(page.getByText('Noch kein Passkey hinterlegt.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  // Zwischen Reitern wechseln behält die Anmeldung
  await oeffneReiter(page, 'Erfolge');
  await oeffneReiter(page, 'Konto');
  await expect(page.locator('.kontokarte')).toContainText(d.email);
});

test('Abmelden und mit Passwort wieder anmelden', async ({ page }) => {
  const d = await registriere(page);
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page.locator('.umschalter')).toBeVisible();
  expect((await page.context().cookies()).find((c) => c.name === 'pr_sitzung')).toBeUndefined();

  await meldeAn(page, d.email, d.passwort);
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
});

test('falsches Passwort zeigt Fehlermeldung', async ({ page }) => {
  const d = await registriere(page);
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await meldeAn(page, d.email, 'voellig-falsch');
  await expect(page.locator('.meldung.fehler')).toHaveText('E-Mail oder Passwort ist falsch.');
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toHaveCount(0);
});

test('bereits registrierte E-Mail zeigt Fehlermeldung', async ({ page, request }) => {
  const d = stammdaten();
  await request.post('/api/konto/registrieren', { data: d });
  await page.goto('/#konto');
  await page.locator('.umschalter').getByRole('button', { name: 'Registrieren' }).click();
  const form = page.locator('form.kontoform');
  await form.getByLabel('E-Mail').fill(d.email);
  await form.getByLabel(/Passwort/).fill(d.passwort);
  await form.getByLabel('Name').fill('Doppelt');
  await form.getByLabel('Geschlecht').selectOption('m');
  await form.getByLabel('Bundesland').selectOption('HH');
  await form.getByLabel('Eintritt ins Unternehmen').fill('2020-01-01');
  await form.getByRole('button', { name: 'Registrieren' }).click();
  await expect(page.locator('.meldung.fehler')).toHaveText('Diese E-Mail-Adresse ist bereits registriert.');
});

test('Formular prüft Pflichtfelder und Passwortlänge im Browser', async ({ page }) => {
  await page.goto('/#konto');
  await page.locator('.umschalter').getByRole('button', { name: 'Registrieren' }).click();
  const form = page.locator('form.kontoform');
  await form.getByLabel(/Passwort/).fill('kurz');
  expect(await form.getByLabel(/Passwort/).evaluate((el) => el.validity.tooShort)).toBe(true);
  expect(await form.evaluate((f) => f.checkValidity())).toBe(false);
  await expect(form.getByLabel('Bundesland').locator('option')).toHaveCount(17);
  await expect(form.getByLabel('Geschlecht').locator('option')).toHaveText(['Bitte wählen', 'männlich', 'weiblich', 'divers']);
});

test('Umschalter wechselt zwischen Anmelden und Registrieren und leert Meldungen', async ({ page }) => {
  await page.goto('/#konto');
  await meldeAn(page, 'niemand@beispiel.de', 'irgendwas-123');
  await expect(page.locator('.meldung.fehler')).toBeVisible();
  await page.locator('.umschalter').getByRole('button', { name: 'Registrieren' }).click();
  await expect(page.locator('.meldung')).toHaveCount(0);
  await expect(page.locator('.umschalter button.aktiv')).toHaveText('Registrieren');
  await expect(page.getByLabel('Name')).toBeVisible();
});

test('ohne Server erscheint der Hinweis „Nur mit Server“', async ({ page }) => {
  await page.route('**/api/konto', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await page.goto('/#konto');
  await expect(page.locator('.stempel')).toHaveText('Nur mit Server');
});

test.describe('Passkeys', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Virtueller Authenticator nur über Chromium-CDP');

  async function virtuellerAuthenticator(page) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    return { cdp, authenticatorId };
  }

  test('Passkey hinzufügen, damit ohne Passwort anmelden, entfernen', async ({ page }) => {
    const { cdp, authenticatorId } = await virtuellerAuthenticator(page);
    const d = await registriere(page);

    await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
    await expect(page.locator('.meldung.ok')).toHaveText('Passkey hinterlegt. Ab jetzt geht die Anmeldung ohne Passwort.');
    await expect(page.locator('.passkey-liste li')).toHaveCount(1);
    const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
    expect(credentials).toHaveLength(1);
    expect(credentials[0].rpId).toBe('localhost');

    // Derselbe Authenticator darf nicht doppelt registriert werden (excludeCredentials)
    await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
    await expect(page.locator('.meldung.fehler')).toBeVisible();
    await expect(page.locator('.passkey-liste li')).toHaveCount(1);

    await page.getByRole('button', { name: 'Abmelden' }).click();
    await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
    await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
    await expect(page.locator('.kontokarte')).toContainText(d.email);

    // Zweite Anmeldung: Signaturzähler steigt, wird akzeptiert
    await page.getByRole('button', { name: 'Abmelden' }).click();
    await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
    await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();

    await page.locator('.passkey-liste li').getByRole('button', { name: 'Entfernen' }).click();
    await expect(page.locator('.meldung.ok')).toHaveText('Passkey entfernt.');
    await expect(page.locator('.passkey-liste li')).toHaveCount(0);

    // Nach dem Entfernen ist der Passkey keinem Konto mehr zugeordnet
    await page.getByRole('button', { name: 'Abmelden' }).click();
    await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
    await expect(page.locator('.meldung.fehler')).toHaveText('Dieser Passkey ist keinem Konto zugeordnet.');
  });

  test('abgebrochene Passkey-Anmeldung zeigt „Vorgang abgebrochen.“', async ({ page }) => {
    const { cdp, authenticatorId } = await virtuellerAuthenticator(page);
    await cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: false });
    await page.goto('/#konto');
    // Kein Passkey vorhanden: der Browser bricht mit NotAllowedError ab
    await page.evaluate(() => {
      const orig = navigator.credentials.get.bind(navigator.credentials);
      navigator.credentials.get = (o) => orig({ ...o, publicKey: { ...o.publicKey, timeout: 1000 } });
    });
    await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
    await expect(page.locator('.meldung.fehler')).toHaveText('Vorgang abgebrochen.', { timeout: 10_000 });
  });
});

test('Passwort im Konto ändern', async ({ page }) => {
  const d = await registriere(page);
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  const form = page.getByRole('form', { name: 'Passwort ändern' });
  await form.getByLabel('Bisheriges Passwort').fill('voellig-falsch');
  await form.getByLabel(/Neues Passwort/).fill('ganz-neues-passwort');
  await form.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.locator('.meldung.fehler')).toHaveText('Das bisherige Passwort ist falsch.');
  await form.getByLabel('Bisheriges Passwort').fill(d.passwort);
  await form.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.locator('.meldung.ok')).toContainText('Passwort gespeichert');
  await expect(form).toHaveCount(0);

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await meldeAn(page, d.email, 'ganz-neues-passwort');
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
});
