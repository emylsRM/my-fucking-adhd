// Avvio dell'app, schermate di accesso, navigazione e aggiornamenti.
import { api, IS_DEMO } from './api.js';
import { CONFIG, IS_NATIVE, BUILD } from './config.js';
import { drawCharts } from './charts.js';
import { pickPhoto, shareWithPhoto, photoDataUrl, hydratePhotos, waLink } from './share.js';
import { html, $, $$, toast, closeModal, modalOpen, celebrate, sound, AVATARS, openModal } from './ui.js';
import { renderChild, childActions, CHILD_TABS } from './child.js';
import { dialSvg } from './components.js';
import { THEMES, validTheme } from '../../shared/themes.js';
import { aboutHtml } from './about.js';
import { renderParent, parentActions, PARENT_TABS } from './parent.js';

// Lo storage del browser può mancare (iframe, modalità privata): mai bloccare l'app.
const store = {
  get(area, k) { try { return window[area].getItem(k); } catch { return null; } },
  set(area, k, v) { try { window[area].setItem(k, v); } catch { /* ignorato */ } },
};

const S = {
  screen: 'loading', status: null, data: null, tab: null, pickFor: null, pin: '',
  lastInbox: null, pushOk: store.get('localStorage', 'dq_push') === '1',
  pushDismissed: store.get('sessionStorage', 'dq_push_x') === '1',
  quests: null, templates: null, settings: null, stats: null,
};
const LOGO = '<span>My F*cking</span> <b>ADHD</b>';
const native = () => (IS_NATIVE ? window.MFANative : null);
const root = $('#app');

// ---------- Azioni (delegazione eventi) ----------
const actions = {};
const on = (name, fn) => { actions[name] = fn; };
const ctx = { S, render: () => render(), refresh: () => refresh(), loadTab: (t) => loadTab(t) };

async function run(fn, ...args) {
  try { await fn(...args); } catch (err) {
    if (err.status === 401) { S.screen = 'picker'; S.data = null; await loadStatus(); render(); return; }
    toast('Ops!', err.message, { error: true });
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox')) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'BUTTON' && el.type !== 'submit') e.preventDefault();
  run(fn, el.dataset, el, e);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('select[data-act]');
  if (el && actions[el.dataset.act]) run(actions[el.dataset.act], el.dataset, el, e);
});
document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fn = actions[`form:${form.dataset.form}`];
  if (fn) run(fn, Object.fromEntries(new FormData(form)), form);
});

