// API REST dell'app.
import express from 'express';
import crypto from 'node:crypto';
import { db, allSettings, setSetting, logEvent, member, DEFAULT_SETTINGS } from './db.js';
import {
  hashPin, verifyPin, createSession, destroySession, requireAuth, requireParent,
  loginAllowed, loginFailed, loginSucceeded,
} from './auth.js';
import * as E from './engine.js';
import { notify, speak, alexaUsage, vapidPublicKey } from './notify.js';
import { verifyGoogleIdToken, googleWebClientId, fcmEnabled, verifyFirebaseIdToken, firebaseWebConfig } from './google.js';
import { dayKey, weekKey, weekDays, addDays, atTime } from './time.js';
import { levelInfo, computeStreak, computeBadges, MONSTER } from '../shared/game.js';
import { validTheme, THEME_IDS } from '../shared/themes.js';
import { seedFamily, insertQuest, QUEST_TEMPLATES } from './seed.js';
import { savePhoto, photoData } from './photos.js';

export const api = express.Router();

// ---------- Validazione input ----------
const str = (v, max = 80) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
const int = (v, min, max) => (Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : null);
const hhmm = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
const bad = (msg) => E.httpError(400, msg);
const childPin = (v) => (typeof v === 'string' && /^\d{4,8}$/.test(v) ? v : null);
const parentPin = (v) => (typeof v === 'string' && v.length >= 6 && v.length <= 128 ? v : null);
const phoneNum = (v) => { const p = String(v || '').replace(/[\s().-]/g, ''); return /^\+?\d{8,15}$/.test(p) ? p : null; };
const email = (v) => (typeof v === 'string' && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v.trim()) ? v.trim().toLowerCase() : null);
const COLORS = ['#8b7bff', '#2fd3b5', '#ffb84d', '#ff6b8b', '#4db5ff', '#a3e05a'];

// ---------- Setup iniziale ----------
// Online il server è raggiungibile da chiunque finché la famiglia non è creata:
// codice da 64 bit, non indovinabile per tentativi. Se non lo scegli tu con
// SETUP_TOKEN viene generato una volta e salvato (su Cloudflare il server si
// riavvia spesso e il codice deve restare lo stesso).
export function setupToken() {
  if (process.env.SETUP_TOKEN) return process.env.SETUP_TOKEN.trim().toUpperCase();
  let t = db.prepare("SELECT value FROM settings WHERE key = 'setup_token'").get()?.value;
  if (!t) {
    t = crypto.randomBytes(8).toString('hex').toUpperCase();
    db.prepare("INSERT INTO settings(key, value) VALUES ('setup_token', ?)").run(t);
  }
  return t;
}
const needsSetup = () => db.prepare('SELECT COUNT(*) c FROM members').get().c === 0;

api.get('/status', (_req, res) => {
  res.json({
    needsSetup: needsSetup(),
    family: allSettings().family_name,
    members: db.prepare('SELECT id, name, role, avatar, color FROM members ORDER BY role DESC, id').all(),
    googleClientId: googleWebClientId(),
    firebase: firebaseWebConfig(),
    fcm: fcmEnabled(),
  });
});

api.post('/setup', (req, res) => {
  if (!needsSetup()) throw E.httpError(409, 'Configurazione già completata');
  const b = req.body || {};
  const tok = String(b.token || '').trim().toUpperCase();
  const expected = setupToken();
  if (tok.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(expected))) {
    throw E.httpError(403, 'Codice di configurazione errato (lo trovi nel log del server)');
  }
  const pName = str(b.parent?.name, 30), cName = str(b.child?.name, 30);
  const pPin = parentPin(b.parent?.pin), cPin = childPin(b.child?.pin);
  if (!pName || !cName) throw bad('Inserisci i nomi');
  if (!pPin) throw bad('La password del genitore deve avere almeno 6 caratteri');
  if (!cPin) throw bad('Il PIN del ragazzo deve avere da 4 a 8 cifre');
  const now = Date.now();
  const ins = db.prepare('INSERT INTO members(name, role, avatar, color, pin_hash, google_email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const ids = db.transaction(() => {
    const p = ins.run(pName, 'parent', str(b.parent.avatar, 8) || '🦉', COLORS[2], hashPin(pPin), email(b.parent.google_email), now).lastInsertRowid;
    const c = ins.run(cName, 'child', str(b.child.avatar, 8) || '🦊', COLORS[0], hashPin(cPin), email(b.child.google_email), now).lastInsertRowid;
    if (str(b.family_name, 40)) setSetting('family_name', str(b.family_name, 40));
    if (b.seed !== false) seedFamily(Number(c), Number(p));
    db.prepare("DELETE FROM settings WHERE key = 'setup_token'").run();
    return { p: Number(p), c: Number(c) };
  })();
  res.json({ ok: true, token: createSession(res, req, ids.p) });
});

// ---------- Accesso ----------
api.post('/login', (req, res) => {
  const id = int(req.body?.member_id, 1, 1e9);
  const key = `${req.ip}|${id}`;
  const allowed = loginAllowed(key);
  if (!allowed.ok) throw E.httpError(429, `Troppi tentativi: riprova tra ${allowed.wait} secondi`);
  const m = id && member(id);
  if (!m || !verifyPin(String(req.body?.pin ?? ''), m.pin_hash)) {
    loginFailed(key);
    throw E.httpError(401, 'PIN non corretto');
  }
  loginSucceeded(key);
  res.json({ ok: true, token: createSession(res, req, m.id) });
});

// Accesso con Google: l'email verificata deve essere associata a un profilo.
api.post('/auth/google', async (req, res) => {
  const key = `${req.ip}|google`;
  const allowed = loginAllowed(key);
  if (!allowed.ok) throw E.httpError(429, `Troppi tentativi: riprova tra ${allowed.wait} secondi`);
  const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
  if (!credential || credential.length > 4096) throw bad('Credenziale mancante');
  const g = await verifyGoogleIdToken(credential);
  const m = db.prepare('SELECT * FROM members WHERE google_email = ?').get(g.email);
  if (!m) {
    loginFailed(key);
    throw E.httpError(403, `L'account ${g.email} non è collegato a nessun profilo: un genitore può aggiungerlo in Famiglia`);
  }
  loginSucceeded(key);
  res.json({ ok: true, token: createSession(res, req, m.id), member: { id: m.id, name: m.name } });
});

// ---------- Accesso con Google (Firebase) e ingresso in famiglia ----------
const ROLE_LABEL = { parent: 'genitore', child: 'figlio/a con le missioni', helper: 'Guardiano (fratello o sorella)' };
const idTokenOf = (req) => {
  const t = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
  if (!t || t.length > 4096) throw bad('Accesso Google mancante');
  return t;
};

