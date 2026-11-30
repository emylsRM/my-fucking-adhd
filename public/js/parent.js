// Area genitori: Plancia, Missioni, Premi, Famiglia (impostazioni), Guida.
import { html, toast, openModal, closeModal, ago, daysLabel, DAYS_ORDER, DAYS_SHORT, AVATARS, QUEST_ICONS, REWARD_ICONS, $, $$ } from './ui.js';
import { api, IS_DEMO } from './api.js';
import { IS_NATIVE } from './config.js';
import { pickCurrent, runNowCard, timeline, validateCard, monsterCard, pushBanner, moodEmoji, leaderboard, photoImg, themeButton } from './components.js';
import { THEMES } from '../../shared/themes.js';
import { waLink } from './share.js';
import { ENCOURAGE_CHIPS, REJECT_CHIPS } from '../../shared/messages.js';
import { GUIDE } from './guide.js';

export const PARENT_TABS = [
  { id: 'board', icon: '📋', label: 'Plancia' },
  { id: 'quests', icon: '🗺️', label: 'Missioni' },
  { id: 'stats', icon: '📈', label: 'Andamento' },
  { id: 'rewards', icon: '🎁', label: 'Premi' },
  { id: 'family', icon: '⚙️', label: 'Famiglia' },
];

const JOIN_ROLE = { parent: 'genitore', child: 'figlio o figlia, con le sue missioni', helper: 'Guardiano (fratello o sorella)' };
const players = (d) => d.members.filter((m) => m.role === 'child' || m.plays);
const kids = (d) => d.members.filter((m) => m.role === 'child');

