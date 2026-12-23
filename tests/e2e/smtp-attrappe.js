// Nachgebauter Mailserver für die Tests. Als Skript: node tests/e2e/smtp-attrappe.js <smtp-port> <http-port>
// GET /mails?an=<adresse> liefert die empfangenen E-Mails, Text und Betreff schon dekodiert.
import net from 'node:net';
import tls from 'node:tls';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const entziffere = (s) => s.replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, b) => Buffer.from(b, 'base64').toString('utf8'));

// optionen: zertifikat {key, cert} schaltet STARTTLS ein,
// zugang {user, passwort, verfahren} verlangt eine Anmeldung
export function smtpAttrappe({ zertifikat, zugang } = {}) {
  const mails = [];
  const bediene = (socket, verschluesselt) => {
    let puffer = '', daten = null, mail = {}, login = null, angemeldet = !zugang;
    const sag = (z) => socket.write(`${z}\r\n`);
    const pruefe = (u, p) => { angemeldet = u === zugang.user && p === zugang.passwort; sag(angemeldet ? '235 ok' : '535 falsche Zugangsdaten'); };
    const dec = (b) => Buffer.from(b, 'base64').toString('utf8');
    const zeile = (z) => {
      if (daten) {
        if (z !== '.') { daten.push(z); return; }
        const roh = daten.join('\n'); daten = null;
        const [kopf, ...rest] = roh.split('\n\n');
        mails.push({ ...mail, verschluesselt, kopf: entziffere(kopf), text: dec(rest.join('')) });
        return sag('250 angenommen');
      }
      if (login) {
        login.push(dec(z));
        if (login.length === 1) return sag('334 UGFzc3dvcmQ6');
        const [u, p] = login; login = null; return pruefe(u, p);
      }
      const gross = z.toUpperCase();
      if (gross.startsWith('EHLO')) {
        sag('250-attrappe');
        if (zertifikat && !verschluesselt) sag('250-STARTTLS');
        if (zugang) sag(`250-AUTH ${zugang.verfahren || 'PLAIN LOGIN'}`);
        return sag('250 8BITMIME');
      }
      if (gross === 'STARTTLS') {
        sag('220 los');
        socket.removeAllListeners('data');
        return bediene(new tls.TLSSocket(socket, { isServer: true, ...zertifikat }), true);
      }
      if (gross.startsWith('AUTH PLAIN')) { const [, u, p] = dec(z.slice(11)).split('\0'); return pruefe(u, p); }
      if (gross === 'AUTH LOGIN') { login = []; return sag('334 VXNlcm5hbWU6'); }
      if (gross.startsWith('MAIL')) { mail = { von: z.match(/<(.*)>/)[1] }; return sag(angemeldet ? '250 ok' : '530 bitte anmelden'); }
      if (gross.startsWith('RCPT')) { mail.an = z.match(/<(.*)>/)[1]; return sag(mail.an.startsWith('unzustellbar') ? '550 unbekannt' : '250 ok'); }
      if (gross === 'DATA') { daten = []; return sag('354 los'); }
      if (gross === 'QUIT') { sag('221 tschüss'); return socket.end(); }
      sag('502 unbekannt');
    };
    socket.on('error', () => {});
    socket.on('data', (d) => {
      puffer += d;
      for (let i; (i = puffer.indexOf('\r\n')) >= 0;) { const z = puffer.slice(0, i); puffer = puffer.slice(i + 2); zeile(z); }
    });
    return sag;
  };
  const server = net.createServer((s) => bediene(s, false)('220 attrappe'));
  return { server, mails };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, mails } = smtpAttrappe();
  server.listen(Number(process.argv[2]));
  http.createServer((req, res) => {
    const an = new URL(req.url, 'http://localhost').searchParams.get('an');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(mails.filter((m) => m.an === an)));
  }).listen(Number(process.argv[3]));
}
