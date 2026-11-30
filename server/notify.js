// Consegna delle notifiche: inbox in-app (sempre), Web Push (browser/PWA),
// FCM (app Android), annunci vocali su Alexa e speaker Google/Nest.
import * as webpush from 'web-push';
import { db, getSetting, setSetting, member } from './db.js';
import { inQuietHours, monthKey } from './time.js';
import { sendFcm, castSpeak } from './google.js';

// ---------- Chiavi VAPID (generate al primo avvio, salvate nel DB) ----------
export function vapidKeys() {
  let pub = process.env.VAPID_PUBLIC_KEY || getSetting('vapid_public');
  let priv = process.env.VAPID_PRIVATE_KEY || getSetting('vapid_private');
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    pub = k.publicKey;
    priv = k.privateKey;
    setSetting('vapid_public', pub);
    setSetting('vapid_private', priv);
  }
  return { pub, priv };
}

// Inizializzate al primo uso: il database è pronto solo dopo l'avvio del server.
let vapidReady = false;
function ensureVapid() {
  if (vapidReady) return;
  const { pub, priv } = vapidKeys();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@mfadhd.example', pub, priv);
  vapidReady = true;
}
export const vapidPublicKey = () => vapidKeys().pub;

async function sendWebPush(memberId, payload) {
  ensureVapid();
  const subs = db.prepare('SELECT * FROM push_subs WHERE member_id = ?').all(memberId);
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 900, urgency: payload.urgent ? 'high' : 'normal', timeout: 10_000 },
      );
    } catch (err) {
      if (err instanceof webpush.WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
        db.prepare('DELETE FROM push_subs WHERE id = ?').run(s.id); // iscrizione scaduta
      } else {
        console.warn('[push] errore', err.statusCode || '', err.message);
      }
    }
  }));
}

async function sendAppPush(memberId, payload) {
  const tokens = db.prepare('SELECT * FROM fcm_tokens WHERE member_id = ?').all(memberId);
  await Promise.all(tokens.map(async (t) => {
    if ((await sendFcm(t.token, payload)) === 'invalid') db.prepare('DELETE FROM fcm_tokens WHERE id = ?').run(t.id);
  }));
}

// ---------- Voce: Alexa ----------
function bumpUsage() {
  const key = `alexa_count_${monthKey()}`;
  setSetting(key, Number(getSetting(key) || 0) + 1);
}

const haBase = () => (getSetting('ha_url') || '').replace(/\/+$/, '');
const haToken = () => process.env.HA_TOKEN || getSetting('ha_token');

async function postJson(url, body, token) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return { ok: false, reason: `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { ok: true };
}

async function alexaSpeak(device, speech) {
  const provider = getSetting('alexa_provider');
  if (!provider || provider === 'none') return { ok: false, reason: 'Alexa non configurata' };
  if (!device) return { ok: false, reason: 'Nessun dispositivo Alexa associato' };
  const token = process.env.ALEXA_TOKEN || getSetting('alexa_token');
  try {
    let r;
    if (provider === 'voicemonkey') {
      // Voice Monkey API v3: https://voicemonkey.io/docs/api/announcement
      r = await postJson('https://api-v3.voicemonkey.io/announce', {
        token, device, speech,
        language: getSetting('alexa_language') || 'it-IT',
        chime: getSetting('alexa_chime') || undefined,
        no_bg: 'true',
      });
      bumpUsage();
    } else if (provider === 'homeassistant') {
      // Alexa Media Player: device = nome del servizio notify (es. alexa_media_cameretta)
      r = await postJson(`${haBase()}/api/services/notify/${encodeURIComponent(device)}`,
        { message: speech, data: { type: 'announce' } }, haToken() || token);
    } else if (provider === 'webhook') {
      r = await postJson(getSetting('alexa_webhook_url'), { platform: 'alexa', device, speech }, token);
    } else {
      r = { ok: false, reason: `Provider sconosciuto: ${provider}` };
    }
    if (!r.ok) console.warn('[alexa]', r.reason);
    return r;
  } catch (err) {
    console.warn('[alexa] errore', err.message);
    return { ok: false, reason: err.message };
  }
}

// ---------- Voce: Google / Nest ----------
async function googleSpeak(device, speech) {
  const provider = getSetting('google_provider');
  if (!provider || provider === 'none') return { ok: false, reason: 'Speaker Google non configurati' };
  if (!device) return { ok: false, reason: 'Nessuno speaker Google associato' };
  try {
    let r;
    if (provider === 'homeassistant') {
      // Integrazione Google Cast di Home Assistant + azione tts.speak
      r = await postJson(`${haBase()}/api/services/tts/speak`, {
        entity_id: getSetting('google_tts_entity') || 'tts.google_translate_it_it',
        media_player_entity_id: device,
        message: speech,
        cache: true,
      }, haToken());
    } else if (provider === 'cast') {
      r = await castSpeak(device, speech, (getSetting('alexa_language') || 'it-IT').slice(0, 2));
    } else if (provider === 'webhook') {
      r = await postJson(getSetting('google_webhook_url'), { platform: 'google', device, speech }, haToken());
    } else {
      r = { ok: false, reason: `Provider sconosciuto: ${provider}` };
    }
    if (!r.ok) console.warn('[google]', r.reason);
    return r;
  } catch (err) {
    console.warn('[google] errore', err.message);
    return { ok: false, reason: err.message };
  }
}

// Annuncio vocale su tutti gli speaker associati al membro.
export async function speak(m, speech, { force = false } = {}) {
  if (!force && inQuietHours(Date.now(), getSetting('quiet_start'), getSetting('quiet_end'))) {
    return { alexa: { ok: false, reason: 'Orario di silenzio' }, google: { ok: false, reason: 'Orario di silenzio' } };
  }
  const [alexa, google] = await Promise.all([alexaSpeak(m.alexa_device, speech), googleSpeak(m.google_device, speech)]);
  return { alexa, google };
}

export function alexaUsage() {
  return Number(getSetting(`alexa_count_${monthKey()}`) || 0);
}

// ---------- API unica ----------
// notify(memberId, { kind, title, body, runId, speech, urgent, actions, requireInteraction })
export async function notify(memberId, n) {
  const m = member(memberId);
  if (!m) return;
  db.prepare('INSERT INTO inbox(member_id, kind, title, body, run_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(memberId, n.kind, n.title, n.body, n.runId ?? null, Date.now());
  const payload = {
    title: n.title,
    body: n.body,
    kind: n.kind,
    runId: n.runId ?? null,
    tag: n.runId ? `run-${n.runId}-${n.kind}` : n.kind,
    actions: n.actions || [],
    urgent: !!n.urgent,
    requireInteraction: !!n.requireInteraction,
  };
  // La voce non blocca il motore: uno speaker lento non deve ritardare gli altri promemoria.
  if (n.speech) speak(m, n.speech).catch(() => {});
  await Promise.allSettled([sendWebPush(memberId, payload), sendAppPush(memberId, payload)]);
}
