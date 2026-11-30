// Foto delle missioni ("ecco il risultato" o "ecco dove sono bloccato").
// L'app le ridimensiona e le ricodifica prima dell'invio (via i metadati EXIF,
// posizione compresa); il server accetta solo JPEG/PNG/WebP veri e le cancella
// dopo pochi giorni.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, getSetting } from './db.js';

const DIR = path.join(process.env.DATA_DIR || path.resolve('data'), 'photos');
fs.mkdirSync(DIR, { recursive: true });

const MAX_BYTES = 2.5 * 1024 * 1024;
export const PHOTO_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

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
  fs.writeFileSync(path.join(DIR, name), buf, { mode: 0o600 });
  if (run.photo && PHOTO_NAME.test(run.photo)) fs.rmSync(path.join(DIR, run.photo), { force: true });
  db.prepare('UPDATE runs SET photo = ?, photo_at = ? WHERE id = ?').run(name, Date.now(), run.id);
  return name;
}

export function photoFile(name) {
  if (!PHOTO_NAME.test(name)) return null;
  const f = path.join(DIR, name);
  return fs.existsSync(f) ? f : null;
}

export function cleanupPhotos(now = Date.now()) {
  const days = Math.max(1, Number(getSetting('photo_days') || 7));
  const old = db.prepare('SELECT id, photo FROM runs WHERE photo IS NOT NULL AND photo_at < ?').all(now - days * 86_400_000);
  for (const r of old) {
    if (PHOTO_NAME.test(r.photo)) fs.rmSync(path.join(DIR, r.photo), { force: true });
    db.prepare('UPDATE runs SET photo = NULL, photo_at = NULL WHERE id = ?').run(r.id);
  }
  return old.length;
}
