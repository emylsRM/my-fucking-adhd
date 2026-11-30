// Servizi Google: verifica dell'accesso con Google, notifiche FCM per l'app
// Android, annunci sugli speaker Google/Nest (Home Assistant o Cast diretto).
import fs from 'node:fs';
import { OAuth2Client, JWT } from 'google-auth-library';
import castv2 from 'castv2-client';

// ---------- Accesso con Google ----------
// GOOGLE_CLIENT_ID = ID client OAuth di tipo "Applicazione web" (lo stesso usato
// dall'app Android come webClientId). Più ID separati da virgola sono ammessi.
const CLIENT_IDS = (process.env.GOOGLE_CLIENT_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const oauth = new OAuth2Client();

export const googleLoginEnabled = () => CLIENT_IDS.length > 0;
export const googleWebClientId = () => CLIENT_IDS[0] || '';

export async function verifyGoogleIdToken(idToken) {
  if (!googleLoginEnabled()) throw Object.assign(new Error('Accesso con Google non configurato sul server'), { status: 501 });
  let payload;
  try {
    const ticket = await oauth.verifyIdToken({ idToken, audience: CLIENT_IDS });
    payload = ticket.getPayload();
  } catch {
    throw Object.assign(new Error('Accesso Google non valido, riprova'), { status: 401 });
  }
  if (!payload?.email || payload.email_verified !== true) {
    throw Object.assign(new Error('L\'email dell\'account Google non è verificata'), { status: 401 });
  }
  return { email: payload.email.toLowerCase(), name: payload.name || '' };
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
  if (!credentials?.project_id) { fcm = false; return fcm; }
  fcm = {
    projectId: credentials.project_id,
    client: new JWT({ email: credentials.client_email, key: credentials.private_key, scopes: ['https://www.googleapis.com/auth/firebase.messaging'] }),
  };
  return fcm;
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
    await c.client.request({
      url: `https://fcm.googleapis.com/v1/projects/${c.projectId}/messages:send`,
      method: 'POST',
      data: { message },
      timeout: 10_000,
    });
    return 'ok';
  } catch (err) {
    const status = err.response?.status;
    const code = err.response?.data?.error?.details?.find((d) => d.errorCode)?.errorCode;
    if (status === 404 || code === 'UNREGISTERED' || (status === 400 && code === 'INVALID_ARGUMENT')) return 'invalid';
    console.warn('[fcm] errore', status || '', err.message);
    return 'error';
  }
}

// ---------- Speaker Google / Nest ----------
// Cast diretto (sperimentale): il server deve stare nella stessa rete degli
// speaker. L'audio arriva dal servizio di sintesi vocale di Google Traduttore,
// non ufficiale: per un uso stabile meglio Home Assistant.
export function castSpeak(host, text, lang = 'it') {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text.slice(0, 200))}`;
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
