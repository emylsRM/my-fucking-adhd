// Database SQLite: schema, impostazioni e piccoli helper.
// Il "driver" cambia con l'ambiente: better-sqlite3 sul server Node (db-node.js),
// SQLite dei Durable Objects su Cloudflare (db-do.js). Stessa interfaccia:
// prepare().get/all/run, exec, transaction, pragma.
export let db = null;

export function useDatabase(driver) {
  db = driver;
  initSchema();
  return db;
}

function initSchema() {
db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('parent','child','helper')),
  avatar       TEXT NOT NULL DEFAULT '🦊',
  color        TEXT NOT NULL DEFAULT '#8b7bff',
  pin_hash     TEXT NOT NULL,
  alexa_device TEXT,
  xp           INTEGER NOT NULL DEFAULT 0,
  gems         INTEGER NOT NULL DEFAULT 0,
  plays        INTEGER NOT NULL DEFAULT 1,
  share_mood   INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS quests (
  id           INTEGER PRIMARY KEY,
  assignee_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  icon         TEXT NOT NULL DEFAULT '⭐',
  steps        TEXT NOT NULL DEFAULT '[]',
  time         TEXT NOT NULL,
  days         TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
  duration_min INTEGER NOT NULL DEFAULT 10,
  xp           INTEGER NOT NULL DEFAULT 20,
  repeat_min   INTEGER NOT NULL DEFAULT 5,
  max_nudges   INTEGER NOT NULL DEFAULT 6,
  alexa        INTEGER NOT NULL DEFAULT 1,
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER
);

-- Un "run" è la missione di un giorno preciso.
CREATE TABLE IF NOT EXISTS runs (
  id            INTEGER PRIMARY KEY,
  quest_id      INTEGER NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  assignee_id   INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  day           TEXT NOT NULL,
  due_at        INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'waiting',
  nudges        INTEGER NOT NULL DEFAULT 0,
  next_nudge_at INTEGER,
  snoozed       INTEGER NOT NULL DEFAULT 0,
  escalated     INTEGER NOT NULL DEFAULT 0,
  parent_nudges INTEGER NOT NULL DEFAULT 0,
  next_parent_nudge_at INTEGER,
  steps_done    TEXT NOT NULL DEFAULT '[]',
  claimed_at    INTEGER,
  done_at       INTEGER,
  validated_by  INTEGER,
  xp_awarded    INTEGER NOT NULL DEFAULT 0,
  gems_awarded  INTEGER NOT NULL DEFAULT 0,
  note          TEXT,
  UNIQUE (quest_id, day)
);
CREATE INDEX IF NOT EXISTS runs_day ON runs(day);
CREATE INDEX IF NOT EXISTS runs_status ON runs(status);

