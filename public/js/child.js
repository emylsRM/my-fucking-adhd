// Area ragazzo: Oggi, Squadra, Premi, Calma.
import { html, toast, openModal, closeModal, sound, REWARD_ICONS, $ } from './ui.js';
import { api } from './api.js';
import {
  playerHeader, monsterCard, pickCurrent, runNowCard, nextUpCard, timeline, validateCard,
  leaderboard, badgesGrid, praiseCards, pushBanner, summonCard,
} from './components.js';
import { MOODS } from '../../shared/game.js';
import { CALM_TIPS, ENCOURAGE_CHIPS } from '../../shared/messages.js';

export const CHILD_TABS = [
  { id: 'home', icon: '🏠', label: 'Oggi' },
  { id: 'team', icon: '🏆', label: 'Squadra' },
  { id: 'rewards', icon: '🎁', label: 'Premi' },
  { id: 'calm', icon: '🌿', label: 'Calma' },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Buongiorno, eroe ☀️' : h < 18 ? 'Buon pomeriggio 🌤️' : 'Buona sera 🌙';
};

function home(S) {
  const d = S.data;
  const cur = pickCurrent(d.runs);
  const helperOnly = d.me.role === 'helper' && !d.runs.length;
  const summon = cur ? d.mySummons.find((x) => x.run_id === cur.id) : null;
  return html`
    ${pushBanner(S)}
    ${playerHeader(d.me, d.me.role === 'helper' ? 'Guardiano della squadra 🛡️' : greeting())}
    ${d.summonsForMe.length ? html`<div class="section-title"><h2>Sei stato evocato ✨</h2></div>${d.summonsForMe.map(summonCard)}` : ''}
    ${praiseCards(d.praises)}
    ${helperOnly ? html`<div class="card"><div class="row"><span style="font-size:2.2rem">🛡️</span><div class="grow">
        <h2>Sei un Guardiano</h2><div class="small muted">Quando qualcuno è bloccato può evocarti con l'incantesimo <b>Adesto, Custos!</b>: ti arriva una notifica qui. Ogni volta che rispondi, il mostro dello stress si rimpicciolisce e guadagni XP.</div></div></div></div>`
      : html`<div class="section-title"><h2>${cur ? 'Adesso' : 'Prossimamente'}</h2></div>
    ${cur ? runNowCard(cur, { summon }) : nextUpCard(d.runs)}`}
    ${d.toValidate.length ? html`<div class="section-title"><h2>Tocca a te firmare</h2></div>
      <div class="small muted" style="margin:-.3rem 0 .6rem">Anche i grandi fanno missioni: dai tu l'ok!</div>
      ${d.toValidate.map(validateCard)}` : ''}
    <div class="section-title"><h2>La squadra contro lo stress</h2></div>
    ${monsterCard(d.monster, { autonomyWeek: d.autonomyWeek })}
    ${helperOnly ? '' : html`<div class="section-title"><h2>La tua giornata</h2><span class="small muted">${d.runs.filter((r) => r.status === 'done').length}/${d.runs.length}</span></div>
    <div class="card">${timeline(d.runs)}</div>`}`;
}

function team(S) {
  const d = S.data;
  const shield = d.me.shieldsUsed ? 'usato questa settimana' : 'pronto 🛡️';
  const parents = d.members.filter((m) => m.role === 'parent');
  return html`
    <h1 style="margin-bottom:.8rem">La squadra</h1>
    <div class="stat-tiles">
      <div class="tile"><div class="v">🔥 ${d.me.streak}</div><div class="k">giorni di fila</div></div>
      <div class="tile"><div class="v">${d.me.weekXp}</div><div class="k">XP settimana</div></div>
      <div class="tile"><div class="v">${d.badges.filter((b) => b.unlocked).length}</div><div class="k">medaglie</div></div>
    </div>
    <div class="small muted" style="margin-top:.6rem">🛡️ Scudo della serie: ${shield}. Un giorno storto non cancella i tuoi progressi.</div>
    <div class="section-title"><h2>Classifica della settimana</h2></div>
    ${leaderboard(d.leaderboard, d.me.id)}
    <div class="section-title"><h2>Medaglie</h2></div>
    ${badgesGrid(d.badges)}
    ${parents.length ? html`<div class="section-title"><h2>Manda un messaggio 💌</h2></div>
      <div class="card"><div class="small muted">Anche tu puoi incoraggiare la tua squadra.</div>
      <div class="btn-row" style="margin-top:.6rem">${parents.map((p) => html`<button class="btn" data-act="write-praise" data-id="${p.id}" data-name="${p.name}">${p.avatar} A ${p.name}</button>`)}</div></div>` : ''}
    ${d.guardians.length ? html`<div class="section-title"><h2>I tuoi Guardiani 🛡️</h2></div>
      <div class="card"><div class="small muted">Quando sei bloccato, da «Mi serve una mano» puoi evocarli con <b>Adesto, Custos!</b></div>
      <div class="row wrap" style="margin-top:.6rem">${d.guardians.map((g) => html`<span class="chip"><span>${g.avatar}</span>${g.name}</span>`)}</div></div>` : ''}
    <div class="section-title"><h2>Condividi i progressi</h2></div>
    <button class="btn block" data-act="share-week">💬 Racconta la settimana su WhatsApp</button>
    <div class="section-title"><h2>Profilo</h2></div>
    <button class="btn block ghost" data-act="logout">🔁 Cambia profilo</button>`;
}

function rewards(S) {
  const d = S.data;
  const gems = d.me.gems;
  return html`
    <div class="row" style="margin-bottom:.8rem"><h1 class="grow">Premi</h1><span class="chip gems">💎 ${gems}</span></div>
    <div class="small muted">Le gemme si guadagnano con le missioni. I premi li avete scelti insieme.</div>
    <div class="section-title"><h2>Negozio</h2></div>
    ${d.rewards.length ? d.rewards.map((r) => html`<div class="card reward">
      <div class="ri">${r.icon}</div>
      <div class="grow"><h3>${r.title}</h3>
        ${gems >= r.cost ? html`<div class="small"><b style="background:var(--hl);padding:0 .3em">Puoi sbloccarlo!</b></div>`
          : html`<div class="bar thin" style="margin-top:.4rem"><i style="--p:${(gems / r.cost).toFixed(3)}"></i></div>
            <div class="tiny muted" style="margin-top:.25rem">Mancano ${r.cost - gems} 💎</div>`}</div>
      <button class="btn sm ${gems >= r.cost ? 'go' : ''}" data-act="redeem" data-id="${r.id}" data-title="${r.title}" data-cost="${r.cost}" ${gems >= r.cost ? '' : 'disabled'}>${r.cost} 💎</button>
    </div>`) : html`<div class="empty"><div class="e">🎁</div>Ancora nessun premio: proponine uno!</div>`}
    <div class="section-title"><h2>Le tue richieste</h2></div>
    <div class="card">${d.myRedemptions.length ? d.myRedemptions.map((r) => html`<div class="tl">
      <span class="ic">${r.icon}</span><span class="grow">${r.title}</span>
      <span class="st ${r.status === 'approved' ? 'done' : r.status === 'pending' ? 'claimed' : 'missed'}">${{ pending: 'In attesa', approved: 'Sbloccato!', declined: 'Rimandato' }[r.status]}</span></div>`)
      : html`<div class="small muted">Nessuna richiesta per ora.</div>`}
      ${d.myProposals.map((p) => html`<div class="tl"><span class="ic">${p.icon}</span><span class="grow">${p.title}</span><span class="st help">Proposta</span></div>`)}
    </div>
    <div class="section-title"><h2>Hai un'idea?</h2></div>
    <button class="btn block primary" data-act="propose">🤝 Proponi un premio</button>`;
}

function calm(S) {
  const d = S.data;
  return html`
    <h1 style="margin-bottom:.3rem">Angolo calma</h1>
    <div class="small muted">Qui niente missioni: solo tu. Come ti senti adesso?</div>
    <div class="moods" style="margin-top:.8rem">${MOODS.map((m) => html`<button class="mood ${S.mood === m.v ? 'sel' : ''}" data-act="mood" data-v="${m.v}">
      <span class="e">${m.e}</span><span class="l">${m.l}</span></button>`)}</div>
    ${S.mood >= 4 ? html`<div class="bubble" style="margin-top:.8rem">Capita a tutti. Proviamo a far scendere la pressione insieme: un minuto di respiro con il cerchio qui sotto 👇</div>` : ''}
    ${S.mood && S.mood <= 2 ? html`<div class="bubble" style="margin-top:.8rem">Che bello! Tieniti stretto questo momento 😌</div>` : ''}
    <div class="section-title"><h2>Respira con il cerchio</h2></div>
    <div class="card center">
      <div class="breath-wrap"><div class="breath" id="breath">Pronto?</div></div>
      <div class="small muted" id="breath-info">Dentro 4 · fermo 4 · fuori 6 — circa un minuto</div>
      <button class="btn go" style="margin-top:.8rem" data-act="breathe">🌬️ ${S.breathing ? 'Ferma' : 'Inizia'}</button>
    </div>
    <div class="section-title"><h2>Trucchi anti-stress</h2></div>
    <div class="card">${CALM_TIPS.map((t) => html`<div class="tl"><span class="ic">${t.icon}</span><span class="grow small">${t.text}</span></div>`)}</div>
    <div class="section-title"><h2>Privacy</h2></div>
    <div class="card"><label class="switch"><span><b>Condividi il mio umore con i genitori</b>
      <div class="small muted">Decidi tu. Se è spento, quello che scegli qui resta tuo.</div></span>
      <input type="checkbox" data-act="share-mood" ${d.me.share_mood ? 'checked' : ''}></label></div>
    <button class="btn block ghost" style="margin-top:1.2rem" data-act="about">ℹ️ Informazioni sull'app e studi</button>`;
}

