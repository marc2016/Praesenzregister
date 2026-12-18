// Live-Aktualisierung über Server-Sent Events (GET /api/ereignisse).
// Jede offene, angemeldete Seite hält eine Verbindung. Ändert sich das Logbuch (Einbuchen, Bestätigen,
// Ankündigen, Verwaltung), geht ein Ereignis ohne Inhalt an alle; die Seiten holen sich den neuen Stand
// selbst über die bekannten Routen – so sieht jede Seite nur, was sie ohnehin sehen darf.
const HERZSCHLAG_MS = 25_000; // hält Verbindungen durch Proxys offen

export function erstelleEreignisse() {
  const abos = new Set();
  const herzschlag = setInterval(() => { for (const res of abos) res.write(': da\n\n'); }, HERZSCHLAG_MS);
  herzschlag.unref();

  return {
    abonniere(req, res) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', // nginx: nicht puffern
      });
      res.write('retry: 3000\n\n');
      abos.add(res);
      req.on('close', () => abos.delete(res));
    },
    melde(art) {
      for (const res of abos) res.write(`event: ${art}\ndata: {}\n\n`);
    },
    get anzahl() { return abos.size; },
  };
}
