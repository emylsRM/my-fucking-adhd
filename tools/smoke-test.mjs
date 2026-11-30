// Test automatico del motore dei promemoria (database temporaneo).
// Uso: npm test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-test-'));
const { useDatabase, setSetting } = await import('../server/db.js');
const { openNodeDatabase } = await import('../server/db-node.js');
const db = useDatabase(openNodeDatabase());
const E = await import('../server/engine.js');
const { hashPin } = await import('../server/auth.js');
const { insertQuest } = await import('../server/seed.js');
const { dayKey, addDays } = await import('../server/time.js');

const now0 = Date.now();
const ins = db.prepare('INSERT INTO members(name, role, pin_hash, created_at) VALUES (?, ?, ?, ?)');
const parent = Number(ins.run('Papà', 'parent', hashPin('segreta1'), now0).lastInsertRowid);
const kid = Number(ins.run('Leo', 'child', hashPin('1234'), now0).lastInsertRowid);
const P = db.prepare('SELECT * FROM members WHERE id = ?').get(parent);
const K = db.prepare('SELECT * FROM members WHERE id = ?').get(kid);
const inbox = (id, kind) => db.prepare('SELECT COUNT(*) c FROM inbox WHERE member_id = ? AND kind = ?').get(id, kind).c;
const run = (id) => E.runById(id);
const MIN = 60_000;
let ok = 0;
const pass = (msg) => { ok++; console.log('  ✔', msg); };

function newRun(title, max = 3) {
  const qid = insertQuest(kid, { title, icon: '🎒', time: '00:00', days: [0, 1, 2, 3, 4, 5, 6], xp: 30, repeat_min: 5, max_nudges: max });
  db.prepare('UPDATE quests SET created_at = 0, updated_at = 0 WHERE id = ?').run(qid);
  const due = Date.now() + 1000;
  const r = db.prepare('INSERT INTO runs(quest_id, assignee_id, day, due_at) VALUES (?, ?, ?, ?)').run(qid, kid, dayKey(), due);
  return { id: Number(r.lastInsertRowid), due, qid };
}

console.log('Modalità gentile');
setSetting('reminder_mode', 'gentle');
{
  const { id, due } = newRun('Zaino', 3);
  await E.tick(due);
  assert.equal(run(id).status, 'active'); assert.equal(run(id).nudges, 1);
  pass('all\'orario parte il primo promemoria');
  await E.tick(due + 2 * MIN); assert.equal(run(id).nudges, 1);
  await E.tick(due + 5 * MIN); assert.equal(run(id).nudges, 2);
  pass('ripete ogni 5 minuti');
  await E.tick(due + 10 * MIN); assert.equal(run(id).nudges, 3);
  await E.tick(due + 15 * MIN);
  assert.equal(run(id).escalated, 1); assert.equal(run(id).next_nudge_at, null);
  assert.equal(inbox(parent, 'escalation'), 1);
  pass('dopo il massimo smette con il ragazzo e avvisa il genitore');
  await E.resume(run(id), P);
  assert.equal(run(id).status, 'active'); assert.ok(run(id).next_nudge_at);
  pass('il genitore può riprendere i promemoria');
  await E.claim(run(id), K);
  assert.equal(run(id).status, 'claimed'); assert.equal(run(id).next_nudge_at, null);
  assert.ok(inbox(parent, 'validate') >= 1);
  pass('"Fatto!" ferma i promemoria al ragazzo e chiede conferma al genitore');
  const t = Date.now();
  for (let i = 1; i <= 8; i++) await E.tick(t + i * 5 * MIN + 1000);
  assert.equal(run(id).parent_nudges, 6);
  pass('promemoria al genitore ripetuti (massimo 6)');
  await assert.rejects(() => E.validate(run(id), K), /convalidare/);
  pass('il ragazzo non può auto-convalidarsi');
  const reward = await E.validate(run(id), P, 'Ottimo lavoro!');
  assert.equal(run(id).status, 'done'); assert.ok(reward.xp >= 30);
  pass(`convalida: +${reward.xp} XP, +${reward.gems} gemme`);
}

