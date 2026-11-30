// Servizi Google: verifica dell'accesso con Google, notifiche FCM per l'app
// Android, annunci sugli speaker Google/Nest (Home Assistant o Cast diretto).
// Solo API web standard (fetch, WebCrypto via jose): funziona su Node e su Cloudflare.
import fs from 'node:fs';
import { createRemoteJWKSet, jwtVerify, importPKCS8, SignJWT } from 'jose';

// ---------- Accesso con Google ----------
// GOOGLE_CLIENT_ID = ID client OAuth di tipo "Applicazione web" (lo stesso usato
// dall'app Android come webClientId). Più ID separati da virgola sono ammessi.
const clientIds = () => (process.env.GOOGLE_CLIENT_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
let googleKeys = null;

export const googleLoginEnabled = () => clientIds().length > 0;
export const googleWebClientId = () => clientIds()[0] || '';

export async function verifyGoogleIdToken(idToken) {
  if (!googleLoginEnabled()) throw Object.assign(new Error('Accesso con Google non configurato sul server'), { status: 501 });
  let payload;
  try {
    googleKeys ||= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
    ({ payload } = await jwtVerify(String(idToken), googleKeys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientIds(),
      algorithms: ['RS256'],
    }));
  } catch {
    throw Object.assign(new Error('Accesso Google non valido, riprova'), { status: 401 });
  }
  if (!payload?.email || payload.email_verified !== true) {
    throw Object.assign(new Error('L\'email dell\'account Google non è verificata'), { status: 401 });
  }
  return { email: payload.email.toLowerCase(), name: payload.name || '' };
}

