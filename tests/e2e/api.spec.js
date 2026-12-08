// Öffentliche API, Abzeichen und statische Auslieferung.
import { test, expect } from '@playwright/test';

test.describe('API', () => {
  test('GET /api/regelwerk liefert Spielordnung und Wertigkeitstafel', async ({ request }) => {
    const r = await request.get('/api/regelwerk');
    expect(r.ok()).toBeTruthy();
    const d = await r.json();
    expect(d.app).toBe('Präsenzregister');
    expect(d.teile).toHaveLength(4);
    expect(d.wertigkeitstafel).toHaveLength(6);
    expect(d.wertigkeitstafel[0]).toMatchObject({ entsendungstage: 0, buerotage: 5, wp: 100, klasse: 'A', status: 'perfekt' });
    expect(d.wertigkeitstafel[5]).toMatchObject({ entsendungstage: 5, buerotage: 0, wp: 60, klasse: 'B' });
  });

  test('GET /api/erfolge liefert 50 Erfolge, 12 Mini-Erfolge, ohne Prüffunktionen', async ({ request }) => {
    const d = await (await request.get('/api/erfolge')).json();
    expect(d.erfolge).toHaveLength(50);
    expect(d.miniErfolge).toHaveLength(12);
    expect(Object.keys(d.kategorien)).toHaveLength(6);
    expect(new Set(d.erfolge.map((e) => e.id)).size).toBe(50);
    for (const e of [...d.erfolge, ...d.miniErfolge]) {
      expect(e).not.toHaveProperty('pruefe');
      expect(typeof e.automatisch).toBe('boolean');
    }
    expect(d.erfolge.find((e) => e.id === 'grundstein').automatisch).toBe(true);
    expect(d.erfolge.find((e) => e.id === 'advent').automatisch).toBe(false);
  });

  test('GET /api/personen liefert Spieler ohne interne Felder', async ({ request }) => {
    const d = await (await request.get('/api/personen')).json();
    expect(d.beispieldaten).toBe(true);
    expect(d.personen.map((p) => p.id)).toEqual(['ich', 'kollege', 'reisende']);
    for (const p of d.personen) {
      expect(Object.keys(p).sort()).toEqual(['bundesland', 'eintritt', 'geschlecht', 'id', 'name']);
    }
  });

  test('GET /api/kalender: Wochen, Feiertage je Bundesland, Rückfall auf erste Person', async ({ request }) => {
    const nw = await (await request.get('/api/kalender?person=ich&jahr=2026')).json();
    expect(nw.wochen).toHaveLength(53);
    expect(nw.feiertage['2026-06-04']).toBe('Fronleichnam');
    expect(nw.feiertage['2026-01-06']).toBeUndefined();
    for (const w of nw.wochen) {
      expect(w.tagesstatus).toHaveLength(5);
      expect(['perfekt', 'verfehlt', 'neutral', 'offen']).toContain(w.status);
    }
    // Vor dem Eintritt (1.4.2026) ist alles "frei"
    expect(nw.wochen[0].tagesstatus.every((s) => s === 'frei')).toBe(true);

    const by = await (await request.get('/api/kalender?person=reisende')).json();
    expect(by.feiertage['2026-01-06']).toBe('Heilige Drei Könige');

    const unbekannt = await (await request.get('/api/kalender?person=gibtsnicht')).json();
    expect(unbekannt.wochen).toEqual(nw.wochen);
  });

  test('GET /api/kalender ist deterministisch', async ({ request }) => {
    const a = await (await request.get('/api/kalender?person=kollege')).json();
    const b = await (await request.get('/api/kalender?person=kollege')).json();
    expect(a).toEqual(b);
  });

  test('GET /api/profile: Beispielspieler mit genau einem Präsenzmeister, Erfolge als IDs, ohne E-Mail', async ({ request }) => {
    const d = await (await request.get('/api/profile')).json();
    expect(d.ich).toBeNull();
    const beispiele = d.profile.filter((p) => p.beispiel);
    expect(beispiele.map((p) => p.id)).toEqual(['ich', 'kollege', 'reisende']);
    expect(beispiele.filter((p) => p.istMeister)).toHaveLength(1);
    expect(d.profile.filter((p) => !p.beispiel && p.istMeister).length).toBeLessThanOrEqual(1);
    for (const p of d.profile) {
      expect(p).not.toHaveProperty('email');
      expect(Array.isArray(p.erfolge)).toBe(true);
      p.erfolge.forEach((e) => expect(typeof e).toBe('string'));
      expect(Object.keys(p.minis)).toHaveLength(12);
    }
  });

  test('Logbuch ohne Anmeldung: GET meldet angemeldet=false, Schreiben verlangt Anmeldung', async ({ request }) => {
    expect(await (await request.get('/api/logbuch')).json()).toEqual({ angemeldet: false });
    expect((await request.post('/api/logbuch', { data: { datum: '2026-12-09', art: 'buero' } })).status()).toBe(401);
    expect((await request.get('/api/kalender?person=selbst')).status()).toBe(401);
    expect((await request.post('/api/logbuch/bestaetigen', { data: {} })).status()).toBe(401);
    expect((await request.post('/api/logbuch/ankuendigen', { data: { an: true } })).status()).toBe(401);
  });

  test('unbekannte API-Pfade und falsche Methoden liefern 404', async ({ request }) => {
    expect((await request.get('/api/gibtsnicht')).status()).toBe(404);
    expect((await request.delete('/api/personen')).status()).toBe(404);
  });
});

test.describe('Abzeichen', () => {
  for (const pfad of ['/b/ich', '/b/ich.svg', '/b/kollege.svg', '/b/reisende']) {
    test(`${pfad} liefert ein SVG`, async ({ request }) => {
      const r = await request.get(pfad);
      expect(r.status()).toBe(200);
      expect(r.headers()['content-type']).toContain('image/svg+xml');
      expect(r.headers()['access-control-allow-origin']).toBe('*');
      const svg = await r.text();
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
      expect(svg).toContain('von 50 Erfolgen');
    });
  }

  test('unbekannte Person liefert 404', async ({ request }) => {
    expect((await request.get('/b/niemand.svg')).status()).toBe(404);
  });

  test('genau ein Abzeichen trägt den Meisterstern', async ({ request }) => {
    const svgs = await Promise.all(['ich', 'kollege', 'reisende'].map(async (p) => (await request.get(`/b/${p}.svg`)).text()));
    expect(svgs.filter((s) => s.includes('class="meisterstern"'))).toHaveLength(1);
  });
});

test.describe('Statische Auslieferung', () => {
  test('Startseite, Assets und SPA-Rückfall', async ({ request }) => {
    const index = await request.get('/');
    expect(index.headers()['content-type']).toContain('text/html');
    expect(await index.text()).toContain('id="root"');
    expect((await request.get('/app.js')).headers()['content-type']).toContain('text/javascript');
    expect((await request.get('/app.css')).headers()['content-type']).toContain('text/css');
    expect((await request.get('/logo.svg')).headers()['content-type']).toContain('image/svg+xml');
    const tief = await request.get('/irgendein/tiefer/pfad');
    expect(await tief.text()).toContain('id="root"');
  });

  test('Pfad-Traversal liefert keine Dateien außerhalb von web/dist', async ({ request }) => {
    for (const pfad of ['/../package.json', '/..%2f..%2fpackage.json', '/%2e%2e/server/index.js']) {
      const r = await request.get(pfad);
      const text = await r.text();
      expect(text).not.toContain('"dependencies"');
      expect(text).not.toContain('erstelleKonten');
    }
  });
});
