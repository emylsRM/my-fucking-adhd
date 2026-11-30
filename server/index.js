import './time.js'; // imposta il fuso orario per primo
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSession, csrfGuard, cleanupSessions, cors } from './auth.js';
import { api, setupState } from './routes.js';
import { tick } from './engine.js';
import { db } from './db.js';
import { cleanupPhotos } from './photos.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback, uniquelocal');

// Intestazioni di sicurezza
app.use((_req, res, next) => {
  res.set({
    // accounts.google.com serve solo al pulsante "Accedi con Google" (Google Identity Services).
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https://*.googleusercontent.com; " +
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; " +
      "script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; " +
      "connect-src 'self' https://accounts.google.com/gsi/; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', // richiesto dal popup di Google
  });
  next();
});

// Le foto arrivano in JSON (data URL): limite più alto solo su quell'endpoint.
app.post(/^\/api\/runs\/\d+\/photo$/, express.json({ limit: '4mb' }));
app.use('/api', cors, express.json({ limit: '32kb' }), loadSession, csrfGuard, api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint inesistente' }));

app.use('/shared', express.static(path.join(ROOT, 'shared'), { maxAge: '1h' }));
app.use(express.static(path.join(ROOT, 'public'), {
  maxAge: '1h',
  setHeaders: (res, file) => {
    if (file.endsWith('sw.js') || file.endsWith('index.html')) res.set('Cache-Control', 'no-cache');
  },
}));
app.get('/{*path}', (_req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));

// Errori in JSON, senza dettagli interni
app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Qualcosa è andato storto' : err.message });
});

app.listen(PORT, () => {
  console.log(`My F*cking ADHD in ascolto su http://localhost:${PORT}`);
  if (db.prepare('SELECT COUNT(*) c FROM members').get().c === 0) {
    console.log('──────────────────────────────────────────────');
    // Se il codice l'hai scelto tu (SETUP_TOKEN) non finisce nei log del servizio cloud.
    console.log(process.env.SETUP_TOKEN
      ? '  Primo avvio: usa il codice che hai impostato in SETUP_TOKEN'
      : `  Primo avvio: codice di configurazione = ${setupState.token}`);
    console.log('──────────────────────────────────────────────');
  }
});

const TICK_MS = Number(process.env.TICK_MS || 20_000);
setInterval(() => tick(), TICK_MS);
setInterval(cleanupSessions, 6 * 3600_000);
setInterval(() => cleanupPhotos(), 3600_000);
cleanupPhotos();
tick();