async function firebaseUser(req) {
  const key = `${req.ip}|firebase`;
  const allowed = loginAllowed(key);
  if (!allowed.ok) throw E.httpError(429, `Troppi tentativi: riprova tra ${allowed.wait} secondi`);
  try {
    const t = idTokenOf(req);
    return t.startsWith(TICKET_PREFIX) ? ticketUser(t) : await verifyFirebaseIdToken(t);
  } catch (e) {
    loginFailed(key);
    throw e;
  }
}

// ---------- Accesso Google dell'app Android (passando dal browser) ----------
// L'app apre /accesso-app.html in una scheda di Chrome con la sfida PKCE (sha256 di un
// segreto che resta nel telefono). La pagina fa entrare con Google, il server verifica
// il token Firebase e lascia un codice monouso che torna all'app; solo l'app che conosce
// il segreto può riscattarlo. Così non servono SHA-1 né google-services.json.
const TICKET_PREFIX = 'mfat_';
const CODE_TTL = 5 * 60_000;
const TICKET_TTL = 24 * 3600_000;
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const B64URL_43 = /^[A-Za-z0-9_-]{43}$/;

function ticketUser(t) {
  const row = t.length < 80 && db.prepare("SELECT * FROM google_handoffs WHERE hash = ? AND kind = 'ticket' AND expires_at > ?").get(b64url(sha(t)), Date.now());
  if (!row) throw E.httpError(401, 'Accesso scaduto: rientra con Google');
  return { uid: row.uid, email: row.email, name: row.name, picture: row.picture };
}

api.post('/auth/handoff', async (req, res) => {
  if (needsSetup()) throw E.httpError(409, 'La famiglia non è ancora stata creata');
  const challenge = String(req.body?.challenge || '');
  if (!B64URL_43.test(challenge)) throw bad('Richiesta non valida: riapri l\'accesso dall\'app');
  if (String(req.body?.idToken || '').startsWith(TICKET_PREFIX)) throw bad('Serve l\'accesso con Google');
  const g = await firebaseUser(req);
  const code = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO google_handoffs(hash, kind, challenge, uid, email, name, picture, expires_at)
              VALUES (?, 'code', ?, ?, ?, ?, ?, ?)`)
    .run(b64url(sha(code)), challenge, g.uid, g.email, g.name.slice(0, 80), g.picture.slice(0, 1000), Date.now() + CODE_TTL);
  res.json({ ok: true, code });
});

api.post('/auth/handoff/redeem', (req, res) => {
  const key = `${req.ip}|handoff`;
  const allowed = loginAllowed(key);
  if (!allowed.ok) throw E.httpError(429, `Troppi tentativi: riprova tra ${allowed.wait} secondi`);
  const code = String(req.body?.code || '');
  const verifier = String(req.body?.verifier || '');
  const hash = B64URL_43.test(code) ? b64url(sha(code)) : '';
  const row = hash && db.prepare("SELECT * FROM google_handoffs WHERE hash = ? AND kind = 'code'").get(hash);
  if (row) db.prepare('DELETE FROM google_handoffs WHERE hash = ?').run(hash);
  const proof = Buffer.from(b64url(sha(verifier)));
  const ok = row && row.expires_at > Date.now() && /^[A-Za-z0-9_-]{43,128}$/.test(verifier) &&
    proof.length === Buffer.byteLength(row.challenge) && crypto.timingSafeEqual(proof, Buffer.from(row.challenge));
  if (!ok) {
    loginFailed(key);
    throw E.httpError(401, 'Accesso Google scaduto o non valido: riprova');
  }
  loginSucceeded(key);
  const g = { uid: row.uid, email: row.email, name: row.name, picture: row.picture };
  const m = linkedMember(g);
  if (m) return res.json({ ok: true, token: createSession(res, req, m.id), member: { id: m.id, name: m.name } });
  // Non ancora in squadra: biglietto per "Chi sei?" (richiesta, attesa, collegamento al profilo).
  const ticket = TICKET_PREFIX + crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO google_handoffs(hash, kind, uid, email, name, picture, expires_at) VALUES (?, 'ticket', ?, ?, ?, ?, ?)`)
    .run(b64url(sha(ticket)), g.uid, g.email, g.name, g.picture, Date.now() + TICKET_TTL);
  res.json({ ...joinInfo(g), ticket });
});

// Profilo già collegato a questo account Google? (anche solo per email, dalle versioni precedenti)
function linkedMember(g) {
  let m = db.prepare('SELECT * FROM members WHERE firebase_uid = ?').get(g.uid);
  if (!m) {
    m = db.prepare('SELECT * FROM members WHERE google_email = ? AND firebase_uid IS NULL').get(g.email);
    if (m) db.prepare('UPDATE members SET firebase_uid = ? WHERE id = ?').run(g.uid, m.id);
  }
  return m || null;
}

function joinInfo(g) {
  const r = db.prepare('SELECT * FROM join_requests WHERE uid = ?').get(g.uid);
  return {
    ok: true, needsJoin: true,
    profile: { name: g.name, email: g.email, picture: g.picture },
    request: r ? { status: r.status, role: r.role, name: r.name } : null,
    // Per "Ho già un profilo": solo i profili non ancora collegati a un account Google.
    profiles: db.prepare('SELECT id, name, role, avatar FROM members WHERE firebase_uid IS NULL ORDER BY role DESC, id').all(),
  };
}

api.post('/auth/firebase', async (req, res) => {
  if (needsSetup()) throw E.httpError(409, 'La famiglia non è ancora stata creata');
  const g = await firebaseUser(req);
  const m = linkedMember(g);
  if (!m) return res.json(joinInfo(g));
  res.json({ ok: true, token: createSession(res, req, m.id), member: { id: m.id, name: m.name } });
});

// "Chi sei?": richiesta di ingresso con il ruolo scelto, da approvare da un genitore.
api.post('/join/request', async (req, res) => {
  const g = await firebaseUser(req);
  if (linkedMember(g)) throw E.httpError(409, 'Questo account è già in famiglia: rientra con Google');
  const b = req.body || {};
  const role = ['parent', 'child', 'helper'].includes(b.role) ? b.role : null;
  const name = str(b.name, 30);
  if (!role) throw bad('Scegli chi sei');
  if (!name) throw bad('Scrivi il tuo nome');
  const pending = db.prepare("SELECT COUNT(*) c FROM join_requests WHERE status = 'pending' AND uid != ?").get(g.uid).c;
  if (pending >= 10) throw E.httpError(429, 'Ci sono già molte richieste in attesa: chiedi a un genitore di guardarle');
  const avatar = str(b.avatar, 8) || (role === 'helper' ? '🐺' : role === 'parent' ? '🦉' : '🦊');
  db.prepare(`INSERT INTO join_requests(uid, email, name, avatar, role, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)
              ON CONFLICT(uid) DO UPDATE SET email = excluded.email, name = excluded.name, avatar = excluded.avatar,
              role = excluded.role, status = 'pending', member_id = NULL, created_at = excluded.created_at, decided_at = NULL, decided_by = NULL`)
    .run(g.uid, g.email, name, avatar, role, Date.now());
  logEvent(null, 'join_request', { role });
  for (const p of db.prepare("SELECT id FROM members WHERE role = 'parent'").all()) {
    await notify(p.id, { kind: 'join', title: '🆕 Qualcuno vuole entrare in squadra', body: `${name} (${g.email}) chiede di entrare come ${ROLE_LABEL[role]}. Decidi dalla Plancia.`, urgent: false });
  }
  res.json({ ok: true, status: 'pending' });
});

