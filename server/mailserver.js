// Einstellungen für den E-Mail-Versand. Was ein Admin in der Verwaltung einträgt (data/mailserver.json), hat
// Vorrang vor den SMTP_*-Variablen und ORIGIN aus der Umgebung.
import { existsSync, readFileSync } from 'node:fs';
import { writeFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { erstelleEmail } from './email.js';

const fehler = (code, text) => Object.assign(new Error(text), { code });

export function erstelleMailserver(datenOrdner, env = process.env) {
  const DATEI = path.join(datenOrdner, 'mailserver.json');
  let eingetragen = existsSync(DATEI) ? JSON.parse(readFileSync(DATEI, 'utf8')) : null;

  const ausUmgebung = {
    host: env.SMTP_HOST || '', port: Number(env.SMTP_PORT) || 587, benutzer: env.SMTP_USER || '', passwort: env.SMTP_PASSWORD || '',
    absender: env.SMTP_FROM || '', unverschluesselt: env.SMTP_UNVERSCHLUESSELT === '1', adresse: (env.ORIGIN || '').replace(/\/$/, ''),
  };
  const aktuell = () => eingetragen || ausUmgebung;
  const versand = (e = aktuell()) => erstelleEmail({
    SMTP_HOST: e.host, SMTP_PORT: e.port, SMTP_USER: e.benutzer, SMTP_PASSWORD: e.passwort, SMTP_FROM: e.absender, SMTP_UNVERSCHLUESSELT: e.unverschluesselt ? '1' : '',
  });
  if (versand().aktiv && !aktuell().adresse) console.warn('SMTP ist eingerichtet, aber ORIGIN fehlt: „Passwort vergessen?“ bleibt abgeschaltet.');

  function pruefe(d) {
    const text = (k) => String(d[k] ?? '').trim();
    const host = text('host');
    if (!/^[a-z0-9.:-]{1,253}$/i.test(host)) throw fehler(400, 'Bitte einen gültigen Mailserver angeben, z. B. smtp.firma.de.');
    const port = Number(d.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw fehler(400, 'Bitte einen Port zwischen 1 und 65535 angeben.');
    const absender = text('absender');
    if (absender.length > 200 || !/^([^<>\r\n]*<)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(absender) || absender.includes('<') !== absender.endsWith('>')) {
      throw fehler(400, 'Bitte einen Absender angeben, z. B. Präsenzregister <register@firma.de>.');
    }
    let adresse;
    try { adresse = new URL(text('adresse')); } catch { /* unten abgelehnt */ }
    if (!['http:', 'https:'].includes(adresse?.protocol)) throw fehler(400, 'Bitte die Adresse des Präsenzregisters angeben, z. B. https://register.firma.de.');
    const neu = { host, port, benutzer: text('benutzer'), passwort: String(d.passwort ?? ''), absender, unverschluesselt: d.unverschluesselt === true, adresse: adresse.origin };
    if (!neu.benutzer) neu.passwort = '';
    else if (!neu.passwort) {
      // Leer heißt: das bisherige behalten. Aber nur für denselben Zugang, sonst ließe sich das gespeicherte
      // Passwort an einen fremden Server oder unverschlüsselt verschicken und so auslesen.
      const alt = aktuell();
      const gleich = alt.host === host && alt.port === port && alt.benutzer === neu.benutzer && (alt.unverschluesselt || !neu.unverschluesselt);
      if (!gleich || !alt.passwort) throw fehler(400, 'Bitte das Passwort für den Mailserver eingeben.');
      neu.passwort = alt.passwort;
    }
    return neu;
  }

  return {
    aktiv: () => versand().aktiv && Boolean(aktuell().adresse),
    adresse: () => aktuell().adresse,
    sende: (mail) => versand().sende(mail),
    // Für die Verwaltung: alles außer dem Passwort. quelle: verwaltung | umgebung | null
    zeige() {
      const { passwort, ...rest } = aktuell();
      return { ...rest, passwortGesetzt: Boolean(passwort), aktiv: this.aktiv(), quelle: eingetragen ? 'verwaltung' : ausUmgebung.host ? 'umgebung' : null };
    },
    async speichere(d) {
      const neu = pruefe(d);
      const tmp = `${DATEI}.tmp`;
      await writeFile(tmp, JSON.stringify(neu, null, 2), { mode: 0o600 });
      await rename(tmp, DATEI);
      eingetragen = neu;
    },
    async entferne() { await rm(DATEI, { force: true }); eingetragen = null; },
  };
}
