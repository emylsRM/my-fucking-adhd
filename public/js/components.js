// Componenti condivisi tra area ragazzo e area genitori.
import { html, fmtTime, ago } from './ui.js';
import { monsterSvg } from './monster.js';
import { STATUS_LABEL, MOODS } from '../../shared/game.js';
import { sparkline } from './charts.js';
import { IS_NATIVE, BUILD } from './config.js';
import { waLink } from './share.js';
import { PRAISE_CHIPS, fill } from '../../shared/messages.js';

// Tavolozza (disegno originale): apre la scelta del tema.
export const PALETTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.6 0-.5-.2-.9-.5-1.2-.3-.4-.5-.8-.5-1.3 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2Z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10.5" cy="7.4" r="1.1"/><circle cx="15" cy="7.4" r="1.1"/></svg>';
export const themeButton = () => html`<button class="icon-btn theme-btn" data-act="theme" aria-label="Cambia tema" title="Cambia tema">${{ __html: PALETTE_ICON }}</button>`;

export function playerHeader(me, sub) {
  const lv = me.level;
  return html`<div class="card">
    <div class="hero-head">
      <div class="avatar" style="--c:${me.color}">${me.avatar}</div>
      <div class="grow">
        <div class="lvl">Livello ${lv.level}, ${lv.title.toLowerCase()}</div>
        <h1>Ciao ${me.name}!</h1>
        ${sub ? html`<div class="small muted">${sub}</div>` : ''}
      </div>
      <span class="chip gems" title="Gemme">💎 ${me.gems}</span>
      ${themeButton()}
    </div>
    <div class="xp-line"><span>${lv.xpInLevel} / ${lv.xpToNext} XP</span><span>🔥 ${me.streak} ${me.streak === 1 ? 'giorno' : 'giorni'}</span></div>
    <div class="bar"><i style="--p:${lv.progress.toFixed(3)}"></i></div>
  </div>`;
}

// Il mostro della famiglia: dimensione e livello dipendono dai suoi punti stress.
export function monsterCard(m, { autonomyWeek = null, forParent = false } = {}) {
  const trend = m.trend?.map((t) => t.sp) || [];
  const delta = trend.length ? trend[trend.length - 1] - trend[0] : 0;
  const trendTxt = delta < 0 ? `${-delta} punti in meno in 7 giorni: sta rimpicciolendo!`
    : delta > 0 ? `${delta} punti in più in 7 giorni.` : 'Stabile negli ultimi 7 giorni.';
  return html`<div class="card">
    <div class="monster-card">
      <div class="monster s${m.stage}">${{ __html: monsterSvg(m.stage, m.ratio) }}</div>
      <div>
        <div class="tiny muted" style="font-weight:700">Il mostro dello stress, livello ${m.level}</div>
        <h2>${m.name}</h2>
        <div class="monster-note">oggi è ${m.label.toLowerCase()}</div>
        <div class="xp-line"><span>Forza</span><span>${m.sp}/${m.max}</span></div>
        <div class="bar warm"><i style="--p:${m.ratio.toFixed(3)}"></i></div>
        ${trend.length ? html`${{ __html: sparkline(trend) }}<div class="tiny muted">${trendTxt}</div>` : ''}
      </div>
    </div>
    ${autonomyWeek !== null ? html`<div class="bubble small" style="margin-top:1rem">Questa settimana: <b>${autonomyWeek} ${autonomyWeek === 1 ? 'missione' : 'missioni'} in autonomia</b>.</div>` : ''}
    <div class="tiny muted" style="margin-top:.6rem">${forParent
      ? 'Cresce di 12 punti per ogni volta che dovete ricordargli qualcosa di persona; cala di 6 per ogni missione completata e di 10 se l\'ha fatta da solo. XP e gemme del ragazzo non vengono mai toccati.'
      : 'È il mostro di tutta la famiglia: ogni missione completata lo rimpicciolisce, e se la fai da solo ancora di più. Cresce quando mamma o papà devono intervenire. Se arriva a zero si apre un forziere per tutti!'}</div>
  </div>`;
}

