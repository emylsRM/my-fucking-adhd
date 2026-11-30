# Mettere il server online (senza un PC acceso a casa)

L'app ha bisogno del **server di famiglia** sempre acceso: tiene i dati e fa partire i promemoria anche quando nessuno ha l'app aperta. Se non hai un computer acceso 24 ore su 24, lo metti su un servizio cloud. Si configura tutto dal browser, una volta sola.

| | Railway (consigliato) | Fly.io (più economico) |
|---|---|---|
| Costo indicativo | piano Hobby 5 $/mese (include 5 $ di consumo) | circa 3–4 $/mese (macchina + disco) |
| Come si configura | tutto dal sito, collegando GitHub | dal sito + un comando da terminale |
| Aggiornamenti | automatici a ogni modifica su GitHub | `fly deploy` quando vuoi aggiornare |
| Dati | regione EU West (Amsterdam) | regione Francoforte (`fra`) |

I piani gratuiti che "addormentano" il server quando nessuno lo usa **non vanno bene**: i promemoria partirebbero in ritardo o non partirebbero.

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