console.log('Modalità rigorosa');
setSetting('reminder_mode', 'strict');
{
  const { id, due } = newRun('Vestiti', 2);
  await E.tick(due);
  await E.tick(due + 5 * MIN); await E.tick(due + 10 * MIN); await E.tick(due + 15 * MIN);
  assert.equal(run(id).nudges, 4); assert.equal(run(id).escalated, 0);
  pass('nessun limite: continua finché non si agisce');
  await E.claim(run(id), K);
  const before = inbox(kid, 'nudge');
  const t = Date.now();
  await E.tick(t + 5 * MIN + 1000); await E.tick(t + 10 * MIN + 2000);
  assert.equal(inbox(kid, 'nudge'), before + 2);
  pass('dopo "Fatto!" il promemoria continua fino alla conferma');
  await E.reject(run(id), P, 'manca la felpa');
  assert.equal(run(id).status, 'active'); assert.equal(run(id).note, 'manca la felpa');
  pass('"Non ancora" riapre la missione con una nota');
  await E.claim(run(id), K);
  await E.validate(run(id), P);
  const n = inbox(kid, 'nudge');
  await E.tick(Date.now() + 60 * MIN);
  assert.equal(inbox(kid, 'nudge'), n);
  pass('dopo la conferma il promemoria si ferma');
}

console.log('Aiuto, rinvio, giustifica');
setSetting('reminder_mode', 'gentle');
{
  const { id, due } = newRun('Compiti', 6);
  await E.tick(due);
  await E.snooze(run(id), K);
  assert.ok(run(id).next_nudge_at >= Date.now() + 9 * MIN);
  await assert.rejects(() => E.snooze(run(id), K), /già usato/);
  pass('un solo rinvio di 10 minuti');
  await E.askHelp(run(id), K);
  assert.equal(run(id).status, 'help'); assert.equal(run(id).next_nudge_at, null); assert.equal(inbox(parent, 'help'), 1);
  pass('"Mi serve una mano" mette in pausa e avvisa il genitore');
  await E.excuse(run(id), P);
  assert.equal(run(id).status, 'excused');
  pass('giustificata senza penalità');
}

console.log('Fine giornata e mostro');
{
  setSetting('auto_trust', '1');
  const { id } = newRun('Ieri', 3);
  db.prepare(`UPDATE runs SET day = ?, status = 'claimed', claimed_at = ?, due_at = ? WHERE id = ?`)
    .run(addDays(dayKey(), -1), Date.now() - 86_400_000, Date.now() - 86_400_000, id);
  const xp0 = db.prepare('SELECT xp FROM members WHERE id = ?').get(kid).xp;
  E.rollover();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(run(id).status, 'done');
  assert.ok(db.prepare('SELECT xp FROM members WHERE id = ?').get(kid).xp > xp0);
  pass('convalida automatica a fine giornata (fiducia)');
  const { id: id2 } = newRun('Dimenticata', 3);
  db.prepare(`UPDATE runs SET day = ?, status = 'active' WHERE id = ?`).run(addDays(dayKey(), -1), id2);
  E.rollover();
  assert.equal(run(id2).status, 'missed');
  pass('missione non fatta archiviata senza togliere punti');
  const { MONSTER } = await import('../shared/game.js');
  setSetting('monster_sp', 20);
  const a = newRun('Intervento', 3);
  await E.tick(a.due);
  const r1 = await E.intervene(run(a.id), P);
  assert.equal(r1.after, 20 + MONSTER.intervention);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM interventions').get().c, 1);
  assert.equal(run(a.id).status, 'active');
  await assert.rejects(() => E.intervene(run(a.id), K), /genitore/);
  pass('intervento di un genitore: il mostro cresce, i promemoria ripartono');
  const xpBefore = db.prepare('SELECT xp FROM members WHERE id = ?').get(kid).xp;
  await E.claim(run(a.id), K);
  await E.validate(run(a.id), P);
  assert.equal(E.monsterSp(), 20 + MONSTER.intervention + MONSTER.mission);
  assert.ok(db.prepare('SELECT xp FROM members WHERE id = ?').get(kid).xp > xpBefore);
  pass('missione con aiuto: il mostro cala un po\', il ragazzo prende comunque i suoi XP');
  const b = newRun('Autonoma', 3);
  const sp0 = E.monsterSp();
  await E.claim(run(b.id), K);
  await E.validate(run(b.id), P);
  assert.equal(E.monsterSp(), sp0 + MONSTER.mission + MONSTER.autonomy);
  pass('missione in autonomia: il mostro cala di più');
  const gems0 = db.prepare('SELECT gems FROM members WHERE id = ?').get(kid).gems;
  setSetting('monster_sp', 5);
  const c2 = newRun('Ultima', 3);
  await E.claim(run(c2.id), K);
  await E.validate(run(c2.id), P);
  assert.equal(E.monsterSp(), 0);
  assert.ok(db.prepare('SELECT gems FROM members WHERE id = ?').get(kid).gems >= gems0 + 25);
  assert.equal(E.monsterState().trend.length, 7);
  pass('mostro ridotto a zero: forziere +25 gemme');
}