export function pickCurrent(runs) {
  return runs.find((r) => r.status === 'help')
    || runs.find((r) => r.status === 'active')
    || runs.find((r) => r.status === 'claimed')
    || null;
}

// Il quadrante del timer: il disco giallo è il tempo che resta e si ritira verso
// le 12, come i timer visivi da tavolo. Si capisce a colpo d'occhio, senza numeri.
export function dialSvg(f, label, sub = 'min') {
  const c = 100;
  const r = 84;
  let disc = '';
  if (f >= 0.999) disc = `<circle class="disc" cx="${c}" cy="${c}" r="${r}" fill="var(--hl)"/>`;
  else if (f > 0.002) {
    const a = 2 * Math.PI * f;
    const x = (c - r * Math.sin(a)).toFixed(2);
    const y = (c - r * Math.cos(a)).toFixed(2);
    disc = `<path class="disc" d="M${c} ${c} L${c} ${c - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 0 ${x} ${y} Z" fill="var(--hl)"/>`;
  }
  const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="100" y1="${i % 3 ? 11 : 6}" x2="100" y2="19" transform="rotate(${i * 30} 100 100)"/>`).join('');
  return `<svg class="dial" viewBox="0 0 200 200" aria-hidden="true">
    <circle cx="100" cy="100" r="96" fill="var(--sheet)" stroke="var(--ink)" stroke-width="3"/>
    ${disc}
    <g stroke="var(--ink)" stroke-width="3" stroke-linecap="round">${ticks}</g>
    <circle cx="100" cy="100" r="38" fill="var(--paper)" stroke="var(--ink)" stroke-width="3"/>
    <text x="100" y="${sub ? 106 : 112}" text-anchor="middle" fill="var(--ink)" font-family="var(--font)" font-weight="800" font-size="30">${label}</text>
    ${sub ? `<text x="100" y="124" text-anchor="middle" fill="var(--pencil)" font-family="var(--font)" font-weight="700" font-size="13">${sub}</text>` : ''}
  </svg>`;
}

function timerBlock(r) {
  const elapsed = Math.max(0, (Date.now() - r.due_at) / 60000);
  const left = Math.max(0, Math.ceil(r.duration_min - elapsed));
  const f = Math.max(0, Math.min(1, (r.duration_min - elapsed) / r.duration_min));
  return html`<div class="timer" role="timer" aria-label="${left > 0 ? `Restano circa ${left} minuti su ${r.duration_min}` : 'Il tempo stimato è passato'}">
    ${{ __html: dialSvg(f, left > 0 ? String(left) : '0', 'min') }}
    <div class="left">${left > 0
      ? html`<b>${left} min</b>ancora, su ${r.duration_min} stimati`
      : html`<b>Tempo finito</b>nessun problema: finisci con calma.`}
      <div class="tiny muted" style="margin-top:.35rem">Iniziata alle ${fmtTime(r.due_at)}</div></div>
  </div>`;
}

export function photoImg(name) {
  return name ? html`<img class="thumb" data-photo="${name}" alt="Foto della missione">` : '';
}

export function runNowCard(r, opts = {}) {
  const canAct = opts.canAct ?? true;
  const steps = r.steps.length
    ? html`<ul class="steps">${r.steps.map((s, i) => {
      const on = r.steps_done.includes(i);
      return html`<li><button class="step ${on ? 'on' : ''}" data-act="step" data-id="${r.id}" data-i="${i}" data-on="${on ? 1 : 0}" ${canAct ? '' : 'disabled'}>
        <span class="box">${on ? '✓' : ''}</span><span class="txt">${s}</span></button></li>`;
    })}</ul>` : '';

  if (r.status === 'claimed') {
    return html`<div class="card quest-now claimed">
      <div class="row"><div class="big-icon">${r.icon}</div><div class="grow">
        <div class="label-now">In verifica</div><h2>${r.title}</h2></div></div>
      <div class="bubble warm">⏳ Fatto! Appena arriva la conferma ricevi <b>${r.xp} XP</b>. Intanto, respira: sei stato bravo.</div>
      ${photoImg(r.photo)}
      ${canAct ? html`<div class="small muted" style="margin-top:.6rem">Vuoi mostrare il risultato? Con una foto la conferma arriva prima.</div>
        <div class="btn-row" style="margin-top:.5rem">
          <button class="btn" data-act="add-photo" data-id="${r.id}">${r.photo ? 'Cambia la foto' : 'Aggiungi una foto'}</button>
          <button class="btn" data-act="share-claim" data-id="${r.id}">Avvisa su WhatsApp</button>
        </div>` : ''}
    </div>`;
  }
  if (r.status === 'help') {
    const s = opts.summon;
    const line = !s ? '🙋 Hai chiesto una mano a mamma e papà: ottima mossa. I promemoria sono in pausa.'
      : s.status === 'pending' ? `✨ Hai evocato ${s.guardian_name}: aspettiamo la risposta…`
        : s.status === 'accepted' ? `🛡️ ${s.guardian_name} sta arrivando! L'incantesimo ha già indebolito il mostro.`
          : `${s.guardian_name} ora non può: ho avvisato mamma e papà. Puoi evocare un altro Guardiano.`;
    return html`<div class="card quest-now help">
      <div class="row"><div class="big-icon">${r.icon}</div><div class="grow">
        <div class="label-now">Aiuto in arrivo</div><h2>${r.title}</h2></div></div>
      <div class="bubble">${line}</div>
      ${photoImg(r.photo)}
      ${canAct ? html`
        ${s?.guardian_phone ? html`<a class="btn block" href="${waLink(s.guardian_phone, `✨ Adesto, Custos! Mi aiuti con «${r.title}»? 🙏`)}" target="_blank" rel="noopener">💬 Scrivi a ${s.guardian_name} su WhatsApp</a>` : ''}
        <div class="btn-row" style="margin-top:.6rem">
          <button class="btn" data-act="add-photo" data-id="${r.id}">Mostra dove sei bloccato</button>
          <button class="btn" data-act="help" data-id="${r.id}">Evoca un Guardiano</button>
        </div>
        <button class="btn go block big" style="margin-top:.6rem" data-act="claim" data-id="${r.id}">Fatto lo stesso!</button>` : ''}
    </div>`;
  }
  return html`<div class="card quest-now">
    <div class="row"><div class="big-icon">${r.icon}</div><div class="grow">
      <div class="label-now">Vale ${r.xp} XP</div><h2>${r.title}</h2></div></div>
    ${r.note ? html`<div class="bubble warm">🧩 ${r.note}</div>` : ''}
    ${timerBlock(r)}
    ${steps}
    ${canAct ? html`
      <button class="btn go block big" data-act="claim" data-id="${r.id}">Fatto!</button>
      <div class="btn-row" style="margin-top:.6rem">
        <button class="btn" data-act="snooze" data-id="${r.id}" ${r.snoozed ? 'disabled' : ''}>${r.snoozed ? 'Rinvio già usato' : 'Ancora 10 minuti'}</button>
        <button class="btn ghost" data-act="help" data-id="${r.id}">Mi serve una mano</button>
      </div>` : ''}
  </div>`;
}

