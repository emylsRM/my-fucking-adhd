// Motore delle missioni: genera le missioni del giorno, invia i promemoria a
// intervalli, gestisce dichiarazione, convalida, aiuto, rinvio e ricompense.
import { db, getSetting, setSetting, logEvent, member, parents } from './db.js';
import { dayKey, atTime, weekKey, addDays } from './time.js';
import { notify } from './notify.js';
import { computeReward, levelInfo, monsterInfo, MONSTER } from '../shared/game.js';
import * as T from '../shared/messages.js';

const PARENT_REMINDER_MAX = 6;
const GUARDIAN_XP = 10;
const GUARDIAN_GEMS = 5;
const CHEST_GEMS = 25;

const quest = (id) => db.prepare('SELECT * FROM quests WHERE id = ?').get(id);
export const runById = (id) => db.prepare('SELECT * FROM runs WHERE id = ?').get(id);

function vars(run, extra = {}) {
  const q = quest(run.quest_id);
  const m = member(run.assignee_id);
  return { title: q.title, icon: q.icon, name: m.name, monster: getSetting('monster_name'), ...extra };
}

// ---------- Generazione giornaliera ----------
export function ensureRuns(day = dayKey()) {
  const dow = new Date(atTime(day, '12:00')).getDay();
  const quests = db.prepare(`
    SELECT q.* FROM quests q JOIN members m ON m.id = q.assignee_id
    WHERE q.active = 1 AND (m.role = 'child' OR m.plays = 1)`).all();
  const ins = db.prepare(`INSERT OR IGNORE INTO runs(quest_id, assignee_id, day, due_at, steps_done)
                          VALUES (?, ?, ?, ?, '[]')`);
  for (const q of quests) {
    if (!JSON.parse(q.days).includes(dow)) continue;
    const due = atTime(day, q.time);
    // Missione creata/modificata dopo il suo orario di oggi: parte da domani.
    if (Math.max(q.created_at, q.updated_at || 0) > due && day === dayKey()) continue;
    ins.run(q.id, q.assignee_id, day, due);
  }
}

// Chiusura dei giorni passati: niente penalità, solo archiviazione.
export function rollover(today = dayKey()) {
  db.prepare(`UPDATE runs SET status = 'missed', next_nudge_at = NULL
              WHERE day < ? AND status IN ('waiting','active','help')`).run(today);
  db.prepare(`UPDATE summons SET status = 'expired' WHERE status = 'pending'
              AND run_id IN (SELECT id FROM runs WHERE day < ?)`).run(today);
  if (getSetting('auto_trust') === '1') {
    const pending = db.prepare(`SELECT * FROM runs WHERE day < ? AND status = 'claimed'`).all(today);
    for (const r of pending) approve(r, null, 'Convalidata automaticamente: ci fidiamo! 🤝');
  }
}

// Quando una missione viene modificata, aggiorna l'istanza di oggi non ancora partita.
export function syncTodayRun(q) {
  const today = dayKey();
  const run = db.prepare('SELECT * FROM runs WHERE quest_id = ? AND day = ?').get(q.id, today);
  if (run && run.status === 'waiting') {
    const dow = new Date().getDay();
    if (!q.active || !JSON.parse(q.days).includes(dow)) {
      db.prepare('DELETE FROM runs WHERE id = ?').run(run.id);
    } else {
      db.prepare('UPDATE runs SET due_at = ?, assignee_id = ? WHERE id = ?').run(atTime(today, q.time), q.assignee_id, run.id);
    }
  }
}

// Aggiornamento rapido dello stato (senza notifiche): usato anche dalle API.
export function syncState(now = Date.now()) {
  const today = dayKey(new Date(now));
  rollover(today);
  ensureRuns(today);
  // Missioni che iniziano adesso: il primo promemoria parte al prossimo tick.
  db.prepare(`UPDATE runs SET status = 'active', next_nudge_at = ?
              WHERE status = 'waiting' AND due_at <= ?`).run(now, now);
}

