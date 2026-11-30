# Pubblicare My F*cking ADHD sul Play Store

Pubblicare si può. Ci sono però tre ostacoli da risolvere prima dell'invio: come arrivano le notifiche alle altre famiglie, il nome (le parolacce sono vietate sia nella scheda sia nell'app) e l'eliminazione dell'account. Qui sotto trovi la checklist in ordine di esecuzione.

> Le regole del Play Store cambiano spesso. Prima di ogni passo controlla la pagina ufficiale indicata in fondo.

## 0. La decisione da prendere prima: chi ospita i dati?

Oggi ogni famiglia ha **il suo server** (Docker + SQLite), e l'app chiede l'indirizzo al primo avvio. Per la tua famiglia va benissimo. Per le altre famiglie che scaricano l'app dallo Store ci sono due strade:

| | A. Ogni famiglia ha il suo server | B. Un servizio unico gestito da te |
|---|---|---|
| Per chi installa | deve saper usare Docker e HTTPS: pochissime famiglie | scarica l'app e si registra |
| Accesso Google | funziona: il Client ID web non è un segreto e ogni server può usare il tuo | funziona |
| Notifiche dell'app (FCM) | **no**: servirebbe dare a ogni famiglia le credenziali del tuo progetto Firebase. Si risolve con un piccolo servizio di inoltro gestito da te | funzionano |
| Privacy (GDPR) | ogni famiglia è titolare dei propri dati; tu non ne tratti | **sei titolare di dati sanitari di minori**: privacy policy, valutazione d'impatto (DPIA), server nell'UE, consenso dei genitori sotto i 14 anni (art. 2-quinquies Codice privacy) |
| Lavoro sul codice | servizio di inoltro FCM | separazione dei dati per famiglia (multi-tenant), registrazione, eliminazione dati, backup |

Consiglio: per il **test chiuso** basta la strada A (i tester sono famiglie che conosci, e possono usare il tuo server di prova). Valuta la B solo se l'app piace, magari con un consulente privacy: l'ADHD è un dato sanitario.

## 1. Account sviluppatore

- [ ] Crea l'account Google Play Console (quota una tantum). **Personale** o **organizzazione**:
  - personale: lo Store mostra pubblicamente nome legale, Paese ed email di contatto (e l'indirizzo completo se l'app è a pagamento o ha acquisti);
  - organizzazione: serve un numero D-U-N-S e una ragione sociale, che saranno visibili.
- [ ] Verifica dell'identità richiesta da Google.
- [ ] **Verifica sviluppatore Android**: dal 30 settembre 2026 vale in Brasile, Indonesia, Singapore e Thailandia, e dal 2027 in tutto il mondo per le app installate su telefoni Android certificati, **da qualsiasi fonte**. Riguarda quindi anche l'APK scaricato da GitHub. Pubblicando sullo Store la registrazione è automatica; altrimenti c'è la "distribuzione limitata", senza verifica dell'identità, fino a 20 dispositivi: basta per la tua famiglia.

## 2. Nome, icona e scheda dello Store

- [ ] **Titolo**: al massimo 30 caratteri e niente parolacce, nemmeno censurate con l'asterisco. Proposte:
  - `MF ADHD: missioni e routine` (27)
  - `MFA: la giornata a missioni` (27)

  La regola sui contenuti inappropriati vieta le parolacce **anche dentro l'app**, non solo nella scheda. La versione per lo Store deve quindi cambiare nome ovunque: nome sotto l'icona (`app/capacitor.config.json` e `strings.xml`), logo e testi. "My F*cking ADHD" può restare nell'APK privato di GitHub.