export function nextUpCard(runs) {
  const next = runs.find((r) => r.status === 'waiting');
  const doneAll = runs.length && runs.every((r) => ['done', 'excused', 'missed'].includes(r.status));
  if (next) {
    return html`<div class="card"><div class="row">
      <div style="font-size:2.2rem">${next.icon}</div>
      <div class="grow"><div class="small muted" style="font-weight:700">Prossima missione alle ${next.time}</div>
      <h2>${next.title}</h2><div class="hand" style="margin-top:.2rem">fino ad allora, tempo libero!</div></div></div></div>`;
  }
  if (doneAll) {
    return html`<div class="card center"><div style="font-size:2.6rem">🏁</div><h2>Giornata completata!</h2>
      <div class="small muted">Per oggi le missioni sono finite. Domani è un nuovo livello.</div></div>`;
  }
  return html`<div class="card center"><div style="font-size:2.4rem">🌤️</div><h2>Nessuna missione oggi</h2>
    <div class="small muted">Giornata libera: ricarica le batterie.</div></div>`;
}

export function timeline(runs, { showWho = false, parentControls = false } = {}) {
  if (!runs.length) return html`<div class="empty"><div class="e">🗓️</div>Nessuna missione per oggi.</div>`;
  return html`<ul class="timeline">${runs.map((r) => html`<li class="tl ${r.status}">
    <span class="time">${r.time}</span><span class="ic">${r.icon}</span>
    <span class="grow t">${r.title}${showWho ? html`<span class="tiny muted"> · ${r.assignee.avatar} ${r.assignee.name}</span>` : ''}</span>
    <span class="st ${r.status}">${r.status === 'done' ? `+${r.xp_awarded} XP` : STATUS_LABEL[r.status]}</span>
    ${parentControls && ['active', 'help'].includes(r.status)
      ? html`<button class="icon-btn" title="Gliel'ho ricordato io" aria-label="Gliel'ho ricordato io" data-act="intervene" data-id="${r.id}">🗣️</button>` : ''}
    ${parentControls && !['done', 'excused', 'missed'].includes(r.status)
      ? html`<button class="icon-btn" title="Giustifica per oggi" aria-label="Giustifica per oggi" data-act="excuse" data-id="${r.id}">💤</button>` : ''}
  </li>`)}</ul>`;
}

