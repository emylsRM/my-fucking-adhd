// Client delle API del server. Nel browser usa il cookie di sessione; nell'app
// Android usa un token Bearer salvato sul telefono.
import { CONFIG, IS_NATIVE } from './config.js';

async function call(method, url, body) {
  const headers = { 'Content-Type': 'application/json', 'X-DQ': '1' };
  if (IS_NATIVE) {
    headers['X-DQ-Client'] = 'native';
    if (CONFIG.token) headers.Authorization = `Bearer ${CONFIG.token}`;
  }
  let res;
  try {
    res = await fetch(`${CONFIG.serverUrl}/api${url}`, {
      method,
      headers,
      credentials: IS_NATIVE ? 'omit' : 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error('Server non raggiungibile: controlla la connessione'), { status: 0 });
  }
  let data = {};
  try { data = await res.json(); } catch { /* risposta vuota */ }
  if (!res.ok) {
    const err = new Error(data.error || `Errore ${res.status}`);
    err.status = res.status;
    throw err;
  }
  if (data.token) CONFIG.setToken(data.token);
  return data;
}

const get = (u) => call('GET', u);
const post = (u, b = {}) => call('POST', u, b);
const put = (u, b = {}) => call('PUT', u, b);
const del = (u) => call('DELETE', u);

export const api = {
  status: () => get('/status'),
  setup: (b) => post('/setup', b),
  login: (member_id, pin) => post('/login', { member_id, pin }),
  googleLogin: (credential) => post('/auth/google', { credential }),
  firebaseLogin: (idToken) => post('/auth/firebase', { idToken }),
  handoffRedeem: (code, verifier) => post('/auth/handoff/redeem', { code, verifier }),
  joinRequest: (idToken, role, name, avatar) => post('/join/request', { idToken, role, name, avatar }),
  joinStatus: (idToken) => post('/join/status', { idToken }),
  joinLink: (idToken, member_id, pin) => post('/join/link', { idToken, member_id, pin }),
  joinCancel: (idToken) => post('/join/cancel', { idToken }),
  approveJoin: (id, body = {}) => post(`/join-requests/${id}/approve`, body),
  declineJoin: (id) => post(`/join-requests/${id}/decline`),
  logout: () => post('/logout').finally(() => CONFIG.setToken(null)),
  state: () => get('/state'),

  claim: (id) => post(`/runs/${id}/claim`),
  step: (id, index, done) => post(`/runs/${id}/step`, { index, done }),
  snooze: (id) => post(`/runs/${id}/snooze`),
  help: (id, guardianId) => post(`/runs/${id}/help`, guardianId ? { guardian_id: guardianId } : {}),
  photo: (id, data) => post(`/runs/${id}/photo`, { data }),
  answerSummon: (id, answer) => post(`/summons/${id}/${answer}`),
  async photoBlob(name) {
    const headers = IS_NATIVE && CONFIG.token ? { Authorization: `Bearer ${CONFIG.token}`, 'X-DQ-Client': 'native' } : {};
    const res = await fetch(`${CONFIG.serverUrl}/api/photos/${encodeURIComponent(name)}`, { headers, credentials: IS_NATIVE ? 'omit' : 'same-origin' });
    if (!res.ok) throw new Error('Foto non disponibile');
    return res.blob();
  },
  validate: (id, praise) => post(`/runs/${id}/validate`, { praise }),
  reject: (id, note) => post(`/runs/${id}/reject`, { note }),
  resume: (id) => post(`/runs/${id}/resume`),
  excuse: (id) => post(`/runs/${id}/excuse`),
  intervene: (id) => post(`/runs/${id}/intervene`),
  stats: (days = 14) => get(`/stats?days=${days}`),

  quests: () => get('/quests'),
  saveQuest: (q) => (q.id ? put(`/quests/${q.id}`, q) : post('/quests', q)),
  deleteQuest: (id) => del(`/quests/${id}`),

  addReward: (r) => post('/rewards', r),
  updateReward: (id, r) => put(`/rewards/${id}`, r),
  redeem: (id) => post(`/rewards/${id}/redeem`),
  decideRedemption: (id, decision) => post(`/redemptions/${id}/${decision}`),

  praise: (to_id, text) => post('/praise', { to_id, text }),
  praisesSeen: () => post('/praises/seen'),
  mood: (mood) => post('/mood', { mood }),
  shareMood: (share) => put('/me/share-mood', { share }),
  setTheme: (theme) => put('/me/theme', { theme }),
  breathe: () => post('/breathe'),

  inbox: (after) => get(`/inbox?after=${after}`),
  pushSubscribe: (sub) => post('/push/subscribe', sub),
  fcmRegister: (token) => post('/push/fcm', { token }),
  pushTest: () => post('/push/test'),

  addMember: (m) => post('/members', m),
  updateMember: (id, m) => put(`/members/${id}`, m),
  deleteMember: (id) => del(`/members/${id}`),
  settings: () => get('/settings'),
  saveSettings: (s) => put('/settings', s),
  voiceTest: (member_id) => post('/settings/voice-test', { member_id }),
  report: () => get('/report'),
};

export const IS_DEMO = false;
