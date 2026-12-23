// SMTP-Versand (server/email.js) direkt gegen die Attrappe: Verschlüsselung, Anmeldung, Fehler.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { erstelleEmail } from '../../server/email.js';
import { smtpAttrappe } from './smtp-attrappe.js';

let zertifikat;
test.beforeAll(() => {
  const ordner = mkdtempSync(path.join(os.tmpdir(), 'smtp-'));
  const [key, cert] = [path.join(ordner, 'key.pem'), path.join(ordner, 'cert.pem')];
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
  zertifikat = { key: readFileSync(key), cert: readFileSync(cert) };
  rmSync(ordner, { recursive: true });
});

async function mitServer(optionen, fn) {
  const { server, mails } = smtpAttrappe(optionen);
  await new Promise((ok) => server.listen(0, ok));
  const env = { SMTP_HOST: 'localhost', SMTP_PORT: String(server.address().port), SMTP_FROM: 'Präsenzregister <register@beispiel.de>' };
  try { await fn(env, mails); } finally { server.close(); }
}
const MAIL = { an: 'mia@beispiel.de', betreff: 'Grüße', text: `Hallo Mia,\n\n${'äöü '.repeat(60)}\n.\nEnde` };

for (const verfahren of ['PLAIN LOGIN', 'LOGIN']) {
  test(`STARTTLS und Anmeldung mit ${verfahren}`, async () => {
    await mitServer({ zertifikat, zugang: { user: 'reg', passwort: 'gehäim', verfahren } }, async (env, mails) => {
      const e = erstelleEmail({ ...env, SMTP_USER: 'reg', SMTP_PASSWORD: 'gehäim' }, { ca: zertifikat.cert });
      await e.sende(MAIL);
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({ verschluesselt: true, von: 'register@beispiel.de', an: MAIL.an, text: MAIL.text });
      expect(mails[0].kopf).toContain('From: Präsenzregister <register@beispiel.de>');
      expect(mails[0].kopf).toContain('Subject: Grüße');
    });
  });
}

test('falsche Zugangsdaten: Fehler ohne Passwort im Text', async () => {
  await mitServer({ zertifikat, zugang: { user: 'reg', passwort: 'richtig' } }, async (env, mails) => {
    const e = erstelleEmail({ ...env, SMTP_USER: 'reg', SMTP_PASSWORD: 'falsch' }, { ca: zertifikat.cert });
    await expect(e.sende(MAIL)).rejects.toThrow('SMTP-Server lehnt Anmeldung ab (535)');
    expect(mails).toHaveLength(0);
  });
});

test('unbekanntes Zertifikat und Server ohne STARTTLS werden abgelehnt', async () => {
  await mitServer({ zertifikat }, async (env, mails) => {
    await expect(erstelleEmail(env).sende(MAIL)).rejects.toThrow(/certificate/);
    expect(mails).toHaveLength(0);
  });
  await mitServer({}, async (env, mails) => {
    await expect(erstelleEmail(env).sende(MAIL)).rejects.toThrow('STARTTLS');
    expect(mails).toHaveLength(0);
    await erstelleEmail({ ...env, SMTP_UNVERSCHLUESSELT: '1' }).sende(MAIL);
    expect(mails).toHaveLength(1);
  });
});

test('nicht erreichbar, abgelehnter Empfänger, eingeschleuste Befehle', async () => {
  await mitServer({}, async (env, mails) => {
    const e = erstelleEmail({ ...env, SMTP_UNVERSCHLUESSELT: '1' });
    await expect(e.sende({ ...MAIL, an: 'unzustellbar@beispiel.de' })).rejects.toThrow('SMTP-Server lehnt Empfänger ab (550)');
    for (const an of ['a@b.de>\r\nRCPT TO:<c@d.de', 'a>@b.de', 'ä@b.de']) await expect(e.sende({ ...MAIL, an })).rejects.toThrow('nicht geeignet');
    expect(mails).toHaveLength(0);
  });
  await expect(erstelleEmail({ SMTP_HOST: 'localhost', SMTP_PORT: '1', SMTP_FROM: 'a@b.de' }).sende(MAIL)).rejects.toThrow();
  expect(erstelleEmail({ SMTP_HOST: 'localhost' }).aktiv).toBe(false);
});
