// Konto-API: Registrierung, Anmeldung, Sitzungen, Stammdaten, Schutzmechanismen.
import { test, expect } from '@playwright/test';
import { stammdaten, eindeutigeEmail } from './hilfen.js';

const sitzungAus = (r) => (r.headers()['set-cookie'] || '').match(/pr_sitzung=([^;]*)/)?.[1];

test.describe('Registrierung', () => {
  test('legt ein Konto an und setzt ein sicheres Sitzungs-Cookie', async ({ request }) => {
    const d = stammdaten({ email: `  ${eindeutigeEmail().toUpperCase()}  ` });
    const r = await request.post('/api/konto/registrieren', { data: d });
    expect(r.status()).toBe(200);
    const cookie = r.headers()['set-cookie'];
    expect(cookie).toMatch(/pr_sitzung=[^;]+; HttpOnly; SameSite=Lax; Path=\/; Max-Age=2592000/);
    expect(cookie).not.toContain('Secure');
    expect(r.headers()['cache-control']).toBe('no-store');
    const k = await r.json();
    expect(k.email).toBe(d.email.trim().toLowerCase());
    expect(k).not.toHaveProperty('passwort');
    expect(k.passkeys).toEqual([]);

    const ich = await request.get('/api/konto');
    expect(ich.status()).toBe(200);
    expect((await ich.json()).id).toBe(k.id);
  });

  test('Secure-Cookie hinter HTTPS-Proxy', async ({ request }) => {
    const r = await request.post('/api/konto/registrieren', { data: stammdaten(), headers: { 'X-Forwarded-Proto': 'https' } });
    expect(r.headers()['set-cookie']).toContain('; Secure');
  });

  const ungueltig = [
    ['E-Mail', { email: 'keine-mail' }, 'E-Mail'],
    ['Name zu kurz', { name: 'A' }, 'Namen'],
    ['Name zu lang', { name: 'x'.repeat(61) }, 'Namen'],
    ['Geschlecht', { geschlecht: 'x' }, 'Geschlecht'],
    ['Bundesland', { bundesland: 'XX' }, 'Bundesland'],
    ['Eintritt', { eintritt: '1.1.2025' }, 'Eintritt'],
    ['Passwort zu kurz', { passwort: 'kurz12345' }, 'Passwort'],
  ];
  for (const [fall, ueber, text] of ungueltig) {
    test(`lehnt ungültige Daten ab: ${fall}`, async ({ request }) => {
      const r = await request.post('/api/konto/registrieren', { data: stammdaten(ueber) });
      expect(r.status()).toBe(400);
      expect((await r.json()).fehler).toContain(text);
    });
  }

  test('doppelte E-Mail wird mit 409 abgelehnt (auch in anderer Schreibweise)', async ({ request }) => {
    const d = stammdaten();
    expect((await request.post('/api/konto/registrieren', { data: d })).status()).toBe(200);
    const r = await request.post('/api/konto/registrieren', { data: { ...d, email: d.email.toUpperCase() } });
    expect(r.status()).toBe(409);
  });

  test('ungültiges JSON liefert 400', async ({ request }) => {
    const r = await request.post('/api/konto/registrieren', { data: Buffer.from('{kaputt'), headers: { 'Content-Type': 'application/json' } });
    expect(r.status()).toBe(400);
    expect((await r.json()).fehler).toBe('Ungültiges JSON');
  });

  test('zu große Anfrage wird abgewiesen', async ({ request }) => {
    const r = await request.post('/api/konto/registrieren', { data: { name: 'x'.repeat(200_000) } }).catch((e) => e);
    // Der Server bricht die Verbindung ab oder antwortet mit 413 – beides ist in Ordnung
    if (r instanceof Error) expect(r.message).toMatch(/socket|ECONNRESET|EPIPE|closed/i);
    else expect(r.status()).toBe(413);
  });

  test('fremder Ursprung wird mit 403 abgewiesen, eigener und weitergeleiteter akzeptiert', async ({ request, baseURL }) => {
    const fremd = await request.post('/api/konto/registrieren', { data: stammdaten(), headers: { Origin: 'https://boese.example' } });
    expect(fremd.status()).toBe(403);
    const eigen = await request.post('/api/konto/registrieren', { data: stammdaten(), headers: { Origin: baseURL } });
    expect(eigen.status()).toBe(200);
    const proxy = await request.post('/api/konto/registrieren', {
      data: stammdaten(), headers: { Origin: 'https://register.example', 'X-Forwarded-Host': 'register.example' },
    });
    expect(proxy.status()).toBe(200);
  });
});

