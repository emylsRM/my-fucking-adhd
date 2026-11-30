// Prepara app/www per l'app Android: interfaccia (public/ + shared/), indirizzo
// del server dalla variabile MFA_SERVER_URL e ponte nativo compilato con esbuild.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const APP = path.join(ROOT, 'app');
const WWW = path.join(APP, 'www');

fs.rmSync(WWW, { recursive: true, force: true });
// Nell'app l'accesso Google è nativo: il modulo Firebase per browser non serve.
fs.cpSync(path.join(ROOT, 'public'), WWW, { recursive: true, filter: (src) => !src.endsWith('sw.js') && !src.includes(`${path.sep}vendor`) });
fs.cpSync(path.join(ROOT, 'shared'), path.join(WWW, 'shared'), { recursive: true });

const serverUrl = (process.env.MFA_SERVER_URL || '').trim().replace(/\/+$/, '');
if (serverUrl && !/^https:\/\//.test(serverUrl)) throw new Error('MFA_SERVER_URL deve iniziare con https://');
// Le notifiche native si attivano solo se l'APK contiene la configurazione Firebase.
const fcm = fs.existsSync(path.join(APP, 'android', 'app', 'google-services.json'));
const cfgPath = path.join(WWW, 'js', 'config.js');
fs.writeFileSync(cfgPath, fs.readFileSync(cfgPath, 'utf8')
  .replace("export const BUILD = { serverUrl: '', fcm: false };", `export const BUILD = { serverUrl: ${JSON.stringify(serverUrl)}, fcm: ${fcm} };`));

await esbuild.build({
  entryPoints: [path.join(APP, 'src', 'native.js')],
  bundle: true, format: 'iife', minify: true, target: 'es2020',
  outfile: path.join(WWW, 'js', 'native-bundle.js'),
  nodePaths: [path.join(APP, 'node_modules')],
});

const idx = path.join(WWW, 'index.html');
fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8')
  .replace('<link rel="manifest" href="/manifest.webmanifest">\n', '')
  .replace('<script type="module" src="/js/app.js"></script>', '<script src="/js/native-bundle.js"></script>\n  <script type="module" src="/js/app.js"></script>'));
fs.rmSync(path.join(WWW, 'manifest.webmanifest'), { force: true });

// L'indirizzo non va nei log: il repository (e quindi i log delle Actions) può essere pubblico.
console.log(`app/www pronta (${serverUrl ? 'server incluso' : 'server da inserire al primo avvio'}), notifiche FCM: ${fcm ? 'sì' : 'no'}`);