// Il telefono in attesa chiede ogni tanto: appena un genitore accoglie, entra.
api.post('/join/status', async (req, res) => {
  const g = await firebaseUser(req);
  const m = linkedMember(g);
  if (m) return res.json({ ok: true, status: 'approved', token: createSession(res, req, m.id) });
  const r = db.prepare('SELECT status FROM join_requests WHERE uid = ?').get(g.uid);
  res.json({ ok: true, status: r?.status || 'none' });
});

// "Ho già un profilo": collega Google a un profilo esistente dimostrando di conoscerne il PIN.
api.post('/join/link', async (req, res) => {
  const g = await firebaseUser(req);
  if (linkedMember(g)) throw E.httpError(409, 'Questo account è già collegato');
  const id = int(req.body?.member_id, 1, 1e9);
  const key = `${req.ip}|${id}`;
  const allowed = loginAllowed(key);
  if (!allowed.ok) throw E.httpError(429, `Troppi tentativi: riprova tra ${allowed.wait} secondi`);
  const m = id && member(id);
  if (!m || m.firebase_uid || !verifyPin(String(req.body?.pin ?? ''), m.pin_hash)) {
    loginFailed(key);
    throw E.httpError(401, 'PIN non corretto');
  }
  loginSucceeded(key);
  const other = db.prepare('SELECT id FROM members WHERE google_email = ? AND id != ?').get(g.email, m.id);
  db.transaction(() => {
    db.prepare('UPDATE members SET firebase_uid = ?, google_email = ? WHERE id = ?').run(g.uid, other ? m.google_email : g.email, m.id);
    db.prepare('DELETE FROM join_requests WHERE uid = ?').run(g.uid);
  })();
  logEvent(m.id, 'google_linked', {});
  res.json({ ok: true, token: createSession(res, req, m.id), member: { id: m.id, name: m.name } });
});

api.post('/join/cancel', async (req, res) => {
  const g = await firebaseUser(req);
  db.prepare("DELETE FROM join_requests WHERE uid = ? AND status != 'approved'").run(g.uid);
  res.json({ ok: true });
});