export function validateCard(r) {
  const chips = PRAISE_CHIPS.map((c) => fill(c, { title: r.title }));
  const done = r.steps.length ? `${r.steps_done.length}/${r.steps.length} passi spuntati, ` : '';
  return html`<div class="card" data-validate="${r.id}">
    <div class="row">
      <div class="avatar sm" style="--c:${r.assignee.color}">${r.assignee.avatar}</div>
      <div class="grow"><h3>${r.icon} ${r.title}</h3>
        <div class="tiny muted">${r.assignee.name}, ${done}dichiarata ${ago(r.claimed_at)}</div></div>
      <span class="chip">+${r.xp} XP</span>
    </div>
    ${photoImg(r.photo)}
    <div class="small muted" style="margin-top:.7rem">Aggiungi una lode specifica (arriva insieme agli XP):</div>
    <div class="chips">${chips.map((c, i) => html`<button class="chip-btn ${i === 0 ? 'on' : ''}" data-act="praise-chip" data-text="${c}">${c}</button>`)}</div>
    <input class="input" maxlength="200" data-praise value="${chips[0]}" aria-label="Lode">
    <div class="btn-row" style="margin-top:.7rem">
      <button class="btn go" data-act="validate" data-id="${r.id}">Confermo</button>
      <button class="btn" data-act="reject" data-id="${r.id}">Non ancora</button>
    </div>
  </div>`;
}

export function leaderboard(list, meId) {
  const max = Math.max(1, ...list.map((p) => p.weekXp));
  return html`<div class="card">${list.map((p, i) => html`<div class="lb">
    <span class="pos">${['🥇', '🥈', '🥉'][i] || i + 1}</span>
    <div class="avatar sm" style="--c:${p.color}">${p.avatar}</div>
    <div class="grow"><div class="row"><b class="grow">${p.name}${p.id === meId ? ' (tu)' : ''}</b><span class="small muted">${p.weekXp} XP · 🔥${p.streak}</span></div>
    <div class="bar thin" style="margin-top:.35rem"><i style="--p:${(p.weekXp / max).toFixed(3)}"></i></div></div>
  </div>`)}</div>`;
}

