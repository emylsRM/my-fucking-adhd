// Ponte verso le funzioni native dell'app Android (Capacitor).
// Compilato da tools/build-app.mjs in www/js/native-bundle.js ed esposto come window.MFANative.
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';

window.MFANative = {
  platform: Capacitor.getPlatform(),

  // Accesso con Google tramite Firebase Authentication (scelta dell'account di Android).
  // Restituisce l'ID token Firebase da far verificare al server.
  async googleLogin() {
    await FirebaseAuthentication.signInWithGoogle();
    const { token } = await FirebaseAuthentication.getIdToken();
    return token || null;
  },

  // Token aggiornato dell'utente già entrato (serve mentre si aspetta l'approvazione).
  async googleIdToken() {
    const { user } = await FirebaseAuthentication.getCurrentUser();
    if (!user) return null;
    const { token } = await FirebaseAuthentication.getIdToken();
    return token || null;
  },

  // Accesso con Google passando da una scheda di Chrome (non servono SHA-1 né
  // google-services.json): la pagina del server rimanda all'app con mfadhd://accesso?code=…
  // Restituisce il codice monouso, oppure null se la scheda viene chiusa.
  googleViaBrowser(url) {
    return new Promise((resolve, reject) => {
      let done = false;
      const subs = [];
      const finish = (code) => {
        if (done) return;
        done = true;
        subs.forEach((s) => s.remove());
        Browser.close().catch(() => { /* già chiusa */ });
        resolve(code);
      };
      Promise.all([
        App.addListener('appUrlOpen', (e) => {
          try {
            const u = new URL(e.url);
            if (u.protocol === 'mfadhd:' && u.host === 'accesso') finish(u.searchParams.get('code'));
          } catch { /* link non nostro */ }
        }),
        // Scheda chiusa senza completare: aspetta un attimo, il link di ritorno può arrivare dopo.
        Browser.addListener('browserFinished', () => setTimeout(() => finish(null), 1500)),
      ]).then((s) => {
        subs.push(...s);
        return Browser.open({ url, presentationStyle: 'fullscreen' });
      }).catch((e) => { done = true; subs.forEach((s) => s.remove()); reject(e); });
    });
  },

  // Versione installata: name "1.0.N" e build N (versionCode, uguale al numero della release).
  async appInfo() {
    const i = await App.getInfo();
    return { version: i.version, build: Number(i.build) || 0 };
  },

  // Apre un indirizzo fuori dall'app (scheda di Chrome): serve per scaricare l'APK aggiornato.
  openExternal(url) {
    return Browser.open({ url });
  },

  async logoutGoogle() {
    try { await FirebaseAuthentication.signOut(); } catch { /* non era connesso */ }
  },

  // Condivisione con foto (WhatsApp o altro): la foto passa da un file temporaneo nella cache dell'app.
  async shareImage(dataUrl, text) {
    const files = [];
    if (dataUrl) {
      const { uri } = await Filesystem.writeFile({ path: `mfadhd-${Date.now()}.jpg`, data: dataUrl.split(',')[1], directory: Directory.Cache });
      files.push(uri);
    }
    await Share.share({ text, files, dialogTitle: 'Condividi' });
  },

  async pushStatus() {
    const p = await PushNotifications.checkPermissions();
    return p.receive;
  },

  // Canali Android: "Promemoria missioni" suona come una sveglia, "Messaggi" è normale.
  async registerPush(onToken, onTap, onReceive) {
    let p = await PushNotifications.checkPermissions();
    if (p.receive === 'prompt' || p.receive === 'prompt-with-rationale') p = await PushNotifications.requestPermissions();
    if (p.receive !== 'granted') return false;
    await PushNotifications.createChannel({
      id: 'mfa_alarm', name: 'Promemoria missioni', description: 'Il promemoria all\'orario della missione',
      importance: 5, sound: 'alarm', vibration: true, visibility: 1, lights: true, lightColor: '#1C2B8F',
    });
    await PushNotifications.createChannel({
      id: 'mfa_default', name: 'Messaggi e conferme', description: 'Conferme, lodi e premi', importance: 3, visibility: 1,
    });
    await PushNotifications.removeAllListeners();
    await PushNotifications.addListener('registration', (t) => onToken?.(t.value));
    await PushNotifications.addListener('registrationError', (e) => console.warn('Registrazione push non riuscita', e));
    await PushNotifications.addListener('pushNotificationActionPerformed', (a) => onTap?.(a.notification?.data || {}));
    await PushNotifications.addListener('pushNotificationReceived', (n) => onReceive?.(n));
    await PushNotifications.register();
    return true;
  },
};
