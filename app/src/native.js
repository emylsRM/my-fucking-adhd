// Ponte verso le funzioni native dell'app Android (Capacitor).
// Compilato da tools/build-app.mjs in www/js/native-bundle.js ed esposto come window.MFANative.
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';

let googleReady = null;

window.MFANative = {
  platform: Capacitor.getPlatform(),

  // Accesso con Google (Credential Manager). Restituisce l'ID token da far verificare al server.
  async googleLogin(webClientId) {
    googleReady ||= SocialLogin.initialize({ google: { webClientId, skipAuthOnlyAuthorizationAfterSignIn: true } });
    await googleReady;
    const res = await SocialLogin.login({ provider: 'google', options: {} });
    return res?.result?.idToken || null;
  },

  async logoutGoogle() {
    try { await SocialLogin.logout({ provider: 'google' }); } catch { /* non era connesso */ }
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
      importance: 5, sound: 'alarm', vibration: true, visibility: 1, lights: true, lightColor: '#8B7BFF',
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