CREATE TABLE IF NOT EXISTS rewards (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT '🎁',
  cost        INTEGER NOT NULL DEFAULT 50,
  status      TEXT NOT NULL DEFAULT 'active',   -- active | proposed | archived
  proposed_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS redemptions (
  id         INTEGER PRIMARY KEY,
  reward_id  INTEGER NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  cost       INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | declined
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);

CREATE TABLE IF NOT EXISTS praises (
  id         INTEGER PRIMARY KEY,
  from_id    INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  to_id      INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  seen       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS moods (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  mood       INTEGER NOT NULL,
  shared     INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER REFERENCES members(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  payload    TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

-- Notifiche in-app (sempre registrate, anche se il push non è attivo).
CREATE TABLE IF NOT EXISTS inbox (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  run_id     INTEGER,
  read       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inbox_member ON inbox(member_id, read);

CREATE TABLE IF NOT EXISTS push_subs (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Settimane in cui il mostro è stato ridotto al minimo (forziere già aperto).
CREATE TABLE IF NOT EXISTS weeks (
  week        TEXT PRIMARY KEY,
  calmed_at   INTEGER
);

-- Interventi di persona dei genitori ("gliel'ho dovuto ricordare io").
CREATE TABLE IF NOT EXISTS interventions (
  id         INTEGER PRIMARY KEY,
  run_id     INTEGER REFERENCES runs(id) ON DELETE SET NULL,
  child_id   INTEGER REFERENCES members(id) ON DELETE CASCADE,
  by_id      INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS interventions_time ON interventions(created_at);

-- Storico dei punti del mostro dello stress.
CREATE TABLE IF NOT EXISTS monster_log (
  id         INTEGER PRIMARY KEY,
  delta      INTEGER NOT NULL,
  sp_after   INTEGER NOT NULL,
  reason     TEXT NOT NULL,
  run_id     INTEGER,
  created_at INTEGER NOT NULL
);

-- Evocazioni dei Guardiani (fratelli, nonni...) chiamati in aiuto.
CREATE TABLE IF NOT EXISTS summons (
  id          INTEGER PRIMARY KEY,
  run_id      INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  from_id     INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  guardian_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending',   -- pending | accepted | declined | expired
  created_at  INTEGER NOT NULL,
  answered_at INTEGER
);

-- Token Firebase Cloud Messaging dei telefoni con l'app Android.
CREATE TABLE IF NOT EXISTS fcm_tokens (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  token      TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

-- Accesso Google dall'app Android passando dal browser: codice monouso legato alla
-- sfida PKCE dell'app ('code', pochi minuti) e biglietto per finire l'ingresso ('ticket').
CREATE TABLE IF NOT EXISTS google_handoffs (
  hash        TEXT PRIMARY KEY,                  -- sha256 del codice o del biglietto
  kind        TEXT NOT NULL CHECK (kind IN ('code','ticket')),
  challenge   TEXT,
  uid         TEXT NOT NULL,
  email       TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  picture     TEXT NOT NULL DEFAULT '',
  expires_at  INTEGER NOT NULL
);

-- Richieste di ingresso in famiglia (primo accesso con Google): le approva un genitore.
CREATE TABLE IF NOT EXISTS join_requests (
  id          INTEGER PRIMARY KEY,
  uid         TEXT NOT NULL UNIQUE,              -- utente Firebase
  email       TEXT NOT NULL,
  name        TEXT NOT NULL,
  avatar      TEXT NOT NULL DEFAULT '🦊',
  role        TEXT NOT NULL CHECK (role IN ('parent','child','helper')),
  status      TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | declined
  member_id   INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  decided_at  INTEGER,
  decided_by  INTEGER
);

-- Foto delle missioni (ricodificate dal telefono, cancellate dopo photo_days giorni).
CREATE TABLE IF NOT EXISTS photos (
  name       TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
`);

migrate();
}

// Colonne aggiunte nelle versioni successive (migrazione leggera).
function addColumn(table, column, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
}

function migrate() {
// Ruolo "helper" (Guardiano): i database creati prima lo rifiutano nel CHECK, quindi
// la tabella membri viene ricreata una volta sola con il vincolo aggiornato.
const membersSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'members'").get()?.sql || '';
if (!membersSql.includes("'helper'")) {
  db.pragma('foreign_keys = OFF');
  db.transaction(() => {
    db.exec(membersSql.replace('CREATE TABLE members', 'CREATE TABLE members_new')
      .replace("CHECK (role IN ('parent','child'))", "CHECK (role IN ('parent','child','helper'))"));
    db.exec('INSERT INTO members_new SELECT * FROM members; DROP TABLE members; ALTER TABLE members_new RENAME TO members;');
  })();
  db.pragma('foreign_keys = ON');
}
addColumn('members', 'google_email', 'TEXT');
addColumn('members', 'guardian', 'INTEGER NOT NULL DEFAULT 0');
addColumn('members', 'phone', 'TEXT');
addColumn('runs', 'photo', 'TEXT');
addColumn('runs', 'photo_at', 'INTEGER');
addColumn('members', 'google_device', 'TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS members_google_email ON members(google_email) WHERE google_email IS NOT NULL');
addColumn('members', 'firebase_uid', 'TEXT');
addColumn('members', 'theme', "TEXT NOT NULL DEFAULT 'diario'");
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS members_firebase_uid ON members(firebase_uid) WHERE firebase_uid IS NOT NULL');
}

// ---------- Impostazioni ----------
export const DEFAULT_SETTINGS = {
  family_name: 'La nostra squadra',
  monster_sp: '40',               // punti stress del mostro (0 = minuscolo, 150 = enorme)
  reminder_mode: 'gentle',        // gentle | strict
  quiet_start: '22:45',
  quiet_end: '07:00',
  auto_trust: '1',                // convalida automatica a fine giornata
  alexa_provider: 'none',         // none | voicemonkey | homeassistant | webhook
  alexa_token: '',
  alexa_webhook_url: '',
  google_provider: 'none',        // none | homeassistant | cast | webhook
  google_tts_entity: 'tts.google_translate_it_it',
  google_webhook_url: '',
  ha_url: '',                     // Home Assistant, condiviso da Alexa e Google
  ha_token: '',
  alexa_chime: 'soundbank://soundlibrary/alarms/beeps_and_bloops/bell_02',
  alexa_language: 'it-IT',
  alexa_parent_on_claim: '0',     // annuncia anche sugli speaker del genitore
  monster_name: 'Grumpo',
  photo_days: '7',                // le foto delle missioni si cancellano da sole dopo N giorni
};

export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

export function allSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const { key, value } of db.prepare('SELECT key, value FROM settings').all()) out[key] = value;
  return out;
}

export function logEvent(memberId, type, payload = {}) {
  db.prepare('INSERT INTO events(member_id, type, payload, created_at) VALUES (?, ?, ?, ?)')
    .run(memberId ?? null, type, JSON.stringify(payload), Date.now());
}

export function member(id) {
  return db.prepare('SELECT * FROM members WHERE id = ?').get(id);
}

export function parents() {
  return db.prepare("SELECT * FROM members WHERE role = 'parent'").all();
}
