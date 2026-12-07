// Baut die React-App nach web/dist. Der Server braucht danach keine Abhängigkeiten.
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('web/dist', { recursive: true });
cpSync('web/public', 'web/dist', { recursive: true });

const optionen = {
  entryPoints: { app: 'web/src/main.jsx' },
  bundle: true,
  outdir: 'web/dist',
  format: 'esm',
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(optionen);
  await ctx.watch();
} else {
  await esbuild.build(optionen);
}
