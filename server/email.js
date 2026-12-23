// E-Mail-Versand über einen SMTP-Server – ohne Abhängigkeiten.
// Die Einstellungen kommen aus server/mailserver.js. Aktiv, sobald SMTP_HOST und SMTP_FROM gesetzt sind. Port 465 spricht von Anfang an TLS, alle anderen
// Ports wechseln per STARTTLS. Ohne Verschlüsselung wird nur mit SMTP_UNVERSCHLUESSELT=1 gesendet.
import net from 'node:net';
import tls from 'node:tls';
import os from 'node:os';
import crypto from 'node:crypto';

const base64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const kopfzeile = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${base64(s)}?=`);
// Nur schlichte ASCII-Adressen: nichts, was aus <…> ausbrechen oder weitere Befehle einschleusen könnte
function pruefeAdresse(a) {
  if (!/^[\x21-\x7e]+@[\x21-\x7e]+$/.test(a) || /[<>]/.test(a)) throw new Error('E-Mail-Adresse ist für den Versand nicht geeignet');
  return a;
}

export function erstelleEmail(env = process.env, tlsOptionen = {}) {
  const host = env.SMTP_HOST;
  const port = Number(env.SMTP_PORT) || 587;
  const direktTls = port === 465;
  const unverschluesselt = env.SMTP_UNVERSCHLUESSELT === '1';
  // SMTP_FROM: „adresse@firma.de“ oder „Präsenzregister <adresse@firma.de>“
  const [, name, adresse] = String(env.SMTP_FROM || '').trim().match(/^(.*?)\s*<([^<>]+)>$/) || [null, 'Präsenzregister', String(env.SMTP_FROM || '').trim()];
  const aktiv = Boolean(host && adresse);
  const tlsZiel = { host, ...(net.isIP(host || '') ? {} : { servername: host }), ...tlsOptionen };
  const ZEITLIMIT = 20_000;

  // Eine Verbindung mit Antwort-Leser: befehl() sendet eine Zeile und wartet auf den erwarteten Code
  function leser(socket) {
    let puffer = '', zeilen = [], fehler = null;
    const antworten = [], wartende = [];
    const scheitern = (e) => { fehler ||= e; for (const w of wartende.splice(0)) w.nein(fehler); };
    const beiDaten = (stueck) => {
      puffer += stueck.toString('utf8');
      for (let i; (i = puffer.indexOf('\n')) >= 0;) {
        const zeile = puffer.slice(0, i).replace(/\r$/, '');
        puffer = puffer.slice(i + 1);
        zeilen.push(zeile);
        if (/^\d{3}-/.test(zeile)) continue; // mehrzeilige Antwort geht weiter
        const antwort = { code: Number(zeile.slice(0, 3)), zeilen };
        zeilen = [];
        if (wartende.length) wartende.shift().ok(antwort); else antworten.push(antwort);
      }
    };
    const beiEnde = () => scheitern(new Error('SMTP-Verbindung wurde beendet'));
    const beiZeitlimit = () => { scheitern(new Error('SMTP-Server antwortet nicht')); socket.destroy(); };
    socket.on('data', beiDaten).on('error', scheitern).on('close', beiEnde).on('timeout', beiZeitlimit).setTimeout(ZEITLIMIT);
    const antwort = () => new Promise((ok, nein) => {
      if (antworten.length) ok(antworten.shift()); else if (fehler) nein(fehler); else wartende.push({ ok, nein });
    });
    const erwarte = async (code, wobei) => {
      const a = await antwort();
      // Nur Schritt und Code melden: Der Text des Servers kann Zugangsdaten oder Adressen wiederholen
      if (Math.floor(a.code / 100) !== Math.floor(code / 100)) throw new Error(`SMTP-Server lehnt ${wobei} ab (${a.code})`);
      return a;
    };
    return {
      erwarte,
      befehl: (zeile, code, wobei = zeile.split(' ')[0]) => { socket.write(`${zeile}\r\n`); return erwarte(code, wobei); },
      // Vor STARTTLS: Lauscher lösen und unverschlüsselt Vorausgeschicktes verwerfen
      loesen: () => socket.off('data', beiDaten).off('close', beiEnde).off('timeout', beiZeitlimit),
    };
  }

  async function sende({ an, betreff, text }) {
    if (!aktiv) throw new Error('E-Mail-Versand ist nicht eingerichtet');
    pruefeAdresse(an); pruefeAdresse(adresse);
    const nachricht = [
      `From: ${kopfzeile(name.replace(/["\r\n]/g, ''))} <${adresse}>`,
      `To: <${an}>`,
      `Subject: ${kopfzeile(betreff)}`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      `Message-ID: <${crypto.randomUUID()}@${adresse.split('@')[1]}>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      'Auto-Submitted: auto-generated',
      '',
      ...base64(text).match(/.{1,76}/g),
    ].join('\r\n'); // Base64 beginnt nie mit einem Punkt, der im DATA-Teil verdoppelt werden müsste

    let socket = direktTls ? tls.connect({ port, ...tlsZiel }) : net.connect({ host, port });
    try {
      let v = leser(socket);
      const hallo = () => v.befehl(`EHLO ${/^[\w.-]+$/.test(os.hostname()) ? os.hostname() : 'localhost'}`, 250);
      await v.erwarte(220, 'Verbindung');
      let faehig = await hallo();
      if (!direktTls && !unverschluesselt) {
        if (!faehig.zeilen.some((z) => /^250[- ]STARTTLS\b/i.test(z))) throw new Error('SMTP-Server bietet keine Verschlüsselung (STARTTLS) an');
        await v.befehl('STARTTLS', 220);
        v.loesen();
        socket = tls.connect({ socket, ...tlsZiel });
        v = leser(socket);
        faehig = await hallo();
      }
      if (env.SMTP_USER) {
        const verfahren = faehig.zeilen.find((z) => /^250[- ]AUTH\b/i.test(z))?.toUpperCase() || '';
        const passwort = env.SMTP_PASSWORD || '';
        if (/\bPLAIN\b/.test(verfahren) || !/\bLOGIN\b/.test(verfahren)) {
          await v.befehl(`AUTH PLAIN ${base64(`\0${env.SMTP_USER}\0${passwort}`)}`, 235, 'Anmeldung');
        } else {
          await v.befehl('AUTH LOGIN', 334, 'Anmeldung');
          await v.befehl(base64(env.SMTP_USER), 334, 'Anmeldung');
          await v.befehl(base64(passwort), 235, 'Anmeldung');
        }
      }
      await v.befehl(`MAIL FROM:<${adresse}>`, 250, 'Absender');
      await v.befehl(`RCPT TO:<${an}>`, 250, 'Empfänger');
      await v.befehl('DATA', 354);
      await v.befehl(`${nachricht}\r\n.`, 250, 'Nachricht');
      socket.end('QUIT\r\n');
    } catch (e) { socket.destroy(); throw e; }
  }

  return { aktiv, sende };
}