// ---------- Azioni comuni ----------
on('tab', async (ds) => {
  S.tab = ds.tab;
  window.scrollTo({ top: 0 });
  render();
  await loadTab(ds.tab);
});
on('logout', async () => {
  await api.logout();
  S.data = null; S.screen = 'picker'; S.tab = null; S.quests = null; S.settings = null; S.stats = null;
  await googleSignOut();
  await loadStatus();
  render();
});
on('pick-emoji', (ds, el) => {
  const grid = el.closest('.emoji-grid');
  $$('button', grid).forEach((b) => b.classList.toggle('on', b === el));
  grid.parentElement.querySelector('input[type=hidden]').value = ds.v;
});
on('fill-text', (ds, el) => {
  const t = el.closest('form').querySelector('textarea, input[name=text]');
  t.value = ds.text;
});
on('praise-chip', (ds, el) => {
  const card = el.closest('[data-validate]');
  $$('.chip-btn', card).forEach((b) => b.classList.toggle('on', b === el));
  $('[data-praise]', card).value = ds.text;
});
on('step', async (ds, el) => {
  const done = ds.on !== '1';
  el.classList.toggle('on', done);
  el.dataset.on = done ? '1' : '0';
  $('.box', el).textContent = done ? '✓' : '';
  if (done) sound.tick();
  await api.step(ds.id, Number(ds.i), done);
  const r = S.data.runs.find((x) => x.id === Number(ds.id));
  if (r) r.steps_done = done ? [...r.steps_done, Number(ds.i)] : r.steps_done.filter((i) => i !== Number(ds.i));
});
on('claim', async (ds) => {
  const r = S.data.runs.find((x) => x.id === Number(ds.id));
  if (r && r.steps.length && r.steps_done.length < r.steps.length && !ds.force) {
    openModal('Tutto a posto?', html`<p>Hai spuntato <b>${r.steps_done.length} passi su ${r.steps.length}</b>.</p>
      <p class="small muted">Nessun problema se li hai fatti senza spuntarli: dai solo un'ultima occhiata.</p>
      <div class="btn-row"><button class="btn go" data-act="claim" data-id="${r.id}" data-force="1">✅ Sì, fatto tutto</button>
      <button class="btn" data-close>Ricontrollo</button></div>`);
    return;
  }
  closeModal();
  await api.claim(ds.id);
  sound.success();
  toast('Grande! ⏳', 'Missione inviata per la conferma.');
  await refresh();
});
on('snooze', async (ds) => {
  await api.snooze(ds.id);
  toast('Ok, 10 minuti in più ⏰', 'Il prossimo promemoria arriva tra 10 minuti.');
  await refresh();
});
// Aiuto: ai genitori o a un Guardiano ("Adesto, Custos!"), con foto facoltativa.
on('help', (ds) => {
  const gs = S.data.guardians;
  openModal('Chi chiami in aiuto?', html`<div class="stack">
    <button class="btn block big" data-act="help-send" data-id="${ds.id}">👨‍👩‍👦 Mamma e papà</button>
    ${gs.length ? html`<div class="small muted center">oppure evoca un Guardiano con l'incantesimo<br><b>✨ Adesto, Custos! ✨</b></div>
      <div class="profiles">${gs.map((g) => html`<button class="profile" data-act="help-send" data-id="${ds.id}" data-g="${g.id}">
        <span class="avatar" style="--c:${g.color}">${g.avatar}</span>${g.name}<span class="tiny muted">Guardiano</span></button>`)}</div>`
      : html`<div class="tiny muted center">Ancora nessun Guardiano: mamma o papà possono aggiungere fratelli, nonni o amici fidati in «Famiglia».</div>`}
    <label class="switch"><span><b>📸 Allega una foto</b><div class="small muted">Mostra dove sei bloccato (facoltativo)</div></span><input type="checkbox" id="help-photo"></label>
  </div>`);
});
on('help-send', async (ds) => {
  const withPhoto = document.getElementById('help-photo')?.checked;
  if (withPhoto) {
    // Se la foto non va, l'aiuto parte comunque: è la cosa più importante.
    try { const d = await pickPhoto(); if (d) await api.photo(ds.id, d); } catch (e) { toast('Foto non inviata', e.message, { error: true }); }
  }
  await api.help(ds.id, ds.g ? Number(ds.g) : null);
  closeModal();
  const g = S.data.guardians.find((x) => x.id === Number(ds.g));
  toast(g ? `✨ Adesto, Custos! ${g.name} è stato evocato` : 'Richiesta inviata 🙋', 'Chiedere aiuto è una mossa da campioni.');
  await refresh();
});
on('summon-answer', async (ds) => {
  const r = await api.answerSummon(ds.id, ds.a);
  if (ds.a === 'accept') celebrate({ icon: '🛡️', title: 'Incantesimo lanciato!', text: `Il mostro scende a ${r.monster.after} punti. Ora vai: qualcuno ti aspetta.` });
  else toast('Ok, ho avvisato i genitori', 'Grazie per aver risposto.');
  await refresh();
});
on('add-photo', async (ds) => {
  const d = await pickPhoto();
  if (!d) return;
  await api.photo(ds.id, d);
  sound.tick();
  toast('Foto aggiunta 📸', 'Mamma e papà la vedono subito.');
  await refresh();
});
on('share-claim', async (ds) => {
  const r = S.data.runs.find((x) => x.id === Number(ds.id));
  if (!r) return;
  const text = `✅ Ho finito «${r.title}» ${r.icon}! Mi confermi nell'app? 💪`;
  if (r.photo) { await shareWithPhoto(text, await photoDataUrl(r.photo)); return; }
  const p = S.data.members.find((m) => m.role === 'parent' && m.phone);
  window.open(waLink(p?.phone || '', text), '_blank', 'noopener');
});
on('share-week', () => {
  const d = S.data;
  const text = `💪 Questa settimana ho fatto ${d.autonomyWeek} missioni da solo, sono al livello ${d.me.level.level} (${d.me.level.title}) e ${d.monster.name} è ${d.monster.label.toLowerCase()}! #MyFADHD`;
  window.open(waLink('', text), '_blank', 'noopener');
});
on('validate', async (ds, el) => {
  const card = el.closest('[data-validate]');
  const praise = $('[data-praise]', card)?.value || '';
  await api.validate(ds.id, praise);
  sound.success();
  toast('Confermata! 🎉', 'XP e lode inviati.');
  await refresh();
});
on('reject', (ds) => {
  openModal('Non ancora: cosa manca?', html`<form data-form="reject" class="stack">
    <input type="hidden" name="id" value="${ds.id}">
    <div class="small muted">Indica una cosa concreta e fattibile. Il tono resta amichevole: gli arriva come "Quasi!".</div>
    <div class="chips">${['Manca un dettaglio, dai un\'occhiata 👀', 'Ricontrolla la lista dei passi ✔️', 'Lo finiamo insieme tra 5 minuti? 🤝']
      .map((c) => html`<button type="button" class="chip-btn" data-act="fill-text" data-text="${c}">${c}</button>`)}</div>
    <input class="input" name="text" maxlength="200" placeholder="Es. manca il quaderno di matematica">
    <button class="btn primary block">Invia</button></form>`);
});
on('form:reject', async (f) => {
  await api.reject(f.id, f.text);
  closeModal();
  toast('Inviato 🧩', 'La missione riparte con un promemoria tra qualche minuto.');
  await refresh();
});
on('form:praise', async (f) => {
  await api.praise(Number(f.to), f.text);
  closeModal();
  sound.success();
  toast('Messaggio inviato 💌');
  await refresh();
});
on('praises-seen', async () => { await api.praisesSeen(); await refresh(); });
on('push-enable', () => enablePush());
on('reload', () => location.reload());
on('push-dismiss', () => { S.pushDismissed = true; store.set('sessionStorage', 'dq_push_x', '1'); render(); });

// ---------- Accesso con Google (Firebase) e ingresso in famiglia ----------
const firebaseCfg = () => S.status?.firebase || null;
// Nell'app l'accesso passa da una scheda di Chrome (accesso-app.html): non serve nulla dentro l'APK.
const googleAvailable = () => !!firebaseCfg() && !IS_DEMO;
let fbWeb = null;
const firebaseWeb = () => (fbWeb ||= import('/vendor/firebase-auth.js'));

