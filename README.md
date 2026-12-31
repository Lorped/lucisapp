# LUCIS app

## Avvio locale

L'API PHP è in `php/` e usa per impostazione predefinita la configurazione
MySQL in `php/db2.inc.php`. È possibile indicare un'altra configurazione
esterna alla directory pubblica tramite la variabile `LUCIS_DB_CONFIG`; il file
deve inizializzare una connessione mysqli nella variabile `$db`.

Avviare l'API e, in un altro terminale, l'app:

```sh
php -S 127.0.0.1:8081 -t php
npm start
```

Il proxy Angular inoltra `/lucisapp-api` al server PHP locale. In produzione
pubblicare `php/` come `/lucisapp-api` sulla stessa origine HTTPS dell'app,
configurare la connessione MySQL fuori dalla directory pubblica e proteggere
l'accesso con limiti ai tentativi di login lato server o reverse proxy. Il
server di sviluppo PHP non è adatto alla produzione. Per Capacitor occorrono
un indirizzo HTTPS raggiungibile dal dispositivo e una configurazione
appropriata per l'origine e i cookie; `127.0.0.1` sul dispositivo non indica
il computer di sviluppo.

### Aggiornamenti della webapp

La build di produzione abilita il service worker Angular solo nel browser,
non nelle app native Capacitor. Le risorse dell'app sono scaricate nella cache;
le API non vengono memorizzate. Il service worker verifica gli aggiornamenti
alla navigazione e almeno ogni ora mentre l'app rimane aperta. Quando una
nuova versione è pronta, la pagina viene ricaricata automaticamente: eventuali
modifiche non salvate possono andare perse. L'aggiornamento richiede una
connessione e HTTPS (oppure localhost).

Il server deve servire `ngsw.json`, `ngsw-worker.js` e `index.html` con
`Cache-Control: no-cache`, senza risposte obsolete da proxy o CDN. Pubblicare
insieme tutti i file della build, inclusi quelli generati dal service worker.
Gli aggiornamenti delle app native richiedono invece una nuova distribuzione
Capacitor.

Il login verifica `scheda.userid` e `scheda.password_hash` con
`password_verify()`. L'userid deve essere univoco fra gli eventi: se il
database contiene duplicati, l'accesso viene rifiutato. Gli eventi non attivi
impediscono l'accesso e il ripristino della sessione. La sessione usa un cookie
HttpOnly, SameSite Strict e Secure su HTTPS. Le API future devono verificare
autenticazione e stato dell'evento sul server, indipendentemente dal controllo
di navigazione nell'app.

### Scheda personaggio

`GET /lucisapp-api/scheda.php` restituisce solo la scheda della sessione
autenticata, se l'evento è attivo. La risposta contiene `nome_personaggio` e
`campi`, ordinati come configurati nell'evento. Ogni campo ha `id`, `nome`,
`tipo` e `valore`: per `A` il valore è booleano (un attributo assente è
`false`), per `N` è un numero intero e per `L` è l'etichetta selezionata.
Per `N` e `L`, `null` indica un valore non presente o non disponibile.
La pagina Tab1 carica i dati a ogni ingresso e li conserva in un signal; non
sono ancora visualizzati nell'interfaccia.

### Lettura barcode