// ---------- Plancia ----------
function board(S) {
  const d = S.data;
  const p = d.parent;
  const mine = pickCurrent(d.runs);
  const praiseTip = p.praiseCount < 5
    ? 'Prova ad arrivare a una lode specifica al giorno: per i ragazzi con ADHD l\'attenzione positiva è il carburante.'
    : 'Ottimo ritmo! Continua a nominare l\'azione precisa che ti è piaciuta.';
  return html`
    <div class="topbar">
      <div class="avatar" style="--c:${d.me.color}">${d.me.avatar}</div>
      <div class="grow"><div class="small muted">${d.family}</div><h1>Ciao ${d.me.name}</h1></div>
      ${themeButton()}
      <button class="btn sm primary" data-act="encourage">💌 Incoraggia</button>
    </div>
    ${pushBanner(S)}

    ${p.joinRequests?.length ? html`<div class="section-title"><h2>Chiedono di entrare (${p.joinRequests.length})</h2></div>
      <div class="small muted" style="margin:-.3rem 0 .6rem">Controlla l'email: accogli solo chi conosci.</div>
      ${p.joinRequests.map((r) => html`<div class="card join-req"><div class="row"><div class="avatar sm">${r.avatar}</div>
        <div class="grow"><h3>${r.name}</h3><div class="tiny muted">${r.email} · ${ago(r.created_at)}</div></div></div>
        <p class="small">Vuole entrare come <b>${JOIN_ROLE[r.role] || r.role}</b>.</p>
        <div class="btn-row"><button class="btn primary" data-act="join-approve" data-id="${r.id}">Accogli</button>
        <button class="btn ghost" data-act="join-decline" data-id="${r.id}">Rifiuta</button></div>
        <button class="btn sm ghost link" data-act="join-as" data-id="${r.id}">È già in famiglia? Collegalo al suo profilo</button></div>`)}` : ''}

    ${d.toValidate.length ? html`<div class="section-title"><h2>Da firmare (${d.toValidate.length})</h2></div>
      <div class="small muted" style="margin:-.3rem 0 .6rem">Conferma presto: il rinforzo funziona meglio se arriva subito.</div>
      ${d.toValidate.map(validateCard)}` : ''}

    ${p.help.length ? html`<div class="section-title"><h2>Chiede una mano 🙋</h2></div>
      ${p.help.map((r) => html`<div class="card"><div class="row"><div class="avatar sm" style="--c:${r.assignee.color}">${r.assignee.avatar}</div>
        <div class="grow"><h3>${r.icon} ${r.title}</h3><div class="tiny muted">${r.assignee.name} ha chiesto aiuto: i promemoria sono in pausa.</div></div></div>
        ${r.summon ? html`<div class="bubble small">✨ Ha evocato ${r.summon.guardian_avatar} ${r.summon.guardian_name}: ${{ pending: 'in attesa di risposta', accepted: 'sta arrivando 🛡️', declined: 'non può, tocca a voi', expired: 'nessuna risposta' }[r.summon.status]}.</div>`
          : html`<div class="bubble small">Suggerimento: avvicinati, fate insieme il primo passo, poi lascia che finisca da solo.</div>`}
        ${photoImg(r.photo)}
        ${r.assignee.phone ? html`<a class="btn block ghost" href="${waLink(r.assignee.phone, `Arrivo! Facciamo insieme il primo passo di «${r.title}» 🤝`)}" target="_blank" rel="noopener">💬 Rispondi su WhatsApp</a>` : ''}
        <div class="btn-row"><button class="btn go" data-act="resume" data-id="${r.id}">🤝 Fatto, riprendi</button>
        <button class="btn" data-act="excuse" data-id="${r.id}">💤 Giustifica oggi</button></div></div>`)}` : ''}

    ${p.escalated.length ? html`<div class="section-title"><h2>Serve una spinta gentile</h2></div>
      ${p.escalated.map((r) => html`<div class="card"><div class="row"><div class="avatar sm" style="--c:${r.assignee.color}">${r.assignee.avatar}</div>
        <div class="grow"><h3>${r.icon} ${r.title}</h3><div class="tiny muted">${r.nudges} promemoria inviati, poi l'app si è fermata per non insistere.</div></div></div>
        <div class="bubble small">Un invito calmo, da vicino e con una sola richiesta chiara funziona meglio di altri avvisi. Quando l'hai fatto, registralo: aiuta a capire quali missioni sono ancora difficili.</div>
        <div class="btn-row"><button class="btn warm" data-act="intervene" data-id="${r.id}">🗣️ Gliel'ho ricordato io</button>
        <button class="btn" data-act="excuse" data-id="${r.id}">💤 Giustifica oggi</button></div></div>`)}` : ''}

    ${p.redemptions.length ? html`<div class="section-title"><h2>Premi richiesti 🎁</h2></div>
      ${p.redemptions.map((r) => html`<div class="card reward"><div class="ri">${r.icon}</div>
        <div class="grow"><h3>${r.title}</h3><div class="tiny muted">${r.member_avatar} ${r.member_name} · ${r.cost} 💎 · ${ago(r.created_at)}</div></div>
        <div class="row"><button class="btn sm go" data-act="redemption" data-id="${r.id}" data-d="approve">Sì!</button>
        <button class="btn sm" data-act="redemption" data-id="${r.id}" data-d="decline">Più tardi</button></div></div>`)}` : ''}

    ${p.proposals.length ? html`<div class="section-title"><h2>Proposte da negoziare 🤝</h2></div>
      ${p.proposals.map((w) => html`<div class="card"><div class="row"><div class="ri" style="font-size:1.8rem">${w.icon}</div>
        <div class="grow"><h3>${w.title}</h3><div class="tiny muted">Proposto da ${w.member_avatar || ''} ${w.member_name || ''}</div></div></div>
        <div class="row" style="margin-top:.6rem"><input class="input" type="number" min="1" max="10000" value="80" data-cost="${w.id}" aria-label="Costo in gemme" style="max-width:120px">
        <span class="small muted grow">💎 decise insieme</span>
        <button class="btn sm go" data-act="proposal-ok" data-id="${w.id}">Approva</button>
        <button class="btn sm" data-act="proposal-no" data-id="${w.id}">Archivia</button></div></div>`)}` : ''}

    ${d.runs.length ? html`<div class="section-title"><h2>Le tue missioni</h2><span class="small muted">anche tu giochi!</span></div>
      ${mine ? runNowCard(mine) : ''}<div class="card">${timeline(d.runs)}</div>` : ''}

    <div class="section-title"><h2>Oggi in famiglia</h2></div>
    <div class="card">${timeline(p.todayAll.filter((r) => r.assignee.id !== d.me.id), { showWho: true, parentControls: true })}
      <div class="tiny muted" style="margin-top:.5rem">🗣️ = hai dovuto ricordarglielo di persona (dà forza al mostro) · 💤 = giustifica senza penalità</div></div>

    <div class="section-title"><h2>Questa settimana</h2></div>
    <div class="card">
      ${p.week.map((w) => html`<div class="tl"><span class="ic">${w.avatar}</span><span class="grow"><b>${w.name}</b>
        <div class="tiny muted">${w.done} completate${w.excused ? ` · ${w.excused} giustificate` : ''} su ${w.total} finora · ${w.autonomy} in autonomia${w.interventions ? ` · ${w.interventions} interventi` : ''}</div></span>
        <span class="chip">${w.total ? Math.round(((w.done + w.excused) / w.total) * 100) : 0}%</span></div>`)}
      <hr class="sep"><div class="row"><span style="font-size:1.5rem">💌</span><div class="grow small">
        <b>${p.praiseCount} incoraggiamenti</b> inviati da te questa settimana.<div class="muted tiny">${praiseTip}</div></div></div>
    </div>
    ${monsterCard(d.monster, { forParent: true })}
    <div class="section-title"><h2>Classifica</h2></div>
    ${leaderboard(d.leaderboard, d.me.id)}

    ${p.moods.length ? html`<div class="section-title"><h2>Umore condiviso</h2></div>
      <div class="card">${p.moods.slice(0, 6).map((m) => html`<div class="tl"><span class="ic">${moodEmoji(m.mood)}</span>
        <span class="grow small">${m.avatar} ${m.name}</span><span class="tiny muted">${ago(m.created_at)}</span></div>`)}
        <div class="tiny muted" style="margin-top:.4rem">Condiviso per sua scelta: usalo per avvicinarti, non per indagare.</div></div>` : ''}

    <div class="small muted center" style="margin-top:1.2rem">Alexa: ${p.alexaProvider === 'none' ? 'non configurata' : `${p.alexaProvider} · ${p.alexaUsage} annunci questo mese`}</div>`;
}

// ---------- Missioni ----------
function quests(S) {
  const d = S.data;
  if (!S.quests) return html`<div class="empty"><div class="e">⏳</div>Carico le missioni…</div>`;
  const groups = players(d).map((m) => ({ m, list: S.quests.filter((q) => q.assignee_id === m.id) }));
  return html`
    <div class="row" style="margin-bottom:.4rem"><h1 class="grow">Missioni</h1>
      <button class="btn sm primary" data-act="quest-new">＋ Nuova</button></div>
    <div class="small muted">Rivedetele insieme ogni tanto: le routine concordate funzionano meglio di quelle imposte. Poche missioni chiare battono tante missioni vaghe.</div>
    ${groups.map(({ m, list }) => html`<div class="section-title"><h2>${m.avatar} ${m.name}</h2><span class="small muted">${list.filter((q) => q.active).length} attive</span></div>
      ${list.length ? html`<div class="card">${list.map((q) => html`<div class="tl" style="${q.active ? '' : 'opacity:.45'}">
        <span class="time">${q.time}</span><span class="ic">${q.icon}</span>
        <span class="grow"><b>${q.title}</b><div class="tiny muted">${daysLabel(q.days)} · ${q.xp} XP · ogni ${q.repeat_min} min ${q.alexa ? '· 🔊 Alexa' : ''}${q.active ? '' : ' · in pausa'}</div></span>
        <button class="icon-btn" data-act="quest-edit" data-id="${q.id}" aria-label="Modifica">✏️</button></div>`)}</div>`
        : html`<div class="card empty">Nessuna missione.</div>`}`)}
    <div class="section-title"><h2>Idee pronte</h2></div>
    <div class="card">${(S.templates || []).map((t, i) => html`<div class="tl"><span class="ic">${t.icon}</span>
      <span class="grow small"><b>${t.title}</b><div class="tiny muted">${t.time} · ${daysLabel(t.days)}</div></span>
      <button class="btn sm" data-act="quest-template" data-i="${i}">Usa</button></div>`)}</div>`;
}

