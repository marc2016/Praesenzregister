// Gleichzeitige Zugriffe: viele Registrierungen auf einmal dürfen kein Konto verlieren.
import { test, expect } from '@playwright/test';
import { stammdaten } from './hilfen.js';

test('20 gleichzeitige Registrierungen bleiben alle erhalten', async ({ playwright, baseURL }) => {
  const konten = Array.from({ length: 20 }, () => stammdaten());
  const antworten = await Promise.all(konten.map(async (d) => {
    const ctx = await playwright.request.newContext({ baseURL });
    const r = await ctx.post('/api/konto/registrieren', { data: d });
    await ctx.dispose();
    return r.status();
  }));
  expect(antworten.every((s) => s === 200)).toBe(true);

  for (const d of konten) {
    const ctx = await playwright.request.newContext({ baseURL });
    const r = await ctx.post('/api/konto/anmelden', { data: { email: d.email, passwort: d.passwort } });
    expect(r.status(), `Anmeldung ${d.email}`).toBe(200);
    await ctx.dispose();
  }
});

test('doppelte gleichzeitige Registrierung derselben E-Mail ergibt genau ein Konto', async ({ playwright, baseURL }) => {
  const d = stammdaten();
  const status = await Promise.all(Array.from({ length: 5 }, async () => {
    const ctx = await playwright.request.newContext({ baseURL });
    const r = await ctx.post('/api/konto/registrieren', { data: d });
    await ctx.dispose();
    return r.status();
  }));
  expect(status.filter((s) => s === 200)).toHaveLength(1);
  expect(status.filter((s) => s === 409)).toHaveLength(4);
});