`GET /lucisapp-api/barcode.php?id_scheda=1&barcode=123456789012` richiede la
sessione autenticata della scheda indicata e un evento attivo. Il barcode va
trasmesso come stringa, conservando eventuali zeri iniziali. La risposta JSON
contiene `nomeoggetto`, `descrizione` e, per gli oggetti riconosciuti,
`esito`: una lista di coppie `motivo` (nome del campo o della lista) e
`descrizione` (testo dell'opzione) per le condizioni soddisfatte. I campi
`domanda`, `r1`, `r2`, `enigma`, `soluzione` e `premio` sono inclusi quando
valorizzati. `enigma_risolto` e `premio_enigma` riportano lo stato e l'esito
dell'enigma per la scheda autenticata. Per barcode sconosciuti o oggetti di
altri eventi, `nomeoggetto` è `Errore` e `descrizione` spiega il problema.

Per abilitare la scheda Analizza, eseguire una sola volta sul database LUCIS lo
script [`migrations/20261226_storico_scansioni.sql`](migrations/20261226_storico_scansioni.sql)
e, dopo aver creato le tabelle dei gruppi oggetti,
[`migrations/20261228_completamento_gruppi.sql`](migrations/20261228_completamento_gruppi.sql)
con un utente autorizzato a creare tabelle e chiavi esterne. PHP deve avere
l'estensione `mbstring`. Lo script non viene eseguito automaticamente.

La scheda Analizza usa la fotocamera e legge codici QR contenenti il barcode
numerico. La fotocamera richiede un contesto sicuro (HTTPS o localhost) e il
permesso dell'utente. Le scansioni riconosciute vengono registrate tramite
`POST /lucisapp-api/barcode.php` con JSON `id_scheda` e `barcode`; la GET
precedente è di sola lettura. Lo storico è disponibile con
`GET /lucisapp-api/scansioni.php`. Per un enigma, una POST allo stesso endpoint
con `barcode` e `risposta` verifica la soluzione sul server e registra il
premio nello storico. Lo storico mantiene una voce per scheda e oggetto:
la nuova scansione aggiorna le opzioni, conservando la prima data e l'eventuale
enigma risolto. Alla successiva scansione di un enigma risolto vengono mostrati
la soluzione e l'esito, senza richiedere nuovamente la risposta.
Quando una scheda ha scansionato tutti gli oggetti di un gruppo, l'ultima
scansione mostra il testo di completamento con il nome del gruppo come motivo.
Il risultato viene registrato nello storico e non viene riproposto nelle
scansioni successive. La registrazione conserva il testo anche se il gruppo
viene cancellato; eliminare l'oggetto della scansione elimina il relativo storico.
I tentativi errati sono conservati nel dispositivo per scheda
e barcode; quelli più vecchi di un'ora vengono eliminati. Dopo dieci errori
si blocca l'invio delle risposte per un'ora, anche dopo una nuova scansione
o il riavvio dell'app. Il blocco è solo locale: non protegge da modifiche allo
storage o dall'uso di un altro dispositivo. Tentativi errati e blocco non inviano messaggi al master.

Il servizio Angular `BarcodeService.scan(barcode)` accetta il barcode numerico
come stringa e usa la scheda della sessione autenticata; se necessario ripristina
la sessione dal server. Restituisce una promessa con la risposta JSON e segnala
eventuali errori di autenticazione o di rete al chiamante.

Il pulsante temporaneo **Test scansione** usa il barcode `985687765562` con lo
stesso flusso della scansione normale: apre il modal e registra l'oggetto
riconosciuto nello storico. Per rimuoverlo basta eliminare il pulsante dalla
pagina `tab2` e il relativo test.

## Messaggi alla Narrazione

`POST /lucisapp-api/user2master.php` con JSON `id_scheda` (stringa) e `testo`
inserisce un messaggio nella tabella `messaggi`. Richiede la sessione della
scheda indicata e un evento attivo. `id_evento` e `nome_personaggio` sono letti
dalla scheda, `destinatario` è `0` (Narrazione) e `ora` è quella del database.
Il testo, senza spazi iniziali e finali, deve avere da 1 a 2048 caratteri.
La risposta è `201` con `{"ok": true}`.
Il modal **Arbitro in Nero** invia il testo obbligatorio usando l'ID della
scheda autenticata come mittente; il server verifica che corrisponda alla
sessione e registra il destinatario come Narrazione.

Eseguire una volta
[`migrations/20261230_messaggi_nome_personaggio.sql`](migrations/20261230_messaggi_nome_personaggio.sql),
che rende testuale la colonna `messaggi.nome_personaggio`, e poi
[`migrations/20261230_messaggi_narrazione.sql`](migrations/20261230_messaggi_narrazione.sql),
che consente i messaggi della Narrazione: si inseriscono con `id_scheda` `0` e
l'`id_evento` a cui appartengono. Per gli altri mittenti la scheda deve esistere
(controllo sulla colonna generata `id_scheda_mittente`, da non valorizzare).

## Elenco messaggi

`GET /lucisapp-api/messaggi.php` restituisce, dal più recente, i messaggi
inviati dalla scheda della sessione, quelli con la scheda come `destinatario` e
quelli con `destinatario` `-1` del suo evento. Ogni messaggio ha `id`, `ora`,
`mittente` e `testo`; con `id_scheda` `0` il mittente è `Narrazione`. La pagina
Tab3 li ricarica a ogni ingresso, all'arrivo di una notifica push in primo
piano e quando l'app torna visibile mentre la pagina è aperta.

## Risposte alle domande

Alla prima risoluzione di un enigma, `scansioni.php` inserisce in `messaggi`,
con `destinatario` `0`, il testo `Ha risolto l'enigma dell'oggetto {nome}`.

Quando si risponde Sì o No alla domanda di un oggetto, l'app invia
`POST /lucisapp-api/risposta.php` con `barcode` e `risposta` (`SI` o `NO`).
Il server, solo per oggetti già scansionati dalla scheda, inserisce in
`messaggi` con `destinatario` `0` il testo
`Ha risposto SI|NO alla domanda dell'oggetto {nome}`. L'esito della risposta è
mostrato solo se il messaggio è stato registrato. Scansionando di nuovo
l'oggetto si può rispondere ancora, generando un nuovo messaggio.

## Notifiche push

Dopo il login la webapp chiede il permesso, ottiene il token Firebase Cloud
Messaging (progetto `lucis-d3b3b`) e lo salva in `scheda.push_token` tramite
`POST /lucisapp-api/push.php`. Eseguire una volta
[`migrations/20261229_push_token.sql`](migrations/20261229_push_token.sql).
Ogni scheda conserva un solo token (l'ultimo dispositivo usato) e ogni token
appartiene a una sola scheda; il logout lo cancella. L'invio delle notifiche
non è ancora implementato: si può provare dalla console Firebase con il token.

La configurazione Firebase è ripetuta in `src/environments/` e in
`src/firebase-messaging-sw.js`; anche la versione dell'SDK nel service worker va
allineata al pacchetto `firebase`. Le push richiedono HTTPS (o localhost) e non
sono attive nelle app Capacitor native. Su iPhone/iPad occorre iOS 16.4 o
successivo e aggiungere l'app alla schermata Home.

La chiave privata `*firebase-adminsdk*.json` non serve alla registrazione e
**non deve stare in una cartella pubblicata** come `php/`.

## Verifica

`npm run build`, `npm run test:unit` e `npm run test:e2e` verificano l'app.
Il test API seguente usa soltanto tabelle MySQL temporanee sulla connessione
indicata, senza modificare i dati esistenti:

```sh
LUCIS_TEST_DB_CONFIG=/percorso/assoluto/db2.inc.php node --test tests/backend-auth.test.mjs
LUCIS_TEST_DB_CONFIG=/percorso/assoluto/db2.inc.php node --test tests/backend-barcode.test.mjs
LUCIS_TEST_DB_CONFIG=/percorso/assoluto/db2.inc.php node --test tests/backend-scheda.test.mjs
```

L'utente MySQL deve poter creare tabelle temporanee.