function questForm(S, q) {
  const d = S.data;
  const ps = players(d);
  const v = q || { assignee_id: kids(d)[0]?.id || ps[0]?.id, icon: '⭐', title: '', time: '16:00', days: [1, 2, 3, 4, 5], steps: [],
    duration_min: 10, xp: 20, repeat_min: 5, max_nudges: 6, alexa: true, active: true };
  const sel = (name, opts, cur) => html`<select class="input" name="${name}">${opts.map(([val, label]) => html`<option value="${val}" ${String(val) === String(cur) ? 'selected' : ''}>${label}</option>`)}</select>`;
  return html`<form data-form="quest" class="stack">
    ${v.id ? html`<input type="hidden" name="id" value="${v.id}">` : ''}
    <div class="field"><label class="f">Per chi</label>${sel('assignee_id', ps.map((m) => [m.id, `${m.avatar} ${m.name}`]), v.assignee_id)}</div>
    <div class="field"><label class="f">Icona</label><div class="emoji-grid">${QUEST_ICONS.map((e) => html`<button type="button" class="${e === v.icon ? 'on' : ''}" data-act="pick-emoji" data-v="${e}">${e}</button>`)}</div>
      <input type="hidden" name="icon" value="${v.icon}"></div>
    <div class="field"><label class="f" for="qt">Nome della missione</label><input id="qt" class="input" name="title" maxlength="60" required value="${v.title}" placeholder="Es. Zaino pronto per domani"></div>
    <div class="two"><div class="field"><label class="f" for="qh">Orario</label><input id="qh" class="input" type="time" name="time" required value="${v.time}"></div>
      <div class="field"><label class="f" for="qd">Durata stimata (min)</label><input id="qd" class="input" type="number" name="duration_min" min="1" max="240" value="${v.duration_min}"></div></div>
    <div class="field"><label class="f">Giorni</label><div class="days">${DAYS_ORDER.map((dd) => html`<button type="button" class="toggle-pill ${v.days.includes(dd) ? 'on' : ''}" data-act="toggle-day" data-v="${dd}">${DAYS_SHORT[dd]}</button>`)}</div>
      <input type="hidden" name="days" value="${v.days.join(',')}"></div>
    <div class="field"><label class="f" for="qs">Passi (uno per riga, massimo 10)</label>
      <textarea id="qs" class="input" name="steps" rows="4" placeholder="Libri nello zaino&#10;Astuccio completo">${v.steps.join('\n')}</textarea>
      <div class="tiny muted" style="margin-top:.3rem">Spezzare in passi piccoli e concreti aiuta a partire.</div></div>
    <div class="two"><div class="field"><label class="f">Ricompensa</label>${sel('xp', [10, 15, 20, 25, 30, 40, 50].map((x) => [x, `${x} XP · ${Math.round(x / 2)} 💎`]), v.xp)}</div>
      <div class="field"><label class="f">Ripeti promemoria</label>${sel('repeat_min', [3, 5, 10, 15].map((x) => [x, `ogni ${x} min`]), v.repeat_min)}</div></div>
    <div class="field"><label class="f">Promemoria prima di avvisare te</label>${sel('max_nudges', [2, 3, 4, 6, 8, 10].map((x) => [x, `${x} promemoria`]), v.max_nudges)}
      <div class="tiny muted" style="margin-top:.3rem">In modalità gentile, dopo questi avvisi l'app smette di insistere con lui e chiede a te di intervenire di persona.</div></div>
    <label class="switch"><span><b>Annuncio su Alexa</b><div class="small muted">Oltre alla notifica sul telefono</div></span><input type="checkbox" name="alexa" ${v.alexa ? 'checked' : ''}></label>
    <label class="switch"><span><b>Missione attiva</b></span><input type="checkbox" name="active" ${v.active ? 'checked' : ''}></label>
    <button class="btn primary block">${v.id ? 'Salva modifiche' : 'Crea missione'}</button>
    ${v.id ? html`<button type="button" class="btn danger block" data-act="quest-delete" data-id="${v.id}">Disattiva missione</button>` : ''}
  </form>`;
}

