// Foto delle missioni ("ecco il risultato" o "ecco dove sono bloccato").
// L'app le ridimensiona e le ricodifica prima dell'invio (via i metadati EXIF,
// posizione compresa); il server accetta solo JPEG/PNG/WebP veri, le salva nel
// database (funziona uguale su un server di casa e su Cloudflare) e le cancella
// dopo pochi giorni.
import crypto from 'node:crypto';
import { db, getSetting } from './db.js';

// Sotto i 2 MB per riga dello storage di Cloudflare; il telefono di solito ne manda 200–400 KB.
const MAX_BYTES = 1.9 * 1024 * 1024;
export const PHOTO_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

export function savePhoto(run, dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) throw Object.assign(new Error('Foto non valida'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES) throw Object.assign(new Error('Foto troppo grande'), { status: 413 });
  const ext = sniff(buf);
  if (!ext) throw Object.assign(new Error('Formato non supportato'), { status: 400 });
  const name = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  const now = Date.now();
  db.transaction(() => {
    db.prepare('INSERT INTO photos(name, mime, data, created_at) VALUES (?, ?, ?, ?)').run(name, MIME[ext], buf, now);
    if (run.photo && PHOTO_NAME.test(run.photo)) db.prepare('DELETE FROM photos WHERE name = ?').run(run.photo);
    db.prepare('UPDATE runs SET photo = ?, photo_at = ? WHERE id = ?').run(name, now, run.id);
  })();
  return name;
}

// { mime, data } oppure null
export function photoData(name) {
  if (!PHOTO_NAME.test(String(name))) return null;
  const row = db.prepare('SELECT mime, data FROM photos WHERE name = ?').get(name);
  return row ? { mime: row.mime, data: Buffer.from(row.data) } : null;
}

export function cleanupPhotos(now = Date.now()) {
  const days = Math.max(1, Number(getSetting('photo_days') || 7));
  const limit = now - days * 86_400_000;
  const old = db.prepare('SELECT id, photo FROM runs WHERE photo IS NOT NULL AND photo_at < ?').all(limit);
  db.transaction(() => {
    for (const r of old) {
      db.prepare('DELETE FROM photos WHERE name = ?').run(r.photo);
      db.prepare('UPDATE runs SET photo = NULL, photo_at = NULL WHERE id = ?').run(r.id);
    }
    db.prepare('DELETE FROM photos WHERE created_at < ?').run(limit);
  })();
  return old.length;
}
