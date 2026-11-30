// API simulata per la demo nel browser: stessa forma delle risposte del server,
// dati in memoria, stessa logica di gioco condivisa (shared/).
import { levelInfo, computeReward, monsterInfo, MONSTER, computeBadges } from '../shared/game.js';
import * as T from '../shared/messages.js';
import { QUEST_TEMPLATES, PARENT_TEMPLATES, REWARD_TEMPLATES } from '../shared/templates.js';
import { DEFAULT_DEMO_SETTINGS } from './settings.js';

export const IS_DEMO = true;
const MIN = 60_000;
const pad = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const err = (status, message) => Object.assign(new Error(message), { status });
const clone = (x) => JSON.parse(JSON.stringify(x));
const wait = () => new Promise((r) => setTimeout(r, 120));

let D;
let nextId = 1000;
const id = () => nextId++;

function fresh() {
  const now = Date.now();
  const members = [
    { id: 1, name: 'Papà', role: 'parent', avatar: '🦉', color: '#ffb84d', pin: 'demo123', xp: 180, gems: 40, plays: 1, share_mood: 0, alexa_device: 'cucina', google_device: 'media_player.nest_cucina', google_email: 'papa@example.com', guardian: 0, phone: '+447700900456' },
    { id: 2, name: 'Leo', role: 'child', avatar: '🦊', color: '#8b7bff', pin: '1234', xp: 230, gems: 14, plays: 1, share_mood: 1, alexa_device: 'cameretta-leo', guardian: 0, phone: '' },
    { id: 3, name: 'Marco', role: 'helper', avatar: '🐺', color: '#2fd3b5', pin: '1234', xp: 40, gems: 5, plays: 0, share_mood: 0, guardian: 1, phone: '+447700900123' },
  ];
  let qid = 1;
  const quests = [
    ...QUEST_TEMPLATES.map((t) => ({ ...clone(t), id: qid++, assignee_id: 2, repeat_min: 5, max_nudges: 6, alexa: true, active: true })),
    ...PARENT_TEMPLATES.map((t) => ({ ...clone(t), id: qid++, assignee_id: 1, repeat_min: 5, max_nudges: 6, alexa: false, active: true })),
  ];
  const q = (p) => quests.find((x) => x.title.startsWith(p));
  const runs = [];
  const mk = (quest, due, extra = {}) => runs.push({
    id: id(), quest_id: quest.id, assignee_id: quest.assignee_id, day: todayKey(), due_at: due, status: 'waiting',
    nudges: 0, snoozed: false, steps_done: [], claimed_at: null, done_at: null, note: null, xp_awarded: 0, escalated: false, ...extra,
  });
  mk(q('Sveglia'), now - 6 * 60 * MIN, { status: 'done', claimed_at: now - 6 * 60 * MIN + 3 * MIN, xp_awarded: 25, steps_done: [0, 1, 2] });
  mk(q('Compiti'), now - 50 * MIN, { status: 'claimed', claimed_at: now - 12 * MIN, steps_done: [0, 1, 2, 3], nudges: 2 });
  mk(q('Zaino'), now - 4 * MIN, { status: 'active', nudges: 1, steps_done: [0] });
  mk(q('Doccia'), now + 95 * MIN);
  mk(q('Schermi'), now + 4 * 60 * MIN);
  mk(q('15 minuti'), now - 35 * MIN, { status: 'claimed', claimed_at: now - 6 * MIN });
  mk(q('Una lode'), now + 2 * 60 * MIN);
  const rewards = REWARD_TEMPLATES.map((r) => ({ ...r, id: id(), status: 'active' }));
  rewards.push({ id: id(), title: 'Gelato dopo la partita', icon: '🍦', cost: 0, status: 'proposed', proposed_by: 2 });
  D = {
    cur: 2, members, quests, runs, rewards,
    redemptions: [{ id: id(), reward_id: rewards[0].id, member_id: 2, cost: rewards[0].cost, status: 'pending', created_at: now - 20 * MIN }],
    praises: [{ id: id(), from_id: 1, to_id: 2, text: 'Stamattina sei uscito puntualissimo, grande! ⭐', seen: 0, created_at: now - 3 * 60 * MIN }],
    moods: [{ member_id: 2, mood: 2, shared: 1, created_at: now - 2 * 60 * MIN }],
    inbox: [], seen: { 1: 0, 2: 0, 3: 0 }, summons: [], photos: {}, settings: { ...DEFAULT_DEMO_SETTINGS },
    base: { weekXp: { 1: 160, 2: 310 }, streak: { 1: 2, 2: 4 } },
    sp: 58, interventions: [],
    // Storico finto degli ultimi 13 giorni: meno interventi col passare dei giorni.
    history: Array.from({ length: 13 }, (_, i) => {
      const d = new Date(now - (13 - i) * 86_400_000);
      const iv = [3, 2, 3, 2, 2, 1, 2, 1, 1, 2, 0, 1, 1][i];
      const au = [1, 2, 2, 3, 2, 3, 3, 4, 3, 3, 4, 4, 3][i];
      return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, autonomy: au, helped: Math.min(iv, 2), interventions: iv, planned: 5,
        sp: [96, 92, 95, 90, 86, 80, 82, 76, 72, 74, 66, 64, 60][i] };
    }),
    counts: { help: { 2: 1 }, breathe: { 2: 1 }, summons: { 2: 1 }, guarded: { 3: 1 } }, calmed: false, alexaCount: 37,
  };
}
fresh();

