// Konten: Registrierung mit E-Mail und Passwort, Anmeldung per Passwort oder Passkey.
// Speicherung in data/benutzer.json, Sitzungen als signierte HttpOnly-Cookies.
import crypto from 'node:crypto';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pruefeRegistrierung, pruefeAnmeldung, b64url } from './webauthn.js';
import { erstelleMailserver } from './mailserver.js';
import { BUNDESLAENDER } from '../shared/feiertage.js';

export function erstelleKonten(datenOrdner) {
  const DATEI = path.join(datenOrdner, 'benutzer.json');
  mkdirSync(datenOrdner, { recursive: true });

  // Geheimnis für Sitzungs-Signaturen: aus der Umgebung oder einmalig erzeugt und gespeichert
  const geheimDatei = path.join(datenOrdner, '.sitzungsgeheimnis');
  const GEHEIM = process.env.SESSION_SECRET || (existsSync(geheimDatei)
    ? readFileSync(geheimDatei, 'utf8')
    : (() => { const g = crypto.randomBytes(32).toString('hex'); writeFileSync(geheimDatei, g, { mode: 0o600 }); return g; })());

  // Admins: ADMIN_EMAILS, eine oder mehrere E-Mail-Adressen durch Komma getrennt. Der Status wird
  // nicht gespeichert, sondern bei jeder Anfrage aus der E-Mail des Kontos abgeleitet.
  const ADMINS = new Set(String(process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean));
  const istAdmin = (b) => Boolean(b?.email) && ADMINS.has(String(b.email).toLowerCase());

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

  // Bremse gegen Durchprobieren: nach fünf Fehlversuchen je Konto zehn Minuten Pause
  function pruefeSperre(email) {
    const sperre = fehlversuche.get(email);
    if (sperre && sperre.anzahl >= 5 && sperre.bis > Date.now()) throw fehler(429, 'Zu viele Fehlversuche. Bitte in ein paar Minuten erneut versuchen.');
  }
  function zaehleFehlversuch(email) {
    fehlversuche.set(email, { anzahl: (fehlversuche.get(email)?.anzahl || 0) + 1, bis: Date.now() + 10 * 60e3 });
  }

  const signiere = (wert) => crypto.createHmac('sha256', GEHEIM).update(wert).digest('base64url');
  function sitzungsCookie(benutzerId, req) {
    const ablauf = Date.now() + SITZUNG_TAGE * 864e5;
    const wert = `${benutzerId}.${ablauf}`;
    const sicher = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1';
    return `pr_sitzung=${wert}.${signiere(wert)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SITZUNG_TAGE * 86400}${sicher ? '; Secure' : ''}`;
  }
  const abmeldeCookie = 'pr_sitzung=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';

  // Gültig signierte Sitzung aus dem Cookie: { id, ausgestellt } oder null
  function sitzungAus(req) {
    const roh = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith('pr_sitzung='));
    if (!roh) return null;
    const [id, ablauf, sig] = roh.slice('pr_sitzung='.length).split('.');
    if (!id || !ablauf || !sig || Number(ablauf) < Date.now()) return null;
    const erwartet = signiere(`${id}.${ablauf}`);
    if (sig.length !== erwartet.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(erwartet))) return null;
    return { id, ausgestellt: Number(ablauf) - SITZUNG_TAGE * 864e5 };
  }
  // Konto zur Sitzung. Sitzungen von vor dem letzten Zurücksetzen des Passworts gelten nicht mehr.
  const kontoZurSitzung = (liste, sitzung) => liste.find((x) => x.id === sitzung?.id && sitzung.ausgestellt >= (x.sitzungenAb || 0));

  // Zufälliges Passwort zum Weitergeben, z. B. „k7mp-x2hd-9wqa-tn4r“: ohne verwechselbare Zeichen (0/o, 1/l/i)
  const PASSWORT_ZEICHEN = 'abcdefghjkmnpqrstuvwxyz23456789';
  const zufallsPasswort = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => PASSWORT_ZEICHEN[crypto.randomInt(PASSWORT_ZEICHEN.length)]).join('')).join('-');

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
  const oeffentlich = (b) => ({
    id: b.id, email: b.email, name: b.name, geschlecht: b.geschlecht, bundesland: b.bundesland, eintritt: b.eintritt, erstellt: b.erstellt,
    passkeys: b.passkeys.map((p) => ({ id: p.id, name: p.name, erstellt: p.erstellt })),
    github: b.github ? { login: b.github.login } : null,
    hatPasswort: Boolean(b.passwort),
    stammdatenFehlen: !b.geschlecht || !b.bundesland || !b.eintritt,
    admin: istAdmin(b),
  });
  // Für die Verwaltung: Übersicht eines Kontos ohne Geheimnisse
  const kontoUebersicht = (b) => ({
    id: b.id, kurzId: b.id.slice(0, 8), name: b.name, email: b.email, geschlecht: b.geschlecht, bundesland: b.bundesland, eintritt: b.eintritt,
    stammdatenVollstaendig: Boolean(b.geschlecht && b.bundesland && b.eintritt), github: b.github ? b.github.login : null,
    admin: istAdmin(b), erstellt: b.erstellt,
  });

  // Anmeldung mit GitHub (OAuth). Aktiv, sobald GITHUB_CLIENT_ID und GITHUB_CLIENT_SECRET gesetzt sind.
  const GH = {
    id: process.env.GITHUB_CLIENT_ID,
    geheim: process.env.GITHUB_CLIENT_SECRET,
    web: (process.env.GITHUB_URL || 'https://github.com').replace(/\/$/, ''),
    api: (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, ''),
  };
  const githubAktiv = Boolean(GH.id && GH.geheim);
  // „Passwort vergessen?“: Link per E-Mail. Braucht den E-Mail-Versand und die Adresse des Registers (Verwaltung
  // oder ORIGIN) – sie darf nicht aus dem Host-Header kommen, sonst könnte jemand Links auf einen fremden Server verschicken lassen.
  const mailserver = erstelleMailserver(datenOrdner);
  const LINK_MINUTEN = 60;
  const LINKS_JE_STUNDE = 3;
  const angefordert = new Map(); // Konto-ID -> Zeitpunkte der letzten Links
  const tokenHash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
  const kontoZumLink = (liste, hash) => liste.find((x) => x.passwortLink?.hash === hash && x.passwortLink.ablauf > Date.now());

  async function sendeLink(adresse) {
    const b = (await lade()).find((x) => x.email === adresse);
    if (!b) return;
    const zuletzt = (angefordert.get(b.id) || []).filter((t) => t > Date.now() - 36e5);
    if (zuletzt.length >= LINKS_JE_STUNDE) return;
    angefordert.set(b.id, [...zuletzt, Date.now()]);
    const token = b64url.enc(crypto.randomBytes(32));
    await aendere((liste) => {
      const konto = liste.find((x) => x.id === b.id);
      if (konto) konto.passwortLink = { hash: tokenHash(token), ablauf: Date.now() + LINK_MINUTEN * 60e3 };
    });
    // Das Token steht hinter #, damit es nicht in Server-Protokollen oder Referrern landet
    await mailserver.sende({
      an: b.email,
      betreff: 'Präsenzregister: Passwort zurücksetzen',
      text: `Hallo ${b.name},\n\nfür dein Konto im Präsenzregister wurde ein neues Passwort angefordert. Über diesen Link legst du es fest:\n\n${mailserver.adresse()}/#passwort=${token}\n\nDer Link gilt ${LINK_MINUTEN} Minuten und nur einmal. Wenn du das nicht warst, kannst du diese E-Mail ignorieren. Dein bisheriges Passwort gilt dann weiter.\n`,
    });
  }

  const OAUTH_COOKIE = 'pr_github';
  const cookieWert = (req, name) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const oauthCookie = (wert, req, maxAge) => {
    const sicher = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1';
    return `${OAUTH_COOKIE}=${wert}; HttpOnly; SameSite=Lax; Path=/api/konto/github; Max-Age=${maxAge}${sicher ? '; Secure' : ''}`;
  };
  async function githubJson(url, optionen = {}) {
    const r = await fetch(url, { ...optionen, headers: { Accept: 'application/json', 'User-Agent': 'Praesenzregister', ...optionen.headers } });
    if (!r.ok) throw fehler(502, `GitHub antwortet mit ${r.status}.`);
    return r.json();
  }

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
    const sitzung = sitzungAus(req);
    if (!sitzung) throw fehler(401, 'Nicht angemeldet.');
    const b = kontoZurSitzung(await lade(), sitzung);
    if (!b) throw fehler(401, 'Nicht angemeldet.');
    return b;
  }

  // Angemeldetes Admin-Konto, sonst 401 (Gast) oder 403 (kein Admin)
  async function admin(req) {
    const b = await aktueller(req);
    if (!istAdmin(b)) throw fehler(403, 'Nur für die Verwaltung (Admin).');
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
      pruefeSperre(email);
      const b = (await lade()).find((x) => x.email === email);
      // Konten ohne Passwort (nur GitHub/Passkey) verhalten sich wie eine unbekannte E-Mail
      const ok = b?.passwort ? await vergleiche(String(d.passwort || ''), b.passwort) : (await hashe('blind'), false);
      if (!ok) {
        zaehleFehlversuch(email);
        throw fehler(401, 'E-Mail oder Passwort ist falsch.');
      }
      fehlversuche.delete(email);
      return { cookie: sitzungsCookie(b.id, req), daten: oeffentlich(b) };
    },

    // Link anfordern. Die Antwort kommt sofort und ist immer gleich, damit niemand erfährt, welche Adressen
    // registriert sind – auch nicht über die Dauer oder einen Fehler beim Versand.
    passwortVergessen(d) {
      if (!mailserver.aktiv()) throw fehler(404, 'Der E-Mail-Versand ist nicht eingerichtet. Bitte wende dich an die Verwaltung.');
      sendeLink(String(d.email || '').trim().toLowerCase()).catch((e) => console.error('Passwort-Link nicht verschickt:', e.message));
      return { daten: { ok: true } };
    },

    // Neues Passwort über den Link setzen und gleich anmelden. Alle bisherigen Sitzungen enden.
    async passwortNeu(req, d) {
      const hash = tokenHash(d.token || '');
      const ungueltig = () => fehler(400, 'Der Link ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen an.');
      if (!kontoZumLink(await lade(), hash)) throw ungueltig();
      if (String(d.passwort || '').length < 10) throw fehler(400, 'Das Passwort braucht mindestens 10 Zeichen.');
      const passwort = await hashe(d.passwort);
      const b = await aendere((liste) => {
        const konto = kontoZumLink(liste, hash);
        if (!konto) throw ungueltig();
        konto.passwort = passwort;
        konto.sitzungenAb = Date.now();
        delete konto.passwortLink;
        return konto;
      });
      fehlversuche.delete(b.email);
      return { cookie: sitzungsCookie(b.id, req), daten: oeffentlich(b) };
    },

    abmelden: () => ({ cookie: abmeldeCookie, daten: { ok: true } }),

    anbieter: () => ({ daten: { github: githubAktiv, passwortVergessen: mailserver.aktiv() } }),

    // Für andere Module (Logbuch): angemeldeter Benutzer oder Fehler 401
    aktuellerBenutzer: (req) => aktueller(req),
    alleBenutzer: () => lade(),
    adminBenutzer: (req) => admin(req),

    // Verwaltung: alle Konten, Konten ohne Stammdaten zuerst
    async adminKonten(req) {
      await admin(req);
      const konten = (await lade()).map(kontoUebersicht)
        .sort((x, y) => Number(x.stammdatenVollstaendig) - Number(y.stammdatenVollstaendig) || x.name.localeCompare(y.name, 'de'));
      return { daten: { konten } };
    },

    // Verwaltung: Stammdaten eines anderen Kontos ergänzen oder ändern (E-Mail bleibt)
    async adminStammdaten(req, d) {
      await admin(req);
      return { daten: kontoUebersicht(await aendere((liste) => {
        const i = liste.findIndex((x) => x.id === d.benutzer);
        if (i < 0) throw fehler(404, 'Konto nicht gefunden.');
        const stamm = pruefeStammdaten({ ...d, email: liste[i].email });
        liste[i] = { ...liste[i], ...stamm, email: liste[i].email };
        return liste[i];
      })) };
    },

    // Verwaltung: Passwort auf ein zufälliges setzen. Der Admin gibt es selbst weiter; gespeichert wird nur
    // der Hash, das Passwort steht also nur in dieser Antwort. Alle bisherigen Sitzungen des Kontos enden.
    async adminPasswort(req, d) {
      const a = await admin(req);
      const neu = zufallsPasswort();
      const passwort = await hashe(neu);
      const b = await aendere((liste) => {
        const konto = liste.find((x) => x.id === d.benutzer);
        if (!konto) throw fehler(404, 'Konto nicht gefunden.');
        konto.passwort = passwort;
        konto.sitzungenAb = Date.now();
        delete konto.passwortLink;
        return konto;
      });
      fehlversuche.delete(b.email);
      // Eigenes Passwort zurückgesetzt: mit neuer Sitzung angemeldet bleiben
      return { ...(b.id === a.id ? { cookie: sitzungsCookie(b.id, req) } : {}), daten: { passwort: neu } };
    },

    // Verwaltung: Mailserver ansehen, eintragen, entfernen und mit einer E-Mail an sich selbst testen
    async mailserverLesen(req) { await admin(req); return { daten: mailserver.zeige() }; },
    async mailserverSpeichern(req, d) { await admin(req); await mailserver.speichere(d); return { daten: mailserver.zeige() }; },
    async mailserverEntfernen(req) { await admin(req); await mailserver.entferne(); return { daten: mailserver.zeige() }; },
    async mailserverTesten(req) {
      const a = await admin(req);
      try {
        await mailserver.sende({ an: a.email, betreff: 'Präsenzregister: Test-E-Mail', text: `Hallo ${a.name},\n\nder E-Mail-Versand aus dem Präsenzregister funktioniert.\n` });
        // 400 statt 502: manche Reverse Proxys ersetzen 502-Antworten durch eine eigene Fehlerseite
      } catch (e) { throw fehler(400, `Test-E-Mail nicht verschickt: ${e.message || e.code}`); }
      return { daten: { ok: true } };
    },

    // Schritt 1: zu GitHub weiterleiten. Der state schützt vor untergeschobenen Rückkehr-Aufrufen.
    githubStart(req) {
      if (!githubAktiv) throw fehler(404, 'Anmeldung mit GitHub ist nicht eingerichtet.');
      const state = b64url.enc(crypto.randomBytes(24));
      const ziel = new URL(`${GH.web}/login/oauth/authorize`);
      ziel.search = new URLSearchParams({
        client_id: GH.id, redirect_uri: `${rp(req).origin}/api/konto/github/callback`, scope: 'read:user user:email', state, allow_signup: 'true',
      });
      return { weiterleitung: ziel.toString(), cookies: [oauthCookie(state, req, 600)] };
    },

    // Schritt 2: Rückkehr von GitHub. Liefert immer eine Weiterleitung zurück in die App.
    async githubRueckkehr(req, url) {
      const zurueck = (fehlertext) => ({
        weiterleitung: fehlertext ? `/?github=fehler&grund=${encodeURIComponent(fehlertext)}#konto` : '/?github=ok#konto',
        cookies: [oauthCookie('', req, 0)],
      });
      if (!githubAktiv) return zurueck('Anmeldung mit GitHub ist nicht eingerichtet.');
      if (url.searchParams.get('error')) return zurueck('Anmeldung bei GitHub abgebrochen.');
      const state = url.searchParams.get('state') || '';
      const erwartet = cookieWert(req, OAUTH_COOKIE) || '';
      if (!state || state.length !== erwartet.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(erwartet))) {
        return zurueck('Sicherheitsprüfung fehlgeschlagen. Bitte erneut versuchen.');
      }
      try {
        const token = await githubJson(`${GH.web}/login/oauth/access_token`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_id: GH.id, client_secret: GH.geheim, code: url.searchParams.get('code'), redirect_uri: `${rp(req).origin}/api/konto/github/callback` }),
        });
        if (!token.access_token) return zurueck('GitHub hat die Anmeldung nicht bestätigt.');
        const auth = { headers: { Authorization: `Bearer ${token.access_token}` } };
        const [gh, emails] = await Promise.all([githubJson(`${GH.api}/user`, auth), githubJson(`${GH.api}/user/emails`, auth)]);
        const bestaetigt = (Array.isArray(emails) ? emails : []).filter((e) => e.verified);
        const email = (bestaetigt.find((e) => e.primary) || bestaetigt[0])?.email?.toLowerCase();
        const angemeldet = sitzungAus(req);

        const b = await aendere((liste) => {
          const verknuepft = liste.find((x) => x.github?.id === gh.id);
          if (angemeldet) {
            // Eingeloggt: GitHub mit dem aktuellen Konto verknüpfen
            const ich = kontoZurSitzung(liste, angemeldet);
            if (!ich) throw fehler(401, 'Nicht angemeldet.');
            if (verknuepft && verknuepft.id !== ich.id) throw fehler(409, 'Dieses GitHub-Konto ist bereits mit einem anderen Konto verknüpft.');
            ich.github = { id: gh.id, login: gh.login };
            return ich;
          }
          if (verknuepft) { verknuepft.github.login = gh.login; return verknuepft; }
          if (!email) throw fehler(400, 'Bei GitHub ist keine bestätigte E-Mail-Adresse hinterlegt.');
          // Gleiche bestätigte E-Mail: bestehendes Konto übernimmt die Verknüpfung
          const gleich = liste.find((x) => x.email === email);
          if (gleich) { gleich.github = { id: gh.id, login: gh.login }; return gleich; }
          const neu = {
            id: crypto.randomUUID(), email, name: String(gh.name || gh.login || 'GitHub').trim().slice(0, 60),
            geschlecht: null, bundesland: null, eintritt: null, passwort: null, passkeys: [],
            github: { id: gh.id, login: gh.login }, erstellt: new Date().toISOString(),
          };
          liste.push(neu);
          return neu;
        });
        const r = zurueck(null);
        r.cookies.push(sitzungsCookie(b.id, req));
        return r;
      } catch (e) {
        if (typeof e.code === 'number') return zurueck(e.message);
        console.error('GitHub-Anmeldung:', e);
        return zurueck('GitHub ist gerade nicht erreichbar.');
      }
    },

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

    // Eigenes Passwort ändern. Konten ohne Passwort (GitHub, Passkey) legen hier eines fest.
    // Alle anderen Sitzungen enden, diese bekommt ein neues Cookie.
    async passwortAendern(req, d) {
      const ich = await aktueller(req);
      if (ich.passwort) {
        pruefeSperre(ich.email);
        if (!(await vergleiche(String(d.alt || ''), ich.passwort))) {
          zaehleFehlversuch(ich.email);
          throw fehler(400, 'Das bisherige Passwort ist falsch.');
        }
      }
      if (String(d.neu || '').length < 10) throw fehler(400, 'Das Passwort braucht mindestens 10 Zeichen.');
      const passwort = await hashe(d.neu);
      const b = await aendere((liste) => {
        const konto = liste.find((x) => x.id === ich.id);
        // Inzwischen zurückgesetzt oder geändert: das geprüfte Passwort gilt nicht mehr
        if (!konto || konto.passwort !== ich.passwort) throw fehler(409, 'Das Passwort wurde gerade geändert. Bitte neu anmelden.');
        konto.passwort = passwort;
        konto.sitzungenAb = Date.now();
        delete konto.passwortLink;
        return konto;
      });
      fehlversuche.delete(b.email);
      return { cookie: sitzungsCookie(b.id, req), daten: oeffentlich(b) };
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
