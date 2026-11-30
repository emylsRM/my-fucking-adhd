# My F*cking ADHD 🧠☁️

**Ogni giorno è un livello.** App Android (più una versione web) che aiuta un ragazzo con ADHD a scandire la giornata trasformando le routine in missioni. Ci sono XP, livelli, medaglie, gemme da spendere in premi concordati e **Grumpo**, il mostro dello stress della famiglia, che si rimpicciolisce con le missioni e cresce quando i genitori devono intervenire.

- **Area ragazzo**: missione del momento con timer visivo e passi da spuntare, "Fatto!", "Ancora 10 min" (una volta per missione), "Mi serve una mano" (a mamma e papà o a un **Guardiano** con l'incantesimo *Adesto, Custos!*), foto facoltativa e invio su WhatsApp, classifica di famiglia, medaglie, negozio premi, angolo calma con respiro guidato.
- **Guardiani**: fratelli, nonni o amici di famiglia che il ragazzo può evocare quando è bloccato. Rispondono "Arrivo!" o "Ora non posso", e aiutare fa rimpicciolire il mostro.
- **Area genitori**: convalide con lode specifica, richieste di aiuto, registro degli interventi ("🗣️ Gliel'ho ricordato io"), grafici dell'andamento, gestione di missioni e premi, speaker Alexa e Google, guida basata sulle linee guida (vedi `LINEE-GUIDA.md`).
- **Promemoria**: all'orario della missione partono una notifica sul telefono e un annuncio vocale su Alexa e/o Google Nest, ripetuti ogni N minuti (5 di default). La missione si chiude solo quando un genitore conferma.
- **Accesso**: con Google (solo gli account associati a un profilo) oppure con PIN o password.

```
 Telefono Android (APK)  ─┐                         ┌─► FCM (notifiche app)
 Browser / PWA          ──┼─► Server di famiglia ───┼─► Web Push (notifiche browser)
                          │   Node + SQLite         ├─► Alexa (Voice Monkey / Home Assistant)
 Google Sign-In ──────────┘   motore promemoria     └─► Google Nest (Home Assistant / Cast)
```

---

## 1. Server

Il server deve restare sempre acceso. **Non hai un PC acceso 24 ore su 24?** Mettilo online **gratis su Cloudflare** (oppure su Railway o Fly.io) seguendo [`SERVER-ONLINE.md`](SERVER-ONLINE.md): nessun computer a casa.

### Con Docker

```bash
cp .env.example .env        # imposta almeno VAPID_SUBJECT; per Google e FCM vedi SETUP-ANDROID.md
docker compose up -d --build
docker logs mfadhd          # qui trovi il "codice di configurazione" del primo avvio
```

Apri `http://IP-DEL-SERVER:8080`, inserisci il codice e crea la famiglia: genitore (password, ed eventualmente account Google) e ragazzo (PIN). Puoi caricare missioni e premi di esempio, poi rivederli **insieme a lui**.

### Senza Docker (Node.js 20 o superiore)

```bash
npm ci
npm start                   # porta 8080, dati in ./data
```

### HTTPS (obbligatorio per app Android, notifiche e accesso Google)

| Opzione | Come | Note |
|---|---|---|
| **Tailscale** | `tailscale serve --bg 8080` sul server | Certificato `*.ts.net` automatico. I telefoni devono avere Tailscale. Niente porte aperte. |
| **Cloudflare Tunnel** | `cloudflared tunnel` verso `http://localhost:8080` | Dominio tuo, nessuna porta aperta. |
| **Caddy** | imposta `DQ_DOMAIN` nel `.env`, togli `ports` dal servizio `mfadhd`, poi `docker compose --profile https up -d` | DNS verso il server, porte 80/443 inoltrate. |

## 2. App Android

L'APK viene compilato da GitHub Actions a ogni push su `main` e pubblicato in **Releases**. Tutti i passi (firma, Firebase per le notifiche, client OAuth per Google) sono in **[SETUP-ANDROID.md](SETUP-ANDROID.md)**.

È un'app nativa Capacitor (`it.ubiquint.mfadhd`) che contiene l'interfaccia e parla con il server via HTTPS con un token di sessione. Le notifiche usano Firebase Cloud Messaging con un canale **"Promemoria missioni"**, con suono di sveglia proprio e priorità massima. L'accesso con Google passa dal Credential Manager di Android.

La versione web resta disponibile: da browser si può installare come PWA (anche su iPhone, *Condividi → Aggiungi alla schermata Home*).

## 3. Speaker: Alexa e Google Nest

Amazon e Google non permettono ad app esterne di creare, ripetere o spegnere le loro **sveglie**. L'app quindi fa **parlare** gli speaker con un annuncio a ogni promemoria. Ogni membro può avere uno speaker Alexa, uno Google, o entrambi (*Famiglia → Membri*). L'**orario di silenzio** (22:45–07:00 di default) vale per tutti gli speaker.

### Alexa
- **Voice Monkey** (consigliato): attiva la skill nell'app Alexa, crea uno *Speaker* collegato all'Echo, copia token e ID dello speaker. Viene usata l'API v3 (`POST https://api-v3.voicemonkey.io/announce`). Il piano gratuito include 200 annunci al mese, contati per dispositivo. Con 5 missioni al giorno serve il piano Hobby, oppure Alexa attiva solo sulle missioni più difficili.
- **Home Assistant + Alexa Media Player**: come dispositivo il servizio notify (es. `alexa_media_cameretta`).
- **Webhook**: `POST {platform, device, speech}`.

### Google / Nest
- **Home Assistant + Google Cast** (consigliato): integrazione *Google Cast* e un'entità TTS (es. *Google Translate text-to-speech* → `tts.google_translate_it_it`). Come dispositivo l'entità `media_player.…`. L'app chiama `tts.speak`.
- **Diretto in rete locale** (sperimentale, senza Home Assistant): il server, nella stessa rete, apre una sessione Cast verso l'IP dello speaker e riproduce l'audio della sintesi vocale di Google Traduttore. È un servizio non ufficiale: se smette di funzionare, passa a Home Assistant.
- **Webhook**: `POST {platform, device, speech}`.

URL e token di Home Assistant sono condivisi da Alexa e Google (*Famiglia → Speaker*). Il pulsante **🔊 Prova** verifica entrambi.

## 4. Come funzionano i promemoria

```
in arrivo ──(orario)──► è il momento ──"Fatto!"──► in verifica ──"Confermo"──► completata (+XP, +💎, lode, mostro −)
                           │  ▲                         │
                promemoria │  └──────"Non ancora"───────┘
             ogni N minuti │
                           ├── "Mi serve una mano" ──► in pausa, avviso al genitore ──► "Riprendi"
                           ├── "Ancora 10 min" (una volta per missione)
                           ├── dopo il massimo (modalità gentile) ──► stop col ragazzo, avviso al genitore
                           └── "🗣️ Gliel'ho ricordato io" (genitore) ──► intervento registrato, mostro +12
```

| Impostazione | Gentile (default) | Rigorosa |
|---|---|---|
| Dopo "Fatto!" | i promemoria al ragazzo si fermano; tu ricevi un avviso ogni N minuti (fino a 6) finché non confermi | i promemoria al ragazzo **continuano** finché non confermi |
| Se non parte | dopo il numero massimo l'app smette con lui e chiede a te di intervenire di persona | continua senza limite |

## 5. Il mostro dello stress e i grafici

Grumpo è il mostro **di tutta la famiglia**, non del ragazzo. Ha da 0 a 150 punti stress e 11 livelli, e cambia aspetto in cinque stadi: *minuscolo e timoroso*, *piccolo e incerto*, *nella media*, *grosso e brontolone*, *enorme e mostruoso*.

| Evento | Punti |
|---|---|
| Un genitore registra "🗣️ Gliel'ho ricordato io" | **+12** |
| Missione completata dopo un intervento | −6 |
| Missione completata **in autonomia** | −10 |
| Un Guardiano risponde "🛡️ Arrivo!" all'incantesimo | −4 |
| "Mi serve una mano" | 0: chiedere aiuto non fa crescere il mostro |

Rimpicciolirlo è volutamente più facile che farlo crescere. XP e gemme del ragazzo **non vengono mai toccati**. Quando arriva a zero si apre il forziere della settimana: +25 💎 a tutti.

Nella scheda **📈 Andamento** i genitori vedono:
- quante missioni ha fatto in autonomia e quante volte siete dovuti intervenire, giorno per giorno, con il confronto tra questa settimana e la precedente;
- la forza del mostro nel tempo;
- le missioni che richiedono più interventi, con il suggerimento di spezzarle o rinegoziarle.

Il ragazzo vede solo il mostro, il suo andamento negli ultimi 7 giorni e quante missioni ha fatto da solo. Il perché è spiegato in `LINEE-GUIDA.md`.

## 6. Guardiani, WhatsApp e foto

**Aggiungere un Guardiano.** Famiglia → Membri → Aggiungi, ruolo **Guardiano** (per chi aiuta ma non ha missioni, come un fratello maggiore o un nonno). Un figlio che ha già le sue missioni può diventare anche Guardiano con l'interruttore apposito. Il numero di telefono è facoltativo e serve solo ai link WhatsApp.

**Come funziona l'incantesimo.**
1. Il ragazzo tocca "Mi serve una mano" e sceglie chi chiamare: mamma e papà, oppure un Guardiano con ✨ *Adesto, Custos!* ✨. Può allegare una foto per mostrare dove è bloccato.
2. Il Guardiano riceve una notifica urgente (e, se ha uno speaker associato, un annuncio vocale). Risponde "🛡️ Arrivo!" oppure "Ora non posso".
3. Con "Arrivo!" il mostro cala di 4 punti e il ragazzo vede la festa "Marco sta arrivando!". Con "Ora non posso" la richiesta passa ai genitori, senza conseguenze per nessuno.
4. Quando la missione viene confermata, il Guardiano riceve 10 XP e 5 💎. Alla prima evocazione il ragazzo sblocca la medaglia ✨ *Evocatore*; al primo "Arrivo!" il Guardiano sblocca 🛡️ *Guardiano della luce*.

I Guardiani non convalidano le missioni e non vedono grafici né interventi.

**WhatsApp.** Sulle richieste di aiuto, sulle evocazioni e sulle missioni dichiarate compare "💬 WhatsApp": apre la chat con il testo già pronto. Se c'è una foto, l'app usa la condivisione di Android, dove scegli WhatsApp e il contatto. L'app non invia nulla da sola.

**Foto.** Facoltative, scelte dal ragazzo. Prima del caricamento il telefono le riduce a 1280 px e le ricodifica in JPEG, il che elimina i metadati EXIF (posizione GPS compresa). Il server accetta solo JPEG, PNG o WebP fino a 1,9 MB, ne controlla il contenuto, le salva nel database con un nome casuale e le cancella dopo 7 giorni (impostazione `photo_days`). Si vedono solo dopo l'accesso, mai con un link pubblico.

## 7. Pubblicazione sul Play Store

È possibile, ma richiede alcuni passi in più rispetto all'APK da GitHub: test chiuso con almeno 12 tester per 14 giorni (account personali nuovi), dichiarazione delle app per la salute, privacy policy, eliminazione dell'account dall'app e dal web, nome senza parolacce, sia nella scheda sia nell'app. La checklist completa è in [`PLAY-STORE.md`](PLAY-STORE.md).

## Sicurezza e privacy

- Dati solo sul tuo server (SQLite, oppure il Durable Object Cloudflare vincolato all'UE). Nessun servizio esterno oltre a quelli che attivi tu.
- PIN e password con **PBKDF2-SHA256** (sale casuale; gli hash scrypt delle prime versioni restano validi). Sessioni web con cookie `HttpOnly` + `SameSite=Strict`; app Android con token Bearer (90 giorni). Sul server i token sono salvati solo come hash SHA-256.
- Accesso Google: verifica di firma, `aud` ed email verificata lato server, con allowlist degli account associati ai profili.
- CSRF: header `X-DQ` obbligatorio sulle richieste che modificano dati. CORS solo per l'origine locale dell'app Android.
- Blocco progressivo dopo 5 tentativi errati (PIN e Google). CSP restrittiva: `accounts.google.com` è ammesso solo per il pulsante di accesso.
- Primo avvio protetto da un codice stampato nel log.
- Push web cifrate end-to-end (VAPID). A FCM, Voice Monkey e Home Assistant arrivano solo titolo e testo dell'avviso (nome e missione): se preferisci, usa un soprannome.
- Nessun dato di una famiglia reale nel codice: nome della famiglia, membri e missioni si creano al primo avvio. La demo usa una famiglia di fantasia e numeri di telefono della serie riservata alla finzione (+44 7700 900xxx).
- Foto: ricodificate sul telefono (niente EXIF/GPS), controllate dal server, salvate nel database (mai con un link pubblico) e cancellate dopo 7 giorni.
- La firma dell'APK sta nei segreti di GitHub, mai nel codice. Dipendenze senza vulnerabilità note (`npm audit`: `protobufjs` è forzato a una versione corretta per la libreria Cast).

## Backup

```bash
docker compose stop mfadhd
docker run --rm -v my-fucking-adhd_mfadhd_data:/data -v "$PWD":/backup alpine cp /data/mfadhd.db /backup/mfadhd-$(date +%F).db
docker compose start mfadhd
```

Il nome del volume dipende dalla cartella del progetto: verificalo con `docker volume ls`.

## Sviluppo

```bash
npm run dev            # server con riavvio automatico
npm test               # test del motore (29 controlli)
npm run dev:worker     # server con il runtime di Cloudflare (wrangler dev)
npm run test:worker    # prova completa sul server Cloudflare locale
npm run build:demo     # demo navigabile in un solo file: dist/mfadhd-demo.html
npm run build:app      # prepara app/www per Capacitor
```

```
server/   index.js (HTTP, sicurezza) · routes.js (API) · engine.js (promemoria, convalide, mostro, interventi)
          notify.js (push web, FCM, voce) · google.js (Sign-In, FCM, Cast) · auth.js · db.js · seed.js · time.js
shared/   game.js (livelli, mostro, serie, medaglie) · messages.js (tutti i testi) · templates.js
public/   interfaccia (PWA): js/ app, child, parent, components, charts, monster, guide, api, config, ui
app/      progetto Capacitor: src/native.js (ponte nativo), android/ (progetto Gradle)
demo/     API simulata per la demo nel browser
tools/    smoke-test.mjs · build-demo.mjs · build-app.mjs · make_icons.py
.github/  workflow che compila e pubblica l'APK
```

---

L'app è uno strumento di supporto e non sostituisce il percorso con il neuropsichiatra infantile o lo psicoterapeuta. Mostratela a chi segue vostro figlio.