// fresh=true: token dell'utente già entrato (rinnovato da Firebase), senza aprire la scelta dell'account.
// Nell'app al posto del token Firebase c'è il biglietto dato dal server dopo l'accesso dal browser.
async function googleIdToken({ fresh = false } = {}) {
  if (IS_NATIVE) {
    if (!S.googleTicket) throw Object.assign(new Error('Accesso scaduto: rientra con Google'), { status: 401 });
    return S.googleTicket;
  }
  const m = await firebaseWeb();
  return fresh ? m.currentIdToken(firebaseCfg()) : m.googleSignIn(firebaseCfg());
}

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// App Android: Google in una scheda di Chrome, poi il codice monouso torna qui. Il codice
// vale solo con il segreto (verifier) che resta in questa schermata: sfida PKCE.
async function googleViaBrowser() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const code = await native().googleViaBrowser(`${CONFIG.serverUrl}/accesso-app.html#c=${challenge}`);
  if (!code) throw new Error('Accesso Google annullato');
  const r = await api.handoffRedeem(code, verifier);
  S.googleTicket = r.ticket || null;
  return r;
}

async function googleSignOut() {
  clearInterval(joinTimer);
  try {
    if (IS_NATIVE) S.googleTicket = null;
    else if (firebaseCfg() && fbWeb) await (await firebaseWeb()).googleSignOut(firebaseCfg());
  } catch { /* già uscito */ }
}

const firstName = (n = '') => n.trim().split(/\s+/)[0] || '';
const ROLE_CARDS = [
  { role: 'parent', icon: '🦉', title: 'Genitore', text: 'Mamma o papà: confermi le missioni, mandi lodi e vedi come va.', avatar: '🦉' },
  { role: 'child', icon: '🦊', title: 'Figlio o figlia', text: 'Hai le tue missioni: sali di livello e rimpicciolisci il mostro dello stress.', avatar: '🦊' },
  { role: 'helper', icon: '🛡️', title: 'Fratello o sorella', text: 'Sei un Guardiano: ti evocano quando serve una mano contro il mostro.', avatar: '🐺' },
];

on('google-firebase', async () => {
  let r;
  if (IS_NATIVE) r = await googleViaBrowser();
  else {
    const idToken = await googleIdToken();
    if (!idToken) throw new Error('Accesso Google annullato');
    r = await api.firebaseLogin(idToken);
  }
  if (!r.needsJoin) { await enterApp(); return; }
  S.join = {
    profile: r.profile, profiles: r.profiles || [], role: r.request?.role || null,
    name: r.request?.name || firstName(r.profile?.name), declined: r.request?.status === 'declined',
    mode: r.request?.status === 'pending' ? 'wait' : 'choose', linkFor: null,
  };
  S.screen = 'join';
  render();
  if (S.join.mode === 'wait') startJoinPolling();
});
on('join-role', (ds) => { S.join.role = ds.role; render(); });
on('form:join', async (f) => {
  if (!S.join.role) throw new Error('Scegli chi sei');
  const idToken = await googleIdToken({ fresh: true });
  await api.joinRequest(idToken, S.join.role, f.name, f.avatar);
  Object.assign(S.join, { mode: 'wait', name: f.name, declined: false });
  render();
  startJoinPolling();
});
on('join-has-profile', () => { S.join.mode = 'link'; render(); });
on('join-link-pick', (ds) => { S.join.linkFor = Number(ds.id); S.pin = ''; S.join.mode = 'linkpin'; render(); });
on('join-back', () => { S.join.mode = S.join.mode === 'linkpin' ? 'link' : 'choose'; render(); });
on('join-change', async () => {
  clearInterval(joinTimer);
  const t = await googleIdToken({ fresh: true });
  if (t) await api.joinCancel(t);
  S.join.mode = 'choose';
  render();
});
on('join-exit', async () => {
  await googleSignOut();
  S.join = null;
  S.screen = 'picker';
  render();
});
on('jpinkey', (ds) => {
  if (ds.k === 'del') S.pin = S.pin.slice(0, -1);
  else if (S.pin.length < 8) S.pin += ds.k;
  render();
});
on('jpin-ok', () => joinLink(S.pin));
on('form:joinlink', (f) => joinLink(f.pin));

async function joinLink(pin) {
  try {
    const t = await googleIdToken({ fresh: true });
    await api.joinLink(t, S.join.linkFor, pin);
  } catch (err) {
    S.pin = '';
    render();
    toast(err.status === 429 ? 'Pausa di sicurezza ⏳' : 'Non collegato', err.message, { error: true });
    return;
  }
  S.join = null;
  toast('Account Google collegato ✅', 'Da ora entri con Google.');
  await enterApp();
}

let joinTimer = null;
function startJoinPolling() {
  clearInterval(joinTimer);
  joinTimer = setInterval(() => run(async () => {
    if (S.screen !== 'join' || S.join?.mode !== 'wait') { clearInterval(joinTimer); return; }
    let r;
    try {
      const t = await googleIdToken({ fresh: true });
      if (!t) return;
      r = await api.joinStatus(t);
    } catch (err) {
      if (err.status !== 401) throw err;
      // Biglietto scaduto (app) o uscito da Google: si rientra dalla schermata iniziale.
      clearInterval(joinTimer);
      S.join = null;
      S.googleTicket = null;
      S.screen = 'picker';
      render();
      toast('Rientra con Google', 'L\'accesso è scaduto: tocca di nuovo "Accedi con Google".');
      return;
    }
    if (r.status === 'approved') {
      clearInterval(joinTimer);
      S.join = null;
      toast('Benvenuto in squadra! 🎉', 'Un genitore ti ha accolto.');
      await enterApp();
    } else if (r.status === 'declined' || r.status === 'none') {
      clearInterval(joinTimer);
      Object.assign(S.join, { mode: 'choose', declined: r.status === 'declined' });
      render();
    }
  }), 4000);
}