// ---------- Andamento ----------
function stats(S) {
  const st = S.stats;
  if (!st) return html`<div class="empty"><div class="e">⏳</div>Carico l'andamento…</div>`;
  const s = st.series;
  const sum = (arr, k) => arr.reduce((a, x) => a + x[k], 0);
  const last7 = s.slice(-7);
  const prev7 = s.slice(-14, -7);
  const iNow = sum(last7, 'interventions');
  const iPrev = sum(prev7, 'interventions');
  const aNow = sum(last7, 'autonomy');
  const aPrev = sum(prev7, 'autonomy');
  const dI = iNow - iPrev;
  const dA = aNow - aPrev;
  const deltaTag = (v, goodWhenDown) => {
    if (!prev7.length || v === 0) return html`<span class="delta meh">= sett. prima</span>`;
    const good = goodWhenDown ? v < 0 : v > 0;
    return html`<span class="delta ${good ? 'good' : 'meh'}">${v > 0 ? '▲' : '▼'} ${Math.abs(v)} vs sett. prima</span>`;
  };
  const m = st.monster;
  const headline = iNow < iPrev ? 'Servono meno interventi: sta diventando più autonomo 💪'
    : iNow > iPrev ? 'Questa settimana sono serviti più interventi'
      : 'Interventi stabili rispetto alla settimana prima';
  return html`
    <h1 style="margin-bottom:.3rem">Andamento</h1>
    <div class="small muted">${headline}. Ultimi ${st.days} giorni.</div>
    <div class="stat-tiles" style="margin-top:.9rem">
      <div class="tile"><div class="v">${aNow}</div><div class="k">missioni in autonomia (7 gg)</div>${deltaTag(dA, false)}</div>
      <div class="tile"><div class="v">${iNow}</div><div class="k">interventi di persona (7 gg)</div>${deltaTag(dI, true)}</div>
      <div class="tile"><div class="v">${m.level}</div><div class="k">livello del mostro</div><span class="delta meh">${m.label}</span></div>
    </div>

    <div class="section-title"><h2>Autonomia e interventi, giorno per giorno</h2></div>
    <div class="card">
      <div class="legend"><span><i style="background:var(--ink)"></i>Missioni fatte senza interventi</span><span><i style="background:var(--hl)"></i>Volte che avete dovuto ricordarglielo</span></div>
      <div class="fig" data-chart="columns" data-series="series" aria-label="Missioni in autonomia e interventi per giorno"></div>
      <details class="data"><summary>Vedi i dati in tabella</summary>
        <table class="data"><thead><tr><th>Giorno</th><th>Autonomia</th><th>Con aiuto</th><th>Interventi</th><th>Previste</th></tr></thead>
        <tbody>${[...s].reverse().map((r) => html`<tr><td>${r.day}</td><td>${r.autonomy}</td><td>${r.helped}</td><td>${r.interventions}</td><td>${r.planned}</td></tr>`)}</tbody></table></details>
    </div>

    <div class="section-title"><h2>La forza del mostro</h2></div>
    <div class="card">
      <div class="small muted">Punti stress a fine giornata (0 = minuscolo e timoroso, 150 = enorme). Gli interventi lo fanno crescere, le missioni lo rimpiccioliscono.</div>
      <div class="fig" data-chart="line" data-series="series" aria-label="Forza del mostro nel tempo"></div>
    </div>

    <div class="section-title"><h2>Dove serve più aiuto</h2></div>
    <div class="card">${st.hardest.length ? html`${st.hardest.map((h) => html`<div class="tl"><span class="ic">${h.icon}</span><span class="grow">${h.title}</span><span class="chip">${h.n} ${h.n === 1 ? 'intervento' : 'interventi'}</span></div>`)}
      <div class="bubble small" style="margin-top:.6rem">Se una missione richiede spesso il vostro intervento, non serve insistere di più: provate a spezzarla in passi più piccoli, a spostarne l'orario o a rinegoziarla insieme a lui.</div>`
      : html`<div class="small muted">Nessun intervento registrato in questo periodo. 🎉</div>`}</div>

    <div class="bubble warm small" style="margin-top:1rem">Questi grafici sono per voi genitori: servono a regolare missioni e aiuti, non a fare il conto degli errori. Al ragazzo l'app mostra solo il mostro e le missioni fatte in autonomia.</div>
    <button class="btn block ghost" style="margin-top:.8rem" data-act="tab" data-tab="guide">📖 Guida per i genitori</button>`;
}

// ---------- Premi ----------
function rewards(S) {
  const d = S.data;
  return html`
    <div class="row" style="margin-bottom:.4rem"><h1 class="grow">Premi</h1><button class="btn sm primary" data-act="reward-new">＋ Nuovo</button></div>
    <div class="small muted">Premi piccoli e frequenti funzionano meglio di un grande premio lontano. Sceglieteli insieme: privilegi e tempo insieme valgono più degli oggetti.</div>
    <div class="section-title"><h2>Negozio</h2></div>
    ${d.rewards.map((r) => html`<div class="card reward"><div class="ri">${r.icon}</div>
      <div class="grow"><h3>${r.title}</h3><div class="tiny muted">${r.cost} 💎</div></div>
      <button class="icon-btn" data-act="reward-edit" data-id="${r.id}" aria-label="Modifica">✏️</button></div>`)}
    <div class="section-title"><h2>Saldo gemme</h2></div>
    <div class="card">${players(d).map((m) => html`<div class="tl"><span class="ic">${m.avatar}</span><span class="grow">${m.name}</span><span class="chip gems">💎 ${m.gems}</span></div>`)}</div>`;
}

function rewardForm(r) {
  const v = r || { title: '', icon: REWARD_ICONS[0], cost: 60 };
  return html`<form data-form="reward" class="stack">
    ${v.id ? html`<input type="hidden" name="id" value="${v.id}">` : ''}
    <div class="field"><label class="f">Icona</label><div class="emoji-grid">${REWARD_ICONS.map((e) => html`<button type="button" class="${e === v.icon ? 'on' : ''}" data-act="pick-emoji" data-v="${e}">${e}</button>`)}</div>
      <input type="hidden" name="icon" value="${v.icon}"></div>
    <div class="field"><label class="f" for="rt">Premio</label><input id="rt" class="input" name="title" maxlength="60" required value="${v.title}"></div>
    <div class="field"><label class="f" for="rc">Costo (gemme)</label><input id="rc" class="input" type="number" name="cost" min="1" max="10000" required value="${v.cost}"></div>
    <button class="btn primary block">${v.id ? 'Salva' : 'Aggiungi'}</button>
    ${v.id ? html`<button type="button" class="btn danger block" data-act="reward-archive" data-id="${v.id}">Togli dal negozio</button>` : ''}
  </form>`;
}

// ---------- Famiglia / impostazioni ----------
function family(S) {
  const d = S.data;
  const s = S.settings;
  if (!s) return html`<div class="empty"><div class="e">⏳</div>Carico le impostazioni…</div>`;
  const radio = (name, val, title, desc) => html`<label class="radio-card"><input type="radio" name="${name}" value="${val}" ${s[name] === val ? 'checked' : ''}>
    <span><b>${title}</b><div class="small muted">${desc}</div></span></label>`;
  return html`
    <div class="row" style="margin-bottom:.8rem"><h1 class="grow">Famiglia</h1><button class="btn sm" data-act="tab" data-tab="guide">📖 Guida</button></div>
    <div class="section-title"><h2>Membri</h2><button class="btn sm" data-act="member-new">＋ Aggiungi</button></div>
    <div class="card">${d.members.map((m) => html`<div class="tl"><div class="avatar sm" style="--c:${m.color}">${m.avatar}</div>
      <span class="grow"><b>${m.name}</b><div class="tiny muted">${{ parent: `Genitore${m.plays ? ' · gioca' : ''}`, child: 'Ragazzo', helper: 'Guardiano' }[m.role]}${m.guardian && m.role !== 'helper' ? ' · 🛡️ Guardiano' : ''}${m.phone ? ' · 💬' : ''} · Liv. ${m.level.level}${m.google_email ? ' · G' : ''}${m.alexa_device ? ' · 🔊 Alexa' : ''}${m.google_device ? ' · 🔊 Google' : ''}</div></span>
      <button class="icon-btn" data-act="member-edit" data-id="${m.id}" aria-label="Modifica">✏️</button></div>`)}</div>

    <form data-form="settings" class="stack">
    <div class="section-title"><h2>Promemoria</h2></div>
    <div class="card">
      ${radio('reminder_mode', 'gentle', 'Gentile (consigliata)', 'Quando dichiara "Fatto!" i suoi promemoria si fermano e l\'avviso passa a te finché non confermi. Dopo il numero massimo di promemoria l\'app smette di insistere e ti chiede di intervenire di persona.')}
      ${radio('reminder_mode', 'strict', 'Rigorosa', 'Il promemoria continua ogni N minuti finché non confermi tu, anche dopo che ha dichiarato "Fatto!". Più efficace come vincolo, ma rischia di farlo sentire controllato: usala per poche missioni e per periodi brevi.')}
      <div class="two" style="margin-top:.8rem">
        <div class="field"><label class="f" for="qs1">Silenzio Alexa dalle</label><input id="qs1" class="input" type="time" name="quiet_start" value="${s.quiet_start}"></div>
        <div class="field"><label class="f" for="qs2">alle ore</label><input id="qs2" class="input" type="time" name="quiet_end" value="${s.quiet_end}"></div></div>
      <label class="switch"><span><b>Convalida automatica a fine giornata</b><div class="small muted">Se ti dimentichi di confermare, gli XP arrivano comunque: non deve pagare lui una tua distrazione.</div></span>
        <input type="checkbox" name="auto_trust" ${s.auto_trust === '1' ? 'checked' : ''}></label>
      <div class="field"><label class="f" for="mn">Nome del mostro dello stress</label><input id="mn" class="input" name="monster_name" maxlength="20" value="${s.monster_name}"></div>
      <div class="field"><label class="f" for="fn">Nome della squadra</label><input id="fn" class="input" name="family_name" maxlength="40" value="${s.family_name}"></div>
    </div>

    <div class="section-title"><h2>Speaker: Alexa e Google</h2></div>
    <div class="card">
      <div class="small muted">A ogni promemoria gli speaker associati al membro fanno un annuncio vocale. Amazon e Google non permettono ad app esterne di gestire le loro sveglie: per questo si usa un annuncio. Il dispositivo di ciascuno si imposta in "Membri".</div>
      <h3 style="margin-top:1rem">Alexa</h3>
      <div class="field" style="margin-top:.5rem"><label class="f" for="ap">Collegamento</label>
        <select id="ap" class="input" name="alexa_provider" data-act="provider" data-group="alexa">
          ${[['none', 'Nessuno'], ['voicemonkey', 'Voice Monkey (consigliato)'], ['homeassistant', 'Home Assistant + Alexa Media Player'], ['webhook', 'Webhook personalizzato']]
            .map(([v, l]) => html`<option value="${v}" ${s.alexa_provider === v ? 'selected' : ''}>${l}</option>`)}
        </select></div>
      <div class="field ${['voicemonkey', 'webhook'].includes(s.alexa_provider) ? '' : 'hidden'}" data-prov-alexa="voicemonkey webhook"><label class="f" for="at">Token Voice Monkey / webhook</label><input id="at" class="input" name="alexa_token" type="password" autocomplete="off" value="${s.alexa_token}" placeholder="Incolla qui il token"></div>
      <div class="field ${s.alexa_provider === 'webhook' ? '' : 'hidden'}" data-prov-alexa="webhook"><label class="f" for="aw">URL webhook Alexa</label><input id="aw" class="input" name="alexa_webhook_url" value="${s.alexa_webhook_url}"></div>
      <div class="field ${s.alexa_provider === 'voicemonkey' ? '' : 'hidden'}" data-prov-alexa="voicemonkey"><label class="f" for="ac">Suono prima dell'annuncio</label><input id="ac" class="input" name="alexa_chime" value="${s.alexa_chime}" placeholder="Vuoto = nessun suono"></div>
      <div class="tiny muted">Annunci Voice Monkey questo mese: <b>${d.parent.alexaUsage}</b> (il piano gratuito ne include 200).</div>

      <h3 style="margin-top:1.2rem">Google / Nest</h3>
      <div class="field" style="margin-top:.5rem"><label class="f" for="gp">Collegamento</label>
        <select id="gp" class="input" name="google_provider" data-act="provider" data-group="google">
          ${[['none', 'Nessuno'], ['homeassistant', 'Home Assistant + Google Cast (consigliato)'], ['cast', 'Diretto in rete locale (sperimentale)'], ['webhook', 'Webhook personalizzato']]
            .map(([v, l]) => html`<option value="${v}" ${s.google_provider === v ? 'selected' : ''}>${l}</option>`)}
        </select></div>
      <div class="field ${s.google_provider === 'homeassistant' ? '' : 'hidden'}" data-prov-google="homeassistant"><label class="f" for="gt">Entità di sintesi vocale di Home Assistant</label><input id="gt" class="input" name="google_tts_entity" value="${s.google_tts_entity}" placeholder="tts.google_translate_it_it"></div>
      <div class="field ${s.google_provider === 'webhook' ? '' : 'hidden'}" data-prov-google="webhook"><label class="f" for="gw">URL webhook Google</label><input id="gw" class="input" name="google_webhook_url" value="${s.google_webhook_url}"></div>
      <div class="tiny muted ${s.google_provider === 'cast' ? '' : 'hidden'}" data-prov-google="cast">Il server deve stare nella stessa rete degli speaker; come dispositivo usa l'indirizzo IP dello speaker (es. 192.168.1.40). L'audio usa la sintesi vocale non ufficiale di Google Traduttore: se smette di funzionare, passa a Home Assistant.</div>

      <h3 style="margin-top:1.2rem">Home Assistant</h3>
      <div class="tiny muted">Serve solo se uno dei due collegamenti usa Home Assistant.</div>
      <div class="field" style="margin-top:.5rem"><label class="f" for="hu">URL di Home Assistant</label><input id="hu" class="input" name="ha_url" value="${s.ha_url}" placeholder="http://homeassistant.local:8123"></div>
      <div class="field"><label class="f" for="ht">Token di accesso a lunga durata</label><input id="ht" class="input" name="ha_token" type="password" autocomplete="off" value="${s.ha_token}"></div>

      <label class="switch" style="margin-top:.6rem"><span><b>Avvisa anche me con la voce</b><div class="small muted">Quando lui dichiara "Fatto!" o chiede aiuto</div></span>
        <input type="checkbox" name="alexa_parent_on_claim" ${s.alexa_parent_on_claim === '1' ? 'checked' : ''}></label>
      <div class="btn-row" style="margin-top:.7rem">${d.members.filter((m) => m.alexa_device || m.google_device).map((m) => html`<button type="button" class="btn sm" data-act="voice-test" data-id="${m.id}">🔊 Prova ${m.name}</button>`)}</div>
    </div>
    <button class="btn primary block">💾 Salva impostazioni</button>
    </form>

    <div class="section-title"><h2>Questo dispositivo</h2></div>
    <div class="card stack">
      <button class="btn block" data-act="theme">🎨 Il tuo tema: ${(THEMES.find((t) => t.id === d.theme) || THEMES[0]).name}</button>
      <button class="btn block" data-act="push-enable">🔔 Attiva / verifica notifiche</button>
      <button class="btn block ghost" data-act="logout">🔁 Cambia profilo</button>
      <button class="btn block ghost" data-act="about">ℹ️ Informazioni e studi</button>
      ${IS_NATIVE ? html`<button class="btn block ghost" data-act="update-check">Controlla aggiornamenti${S.appVersion ? ` · hai la ${S.appVersion}` : ''}</button>` : ''}
    </div>
    ${IS_DEMO ? '' : html`<div class="tiny muted center" style="margin-top:1rem">My F*cking ADHD · i dati restano sul tuo server</div>`}`;
}

function memberForm(m) {
  const v = m || { name: '', role: 'child', avatar: AVATARS[1], plays: true, alexa_device: '' };
  return html`<form data-form="member" class="stack">
    ${v.id ? html`<input type="hidden" name="id" value="${v.id}">` : ''}
    ${v.id ? '' : html`<div class="field"><label class="f">Ruolo</label><select class="input" name="role">
      <option value="child">Ragazzo/a (ha le sue missioni)</option>
      <option value="helper">Guardiano (fratello, sorella, nonna… evocabile in aiuto)</option>
      <option value="parent">Genitore</option></select>
      <div class="tiny muted" style="margin-top:.3rem">Un Guardiano entra con un PIN, riceve le evocazioni e guadagna XP quando aiuta.</div></div>`}
    <div class="field"><label class="f" for="mn2">Nome</label><input id="mn2" class="input" name="name" maxlength="30" required value="${v.name}"></div>
    <div class="field"><label class="f">Avatar</label><div class="emoji-grid">${AVATARS.map((e) => html`<button type="button" class="${e === v.avatar ? 'on' : ''}" data-act="pick-emoji" data-v="${e}">${e}</button>`)}</div>
      <input type="hidden" name="avatar" value="${v.avatar}"></div>
    <div class="field"><label class="f" for="mp">${v.id ? 'Nuovo PIN / password (lascia vuoto per non cambiare)' : 'PIN (ragazzo: 4–8 cifre) / password (genitore: 6+ caratteri)'}</label>
      <input id="mp" class="input" name="pin" type="password" autocomplete="new-password" ${v.id ? '' : 'required'}></div>
    <div class="field"><label class="f" for="ph">Numero WhatsApp (facoltativo)</label><input id="ph" class="input" name="phone" type="tel" autocomplete="off" value="${v.phone || ''}" placeholder="+39 333 1234567">
      <div class="tiny muted" style="margin-top:.3rem">Serve per aprire la chat giusta quando qualcuno chiede aiuto o manda un risultato. Resta solo sul vostro server.</div></div>
    ${v.role !== 'helper' ? html`<label class="switch"><span><b>Può essere evocato come Guardiano</b><div class="small muted">Per esempio un fratello che ha anche le sue missioni</div></span>
      <input type="checkbox" name="guardian" ${v.guardian ? 'checked' : ''}></label>` : ''}
    <div class="field"><label class="f" for="ge">Account Google per l'accesso</label><input id="ge" class="input" name="google_email" type="email" autocomplete="off" value="${v.google_email || ''}" placeholder="nome@gmail.com">
      <div class="tiny muted" style="margin-top:.3rem">Solo gli account indicati qui possono entrare con "Accedi con Google".</div></div>
    <div class="field"><label class="f" for="ad">Speaker Alexa</label><input id="ad" class="input" name="alexa_device" value="${v.alexa_device || ''}" placeholder="Es. cameretta-leo">
      <div class="tiny muted" style="margin-top:.3rem">Voice Monkey: ID dello Speaker. Home Assistant: servizio notify (es. alexa_media_cameretta).</div></div>
    <div class="field"><label class="f" for="gd">Speaker Google / Nest</label><input id="gd" class="input" name="google_device" value="${v.google_device || ''}" placeholder="Es. media_player.nest_cameretta">
      <div class="tiny muted" style="margin-top:.3rem">Home Assistant: entità media_player. Diretto: indirizzo IP dello speaker.</div></div>
    ${v.role === 'parent' || !v.id ? html`<label class="switch"><span><b>Partecipa al gioco</b><div class="small muted">Anche i genitori hanno missioni e XP: il ragazzo non si sente l'unico "sorvegliato".</div></span>
      <input type="checkbox" name="plays" ${v.plays ? 'checked' : ''}></label>` : ''}
    <button class="btn primary block">${v.id ? 'Salva' : 'Aggiungi'}</button>
    ${v.id ? html`<button type="button" class="btn danger block" data-act="member-delete" data-id="${v.id}" data-name="${v.name}">Elimina profilo</button>` : ''}
  </form>`;
}

function guide() {
  return html`<h1 style="margin-bottom:.3rem">Guida per i genitori</h1>
    <div class="small muted">Come l'app traduce in pratica le indicazioni delle principali linee guida sull'ADHD in età evolutiva.</div>
    ${GUIDE.map((g) => html`<div class="card guide" style="margin-top:1rem"><h3>${g.icon} ${g.title}</h3><p>${g.text}</p>
      ${g.app ? html`<div class="bubble small"><b>Nell'app:</b> ${g.app}</div>` : ''}
      <div class="src muted">${g.sources.map((s, i) => html`${i ? ' · ' : ''}<a href="${s.url}" target="_blank" rel="noopener">${s.label}</a>`)}</div></div>`)}
    <button class="btn block" style="margin-top:1rem" data-act="about">📚 Tutti gli studi su cui si basa l'app</button>
    <div class="bubble warm small" style="margin-top:1rem">My F*cking ADHD è uno strumento di supporto: non sostituisce il percorso con il neuropsichiatra infantile o lo psicoterapeuta. Mostratelo a chi segue vostro figlio e adattate missioni e premi ai loro consigli.</div>`;
}

export function renderParent(S) {
  return { board, quests, stats, rewards, family, guide }[S.tab || 'board'](S);
}

// ---------- Azioni ----------
export function parentActions(on, ctx) {
  on('resume', async (ds) => { await api.resume(ds.id); toast('Missione ripresa 🔔'); ctx.refresh(); });
  on('excuse', async (ds) => {
    await api.excuse(ds.id);
    toast('Giustificata per oggi 💤', 'Nessuna penalità: anche saper rinunciare è una scelta educativa.');
    ctx.refresh();
  });
  on('join-approve', async (ds) => {
    await api.approveJoin(ds.id);
    toast('Benvenuto in squadra', 'Sul suo telefono entra da solo tra pochi secondi.');
    ctx.refresh();
  });
  on('join-decline', async (ds) => { await api.declineJoin(ds.id); toast('Richiesta rifiutata'); ctx.refresh(); });
  on('join-as', (ds) => {
    const d = ctx.S.data;
    const r = d.parent.joinRequests.find((x) => String(x.id) === String(ds.id));
    const others = d.members.filter((m) => m.id !== d.me.id);
    openModal(`Chi è ${r?.name || ''}?`, html`<p class="small muted">Il suo account Google viene collegato al profilo che scegli: punti, missioni e storico restano quelli.</p>
      <div class="profiles">${others.map((m) => html`<button class="profile" data-act="join-as-pick" data-id="${ds.id}" data-m="${m.id}">
        <span class="avatar">${m.avatar}</span>${m.name}</button>`)}</div>`);
  });
  on('join-as-pick', async (ds) => {
    await api.approveJoin(ds.id, { member_id: Number(ds.m) });
    closeModal();
    toast('Account collegato', 'Da ora entra con Google nel suo profilo.');
    ctx.refresh();
  });
  on('redemption', async (ds) => {
    await api.decideRedemption(ds.id, ds.d);
    toast(ds.d === 'approve' ? 'Premio sbloccato! 🎉' : 'Premio rimandato', ds.d === 'approve' ? 'Mantienilo presto: la coerenza conta.' : 'Le gemme gli sono state restituite.');
    ctx.refresh();
  });
  on('proposal-ok', async (ds) => {
    const cost = Number($(`[data-cost="${ds.id}"]`)?.value);
    await api.updateReward(ds.id, { cost, status: 'active' });
    toast('Proposta approvata 🤝');
    ctx.refresh();
  });
  on('proposal-no', async (ds) => { await api.updateReward(ds.id, { status: 'archived', cost: 1 }); ctx.refresh(); });

  on('encourage', () => {
    const d = ctx.S.data;
    const others = d.members.filter((m) => m.id !== d.me.id);
    openModal('Un messaggio di incoraggiamento', html`<form data-form="praise" class="stack">
      <div class="field"><label class="f">A chi</label><select class="input" name="to">${others.map((m) => html`<option value="${m.id}">${m.avatar} ${m.name}</option>`)}</select></div>
      <div class="chips">${ENCOURAGE_CHIPS.map((c) => html`<button type="button" class="chip-btn" data-act="fill-text" data-text="${c}">${c}</button>`)}</div>
      <textarea class="input" name="text" rows="3" maxlength="200" required placeholder="Nomina un'azione precisa che ti è piaciuta"></textarea>
      <div class="tiny muted">Le lodi specifiche ("hai preparato lo zaino senza che te lo chiedessi") insegnano più di quelle generiche.</div>
      <button class="btn primary block">Invia 💌</button></form>`);
  });

  // Missioni
  on('quest-new', () => openModal('Nuova missione', questForm(ctx.S)));
  on('quest-edit', (ds) => {
    const q = ctx.S.quests.find((x) => x.id === Number(ds.id));
    openModal('Modifica missione', questForm(ctx.S, q));
  });
  on('quest-template', (ds) => {
    const t = ctx.S.templates[Number(ds.i)];
    const kid = kids(ctx.S.data)[0];
    openModal('Nuova missione', questForm(ctx.S, { ...t, id: undefined, assignee_id: kid?.id, repeat_min: 5, max_nudges: 6, alexa: true, active: true }));
  });
  on('quest-delete', async (ds) => {
    await api.deleteQuest(ds.id);
    closeModal();
    toast('Missione disattivata', 'Lo storico resta salvato.');
    await ctx.loadTab('quests');
  });
  on('toggle-day', (ds, el) => {
    el.classList.toggle('on');
    const form = el.closest('form');
    form.days.value = $$('.toggle-pill.on', form).map((b) => b.dataset.v).join(',');
  });
  on('form:quest', async (f) => {
    const q = {
      id: f.id ? Number(f.id) : undefined, assignee_id: Number(f.assignee_id), icon: f.icon, title: f.title, time: f.time,
      days: f.days ? f.days.split(',').map(Number) : [], steps: (f.steps || '').split('\n').map((s) => s.trim()).filter(Boolean),
      duration_min: Number(f.duration_min), xp: Number(f.xp), repeat_min: Number(f.repeat_min), max_nudges: Number(f.max_nudges),
      alexa: f.alexa === 'on', active: f.active === 'on',
    };
    await api.saveQuest(q);
    closeModal();
    toast(q.id ? 'Missione aggiornata ✅' : 'Missione creata ✅', 'Se l\'orario di oggi è già passato, parte da domani.');
    await ctx.loadTab('quests');
  });

  // Premi
  on('reward-new', () => openModal('Nuovo premio', rewardForm()));
  on('reward-edit', (ds) => openModal('Modifica premio', rewardForm(ctx.S.data.rewards.find((r) => r.id === Number(ds.id)))));
  on('reward-archive', async (ds) => { await api.updateReward(ds.id, { status: 'archived' }); closeModal(); ctx.refresh(); });
  on('form:reward', async (f) => {
    if (f.id) await api.updateReward(f.id, { title: f.title, icon: f.icon, cost: Number(f.cost) });
    else await api.addReward({ title: f.title, icon: f.icon, cost: Number(f.cost) });
    closeModal();
    toast('Premio salvato 🎁');
    ctx.refresh();
  });

  // Famiglia
  on('member-new', () => openModal('Nuovo membro', memberForm()));
  on('member-edit', (ds) => openModal('Modifica profilo', memberForm(ctx.S.data.members.find((m) => m.id === Number(ds.id)))));
  on('member-delete', async (ds) => {
    if (!confirm(`Eliminare il profilo di ${ds.name}? Si perdono anche missioni e storico.`)) return;
    await api.deleteMember(ds.id);
    closeModal();
    ctx.refresh();
  });
  on('form:member', async (f) => {
    const body = { name: f.name, avatar: f.avatar, alexa_device: f.alexa_device, google_device: f.google_device, google_email: f.google_email,
      phone: f.phone, guardian: f.guardian === 'on', plays: f.plays === 'on' };
    if (f.pin) body.pin = f.pin;
    if (f.id) await api.updateMember(f.id, body);
    else await api.addMember({ ...body, role: f.role });
    closeModal();
    toast('Profilo salvato ✅');
    ctx.refresh();
  });
  on('provider', (ds, el) => {
    $$(`[data-prov-${ds.group}]`).forEach((x) => x.classList.toggle('hidden', !x.dataset[`prov${ds.group[0].toUpperCase()}${ds.group.slice(1)}`].split(' ').includes(el.value)));
  });
  on('form:settings', async (f, form) => {
    const body = { ...f };
    for (const k of ['auto_trust', 'alexa_parent_on_claim']) body[k] = form[k].checked ? '1' : '0';
    await api.saveSettings(body);
    toast('Impostazioni salvate 💾');
    await ctx.loadTab('family');
  });
  on('voice-test', async (ds) => {
    const r = await api.voiceTest(ds.id);
    const line = (n, x) => (x.ok ? `${n}: inviato ✅` : `${n}: ${x.reason}`);
    const ok = r.alexa.ok || r.google.ok;
    toast(ok ? 'Annuncio inviato 🔊' : 'Annuncio non riuscito', `${line('Alexa', r.alexa)} · ${line('Google', r.google)}`, { error: !ok, ms: 7000 });
  });
  on('intervene', async (ds) => {
    const r = await api.intervene(ds.id);
    toast('Intervento registrato 🗣️', `Il mostro sale a ${r.monster.after} punti. I promemoria ripartono con calma; a lui non viene tolto nulla.`, { ms: 6000 });
    ctx.refresh();
  });
}
