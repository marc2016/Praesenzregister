// Minimale WebAuthn-/Passkey-Prüfung ohne Abhängigkeiten.
// Unterstützt ES256 (-7) und RS256 (-257) mit Attestation "none".
import crypto from 'node:crypto';

export const b64url = {
  enc: (buf) => Buffer.from(buf).toString('base64url'),
  dec: (str) => Buffer.from(String(str), 'base64url'),
};

// --- Kleiner CBOR-Decoder (reicht für attestationObject und COSE-Schlüssel) ---
function cborDecode(buf, start = 0) {
  let pos = start;
  const lies = () => {
    const first = buf[pos++];
    const major = first >> 5;
    let info = first & 0x1f;
    let len = info;
    if (info === 24) len = buf[pos++];
    else if (info === 25) { len = buf.readUInt16BE(pos); pos += 2; }
    else if (info === 26) { len = buf.readUInt32BE(pos); pos += 4; }
    else if (info === 27) { len = Number(buf.readBigUInt64BE(pos)); pos += 8; }
    else if (info > 27) throw new Error('CBOR: unbestimmte Länge nicht unterstützt');
    switch (major) {
      case 0: return len;
      case 1: return -1 - len;
      case 2: { const b = buf.subarray(pos, pos + len); pos += len; return b; }
      case 3: { const s = buf.toString('utf8', pos, pos + len); pos += len; return s; }
      case 4: { const a = []; for (let i = 0; i < len; i++) a.push(lies()); return a; }
      case 5: { const m = new Map(); for (let i = 0; i < len; i++) { const k = lies(); m.set(k, lies()); } return m; }
      case 7: if (info === 20) return false; if (info === 21) return true; if (info === 22) return null; throw new Error('CBOR: Typ 7 nicht unterstützt');
      default: throw new Error('CBOR: Typ nicht unterstützt');
    }
  };
  const wert = lies();
  return { wert, ende: pos };
}

function coseZuSchluessel(cose) {
  const kty = cose.get(1), alg = cose.get(3);
  if (kty === 2 && alg === -7) {
    return { alg, jwk: { kty: 'EC', crv: 'P-256', x: b64url.enc(cose.get(-2)), y: b64url.enc(cose.get(-3)) } };
  }
  if (kty === 3 && alg === -257) {
    return { alg, jwk: { kty: 'RSA', n: b64url.enc(cose.get(-1)), e: b64url.enc(cose.get(-2)) } };
  }
  throw new Error('Nicht unterstützter Passkey-Algorithmus');
}

function leseAuthData(authData) {
  const rpIdHash = authData.subarray(0, 32);
  const flags = authData[32];
  const signCount = authData.readUInt32BE(33);
  const ergebnis = { rpIdHash, flags, signCount, up: !!(flags & 0x01), uv: !!(flags & 0x04) };
  if (flags & 0x40) {
    const idLen = authData.readUInt16BE(53);
    ergebnis.credentialId = authData.subarray(55, 55 + idLen);
    ergebnis.cose = cborDecode(authData, 55 + idLen).wert;
  }
  return ergebnis;
}

function pruefeClientData(clientDataJSON, { typ, challenge, origin }) {
  const cd = JSON.parse(b64url.dec(clientDataJSON).toString('utf8'));
  if (cd.type !== typ) throw new Error('Falscher Vorgangstyp');
  if (cd.challenge !== challenge) throw new Error('Challenge stimmt nicht');
  if (cd.origin !== origin) throw new Error(`Falscher Ursprung: ${cd.origin}`);
  return cd;
}

const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

export function pruefeRegistrierung(antwort, { challenge, origin, rpId }) {
  pruefeClientData(antwort.response.clientDataJSON, { typ: 'webauthn.create', challenge, origin });
  const att = cborDecode(b64url.dec(antwort.response.attestationObject)).wert;
  const auth = leseAuthData(att.get('authData'));
  if (!auth.rpIdHash.equals(sha256(rpId))) throw new Error('rpId stimmt nicht');
  if (!auth.up) throw new Error('Nutzer nicht anwesend');
  if (!auth.credentialId) throw new Error('Keine Anmeldedaten im Passkey');
  const { alg, jwk } = coseZuSchluessel(auth.cose);
  return { id: b64url.enc(auth.credentialId), alg, jwk, signCount: auth.signCount, erstellt: new Date().toISOString() };
}

export function pruefeAnmeldung(antwort, passkey, { challenge, origin, rpId }) {
  pruefeClientData(antwort.response.clientDataJSON, { typ: 'webauthn.get', challenge, origin });
  const authData = b64url.dec(antwort.response.authenticatorData);
  const auth = leseAuthData(authData);
  if (!auth.rpIdHash.equals(sha256(rpId))) throw new Error('rpId stimmt nicht');
  if (!auth.up) throw new Error('Nutzer nicht anwesend');
  const daten = Buffer.concat([authData, sha256(b64url.dec(antwort.response.clientDataJSON))]);
  const schluessel = crypto.createPublicKey({ key: passkey.jwk, format: 'jwk' });
  const ok = crypto.verify('sha256', daten, schluessel, b64url.dec(antwort.response.signature));
  if (!ok) throw new Error('Signatur ungültig');
  if (passkey.signCount > 0 && auth.signCount > 0 && auth.signCount <= passkey.signCount) throw new Error('Zähler ungültig – möglicher geklonter Passkey');
  return { signCount: auth.signCount };
}
