// Fuso orario: va impostato prima di qualsiasi calcolo di data.
process.env.TZ = process.env.TZ || 'Europe/Rome';

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function atTime(key, hhmm) {
  const [h, min] = hhmm.split(':').map(Number);
  const d = parseDay(key);
  d.setHours(h, min, 0, 0);
  return d.getTime();
}

// Chiave della settimana = lunedì della settimana (YYYY-MM-DD).
export function weekKey(key = dayKey()) {
  const d = parseDay(key);
  const dow = (d.getDay() + 6) % 7; // 0 = lunedì
  d.setDate(d.getDate() - dow);
  return dayKey(d);
}

export function weekDays(monday) {
  const d = parseDay(monday);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return dayKey(x);
  });
}

export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function minutesOf(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function inQuietHours(now, start, end) {
  if (!start || !end || start === end) return false;
  const d = new Date(now);
  const cur = d.getHours() * 60 + d.getMinutes();
  const s = minutesOf(start);
  const e = minutesOf(end);
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

export function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
