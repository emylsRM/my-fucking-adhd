// Piccoli strumenti di interfaccia: template sicuri, toast, modali, festa.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// Template con escape automatico. Usa raw() per HTML già sicuro.
export const raw = (s) => ({ __html: String(s) });
const part = (v) => {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(part).join('');
  if (typeof v === 'object' && '__html' in v) return v.__html;
  return esc(v);
};
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => { out += s + (i < vals.length ? part(vals[i]) : ''); });
  return raw(out);
}

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export function fmtTime(ms) {
  return new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}

export function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'adesso';
  if (m < 60) return `${m} min fa`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h fa` : new Date(ms).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

export const DAYS_SHORT = ['D', 'L', 'M', 'M', 'G', 'V', 'S'];
export const DAYS_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function daysLabel(days) {
  const s = [...days].sort().join(',');
  if (s === '0,1,2,3,4,5,6') return 'Tutti i giorni';
  if (s === '1,2,3,4,5') return 'Lun–Ven';
  if (s === '0,1,2,3,4') return 'Dom–Gio (sere di scuola)';
  if (s === '0,6') return 'Weekend';
  const names = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  return DAYS_ORDER.filter((d) => days.includes(d)).map((d) => names[d]).join(' ');
}

// ---------- Toast ----------
export function toast(title, body = '', { error = false, ms = 4200 } = {}) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.append(box); }
  const t = document.createElement('div');
  t.className = `toast${error ? ' err' : ''}`;
  t.setAttribute('role', 'status');
  t.innerHTML = html`<b>${title}</b>${body ? html`<span class="small muted">${body}</span>` : ''}`.__html;
  box.append(t);
  setTimeout(() => t.remove(), ms);
}

// ---------- Modale ----------
let modalClose = null;
export function openModal(title, content, { onClose } = {}) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = html`<div class="modal" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="modal-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Chiudi">✕</button></div>
    <div class="modal-body">${content}</div></div>`.__html;
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('[data-close]')) closeModal();
  });
  document.body.append(back);
  modalClose = () => { back.remove(); onClose?.(); };
  const first = back.querySelector('input, select, textarea');
  if (first && matchMedia('(pointer:fine)').matches) first.focus();
  return back;
}
export function closeModal() { if (modalClose) { const c = modalClose; modalClose = null; c(); } }
export const modalOpen = () => !!modalClose;

// ---------- Suoni (WebAudio, nessun file esterno) ----------
let ctx;
function tone(freq, start, dur, type = 'sine', gain = 0.12) {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.05);
}
export const sound = {
  chime() { try { tone(880, 0, 0.35); tone(1320, 0.12, 0.45); } catch { /* audio non disponibile */ } },
  success() { try { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, 'triangle')); } catch { /* */ } },
  levelUp() { try { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.35, 'square', 0.06)); } catch { /* */ } },
  tick() { try { tone(660, 0, 0.08, 'triangle', 0.05); } catch { /* */ } },
};

// ---------- Festa ----------
export function confetti(n = 60) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Pezzetti di carta: evidenziatore, inchiostro e foglio bianco.
  const colors = ['var(--hl)', 'var(--ink)', 'var(--hl)', 'var(--sheet)'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    if (colors[i % colors.length] !== 'var(--ink)') c.style.outline = '1.5px solid var(--ink)';
    c.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
    c.style.animationDelay = `${Math.random() * 0.4}s`;
    document.body.append(c);
    setTimeout(() => c.remove(), 4000);
  }
}

// Le feste arrivano una alla volta (convalida, poi eventuale level up...).
const queue = [];
export function celebrate(opts) {
  queue.push(opts);
  if (queue.length === 1) showNext();
}

function showNext() {
  const { icon = '🎉', title, xp, text, levelUp = false } = queue[0];
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.innerHTML = html`<div class="box">
      <div class="big">${icon}</div>
      ${xp ? html`<div class="xp">${xp}</div>` : ''}
      <h1 style="margin-top:.4rem">${title}</h1>
      ${text ? html`<p class="muted">${text}</p>` : ''}
      <button class="btn primary block" style="margin-top:1rem">${levelUp ? 'Avanti, eroe! 🚀' : 'Grande! 🙌'}</button>
    </div>`.__html;
  el.addEventListener('click', (e) => {
    if (e.target !== el && !e.target.closest('button')) return;
    el.remove();
    queue.shift();
    if (queue.length) setTimeout(showNext, 250);
  });
  document.body.append(el);
  confetti(levelUp ? 120 : 70);
  (levelUp ? sound.levelUp : sound.success)();
}

export const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '🐲', '🦖', '🤖', '👾', '🦉', '🐺', '🐻', '🐨', '🐧'];
export const QUEST_ICONS = ['🎒', '☀️', '📚', '🚿', '📵', '🦷', '🛏️', '🧹', '🍽️', '🐶', '🎹', '⚽', '💊', '🧺', '🥪', '📝', '🧠', '💧', '🏃', '🎯', '🤝', '💬', '🌱', '⭐'];
export const REWARD_ICONS = ['🎮', '🍕', '🎬', '🛌', '🧹', '🍦', '🎟️', '📱', '🏀', '🎧', '🛹', '🎁'];
