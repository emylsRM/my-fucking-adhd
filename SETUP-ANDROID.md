# App Android: configurazione passo passo

L'APK viene compilato da **GitHub Actions** a ogni push su `main` e pubblicato nella sezione **Releases** del repository. Funziona subito con l'accesso tramite PIN. Le notifiche push e l'accesso con Google si attivano dopo i passi qui sotto, che servono una volta sola.

| Cosa | Dove si configura | Senza questo passo |
|---|---|---|
| Firma stabile dell'APK | Segreti `MFA_KEYSTORE_*` del repo | Ogni build ha una chiave diversa: per aggiornare devi disinstallare |
| Indirizzo del server | Variabile `MFA_SERVER_URL` del repo | L'app lo chiede al primo avvio |
| Notifiche push (FCM) | Segreto `GOOGLE_SERVICES_JSON` + file sul server | Promemoria solo con l'app aperta e su Alexa/Google |
| Accesso con Google | `GOOGLE_CLIENT_ID` sul server + client OAuth | Si entra con il PIN |

## 0. La via rapida

Con `gh` autenticato sul tuo PC, dalla cartella del progetto:

```bash
tools/setup-github.sh ubiquint/my-fucking-adhd https://mfadhd.tuodominio.it
```

Lo script crea la chiave di firma in `~/.mfadhd/` (se non esiste), imposta segreti e variabile, stampa lo SHA-1 e avvia la build. Quando avrai `google-services.json` (passo 3), rilancialo aggiungendolo come terzo argomento.

## 1. Firma dell'APK

I quattro segreti `MFA_KEYSTORE_BASE64`, `MFA_KEYSTORE_PASSWORD`, `MFA_KEY_ALIAS` e `MFA_KEY_PASSWORD` contengono la chiave che firma l'app. Conserva una copia del file `.jks` e delle password nel tuo password manager: se perdi la chiave, l'app installata non si potrà più aggiornare e andrà reinstallata.

Per crearne una nuova:

```bash
keytool -genkeypair -v -keystore mfadhd.jks -alias mfadhd -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 mfadhd.jks        # → segreto MFA_KEYSTORE_BASE64
```

Nel riepilogo di ogni build (scheda *Actions*) trovi lo **SHA-1** del certificato, che serve ai passi 3 e 4.

## 2. Indirizzo del server

*Settings → Secrets and variables → Actions → Variables*: crea `MFA_SERVER_URL` con l'indirizzo HTTPS del server, ad esempio `https://mfadhd.tuodominio.it`. È facoltativo: senza, l'app lo chiede al primo avvio e lo si può cambiare dalla schermata dei profili.

L'app parla con il server solo in HTTPS. Vanno bene Tailscale (`https://nome.tailnet.ts.net`), Cloudflare Tunnel o Caddy (vedi README).

## 3. Notifiche push (Firebase Cloud Messaging)

1. Su [console.firebase.google.com](https://console.firebase.google.com) crea un progetto, per esempio `my-fucking-adhd`. Il piano gratuito basta.
2. *Aggiungi app → Android*: nome pacchetto **`it.ubiquint.mfadhd`**, SHA-1 dal riepilogo della build. Scarica `google-services.json`.
3. Nel repository crea il segreto `GOOGLE_SERVICES_JSON` con il contenuto di `base64 -w0 google-services.json`.
4. *Impostazioni progetto → Account di servizio → Genera nuova chiave privata*. Salva il file sul server come `secrets/firebase-service-account.json`: docker compose lo monta in sola lettura e la variabile `FCM_SERVICE_ACCOUNT_FILE` del `.env` punta già lì.
5. Riavvia il server e rilancia la build (*Actions → APK Android → Run workflow*).

Sul telefono: *Famiglia → Attiva / verifica notifiche*. L'app crea due canali Android. **Promemoria missioni** usa il suono di sveglia dell'app con priorità massima. **Messaggi e conferme** è un canale normale. Ognuno si può regolare dalle impostazioni di Android.

## 4. Accesso con Google

Nello stesso progetto, su [console.cloud.google.com](https://console.cloud.google.com) (*API e servizi*):

1. **Schermata di consenso OAuth**: tipo *Esterno*, stato *Test*. In *Utenti di test* aggiungi gli account Google della famiglia. Bastano gli ambiti `email` e `profile`.
2. **Credenziali → Crea ID client OAuth → Applicazione web**. Come *Origine JavaScript autorizzata* metti l'indirizzo del server (serve al pulsante nel browser). Copia l'ID client nella variabile `GOOGLE_CLIENT_ID` del `.env` del server e riavvia.
3. **Crea ID client OAuth → Android**: pacchetto `it.ubiquint.mfadhd` e lo SHA-1 della build. Questo ID **non** va copiato da nessuna parte: Google lo usa per riconoscere l'app.
4. Nell'app, area genitori: *Famiglia → Membri → ✏️ → Account Google per l'accesso*, per ogni persona.

Possono entrare solo gli account Google associati a un profilo. Il server verifica firma, destinatario e scadenza del token Google, e richiede un'email verificata. Le modifiche su Google Cloud possono impiegare qualche ora a propagarsi.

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
