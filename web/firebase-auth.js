// Accesso con Google tramite Firebase Authentication, versione browser.
// Compilato da tools/build-firebase-web.mjs in public/vendor/firebase-auth.js
// (caricato solo quando serve: la pagina resta leggera).
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

let auth = null;
function init(config) {
  if (!auth) {
    const app = getApps()[0] || initializeApp(config);
    auth = getAuth(app);
    auth.languageCode = 'it';
  }
  return auth;
}

// Apre la finestra di Google e restituisce l'ID token Firebase da far verificare al server.
export async function googleSignIn(config) {
  const a = init(config);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(a, provider);
  return cred.user.getIdToken();
}

// Token sempre valido (Firebase lo rinnova da solo): serve mentre si aspetta l'approvazione.
export async function currentIdToken(config) {
  const a = init(config);
  await a.authStateReady();
  return a.currentUser ? a.currentUser.getIdToken() : null;
}

export async function googleSignOut(config) {
  try { await signOut(init(config)); } catch { /* non era connesso */ }
}