// ---------- Accesso ----------
on('google-native', async () => {
  const idToken = await native().googleLogin(S.status.googleClientId);
  if (!idToken) throw new Error('Accesso Google annullato');
  await api.googleLogin(idToken);
  await enterApp();
});
on('form:server', async (f) => {
  let url = (f.url || '').trim();
  if (!/^https:\/\//i.test(url)) throw new Error('Serve un indirizzo https://');
  CONFIG.setServerUrl(url);
  S.screen = 'loading';
  render();
  boot();
});
on('change-server', () => { CONFIG.setToken(null); S.screen = 'server'; render(); });
on('pick', (ds) => { S.pickFor = Number(ds.id); S.pin = ''; S.screen = 'pin'; render(); });
on('back', () => { S.screen = 'picker'; render(); });
on('pinkey', async (ds) => {
  if (ds.k === 'del') S.pin = S.pin.slice(0, -1);
  else if (S.pin.length < 8) S.pin += ds.k;
  render();
});
on('pin-ok', () => doLogin(S.pin));
on('form:login', (f) => doLogin(f.pin));
on('form:setup', async (f) => {
  await api.setup({
    token: f.token, family_name: f.family_name, seed: f.seed === 'on',
    parent: { name: f.p_name, pin: f.p_pin, avatar: f.p_avatar, google_email: f.p_email },
    child: { name: f.c_name, pin: f.c_pin, avatar: f.c_avatar },
  });
  toast('Benvenuti in My F*cking ADHD! 🎉', 'Missioni e premi di esempio pronti: rivedeteli insieme.');
  await enterApp();
});

async function doLogin(pin) {
  try {
    await api.login(S.pickFor, pin);
  } catch (err) {
    S.pin = '';
    render();
    toast(err.status === 429 ? 'Pausa di sicurezza ⏳' : 'PIN non corretto', err.message, { error: true });
    return;
  }
  await enterApp();
}

// ---------- Informazioni e studi ----------
on('about', () => openModal('Informazioni e studi', aboutHtml({ version: S.appVersion, isNative: IS_NATIVE })));
// Nell'app i link alle fonti si aprono in Chrome, non dentro la WebView.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a.ext');
  if (!a || !IS_NATIVE || !native()?.openExternal) return;
  e.preventDefault();
  native().openExternal(a.href);
});

// ---------- Tema grafico ----------
// Il tema sta nel profilo (uguale su tutti i dispositivi); il dispositivo ricorda l'ultimo
// usato per mostrarlo già nella schermata d'accesso.
function applyTheme(id) {
  const t = validTheme(id);
  document.documentElement.dataset.theme = t;
  store.set('localStorage', 'mfa_theme', t);
  requestAnimationFrame(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#F5F8FC';
  });
}
applyTheme(store.get('localStorage', 'mfa_theme'));

function themePicker() {
  const cur = validTheme(S.data?.theme || document.documentElement.dataset.theme);
  openModal('Il tuo tema', html`<p class="small muted" style="margin-top:0">Lo vedi solo tu, su tutti i tuoi dispositivi. Puoi cambiarlo quando vuoi.</p>
    <div class="themes">${THEMES.map((t) => html`<button type="button" class="theme-tile ${t.id === cur ? 'on' : ''}" data-theme="${t.id}" data-act="theme-pick" data-id="${t.id}" aria-pressed="${t.id === cur}">
      <span class="tt-name">${t.name}</span><span class="tt-note">${t.note}</span><span class="tt-btn">Fatto!</span></button>`)}</div>`);
}
on('theme', () => themePicker());
on('theme-pick', async (ds) => {
  const prev = S.data?.theme;
  applyTheme(ds.id);
  if (S.data) S.data.theme = ds.id;
  render();
  document.querySelectorAll('.theme-tile').forEach((t) => {
    t.classList.toggle('on', t.dataset.id === ds.id);
    t.setAttribute('aria-pressed', String(t.dataset.id === ds.id));
  });
  try {
    await api.setTheme(ds.id);
  } catch (err) {
    applyTheme(prev);
    if (S.data) S.data.theme = prev;
    render();
    throw err;
  }
});

async function enterApp() {
  S.data = await api.state();
  S.lastInbox = S.data.inboxSeen ?? S.data.inboxLast;
  S.screen = 'main';
  S.tab = S.data.me.role === 'parent' ? 'board' : 'home';
  applyTheme(S.data.theme);
  render();
  window.scrollTo(0, 0); // si entra dall'alto, anche se la schermata d'accesso era scorsa
  rebindPush();
  registerNativePush(false).catch(() => {});
  await checkInbox();
}

// ---------- Schermate di accesso ----------
function setupView() {
  const pick = (name, def) => html`<div class="emoji-grid">${AVATARS.map((e) => html`<button type="button" class="${e === def ? 'on' : ''}" data-act="pick-emoji" data-v="${e}">${e}</button>`)}</div>
    <input type="hidden" name="${name}" value="${def}">`;
  return html`<div class="splash">
    <div class="logo">${{ __html: LOGO }}</div>
    <p class="muted">Ogni giorno è un livello. Configuriamo la vostra squadra in un minuto.</p>
    <form data-form="setup" class="card stack">
      <div class="field"><label class="f" for="tk">Codice di configurazione</label><input id="tk" class="input" name="token" required autocomplete="off" placeholder="Lo trovi nel log del server">
        ${IS_DEMO ? html`<div class="tiny muted">Demo: usa DEMO1234</div>` : ''}</div>
      <div class="field"><label class="f" for="fm">Nome della squadra</label><input id="fm" class="input" name="family_name" maxlength="40" placeholder="Es. Famiglia Rossi"></div>
      <hr class="sep"><h2>Genitore</h2>
      <div class="field"><label class="f" for="pn">Nome</label><input id="pn" class="input" name="p_name" required maxlength="30" placeholder="Es. Papà"></div>
      <div class="field"><label class="f" for="pp">Password (almeno 6 caratteri)</label><input id="pp" class="input" name="p_pin" type="password" minlength="6" required autocomplete="new-password"></div>
      <div class="field"><label class="f" for="pe">Account Google (per "Accedi con Google", facoltativo)</label><input id="pe" class="input" name="p_email" type="email" placeholder="nome@gmail.com"></div>
      <div class="field"><label class="f">Avatar</label>${pick('p_avatar', '🦉')}</div>
      <hr class="sep"><h2>Ragazzo o ragazza</h2>
      <div class="field"><label class="f" for="cn">Nome</label><input id="cn" class="input" name="c_name" required maxlength="30"></div>
      <div class="field"><label class="f" for="cp">PIN (4–8 cifre)</label><input id="cp" class="input" name="c_pin" inputmode="numeric" pattern="[0-9]{4,8}" required autocomplete="new-password"></div>
      <div class="field"><label class="f">Avatar (meglio se lo sceglie lui!)</label>${pick('c_avatar', '🦊')}</div>
      <label class="switch"><span><b>Carica missioni e premi di esempio</b><div class="small muted">Zaino, compiti, doccia, schermi off… modificabili</div></span><input type="checkbox" name="seed" checked></label>
      <button class="btn primary block big">Crea la squadra</button>
    </form></div>`;
}