const me = () => { const m = D.members.find((x) => x.id === D.cur); if (!m) throw err(401, 'Accesso richiesto'); return m; };
const member = (mid) => D.members.find((x) => x.id === Number(mid));
const quest = (qid) => D.quests.find((x) => x.id === qid);
const runById = (rid) => { const r = D.runs.find((x) => x.id === Number(rid)); if (!r) throw err(404, 'Missione non trovata'); return r; };
const parentOnly = () => { if (me().role !== 'parent') throw err(403, 'Area riservata ai genitori'); };

function notify(mid, n) { D.inbox.push({ id: id(), member_id: mid, read: 0, created_at: Date.now(), ...n }); }
function vars(r, extra = {}) { const q = quest(r.quest_id); return { title: q.title, icon: q.icon, name: member(r.assignee_id).name, monster: D.settings.monster_name, ...extra }; }
function canValidate(v, r) { if (!v || v.id === r.assignee_id) return false; return v.role === 'parent' || (member(r.assignee_id).role === 'parent' && v.role === 'child'); }

function runDto(r) {
  const q = quest(r.quest_id);
  const a = member(r.assignee_id);
  return { ...clone(r), steps_done: [...r.steps_done], quest_id: q.id, title: q.title, icon: q.icon, steps: [...q.steps], time: hm(r.due_at),
    duration_min: q.duration_min, xp: q.xp, repeat_min: q.repeat_min,
    assignee: { id: a.id, name: a.name, avatar: a.avatar, color: a.color, role: a.role } };
}

const todayXp = (mid) => D.runs.filter((r) => r.assignee_id === mid && r.status === 'done').reduce((s, r) => s + r.xp_awarded, 0);
const stats = (m) => ({ weekXp: (D.base.weekXp[m.id] || 0) + todayXp(m.id), streak: D.base.streak[m.id] || 0, shieldsUsed: 0 });
const pub = (m, full) => ({ id: m.id, name: m.name, role: m.role, avatar: m.avatar, color: m.color, plays: !!m.plays, xp: m.xp, gems: m.gems,
  guardian: !!m.guardian, level: levelInfo(m.xp),
  ...(full ? { alexa_device: m.alexa_device || '', google_device: m.google_device || '', google_email: m.google_email || '', share_mood: !!m.share_mood, phone: m.phone || '' } : {}) });
const isGuardian = (m) => !!m && (m.role === 'helper' || !!m.guardian);
const GUARDIAN_XP = 10;
const GUARDIAN_GEMS = 5;
function dataUrlToBlob(d) {
  const [head, b64] = d.split(',');
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: head.slice(5, head.indexOf(';')) });
}
function helpToParents(r) {
  for (const p of D.members.filter((x) => x.role === 'parent' && x.id !== r.assignee_id)) notify(p.id, { kind: 'help', run_id: r.id, ...T.helpForParent(vars(r)) });
}

