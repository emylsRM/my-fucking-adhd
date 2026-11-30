// Configurazione del client. Nel browser l'API è sullo stesso dominio; nell'app
// Android l'indirizzo del server arriva dalla build (MFA_SERVER_URL) o viene
// inserito al primo avvio e salvato sul telefono.
export const IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const BUILD = { serverUrl: '', fcm: false }; // sostituito da tools/build-app.mjs

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* */ } };

export const CONFIG = {
  get serverUrl() { return IS_NATIVE ? (get('mfa_server') || BUILD.serverUrl || '').replace(/\/+$/, '') : ''; },
  setServerUrl(v) { set('mfa_server', v ? v.replace(/\/+$/, '') : null); },
  get token() { return IS_NATIVE ? get('mfa_token') : null; },
  setToken(v) { set('mfa_token', v); },
};