function googleBlock() {
  const id = S.status?.googleClientId;
  if (!id) return '';
  if (IS_NATIVE) {
    return html`<button class="btn google block big" data-act="google-native">${{ __html: G_ICON }} Accedi con Google</button>`;
  }
  return html`<div class="google-btn" id="gsi-btn"></div>`;
}

const G_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.2 5.6c4.2-3.9 7.1-9.6 7.1-16.9z"/><path fill="#FBBC05" d="M10.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2 1.4-4.7 2.3-8.7 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';

// Pulsante ufficiale Google Identity Services (solo browser).
let gsiLoaded = null;
function mountGoogleButton() {
  const el = document.getElementById('gsi-btn');
  if (!el || IS_NATIVE || IS_DEMO) return;
  gsiLoaded ||= new Promise((ok, ko) => {
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true;
    sc.onload = ok;
    sc.onerror = ko;
    document.head.append(sc);
  });
  gsiLoaded.then(() => {
    window.google.accounts.id.initialize({
      client_id: S.status.googleClientId,
      callback: (r) => run(async () => { await api.googleLogin(r.credential); await enterApp(); }),
    });
    window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', locale: 'it' });
  }).catch(() => { el.textContent = 'Accesso con Google non raggiungibile: usa il PIN'; el.classList.add('small', 'muted'); });
}

function serverView() {
  return html`<div class="splash">
    <div class="logo">${{ __html: LOGO }}</div>
    <p class="muted">Inserisci l'indirizzo del server di famiglia (lo trovi nelle impostazioni o chiedilo a chi l'ha installato).</p>
    <form data-form="server" class="card stack">
      <div class="field"><label class="f" for="su">Indirizzo del server</label>
        <input id="su" class="input" name="url" type="url" required placeholder="https://mfadhd.esempio.it" value="${CONFIG.serverUrl}"></div>
      <button class="btn primary block big">Collega</button></form></div>`;
}

function profilesGrid(members, act = 'pick') {
  const roleName = (m) => (m.role === 'parent' ? 'Genitore' : m.role === 'helper' ? 'Guardiano' : 'Giocatore');
  return html`<div class="profiles">${members.map((m) => html`<button class="profile" data-act="${act}" data-id="${m.id}">
    <span class="avatar">${m.avatar}</span>${m.name}
    <span class="tiny muted">${roleName(m)}</span></button>`)}</div>`;
}

function pickerView() {
  const st = S.status;
  // L'indirizzo non si mostra: è già dentro l'app. Resta solo la possibilità di cambiarlo.
  const serverBtn = IS_NATIVE ? html`<button class="btn ghost sm" data-act="change-server">Cambia server</button>` : '';
  const aboutBtn = html`<button class="btn ghost sm" data-act="about">Informazioni e studi</button>`;
  if (googleAvailable()) {
    return html`<div class="splash">
      <div><div class="logo">${{ __html: LOGO }}</div><div class="muted">${st.family}</div></div>
      <button class="btn google block big" data-act="google-firebase">${{ __html: G_ICON }} Accedi con Google</button>
      <div class="small muted center">Primo accesso? Dopo Google scegli se sei genitore, figlio o fratello: un genitore ti accoglie in squadra.</div>
      <details class="pin-fallback"><summary>Entra con il PIN</summary>${profilesGrid(st.members)}</details>
      ${serverBtn}${aboutBtn}
    </div>`;
  }
  return html`<div class="splash">
    <div><div class="logo">${{ __html: LOGO }}</div><div class="muted">${st.family}</div></div>
    ${firebaseCfg() ? '' : googleBlock()}
    ${!firebaseCfg() && st.googleClientId ? html`<div class="small muted center">oppure scegli il profilo ed entra con il PIN</div>` : ''}
    <h2>Chi gioca?</h2>
    ${profilesGrid(st.members)}
    ${serverBtn}${aboutBtn}
  </div>`;
}