// ---------- Accesso con Google tramite Firebase Authentication ----------
// FIREBASE_WEB_CONFIG = la configurazione "app web" del progetto Firebase (JSON con
// apiKey, authDomain, projectId, appId): sono valori pubblici, servono al browser.
// Accetta JSON oppure il blocco `const firebaseConfig = { ... }` copiato così com'è dalla console.
function parseWebConfig(raw) {
  try { return JSON.parse(raw); } catch { /* non è JSON: proviamo il blocco JavaScript */ }
  const c = {};
  for (const m of raw.matchAll(/["']?(apiKey|authDomain|projectId|appId)["']?\s*:\s*["']([^"']+)["']/g)) c[m[1]] = m[2];
  return c;
}

export function firebaseWebConfig() {
  const raw = (process.env.FIREBASE_WEB_CONFIG || '').trim();
  if (!raw) return null;
  const c = parseWebConfig(raw);
  if (c?.apiKey && c?.projectId) {
    return { apiKey: c.apiKey, authDomain: c.authDomain || `${c.projectId}.firebaseapp.com`, projectId: c.projectId, appId: c.appId || '' };
  }
  return null;
}
const firebaseProjectId = () => process.env.FIREBASE_PROJECT_ID || firebaseWebConfig()?.projectId || '';
export const firebaseEnabled = () => !!firebaseProjectId();

let firebaseKeys = null;
// Verifica l'ID token Firebase (firma, progetto, scadenza) e accetta solo l'accesso Google.
export async function verifyFirebaseIdToken(idToken) {
  const project = firebaseProjectId();
  if (!project) throw Object.assign(new Error('Accesso con Google non configurato sul server'), { status: 501 });
  let payload;
  try {
    firebaseKeys ||= createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
    ({ payload } = await jwtVerify(String(idToken), firebaseKeys, {
      issuer: `https://securetoken.google.com/${project}`,
      audience: project,
      algorithms: ['RS256'],
    }));
  } catch {
    throw Object.assign(new Error('Accesso Google non valido, riprova'), { status: 401 });
  }
  if (!payload.sub || payload.firebase?.sign_in_provider !== 'google.com') {
    throw Object.assign(new Error('Usa l\'accesso con Google'), { status: 401 });
  }
  if (!payload.email || payload.email_verified !== true) {
    throw Object.assign(new Error('L\'email dell\'account Google non è verificata'), { status: 401 });
  }
  return { uid: String(payload.sub), email: String(payload.email).toLowerCase(), name: String(payload.name || ''), picture: String(payload.picture || '') };
}

// ---------- Firebase Cloud Messaging (HTTP v1) ----------
// Account di servizio Firebase: FCM_SERVICE_ACCOUNT_JSON (contenuto del file, comodo
// sui servizi cloud) oppure FCM_SERVICE_ACCOUNT_FILE (percorso del file).
let fcm = null;
function loadServiceAccount() {
  const inline = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (inline && inline.trim()) return JSON.parse(inline);
  const file = process.env.FCM_SERVICE_ACCOUNT_FILE;
  if (file && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  return null;
}
function fcmClient() {
  if (fcm !== null) return fcm;
  let credentials = null;
  try { credentials = loadServiceAccount(); } catch { console.error('Account di servizio Firebase non leggibile: notifiche dell\'app disattivate'); }
  if (!credentials?.project_id || !credentials.client_email || !credentials.private_key) { fcm = false; return fcm; }
  fcm = { projectId: credentials.project_id, email: credentials.client_email, pem: credentials.private_key, key: null, token: null, exp: 0 };
  return fcm;
}

// Token di accesso OAuth dell'account di servizio (JWT firmato, valido un'ora).
async function fcmAccessToken(c) {
  if (c.token && Date.now() < c.exp - 60_000) return c.token;
  c.key ||= await importPKCS8(c.pem, 'RS256');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(c.email).setSubject(c.email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(c.key);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(10_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`token OAuth rifiutato (${r.status})`);
  c.token = j.access_token;
  c.exp = Date.now() + (j.expires_in || 3600) * 1000;
  return c.token;
}

export const fcmEnabled = () => !!fcmClient();

// Ritorna 'ok' | 'invalid' (token da eliminare) | 'error'
export async function sendFcm(token, n) {
  const c = fcmClient();
  if (!c) return 'error';
  const alarm = !!n.urgent;
  const message = {
    token,
    notification: { title: n.title, body: n.body },
    data: { kind: String(n.kind || ''), runId: String(n.runId ?? ''), tag: String(n.tag || '') },
    android: {
      priority: 'HIGH',
      ttl: '900s',
      notification: {
        channel_id: alarm ? 'mfa_alarm' : 'mfa_default',
        tag: n.tag || undefined,
        icon: 'ic_stat_mfa',
        color: '#8b7bff',
        sound: alarm ? 'alarm' : 'default',
        notification_priority: alarm ? 'PRIORITY_MAX' : 'PRIORITY_DEFAULT',
        default_vibrate_timings: true,
      },
    },
  };
  try {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${c.projectId}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await fcmAccessToken(c)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) return 'ok';
    const j = await r.json().catch(() => ({}));
    const code = j?.error?.details?.find((d) => d.errorCode)?.errorCode;
    if (r.status === 404 || code === 'UNREGISTERED' || (r.status === 400 && code === 'INVALID_ARGUMENT')) return 'invalid';
    if (r.status === 401) c.token = null;
    console.warn('[fcm] errore', r.status, code || '');
    return 'error';
  } catch (err) {
    console.warn('[fcm] errore', err.message);
    return 'error';
  }
}

// ---------- Speaker Google / Nest ----------
// Cast diretto (sperimentale): il server deve stare nella stessa rete degli
// speaker. L'audio arriva dal servizio di sintesi vocale di Google Traduttore,
// non ufficiale: per un uso stabile meglio Home Assistant.
// Su Cloudflare non è disponibile (il server non è nella rete di casa).
export async function castSpeak(host, text, lang = 'it') {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text.slice(0, 200))}`;
  let castv2;
  try {
    castv2 = (await import('castv2-client')).default;
  } catch {
    return { ok: false, reason: 'Cast diretto non disponibile su questo server: usa Home Assistant' };
  }
  if (!castv2?.Client) return { ok: false, reason: 'Cast diretto non disponibile su questo server: usa Home Assistant' };
  return new Promise((resolve) => {
    const client = new castv2.Client();
    const done = (r) => { try { client.close(); } catch { /* */ } resolve(r); };
    const timer = setTimeout(() => done({ ok: false, reason: 'Timeout dello speaker' }), 15_000);
    client.on('error', (e) => { clearTimeout(timer); done({ ok: false, reason: e.message }); });
    client.connect(host, () => {
      client.launch(castv2.DefaultMediaReceiver, (err, player) => {
        if (err) { clearTimeout(timer); done({ ok: false, reason: err.message }); return; }
        player.load({ contentId: url, contentType: 'audio/mpeg', streamType: 'BUFFERED' }, { autoplay: true }, (e2) => {
          clearTimeout(timer);
          if (e2) { done({ ok: false, reason: e2.message }); return; }
          // Lascia il tempo di riprodurre prima di chiudere la connessione.
          setTimeout(() => done({ ok: true }), 8_000);
        });
      });
    });
  });
}
