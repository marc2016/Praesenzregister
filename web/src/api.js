// JSON-Aufrufe an den eigenen Server. Fehler tragen .status; ohne Server (statische Vorschau) .ohneServer.
export async function api(pfad, daten, methode = daten === undefined ? 'GET' : 'POST') {
  const r = await fetch(pfad, {
    method: methode, credentials: 'same-origin',
    headers: daten === undefined ? {} : { 'Content-Type': 'application/json' },
    body: daten === undefined ? undefined : JSON.stringify(daten),
  });
  const typ = r.headers.get('content-type') || '';
  if (!typ.includes('json')) throw Object.assign(new Error('Kein Server erreichbar.'), { ohneServer: true });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.fehler || 'Unbekannter Fehler'), { status: r.status });
  return j;
}

// Für Anfragen, die bei Live-Aktualisierungen schnell hintereinander starten: Jede Antwort wird übernommen,
// sofern keine später gestartete schon übernommen wurde. (Frühere Anfragen einfach zu verwerfen hieße,
// bei ständig neuen Ereignissen nie etwas anzuzeigen.)
export function neuesteGewinnt() {
  let gestartet = 0, uebernommen = 0;
  return (versprechen, uebernehmen) => {
    const n = ++gestartet;
    return versprechen.then((d) => { if (n > uebernommen) { uebernommen = n; uebernehmen(d); } });
  };
}
