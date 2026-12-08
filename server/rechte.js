// Rechte abgeben: Im Container startet der Server als root, damit er einen frisch angelegten
// Datenordner (z. B. ./data aus docker compose, den Docker als root anlegt) dem Benutzer
// node übergeben kann. Danach läuft er selbst nur noch als node weiter.
import { mkdirSync, readdirSync, chownSync, lstatSync } from 'node:fs';
import path from 'node:path';

function chownRekursiv(ordner, uid, gid) {
  chownSync(ordner, uid, gid);
  for (const name of readdirSync(ordner)) {
    const p = path.join(ordner, name);
    const s = lstatSync(p);
    if (s.isSymbolicLink()) continue;
    if (s.isDirectory()) chownRekursiv(p, uid, gid);
    else chownSync(p, uid, gid);
  }
}

// LAUFZEIT_UID/LAUFZEIT_GID: Benutzer, unter dem der Server läuft (Standard 1000 = node im Image)
export function rechteAbgeben(datenOrdner) {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0 || process.env.ALS_ROOT === '1') return;
  const uid = Number(process.env.LAUFZEIT_UID || 1000);
  const gid = Number(process.env.LAUFZEIT_GID || uid);
  mkdirSync(datenOrdner, { recursive: true });
  chownRekursiv(datenOrdner, uid, gid);
  process.setgid(gid);
  process.setuid(uid);
}