// ---------- Tick periodico ----------
let ticking = false;
export async function tick(now = Date.now()) {
  if (ticking) return;
  ticking = true;
  try {
    syncState(now);

    const strict = getSetting('reminder_mode') === 'strict';

    // Promemoria al figlio/giocatore
    const due = db.prepare(`SELECT * FROM runs WHERE next_nudge_at IS NOT NULL AND next_nudge_at <= ?
                            AND status IN ('active','claimed')`).all(now);
    for (const r of due) {
      const q = quest(r.quest_id);
      if (r.status === 'claimed') {
        if (!strict) { db.prepare('UPDATE runs SET next_nudge_at = NULL WHERE id = ?').run(r.id); continue; }
        const t = T.waitingConfirmText(vars(r));
        db.prepare('UPDATE runs SET next_nudge_at = ? WHERE id = ?').run(now + q.repeat_min * 60_000, r.id);
        await notify(r.assignee_id, { kind: 'nudge', runId: r.id, ...t, speech: q.alexa ? t.speech : null });
        continue;
      }
      if (!strict && r.nudges >= q.max_nudges) {
        // Basta promemoria al ragazzo: ora serve una persona, non una sveglia.
        db.prepare('UPDATE runs SET next_nudge_at = NULL, escalated = 1 WHERE id = ?').run(r.id);
        const t = T.escalationForParent(vars(r));
        for (const p of parents()) if (p.id !== r.assignee_id) await notify(p.id, { kind: 'escalation', runId: r.id, ...t });
        logEvent(r.assignee_id, 'escalation', { run: r.id });
        continue;
      }
      const t = T.nudgeText(r.nudges, vars(r));
      db.prepare('UPDATE runs SET nudges = nudges + 1, next_nudge_at = ? WHERE id = ?')
        .run(now + q.repeat_min * 60_000, r.id);
      await notify(r.assignee_id, {
        kind: 'nudge', runId: r.id, title: t.title, body: t.body,
        speech: q.alexa ? t.speech : null, urgent: true,
        actions: [{ action: 'claim', title: '✅ Fatto!' }, { action: 'snooze', title: '⏰ +10 min' }],
      });
    }

    // Promemoria ai genitori per le convalide in sospeso
    const waiting = db.prepare(`SELECT * FROM runs WHERE status = 'claimed' AND next_parent_nudge_at IS NOT NULL
                                AND next_parent_nudge_at <= ?`).all(now);
    for (const r of waiting) {
      const q = quest(r.quest_id);
      if (r.parent_nudges >= PARENT_REMINDER_MAX) {
        db.prepare('UPDATE runs SET next_parent_nudge_at = NULL WHERE id = ?').run(r.id);
        continue;
      }
      db.prepare('UPDATE runs SET parent_nudges = parent_nudges + 1, next_parent_nudge_at = ? WHERE id = ?')
        .run(now + q.repeat_min * 60_000, r.id);
      const t = T.claimedReminderForParent(vars(r));
      for (const v of validatorsFor(r)) {
        await notify(v.id, { kind: 'validate', runId: r.id, ...t, actions: validateActions(), requireInteraction: true });
      }
    }
  } catch (err) {
    console.error('[engine] tick', err);
  } finally {
    ticking = false;
  }
}

// ---------- Chi può convalidare ----------
// Le missioni del figlio le convalida un genitore; quelle dei genitori il figlio
// o l'altro genitore (reciprocità: anche i grandi giocano).
export function canValidate(validator, run) {
  if (!validator || validator.id === run.assignee_id) return false;
  const assignee = member(run.assignee_id);
  // I genitori convalidano le missioni dei ragazzi; i ragazzi quelle dei genitori.
  // I Guardiani (helper) aiutano ma non convalidano: niente notifiche di controllo per loro.
  return validator.role === 'parent' || (assignee.role === 'parent' && validator.role === 'child');
}

function validatorsFor(run) {
  return db.prepare('SELECT * FROM members').all().filter((m) => canValidate(m, run));
}

const validateActions = () => [{ action: 'approve', title: '👍 Confermo' }, { action: 'reject', title: '🧩 Non ancora' }];

// ---------- Azioni ----------
export async function claim(run, by) {
  if (!['active', 'waiting', 'help'].includes(run.status)) throw httpError(409, 'Questa missione non è aperta');
  const now = Date.now();
  const strict = getSetting('reminder_mode') === 'strict';
  const q = quest(run.quest_id);
  db.prepare(`UPDATE runs SET status = 'claimed', claimed_at = ?, next_nudge_at = ?,
              parent_nudges = 0, next_parent_nudge_at = ? WHERE id = ?`)
    .run(now, strict ? now + q.repeat_min * 60_000 : null, now + q.repeat_min * 60_000, run.id);
  logEvent(by.id, 'claim', { run: run.id });
  const t = T.claimedForParent(vars(run));
  const announceParent = getSetting('alexa_parent_on_claim') === '1';
  for (const v of validatorsFor(run)) {
    await notify(v.id, {
      kind: 'validate', runId: run.id, title: t.title, body: t.body,
      speech: announceParent ? t.speech : null, urgent: true, requireInteraction: true, actions: validateActions(),
    });
  }
}