- [ ] Niente marchi altrui: l'incantesimo è *Adesto, Custos!* e non "Expecto Patronum" proprio per questo. Non usare personaggi, nomi o grafiche di Harry Potter nemmeno negli screenshot.
- [ ] Icona 512×512 (c'è già in `app/android/...` e in `public/icons`), immagine in evidenza 1024×500, almeno 2 screenshot del telefono. Ottieni gli screenshot dalla demo (`npm run build:demo`), che usa una famiglia di fantasia.
- [ ] Descrizione senza promesse mediche ("cura", "riduce i sintomi"). Scrivi che è uno strumento di organizzazione familiare, non un trattamento.

## 3. Pubblico e contenuti

- [ ] **Pubblico di destinazione**: se includi i minori di 13 anni valgono le norme Famiglie, più severe (pubblicità, SDK, linguaggio). Valuta 13+ con i genitori come utenti che configurano l'app.
- [ ] **Questionario di classificazione dei contenuti** (IARC).
- [ ] **Dichiarazione app per la salute** in Play Console: l'app riguarda l'ADHD.
- [ ] **Sicurezza dei dati** (Data safety). Dati da dichiarare:
  - nome o soprannome;
  - email Google;
  - foto;
  - attività nell'app (missioni, umore condiviso);
  - identificativi del dispositivo (token di notifica).

  Dichiara anche: dati cifrati in transito, nessuna vendita a terzi, possibilità di eliminazione.
- [ ] **Privacy policy** su un URL pubblico (anche una pagina GitHub Pages), in italiano e in inglese. Per le app che riguardano la salute il link va messo sia in Play Console sia **dentro l'app** (per esempio in Famiglia → Guida).
- [ ] **Accesso all'app per i revisori**: server di prova raggiungibile e un profilo con PIN da indicare in Play Console.

## 4. Eliminazione dell'account (da sviluppare)

Le app che permettono di creare un account devono permettere di eliminarlo **dall'app** e da un **link web**. Oggi un genitore può togliere un membro, ma manca "Elimina la famiglia e tutti i dati". Servono:

- [ ] un pulsante nell'area genitori, con conferma digitando il nome della famiglia, che cancella membri, missioni, storico, foto e token;
- [ ] una pagina web pubblica che spiega come chiedere l'eliminazione.

## 5. Build per lo Store

- [ ] **AAB** invece di APK: nel workflow aggiungi `./gradlew bundleRelease` (l'APK resta per GitHub).
- [ ] **Firma dell'app di Play**: Google firma l'app con la sua chiave, tu carichi con la chiave di upload (quella già nei segreti GitHub).
- [ ] Aggiungi lo **SHA-1 della chiave di firma di Play** (Play Console → Integrità dell'app) al client OAuth Android in Google Cloud. Senza questo, l'accesso Google non funziona nella versione scaricata dallo Store.
- [ ] Target API: `targetSdk 36` (già impostato).
- [ ] `versionCode` crescente: il workflow usa già il numero di build.

## 6. Test chiuso: 12 tester per 14 giorni

Per gli account sviluppatore **personali** creati dopo il 13 novembre 2023, l'accesso alla produzione richiede un test chiuso con **almeno 12 tester** che restano iscritti **per 14 giorni di fila**.

- [ ] Crea un gruppo Google o un elenco email con almeno 12 persone, meglio 15 per sicurezza: famiglie amiche, colleghi, il terapeuta se vuole.
- [ ] Pubblica sulla traccia "Test chiuso" e mandagli il link di partecipazione.
- [ ] Raccogli i feedback: Google chiede come hai condotto il test quando richiedi l'accesso alla produzione.
- [ ] Dopo i 14 giorni: "Richiedi accesso alla produzione".

## 7. Anonimato: cosa è già a posto e cosa no

| Elemento | Stato |
|---|---|
| Codice, demo, test, documentazione | nessun riferimento alla tua famiglia. Il nome della famiglia e i membri si creano al primo avvio; la demo usa "Famiglia Demo", Leo, Marco e numeri della serie riservata alla finzione |
| Autore dei commit Git | `ubiquint <ubiquint@users.noreply.github.com>` |
| Repository GitHub | privato |
| ID pacchetto `it.ubiquint.mfadhd` | visibile nell'URL dello Store e **non modificabile** dopo la prima pubblicazione: se non vuoi legarlo al tuo nickname, cambialo **prima** del primo caricamento (`app/capacitor.config.json` e `app/android/app/build.gradle`) |
| Nome dello sviluppatore sullo Store | con l'account personale è il tuo **nome legale**. Per non mostrarlo serve un account organizzazione |
| Email di contatto pubblica | usane una dedicata all'app |

## Pagine ufficiali da ricontrollare

- Requisiti di test per i nuovi account personali: <https://support.google.com/googleplay/android-developer/answer/14151465>
- Dichiarazione app per la salute: <https://support.google.com/googleplay/android-developer/answer/14738291>
- Norme sui metadati (titolo, icona, descrizione): <https://support.google.com/googleplay/android-developer/answer/9898842>
- Contenuti inappropriati: <https://support.google.com/googleplay/android-developer/answer/9878810>
- Eliminazione dell'account: <https://support.google.com/googleplay/android-developer/answer/13327111>
- Sicurezza dei dati: <https://support.google.com/googleplay/android-developer/answer/10787469>
- Informazioni sullo sviluppatore mostrate sullo Store: <https://support.google.com/googleplay/android-developer/answer/13628312>
- Verifica sviluppatore Android: <https://developer.android.com/developer-verification/guides>
- Requisiti di target API: <https://developer.android.com/google/play/requirements/target-sdk>
