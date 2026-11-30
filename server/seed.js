// Creazione della famiglia al primo avvio.
import { db } from './db.js';
import { QUEST_TEMPLATES, PARENT_TEMPLATES, REWARD_TEMPLATES } from '../shared/templates.js';

export { QUEST_TEMPLATES };

export function insertQuest(assigneeId, t) {
  const now = Date.now();
  return db.prepare(`INSERT INTO quests(assignee_id, title, icon, steps, time, days, duration_min, xp,
                       repeat_min, max_nudges, alexa, active, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    .run(assigneeId, t.title, t.icon, JSON.stringify(t.steps || []), t.time, JSON.stringify(t.days),
      t.duration_min ?? 10, t.xp ?? 20, t.repeat_min ?? 5, t.max_nudges ?? 6, t.alexa ?? 1, now, now).lastInsertRowid;
}

export function seedFamily(childId, parentId) {
  for (const t of QUEST_TEMPLATES) insertQuest(childId, t);
  for (const t of PARENT_TEMPLATES) insertQuest(parentId, { ...t, alexa: 0 });
  const ins = db.prepare('INSERT INTO rewards(title, icon, cost, status, created_at) VALUES (?, ?, ?, \'active\', ?)');
  for (const r of REWARD_TEMPLATES) ins.run(r.title, r.icon, r.cost, Date.now());
}