export function renderChild(S) {
  return { home, team, rewards, calm }[S.tab || 'home'](S);
}

// ---------- Azioni ----------
let breathTimer = null;

export function childActions(on, ctx) {
  on('redeem', async (ds) => {
    openModal('Sbloccare il premio?', html`<p>Vuoi usare <b>${ds.cost} 💎</b> per <b>${ds.title}</b>?</p>
      <p class="small muted">La richiesta arriva ai genitori: le gemme tornano indietro se per ora non si può.</p>
      <button class="btn go block" data-act="redeem-ok" data-id="${ds.id}">Sì, lo voglio! 🎉</button>`);
  });
  on('redeem-ok', async (ds) => {
    await api.redeem(ds.id);
    closeModal();
    sound.success();
    toast('Richiesta inviata! 🎁', 'I genitori ricevono subito una notifica.');
    ctx.refresh();
  });
  on('propose', () => {
    openModal('Proponi un premio', html`<form data-form="propose" class="stack">
      <div class="field"><label class="f">Icona</label><div class="emoji-grid">${REWARD_ICONS.map((e, i) => html`<button type="button" class="${i === 0 ? 'on' : ''}" data-act="pick-emoji" data-v="${e}">${e}</button>`)}</div>
      <input type="hidden" name="icon" value="${REWARD_ICONS[0]}"></div>
      <div class="field"><label class="f" for="pt">Cosa ti piacerebbe?</label><input id="pt" class="input" name="title" maxlength="60" required placeholder="Es. Pizza con gli amici"></div>
      <p class="small muted">Il costo in gemme lo decidete insieme: è una proposta, non una richiesta.</p>
      <button class="btn primary block">Invia la proposta 🤝</button></form>`);
  });
  on('form:propose', async (data) => {
    await api.addReward({ title: data.title, icon: data.icon });
    closeModal();
    toast('Proposta inviata! 🤝', 'Ne parlate insieme e decidete il costo.');
    ctx.refresh();
  });
  on('mood', async (ds) => {
    ctx.S.mood = Number(ds.v);
    const r = await api.mood(Number(ds.v));
    toast('Grazie di avermelo detto 💙', r.shared ? 'Condiviso con i genitori.' : 'Resta solo tuo.');
    ctx.render();
  });
  on('share-mood', async (_ds, el) => {
    await api.shareMood(el.checked);
    toast(el.checked ? 'Umore condiviso con i genitori' : 'Umore privato 🔒');
    ctx.refresh();
  });
  on('breathe', () => {
    if (breathTimer) { stopBreath(ctx); return; }
    ctx.S.breathing = true;
    ctx.render();
    const phases = [['in', 'Inspira…', 4000], ['hold', 'Trattieni…', 4000], ['out', 'Espira…', 6000]];
    let cycle = 0, i = 0;
    const step = () => {
      const el = $('#breath');
      if (!el) { stopBreath(ctx, false); return; }
      if (i === phases.length) { i = 0; cycle++; }
      if (cycle === 4) {
        el.className = 'breath';
        el.textContent = 'Bravo 🌿';
        api.breathe().catch(() => {});
        breathTimer = null;
        ctx.S.breathing = false;
        toast('Pausa respiro completata 🌬️', 'Come va adesso?');
        setTimeout(() => ctx.render(), 1500);
        return;
      }
      const [cls, txt, ms] = phases[i++];
      el.className = `breath ${cls}`;
      el.textContent = txt;
      const info = $('#breath-info');
      if (info) info.textContent = `Respiro ${cycle + 1} di 4`;
      breathTimer = setTimeout(step, ms);
    };
    setTimeout(step, 50);
  });
  on('write-praise', (ds) => {
    openModal(`Messaggio per ${ds.name}`, html`<form data-form="praise" class="stack">
      <input type="hidden" name="to" value="${ds.id}">
      <div class="chips">${ENCOURAGE_CHIPS.slice(1, 3).concat(['Grazie per oggi 🙏', 'Ti voglio bene 💙']).map((c) => html`<button type="button" class="chip-btn" data-act="fill-text" data-text="${c}">${c}</button>`)}</div>
      <textarea class="input" name="text" maxlength="200" rows="3" required placeholder="Scrivi qui…"></textarea>
      <button class="btn primary block">Invia 💌</button></form>`);
  });
}

function stopBreath(ctx, rerender = true) {
  clearTimeout(breathTimer);
  breathTimer = null;
  ctx.S.breathing = false;
  if (rerender) ctx.render();
}