// Il genitore accoglie: nuovo profilo con il ruolo scelto, oppure collegamento a un profilo esistente.
api.post('/join-requests/:id/approve', requireParent, (req, res) => {
  const r = db.prepare("SELECT * FROM join_requests WHERE id = ? AND status = 'pending'").get(int(req.params.id, 1, 1e12));
  if (!r) throw E.httpError(404, 'Richiesta non trovata');
  const b = req.body || {};
  if (db.prepare('SELECT 1 FROM members WHERE firebase_uid = ?').get(r.uid)) throw E.httpError(409, 'Account già collegato');
  let memberId;
  if (b.member_id) {
    const m = member(int(b.member_id, 1, 1e9));
    if (!m) throw E.httpError(404, 'Profilo non trovato');
    if (m.firebase_uid) throw bad(`${m.name} ha già un account Google collegato`);
    const emailFree = !db.prepare('SELECT 1 FROM members WHERE google_email = ? AND id != ?').get(r.email, m.id);
    db.prepare('UPDATE members SET firebase_uid = ?, google_email = ? WHERE id = ?').run(r.uid, emailFree ? r.email : m.google_email, m.id);
    memberId = m.id;
  } else {
    const role = ['parent', 'child', 'helper'].includes(b.role) ? b.role : r.role;
    if (db.prepare('SELECT 1 FROM members WHERE google_email = ?').get(r.email)) throw bad('Questa email è già collegata a un altro profilo');
    const count = db.prepare('SELECT COUNT(*) c FROM members').get().c;
    // Niente PIN: si entra con Google. Un genitore può impostarne uno dopo, da Famiglia.
    const pinHash = hashPin(crypto.randomBytes(24).toString('base64'));
    memberId = Number(db.prepare(`INSERT INTO members(name, role, avatar, color, pin_hash, plays, google_email, firebase_uid, guardian, created_at)
                                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(r.name, role, r.avatar, COLORS[count % COLORS.length], pinHash, role === 'helper' ? 0 : 1, r.email, r.uid, role === 'helper' ? 1 : 0, Date.now())
      .lastInsertRowid);
  }
  db.prepare("UPDATE join_requests SET status = 'approved', member_id = ?, decided_at = ?, decided_by = ? WHERE id = ?")
    .run(memberId, Date.now(), req.user.id, r.id);
  logEvent(req.user.id, 'join_approved', { member: memberId });
  res.json({ ok: true, member_id: memberId });
});

api.post('/join-requests/:id/decline', requireParent, (req, res) => {
  const info = db.prepare("UPDATE join_requests SET status = 'declined', decided_at = ?, decided_by = ? WHERE id = ? AND status = 'pending'")
    .run(Date.now(), req.user.id, int(req.params.id, 1, 1e12));
  if (!info.changes) throw E.httpError(404, 'Richiesta non trovata');
  res.json({ ok: true });
});

api.post('/logout', (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

// ---------- Stato completo per la schermata ----------
function runDto(r) {
  const q = db.prepare('SELECT * FROM quests WHERE id = ?').get(r.quest_id);
  const a = member(r.assignee_id);
  return {
    id: r.id, day: r.day, status: r.status, due_at: r.due_at, nudges: r.nudges, snoozed: !!r.snoozed,
    claimed_at: r.claimed_at, done_at: r.done_at, note: r.note, xp_awarded: r.xp_awarded,
    steps_done: JSON.parse(r.steps_done), escalated: !!r.escalated, photo: r.photo || null, photo_at: r.photo_at || null,
    quest_id: q.id, title: q.title, icon: q.icon, steps: JSON.parse(q.steps), time: q.time,
    duration_min: q.duration_min, xp: q.xp, repeat_min: q.repeat_min,
    assignee: { id: a.id, name: a.name, avatar: a.avatar, color: a.color, role: a.role },
  };
}

function playerStats(m) {
  const wk = weekKey();
  const days = weekDays(wk);
  const weekXp = db.prepare(`SELECT COALESCE(SUM(xp_awarded),0) s FROM runs WHERE assignee_id = ? AND day BETWEEN ? AND ?`)
    .get(m.id, days[0], days[6]).s;
  const streak = computeStreak(E.streakInput(m.id), (d) => weekKey(d));
  return { weekXp, streak: streak.streak, shieldsUsed: streak.shieldsUsed };
}

function badgesFor(m) {
  const count = (type) => db.prepare('SELECT COUNT(*) c FROM events WHERE member_id = ? AND type = ?').get(m.id, type).c;
  const onTime = db.prepare(`SELECT COUNT(*) c FROM runs r JOIN quests q ON q.id = r.quest_id
                             WHERE r.assignee_id = ? AND r.status = 'done' AND r.claimed_at IS NOT NULL
                             AND r.claimed_at <= r.due_at + q.repeat_min * 60000`).get(m.id).c;
  return computeBadges({
    done: db.prepare(`SELECT COUNT(*) c FROM runs WHERE assignee_id = ? AND status = 'done'`).get(m.id).c,
    onTime,
    streak: playerStats(m).streak,
    calmedWeeks: db.prepare('SELECT COUNT(*) c FROM weeks WHERE calmed_at IS NOT NULL').get().c,
    helpCount: count('help'),
    breathCount: count('breathe'),
    proposals: db.prepare('SELECT COUNT(*) c FROM rewards WHERE proposed_by = ?').get(m.id).c,
    summons: db.prepare('SELECT COUNT(*) c FROM summons WHERE from_id = ?').get(m.id).c,
    guarded: db.prepare("SELECT COUNT(*) c FROM summons WHERE guardian_id = ? AND status = 'accepted'").get(m.id).c,
  });
}

// Missioni completate senza nessun intervento di persona dei genitori.
function autonomyCount(memberId, fromDay, toDay) {
  return db.prepare(`SELECT COUNT(*) c FROM runs r WHERE r.assignee_id = ? AND r.status = 'done' AND r.day BETWEEN ? AND ?
                     AND NOT EXISTS (SELECT 1 FROM interventions i WHERE i.run_id = r.id)`).get(memberId, fromDay, toDay).c;
}

function publicMember(m, full = false) {
  const base = { id: m.id, name: m.name, role: m.role, avatar: m.avatar, color: m.color, plays: !!m.plays,
    xp: m.xp, gems: m.gems, level: levelInfo(m.xp), guardian: E.isGuardian(m), phone: m.phone || '' };
  if (full) Object.assign(base, { alexa_device: m.alexa_device || '', google_device: m.google_device || '', google_email: m.google_email || '', share_mood: !!m.share_mood, google_linked: !!m.firebase_uid });
  return base;
}

api.get('/state', requireAuth, (req, res) => {
  E.syncState();
  const me = member(req.user.id);
  const today = dayKey();
  const all = db.prepare('SELECT * FROM members ORDER BY role DESC, id').all();
  const players = all.filter((m) => m.role === 'child' || m.plays);
  const myRuns = db.prepare('SELECT * FROM runs WHERE assignee_id = ? AND day = ? ORDER BY due_at').all(me.id, today).map(runDto);
  const openClaims = db.prepare(`SELECT * FROM runs WHERE status = 'claimed' AND day >= ? ORDER BY claimed_at`).all(addDays(today, -1));
  const toValidate = openClaims.filter((r) => E.canValidate(me, r)).map(runDto);
  const s = allSettings();

  const state = {
    today,
    me: { ...publicMember(me, true), ...playerStats(me) },
    theme: validTheme(me.theme),
    family: s.family_name,
    reminderMode: s.reminder_mode,
    vapidPublicKey: vapidPublicKey(),
    members: all.map((m) => ({ ...publicMember(m, me.role === 'parent'), ...(m.role === 'child' || m.plays ? playerStats(m) : {}) })),
    leaderboard: players.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, ...playerStats(m) }))
      .sort((a, b) => b.weekXp - a.weekXp),
    runs: myRuns,
    toValidate,
    monster: E.monsterState(),
    autonomyWeek: autonomyCount(me.id, weekDays(weekKey(today))[0], today),
    badges: badgesFor(me),
    praises: db.prepare(`SELECT p.id, p.text, p.created_at, m.name from_name, m.avatar from_avatar
                         FROM praises p JOIN members m ON m.id = p.from_id
                         WHERE p.to_id = ? AND p.seen = 0 ORDER BY p.id DESC LIMIT 5`).all(me.id),
    rewards: db.prepare(`SELECT * FROM rewards WHERE status = 'active' ORDER BY cost`).all(),
    myProposals: db.prepare(`SELECT * FROM rewards WHERE status = 'proposed' AND proposed_by = ?`).all(me.id),
    myRedemptions: db.prepare(`SELECT r.*, w.title, w.icon FROM redemptions r JOIN rewards w ON w.id = r.reward_id
                               WHERE r.member_id = ? ORDER BY r.id DESC LIMIT 10`).all(me.id),
    inboxLast: db.prepare('SELECT COALESCE(MAX(id),0) m FROM inbox WHERE member_id = ?').get(me.id).m,
    guardians: all.filter((m) => m.id !== me.id && E.isGuardian(m))
      .map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, phone: m.phone || '' })),
    summonsForMe: db.prepare(`SELECT s.*, m.name from_name, m.avatar from_avatar, m.phone from_phone FROM summons s
                              JOIN members m ON m.id = s.from_id JOIN runs r ON r.id = s.run_id
                              WHERE s.guardian_id = ? AND s.status IN ('pending','accepted') AND r.day = ? AND r.status = 'help'
                              ORDER BY s.id DESC`).all(me.id, today)
      .map((x) => ({ ...x, run: runDto(E.runById(x.run_id)) })),
    mySummons: db.prepare(`SELECT s.id, s.run_id, s.status, s.created_at, m.name guardian_name, m.avatar guardian_avatar, m.phone guardian_phone
                           FROM summons s JOIN members m ON m.id = s.guardian_id JOIN runs r ON r.id = s.run_id
                           WHERE s.from_id = ? AND r.day = ? ORDER BY s.id DESC`).all(me.id, today),
  };

  if (me.role === 'parent') {
    const wk = weekDays(weekKey(today));
    state.parent = {
      joinRequests: db.prepare("SELECT id, email, name, avatar, role, created_at FROM join_requests WHERE status = 'pending' ORDER BY id").all(),
      help: db.prepare(`SELECT * FROM runs WHERE status = 'help' AND day = ?`).all(today).map((r) => ({
        ...runDto(r),
        summon: db.prepare(`SELECT s.status, m.name guardian_name, m.avatar guardian_avatar FROM summons s JOIN members m ON m.id = s.guardian_id
                            WHERE s.run_id = ? ORDER BY s.id DESC LIMIT 1`).get(r.id) || null,
      })),
      escalated: db.prepare(`SELECT * FROM runs WHERE status = 'active' AND escalated = 1 AND day = ?`).all(today).map(runDto),
      todayAll: db.prepare('SELECT * FROM runs WHERE day = ? ORDER BY due_at').all(today).map(runDto),
      redemptions: db.prepare(`SELECT r.*, w.title, w.icon, m.name member_name, m.avatar member_avatar
                               FROM redemptions r JOIN rewards w ON w.id = r.reward_id JOIN members m ON m.id = r.member_id
                               WHERE r.status = 'pending' ORDER BY r.id`).all(),
      proposals: db.prepare(`SELECT w.*, m.name member_name, m.avatar member_avatar FROM rewards w
                             LEFT JOIN members m ON m.id = w.proposed_by WHERE w.status = 'proposed'`).all(),
      moods: db.prepare(`SELECT o.mood, o.created_at, m.name, m.avatar FROM moods o JOIN members m ON m.id = o.member_id
                         WHERE o.shared = 1 AND o.created_at > ? ORDER BY o.id DESC LIMIT 20`).all(Date.now() - 7 * 86_400_000),
      praiseCount: db.prepare(`SELECT COUNT(*) c FROM praises WHERE from_id = ? AND created_at > ?`)
        .get(me.id, atTime(wk[0], '00:00')).c,
      week: players.map((m) => {
        const r = db.prepare(`SELECT COUNT(*) total,
                                COALESCE(SUM(CASE WHEN status='done' THEN 1 ELSE 0 END),0) done,
                                COALESCE(SUM(CASE WHEN status='excused' THEN 1 ELSE 0 END),0) excused,
                                COALESCE(SUM(CASE WHEN status='missed' THEN 1 ELSE 0 END),0) missed
                              FROM runs WHERE assignee_id = ? AND day BETWEEN ? AND ? AND due_at <= ?`)
          .get(m.id, wk[0], wk[6], Date.now());
        const interventions = db.prepare('SELECT COUNT(*) c FROM interventions WHERE child_id = ? AND created_at >= ?')
          .get(m.id, atTime(wk[0], '00:00')).c;
        return { id: m.id, name: m.name, avatar: m.avatar, ...r, interventions, autonomy: autonomyCount(m.id, wk[0], today) };
      }),
      alexaUsage: alexaUsage(),
      alexaProvider: s.alexa_provider,
    };
  }
  res.json(state);
});

// ---------- Missioni del giorno ----------
function loadRun(req) {
  const id = int(req.params.id, 1, 1e12);
  const r = id && E.runById(id);
  if (!r) throw E.httpError(404, 'Missione non trovata');
  return r;
}

function ownOrParent(req, run) {
  if (run.assignee_id !== req.user.id && req.user.role !== 'parent') throw E.httpError(403, 'Non è una tua missione');
}

api.post('/runs/:id/claim', requireAuth, async (req, res) => {
  const r = loadRun(req); ownOrParent(req, r);
  await E.claim(r, req.user); res.json({ ok: true });
});
api.post('/runs/:id/step', requireAuth, (req, res) => {
  const r = loadRun(req); ownOrParent(req, r);
  E.toggleStep(r, int(req.body?.index, 0, 50) ?? -1, !!req.body?.done); res.json({ ok: true });
});
api.post('/runs/:id/snooze', requireAuth, async (req, res) => {
  const r = loadRun(req); ownOrParent(req, r);
  await E.snooze(r, req.user); res.json({ ok: true });
});
api.post('/runs/:id/help', requireAuth, async (req, res) => {
  const r = loadRun(req); ownOrParent(req, r);
  const gid = req.body?.guardian_id ? int(req.body.guardian_id, 1, 1e9) : null;
  res.json({ ok: true, ...(await E.askHelp(r, req.user, gid)) });
});

// Foto del risultato (o di dove si è bloccati): dal ragazzo, da un genitore o dal Guardiano evocato.
api.post('/runs/:id/photo', requireAuth, (req, res) => {
  const r = loadRun(req);
  const summoned = db.prepare('SELECT 1 FROM summons WHERE run_id = ? AND guardian_id = ?').get(r.id, req.user.id);
  if (r.assignee_id !== req.user.id && req.user.role !== 'parent' && !summoned) throw E.httpError(403, 'Non è una tua missione');
  res.json({ ok: true, photo: savePhoto(r, req.body?.data) });
});

api.get('/photos/:name', requireAuth, (req, res) => {
  const f = photoData(req.params.name);
  if (!f) throw E.httpError(404, 'Foto non trovata (le foto si cancellano dopo qualche giorno)');
  res.set({ 'Cache-Control': 'private, max-age=3600', 'Content-Type': f.mime });
  res.end(f.data);
});

// Risposta del Guardiano all'evocazione.
api.post('/summons/:id/:answer', requireAuth, async (req, res) => {
  const id = int(req.params.id, 1, 1e12);
  if (!['accept', 'decline'].includes(req.params.answer)) throw bad('Risposta non valida');
  const m = await E.answerSummon(id, req.user, req.params.answer === 'accept');
  res.json({ ok: true, monster: m });
});
api.post('/runs/:id/validate', requireAuth, async (req, res) => {
  const reward = await E.validate(loadRun(req), req.user, str(req.body?.praise, 200));
  res.json({ ok: true, reward });
});
api.post('/runs/:id/reject', requireAuth, async (req, res) => {
  await E.reject(loadRun(req), req.user, str(req.body?.note, 200)); res.json({ ok: true });
});
api.post('/runs/:id/resume', requireParent, async (req, res) => {
  await E.resume(loadRun(req), req.user); res.json({ ok: true });
});
api.post('/runs/:id/intervene', requireParent, async (req, res) => {
  const m = await E.intervene(loadRun(req), req.user);
  res.json({ ok: true, monster: m });
});
api.post('/runs/:id/excuse', requireParent, async (req, res) => {
  await E.excuse(loadRun(req), req.user); res.json({ ok: true });
});

// ---------- Gestione missioni (genitori) ----------
function questFromBody(b) {
  const days = Array.isArray(b.days) ? [...new Set(b.days.map(Number).filter((d) => d >= 0 && d <= 6))].sort() : null;
  const steps = Array.isArray(b.steps) ? b.steps.map((s) => str(s, 80)).filter(Boolean).slice(0, 10) : [];
  const q = {
    assignee_id: int(b.assignee_id, 1, 1e9), title: str(b.title, 60), icon: str(b.icon, 8) || '⭐',
    time: hhmm(b.time), days, steps,
    duration_min: int(b.duration_min ?? 10, 1, 240), xp: int(b.xp ?? 20, 5, 200),
    repeat_min: int(b.repeat_min ?? 5, 1, 60), max_nudges: int(b.max_nudges ?? 6, 1, 30),
    alexa: b.alexa ? 1 : 0, active: b.active === false ? 0 : 1,
  };
  if (!q.assignee_id || !member(q.assignee_id)) throw bad('Scegli a chi è assegnata la missione');
  if (!q.title) throw bad('Dai un nome alla missione');
  if (!q.time) throw bad('Orario non valido');
  if (!q.days?.length) throw bad('Scegli almeno un giorno');
  for (const k of ['duration_min', 'xp', 'repeat_min', 'max_nudges']) if (q[k] === null) throw bad(`Valore non valido: ${k}`);
  return q;
}

const questDto = (q) => ({ ...q, steps: JSON.parse(q.steps), days: JSON.parse(q.days), alexa: !!q.alexa, active: !!q.active });

api.get('/quests', requireParent, (_req, res) => {
  res.json({ quests: db.prepare('SELECT * FROM quests ORDER BY assignee_id, time').all().map(questDto), templates: QUEST_TEMPLATES });
});

api.post('/quests', requireParent, (req, res) => {
  const q = questFromBody(req.body || {});
  const id = insertQuest(q.assignee_id, q);
  if (!q.active) db.prepare('UPDATE quests SET active = 0 WHERE id = ?').run(id);
  res.json({ ok: true, id: Number(id) });
});

api.put('/quests/:id', requireParent, (req, res) => {
  const id = int(req.params.id, 1, 1e12);
  if (!id || !db.prepare('SELECT 1 FROM quests WHERE id = ?').get(id)) throw E.httpError(404, 'Missione non trovata');
  const q = questFromBody(req.body || {});
  db.prepare(`UPDATE quests SET assignee_id=@assignee_id, title=@title, icon=@icon, steps=@steps, time=@time, days=@days,
              duration_min=@duration_min, xp=@xp, repeat_min=@repeat_min, max_nudges=@max_nudges, alexa=@alexa,
              active=@active, updated_at=@now WHERE id=@id`)
    .run({ ...q, steps: JSON.stringify(q.steps), days: JSON.stringify(q.days), id, now: Date.now() });
  E.syncTodayRun(db.prepare('SELECT * FROM quests WHERE id = ?').get(id));
  res.json({ ok: true });
});

api.delete('/quests/:id', requireParent, (req, res) => {
  const id = int(req.params.id, 1, 1e12);
  // Lo storico resta: la missione viene solo disattivata e tolta da oggi se non partita.
  db.prepare('UPDATE quests SET active = 0, updated_at = ? WHERE id = ?').run(Date.now(), id);
  db.prepare(`DELETE FROM runs WHERE quest_id = ? AND status = 'waiting'`).run(id);
  res.json({ ok: true });
});

// ---------- Premi ----------
api.post('/rewards', requireAuth, (req, res) => {
  const title = str(req.body?.title, 60);
  if (!title) throw bad('Scrivi il premio');
  const icon = str(req.body?.icon, 8) || '🎁';
  if (req.user.role === 'parent') {
    const cost = int(req.body?.cost, 1, 10000);
    if (!cost) throw bad('Costo non valido');
    db.prepare(`INSERT INTO rewards(title, icon, cost, status, created_at) VALUES (?, ?, ?, 'active', ?)`).run(title, icon, cost, Date.now());
  } else {
    // Il ragazzo propone, il genitore decide il costo: si negozia insieme.
    db.prepare(`INSERT INTO rewards(title, icon, cost, status, proposed_by, created_at) VALUES (?, ?, 0, 'proposed', ?, ?)`)
      .run(title, icon, req.user.id, Date.now());
    for (const p of db.prepare("SELECT id FROM members WHERE role = 'parent'").all()) {
      notify(p.id, { kind: 'proposal', title: `🤝 Nuova proposta da ${req.user.name}`, body: `${icon} ${title}: decidete insieme quante gemme vale.` });
    }
  }
  res.json({ ok: true });
});

api.put('/rewards/:id', requireParent, (req, res) => {
  const id = int(req.params.id, 1, 1e12);
  const w = db.prepare('SELECT * FROM rewards WHERE id = ?').get(id);
  if (!w) throw E.httpError(404, 'Premio non trovato');
  const title = str(req.body?.title, 60) || w.title;
  const icon = str(req.body?.icon, 8) || w.icon;
  const cost = int(req.body?.cost ?? w.cost, 1, 10000);
  const status = ['active', 'archived'].includes(req.body?.status) ? req.body.status : w.status;
  if (!cost) throw bad('Costo non valido');
  db.prepare('UPDATE rewards SET title = ?, icon = ?, cost = ?, status = ? WHERE id = ?').run(title, icon, cost, status, id);
  if (w.status === 'proposed' && status === 'active' && w.proposed_by) {
    notify(w.proposed_by, { kind: 'proposal_ok', title: '🤝 Proposta accettata!', body: `«${title}» è nel negozio: costa ${cost} 💎` });
  }
  res.json({ ok: true });
});

api.post('/rewards/:id/redeem', requireAuth, (req, res) => {
  const id = int(req.params.id, 1, 1e12);
  const w = db.prepare(`SELECT * FROM rewards WHERE id = ? AND status = 'active'`).get(id);
  if (!w) throw E.httpError(404, 'Premio non disponibile');
  const ok = db.transaction(() => {
    const m = member(req.user.id);
    if (m.gems < w.cost) return false;
    db.prepare('UPDATE members SET gems = gems - ? WHERE id = ?').run(w.cost, m.id);
    db.prepare('INSERT INTO redemptions(reward_id, member_id, cost, created_at) VALUES (?, ?, ?, ?)').run(w.id, m.id, w.cost, Date.now());
    return true;
  })();
  if (!ok) throw E.httpError(409, 'Gemme non ancora sufficienti: ci sei quasi!');
  for (const p of db.prepare("SELECT id FROM members WHERE role = 'parent'").all()) {
    if (p.id !== req.user.id) notify(p.id, { kind: 'redeem', title: `🎁 ${req.user.name} vuole un premio`, body: `${w.icon} ${w.title} (${w.cost} 💎)` });
  }
  res.json({ ok: true });
});

api.post('/redemptions/:id/:decision', requireParent, (req, res) => {
  const id = int(req.params.id, 1, 1e12);
  const decision = req.params.decision;
  if (!['approve', 'decline'].includes(decision)) throw bad('Decisione non valida');
  const r = db.prepare(`SELECT r.*, w.title, w.icon FROM redemptions r JOIN rewards w ON w.id = r.reward_id WHERE r.id = ?`).get(id);
  if (!r || r.status !== 'pending') throw E.httpError(404, 'Richiesta non trovata');
  db.transaction(() => {
    db.prepare('UPDATE redemptions SET status = ?, decided_at = ? WHERE id = ?')
      .run(decision === 'approve' ? 'approved' : 'declined', Date.now(), id);
    if (decision === 'decline') db.prepare('UPDATE members SET gems = gems + ? WHERE id = ?').run(r.cost, r.member_id);
  })();
  notify(r.member_id, decision === 'approve'
    ? { kind: 'redeem_ok', title: '🎁 Premio sbloccato!', body: `${r.icon} ${r.title}: goditelo!` }
    : { kind: 'redeem_later', title: '🎁 Premio rimandato', body: `${r.icon} ${r.title}: per ora non si può, le gemme ti sono state restituite. Ne parliamo?` });
  res.json({ ok: true });
});

// ---------- Lodi, umore, respiro ----------
api.post('/praise', requireAuth, (req, res) => {
  const to = int(req.body?.to_id, 1, 1e9);
  const text = str(req.body?.text, 200);
  if (!to || !member(to) || to === req.user.id) throw bad('Destinatario non valido');
  if (!text) throw bad('Scrivi un messaggio');
  db.prepare('INSERT INTO praises(from_id, to_id, text, created_at) VALUES (?, ?, ?, ?)').run(req.user.id, to, text, Date.now());
  notify(to, { kind: 'praise', title: `💌 Messaggio da ${req.user.name}`, body: text });
  res.json({ ok: true });
});

api.post('/praises/seen', requireAuth, (req, res) => {
  db.prepare('UPDATE praises SET seen = 1 WHERE to_id = ?').run(req.user.id);
  res.json({ ok: true });
});

api.post('/mood', requireAuth, (req, res) => {
  const mood = int(req.body?.mood, 1, 5);
  if (!mood) throw bad('Umore non valido');
  const m = member(req.user.id);
  db.prepare('INSERT INTO moods(member_id, mood, shared, created_at) VALUES (?, ?, ?, ?)').run(m.id, mood, m.share_mood, Date.now());
  res.json({ ok: true, shared: !!m.share_mood });
});

api.put('/me/share-mood', requireAuth, (req, res) => {
  db.prepare('UPDATE members SET share_mood = ? WHERE id = ?').run(req.body?.share ? 1 : 0, req.user.id);
  res.json({ ok: true });
});

// Tema grafico: ognuno sceglie il suo.
api.put('/me/theme', requireAuth, (req, res) => {
  const t = String(req.body?.theme || '');
  if (!THEME_IDS.includes(t)) throw bad('Tema non valido');
  db.prepare('UPDATE members SET theme = ? WHERE id = ?').run(t, req.user.id);
  res.json({ ok: true, theme: t });
});

api.post('/breathe', requireAuth, (req, res) => {
  logEvent(req.user.id, 'breathe');
  res.json({ ok: true });
});

// ---------- Notifiche in-app ----------
api.get('/inbox', requireAuth, (req, res) => {
  const after = int(req.query.after ?? 0, 0, 1e12) ?? 0;
  res.json({ items: db.prepare('SELECT * FROM inbox WHERE member_id = ? AND id > ? ORDER BY id LIMIT 20').all(req.user.id, after) });
});

api.post('/push/fcm', requireAuth, (req, res) => {
  const token = str(req.body?.token, 4096);
  if (!token || !/^[\w:.-]+$/.test(token)) throw bad('Token non valido');
  db.prepare(`INSERT INTO fcm_tokens(member_id, token, created_at) VALUES (?, ?, ?)
              ON CONFLICT(token) DO UPDATE SET member_id = excluded.member_id`).run(req.user.id, token, Date.now());
  res.json({ ok: true });
});

api.post('/push/subscribe', requireAuth, (req, res) => {
  const s = req.body || {};
  let url;
  try { url = new URL(s.endpoint); } catch { throw bad('Iscrizione non valida'); }
  if (url.protocol !== 'https:' || !str(s.keys?.p256dh, 200) || !str(s.keys?.auth, 100)) throw bad('Iscrizione non valida');
  db.prepare(`INSERT INTO push_subs(member_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(endpoint) DO UPDATE SET member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth`)
    .run(req.user.id, url.href, s.keys.p256dh, s.keys.auth, Date.now());
  res.json({ ok: true });
});

api.post('/push/test', requireAuth, async (req, res) => {
  await notify(req.user.id, { kind: 'test', title: '🔔 Notifiche attive!', body: 'Da ora i promemoria arrivano anche qui.' });
  res.json({ ok: true });
});

// ---------- Famiglia (genitori) ----------
api.post('/members', requireParent, (req, res) => {
  const b = req.body || {};
  const role = ['parent', 'child', 'helper'].includes(b.role) ? b.role : 'child';
  const name = str(b.name, 30);
  const pin = role === 'parent' ? parentPin(b.pin) : childPin(b.pin);
  const phone = b.phone ? phoneNum(b.phone) : null;
  if (b.phone && !phone) throw bad('Numero WhatsApp non valido (es. +393331234567)');
  if (!name) throw bad('Inserisci il nome');
  if (!pin) throw bad(role === 'parent' ? 'Password di almeno 6 caratteri' : 'PIN da 4 a 8 cifre');
  const count = db.prepare('SELECT COUNT(*) c FROM members').get().c;
  const ge = b.google_email ? email(b.google_email) : null;
  if (b.google_email && !ge) throw bad('Email Google non valida');
  if (ge && db.prepare('SELECT 1 FROM members WHERE google_email = ?').get(ge)) throw bad('Questa email è già collegata a un altro profilo');
  const plays = role === 'helper' ? 0 : (b.plays === false ? 0 : 1); // chi vuole missioni è "ragazzo" + guardiano
  db.prepare(`INSERT INTO members(name, role, avatar, color, pin_hash, plays, google_email, alexa_device, google_device, guardian, phone, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(name, role, str(b.avatar, 8) || '🐼', COLORS[count % COLORS.length], hashPin(pin), plays, ge,
      str(b.alexa_device, 120), str(b.google_device, 120), role === 'helper' || b.guardian ? 1 : 0, phone, Date.now());
  res.json({ ok: true });
});

api.put('/members/:id', requireParent, (req, res) => {
  const id = int(req.params.id, 1, 1e9);
  const m = id && member(id);
  if (!m) throw E.httpError(404, 'Membro non trovato');
  const b = req.body || {};
  const name = str(b.name, 30) || m.name;
  const avatar = str(b.avatar, 8) || m.avatar;
  const color = /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : m.color;
  const alexa = typeof b.alexa_device === 'string' ? b.alexa_device.trim().slice(0, 120) : m.alexa_device;
  const gdev = typeof b.google_device === 'string' ? b.google_device.trim().slice(0, 120) : m.google_device;
  const plays = typeof b.plays === 'boolean' ? (b.plays ? 1 : 0) : m.plays;
  let ge = m.google_email;
  if (typeof b.google_email === 'string') {
    ge = b.google_email.trim() ? email(b.google_email) : null;
    if (b.google_email.trim() && !ge) throw bad('Email Google non valida');
    if (ge && db.prepare('SELECT 1 FROM members WHERE google_email = ? AND id != ?').get(ge, id)) throw bad('Questa email è già collegata a un altro profilo');
  }
  let phone = m.phone;
  if (typeof b.phone === 'string') {
    phone = b.phone.trim() ? phoneNum(b.phone) : null;
    if (b.phone.trim() && !phone) throw bad('Numero WhatsApp non valido (es. +393331234567)');
  }
  const guardian = m.role === 'helper' ? 1 : (typeof b.guardian === 'boolean' ? (b.guardian ? 1 : 0) : m.guardian);
  db.prepare(`UPDATE members SET name = ?, avatar = ?, color = ?, alexa_device = ?, google_device = ?, plays = ?, google_email = ?,
              phone = ?, guardian = ? WHERE id = ?`)
    .run(name, avatar, color, alexa || null, gdev || null, plays, ge, phone, guardian, id);
  // Email Google cambiata o tolta: l'account collegato non vale più per questo profilo.
  if (ge !== m.google_email) db.prepare('UPDATE members SET firebase_uid = NULL WHERE id = ?').run(id);
  if (b.unlink_google === true) db.prepare('UPDATE members SET firebase_uid = NULL, google_email = NULL WHERE id = ?').run(id);
  if (b.pin) {
    const pin = m.role === 'parent' ? parentPin(b.pin) : childPin(b.pin);
    if (!pin) throw bad(m.role === 'parent' ? 'Password di almeno 6 caratteri' : 'PIN da 4 a 8 cifre');
    db.prepare('UPDATE members SET pin_hash = ? WHERE id = ?').run(hashPin(pin), id);
    // (anche per i Guardiani: stesso PIN numerico dei ragazzi)
    // PIN cambiato: disconnette gli altri dispositivi di quel profilo.
    if (id !== req.user.id) db.prepare('DELETE FROM sessions WHERE member_id = ?').run(id);
  }
  res.json({ ok: true });
});

api.delete('/members/:id', requireParent, (req, res) => {
  const id = int(req.params.id, 1, 1e9);
  const m = id && member(id);
  if (!m) throw E.httpError(404, 'Membro non trovato');
  if (id === req.user.id) throw bad('Non puoi eliminare il tuo profilo');
  db.prepare('DELETE FROM members WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- Impostazioni (genitori) ----------
const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

api.get('/settings', requireParent, (_req, res) => {
  const s = allSettings();
  const out = {};
  for (const k of SETTING_KEYS) out[k] = s[k];
  out.alexa_token = s.alexa_token || process.env.ALEXA_TOKEN ? '••••••' : '';
  out.ha_token = s.ha_token || process.env.HA_TOKEN ? '••••••' : '';
  delete out.monster_sp;
  res.json(out);
});

api.put('/settings', requireParent, (req, res) => {
  const b = req.body || {};
  for (const k of SETTING_KEYS) {
    if (!(k in b)) continue;
    let v = b[k];
    if (k === 'monster_sp') continue;
    if ((k === 'alexa_token' || k === 'ha_token') && (v === '••••••' || v === undefined)) continue;
    if (k === 'google_provider' && !['none', 'homeassistant', 'cast', 'webhook'].includes(v)) throw bad('Provider Google non valido');
    if (k === 'reminder_mode' && !['gentle', 'strict'].includes(v)) throw bad('Modalità non valida');
    if (k === 'alexa_provider' && !['none', 'voicemonkey', 'homeassistant', 'webhook'].includes(v)) throw bad('Provider non valido');
    if ((k === 'quiet_start' || k === 'quiet_end') && !hhmm(v)) throw bad('Orario di silenzio non valido');
    if ((k === 'ha_url' || k === 'alexa_webhook_url' || k === 'google_webhook_url') && v) {
      try { const u = new URL(v); if (!['http:', 'https:'].includes(u.protocol)) throw 0; } catch { throw bad('URL non valido'); }
    }
    if (typeof v === 'boolean') v = v ? '1' : '0';
    setSetting(k, String(v ?? '').slice(0, 500));
  }
  res.json({ ok: true });
});

api.post('/settings/voice-test', requireParent, async (req, res) => {
  const m = member(int(req.body?.member_id, 1, 1e9) || req.user.id);
  if (!m) throw bad('Membro non trovato');
  res.json(await speak(m, `Ciao ${m.name}! Questo è un test di My F-ADHD. Se mi senti, è tutto pronto.`, { force: true }));
});

// ---------- Andamento (genitori) ----------
// Per ogni giorno: missioni in autonomia, missioni con aiuto, interventi di
// persona, forza del mostro a fine giornata. Più le missioni "difficili".
api.get('/stats', requireParent, (req, res) => {
  const days = int(req.query.days ?? 14, 7, 90) ?? 14;
  const today = dayKey();
  const kids = db.prepare("SELECT id FROM members WHERE role = 'child'").all().map((k) => k.id);
  const inKids = kids.length ? `(${kids.join(',')})` : '(-1)';
  const series = [];
  let lastSp = null;
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const from = atTime(d, '00:00');
    const to = from + 86_400_000;
    const autonomy = db.prepare(`SELECT COUNT(*) c FROM runs r WHERE r.day = ? AND r.status = 'done' AND r.assignee_id IN ${inKids}
                                 AND NOT EXISTS (SELECT 1 FROM interventions i WHERE i.run_id = r.id)`).get(d).c;
    const helped = db.prepare(`SELECT COUNT(*) c FROM runs r WHERE r.day = ? AND r.status = 'done' AND r.assignee_id IN ${inKids}
                               AND EXISTS (SELECT 1 FROM interventions i WHERE i.run_id = r.id)`).get(d).c;
    const interventions = db.prepare(`SELECT COUNT(*) c FROM interventions WHERE created_at >= ? AND created_at < ?`).get(from, to).c;
    const planned = db.prepare(`SELECT COUNT(*) c FROM runs WHERE day = ? AND assignee_id IN ${inKids} AND status != 'excused'`).get(d).c;
    const row = db.prepare('SELECT sp_after FROM monster_log WHERE created_at < ? ORDER BY id DESC LIMIT 1').get(to);
    lastSp = row ? row.sp_after : (lastSp ?? MONSTER.start);
    series.push({ day: d, autonomy, helped, interventions, planned, sp: lastSp });
  }
  const hardest = db.prepare(`SELECT q.title, q.icon, COUNT(*) n FROM interventions i JOIN runs r ON r.id = i.run_id
                              JOIN quests q ON q.id = r.quest_id WHERE i.created_at >= ?
                              GROUP BY q.id ORDER BY n DESC LIMIT 3`).all(atTime(addDays(today, -(days - 1)), '00:00'));
  res.json({ days, series, hardest, monster: E.monsterState() });
});

// ---------- Report settimanale (genitori) ----------
api.get('/report', requireParent, (req, res) => {
  const today = dayKey();
  const from = addDays(today, -6);
  const players = db.prepare("SELECT * FROM members WHERE role = 'child' OR plays = 1").all();
  res.json({
    from, to: today,
    players: players.map((m) => ({
      id: m.id, name: m.name, avatar: m.avatar,
      days: E.dayStats(m.id, from, today),
      helps: db.prepare(`SELECT COUNT(*) c FROM events WHERE member_id = ? AND type = 'help' AND created_at > ?`).get(m.id, Date.now() - 7 * 864e5).c,
    })),
  });
});
