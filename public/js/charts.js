// Grafici in SVG disegnati alla dimensione reale del contenitore, con tooltip.
// Colori del diario: autonomia = inchiostro pieno, interventi = evidenziatore con
// contorno a penna. Si distinguono per luminosità, non solo per tinta.
import { esc } from './ui.js';

// Colori del tema attivo (variabili CSS): funzionano anche negli attributi SVG.
export const C_AUTONOMY = 'var(--ink)';
export const C_INTERVENTION = 'var(--hl)';
export const C_MONSTER = 'var(--ink)';
const INK = 'var(--ink)';

const DOW = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const dayLabel = (d) => { const x = new Date(`${d}T12:00:00`); return `${DOW[x.getDay()]} ${x.getDate()}`; };
const niceMax = (v) => { if (v <= 4) return 4; const s = [5, 10, 20, 25, 50, 100]; for (const n of s) if (v <= n) return n; return Math.ceil(v / 100) * 100; };

function colPath(x, yTop, w, y0) {
  const h = y0 - yTop;
  if (h <= 0) return '';
  const r = Math.min(4, h, w / 2);
  return `M${x},${y0}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + w - r}Q${x + w},${yTop} ${x + w},${yTop + r}V${y0}Z`;
}

function tip(el, html, x) {
  let t = el.querySelector('.chart-tip');
  if (!t) { t = document.createElement('div'); t.className = 'chart-tip'; el.append(t); }
  t.innerHTML = html;
  t.style.display = 'block';
  const w = t.offsetWidth;
  t.style.left = `${Math.max(0, Math.min(el.clientWidth - w, x - w / 2))}px`;
}
const hideTip = (el) => { const t = el.querySelector('.chart-tip'); if (t) t.style.display = 'none'; };

