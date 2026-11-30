// Avvio del server.
// I servizi cloud (Railway, Fly.io…) montano il disco dei dati come root. Se il
// processo parte come root, qui si sistemano i permessi della cartella dati e si
// passa subito all'utente senza privilegi ("node" nell'immagine Docker), prima di
// aprire il database. Fuori dai container (npm start) non cambia nulla.
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const RUN_AS = process.env.RUN_AS || 'node';

function lookupUser(name) {
  const line = fs.readFileSync('/etc/passwd', 'utf8').split('\n').find((l) => l.split(':')[0] === name);
  if (!line) return null;
  const [, , uid, gid] = line.split(':');
  return { uid: Number(uid), gid: Number(gid) };
}

function chownTree(dir, uid, gid) {
  fs.lchownSync(dir, uid, gid);
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) chownTree(p, uid, gid);
    else fs.lchownSync(p, uid, gid);
  }
}

if (typeof process.getuid === 'function' && process.getuid() === 0 && RUN_AS !== 'root') {
  const u = lookupUser(RUN_AS);
  if (!u) {
    console.warn(`Attenzione: utente "${RUN_AS}" non trovato, il server gira come root (imposta RUN_AS per cambiarlo).`);
  } else {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    chownTree(DATA_DIR, u.uid, u.gid);
    process.setgroups([u.gid]);
    process.setgid(u.gid);
    process.setuid(u.uid);
  }
}

await import('./index.js');
