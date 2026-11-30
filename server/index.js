// Server Node: Docker, PC di casa, Railway, Fly.io.
import './time.js'; // imposta il fuso orario per primo
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { useDatabase, db } from './db.js';
import { openNodeDatabase } from './db-node.js';
import { createApp } from './app.js';
import { setupToken } from './routes.js';
import { tick } from './engine.js';
import { cleanupSessions } from './auth.js';
import { cleanupPhotos } from './photos.js';

useDatabase(openNodeDatabase());

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);

const app = createApp({
  staticFiles(a) {
    a.use('/shared', express.static(path.join(ROOT, 'shared'), { maxAge: '1h' }));
    a.use(express.static(path.join(ROOT, 'public'), {
      maxAge: '1h',
      setHeaders: (res, file) => {
        if (file.endsWith('sw.js') || file.endsWith('index.html')) res.set('Cache-Control', 'no-cache');
      },
    }));
    a.get('/{*path}', (_req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));
  },
});

app.listen(PORT, () => {
  console.log(`My F*cking ADHD in ascolto su http://localhost:${PORT}`);
  if (db.prepare('SELECT COUNT(*) c FROM members').get().c === 0) {
    console.log('──────────────────────────────────────────────');
    // Se il codice l'hai scelto tu (SETUP_TOKEN) non finisce nei log del servizio cloud.
    console.log(process.env.SETUP_TOKEN
      ? '  Primo avvio: usa il codice che hai impostato in SETUP_TOKEN'
      : `  Primo avvio: codice di configurazione = ${setupToken()}`);
    console.log('──────────────────────────────────────────────');
  }
});

const TICK_MS = Number(process.env.TICK_MS || 20_000);
setInterval(() => tick(), TICK_MS);
setInterval(cleanupSessions, 6 * 3600_000);
setInterval(() => cleanupPhotos(), 3600_000);
cleanupPhotos();
tick();