function monster() {
  const trend = D.history.slice(-6).map((h) => ({ day: h.day, sp: h.sp })).concat([{ day: todayKey(), sp: D.sp }]);
  return { ...monsterInfo(D.sp), name: D.settings.monster_name, trend, calmedWeeks: 2 };
}

function monsterAdd(delta) {
  const before = D.sp;
  D.sp = Math.max(0, Math.min(MONSTER.max, D.sp + delta));
  if (D.sp === 0 && before > 0) {
    for (const p of D.members) { p.gems += 25; notify(p.id, { kind: 'monster', ...T.monsterCalmedText({ monster: D.settings.monster_name, gems: 25 }) }); }
  }
  return { before, after: D.sp };
}

function approve(r, v, praise) {
  const q = quest(r.quest_id);
  const reward = computeReward(q, r);
  const m = member(r.assignee_id);
  const before = levelInfo(m.xp).level;
  Object.assign(r, { status: 'done', done_at: Date.now(), xp_awarded: reward.xp, note: praise || null });
  m.xp += reward.xp; m.gems += reward.gems;
  notify(m.id, { kind: 'validated', run_id: r.id, ...T.validatedForChild({ ...vars(r), xp: reward.xp, gems: reward.gems, praise, bonuses: reward.bonuses }) });
  const lv = levelInfo(m.xp);
  if (lv.level > before) notify(m.id, { kind: 'levelup', ...T.levelUpText({ level: lv.level, levelTitle: lv.title }) });
  if (praise && v) D.praises.push({ id: id(), from_id: v.id, to_id: m.id, text: praise, seen: 0, created_at: Date.now() });
  const acc = [...D.summons].reverse().find((x) => x.run_id === r.id && x.status === 'accepted');
  if (acc && acc.guardian_id !== m.id) {
    const g = member(acc.guardian_id);
    g.xp += GUARDIAN_XP; g.gems += GUARDIAN_GEMS;
    notify(g.id, { kind: 'guardian_thanks', run_id: r.id, ...T.guardianThanks({ ...vars(r), xp: GUARDIAN_XP }) });
  }
  const helped = D.interventions.some((x) => x.run_id === r.id);
  monsterAdd(MONSTER.mission + (helped ? 0 : MONSTER.autonomy));
  return reward;
}

function badges(m) {
  const done = D.runs.filter((r) => r.assignee_id === m.id && r.status === 'done').length + (m.role === 'child' ? 24 : 9);
  return computeBadges({ done, onTime: m.role === 'child' ? 7 : 2, streak: D.base.streak[m.id], calmedWeeks: 2,
    helpCount: D.counts.help[m.id] || 0, breathCount: D.counts.breathe[m.id] || 0,
    proposals: D.rewards.filter((w) => w.proposed_by === m.id).length,
    summons: D.counts.summons[m.id] || 0, guarded: D.counts.guarded[m.id] || 0 });
}

