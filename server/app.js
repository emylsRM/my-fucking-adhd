// L'applicazione Express: intestazioni di sicurezza, API, errori.
// La usano sia il server Node (index.js) sia Cloudflare (worker/index.js).
import express from 'express';
import { loadSession, csrfGuard, cors } from './auth.js';
import { api } from './routes.js';

// Domini Google ammessi solo per l'accesso: Firebase Authentication (finestra e
// iframe su *.firebaseapp.com, API identitytoolkit/securetoken) e Google Identity Services.
export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https://*.googleusercontent.com; " +
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; " +
    "script-src 'self' https://accounts.google.com/gsi/client https://apis.google.com; " +
    "frame-src https://accounts.google.com https://*.firebaseapp.com; " +
    "connect-src 'self' https://api.github.com https://accounts.google.com/gsi/ https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com; " +
    "frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', // richiesto dal popup di Google
};

// staticFiles(app): aggiunge i file dell'interfaccia (solo sul server Node;
// su Cloudflare li serve direttamente la piattaforma).
export function createApp({ trustProxy, staticFiles } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy ?? (process.env.TRUST_PROXY || 'loopback, uniquelocal'));

  app.use((_req, res, next) => { res.set(SECURITY_HEADERS); next(); });

  // Le foto arrivano in JSON (data URL): limite più alto solo su quell'endpoint.
  app.post(/^\/api\/runs\/\d+\/photo$/, express.json({ limit: '4mb' }));
  app.use('/api', cors, express.json({ limit: '32kb' }), loadSession, csrfGuard, api);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint inesistente' }));

  if (staticFiles) staticFiles(app);

  // Errori in JSON, senza dettagli interni
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Qualcosa è andato storto' : err.message });
  });
  return app;
}
