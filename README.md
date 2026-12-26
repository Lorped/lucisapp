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

Il login verifica `scheda.userid` e `scheda.password_hash` con
`password_verify()`. L'userid deve essere univoco fra gli eventi: se il
database contiene duplicati, l'accesso viene rifiutato. Gli eventi non attivi
impediscono l'accesso e il ripristino della sessione. La sessione usa un cookie
HttpOnly, SameSite Strict e Secure su HTTPS. Le API future devono verificare
autenticazione e stato dell'evento sul server, indipendentemente dal controllo
di navigazione nell'app.

## Verifica

`npm run build`, `npm run test:unit` e `npm run test:e2e` verificano l'app.
Il test API seguente usa soltanto tabelle MySQL temporanee sulla connessione
indicata, senza modificare i dati esistenti:

```sh
LUCIS_TEST_DB_CONFIG=/percorso/assoluto/db2.inc.php node --test tests/backend-auth.test.mjs
```

L'utente MySQL deve poter creare tabelle temporanee.
