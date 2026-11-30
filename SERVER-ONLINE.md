# Mettere il server online (senza un PC acceso a casa)

L'app ha bisogno del **server di famiglia** sempre acceso: tiene i dati e fa partire i promemoria anche quando nessuno ha l'app aperta. Se non hai un computer acceso 24 ore su 24, lo metti su un servizio cloud. Si configura una volta sola.

| | **Cloudflare (consigliato)** | Railway | Fly.io |
|---|---|---|---|
| Costo | **gratis** (piano Workers Free) | piano Hobby 5 $/mese | circa 3–4 $/mese |
| Come si configura | account Cloudflare + 4 segreti su GitHub | tutto dal sito, collegando GitHub | sito + comandi da terminale |
| Aggiornamenti | automatici (GitHub Actions) | automatici | `fly deploy` |
| Dati | vincolati all'Unione Europea | Amsterdam | Francoforte |
| Annunci su Google Nest | solo via Home Assistant raggiungibile da internet | idem | idem |

Da un server online gli annunci su **Alexa** funzionano (passano da Voice Monkey). Il "Cast diretto" verso gli speaker Google richiede un server nella rete di casa.

I piani gratuiti che "addormentano" il server quando nessuno lo usa **non vanno bene**. Cloudflare è diverso: una sveglia interna ogni 30 secondi fa partire i promemoria anche a server inattivo.

---

## Cloudflare (gratis)

Il server gira come Cloudflare Worker con un Durable Object (database SQLite) vincolato all'UE. Lo pubblica GitHub Actions a ogni modifica: tu non installi nulla.

**1. Account Cloudflare**
1. Crea un account su **dash.cloudflare.com** (piano gratuito).
2. Apri **Workers e Pages** (in alcune versioni della dashboard si chiama *Compute*). La prima volta Cloudflare ti chiede un **sottodominio `workers.dev`**: sceglilo **anonimo** (niente cognomi), perché comparirà nell'indirizzo del server.
3. Copia l'**Account ID**: è nella stessa pagina (colonna a destra) ed è anche nell'indirizzo della dashboard, dopo `dash.cloudflare.com/`.
4. **Profilo (in alto a destra) → API Tokens → Create Token →** modello **"Edit Cloudflare Workers"** → scegli il tuo account → **Create Token**. Copia il token (viene mostrato una sola volta).

**2. Segreti su GitHub** — nel repository: **Settings → Secrets and variables → Actions → New repository secret**:

| Nome | Valore |
|---|---|
| `CLOUDFLARE_API_TOKEN` | il token del punto 1.4 |
| `CLOUDFLARE_ACCOUNT_ID` | l'Account ID del punto 1.3 |
| `MFA_SETUP_TOKEN` | un codice lungo scelto da te (almeno 16 caratteri): serve una volta sola, per creare la famiglia |
| `MFA_VAPID_SUBJECT` | `mailto:` + un tuo indirizzo email (meglio uno dedicato) |

**3. Pubblica** — scheda **Actions → "Server su Cloudflare" → Run workflow**. In un paio di minuti il server è online. Le volte successive parte da solo a ogni modifica del codice.

**4. Crea la famiglia** — apri `https://mfadhd.TUO-SOTTODOMINIO.workers.dev` (lo trovi anche in *Workers e Pages → mfadhd*), inserisci `MFA_SETUP_TOKEN` e crea i profili. Poi scrivi lo stesso indirizzo nell'app Android.

Il repository è pubblico, ma i log di GitHub non mostrano né i segreti né l'indirizzo del server.

**Limiti del piano gratuito** (abbondanti per una famiglia):
- 100.000 richieste al giorno;
- 5 GB di dati;
- 10 ms di CPU per richiesta: l'app ne usa pochi millisecondi. Se un giorno nei log comparissero errori di "limite superato", il piano Workers Paid (5 $/mese) lo porta a 30 secondi.

**Accesso con Google (Firebase Authentication)** — dopo il primo avvio tutti entrano con Google; al primo accesso ognuno sceglie se è genitore, figlio/a o fratello/sorella (Guardiano) e un genitore lo accoglie dalla Plancia.
1. Su **console.firebase.google.com** usa un progetto dedicato all'app (es. `my-fucking-adhd`, lo stesso servirà per le notifiche). Meglio non riusare quello di altre app: utenti e dati restano separati.
2. **Authentication → Metodo di accesso → Google → Attiva**.
3. **Authentication → Impostazioni → Domini autorizzati → Aggiungi** `mfadhd.TUO-SOTTODOMINIO.workers.dev`.
4. **Impostazioni progetto → Le tue app → Aggiungi app → Web**: copia i valori di `firebaseConfig` e su GitHub crea la **variabile** (scheda *Variables*, non *Secrets*: sono valori pubblici) `FIREBASE_WEB_CONFIG` con questo formato:
   `{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}`