test.describe('Anmeldung und Sitzung', () => {
  test('Anmelden, Abmelden, erneut anmelden', async ({ playwright, baseURL }) => {
    const d = stammdaten();
    const ctx = await playwright.request.newContext({ baseURL });
    await ctx.post('/api/konto/registrieren', { data: d });
    const ab = await ctx.post('/api/konto/abmelden', { data: {} });
    expect(ab.headers()['set-cookie']).toContain('Max-Age=0');
    expect((await ctx.get('/api/konto')).status()).toBe(401);

    const an = await ctx.post('/api/konto/anmelden', { data: { email: d.email.toUpperCase(), passwort: d.passwort } });
    expect(an.status()).toBe(200);
    expect((await ctx.get('/api/konto')).status()).toBe(200);
    await ctx.dispose();
  });

  test('falsches Passwort und unbekannte E-Mail liefern dieselbe Meldung', async ({ request }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    const falsch = await request.post('/api/konto/anmelden', { data: { email: d.email, passwort: 'falsch-falsch' } });
    const unbekannt = await request.post('/api/konto/anmelden', { data: { email: eindeutigeEmail(), passwort: 'egal-egal-egal' } });
    expect(falsch.status()).toBe(401);
    expect(unbekannt.status()).toBe(401);
    expect(await falsch.json()).toEqual(await unbekannt.json());
  });

  test('nach 5 Fehlversuchen wird gesperrt – auch das richtige Passwort', async ({ request }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    for (let i = 0; i < 5; i++) {
      expect((await request.post('/api/konto/anmelden', { data: { email: d.email, passwort: `falsch-${i}-xxxx` } })).status()).toBe(401);
    }
    const gesperrt = await request.post('/api/konto/anmelden', { data: { email: d.email, passwort: d.passwort } });
    expect(gesperrt.status()).toBe(429);
  });

  test('ohne, mit manipuliertem oder abgelaufenem Cookie: 401', async ({ playwright, baseURL }) => {
    const ctx = await playwright.request.newContext({ baseURL });
    const r = await ctx.post('/api/konto/registrieren', { data: stammdaten() });
    const wert = sitzungAus(r);
    const [id, ablauf, sig] = wert.split('.');
    await ctx.dispose();

    const mit = (cookie) => playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: `pr_sitzung=${cookie}` } });
    const faelle = {
      gueltig: [wert, 200],
      fremdeId: [`${crypto.randomUUID()}.${ablauf}.${sig}`, 401],
      verlaengert: [`${id}.${Number(ablauf) + 1000}.${sig}`, 401],
      abgelaufen: [`${id}.1000.${sig}`, 401],
      ohneSignatur: [`${id}.${ablauf}`, 401],
      muell: ['abc', 401],
    };
    for (const [fall, [cookie, code]] of Object.entries(faelle)) {
      const c = await mit(cookie);
      expect((await c.get('/api/konto')).status(), fall).toBe(code);
      await c.dispose();
    }
  });
});

test.describe('Stammdaten', () => {
  test('ändern Stammdaten, E-Mail bleibt unveränderlich', async ({ request }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    const r = await request.put('/api/konto/stammdaten', {
      data: { email: 'anders@beispiel.de', name: 'Neuer Name', geschlecht: 'd', bundesland: 'BY', eintritt: '2024-01-15' },
    });
    expect(r.status()).toBe(200);
    const k = await r.json();
    expect(k).toMatchObject({ email: d.email, name: 'Neuer Name', geschlecht: 'd', bundesland: 'BY', eintritt: '2024-01-15' });
    expect(await (await request.get('/api/konto')).json()).toMatchObject({ name: 'Neuer Name' });
  });

  test('ungültige Stammdaten werden abgelehnt, ohne Anmeldung 401', async ({ request, playwright, baseURL }) => {
    await request.post('/api/konto/registrieren', { data: stammdaten() });
    expect((await request.put('/api/konto/stammdaten', { data: { name: 'X', geschlecht: 'm', bundesland: 'NW', eintritt: '2024-01-01' } })).status()).toBe(400);
    const gast = await playwright.request.newContext({ baseURL });
    expect((await gast.put('/api/konto/stammdaten', { data: {} })).status()).toBe(401);
    expect((await gast.post('/api/konto/passkey/optionen-registrieren', { data: {} })).status()).toBe(401);
    await gast.dispose();
  });
});

