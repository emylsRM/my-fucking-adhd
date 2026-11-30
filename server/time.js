// Date e orari nel fuso della famiglia (FAMILY_TZ o TZ, default Europe/Rome).
// Tutto passa da Intl e non dall'ora locale del processo: così funziona uguale
// su un server di casa e su Cloudflare, dove l'ora locale è sempre UTC.
process.env.TZ = process.env.TZ || 'Europe/Rome';

const pad = (n) => String(n).padStart(2, '0');
let fmt = null;
let fmtZone = null;

function formatter() {
  const zone = process.env.FAMILY_TZ || process.env.TZ || 'Europe/Rome';
  if (!fmt || fmtZone !== zone) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    fmtZone = zone;
  }
  return fmt;
}

// Componenti dell'orologio "da muro" nel fuso della famiglia.
export function zoned(ms = Date.now()) {
  const p = {};
  for (const { type, value } of formatter().formatToParts(new Date(ms))) p[type] = value;
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), mi: Number(p.minute), s: Number(p.second) };
}

const toMs = (d) => (d instanceof Date ? d.getTime() : typeof d === 'number' ? d : Date.now());

export function dayKey(d = Date.now()) {
  const z = zoned(toMs(d));
  return `${z.y}-${pad(z.m)}-${pad(z.d)}`;
}

const splitKey = (key) => key.split('-').map(Number);

// Giorno della settimana di una data YYYY-MM-DD (0 = domenica, come Date.getDay).
export function dayOfWeek(key = dayKey()) {
  const [y, m, d] = splitKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// Istante (ms) in cui l'orologio della famiglia segna quel giorno e quell'ora.
export function atTime(key, hhmm) {
  const [y, m, d] = splitKey(key);
  const [h, min] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, min);
  let guess = wall;
  // Due passaggi bastano anche nei giorni del cambio d'ora.
  for (let i = 0; i < 2; i++) {
    const z = zoned(guess);
    const shown = Date.UTC(z.y, z.m - 1, z.d, z.h, z.mi);
    guess += wall - shown;
  }
  return guess;
}

export function addDays(key, n) {
  const [y, m, d] = splitKey(key);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}

// Chiave della settimana = lunedì della settimana (YYYY-MM-DD).
export function weekKey(key = dayKey()) {
  const dow = (dayOfWeek(key) + 6) % 7; // 0 = lunedì
  return addDays(key, -dow);
}

export function weekDays(monday) {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function minutesOf(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function inQuietHours(now, start, end) {
  if (!start || !end || start === end) return false;
  const z = zoned(now);
  const cur = z.h * 60 + z.mi;
  const s = minutesOf(start);
  const e = minutesOf(end);
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

export function monthKey(d = Date.now()) {
  const z = zoned(toMs(d));
  return `${z.y}-${pad(z.m)}`;
}
