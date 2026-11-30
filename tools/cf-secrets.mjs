// Raccoglie i segreti del server presenti nell'ambiente (GitHub Actions) in un
// file JSON per `wrangler secret bulk`. Non stampa mai i valori.
import fs from 'node:fs';

const KEYS = ['SETUP_TOKEN', 'VAPID_SUBJECT', 'GOOGLE_CLIENT_ID', 'FIREBASE_WEB_CONFIG', 'FCM_SERVICE_ACCOUNT_JSON', 'ALEXA_TOKEN'];
const out = {};
for (const k of KEYS) if (process.env[k] && process.env[k].trim()) out[k] = process.env[k].trim();
const file = process.argv[2];
if (Object.keys(out).length === 0) {
  fs.writeFileSync(file, '');
} else {
  fs.writeFileSync(file, JSON.stringify(out), { mode: 0o600 });
}
console.log(`Segreti da impostare: ${Object.keys(out).join(', ') || 'nessuno'}`);