function approve(run, validator, praise) {
  const q = quest(run.quest_id);
  const reward = computeReward(q, run);
  const before = member(run.assignee_id);
  const now = Date.now();
  db.transaction(() => {
    db.prepare(`UPDATE runs SET status = 'done', done_at = ?, validated_by = ?, xp_awarded = ?, gems_awarded = ?,
                next_nudge_at = NULL, next_parent_nudge_at = NULL, note = ? WHERE id = ?`)
      .run(now, validator?.id ?? null, reward.xp, reward.gems, praise || null, run.id);
    db.prepare('UPDATE members SET xp = xp + ?, gems = gems + ? WHERE id = ?').run(reward.xp, reward.gems, run.assignee_id);
  })();
  logEvent(run.assignee_id, 'done', { run: run.id, xp: reward.xp, by: validator?.id ?? null, onTime: reward.bonuses.length > 0 });
  const after = member(run.assignee_id);
  const lvBefore = levelInfo(before.xp).level;
  const lv = levelInfo(after.xp);
  const jobs = [];
  jobs.push(notify(run.assignee_id, {
    kind: 'validated', runId: run.id,
    ...T.validatedForChild({ ...vars(run), xp: reward.xp, gems: reward.gems, praise, bonuses: reward.bonuses }),
  }));
  if (lv.level > lvBefore) {
    logEvent(run.assignee_id, 'levelup', { level: lv.level });
    jobs.push(notify(run.assignee_id, { kind: 'levelup', ...T.levelUpText({ level: lv.level, levelTitle: lv.title }) }));
  }
  if (praise && validator) {
    db.prepare('INSERT INTO praises(from_id, to_id, text, created_at) VALUES (?, ?, ?, ?)').run(validator.id, run.assignee_id, praise, now);
  }
  // Il Guardiano che ha risposto all'evocazione riceve la sua parte di gloria.
  const g = db.prepare(`SELECT guardian_id FROM summons WHERE run_id = ? AND status = 'accepted' ORDER BY id DESC LIMIT 1`).get(run.id);
  if (g && g.guardian_id !== run.assignee_id) {
    db.prepare('UPDATE members SET xp = xp + ?, gems = gems + ? WHERE id = ?').run(GUARDIAN_XP, GUARDIAN_GEMS, g.guardian_id);
    jobs.push(notify(g.guardian_id, { kind: 'guardian_thanks', runId: run.id, ...T.guardianThanks({ ...vars(run), xp: GUARDIAN_XP }) }));
  }
  // Ogni missione rimpicciolisce il mostro; se fatta senza interventi, di più.
  const helped = db.prepare('SELECT COUNT(*) c FROM interventions WHERE run_id = ?').get(run.id).c > 0;
  jobs.push(monsterAdd(MONSTER.mission + (helped ? 0 : MONSTER.autonomy), helped ? 'mission' : 'autonomy', run.id));
  return Promise.allSettled(jobs).then(() => reward);
}

export async function validate(run, validator, praise) {
  if (run.status !== 'claimed') throw httpError(409, 'Questa missione non è in attesa di conferma');
  if (!canValidate(validator, run)) throw httpError(403, 'Non puoi convalidare questa missione');
  return approve(run, validator, praise);
}

export async function reject(run, validator, note) {
  if (run.status !== 'claimed') throw httpError(409, 'Questa missione non è in attesa di conferma');
  if (!canValidate(validator, run)) throw httpError(403, 'Non puoi gestire questa missione');
  const q = quest(run.quest_id);
  // Si riparte con calma: primo nuovo promemoria dopo un intervallo intero.
  db.prepare(`UPDATE runs SET status = 'active', claimed_at = NULL, nudges = 1, escalated = 0,
              next_nudge_at = ?, next_parent_nudge_at = NULL, note = ? WHERE id = ?`)
    .run(Date.now() + q.repeat_min * 60_000, note || null, run.id);
  logEvent(validator.id, 'reject', { run: run.id });
  await notify(run.assignee_id, { kind: 'rejected', runId: run.id, ...T.rejectedForChild({ ...vars(run), note }) });
}

