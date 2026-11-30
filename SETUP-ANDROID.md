# App Android: configurazione passo passo

L'APK viene compilato da **GitHub Actions** a ogni push su `main` e pubblicato nella sezione **Releases** del repository. Contiene già l'indirizzo del server Cloudflare e l'accesso con Google (che passa da una scheda di Chrome). Le notifiche push si attivano dopo il passo 3, una volta sola.

| Cosa | Dove si configura | Senza questo passo |
|---|---|---|
| Firma stabile dell'APK | Segreti `MFA_KEYSTORE_*` del repo | Ogni build ha una chiave diversa: per aggiornare devi disinstallare |
| Indirizzo del server | Automatico da Cloudflare (o variabile `MFA_SERVER_URL`) | L'app lo chiede al primo avvio |
| Notifiche push (FCM) | Segreti `GOOGLE_SERVICES_JSON` e `FCM_SERVICE_ACCOUNT_JSON` | Promemoria solo con l'app aperta e su Alexa/Google |
| Accesso con Google | Variabile `FIREBASE_WEB_CONFIG` + dominio autorizzato su Firebase | Si entra con il PIN |

## 1. Firma dell'APK

I quattro segreti `MFA_KEYSTORE_BASE64`, `MFA_KEYSTORE_PASSWORD`, `MFA_KEY_ALIAS` e `MFA_KEY_PASSWORD` contengono la chiave che firma l'app. Conserva una copia del file `.jks` e delle password nel tuo password manager: se perdi la chiave, l'app installata non si potrà più aggiornare e andrà reinstallata.

```bash
keytool -genkeypair -v -keystore mfadhd.jks -alias mfadhd -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 mfadhd.jks        # → segreto MFA_KEYSTORE_BASE64
```

## 2. Indirizzo del server

Con il server su Cloudflare non serve fare nulla: la build ricava `https://mfadhd.<sottodominio>.workers.dev` dai segreti Cloudflare. Per un altro server crea la variabile `MFA_SERVER_URL` (*Settings → Secrets and variables → Actions → Variables*).

## 3. Notifiche push (Firebase Cloud Messaging)

Tutto nello stesso progetto Firebase usato per l'accesso con Google. Il piano gratuito basta e lo SHA-1 **non** serve.

**App Android (per l'APK)**

1. [console.firebase.google.com](https://console.firebase.google.com) → il progetto → *Panoramica del progetto* → **Aggiungi app → Android**.
2. Nome pacchetto: **`it.ubiquint.mfadhd`**. Lascia vuoti nickname e SHA-1 → *Registra app*.
3. Scarica **`google-services.json`** e salta gli altri passaggi della procedura guidata.
4. GitHub → repository → *Settings → Secrets and variables → Actions → New repository secret*: nome **`GOOGLE_SERVICES_JSON`**, valore: tutto il contenuto del file (va bene così com'è, anche senza base64).

**Chiave per il server (per inviare le notifiche)**

5. Firebase → ⚙️ *Impostazioni progetto* → scheda **Account di servizio** → **Genera nuova chiave privata** → scarica un file `.json`.
6. Nuovo segreto GitHub **`FCM_SERVICE_ACCOUNT_JSON`** con tutto il contenuto di quel file. Poi cancella il file scaricato: è una chiave privata, deve restare solo nei segreti.

**Applica**

7. *Actions → Server su Cloudflare → Run workflow* (il server riceve la chiave).
8. *Actions → APK Android → Run workflow*, poi installa la nuova release.
9. Sul telefono: *Famiglia → Attiva / verifica notifiche*. L'app crea due canali Android: **Promemoria missioni** (suono di sveglia, priorità massima) e **Messaggi e conferme** (normale).

## 4. Accesso con Google

1. Firebase → *Authentication → Metodo di accesso*: attiva **Google**.
2. *Authentication → Impostazioni → Domini autorizzati*: aggiungi `mfadhd.<sottodominio>.workers.dev`.
3. *Impostazioni progetto → Le tue app → App web*: copia il blocco `firebaseConfig` nella variabile GitHub `FIREBASE_WEB_CONFIG` e rilancia *Server su Cloudflare*.

Nell'app, "Accedi con Google" apre una scheda di Chrome; dopo l'accesso un codice monouso, legato a un segreto che resta nel telefono (PKCE), riporta l'app dentro. Al primo accesso si sceglie il ruolo e un genitore accoglie la richiesta dalla Plancia.

## 5. Installare e aggiornare

- Da *Releases* scarica `my-fucking-adhd-v1.0.N.apk` sul telefono e aprilo. Android chiede di consentire l'installazione dal browser o dal file manager.
- Con la firma stabile (passo 1) le build successive si installano **sopra** la precedente, senza perdere l'accesso.
- Ogni push su `main` crea una nuova release. Per ricompilare senza modifiche: *Actions → APK Android → Run workflow*.

## Compilare in locale (facoltativo)

Servono Node 22, JDK 21 e l'SDK Android (Android Studio 2025.2.1 o successivo):

```bash
npm ci && npm ci --prefix app
MFA_SERVER_URL=https://mfadhd.tuodominio.it npm run build --prefix app
cd app && npx cap sync android && cd android && ./gradlew assembleDebug
```