console.log('Guardiani e foto');
{
  const { MONSTER } = await import('../shared/game.js');
  const { savePhoto, photoData, cleanupPhotos } = await import('../server/photos.js');
  const helper = Number(ins.run('Marco', 'helper', hashPin('5678'), now0).lastInsertRowid);
  db.prepare('UPDATE members SET guardian = 1 WHERE id = ?').run(helper);
  const H = db.prepare('SELECT * FROM members WHERE id = ?').get(helper);
  setSetting('monster_sp', 50);
  const { id, due } = newRun('Evocazione', 6);
  await E.tick(due);
  await assert.rejects(() => E.askHelp(run(id), K, kid), /Guardiano/);
  const { summonId } = await E.askHelp(run(id), K, helper);
  assert.equal(run(id).status, 'help');
  assert.equal(inbox(helper, 'summon'), 1);
  pass('il ragazzo evoca un Guardiano: promemoria in pausa, il Guardiano riceve la chiamata');
  await assert.rejects(() => E.answerSummon(summonId, P, true), /non è per te/);
  const m = await E.answerSummon(summonId, H, true);
  assert.equal(m.after, 50 + MONSTER.spell);
  assert.equal(inbox(kid, 'spell'), 1);
  pass('"Arrivo!": l\'incantesimo rimpicciolisce il mostro');
  const xpH = H.xp;
  await E.claim(run(id), K);
  await E.validate(run(id), P);
  assert.equal(db.prepare('SELECT xp FROM members WHERE id = ?').get(helper).xp, xpH + 10);
  pass('missione completata: anche il Guardiano guadagna XP');
  const b2 = newRun('Rifiuto', 6);
  await E.tick(b2.due);
  const s2 = await E.askHelp(run(b2.id), K, helper);
  const helpBefore = inbox(parent, 'help');
  await E.answerSummon(s2.summonId, H, false);
  assert.equal(inbox(parent, 'help'), helpBefore + 1);
  pass('"Ora non posso": l\'aiuto passa ai genitori');
  const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64');
  const name = savePhoto(run(b2.id), png);
  assert.equal(photoData(name).mime, 'image/png');
  assert.throws(() => savePhoto(run(b2.id), 'data:image/png;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64')), /Formato/);
  assert.equal(photoData('../../etc/passwd'), null);
  pass('foto: solo immagini vere, nessun percorso arbitrario');
  db.prepare('UPDATE runs SET photo_at = ? WHERE id = ?').run(Date.now() - 30 * 86_400_000, b2.id);
  assert.equal(cleanupPhotos(), 1);
  assert.equal(photoData(name), null);
  pass('foto cancellate automaticamente dopo i giorni previsti');
}