5. Per l'app Android: **Aggiungi app → Android** con pacchetto `it.ubiquint.mfadhd` e lo SHA-1 che trovi nel riepilogo della build APK; scarica `google-services.json` e mettilo nel segreto `GOOGLE_SERVICES_JSON` (vedi `SETUP-ANDROID.md`).
6. Rilancia **"Server su Cloudflare"** e **"APK Android"**.

**Notifiche push** (vedi `SETUP-ANDROID.md`): aggiungi il segreto `FCM_SERVICE_ACCOUNT_JSON` (tutto il contenuto del file JSON dell'account di servizio Firebase), poi rilancia il workflow.

**Provarlo in locale** (facoltativo): `npm run dev:worker -- --var SETUP_TOKEN:prova-locale-123` avvia lo stesso server con il runtime di Cloudflare su `http://localhost:8788`. Con il server così avviato, `npm run test:worker` esegue la prova completa.

---

## Railway

1. Vai su **railway.com** → **Login** con GitHub (l'account che ha il repository) e autorizza Railway a vedere `my-fucking-adhd`.
2. Attiva il piano **Hobby** (serve una carta). Il piano gratuito mette in pausa i servizi inattivi.
3. **New Project → Deploy from GitHub repo →** `my-fucking-adhd`. Railway trova il `Dockerfile` e compila da solo.
4. Apri il servizio → **Settings → Regions** → scegli **EU West (Amsterdam)**. Fallo **prima** di aggiungere il disco.
5. **Variables** del servizio, aggiungi:
   | Nome | Valore |
   |---|---|
   | `SETUP_TOKEN` | un codice lungo scelto da te (almeno 16 caratteri, per esempio generato dal password manager) |
   | `TRUST_PROXY` | `1` |
   | `PORT` | `8080` |
   | `VAPID_SUBJECT` | `mailto:` + un tuo indirizzo email |
6. Disco per i dati: tasto destro sul progetto (o `Ctrl/⌘ + K`) → **Volume** → collegalo al servizio con mount path **`/data`**. Senza questo passaggio i dati si perdono a ogni aggiornamento.
7. **Settings → Networking → Generate Domain**, porta **8080**. Ottieni un indirizzo come `https://my-fucking-adhd-production.up.railway.app`.
8. Apri quell'indirizzo nel browser, inserisci il `SETUP_TOKEN` e crea la famiglia.
9. Nell'app Android, alla richiesta dell'indirizzo del server, scrivi lo stesso indirizzo.

Da qui in poi, ogni modifica caricata su GitHub aggiorna il server da sola (qualche secondo di pausa durante il riavvio).

## Fly.io

Serve il programma `flyctl` sul tuo PC solo per configurare e aggiornare: poi il server gira sul cloud anche a PC spento. Le impostazioni (regione Francoforte, disco, server sempre acceso) sono già in `fly.toml`.

```bash
# Windows (PowerShell):  iwr https://fly.io/install.ps1 -useb | iex
# macOS / Linux:         curl -L https://fly.io/install.sh | sh
fly auth signup                      # oppure: fly auth login

git clone https://github.com/emylsRM/my-fucking-adhd.git
cd my-fucking-adhd
# NOME-SCELTO: un nome unico, diventa l'indirizzo NOME-SCELTO.fly.dev
fly apps create NOME-SCELTO
fly volumes create mfadhd_data -a NOME-SCELTO --region fra --size 1
fly secrets set -a NOME-SCELTO SETUP_TOKEN=un-codice-lungo-scelto-da-te VAPID_SUBJECT=mailto:tua@email.it
fly deploy -a NOME-SCELTO
```

L'indirizzo è `https://NOME-SCELTO.fly.dev`: aprilo nel browser per creare la famiglia, poi inseriscilo nell'app.

---

## Dopo

- **Notifiche e accesso Google**: segui `SETUP-ANDROID.md`. Le variabili del server (`GOOGLE_CLIENT_ID`, account di servizio Firebase) si aggiungono nelle **Variables** di Railway o con `fly secrets set`. Per il file JSON dell'account di servizio puoi usare la variabile `FCM_SERVICE_ACCOUNT_JSON` con l'intero contenuto del file.
- **Backup**: Railway fa backup dei volumi dalla scheda del volume; su Fly crea snapshot giornalieri del disco. In più puoi scaricare `mfadhd.db` dal volume.
- **Privacy**: i dati restano sul tuo servizio, in Europa. I log di Railway sono conservati negli Stati Uniti, ed è anche per questo che il codice di primo avvio scelto da te non viene mai scritto nei log.
