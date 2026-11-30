// Logica di gioco condivisa tra server e browser (nessuna dipendenza).
// Principio guida: solo rinforzi positivi. Nessuna perdita di punti, nessuna
// penalità: il mostro non "vince" mai, al massimo non si calma ancora.

export const LEVEL_TITLES = [
  [1, 'Recluta del Tempo'],
  [3, 'Esploratore'],
  [5, 'Cavaliere della Routine'],
  [8, 'Guardiano della Calma'],
  [12, 'Maestro del Focus'],
  [16, 'Leggenda Zen'],
  [20, 'Domatore di Mostri'],
];

// XP cumulativi necessari per raggiungere il livello n (liv.2 = 100, liv.3 = 250, ...)
export function xpForLevel(n) {
  return 25 * (n - 1) * (n + 2);
}

export function levelInfo(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  let title = LEVEL_TITLES[0][1];
  for (const [min, t] of LEVEL_TITLES) if (level >= min) title = t;
  return {
    level,
    title,
    xpInLevel: xp - base,
    xpToNext: next - base,
    progress: (xp - base) / (next - base),
  };
}

// Bonus solo in positivo: puntualità (dichiarata entro il primo intervallo).
export function computeReward(quest, run) {
  let xp = quest.xp;
  const bonuses = [];
  const window = (quest.repeat_min || 5) * 60_000;
  if (run.claimed_at && run.claimed_at <= run.due_at + window) {
    xp += 5;
    bonuses.push('⚡ Puntuale +5');
  }
  const gems = Math.max(1, Math.round(xp / 2));
  return { xp, gems, bonuses };
}

// Il mostro dello stress è della FAMIGLIA, non del ragazzo: cresce quando un
// genitore deve intervenire di persona, si rimpicciolisce con ogni missione
// completata (ancora di più se fatta in autonomia). Non toglie mai XP o gemme.
// Rimpicciolirlo è volutamente più facile che farlo crescere.
export const MONSTER = { start: 40, max: 150, intervention: 12, mission: -6, autonomy: -4, spell: -4 };

export const MONSTER_STAGES = [
  { min: 0, label: 'Minuscolo e timoroso' },
  { min: 15, label: 'Piccolo e incerto' },
  { min: 40, label: 'Nella media' },
  { min: 75, label: 'Grosso e brontolone' },
  { min: 110, label: 'Enorme e mostruoso' },
];

export function monsterInfo(sp) {
  const v = Math.max(0, Math.min(MONSTER.max, Math.round(sp)));
  let stage = 0;
  MONSTER_STAGES.forEach((s, i) => { if (v >= s.min) stage = i; });
  return {
    sp: v,
    max: MONSTER.max,
    level: Math.min(11, 1 + Math.floor(v / 15)),
    stage,
    label: MONSTER_STAGES[stage].label,
    ratio: v / MONSTER.max,
  };
}

// Serie di giorni "buoni" (>= 75% delle missioni fatte o giustificate).
// Uno scudo a settimana protegge la serie da un giorno storto: sbagliare
// un giorno non deve cancellare tutto il lavoro fatto.
export function computeStreak(days, weekOf) {
  // days: [{ day:'YYYY-MM-DD', total, ok }] in ordine dal più recente
  let streak = 0;
  const shieldsUsed = new Set();
  for (const d of days) {
    if (d.total === 0) continue;
    if (d.ok / d.total >= 0.75) {
      streak++;
      continue;
    }
    const wk = weekOf(d.day);
    if (shieldsUsed.has(wk)) break;
    shieldsUsed.add(wk);
  }
  return { streak, shieldsUsed: shieldsUsed.size };
}

export const MOODS = [
  { v: 1, e: '😌', l: 'Calmo' },
  { v: 2, e: '🙂', l: 'Tranquillo' },
  { v: 3, e: '😐', l: 'Così così' },
  { v: 4, e: '😣', l: 'Stressato' },
  { v: 5, e: '😤', l: 'Arrabbiato' },
];

export const BADGES = [
  { id: 'first', icon: '🌱', title: 'Primo passo', desc: 'Prima missione convalidata' },
  { id: 'ten', icon: '🔟', title: 'Dieci di fila', desc: '10 missioni convalidate' },
  { id: 'fifty', icon: '🏅', title: 'Cinquanta!', desc: '50 missioni convalidate' },
  { id: 'ontime', icon: '⚡', title: 'Fulmine', desc: '5 missioni fatte in orario' },
  { id: 'streak3', icon: '🔥', title: 'Tre giorni d\'oro', desc: 'Serie di 3 giorni' },
  { id: 'streak7', icon: '🌟', title: 'Settimana d\'oro', desc: 'Serie di 7 giorni' },
  { id: 'tamer', icon: '🐉', title: 'Domatore', desc: 'Il mostro è arrivato al minimo' },
  { id: 'help', icon: '🙋', title: 'Chiedere aiuto è da forti', desc: 'Hai chiesto una mano quando serviva' },
  { id: 'breath', icon: '🌬️', title: 'Respiro profondo', desc: '3 pause respiro completate' },
  { id: 'proposer', icon: '🤝', title: 'Negoziatore', desc: 'Hai proposto un premio alla squadra' },
  { id: 'summoner', icon: '✨', title: 'Evocatore', desc: 'Hai evocato un Guardiano contro il mostro' },
  { id: 'guardian', icon: '🛡️', title: 'Guardiano della luce', desc: 'Hai risposto a un\'evocazione' },
];

export function computeBadges(c) {
  // c: { done, onTime, streak, calmedWeeks, helpCount, breathCount, proposals, summons, guarded }
  const got = new Set();
  if (c.done >= 1) got.add('first');
  if (c.done >= 10) got.add('ten');
  if (c.done >= 50) got.add('fifty');
  if (c.onTime >= 5) got.add('ontime');
  if (c.streak >= 3) got.add('streak3');
  if (c.streak >= 7) got.add('streak7');
  if (c.calmedWeeks >= 1) got.add('tamer');
  if (c.helpCount >= 1) got.add('help');
  if (c.breathCount >= 3) got.add('breath');
  if (c.proposals >= 1) got.add('proposer');
  if (c.summons >= 1) got.add('summoner');
  if (c.guarded >= 1) got.add('guardian');
  return BADGES.map((b) => ({ ...b, unlocked: got.has(b.id) }));
}

export const STATUS_LABEL = {
  waiting: 'In arrivo',
  active: 'È il momento',
  help: 'Aiuto in arrivo',
  claimed: 'In verifica',
  done: 'Completata',
  excused: 'Giustificata',
  missed: 'Domani si riparte',
};