test.describe('Passkey-API', () => {
  test('Optionen für Registrierung und Anmeldung', async ({ request }) => {
    const d = stammdaten();
    const k = await (await request.post('/api/konto/registrieren', { data: d })).json();
    const reg = await (await request.post('/api/konto/passkey/optionen-registrieren', { data: {} })).json();
    expect(reg.rp).toEqual({ id: 'localhost', name: 'Präsenzregister' });
    expect(reg.user.name).toBe(k.email);
    expect(Buffer.from(reg.user.id, 'base64url').toString()).toBe(k.id);
    expect(reg.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(reg.pubKeyCredParams.map((p) => p.alg)).toEqual([-7, -257]);

    const an = await (await request.post('/api/konto/passkey/optionen-anmelden', { data: {} })).json();
    expect(an.rpId).toBe('localhost');
    expect(an.challenge).not.toBe(reg.challenge);
  });

  test('unbekannte oder falsch verwendete Challenge wird abgelehnt', async ({ request }) => {
    await request.post('/api/konto/registrieren', { data: stammdaten() });
    const cd = (challenge, type) => Buffer.from(JSON.stringify({ type, challenge, origin: 'http://localhost' })).toString('base64url');
    const r1 = await request.post('/api/konto/passkey/anmelden', { data: { id: 'x', response: { clientDataJSON: cd('erfunden', 'webauthn.get') } } });
    expect(r1.status()).toBe(400);
    // Registrierungs-Challenge darf nicht zur Anmeldung taugen
    const { challenge } = await (await request.post('/api/konto/passkey/optionen-registrieren', { data: {} })).json();
    const r2 = await request.post('/api/konto/passkey/anmelden', { data: { id: 'x', response: { clientDataJSON: cd(challenge, 'webauthn.get') } } });
    expect(r2.status()).toBe(400);
  });
});

test.describe('Passwort ändern', () => {
  const aendern = (r, alt, neu) => r.put('/api/konto/passwort', { data: { alt, neu } });

  test('neues gilt, altes und andere Sitzungen nicht mehr', async ({ request, playwright, baseURL }) => {
    expect((await aendern(request, 'x', 'ganz-neues-passwort')).status()).toBe(401);
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    const anderes = await playwright.request.newContext({ baseURL });
    expect((await anderes.post('/api/konto/anmelden', { data: d })).status()).toBe(200);

    const falsch = await aendern(request, 'falsch-geraten', 'ganz-neues-passwort');
    expect([falsch.status(), (await falsch.json()).fehler]).toEqual([400, 'Das bisherige Passwort ist falsch.']);
    expect((await aendern(request, d.passwort, 'zu-kurz')).status()).toBe(400);
    expect((await anderes.get('/api/konto')).status()).toBe(200);

    expect((await aendern(request, d.passwort, 'ganz-neues-passwort')).status()).toBe(200);
    expect((await request.get('/api/konto')).status()).toBe(200);
    expect((await anderes.get('/api/konto')).status()).toBe(401);
    expect((await anderes.post('/api/konto/anmelden', { data: d })).status()).toBe(401);
    expect((await anderes.post('/api/konto/anmelden', { data: { ...d, passwort: 'ganz-neues-passwort' } })).status()).toBe(200);
    await anderes.dispose();
  });

  test('nach fünf falschen Eingaben gesperrt', async ({ request }) => {
    const d = stammdaten();
    await request.post('/api/konto/registrieren', { data: d });
    for (let i = 0; i < 5; i++) expect((await aendern(request, 'falsch-geraten', 'ganz-neues-passwort')).status()).toBe(400);
    expect((await aendern(request, d.passwort, 'ganz-neues-passwort')).status()).toBe(429);
  });
});