export async function snooze(run, by) {
  if (run.status !== 'active') throw httpError(409, 'Puoi rimandare solo una missione in corso');
  if (run.snoozed) throw httpError(409, 'Hai già usato il rinvio per questa missione');
  db.prepare('UPDATE runs SET snoozed = 1, next_nudge_at = ? WHERE id = ?').run(Date.now() + 10 * 60_000, run.id);
  logEvent(by.id, 'snooze', { run: run.id });
}

// Chi può essere evocato come Guardiano: i membri "helper" e chi ha il flag guardiano.
export function isGuardian(m) {
  return !!m && (m.role === 'helper' || !!m.guardian);
}

async function helpToParents(run) {
  const t = T.helpForParent(vars(run));
  for (const p of parents()) if (p.id !== run.assignee_id) {
    await notify(p.id, { kind: 'help', runId: run.id, ...t, speech: getSetting('alexa_parent_on_claim') === '1' ? t.speech : null, urgent: true });
  }
}

// Richiesta di aiuto: ai genitori oppure a un Guardiano (evocazione).
export async function askHelp(run, by, guardianId = null) {
  const canReask = run.status === 'help' && guardianId;
  if (!['active', 'waiting'].includes(run.status) && !canReask) throw httpError(409, 'Questa missione non è aperta');
  const g = guardianId ? member(guardianId) : null;
  if (guardianId && (!isGuardian(g) || g.id === run.assignee_id)) throw httpError(400, 'Questo membro non è un Guardiano');
  db.prepare(`UPDATE runs SET status = 'help', next_nudge_at = NULL WHERE id = ?`).run(run.id);
  logEvent(by.id, g ? 'summon' : 'help', { run: run.id, guardian: g?.id });
  if (!g) return helpToParents(run);
  db.prepare(`UPDATE summons SET status = 'expired' WHERE run_id = ? AND status = 'pending'`).run(run.id);
  const id = Number(db.prepare('INSERT INTO summons(run_id, from_id, guardian_id, created_at) VALUES (?, ?, ?, ?)')
    .run(run.id, run.assignee_id, g.id, Date.now()).lastInsertRowid);
  const v = vars(run, { guardian: g.name });
  await notify(g.id, { kind: 'summon', runId: run.id, ...T.summonForGuardian(v), urgent: true, requireInteraction: true });
  for (const p of parents()) if (p.id !== run.assignee_id && p.id !== g.id) {
    await notify(p.id, { kind: 'summon_info', runId: run.id, ...T.summonInfoForParent(v) });
  }
  return { summonId: id };
}

// Il Guardiano risponde: "Arrivo!" (incantesimo contro il mostro) oppure "Ora non posso".
export async function answerSummon(summonId, by, accept) {
  const s = db.prepare('SELECT * FROM summons WHERE id = ?').get(summonId);
  if (!s) throw httpError(404, 'Evocazione non trovata');
  if (s.guardian_id !== by.id) throw httpError(403, 'Questa evocazione non è per te');
  if (s.status !== 'pending') throw httpError(409, 'Hai già risposto a questa evocazione');
  const run = runById(s.run_id);
  db.prepare('UPDATE summons SET status = ?, answered_at = ? WHERE id = ?').run(accept ? 'accepted' : 'declined', Date.now(), s.id);
  const v = vars(run, { guardian: by.name });
  if (accept) {
    logEvent(by.id, 'guardian_accept', { run: run.id });
    await notify(s.from_id, { kind: 'spell', runId: run.id, ...T.guardianComingForChild(v) });
    return monsterAdd(MONSTER.spell, 'spell', run.id);
  }
  await notify(s.from_id, { kind: 'summon_declined', runId: run.id, ...T.guardianBusyForChild(v) });
  if (run.status === 'help') await helpToParents(run);
  return null;
}

export async function resume(run, by) {
  const paused = run.status === 'help' || (run.status === 'active' && run.escalated);
  if (!paused) throw httpError(409, 'La missione non è in pausa');
  const q = quest(run.quest_id);
  db.prepare(`UPDATE runs SET status = 'active', nudges = 1, escalated = 0, next_nudge_at = ? WHERE id = ?`)
    .run(Date.now() + q.repeat_min * 60_000, run.id);
  logEvent(by.id, 'resume', { run: run.id });
}

export async function excuse(run, by) {
  if (['done', 'excused'].includes(run.status)) throw httpError(409, 'Missione già chiusa');
  db.prepare(`UPDATE runs SET status = 'excused', next_nudge_at = NULL, next_parent_nudge_at = NULL WHERE id = ?`).run(run.id);
  logEvent(by.id, 'excuse', { run: run.id });
}