console.log('Fuso orario e primo avvio');
{
  const T = await import('../server/time.js');
  const prevTz = process.env.FAMILY_TZ;
  process.env.FAMILY_TZ = 'Europe/Rome';
  const iso = (ms) => new Date(ms).toISOString();
  assert.equal(iso(T.atTime('2026-07-01', '20:30')), '2026-07-01T18:30:00.000Z');
  assert.equal(iso(T.atTime('2026-12-01', '20:30')), '2026-12-01T19:30:00.000Z');
  assert.equal(T.dayKey(Date.parse('2026-12-01T23:30:00Z')), '2026-12-02');
  assert.equal(T.weekKey('2026-12-06'), '2026-11-30');
  if (prevTz === undefined) delete process.env.FAMILY_TZ; else process.env.FAMILY_TZ = prevTz;
  pass('orari nel fuso della famiglia, anche se il server gira in UTC');
  const { setupToken } = await import('../server/routes.js');
  db.prepare("DELETE FROM settings WHERE key = 'setup_token'").run();
  const t1 = setupToken();
  assert.match(t1, /^[0-9A-F]{16}$/);
  assert.equal(setupToken(), t1);
  pass('codice di primo avvio da 64 bit, stabile tra un riavvio e l\'altro');
}

console.log('Accesso con Google (Firebase) e ingresso in famiglia');
{
  const crypto = await import('node:crypto');
  const { SignJWT, exportJWK } = await import('jose');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, opts) => (String(url).includes('securetoken@system.gserviceaccount.com')
    ? Promise.resolve(new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } }))
    : realFetch(url, opts));
  process.env.FIREBASE_WEB_CONFIG = JSON.stringify({ apiKey: 'k', projectId: 'mfa-test', appId: 'a' });
  const token = (uid, email, { project = 'mfa-test', provider = 'google.com' } = {}) => new SignJWT({ email, email_verified: true, name: 'Test', firebase: { sign_in_provider: provider } })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuer(`https://securetoken.google.com/${project}`).setAudience(project)
    .setSubject(uid).setIssuedAt().setExpirationTime('1h').sign(privateKey);
  const { createApp } = await import('../server/app.js');
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = async (path, body, cookie) => {
    const r = await realFetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-DQ': '1', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const st = await (await realFetch(`${base}/status`)).json();
  assert.equal(st.firebase.projectId, 'mfa-test');
  const sara = await token('uid-sara', 'sara@example.com');
  let r = await post('/auth/firebase', { idToken: sara });
  assert.equal(r.body.needsJoin, true);
  assert.ok(r.body.profiles.some((m) => m.id === kid));
  r = await post('/join/request', { idToken: sara, role: 'child', name: 'Sara' });
  assert.equal(r.body.status, 'pending');
  assert.equal(inbox(parent, 'join'), 1);
  assert.equal((await post('/join/status', { idToken: sara })).body.status, 'pending');
  pass('primo accesso Google: scelta del ruolo, la richiesta arriva ai genitori');
  const papa = await post('/login', { member_id: parent, pin: 'segreta1' });
  const state = await (await realFetch(`${base}/state`, { headers: { Cookie: papa.cookie, 'X-DQ': '1' } })).json();
  const jr = state.parent.joinRequests.find((x) => x.email === 'sara@example.com');
  assert.ok(jr);
  assert.equal((await post(`/join-requests/${jr.id}/approve`, {}, r.cookie)).status, 401);
  r = await post(`/join-requests/${jr.id}/approve`, {}, papa.cookie);
  const saraM = db.prepare('SELECT * FROM members WHERE id = ?').get(r.body.member_id);
  assert.equal(saraM.role, 'child');
  assert.equal(saraM.firebase_uid, 'uid-sara');
  r = await post('/join/status', { idToken: sara });
  assert.equal(r.body.status, 'approved');
  assert.ok(r.cookie);
  assert.equal((await post('/auth/firebase', { idToken: sara })).body.member.name, 'Sara');
  pass('il genitore accoglie: profilo creato con il ruolo scelto, entra con Google');
  const leoG = await token('uid-leo', 'leo@example.com');
  assert.equal((await post('/join/link', { idToken: leoG, member_id: kid, pin: '0000' })).status, 401);
  r = await post('/join/link', { idToken: leoG, member_id: kid, pin: '1234' });
  assert.equal(r.body.member.id, kid);
  assert.equal((await post('/auth/firebase', { idToken: leoG })).body.member.id, kid);
  pass('"Ho già un profilo": Google collegato al profilo esistente solo con il PIN giusto');
  assert.equal((await post('/auth/firebase', { idToken: await token('x', 'x@example.com', { provider: 'password' }) })).status, 401);
  assert.equal((await post('/auth/firebase', { idToken: await token('y', 'y@example.com', { project: 'altro' }) })).status, 401);
  assert.equal((await post('/auth/firebase', { idToken: 'non-un-token' })).status, 401);
  const intruso = await token('uid-x', 'intruso@example.com');
  await post('/join/request', { idToken: intruso, role: 'parent', name: 'Intruso' });
  const jr2 = db.prepare("SELECT id FROM join_requests WHERE uid = 'uid-x'").get();
  await post(`/join-requests/${jr2.id}/decline`, {}, papa.cookie);
  r = await post('/join/status', { idToken: intruso });
  assert.equal(r.body.status, 'declined');
  assert.equal(r.cookie, undefined);
  pass('token non Google, di altri progetti o falsi rifiutati; chi viene rifiutato non entra');

  // App Android: accesso Google passando dal browser, con codice monouso e sfida PKCE.
  const pkce = () => {
    const verifier = crypto.randomBytes(32).toString('base64url');
    return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') };
  };
  let k = pkce();
  assert.equal((await post('/auth/handoff', { idToken: sara, challenge: 'corta' })).status, 400);
  r = await post('/auth/handoff', { idToken: sara, challenge: k.challenge });
  assert.ok(r.body.code);
  assert.equal(r.cookie, undefined);
  assert.equal((await post('/auth/handoff/redeem', { code: r.body.code, verifier: pkce().verifier })).status, 401);
  assert.equal((await post('/auth/handoff/redeem', { code: r.body.code, verifier: k.verifier })).status, 401);
  r = await post('/auth/handoff', { idToken: sara, challenge: k.challenge });
  const redeemed = await post('/auth/handoff/redeem', { code: r.body.code, verifier: k.verifier });
  assert.equal(redeemed.body.member.name, 'Sara');
  assert.ok(redeemed.cookie);
  assert.equal((await post('/auth/handoff/redeem', { code: r.body.code, verifier: k.verifier })).status, 401);
  pass('app Android: Google dal browser, il codice vale una volta sola e solo con il segreto dell\'app');
  k = pkce();
  const nuovo = await token('uid-nuovo', 'nuovo@example.com');
  r = await post('/auth/handoff', { idToken: nuovo, challenge: k.challenge });
  r = await post('/auth/handoff/redeem', { code: r.body.code, verifier: k.verifier });
  assert.equal(r.body.needsJoin, true);
  assert.ok(r.body.ticket.startsWith('mfat_'));
  assert.equal(r.body.token, undefined);
  const ticket = r.body.ticket;
  assert.equal((await post('/auth/handoff', { idToken: ticket, challenge: k.challenge })).status, 400);
  assert.equal((await post('/join/request', { idToken: ticket, role: 'helper', name: 'Nuovo' })).body.status, 'pending');
  assert.equal((await post('/join/status', { idToken: ticket })).body.status, 'pending');
  assert.equal((await post('/join/status', { idToken: 'mfat_inventato' })).status, 401);
  db.prepare("UPDATE google_handoffs SET expires_at = 1 WHERE kind = 'ticket'").run();
  assert.equal((await post('/join/status', { idToken: ticket })).status, 401);
  pass('app Android: chi non è in squadra riceve un biglietto per "Chi sei?", che scade');

  const put = async (path, body, cookie) => {
    const res = await realFetch(base + path, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-DQ': '1', Cookie: cookie }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const stateOf = async (cookie) => (await realFetch(`${base}/state`, { headers: { Cookie: cookie, 'X-DQ': '1' } })).json();
  assert.equal((await stateOf(papa.cookie)).theme, 'diario');
  assert.equal((await put('/me/theme', { theme: 'arcano' }, papa.cookie)).status, 200);
  assert.equal((await put('/me/theme', { theme: '<script>' }, papa.cookie)).status, 400);
  assert.equal((await stateOf(papa.cookie)).theme, 'arcano');
  pass('tema grafico salvato nel profilo di ognuno; temi sconosciuti rifiutati');
  server.close();
  globalThis.fetch = realFetch;
  delete process.env.FIREBASE_WEB_CONFIG;
}

console.log(`\n${ok} controlli superati ✅`);
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.exit(0);
