// Server su Cloudflare Workers (piano gratuito).
// Tutta la famiglia vive in un Durable Object con database SQLite: la stessa app
// Express del server Node gira dentro l'oggetto, e una "sveglia" (alarm) ogni
// 30 secondi fa partire i promemoria anche quando nessuno usa l'app.
import { DurableObject } from 'cloudflare:workers';
import { handleAsNodeRequest } from 'cloudflare:node';
import '../server/time.js';
import { useDatabase, db } from '../server/db.js';
import { setupToken } from '../server/routes.js';
import { doDatabase } from '../server/db-do.js';
import { createApp, SECURITY_HEADERS } from '../server/app.js';
import { tick } from '../server/engine.js';
import { cleanupSessions } from '../server/auth.js';
import { cleanupPhotos } from '../server/photos.js';

const PORT = 8080;
const TICK_MS = 30_000;
const CLEANUP_MS = 3_600_000;
let server = null;

export class Family extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      useDatabase(doDatabase(ctx.storage));
      if (!process.env.SETUP_TOKEN && db.prepare('SELECT COUNT(*) c FROM members').get().c === 0) {
        // Visibile solo nei log del tuo account Cloudflare (Workers e Pages → mfadhd → Log).
        console.log(`Primo avvio: codice di configurazione = ${setupToken()}`);
      }
      // Il Worker davanti all'oggetto riscrive X-Forwarded-For con l'IP reale.
      if (!server) server = createApp({ trustProxy: true }).listen(PORT);
      await this.ensureAlarm();
    });
  }

  async ensureAlarm() {
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 2_000);
    return true;
  }

  async fetch(request) {
    return handleAsNodeRequest(PORT, request);
  }

  async alarm() {
    // La prossima sveglia prima di tutto: se il giro fallisce, si riprova comunque.
    await this.ctx.storage.setAlarm(Date.now() + TICK_MS);
    if (this.env.DEBUG_TICK) console.log('[alarm]', new Date().toISOString());
    try {
      await tick();
    } catch (e) {
      console.error('[tick]', e);
    }
    const last = Number(await this.ctx.storage.get('last_cleanup') || 0);
    if (Date.now() - last > CLEANUP_MS) {
      await this.ctx.storage.put('last_cleanup', Date.now());
      try { cleanupSessions(); cleanupPhotos(); } catch (e) { console.error('[cleanup]', e); }
    }
  }
}

// Un solo oggetto per famiglia, con i dati vincolati all'Unione Europea.
function family(env) {
  let ns = env.FAMILY;
  if (env.JURISDICTION) {
    try {
      ns = env.FAMILY.jurisdiction(env.JURISDICTION);
    } catch (e) {
      // Solo in locale (wrangler dev): le giurisdizioni non esistono fuori da Cloudflare.
      if (!/not implemented in workerd/i.test(e.message)) throw e;
    }
  }
  return ns.getByName(env.FAMILY_ID || 'family');
}

function withHeaders(res, path) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  if (path === '/' || path.endsWith('.html') || path.endsWith('/sw.js')) out.headers.set('Cache-Control', 'no-cache');
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const headers = new Headers(request.headers);
      headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '0.0.0.0');
      headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
      return family(env).fetch(new Request(request, { headers }));
    }
    // Interfaccia web: file statici (pagina unica, ogni percorso sconosciuto → index.html).
    return withHeaders(await env.ASSETS.fetch(request), url.pathname);
  },

  // Controllo periodico: se la sveglia dei promemoria si fosse fermata, la riavvia.
  async scheduled(_event, env) {
    await family(env).ensureAlarm();
  },
};