export function badgesGrid(badges) {
  return html`<div class="badges">${badges.map((b) => html`<div class="badge ${b.unlocked ? '' : 'off'}" title="${b.desc}">
    <div class="b">${b.icon}</div><div class="n">${b.title}</div><div class="tiny muted">${b.desc}</div></div>`)}</div>`;
}

export function praiseCards(praises) {
  if (!praises.length) return '';
  return html`${praises.map((p) => html`<div class="bubble love row">
    <span style="font-size:1.6rem">💌</span><div class="grow"><b>${p.from_avatar} ${p.from_name}</b><div>${p.text}</div></div></div>`)}
    <button class="btn sm ghost" data-act="praises-seen">Letti 💙</button>`;
}

export function pushBanner(S) {
  if (S.pushDismissed) return '';
  if (IS_NATIVE) {
    if (S.pushOk || !BUILD.fcm || !S.status?.fcm) return '';
    return html`<div class="banner"><span style="font-size:1.6rem">🔔</span><div class="grow small">
      Attiva le notifiche: così i promemoria suonano anche ad app chiusa.</div>
      <button class="btn sm primary" data-act="push-enable">Attiva</button></div>`;
  }
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (supported && Notification.permission === 'granted' && S.pushOk) return '';
  if (!supported && ios && !standalone) {
    return html`<div class="banner"><span style="font-size:1.6rem">📲</span><div class="grow small">
      Su iPhone: tocca <b>Condividi → Aggiungi alla schermata Home</b>, poi apri l'app da lì per ricevere i promemoria.</div>
      <button class="icon-btn" data-act="push-dismiss" aria-label="Nascondi">✕</button></div>`;
  }
  if (!supported) return '';
  return html`<div class="banner"><span style="font-size:1.6rem">🔔</span><div class="grow small">
    Attiva le notifiche su questo dispositivo: così i promemoria arrivano anche ad app chiusa.</div>
    <button class="btn sm primary" data-act="push-enable">Attiva</button></div>`;
}

export function moodEmoji(v) {
  return MOODS.find((m) => m.v === v)?.e || '';
}

// Evocazione ricevuta da un Guardiano.
export function summonCard(x) {
  const r = x.run;
  return html`<div class="card summon">
    <div class="row"><div class="avatar sm" style="--c:${r.assignee.color}">${x.from_avatar}</div>
      <div class="grow"><div class="label-now">✨ Adesto, Custos!</div>
      <h3>${x.from_name} ti evoca per «${r.icon} ${r.title}»</h3><div class="tiny muted">${ago(x.created_at)}</div></div></div>
    ${photoImg(r.photo)}
    ${r.steps.length ? html`<div class="tiny muted" style="margin-top:.5rem">Passi: ${r.steps.map((st, i) => `${r.steps_done.includes(i) ? '✓' : '○'} ${st}`).join(' · ')}</div>` : ''}
    ${x.status === 'pending' ? html`<div class="btn-row" style="margin-top:.7rem">
        <button class="btn go" data-act="summon-answer" data-id="${x.id}" data-a="accept">🛡️ Arrivo!</button>
        <button class="btn" data-act="summon-answer" data-id="${x.id}" data-a="decline">Ora non posso</button></div>`
      : html`<div class="bubble small" style="margin-top:.6rem">🛡️ Hai risposto: stai arrivando. Il mostro ha già perso forza!</div>`}
    ${x.from_phone ? html`<a class="btn block ghost" style="margin-top:.5rem" href="${waLink(x.from_phone, `🛡️ Arrivo! Ti aiuto con «${r.title}»`)}" target="_blank" rel="noopener">💬 Rispondi su WhatsApp</a>` : ''}
  </div>`;
}