function state() {
  const m = me();
  const players = D.members.filter((x) => x.role === 'child' || (x.plays && x.role !== 'helper'));
  const st = {
    today: todayKey(),
    me: { ...pub(m, true), ...stats(m) },
    theme: m.theme || 'diario',
    family: D.settings.family_name,
    reminderMode: D.settings.reminder_mode,
    vapidPublicKey: '',
    members: D.members.map((x) => ({ ...pub(x, m.role === 'parent'), ...stats(x) })),
    leaderboard: players.map((x) => ({ id: x.id, name: x.name, avatar: x.avatar, color: x.color, ...stats(x) })).sort((a, b) => b.weekXp - a.weekXp),
    runs: D.runs.filter((r) => r.assignee_id === m.id).sort((a, b) => a.due_at - b.due_at).map(runDto),
    toValidate: D.runs.filter((r) => r.status === 'claimed' && canValidate(m, r)).map(runDto),
    monster: monster(),
    autonomyWeek: 9 + D.runs.filter((r) => r.assignee_id === m.id && r.status === 'done' && !D.interventions.some((x) => x.run_id === r.id)).length,
    badges: badges(m),
    praises: D.praises.filter((p) => p.to_id === m.id && !p.seen).reverse().map((p) => ({ ...p, from_name: member(p.from_id).name, from_avatar: member(p.from_id).avatar })),
    rewards: D.rewards.filter((w) => w.status === 'active').sort((a, b) => a.cost - b.cost),
    myProposals: D.rewards.filter((w) => w.status === 'proposed' && w.proposed_by === m.id),
    myRedemptions: D.redemptions.filter((x) => x.member_id === m.id).reverse()
      .map((x) => { const w = D.rewards.find((y) => y.id === x.reward_id); return { ...x, title: w.title, icon: w.icon }; }),
    inboxLast: Math.max(0, ...D.inbox.filter((n) => n.member_id === m.id).map((n) => n.id)),
    inboxSeen: D.seen[m.id] || 0,
    guardians: D.members.filter((x) => x.id !== m.id && isGuardian(x))
      .map((x) => ({ id: x.id, name: x.name, avatar: x.avatar, color: x.color, phone: x.phone || '' })),
    summonsForMe: D.summons.filter((x) => x.guardian_id === m.id && ['pending', 'accepted'].includes(x.status) && runById(x.run_id).status === 'help')
      .reverse().map((x) => { const f = member(x.from_id); return { ...x, from_name: f.name, from_avatar: f.avatar, from_phone: f.phone || '', run: runDto(runById(x.run_id)) }; }),
    mySummons: D.summons.filter((x) => x.from_id === m.id).reverse()
      .map((x) => { const g = member(x.guardian_id); return { id: x.id, run_id: x.run_id, status: x.status, created_at: x.created_at, guardian_name: g.name, guardian_avatar: g.avatar, guardian_phone: g.phone || '' }; }),
  };
  if (m.role === 'parent') {
    st.parent = {
      help: D.runs.filter((r) => r.status === 'help').map((r) => {
        const x = [...D.summons].reverse().find((y) => y.run_id === r.id);
        const g = x && member(x.guardian_id);
        return { ...runDto(r), summon: x ? { status: x.status, guardian_name: g.name, guardian_avatar: g.avatar } : null };
      }),
      escalated: D.runs.filter((r) => r.status === 'active' && r.escalated).map(runDto),
      todayAll: [...D.runs].sort((a, b) => a.due_at - b.due_at).map(runDto),
      redemptions: D.redemptions.filter((x) => x.status === 'pending').map((x) => {
        const w = D.rewards.find((y) => y.id === x.reward_id); const who = member(x.member_id);
        return { ...x, title: w.title, icon: w.icon, member_name: who.name, member_avatar: who.avatar };
      }),
      proposals: D.rewards.filter((w) => w.status === 'proposed').map((w) => ({ ...w, member_name: member(w.proposed_by)?.name, member_avatar: member(w.proposed_by)?.avatar })),
      moods: D.moods.filter((o) => o.shared).map((o) => ({ ...o, name: member(o.member_id).name, avatar: member(o.member_id).avatar })).reverse(),
      praiseCount: D.praises.filter((p) => p.from_id === m.id).length + 3,
      week: players.map((x) => {
        const rs = D.runs.filter((r) => r.assignee_id === x.id && r.due_at <= Date.now());
        const extra = x.role === 'child' ? { total: 20, done: 15 } : { total: 12, done: 9 };
        const iv = x.role === 'child' ? 5 + D.interventions.length : 0;
        return { id: x.id, name: x.name, avatar: x.avatar, interventions: iv, autonomy: x.role === 'child' ? 12 : 9, total: extra.total + rs.length,
          done: extra.done + rs.filter((r) => r.status === 'done').length, excused: rs.filter((r) => r.status === 'excused').length, missed: 0 };
      }),
      alexaUsage: D.alexaCount,
      alexaProvider: D.settings.alexa_provider,
    };
  }
  D.seen[m.id] = st.inboxLast;
  return clone(st);
}

const ok = async (fn) => { await wait(); const r = fn(); return r === undefined ? { ok: true } : r; };