export function toggleStep(run, index, done) {
  const q = quest(run.quest_id);
  const steps = JSON.parse(q.steps);
  if (index < 0 || index >= steps.length) throw httpError(400, 'Passo non valido');
  const set = new Set(JSON.parse(run.steps_done));
  if (done) set.add(index); else set.delete(index);
  db.prepare('UPDATE runs SET steps_done = ? WHERE id = ?').run(JSON.stringify([...set].sort()), run.id);
}

// ---------- Mostro dello stress (della famiglia) ----------
export function monsterSp() {
  return Number(getSetting('monster_sp') ?? MONSTER.start);
}

// Applica punti al mostro e registra lo storico. Quando arriva a zero apre il
// forziere della settimana (una volta sola) per tutta la squadra.
export async function monsterAdd(delta, reason, runId = null) {
  const before = monsterSp();
  const after = Math.max(0, Math.min(MONSTER.max, before + delta));
  setSetting('monster_sp', after);
  db.prepare('INSERT INTO monster_log(delta, sp_after, reason, run_id, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(after - before, after, reason, runId, Date.now());
  if (after === 0 && before > 0) {
    const wk = weekKey();
    const fresh = db.prepare('INSERT OR IGNORE INTO weeks(week, calmed_at) VALUES (?, ?)').run(wk, Date.now()).changes;
    if (fresh) {
      const name = getSetting('monster_name');
      for (const p of db.prepare("SELECT * FROM members WHERE role = 'child' OR plays = 1").all()) {
        db.prepare('UPDATE members SET gems = gems + ? WHERE id = ?').run(CHEST_GEMS, p.id);
        await notify(p.id, { kind: 'monster', ...T.monsterCalmedText({ monster: name, gems: CHEST_GEMS }) });
      }
      logEvent(null, 'monster_calmed', { week: wk });
    }
  }
  return { before, after };
}

export function monsterState() {
  const info = monsterInfo(monsterSp());
  // Forza a fine giornata negli ultimi 7 giorni (per il mini grafico).
  const today = dayKey();
  const trend = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i);
    const end = atTime(d, '23:59') + 59_999;
    const row = db.prepare('SELECT sp_after FROM monster_log WHERE created_at <= ? ORDER BY id DESC LIMIT 1').get(end);
    trend.push({ day: d, sp: row ? row.sp_after : MONSTER.start });
  }
  return {
    ...info, name: getSetting('monster_name'), trend,
    calmedWeeks: db.prepare('SELECT COUNT(*) c FROM weeks WHERE calmed_at IS NOT NULL').get().c,
  };
}

// Un genitore ha dovuto ricordarglielo di persona: il mostro prende forza,
// i promemoria ripartono con calma. Il ragazzo NON perde nulla.
export async function intervene(run, by) {
  if (!['active', 'help'].includes(run.status)) throw httpError(409, 'Si può registrare solo su una missione aperta');
  if (by.role !== 'parent' || by.id === run.assignee_id) throw httpError(403, 'Solo un genitore può registrare un intervento');
  const q = quest(run.quest_id);
  db.prepare('INSERT INTO interventions(run_id, child_id, by_id, created_at) VALUES (?, ?, ?, ?)')
    .run(run.id, run.assignee_id, by.id, Date.now());
  db.prepare(`UPDATE runs SET status = 'active', escalated = 0, nudges = 1, next_nudge_at = ? WHERE id = ?`)
    .run(Date.now() + q.repeat_min * 60_000, run.id);
  logEvent(by.id, 'intervention', { run: run.id });
  return monsterAdd(MONSTER.intervention, 'intervention', run.id);
}

// ---------- Statistiche ----------
export function dayStats(memberId, fromDay, toDay) {
  return db.prepare(`SELECT day, COUNT(*) total,
                       SUM(CASE WHEN status IN ('done','excused') THEN 1 ELSE 0 END) ok
                     FROM runs WHERE assignee_id = ? AND day BETWEEN ? AND ?
                     GROUP BY day ORDER BY day DESC`).all(memberId, fromDay, toDay);
}

export function streakInput(memberId) {
  const today = dayKey();
  const rows = dayStats(memberId, addDays(today, -60), today);
  // Oggi conta solo se è già "buono" (la giornata non è finita).
  return rows.filter((r) => r.day !== today || r.ok / r.total >= 0.75);
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
