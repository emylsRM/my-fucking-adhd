// Driver SQLite per il server Node (Docker, PC di casa, Railway, Fly.io).
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export function openNodeDatabase() {
  const dir = process.env.DATA_DIR || path.resolve('data');
  fs.mkdirSync(dir, { recursive: true });
  const d = new Database(path.join(dir, 'mfadhd.db'));
  d.pragma('journal_mode = WAL');
  d.pragma('foreign_keys = ON');
  return d;
}
