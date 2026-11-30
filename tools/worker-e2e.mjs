// Test completo del server Cloudflare in locale (runtime workerd).
// 1) npx wrangler dev --port 8788 --var SETUP_TOKEN:TEST-SETUP-CODE-1234   (stato pulito: rm -rf .wrangler/state)
// 2) node tools/worker-e2e.mjs            → configurazione, sveglia, foto, convalida, blocco
// 3) riavvia wrangler e: node tools/worker-e2e.mjs restart   → i dati restano
const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const jar = {};
const H = (who) => ({ 'Content-Type': 'application/json', 'X-DQ': '1', ...(jar[who] ? { Cookie: jar[who] } : {}) });
async function call(who, method, path, body) {
  const r = await fetch(BASE + path, { method, headers: H(who), body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0];
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.arrayBuffer();
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(data)}`);
  return { data, r };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('  ✔', m); };
const mode = process.argv[2] || 'full';

if (mode === 'full') {
  const home = await fetch(BASE + '/');
  ok(home.ok && (await home.text()).includes('<html'), 'pagina web servita dagli asset');
  ok((home.headers.get('content-security-policy') || '').includes("default-src 'self'"), 'CSP sugli asset');
  const deep = await fetch(BASE + '/qualcosa/di/inesistente');
  ok(deep.ok && (await deep.text()).includes('<html'), 'pagina unica: percorsi sconosciuti → index.html');
  const sh = await fetch(BASE + '/shared/game.js'); ok(sh.ok, 'cartella /shared servita');
  let { data: st } = await call('p', 'GET', '/api/status');
  ok(st.needsSetup === true, 'primo avvio: serve la configurazione');
  let bad = await fetch(BASE + '/api/setup', { method: 'POST', headers: H('x'), body: JSON.stringify({ token: 'nope' }) });
  ok(bad.status === 403, 'codice sbagliato rifiutato');
  if (process.env.SKIP_SETUP) { await call('p', 'POST', '/api/login', { member_id: 1, pin: 'segreta1' }); } else
  await call('p', 'POST', '/api/setup', { token: 'test-setup-code-1234', family_name: 'Famiglia Test', parent: { name: 'Papà', pin: 'segreta1' }, child: { name: 'Leo', pin: '1234' }, seed: true });
  ({ data: st } = await call('p', 'GET', '/api/status'));
  ok(st.needsSetup === false && st.members.length === 2, 'famiglia creata (setup con codice minuscolo/maiuscolo)');
  const kid = st.members.find((m) => m.role === 'child');
  const { data: s1 } = await call('p', 'GET', '/api/state');
  ok(s1.me.name === 'Papà' && Array.isArray(s1.parent.todayAll), 'stato del genitore');
  // Missione che parte adesso (ora di Roma): la sveglia dei 30 s deve attivarla.
  // Fra 1 minuto (le missioni create dopo il loro orario partono dal giorno dopo).
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + 60_000));
  const all = [0, 1, 2, 3, 4, 5, 6];
  const { data: q } = await call('p', 'POST', '/api/quests', { title: 'Test sveglia', icon: '⏰', steps: ['uno'], time: now, days: all, assignee_id: kid.id, duration_min: 5, xp: 20, repeat_min: 5, max_nudges: 6, alexa: false, active: true });
  ok(q.id > 0, `missione creata per le ${now} (ora di Roma)`);
  await call('k', 'POST', '/api/login', { member_id: kid.id, pin: '1234' });
  // Solo /api/inbox (che non aggiorna lo stato): il promemoria deve arrivare grazie alla sveglia.
  let nudge = null;
  for (let i = 0; i < 40 && !nudge; i++) {
    await sleep(5000);
    const { data: inbox } = await call('k', 'GET', '/api/inbox?after=0');
    nudge = inbox.items.find((n) => n.kind === 'nudge');
  }
  ok(nudge, 'la sveglia del Durable Object ha attivato la missione e mandato il promemoria');
  const { data: ks } = await call('k', 'GET', '/api/state');
  const active = ks.runs.find((r) => r.quest_id === q.id && r.status === 'active');
  ok(active && active.nudges >= 1, 'missione attiva con il primo promemoria registrato');
  // Foto
  const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64');
  const { data: ph } = await call('k', 'POST', `/api/runs/${active.id}/photo`, { data: png });
  const { data: blob, r: pr } = await call('p', 'GET', `/api/photos/${ph.photo}`);
  ok(pr.headers.get('content-type') === 'image/png' && new Uint8Array(blob)[0] === 0x89, 'foto salvata e riletta dal database');
  await call('k', 'POST', `/api/runs/${active.id}/claim`, {});
  const { data: v } = await call('p', 'POST', `/api/runs/${active.id}/validate`, { praise: 'Bravo' });
  ok(v.reward?.xp > 0, 'dichiarata e convalidata: XP assegnati');
  for (let i = 0; i < 6; i++) await fetch(BASE + '/api/login', { method: 'POST', headers: H('z'), body: JSON.stringify({ member_id: kid.id, pin: '0000' }) });
  const locked = await fetch(BASE + '/api/login', { method: 'POST', headers: H('z'), body: JSON.stringify({ member_id: kid.id, pin: '1234' }) });
  ok(locked.status === 429, 'blocco dopo troppi tentativi');
  console.log('OK full');
} else {
  // Dopo il riavvio di wrangler: i dati restano, la sveglia riparte.
  const { data: st } = await call('p', 'GET', '/api/status');
  ok(st.needsSetup === false && st.family === 'Famiglia Test', 'dati conservati dopo il riavvio');
  console.log('OK restart');
}
