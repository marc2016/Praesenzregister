// Präsenzmeister der Jahre (§ 12c): abgeschlossene Jahre festgeschrieben, laufendes Jahr vorläufig.
// Der Testserver läuft mit HEUTE=2026-12-09; andere Tests legen gleichzeitig Konten an.
// Eintritt am 15.12.2025 und eine Perfekte Woche in KW 51/2025 ergeben eine Quote (~41), die sonst niemand erreicht.
import crypto from 'node:crypto';
import { test, expect, stammdaten, neuesKonto, oeffneReiter } from './hilfen.js';

const KW51_2025 = ['2025-12-15', '2025-12-16', '2025-12-17', '2025-12-18', '2025-12-19'];
const PASSWORT = 'admin-passwort-123';

async function alsAdmin(page) {
  const email = 'admin@beispiel.de';
  const d = stammdaten({ email, passwort: PASSWORT, name: 'Amtsleitung', eintritt: '2020-01-01' });
  let r = await page.request.post('/api/konto/registrieren', { data: d });
  if (r.status() === 409) r = await page.request.post('/api/konto/anmelden', { data: { email, passwort: PASSWORT } });
  expect(r.ok(), await r.text()).toBeTruthy();
}

test.describe('Präsenzmeister der Jahre', () => {
  test.skip(({ isMobile }) => isMobile, 'Wertung nur einmal (Desktop), sonst konkurrieren beide Läufe um den Titel 2025');

  test('Jahressieger 2025 festgeschrieben, 2026 vorläufig; Ansicht zeigt beides', async ({ page, browser, baseURL }) => {
    expect((await page.request.get('/api/ehrentafel')).status()).toBe(401);
    const name = `Jahresmeisterin ${crypto.randomUUID().slice(0, 6)}`;
    const ich = await neuesKonto(page, { name, geschlecht: 'w', eintritt: '2025-12-15' });

    // 2025 liegt außerhalb der 14 Tage zum Nachtragen: der Admin trägt die Woche ein
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    for (const datum of KW51_2025) {
      const r = await admin.request.post('/api/admin/tag', { data: { benutzer: ich.id, datum, art: 'buero' } });
      expect(r.ok(), await r.text()).toBeTruthy();
    }
    await admin.close();

    const d = await (await page.request.get('/api/ehrentafel')).json();
    expect(d.heute).toBe('2026-12-09');
    expect(d.jahre[0]).toMatchObject({ jahr: 2026, abgeschlossen: false });
    const j2025 = d.jahre.find((j) => j.jahr === 2025);
    expect(j2025.abgeschlossen).toBe(true);
    expect(j2025.podest[0]).toMatchObject({ platz: 1, name, ich: true, titel: 'Präsenzmeisterin 2025', perfekt: 1, klasseA: 1, wp: 100 });
    expect(j2025.podest.length).toBeLessThanOrEqual(3);
    expect(j2025.podest.map((p) => p.platz)).toEqual(j2025.podest.map((_, i) => i + 1));
    // im laufenden Jahr hat sie keine Wertung und steht nicht auf dem Podest
    expect(d.jahre[0].podest.some((p) => p.name === name)).toBe(false);

    // Teilnehmer 2025: der Titel ist festgeschrieben, nicht „amtierend“
    const t = await (await page.request.get('/api/teilnehmer?jahr=2025')).json();
    expect(t.teilnehmer.find((x) => x.name === name)).toMatchObject({ istMeister: true, titel: 'Präsenzmeisterin 2025' });

    await page.goto('/');
    await oeffneReiter(page, 'Präsenzmeister');
    await expect(page).toHaveURL(/#meister$/);
    const karte = page.getByRole('listitem', { name: 'Präsenzmeister 2025' });
    await expect(karte).toContainText('Festgeschrieben');
    await expect(karte).toContainText('Präsenzmeisterin 2025');
    await expect(karte).toContainText(`${name} (du)`);
    await expect(page.getByRole('listitem', { name: 'Präsenzmeister 2026' })).toContainText('Läuft noch');
    await expect(page.getByText('Gründungs-Großmeister').first()).toBeVisible();
  });
});

test('Satzung nennt § 12c', async ({ page }) => {
  await page.goto('/#satzung');
  await expect(page.locator('.paragraph', { hasText: '§ 12c' })).toContainText('Präsenzmeister des Jahres');
});