// Colonne affiancate per giorno: missioni in autonomia vs interventi.
function drawColumns(el, series) {
  const W = el.clientWidth;
  const H = el.clientHeight;
  const P = { l: 26, r: 6, t: 12, b: 26 };
  const n = series.length;
  const max = niceMax(Math.max(1, ...series.map((d) => Math.max(d.autonomy, d.interventions))));
  const band = (W - P.l - P.r) / n;
  const cw = Math.max(3, Math.min(12, (band - 8) / 2));
  const y = (v) => P.t + (H - P.t - P.b) * (1 - v / max);
  const y0 = y(0);
  const every = Math.ceil(34 / band);
  let svg = '';
  for (const v of [0, max / 2, max]) {
    svg += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`
      + `<text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" class="tick">${v}</text>`;
  }
  series.forEach((d, i) => {
    const cx = P.l + band * i + band / 2;
    svg += `<path d="${colPath(cx - cw - 1, y(d.autonomy), cw, y0)}" fill="${C_AUTONOMY}"/>`;
    svg += `<path d="${colPath(cx + 1, y(d.interventions), cw, y0)}" fill="${C_INTERVENTION}" stroke="${INK}" stroke-width="1.5"/>`;
    if ((n - 1 - i) % every === 0) svg += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="tick">${esc(dayLabel(d.day))}</text>`;
    svg += `<rect class="hit" data-i="${i}" x="${P.l + band * i}" y="${P.t}" width="${band}" height="${H - P.t - P.b}" fill="transparent"/>`;
  });
  el.querySelector('svg').innerHTML = svg;
  el.querySelector('svg').onpointermove = (e) => {
    const i = Number(e.target.dataset?.i);
    if (Number.isNaN(i)) return hideTip(el);
    const d = series[i];
    return tip(el, `<b>${esc(dayLabel(d.day))}</b><br><i style="background:${C_AUTONOMY}"></i>${d.autonomy} in autonomia`
      + `${d.helped ? ` · ${d.helped} con aiuto` : ''}<br><i style="background:${C_INTERVENTION}"></i>${d.interventions} ${d.interventions === 1 ? 'intervento' : 'interventi'}`,
    P.l + band * i + band / 2);
  };
  el.querySelector('svg').onpointerleave = () => hideTip(el);
}

// Linea: forza del mostro a fine giornata (0–150).
function drawLine(el, series, max = 150) {
  const W = el.clientWidth;
  const H = el.clientHeight;
  const P = { l: 30, r: 34, t: 12, b: 26 };
  const n = series.length;
  const x = (i) => P.l + (W - P.l - P.r) * (n === 1 ? 0.5 : i / (n - 1));
  const y = (v) => P.t + (H - P.t - P.b) * (1 - v / max);
  let svg = '';
  for (const v of [0, 50, 100, 150]) {
    svg += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`
      + `<text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" class="tick">${v}</text>`;
  }
  const pts = series.map((d, i) => `${x(i).toFixed(1)},${y(d.sp).toFixed(1)}`);
  svg += `<path d="M${pts.join('L')}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="${C_INTERVENTION}" opacity=".45"/>`;
  svg += `<path d="M${pts.join('L')}" fill="none" stroke="${C_MONSTER}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const last = series[n - 1];
  svg += `<circle cx="${x(n - 1)}" cy="${y(last.sp)}" r="4.5" fill="${C_INTERVENTION}" stroke="${INK}" stroke-width="2"/>`;
  svg += `<text x="${x(n - 1) + 8}" y="${y(last.sp) + 4}" class="val">${last.sp}</text>`;
  const every = Math.ceil(34 / ((W - P.l - P.r) / Math.max(1, n - 1)));
  series.forEach((d, i) => {
    if ((n - 1 - i) % every === 0) svg += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="tick">${esc(dayLabel(d.day))}</text>`;
  });
  svg += '<line class="cross" x1="0" x2="0" y1="0" y2="0"/>';
  svg += `<rect class="hit-all" x="${P.l}" y="${P.t}" width="${W - P.l - P.r}" height="${H - P.t - P.b}" fill="transparent"/>`;
  const s = el.querySelector('svg');
  s.innerHTML = svg;
  s.onpointermove = (e) => {
    const r = s.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - P.l) / (W - P.l - P.r)) * (n - 1))));
    const c = s.querySelector('.cross');
    c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('y1', P.t); c.setAttribute('y2', H - P.b);
    tip(el, `<b>${esc(dayLabel(series[i].day))}</b><br>Forza del mostro: ${series[i].sp}`, x(i));
  };
  s.onpointerleave = () => { hideTip(el); const c = s.querySelector('.cross'); c.setAttribute('y2', 0); c.setAttribute('y1', 0); };
}

const drawers = { columns: drawColumns, line: drawLine };
const observers = new WeakMap();

// Disegna ogni .fig[data-chart] presente; ridisegna quando cambia larghezza.
export function drawCharts(root, data) {
  root.querySelectorAll('.fig[data-chart]').forEach((el) => {
    const kind = el.dataset.chart;
    const series = data[el.dataset.series];
    if (!series?.length || !drawers[kind]) return;
    if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', '<svg role="img"></svg>');
    // Contenitore non ancora visibile (larghezza 0): si disegna al primo resize.
    const draw = () => { if (el.clientWidth > 80 && el.clientHeight > 80) drawers[kind](el, series); };
    draw();
    if (!observers.has(el)) { const ro = new ResizeObserver(draw); ro.observe(el); observers.set(el, ro); }
  });
}

// Mini linea per il ragazzo (senza assi): come è cambiato il mostro in 7 giorni.
export function sparkline(values, max = 150) {
  const W = 120, H = 34;
  const n = values.length;
  const x = (i) => 4 + (W - 8) * (i / Math.max(1, n - 1));
  const y = (v) => 4 + (H - 8) * (1 - v / max);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L');
  return `<svg viewBox="0 0 ${W} ${H}" class="spark-line" aria-hidden="true">
    <path d="M${pts}" fill="none" stroke="${C_MONSTER}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(n - 1)}" cy="${y(values[n - 1])}" r="4" fill="${C_INTERVENTION}" stroke="${INK}" stroke-width="2"/></svg>`;
}
