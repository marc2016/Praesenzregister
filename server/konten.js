// Konten: Registrierung mit E-Mail und Passwort, Anmeldung per Passwort oder Passkey.
// Speicherung in data/benutzer.json, Sitzungen als signierte HttpOnly-Cookies.
import crypto from 'node:crypto';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pruefeRegistrierung, pruefeAnmeldung, b64url } from './webauthn.js';
import { BUNDESLAENDER } from '../shared/feiertage.js';

export function erstelleKonten(datenOrdner) {
  const DATEI = path.join(datenOrdner, 'benutzer.json');
  mkdirSync(datenOrdner, { recursive: true });

  // Geheimnis für Sitzungs-Signaturen: aus der Umgebung oder einmalig erzeugt und gespeichert
  const geheimDatei = path.join(datenOrdner, '.sitzungsgeheimnis');
  const GEHEIM = process.env.SESSION_SECRET || (existsSync(geheimDatei)
    ? readFileSync(geheimDatei, 'utf8')
    : (() => { const g = crypto.randomBytes(32).toString('hex'); writeFileSync(geheimDatei, g, { mode: 0o600 }); return g; })());

  const SITZUNG_TAGE = 30;
  const challenges = new Map(); // challenge -> { zweck, benutzerId, ablauf }
  const fehlversuche = new Map(); // email -> { anzahl, bis }

  async function lade() { return existsSync(DATEI) ? JSON.parse(await readFile(DATEI, 'utf8')) : []; }
  async function speichere(liste) {
    await mkdir(datenOrdner, { recursive: true });
    const tmp = `${DATEI}.tmp`;
    await writeFile(tmp, JSON.stringify(liste, null, 2));
    await rename(tmp, DATEI);
  }
  // Lesen, Ändern und Speichern laufen nacheinander, damit sich gleichzeitige
  // Anfragen nicht gegenseitig überschreiben. fn(liste) ändert die Liste und liefert ein Ergebnis.
  let kette = Promise.resolve();
  function aendere(fn) {
    const lauf = kette.then(async () => {
      const liste = await lade();
      const ergebnis = await fn(liste);
      await speichere(liste);
      return ergebnis;
    });
    kette = lauf.catch(() => {});
    return lauf;
  }

  const scrypt = (pw, salt) => new Promise((ok, nein) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? nein(e) : ok(k))));
  async function hashe(pw) { const salt = crypto.randomBytes(16); return `scrypt$${salt.toString('hex')}$${(await scrypt(pw, salt)).toString('hex')}`; }
  async function vergleiche(pw, gespeichert) {
    const [, salt, hash] = gespeichert.split('$');
    const ist = await scrypt(pw, Buffer.from(salt, 'hex'));
    return crypto.timingSafeEqual(ist, Buffer.from(hash, 'hex'));
  }

  const signiere = (wert) => crypto.createHmac('sha256', GEHEIM).update(wert).digest('base64url');
  function sitzungsCookie(benutzerId, req) {
    const ablauf = Date.now() + SITZUNG_TAGE * 864e5;
    const wert = `${benutzerId}.${ablauf}`;
    const sicher = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1';
    return `pr_sitzung=${wert}.${signiere(wert)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SITZUNG_TAGE * 86400}${sicher ? '; Secure' : ''}`;
  }
  const abmeldeCookie = 'pr_sitzung=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';

  function benutzerIdAus(req) {
    const roh = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith('pr_sitzung='));
    if (!roh) return null;
    const [id, ablauf, sig] = roh.slice('pr_sitzung='.length).split('.');
    if (!id || !ablauf || !sig || Number(ablauf) < Date.now()) return null;
    const erwartet = signiere(`${id}.${ablauf}`);
    if (sig.length !== erwartet.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(erwartet))) return null;
    return id;
  }

  // Relying Party: per Umgebung festlegbar, sonst aus dem Host-Header abgeleitet
  function rp(req) {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    const proto = req.headers['x-forwarded-proto'] || 'http';
    return { rpId: process.env.RP_ID || host.split(':')[0], origin: process.env.ORIGIN || `${proto}://${host}` };
  }

  function neueChallenge(zweck, benutzerId = null) {
    const c = b64url.enc(crypto.randomBytes(32));
    challenges.set(c, { zweck, benutzerId, ablauf: Date.now() + 5 * 60e3 });
    for (const [k, v] of challenges) if (v.ablauf < Date.now()) challenges.delete(k);
    return c;
  }
  function nimmChallenge(clientDataJSON, zweck) {
    const cd = JSON.parse(b64url.dec(clientDataJSON).toString('utf8'));
    const eintrag = challenges.get(cd.challenge);
    challenges.delete(cd.challenge);
    if (!eintrag || eintrag.zweck !== zweck || eintrag.ablauf < Date.now()) throw fehler(400, 'Challenge abgelaufen oder unbekannt');
    return { challenge: cd.challenge, ...eintrag };
  }

  const fehler = (code, text) => Object.assign(new Error(text), { code });
  const oeffentlich = (b) => ({ id: b.id, email: b.email, name: b.name, geschlecht: b.geschlecht, bundesland: b.bundesland, eintritt: b.eintritt, erstellt: b.erstellt, passkeys: b.passkeys.map((p) => ({ id: p.id, name: p.name, erstellt: p.erstellt })) });

  function pruefeStammdaten(d) {
    const email = String(d.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fehler(400, 'Bitte eine gültige E-Mail-Adresse angeben.');
    const name = String(d.name || '').trim();
    if (name.length < 2 || name.length > 60) throw fehler(400, 'Bitte einen Namen mit 2 bis 60 Zeichen angeben.');
    if (!['m', 'w', 'd'].includes(d.geschlecht)) throw fehler(400, 'Bitte ein Geschlecht wählen.');
    if (!BUNDESLAENDER[d.bundesland]) throw fehler(400, 'Bitte ein Bundesland wählen.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.eintritt || '')) throw fehler(400, 'Bitte das Eintrittsdatum angeben.');
    return { email, name, geschlecht: d.geschlecht, bundesland: d.bundesland, eintritt: d.eintritt };
  }

  async function aktueller(req) {
    const id = benutzerIdAus(req);
    if (!id) throw fehler(401, 'Nicht angemeldet.');
    const b = (await lade()).find((x) => x.id === id);
    if (!b) throw fehler(401, 'Nicht angemeldet.');
    return b;
  }

  return {
    async registrieren(req, d) {
      const stamm = pruefeStammdaten(d);
      if (String(d.passwort || '').length < 10) throw fehler(400, 'Das Passwort braucht mindestens 10 Zeichen.');
      const passwort = await hashe(d.passwort);
      const b = await aendere((liste) => {
        if (liste.some((x) => x.email === stamm.email)) throw fehler(409, 'Diese E-Mail-Adresse ist bereits registriert.');
        const neu = { id: crypto.randomUUID(), ...stamm, passwort, passkeys: [], erstellt: new Date().toISOString() };
        liste.push(neu);
        return neu;
      });
      return { cookie: sitzungsCookie(b.id, req), daten: oeffentlich(b) };
    },

    async anmelden(req, d) {
      const email = String(d.email || '').trim().toLowerCase();
      const sperre = fehlversuche.get(email);
      if (sperre && sperre.anzahl >= 5 && sperre.bis > Date.now()) throw fehler(429, 'Zu viele Fehlversuche. Bitte in ein paar Minuten erneut versuchen.');
      const b = (await lade()).find((x) => x.email === email);
      const ok = b ? await vergleiche(String(d.passwort || ''), b.passwort) : (await hashe('blind'), false);
      if (!ok) {
        const f = fehlversuche.get(email) || { anzahl: 0, bis: 0 };
        fehlversuche.set(email, { anzahl: f.anzahl + 1, bis: Date.now() + 10 * 60e3 });
        throw fehler(401, 'E-Mail oder Passwort ist falsch.');
      }
      fehlversuche.delete(email);
      return { cookie: sitzungsCookie(b.id, req), daten: oeffentlich(b) };
    },

    abmelden: () => ({ cookie: abmeldeCookie, daten: { ok: true } }),

    async ich(req) { return { daten: oeffentlich(await aktueller(req)) }; },

    async stammdatenAendern(req, d) {
      const b = await aktueller(req);
      const stamm = pruefeStammdaten({ ...d, email: b.email });
      return { daten: oeffentlich(await aendere((liste) => {
        const i = liste.findIndex((x) => x.id === b.id);
        if (i < 0) throw fehler(401, 'Nicht angemeldet.');
        liste[i] = { ...liste[i], ...stamm, email: b.email };
        return liste[i];
      })) };
    },

    async passkeyOptionenRegistrieren(req) {
      const b = await aktueller(req);
      const { rpId } = rp(req);
      return { daten: {
        challenge: neueChallenge('registrieren', b.id),
        rp: { id: rpId, name: 'Präsenzregister' },
        user: { id: b64url.enc(Buffer.from(b.id)), name: b.email, displayName: b.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        excludeCredentials: b.passkeys.map((p) => ({ type: 'public-key', id: p.id })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        attestation: 'none', timeout: 120000,
      } };
    },

    async passkeyRegistrieren(req, antwort) {
      const b = await aktueller(req);
      const c = nimmChallenge(antwort?.response?.clientDataJSON, 'registrieren');
      if (c.benutzerId !== b.id) throw fehler(400, 'Challenge gehört zu einem anderen Konto.');
      let passkey;
      try { passkey = pruefeRegistrierung(antwort, { challenge: c.challenge, ...rp(req) }); } catch (e) { throw fehler(400, `Passkey abgelehnt: ${e.message}`); }
      return { daten: oeffentlich(await aendere((liste) => {
        if (liste.some((x) => x.passkeys.some((p) => p.id === passkey.id))) throw fehler(409, 'Dieser Passkey ist bereits hinterlegt.');
        const i = liste.findIndex((x) => x.id === b.id);
        if (i < 0) throw fehler(401, 'Nicht angemeldet.');
        liste[i].passkeys.push({ ...passkey, name: String(antwort.name || 'Passkey').slice(0, 40) });
        return liste[i];
      })) };
    },

    async passkeyEntfernen(req, d) {
      const b = await aktueller(req);
      return { daten: oeffentlich(await aendere((liste) => {
        const i = liste.findIndex((x) => x.id === b.id);
        if (i < 0) throw fehler(401, 'Nicht angemeldet.');
        liste[i].passkeys = liste[i].passkeys.filter((p) => p.id !== d.id);
        return liste[i];
      })) };
    },

    async passkeyOptionenAnmelden(req) {
      return { daten: { challenge: neueChallenge('anmelden'), rpId: rp(req).rpId, userVerification: 'preferred', timeout: 120000 } };
    },

    async passkeyAnmelden(req, antwort) {
      const c = nimmChallenge(antwort?.response?.clientDataJSON, 'anmelden');
      const b = await aendere((liste) => {
        const konto = liste.find((x) => x.passkeys.some((p) => p.id === antwort.id));
        if (!konto) throw fehler(401, 'Dieser Passkey ist keinem Konto zugeordnet.');
        const passkey = konto.passkeys.find((p) => p.id === antwort.id);
        try {
          const { signCount } = pruefeAnmeldung(antwort, passkey, { challenge: c.challenge, ...rp(req) });
          passkey.signCount = signCount;
          passkey.zuletzt = new Date().toISOString();
        } catch (e) { throw fehler(401, `Anmeldung abgelehnt: ${e.message}`); }
        return konto;
      });
      return { cookie: sitzungsCookie(b.id, req), daten: oeffentlich(b) };
    },
  };
}