function joinView() {
  const j = S.join;
  const head = html`<div class="logo">${{ __html: LOGO }}</div>`;
  const pic = j.profile?.picture ? html`<img class="gphoto" src="${j.profile.picture}" alt="" referrerpolicy="no-referrer">` : '';
  if (j.mode === 'wait') {
    const who = ROLE_CARDS.find((c) => c.role === j.role);
    return html`<div class="splash center">${head}
      <div class="wait-dial">${{ __html: dialSvg(0.25, '', '') }}</div>
      <h1>Richiesta inviata</h1>
      <p class="muted">${j.name}, aspetta che un genitore ti accolga in squadra${who ? ` come ${who.title.toLowerCase()}` : ''}. Appena ti accetta entri da solo: puoi lasciare aperta questa schermata.</p>
      <button class="btn ghost" data-act="join-change">Cambia scelta</button>
      <button class="btn ghost sm" data-act="join-exit">Esci</button></div>`;
  }
  if (j.mode === 'link') {
    return html`<div class="splash">${head}
      <button class="btn ghost sm" data-act="join-back">← Indietro</button>
      <h1>Qual è il tuo profilo?</h1>
      <p class="muted">Per collegarlo al tuo account Google ti chiediamo il suo PIN (o la password) una volta sola.</p>
      ${j.profiles.length ? profilesGrid(j.profiles, 'join-link-pick') : html`<div class="card small muted">Tutti i profili hanno già un account Google collegato.</div>`}</div>`;
  }
  if (j.mode === 'linkpin') {
    const m = j.profiles.find((x) => x.id === j.linkFor);
    const top = html`<button class="btn ghost sm" data-act="join-back">← Indietro</button>
      <div class="center"><div class="avatar lg">${m?.avatar || '🙂'}</div>
      <h1 class="who">Sei ${m?.name}?</h1><p class="muted small">Inserisci il ${m?.role === 'parent' ? 'la password' : 'PIN'} di questo profilo.</p></div>`;
    if (m?.role === 'parent') {
      return html`<div class="splash">${top}<form data-form="joinlink" class="stack">
        <input class="input" type="password" name="pin" required autocomplete="current-password" placeholder="Password" aria-label="Password">
        <button class="btn primary block big">Collega</button></form></div>`;
    }
    return html`<div class="splash">${top}
      <div class="pin-dots" aria-label="PIN">${Array.from({ length: Math.max(4, S.pin.length) }, (_, i) => html`<i class="${i < S.pin.length ? 'on' : ''}"></i>`)}</div>
      <div class="pinpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => html`<button data-act="jpinkey" data-k="${k}">${k}</button>`)}
        <button data-act="jpinkey" data-k="del" aria-label="Cancella">⌫</button><button data-act="jpinkey" data-k="0">0</button>
        <button data-act="jpin-ok" aria-label="Collega" class="ok">▶</button></div></div>`;
  }
  const sel = ROLE_CARDS.find((c) => c.role === j.role);
  const avatarDef = sel?.avatar || '🦊';
  return html`<div class="splash">${head}
    <div class="center">${pic}<h1>Ciao ${firstName(j.profile?.name) || ''}!</h1>
      <p class="muted">Primo accesso alla squadra <b>${S.status.family}</b>. Chi sei?</p></div>
    ${j.declined ? html`<div class="card warn small">Un genitore non ha confermato la richiesta. Controlla la scelta o parlane con lui.</div>` : ''}
    <div class="roles" role="radiogroup" aria-label="Chi sei">${ROLE_CARDS.map((c) => html`<button class="role-card ${j.role === c.role ? 'on' : ''}" role="radio" aria-checked="${j.role === c.role}" data-act="join-role" data-role="${c.role}">
      <span class="role-ic">${c.icon}</span><span><b>${c.title}</b><span class="small muted">${c.text}</span></span></button>`)}</div>
    ${sel ? html`<form data-form="join" class="card stack">
      <div class="field"><label class="f" for="jn">Come ti chiamano in famiglia?</label><input id="jn" class="input" name="name" required maxlength="30" value="${j.name || ''}"></div>
      <div class="field"><label class="f">Il tuo avatar</label><div class="emoji-grid">${AVATARS.map((e) => html`<button type="button" class="${e === avatarDef ? 'on' : ''}" data-act="pick-emoji" data-v="${e}">${e}</button>`)}</div>
        <input type="hidden" name="avatar" value="${avatarDef}"></div>
      <button class="btn primary block big">Chiedi di entrare</button></form>` : ''}
    <button class="btn ghost" data-act="join-has-profile">Ho già un profilo in famiglia (creato con il PIN)</button>
    <button class="btn ghost sm" data-act="join-exit">Esci</button>
  </div>`;
}

function pinView() {
  const m = S.status.members.find((x) => x.id === S.pickFor);
  if (!m) { S.screen = 'picker'; return pickerView(); }
  const head = html`<button class="btn ghost sm" data-act="back">← Indietro</button>
    <div class="center"><div class="avatar lg">${m.avatar}</div>
    <h1 class="who">${m.role === 'parent' ? `Ciao ${m.name}` : `Pronto, ${m.name}?`}</h1></div>`;
  if (m.role === 'parent') {
    return html`<div class="splash">${head}<form data-form="login" class="stack">
      <input class="input" type="password" name="pin" required autocomplete="current-password" placeholder="Password" aria-label="Password">
      <button class="btn primary block big">Entra</button></form></div>`;
  }
  return html`<div class="splash">${head}
    <div class="pin-dots" aria-label="PIN">${Array.from({ length: Math.max(4, S.pin.length) }, (_, i) => html`<i class="${i < S.pin.length ? 'on' : ''}"></i>`)}</div>
    <div class="pinpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => html`<button data-act="pinkey" data-k="${k}">${k}</button>`)}
      <button data-act="pinkey" data-k="del" aria-label="Cancella">⌫</button><button data-act="pinkey" data-k="0">0</button>
      <button data-act="pin-ok" aria-label="Entra" class="ok">▶</button></div></div>`;
}