export const api = {
  status: () => ok(() => ({ needsSetup: false, googleClientId: '', fcm: false, family: D.settings.family_name, members: D.members.map((m) => ({ id: m.id, name: m.name, role: m.role, avatar: m.avatar, color: m.color })) })),
  googleLogin: () => ok(() => { throw err(501, 'Nella demo l\'accesso con Google non è attivo'); }),
  setup: () => ok(() => {}),
  login: (mid, pin) => ok(() => { const m = member(mid); if (!m || m.pin !== String(pin)) throw err(401, `PIN non corretto (demo: ${m?.role === 'parent' ? 'demo123' : '1234'})`); D.cur = m.id; }),
  logout: () => ok(() => { D.cur = null; }),
  state: () => ok(state),

  claim: (rid) => ok(() => {
    const r = runById(rid);
    if (!['active', 'waiting', 'help'].includes(r.status)) throw err(409, 'Questa missione non è aperta');
    Object.assign(r, { status: 'claimed', claimed_at: Date.now() });
    for (const v of D.members.filter((x) => canValidate(x, r))) notify(v.id, { kind: 'validate', run_id: r.id, ...T.claimedForParent(vars(r)) });
  }),
  step: (rid, i, done) => ok(() => { const r = runById(rid); const s = new Set(r.steps_done); done ? s.add(i) : s.delete(i); r.steps_done = [...s].sort(); }),
  snooze: (rid) => ok(() => { const r = runById(rid); if (r.snoozed) throw err(409, 'Hai già usato il rinvio per questa missione'); r.snoozed = true; }),
  help: (rid, guardianId) => ok(() => {
    const r = runById(rid);
    const canReask = r.status === 'help' && guardianId;
    if (!['active', 'waiting'].includes(r.status) && !canReask) throw err(409, 'Questa missione non è aperta');
    const g = guardianId ? member(guardianId) : null;
    if (guardianId && (!isGuardian(g) || g.id === r.assignee_id)) throw err(400, 'Questo membro non è un Guardiano');
    r.status = 'help';
    D.counts.help[r.assignee_id] = (D.counts.help[r.assignee_id] || 0) + 1;
    if (!g) { helpToParents(r); return undefined; }
    D.summons.filter((x) => x.run_id === r.id && x.status === 'pending').forEach((x) => { x.status = 'expired'; });
    const sid = id();
    D.summons.push({ id: sid, run_id: r.id, from_id: r.assignee_id, guardian_id: g.id, status: 'pending', created_at: Date.now(), answered_at: null });
    D.counts.summons[r.assignee_id] = (D.counts.summons[r.assignee_id] || 0) + 1;
    const v = vars(r, { guardian: g.name });
    notify(g.id, { kind: 'summon', run_id: r.id, ...T.summonForGuardian(v) });
    for (const p of D.members.filter((x) => x.role === 'parent' && x.id !== r.assignee_id && x.id !== g.id)) notify(p.id, { kind: 'summon_info', run_id: r.id, ...T.summonInfoForParent(v) });
    return { ok: true, summonId: sid };
  }),
  answerSummon: (sid, answer) => ok(() => {
    const s = D.summons.find((x) => x.id === Number(sid));
    if (!s) throw err(404, 'Evocazione non trovata');
    if (s.guardian_id !== D.cur) throw err(403, 'Questa evocazione non è per te');
    if (s.status !== 'pending') throw err(409, 'Hai già risposto a questa evocazione');
    const accept = answer === 'accept';
    Object.assign(s, { status: accept ? 'accepted' : 'declined', answered_at: Date.now() });
    const r = runById(s.run_id);
    const v = vars(r, { guardian: me().name });
    if (accept) {
      D.counts.guarded[D.cur] = (D.counts.guarded[D.cur] || 0) + 1;
      notify(s.from_id, { kind: 'spell', run_id: r.id, ...T.guardianComingForChild(v) });
      return { ok: true, monster: monsterAdd(MONSTER.spell) };
    }
    notify(s.from_id, { kind: 'summon_declined', run_id: r.id, ...T.guardianBusyForChild(v) });
    if (r.status === 'help') helpToParents(r);
    return undefined;
  }),
  photo: (rid, data) => ok(() => {
    const r = runById(rid);
    const m = /^data:image\/(jpeg|png|webp);base64,/.exec(String(data || ''));
    if (!m) throw err(400, 'Immagine non valida');
    if (r.photo) delete D.photos[r.photo];
    const name = `${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    D.photos[name] = data;
    Object.assign(r, { photo: name, photo_at: Date.now() });
    return { ok: true, photo: name };
  }),
  photoBlob: async (name) => { await wait(); const d = D.photos[name]; if (!d) throw err(404, 'Foto scaduta'); return dataUrlToBlob(d); },
  validate: (rid, praise) => ok(() => {
    const r = runById(rid);
    if (r.status !== 'claimed') throw err(409, 'Questa missione non è in attesa di conferma');
    if (!canValidate(me(), r)) throw err(403, 'Non puoi convalidare questa missione');
    return { ok: true, reward: approve(r, me(), praise) };
  }),
  reject: (rid, note) => ok(() => {
    const r = runById(rid);
    Object.assign(r, { status: 'active', claimed_at: null, note: note || null, nudges: 1 });
    notify(r.assignee_id, { kind: 'rejected', run_id: r.id, ...T.rejectedForChild({ ...vars(r), note }) });
  }),
  resume: (rid) => ok(() => { parentOnly(); Object.assign(runById(rid), { status: 'active', escalated: false, nudges: 1 }); }),
  excuse: (rid) => ok(() => { parentOnly(); runById(rid).status = 'excused'; }),
  intervene: (rid) => ok(() => {
    parentOnly();
    const r = runById(rid);
    if (!['active', 'help'].includes(r.status)) throw err(409, 'Si può registrare solo su una missione aperta');
    D.interventions.push({ run_id: r.id, at: Date.now() });
    Object.assign(r, { status: 'active', escalated: false, nudges: 1 });
    return { ok: true, monster: monsterAdd(MONSTER.intervention) };
  }),
  stats: (days = 14) => ok(() => {
    parentOnly();
    const done = D.runs.filter((r) => r.assignee_id === 2 && r.status === 'done');
    const helped = done.filter((r) => D.interventions.some((x) => x.run_id === r.id)).length;
    const today = { day: todayKey(), autonomy: done.length - helped, helped, interventions: D.interventions.length, planned: 5, sp: D.sp };
    const series = D.history.concat([today]).slice(-days);
    const hardest = [{ title: 'Zaino pronto e vestiti per domani', icon: '🎒', n: 6 + D.interventions.length }, { title: 'Compiti: primo round da 25 minuti', icon: '📚', n: 4 }, { title: 'Schermi off e relax', icon: '📵', n: 2 }];
    return { days, series, hardest, monster: monster() };
  }),

  quests: () => ok(() => { parentOnly(); return { quests: clone(D.quests), templates: QUEST_TEMPLATES }; }),
  saveQuest: (q) => ok(() => {
    parentOnly();
    if (!q.title) throw err(400, 'Dai un nome alla missione');
    if (!q.days.length) throw err(400, 'Scegli almeno un giorno');
    if (q.id) Object.assign(D.quests.find((x) => x.id === q.id), q);
    else D.quests.push({ ...q, id: id() });
  }),
  deleteQuest: (qid) => ok(() => { parentOnly(); D.quests.find((x) => x.id === Number(qid)).active = false; }),

  addReward: (r) => ok(() => {
    const m = me();
    if (m.role === 'parent') D.rewards.push({ id: id(), title: r.title, icon: r.icon, cost: r.cost, status: 'active' });
    else {
      D.rewards.push({ id: id(), title: r.title, icon: r.icon, cost: 0, status: 'proposed', proposed_by: m.id });
      for (const p of D.members.filter((x) => x.role === 'parent')) notify(p.id, { kind: 'proposal', title: `🤝 Nuova proposta da ${m.name}`, body: `${r.icon} ${r.title}` });
    }
  }),
  updateReward: (rid, b) => ok(() => {
    parentOnly();
    const w = D.rewards.find((x) => x.id === Number(rid));
    const wasProposed = w.status === 'proposed';
    Object.assign(w, Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)));
    if (wasProposed && w.status === 'active' && w.proposed_by) notify(w.proposed_by, { kind: 'proposal_ok', title: '🤝 Proposta accettata!', body: `«${w.title}» è nel negozio: costa ${w.cost} 💎` });
  }),
  redeem: (rid) => ok(() => {
    const m = me(); const w = D.rewards.find((x) => x.id === Number(rid));
    if (m.gems < w.cost) throw err(409, 'Gemme non ancora sufficienti: ci sei quasi!');
    m.gems -= w.cost;
    D.redemptions.push({ id: id(), reward_id: w.id, member_id: m.id, cost: w.cost, status: 'pending', created_at: Date.now() });
    for (const p of D.members.filter((x) => x.role === 'parent' && x.id !== m.id)) notify(p.id, { kind: 'redeem', title: `🎁 ${m.name} vuole un premio`, body: `${w.icon} ${w.title}` });
  }),
  decideRedemption: (rid, decision) => ok(() => {
    parentOnly();
    const x = D.redemptions.find((y) => y.id === Number(rid));
    const w = D.rewards.find((y) => y.id === x.reward_id);
    x.status = decision === 'approve' ? 'approved' : 'declined';
    if (decision === 'decline') member(x.member_id).gems += x.cost;
    notify(x.member_id, decision === 'approve'
      ? { kind: 'redeem_ok', title: '🎁 Premio sbloccato!', body: `${w.icon} ${w.title}: goditelo!` }
      : { kind: 'redeem_later', title: '🎁 Premio rimandato', body: `${w.icon} ${w.title}: gemme restituite. Ne parliamo?` });
  }),

  praise: (to, text) => ok(() => {
    const m = me();
    D.praises.push({ id: id(), from_id: m.id, to_id: Number(to), text, seen: 0, created_at: Date.now() });
    notify(Number(to), { kind: 'praise', title: `💌 Messaggio da ${m.name}`, body: text });
  }),
  praisesSeen: () => ok(() => { D.praises.filter((p) => p.to_id === D.cur).forEach((p) => { p.seen = 1; }); }),
  mood: (v) => ok(() => { const m = me(); D.moods.push({ member_id: m.id, mood: v, shared: m.share_mood, created_at: Date.now() }); return { ok: true, shared: !!m.share_mood }; }),
  shareMood: (s) => ok(() => { me().share_mood = s ? 1 : 0; }),
  setTheme: (t) => ok(() => { me().theme = t; return { ok: true, theme: t }; }),
  breathe: () => ok(() => { D.counts.breathe[D.cur] = (D.counts.breathe[D.cur] || 0) + 1; }),

  inbox: (after) => ok(() => ({ items: D.inbox.filter((n) => n.member_id === D.cur && n.id > Number(after)) })),
  pushSubscribe: () => ok(() => {}),
  pushTest: () => ok(() => {}),
  fcmRegister: () => ok(() => {}),

  addMember: (b) => ok(() => { parentOnly(); D.members.push({ id: id(), xp: 0, gems: 0, color: '#2fd3b5', share_mood: 0, ...b, plays: b.plays && b.role !== 'helper' ? 1 : 0, guardian: b.guardian ? 1 : 0 }); }),
  updateMember: (mid, b) => ok(() => { parentOnly(); const m = member(mid); Object.assign(m, { ...b, plays: b.plays && b.role !== 'helper' ? 1 : 0, guardian: b.guardian ? 1 : 0 }); }),
  deleteMember: (mid) => ok(() => { parentOnly(); D.members = D.members.filter((m) => m.id !== Number(mid)); }),
  settings: () => ok(() => { parentOnly(); return { ...D.settings }; }),
  saveSettings: (s) => ok(() => { parentOnly(); Object.assign(D.settings, s, { alexa_token: '••••••' }); }),
  voiceTest: () => ok(() => { D.alexaCount++; return { alexa: { ok: true }, google: { ok: true } }; }),
  report: () => ok(() => ({})),
};

// ---------- Controlli della barra demo ----------
export const demo = {
  reset() { const cur = D.cur; fresh(); D.cur = cur || 2; },
  loginAs(mid) { D.cur = mid; },
  current: () => D.cur,
  simulateNudge() {
    let r = D.runs.find((x) => x.assignee_id === 2 && x.status === 'active');
    if (!r) {
      r = D.runs.find((x) => x.assignee_id === 2 && x.status === 'waiting');
      if (!r) return null;
      Object.assign(r, { status: 'active', due_at: Date.now(), nudges: 0 });
    }
    const t = T.nudgeText(r.nudges, vars(r));
    r.nudges++;
    D.alexaCount++;
    notify(2, { kind: 'nudge', run_id: r.id, title: t.title, body: t.body });
    return t.speech;
  },
};