// ---------- Render ----------
// Icone delle linguette: tratti a penna, come il resto del diario.
const TAB_ICONS = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
  team: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M15 14.5c3 0 5.5 2 5.5 5.5"/>',
  rewards: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6-1 6-1.5S14 5 12 9"/>',
  calm: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19c3-4 6-7 10-9"/>',
  board: '<rect x="5" y="4" width="14" height="17" rx="1"/><path d="M9 4V3h6v1M8 10h8M8 14h8M8 18h5"/>',
  quests: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  stats: '<path d="M4 4v16h16"/><path d="M7 15l4-4 3 3 5-6"/>',
  family: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
};
const tabIcon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICONS[id] || '<circle cx="12" cy="12" r="8"/>'}</svg>`;

function tabbar(tabs) {
  const d = S.data;
  const badge = (id) => {
    if (id === 'board' && d.parent) return d.toValidate.length + d.parent.help.length + d.parent.redemptions.length + d.parent.proposals.length;
    if (id === 'home') return d.toValidate.length + (d.praises.length ? 1 : 0);
    return 0;
  };
  return html`<nav class="tabbar" aria-label="Sezioni">${tabs.map((t) => {
    const n = badge(t.id);
    return html`<button class="tab ${S.tab === t.id ? 'on' : ''}" data-act="tab" data-tab="${t.id}" aria-current="${S.tab === t.id ? 'page' : 'false'}">
      <span class="ti">${{ __html: tabIcon(t.id) }}</span><span class="tl2">${t.label}</span>${n ? html`<span class="dot">${n}</span>` : ''}</button>`;
  })}</nav>`;
}

function render() {
  let out;
  if (S.screen === 'loading') out = html`<div class="splash center"><div class="logo">${{ __html: LOGO }}</div><div class="muted">Carico…</div></div>`;
  else if (S.screen === 'server') out = serverView();
  else if (S.screen === 'setup') out = setupView();
  else if (S.screen === 'picker') out = pickerView();
  else if (S.screen === 'pin') out = pinView();
  else if (S.screen === 'join') out = joinView();
  else {
    const parent = S.data.me.role === 'parent';
    out = html`${parent ? renderParent(S) : renderChild(S)}${tabbar(parent ? PARENT_TABS : CHILD_TABS)}`;
  }
  root.innerHTML = out.__html;
  hydratePhotos(root);
  if (S.screen === 'picker' && !firebaseCfg()) mountGoogleButton();
  if (S.screen === 'main' && S.tab === 'stats' && S.stats) drawCharts(root, S.stats);
}

async function loadTab(tab) {
  if (S.data?.me.role !== 'parent') return;
  if (tab === 'quests') {
    const r = await api.quests();
    S.quests = r.quests; S.templates = r.templates;
    render();
  } else if (tab === 'family') {
    S.settings = await api.settings();
    render();
  } else if (tab === 'stats') {
    S.stats = await api.stats(14);
    render();
  }
}

// ---------- Aggiornamento periodico e notifiche in-app ----------
async function refresh({ quiet = false } = {}) {
  if (S.screen !== 'main') return;
  let data;
  try { data = await api.state(); } catch (err) {
    if (err.status === 401) { S.screen = 'picker'; await loadStatus(); render(); }
    return;
  }
  S.data = data;
  if (data.theme && data.theme !== document.documentElement.dataset.theme) applyTheme(data.theme);
  await checkInbox();
  if (S.tab === 'stats' && S.data.me.role === 'parent') { try { S.stats = await api.stats(14); } catch { /* */ } }
  const editing = modalOpen() || S.breathing || (quiet && document.activeElement && root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
  if (!editing) render();
}

async function checkInbox() {
  if (S.lastInbox === null) { S.lastInbox = S.data.inboxLast; return; }
  if (S.data.inboxLast <= S.lastInbox) return;
  const { items } = await api.inbox(S.lastInbox);
  S.lastInbox = S.data.inboxLast;
  for (const n of items) {
    if (n.kind === 'validated') celebrate({ icon: '🎉', xp: n.title.replace('🎉 ', ''), title: 'Missione convalidata!', text: n.body });
    else if (n.kind === 'levelup') celebrate({ icon: '🆙', title: n.title, text: n.body, levelUp: true });
    else if (n.kind === 'monster') celebrate({ icon: '🌈', title: n.title, text: n.body, levelUp: true });
    else if (n.kind === 'spell') celebrate({ icon: '✨', title: 'Adesto, Custos!', xp: n.title, text: n.body });
    else if (n.kind === 'guardian_thanks') celebrate({ icon: '🛡️', title: n.title, text: n.body });
    else { toast(n.title, n.body); if (['nudge', 'validate', 'help', 'praise', 'summon'].includes(n.kind)) sound.chime(); }
  }
}

setInterval(() => { if (document.visibilityState === 'visible') refresh({ quiet: true }); }, 15_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh({ quiet: true }); });

// ---------- Web Push ----------
function urlB64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(S.data.vapidPublicKey) });
  await api.pushSubscribe(sub.toJSON());
}

// Notifiche dell'app Android (Firebase Cloud Messaging).
async function registerNativePush(ask) {
  const n = native();
  if (!n || !BUILD.fcm || !S.status?.fcm) return false;
  if (!ask && (await n.pushStatus()) !== 'granted') return false;
  const ok = await n.registerPush(
    (token) => api.fcmRegister(token).catch(() => {}),
    () => { S.tab = S.data?.me.role === 'parent' ? 'board' : 'home'; refresh(); },
    () => refresh(),
  );
  if (ok) { S.pushOk = true; store.set('localStorage', 'dq_push', '1'); }
  return ok;
}

async function enablePush() {
  if (IS_NATIVE) {
    if (!BUILD.fcm || !S.status?.fcm) {
      const why = !BUILD.fcm
        ? 'Questa versione dell\'app non le contiene ancora: arrivano con la prossima, dopo la configurazione su Firebase (app Android).'
        : 'Il server non ha ancora la chiave Firebase per inviarle (segreto FCM_SERVICE_ACCOUNT_JSON).';
      toast('Notifiche non ancora attive', why, { error: true });
      return;
    }
    const ok = await registerNativePush(true);
    toast(ok ? 'Notifiche attive 🔔' : 'Notifiche non autorizzate', ok ? 'I promemoria arrivano anche ad app chiusa.' : 'Puoi attivarle dalle impostazioni di Android.', { error: !ok });
    render();
    return;
  }
  if (IS_DEMO) { toast('Nella demo le notifiche sono simulate', 'Nell\'app vera arrivano sul telefono e su Alexa.'); return; }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast('Notifiche non supportate qui', 'Su iPhone aggiungi l\'app alla schermata Home e aprila da lì.', { error: true });
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('Notifiche non autorizzate', 'Puoi riattivarle dalle impostazioni del browser.', { error: true }); return; }
  await subscribe();
  await api.pushTest();
  S.pushOk = true;
  store.set('localStorage', 'dq_push', '1');
  render();
}

// Se il dispositivo ha già il permesso, lega l'iscrizione al profilo attuale.
async function rebindPush() {
  if (IS_DEMO || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
  if (Notification.permission !== 'granted') return;
  try { await subscribe(); S.pushOk = true; store.set('localStorage', 'dq_push', '1'); } catch { /* riproveremo */ }
}

// Azioni arrivate dal service worker (tocco su una notifica).
if (!IS_DEMO) {
  try { navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'refresh') refresh(); }); } catch { /* */ }
}

// ---------- Avvio ----------
async function loadStatus() { S.status = await api.status(); }

let actionsReady = false;
// ---------- Aggiornamenti dell'app Android ----------
// Come in Angerona: l'app guarda l'ultima release su GitHub e, se è più nuova di quella
// installata, propone di scaricarla. Il numero di build (versionCode) è il numero della release.
const RELEASES_URL = 'https://api.github.com/repos/emylsRM/my-fucking-adhd/releases/latest';
const UPDATE_EVERY = 6 * 3600_000;

async function checkUpdate(manual = false) {
  const n = native();
  if (!n?.appInfo) {
    if (manual) toast('Sei già aggiornato', 'Nel browser l\'app si aggiorna da sola.');
    return;
  }
  if (!manual && Date.now() - Number(store.get('localStorage', 'mfa_upd_t') || 0) < UPDATE_EVERY) return;
  store.set('localStorage', 'mfa_upd_t', String(Date.now()));
  let info;
  let rel;
  try {
    info = await n.appInfo();
    S.appVersion = info.version;
    const res = await fetch(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', credentials: 'omit' });
    if (!res.ok) throw new Error(String(res.status));
    rel = await res.json();
  } catch {
    if (manual) toast('GitHub non raggiungibile', 'Controlla la connessione e riprova.', { error: true });
    return;
  }
  const build = Number(String(rel.tag_name || '').split('.').pop()) || 0;
  // Solo file pubblicati nel repository, scaricati da github.com.
  const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name || '') && /^https:\/\/github\.com\//.test(a.browser_download_url || ''));
  if (!build || !apk || build <= info.build) {
    if (manual) toast('Hai già l\'ultima versione', `Versione ${info.version}`);
    return;
  }
  if (!manual && store.get('localStorage', 'mfa_upd_skip') === String(build)) return;
  const line = String(rel.body || '').split('\n').find((l) => l.startsWith('Novità:'));
  S.update = { build, url: apk.browser_download_url };
  openModal('Aggiornamento disponibile', html`<div class="stack">
    <p>È pronta la versione <b>${String(rel.tag_name).replace(/^v/, '')}</b> (hai la ${info.version}).</p>
    ${line ? html`<div class="bubble small">${line}</div>` : ''}
    <p class="small muted">Si scarica da GitHub: quando il download è finito, toccalo per installarlo sopra a quella che hai.</p>
    <div class="btn-row"><button class="btn primary" data-act="update-now">Aggiorna</button>
    <button class="btn ghost" data-act="update-later">Più tardi</button></div></div>`);
}
on('update-check', () => checkUpdate(true));
on('update-now', async () => {
  closeModal();
  await native().openExternal(S.update.url);
});
on('update-later', () => {
  store.set('localStorage', 'mfa_upd_skip', String(S.update?.build || ''));
  closeModal();
});

async function boot() {
  if (!actionsReady) { childActions(on, ctx); parentActions(on, ctx); actionsReady = true; }
  if (!IS_DEMO && !IS_NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (IS_NATIVE) {
    native()?.appInfo?.().then((i) => { S.appVersion = i.version; }).catch(() => {});
    setTimeout(() => checkUpdate(false).catch(() => {}), 2500);
  }
  if (IS_NATIVE && !CONFIG.serverUrl) { S.screen = 'server'; render(); return; }
  render();
  try {
    await loadStatus();
    if (S.status.needsSetup) { S.screen = 'setup'; render(); return; }
    await enterApp();
  } catch (err) {
    if (err.status === 401) { S.screen = 'picker'; render(); return; }
    root.innerHTML = html`<div class="splash center"><div class="logo">${{ __html: LOGO }}</div><p>Non riesco a contattare il server.</p>
      <button class="btn primary" data-act="reload">Riprova</button>
      ${IS_NATIVE ? html`<button class="btn ghost" data-act="change-server">Cambia indirizzo del server</button>` : ''}</div>`.__html;
  }
}

if (IS_DEMO) import('./demo-bar.js').then((m) => m.mountDemoBar(ctx, { enterApp, loadStatus }));
boot();
