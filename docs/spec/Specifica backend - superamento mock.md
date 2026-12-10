# Specifica backend per il superamento del mock

**Data di rilevazione:** 21 ottobre 2026.  
**Stato:** inventario verificato sul progetto e requisiti per il backend reale; decisioni aperte esplicitate al §10.  
**Ambito:** sostituire dati e comportamenti sintetici mantenendo le funzionalità della console di osservabilità in sola lettura.

### Consultazione diagnostica RE (23 ottobre 2026)

È approvato il recupero manuale da Data Explorer di tutti gli eventi del
tentativo, senza filtro FSM, con i campi originali del tracciato
`docs/analysis/re_messages.json` e payload Base64 decodificato come testo.
Questa eccezione al divieto di esposizione dei payload riguarda solo un
endpoint diagnostico separato: non cambia filtro del consumer, proiezione
persistita, Check DB o SSE. PA/NAV/token sono tutti obbligatori e risolti dal
backend; intervallo limitato, paginazione, decodifica sicura e protezioni da
log/cache sono definiti nel
[piano FE/backend](../superpowers/plans/2026-10-23-recupero-tentativo-re.md).
Schema, fuso e retention effettivi ADX vanno verificati: il campione JSON e il
client Kusto dello stand-in manager non certificano questi aspetti.
Questa consegna implementa solo il mockup HTML, non l'endpoint reale.

### Decisioni prevalenti del 22–23 ottobre 2026

Le indicazioni storiche su esclusione destinatari, mascheramento e privilegi
token riportate nell'inventario e in D-01–D-04 sono superate: nessun IAM in
questa fase, identità demo fissa, token in chiaro a tutti gli utenti della
console, lookup/reveal senza controllo di capacità. Non introdurre nuove
restrizioni durante l'integrazione; l'audit non deve registrare token.

Il contratto richiede `PaymentDetail.recipients`, `recipientStates`,
`matrices.recipient` e `entity: recipient` in trend/durate, anche nei delta.
Omissione del contratto non equivale a insieme vuoto: errore o indisponibilità
esplicita, mai `?? []` nel client. Identità PA/NAV più stazione destinatario;
nessuna associazione al token, ruolo intestatario o completezza del set
certificati. I destinatari restano per posizione, senza conteggi notificati/attesi.
`recipientChanges` supporta upsert completo, correzioni a indici stabili e append;
`removedRecipientIds` comunica le rimozioni anche senza cambi a posizione/token.

I tre prefissi aggiornano solo la propria entità: `NOTICE_STORED` della
posizione non diventa `NOTIFIED` per sintesi. Il gate sull'invio dal tentativo
archiviato resta aperto (PDF, D-02 del raccordo); mostrare la storia reale non
autorizza un nuovo arco generale. L'archiviazione durante outcome con RPT e
quella dopo RPT tardiva hanno provenienze distinte, non riscritte dal client.
La tabella per fasi e i limiti di inferenza sono nella FSM aggiornata.

## 1. Scopo e limiti della rilevazione

Il frontend contiene già le chiamate REST, il consumo SSE e la logica di presentazione. Le funzionalità elencate qui non sono quindi necessariamente da costruire nella UI: devono essere alimentate da dati reali e servizi backend persistenti.

Nel progetto esaminato il solo server implementato è `mocks/server.mjs`: usa fixture in memoria, credenziali demo, aggregazioni per scansione e aggiornamenti attivati da controlli di test. Non sono presenti consumer Event Hubs, database funzionale, inbox/outbox persistenti, IAM reale o un canale distribuito di pubblicazione.

L'environment di sviluppo punta già a `http://localhost:8080`. Questo indica una destinazione configurata, **non dimostra che il servizio sia implementato né che restituisca dati reali**. La presente specifica non certifica il comportamento di servizi esterni al progetto.

Riferimenti:

- [Specifica di prodotto](Specifiche%20piattaforma%20osservabilita%20pagamenti.md): perimetro dati, acquisizione, retention e architettura attesa.
- [FSM](FSM%20stati%20di%20pagamento.md): stati e transizioni separati per entità.
- [OpenAPI del mock](../api/openapi.json): base dei contratti REST/SSE, da aggiornare nei punti demo e nelle divergenze sotto elencate.
- [Guida mock](../api/mock-usage.md): scenari riproducibili e semantica di paginazione/replay.

L'OpenAPI è il contratto del **mock**, non un contratto di produzione già approvato. I vincoli funzionali possono essere riutilizzati; credenziali, identificativi e limiti legati alle fixture non vanno promossi automaticamente a requisiti di produzione.

## 2. Inventario delle dipendenze da sostituire

| ID | Funzionalità attuale | Dati/comportamento ancora sintetici | Implementazione backend richiesta |
| --- | --- | --- | --- |
| BE-01 | Sessione e accesso alle viste | `SessionService` inizializza un operatore demo già autenticato; la guard verifica solo che la sessione locale esista | Autenticazione reale, validazione server della sessione, autorizzazione su ogni lettura e sottoscrizione, scadenza/revoca e identità/capacità effettive |
| BE-02 | Cataloghi per filtri e stati | Stati statici e dimensioni estratte dalle fixture; elenco separato dei servizi | Cataloghi coerenti con la proiezione reale e limitati al perimetro autorizzato, senza scansione completa per richiesta |
| BE-03 | Ricerca pagamenti logici | Filtro e ordinamento di array in memoria | Query indicizzate per PA/NAV, stato e dimensioni; riepiloghi completi della coppia e pagina cursor-based |
| BE-04 | Ricerca tentativi | Tentativi estratti dalle fixture | Query indicizzate sul singolo tentativo, filtri congiunti sullo stesso record e paginazione |
| BE-05 | Dettaglio pagamento e timeline | Storie, trigger, timestamp e flag costruiti nel generatore delle fixture | Proiezione persistente della posizione e di tutti i tentativi in retention, con timeline distinte e provenienza verificabile |
| BE-06 | Ricerca per token e reveal | Confronto in memoria e audit locale | Lookup indicizzato, controllo privilegi e audit persistente; policy di esposizione da risolvere prima del rilascio |
| BE-07 | Dashboard: volumi e distribuzioni | Conteggi ricalcolati sulle fixture | Read model incrementale per pagamenti/tentativi, stati, non risolti e anomalie |
| BE-08 | Matrici PSP/canale | Raggruppamenti in memoria, comprese dimensioni nulle | Conteggi tentativi per stato e dimensione; completamento delle dimensioni con spostamento dei conteggi |
| BE-09 | Traffico, andamento e durate | Serie giornaliere e durate derivate dalle timeline sintetiche | Serie reali per finestra UTC e statistiche separate per entità e provenienza temporale |
| BE-10 | Elenco enti creditori | Due PA sintetiche, ordinamento locale | Elenco paginato dei soli enti con dati visibili, ricerca per codice fiscale e ordinamento per traffico/non risolti |
| BE-11 | Dettaglio ente e stazioni | Ripartizioni ottenute filtrando gli array | Aggregati per ente e pagina stazioni con traffico, stati e non risolti; accesso alle liste filtrate |
| BE-12 | Freschezza dell'acquisizione | Stato impostabile manualmente dal controllo mock | Misure reali di elaborazione, pubblicazione, ritardo e lacune della pipeline |
| BE-13 | Aggiornamenti live e ripresa | Connessioni e storico conservati nella memoria di un singolo processo | SSE autorizzati e scoped, replay affidabile, revisioni coerenti e fan-out tra istanze |
| BE-14 | Aggiornamento dello stato osservato | Azioni demo che modificano direttamente posizione e tentativo | Consumer RE, risoluzione FSM, deduplica, concorrenza e transazioni |
| BE-15 | Retention e rimozioni live | Scadenze in memoria e orologio simulabile | Cleanup persistente per tentativo, aggiornamento aggregati e invalidazione di ogni copia consultabile |
| BE-16 | Errori, audit e operatività | Errori/latenze attivabili manualmente; audit volatile | Errori reali contrattualizzati, audit durevole, diagnostica tecnica, gestione guasti e configurazione di deployment |

Le sorgenti sintetiche comprendono PA/NAV, token, `attemptId`, `serviceIdentifier`, PSP, canali, stazioni, stati e sequenze, trigger, istanti, anomalie, revisioni, conteggi e freschezza. Non basta sostituire le etichette dei dati: va sostituita anche la catena che li produce e li aggiorna.

## 3. Contratto dati da alimentare con sorgenti reali

### 3.1 Pagamento logico

Chiave funzionale: **`(paFiscalCode, noticeNumber)`**. Entrambi restano stringhe, preservando gli zeri iniziali; il contratto attuale richiede rispettivamente 11 e 18 cifre.

| Campo API | Significato e requisito |
| --- | --- |
| `paFiscalCode`, `noticeNumber` | Provenienti da `idDominio` e `noticeNumber` del cambio stato ammesso, non da `iuv` o altri identificativi |
| `state` | Stato della posizione, ultimo stato della sua timeline; non ricavato dall'esito di un tentativo |
| `timeline[]` | Sequenza delle transizioni logiche accettate, nell'ordine della progressione e non ordinata per timestamp |
| `projectionRevision` | Revisione locale atomica della coppia, incrementata anche per modifiche ai suoi tentativi |
| `attemptCount` | Numero totale dei tentativi della coppia ancora in retention |
| `warning` | Presenza di almeno un tentativo attualmente non risolto |
| `hasAnomaly` | Presenza di almeno una transizione `ANOMALY` nella timeline logica o nei tentativi |
| `timelineIncomplete` | Indicatore esplicito di storia incompleta; non equivale a `hasAnomaly` e non si azzera per sola assenza di anomalie |
| `attempts[]` | Nel dettaglio: tutti i tentativi correlati ancora in retention, non solo quelli che soddisfano i filtri della lista di provenienza |

I riepiloghi delle liste non contengono `timeline` e `attempts`. I campi derivati restituiti nell'API devono essere coerenti con la proiezione autorevole.

### 3.2 Tentativo

Chiave di business: **`paymentToken`**, correlato alla coppia PA/NAV. L'API usa inoltre un **`attemptId` tecnico stabile**, distinto dal token, per link, selezione, reveal e aggiornamenti live.

| Campo API | Significato e requisito |
| --- | --- |
| `attemptId` | Identificativo stabile non ottenuto esponendo o codificando il token; formato produttivo da concordare |
| `paFiscalCode`, `noticeNumber` | Coppia logica di appartenenza |
| `tokenDisplay` | Rappresentazione del token coerente con la policy di autorizzazione da approvare (§10) |
| `serviceIdentifier`, `psp`, `stazione`, `canale` | Identificativi opachi, stringa oppure `null` se non disponibili; nessuna descrizione anagrafica inventata |
| `attemptStartedAt` | UTC al millisecondo oppure `null`; avvio da evento sorgente o stima esplicitamente marcata |
| `startTimestampBasis` | `SOURCE_EVENT`, `INFERRED` oppure `ANOMALY` |
| `state`, `timeline[]` | Stato e storia del solo tentativo |
| `warning` | Vero solo per lo stato corrente `PAYMENT_UNKNOWN` o `PAYMENT_SEND_ERROR`; si spegne alla risoluzione senza cancellare la storia |
| `hasAnomaly`, `timelineIncomplete` | Anomalia temporale e incompletezza esplicita, mantenute distinte |
| `projectionRevision` | Revisione della coppia di appartenenza nello snapshot o nel delta applicato |

`firstSeenAt`, `expiresAt`, chiavi inbox, checkpoint e altri metadati di retention/elaborazione restano tecnici, non campi del tentativo esposto. Il campo esplicito `paymentToken` è previsto nei body di lookup e nelle risposte reveal; `tokenDisplay` può comunque contenere il valore in chiaro nell'implementazione attuale: il solo nome del campo non garantisce il mascheramento.

### 3.3 Elemento di timeline e stati

Ogni elemento contiene `state`, `transitionAt` e `timestampBasis`; `trigger` è opzionale o nullo.

- `transitionAt`: UTC nel formato `YYYY-MM-DDTHH:mm:ss.SSSZ`; `null` per una data sorgente assente/non interpretabile.
- `timestampBasis`: `SOURCE_EVENT` per timestamp sorgente valido, `INFERRED` per storia ricostruita con tempo stimato, `ANOMALY` per timestamp non disponibile.
- `trigger`: provenienza da `tipoEvento` del cambio stato ammesso. Non scegliere la primitiva dal solo stato di arrivo né inventare OK/KO o timeout.
- Le correzioni temporali sostituiscono l'elemento nella posizione originaria mantenendone lo stato; gli indici devono rimanere stabili.

Stati logici: `INSERTED`, `PAYING`, `PAID`, `NOTICE_STORED`, `NOTIFIED`.

Stati tentativo: `PAYING`, `PAYING_RPT`, `PAID_NORPT`, `PAID`, `FAILED_NORPT`, `FAILED`, `CANCELLED`, `CANCELLED_NORPT`, `NOTICE_GENERATED`, `NOTICE_STORED`, `NOTICE_SENT`, `NOTIFIED`, `PAYMENT_RESERVED`, `PAYMENT_SENT`, `PAYMENT_ACCEPTED`, `PAYMENT_REFUSED`, `PAYMENT_UNKNOWN`, `PAYMENT_SEND_ERROR`.

I nomi originali e l'entità devono restare distinti. `NOTICE_PENDING` appartiene al destinatario e non va aggiunto a queste proiezioni. `NOTIFIED` non prova, da solo, un esito applicativo PA positivo.

### 3.4 Cataloghi e freschezza

`Catalog` restituisce `logicalStates`, `attemptStates`, `warningStates`, `unknownFilterValue: "~unknown"`, `serviceIdentifiers`, `psps`, `canali`, `stazioni` e `aggregateFilterPolicy`.

L'endpoint separato `/api/serviceIdentifiers` restituisce un array ordinato di stringhe univoche non nulle, limitato ai dati visibili. Il frontend lo chiama **insieme a `/api/catalog`** e usa questo array per il filtro servizi; implementare solo il catalogo non è sufficiente. La gestione di cardinalità elevate dei cataloghi va concordata senza troncare silenziosamente le opzioni.

`Freshness` contiene:

| Campo | Fonte reale richiesta |
| --- | --- |
| `status` | `CURRENT`, `DELAYED` o `GAP`, determinato dalla salute della pipeline secondo soglie da approvare |
| `lagSeconds` | Ritardo misurato; formula e comportamento in assenza di traffico da definire |
| `gapsDetected` | Evidenza di lacune di acquisizione, non semplice presenza di pagamenti non risolti |
| `observedAt` | Istante di osservazione delle misure |
| `lastProcessedAt` | Ultima elaborazione effettiva |
| `lastPublishedAt` | Ultima pubblicazione effettiva, distinta dall'elaborazione |

Il mock usa lo stesso istante per elaborazione e pubblicazione: questa equivalenza non è valida come implementazione reale.

## 4. API da implementare o consolidare

Tutte le operazioni sotto sono già esposte dal mock. La colonna “Uso attuale” distingue ciò che il frontend usa effettivamente da ciò che esiste solo come contratto/supporto.

| Metodo e percorso | Uso attuale | Risultato e comportamento richiesti |
| --- | --- | --- |
| `GET /health` | Avvio/manuale, non chiamato dalle viste | Health reale del servizio; distinguere liveness/readiness secondo deployment, senza esporre dettagli sensibili o il valore demo `synthetic-local-mock` |
| `GET /api/me` | Solo mock/contratto; `SessionService` non lo chiama | Identità, perimetro enti e capacità reali; schema da concordare con IAM, senza enum utenti demo o `LOCAL_DEMO_ONLY` |
| `GET /api/catalog` | Panoramica e lista pagamenti, tramite chiamata combinata | Catalogo di §3.4 e policy aggregazioni |
| `GET /api/serviceIdentifiers` | Panoramica e lista pagamenti, tramite chiamata combinata | Array di servizi di §3.4; gestire distintamente errore ed elenco vuoto |
| `GET /api/freshness` | Metodo client disponibile ma non usato dalle viste | Misure reali; le viste ricevono già `freshness` negli snapshot aggregati e nei delta |
| `GET /api/payments` | Lista pagamenti logici | `Page<PaymentSummary>` con riepilogo completo delle coppie selezionate |
| `GET /api/attempts` | Lista tentativi e alternativa agli aggregati non supportati | `Page<Attempt>` dei soli tentativi corrispondenti ai filtri |
| `GET /api/payments/{paFiscalCode}/{noticeNumber}` | Dettaglio e riallineamento mirato | `PaymentDetail`, con timeline logica e tutti i tentativi in retention |
| `POST /api/token-lookup` | Ricerca per token | Body `{ paymentToken, paFiscalCode?, noticeNumber? }`; risposta `{ paFiscalCode, noticeNumber, attemptId, projectionRevision }`; audit e privilegi |
| `POST /api/attempts/{attemptId}/reveal` | Recupero automatico di token mancanti/mascherati in lista e dettaglio | Body `{}`; risposta `{ attemptId, paymentToken }`; audit e privilegi. Non è attualmente un'azione manuale separata dell'operatore |
| `GET /api/overview` | Panoramica | Snapshot aggregato di §5, non aggregazione sincrona dell'intera proiezione |
| `GET /api/creditors` | Elenco enti | `Page<Creditor>` con traffico, conteggi, stati logici e non risolti |
| `GET /api/creditors/{paFiscalCode}` | Dettaglio ente | Stessi aggregati della panoramica, limitati all'ente, con `paFiscalCode` |
| `GET /api/creditors/{paFiscalCode}/stations` | Tabella stazioni nel dettaglio ente | `Page<Station>` con `stazione`, `traffic`, `startedAttempts`, `logicalStates`, `attemptStates`, `unresolved` |
| `GET /api/events` | Aggiornamenti live | Stream SSE di §6 con autorizzazione e replay |

Non è presente una rotta REST autonoma di dettaglio stazione. Il drill-down attuale apre la lista pagamenti/tentativi con PA e stazione nei filtri.

### 4.1 Ricerca e filtri

Filtri supportati: `paFiscalCode`, `noticeNumber`, `logicalState`, `attemptState`, `serviceIdentifier`, `psp`, `canale`, `stazione`, `anomaliesOnly`, `unresolvedOnly`.

- Filtri dimensionali e stato del tentativo devono corrispondere **allo stesso tentativo**. Non soddisfare un filtro con un token e un altro filtro con un token diverso della medesima coppia.
- `/api/payments` seleziona le coppie con almeno un tentativo corrispondente, ma restituisce il riepilogo completo della coppia, incluso il suo totale tentativi.
- `/api/attempts` restituisce solo i tentativi corrispondenti. Gli aggregati contano solo i tentativi selezionati e ogni pagamento logico una volta.
- `anomaliesOnly=true` seleziona coppie con almeno una transizione `ANOMALY`, anche nei tentativi. `unresolvedOnly=true` seleziona i tentativi attualmente in warning.
- Un filtro omesso non restringe il risultato; `~unknown` cerca dimensioni `null`. Non confondere dato mancante e stringa vuota.
- La ricerca per token viaggia solo nel body POST. PA/NAV facoltativi sono vincoli aggiuntivi, non un'alternativa al token.
- Il NAV o il codice fiscale da soli sono filtri, non identificativi univoci del pagamento.
- Validare anche lato server stati, formati, booleani, parametri sconosciuti/duplicati e combinazioni non consentite.

### 4.2 Paginazione e ordinamento

Forma di ogni pagina: `{ items, nextCursor, snapshotRevision }`. Non è previsto un conteggio totale sincrono per ogni ricerca.

- `pageSize`: default 20, massimo 100 nel contratto attuale.
- Ordinamento attuale: `key` per pagamenti, tentativi e stazioni; `traffic` predefinito oppure `unresolved` per gli enti. Nel mock le chiavi effettive sono PA/NAV, `attemptId` e codice stazione; gli enti hanno spareggio per codice fiscale.
- Usare query indicizzate e keyset pagination con ordinamento deterministico, non offset su array o scansioni dell'intero dataset.
- Il cursore deve essere opaco e legato a identità/perimetro autorizzato, filtri, ordinamento e dimensione pagina; non deve contenere token in chiaro.
- La UI gestisce `410 CURSOR_EXPIRED` tornando alla prima pagina. Il mock fa scadere il cursore dopo 5 minuti o a qualsiasi variazione della revisione globale: questa strategia può impedire la navigazione con traffico continuo e va riesaminata per la produzione.
- I cursori devono funzionare tra istanze secondo la strategia approvata, senza dipendere dalla memoria della singola istanza.

### 4.3 Errori e protezione delle risposte

Conservare errori JSON espliciti `{ code, message }`, con eventuali campi aggiuntivi già contrattualizzati:

| HTTP | Semantica attesa |
| --- | --- |
| `400 INVALID_REQUEST` | Parametri, body o cursore malformati; nessuna applicazione parziale |
| `401` | Autenticazione assente, non valida o scaduta |
| `403` | Operazione non consentita, ad esempio lookup/reveal senza capacità |
| `404 NOT_FOUND` | Risorsa non disponibile, non visibile o fuori retention, senza consentire enumerazione del perimetro altrui |
| `410 CURSOR_EXPIRED` | Ripartire dalla prima pagina |
| `410 SSE_CURSOR_EXPIRED` | Cursore non riproducibile, con `resync: true` |
| `422 UNSUPPORTED_AGGREGATION` | Combinazione non coperta dagli aggregati, con `fallback: "/api/attempts"` |
| `5xx` | Errore reale del servizio o della pipeline; `AUDIT_UNAVAILABLE` per le operazioni sensibili negate se l'audit non è disponibile |

`MOCK_FAILURE` è esclusivamente un errore di test. Il backend reale non deve rispondere con dati fittizi, liste vuote o zeri come ripiego a un errore di acquisizione/query. Le risposte sensibili devono essere non memorizzabili in cache; token e credenziali non devono comparire in URL, errori, log o telemetria. Gestire il correlation ID su REST e SSE secondo lo standard di piattaforma.

### 4.4 Check DB su nodo-online (23 ottobre 2026)

Il dettaglio espone per ogni tentativo un controllo manuale in sola lettura,
`GET /api/attempts/{attemptId}/check-db`. Il frontend e il mock implementano il
contratto OpenAPI `DbCheck`; l'accesso JDBC reale è implementato nel backend
separato `pagopa-node-technical-support-worker`, riusando i datasource
`online-ndp001` e `online-ndp004`. Connettività, permessi e schema effettivo
restano da verificare nell'ambiente di destinazione. Il controllo non riconcilia
la proiezione, non elimina warning, non modifica timeline e non pubblica cambi
di stato.

Il backend deve:

- Risolvere il tentativo disponibile in retention, la coppia PA/NAV, il
  `paymentToken` e il `serviceIdentifier` dai dati server, non da parametri
  modificabili nel browser. Mantenere l'accesso della fase attuale senza
  introdurre privilegi di reveal o nuove capacità IAM.
- Mappare il `serviceIdentifier` esatto a un datasource nodo-online tramite
  configurazione server allowlist, mai interpretarlo come hostname, schema,
  SQL o stringa di connessione. Credenziali read-only e segreti restano server-side.
  La mappa concreta dipende dal deployment e non è definita in questo repository.
- Leggere lo stato logico da `online.position_status_snapshot.status`, usando
  `pa_fiscal_code` e `notice_id` (NAV), e quello del tentativo da
  `online.position_payment_status_snapshot.status`, usando anche `payment_token`.
  Le entità restano distinte anche se gli stati hanno lo stesso nome. Lo schema
  di riferimento è `docs/analysis/online_schema.sql`; verificare schema e
  vincoli effettivi del deployment prima di introdurre query produttive.
- Usare query parametrizzate e indicizzate, timeout limitato e una lettura
  coerente dei due snapshot sul datasource selezionato. Verificare l'univocità
  dei record: in caso di ambiguità non scegliere silenziosamente una riga con
  `LIMIT 1`, non dedurre lo stato dal token più recente e non provare altri DB
  come fallback.
- Restituire gli stati originali delle due FSM, identificativi ammessi,
  `source: "NODO_ONLINE"`, `checkedAt` UTC e gli stati `observed` della
  `projectionRevision` acquisita per il confronto. Le due sorgenti possono
  evolvere durante il controllo: questa revisione non certifica una transazione
  distribuita né un esito di pagamento. La UI mantiene la data del confronto e
  lo marca come da ripetere quando la revisione live non coincide.
- Restituire `null` separatamente per ciascuno snapshot non trovato; l'assenza
  non prova fallimento, pagamento mai esistito o scadenza. Stati non riconosciuti,
  record ambigui e risposte incomplete sono errori espliciti, non coincidenze.
  `404 NOT_FOUND` riguarda invece il tentativo non disponibile nella proiezione;
  `422 DB_SERVICE_MISSING` e `DB_SERVICE_UNCONFIGURED` distinguono servizio
  assente e routing non configurato; `503 DB_UNAVAILABLE` indica guasto/timeout
  DB, senza risposta parziale. Gli altri errori seguono §4.3.
- Impostare `Cache-Control: no-store`. Non esporre token, connection string,
  SQL, payload o ulteriori dati del pagamento nella risposta, errori o log.
  Nessuna persistenza browser del risultato.

Il mock restituisce esclusivamente `SIMULATED`, sempre indicato in UI come
simulazione senza accesso al database. Sono riproducibili coincidenza,
discordanza, record assenti, datasource non configurato e indisponibilità;
vedere `docs/api/mock-usage.md`. Questa simulazione non certifica l'integrazione
con nodo-online.

## 5. Aggregazioni e statistiche

### 5.1 Snapshot e finestre

Gli snapshot overview/ente contengono `snapshotAt`, `projectionRevision`, `window`, `counts`, `logicalStates`, `attemptStates`, `unresolved`, `matrices`, `traffic`, `transitions`, `durations`, `anomalies`, `freshness`.

La finestra è **semiaperta `[from, to)`**, UTC al millisecondo, con `from < to` e durata massima 60 giorni. Default API: ultima ora. I preset UI sono 5, 15 e 30 minuti, 1 ora, 24 ore, 7 e 60 giorni; il frontend li converte in `from`/`to`. `window`, `view` e la selezione del tentativo sono parametri di navigazione UI, non nuovi filtri REST da introdurre.

| Dato | Semantica |
| --- | --- |
| `counts.payments`, `counts.attempts` | Totali correnti in retention, nel perimetro dei filtri; non limitati agli avvii nella finestra |
| `logicalStates[]`, `attemptStates[]` | Distribuzioni correnti separate `{ state, count }`; mantenere i due insiemi di stati e i conteggi zero |
| `unresolved.payments`, `unresolved.attempts` | Coppie con almeno un tentativo selezionato in warning e numero dei tentativi selezionati in warning |
| `matrices.psp`, `matrices.canale` | Righe `{ value, states: [{ state, count }] }` sui tentativi; `value: null` è “Non disponibile” |
| `traffic[]` | `{ bucketStart, startedAttempts, estimatedStarts }`; tentativi avviati nella finestra, con sottoinsieme degli avvii stimati |
| `transitions[]` | `{ bucketStart, entity, state, timestampBasis, count }`; passaggi nella finestra, separati per entità/stato/provenienza |
| `durations[]` | `{ entity, fromState, toState, timestampBasis, samples, averageMs, medianMs, p95Ms }` |
| `anomalies.transitions`, `anomalies.payments` | Transizioni prive di timestamp interpretabile e coppie coinvolte; non tutte le anomalie tecniche del consumer |

Un tentativo senza `attemptStartedAt` contribuisce agli stati, non al traffico. Le transizioni `ANOMALY` non contribuiscono a trend e durate. Una finestra senza eventi restituisce serie vuote/valori zero coerenti, senza sostituire il periodo richiesto.

I bucket del mock sono giornalieri UTC. Il frontend usa i bucket ricevuti e non ricostruisce una distribuzione oraria: granularità e limiti di cardinalità del backend reale sono una decisione esplicita, soprattutto per finestre di pochi minuti.

### 5.2 Durate

- Calcolare i tempi fra transizioni consecutive accettate della stessa entità; includere il campione se la transizione di arrivo è nella finestra.
- Escludere campioni senza entrambi i timestamp e durate negative.
- Separare pagamento logico e tentativo, anche quando `fromState` e `toState` coincidono.
- Classificare come `INFERRED` una durata con almeno un estremo inferito; non mescolarla con `SOURCE_EVENT`.
- Il contratto attuale usa quantili **nearest-rank**: indice `ceil(p * n) - 1`. Per i campioni `[1000, 2000, 10000]` ms, mediana = 2000 ms e p95 = 10000 ms.
- Il frontend mostra attualmente solo le durate `SOURCE_EVENT`, ordinate per p95 decrescente. I valori API devono essere reali, non derivati da una media o stimati dal client.
- Mediana e p95 non sono additivi. Il canale SSE deve fornire `durationSnapshot` autorevole per sostituire le righe; `[]` le azzera. Un'eventuale strategia statistica approssimata richiede una modifica esplicita del contratto e una precisione approvata.

### 5.3 Enti, stazioni e famiglie aggregate

Per ente restituire `paFiscalCode`, `startedAttempts`, `counts`, `logicalStates`, `unresolved`. `startedAttempts` è il traffico della finestra, mentre conteggi e stati mantengono la semantica corrente in retention.

Per stazione restituire i campi della tabella API di §4, includendo la riga `null` quando la stazione non è ancora nota. Se una coppia ha tentativi su stazioni diverse può comparire in più raggruppamenti: non sommare indiscriminatamente i pagamenti delle stazioni come totale distinto dell'ente.

Le famiglie previste dal prodotto sono stato × servizio, stato × PSP, stato × canale, ente × stato ed ente × stazione × tempo. Il contratto mock limita gli aggregati a **una sola dimensione tentativo** tra `serviceIdentifier`, `psp`, `canale`, `stazione`; `stazione` richiede anche `paFiscalCode`. Combinazioni non supportate devono produrre `422`, sia REST sia SSE, non un conteggio parziale.

Le liste tentativi restano disponibili per combinazioni dimensionali multiple. Le famiglie effettivamente materializzate devono coprire anche i filtri accettati dalle risposte aggregate e dalle matrici; se una combinazione non è sostenibile va dichiarata, non calcolata con una scansione nascosta.

Tutti gli aggregati devono essere incrementali, deduplicati tramite `outboxId` e ricostruibili dalla proiezione. Correzioni temporali, completamenti di dimensione e retention devono rimuovere il contributo precedente e applicare quello nuovo una sola volta.

## 6. Aggiornamenti live, revisioni e replay

### 6.1 Scope da supportare

| Scope | Parametri | Uso e contenuto |
| --- | --- | --- |
| `payment` | `paFiscalCode`, `noticeNumber` | Dettaglio: `payment.delta` del solo pagamento autorizzato |
| `payment-list` | `keys` con 1–100 coppie distinte `PA:NAV` | Un solo stream per le chiavi della pagina pagamenti/tentativi; `list.changed`, senza token o righe |
| `creditor-list` | `keys` con 1–100 PA distinte | Un solo stream per gli enti visibili; `list.changed` |
| `overview` | Filtri aggregati e `from`/`to` | `aggregate.delta` della panoramica |
| `creditor` | `paFiscalCode`, filtri compatibili e `from`/`to` | `aggregate.delta` del dettaglio ente; la UI segnala anche che le stazioni sono cambiate |
| `station` | `paFiscalCode`, `stazione`, filtri compatibili e `from`/`to` | Previsto dal contratto e dal client API, ma non sottoscritto dall'attuale vista stazioni |

Autorizzare lo scope e tutte le chiavi prima dell'apertura dello stream. Cataloghi, snapshot, delta e replay devono rispettare lo stesso perimetro, anche dopo riconnessione o cambio autorizzazioni.

### 6.2 Protocollo e payload

Frame SSE: `id` opaco, `event` e `data` JSON. Il client usa `fetch` streaming e header di autenticazione, non credenziali in query string.

- `ready`: scope normalizzato e revisione iniziale; per gli aggregati include la finestra **fissa all'apertura**. Non trasformarla silenziosamente in una finestra mobile.
- `payment.delta`: coppia, revisione e `changes` con `logicalTransitions`, eventuali `logicalTransitionCorrections`, `attemptChanges`, `removedAttemptIds`, `deleted`, eventuale `timelineIncomplete`.
- Ogni modifica tentativo include `attemptId`, `transitions`, `warning`; può aggiungere un `upsert` completo per il nuovo tentativo, oppure una `patch` sparsa e correzioni temporali per un tentativo noto.
- Con upsert, la timeline è già completa: `transitions: []`, nessuna patch o correzione contestuale. La coppia e l'ID devono coincidere con l'envelope.
- La patch ammette solo dimensioni, `attemptStartedAt`, `startTimestampBasis`, `timelineIncomplete`; avvio e base temporale devono essere presenti insieme. Omissione = invariato; `null` = esplicitamente non disponibile.
- Le correzioni `{ index, transition }` sostituiscono un elemento già esistente senza cambiarne lo stato. Vietati indici duplicati, riordini, inserimenti intermedi e rimozioni di singole transizioni.
- `aggregate.delta`: differenze con segno per conteggi, stati, traffico, passaggi, matrici e anomalie; `freshness` aggiornata e `durationSnapshot` completo. Conservare anche le somme `durations.samples/totalMs` previste dal contratto corrente finché non venga versionato.
- `list.changed`: invalidazione della pagina per chiavi sottoscritte; nessun dettaglio pagamento/token. La UI propone di aggiornare senza spostare automaticamente pagina e ordinamento.
- Heartbeat: commenti SSE; il mock usa 15 secondi. Configurare heartbeat, timeout e assenza di buffering sull'intera catena proxy/ingress.

I delta devono bastare a gestire nuovi tentativi, dimensioni completate, timestamp corretti, warning risolti e retention, senza una GET per ogni evento.

### 6.3 Coerenza e ripresa

- Dettaglio e aggregati aprono lo stream prima dello snapshot, accodano gli aggiornamenti e applicano solo revisioni successive allo snapshot.
- Le liste leggono la pagina prima di sottoscrivere le chiavi; confrontano `ready.projectionRevision` con `snapshotRevision` per rilevare modifiche nella finestra tra le due operazioni.
- Il dettaglio applica revisioni contigue della coppia. Duplicati e revisioni già viste non riapplicano variazioni; un salto richiede un unico riallineamento mirato.
- Aggiornamento (10 dicembre 2026): la UI aggregata (panoramica, ente creditore) non richiede più revisioni contigue. Con il backend reale la revisione è globale e gli stream sono filtrati per scope: ogni delta saltava di decine di revisioni e causava un GET dello snapshot al secondo. Ora applica ogni delta con revisione maggiore dell'ultima; i delta non consegnabili devono essere segnalati con chiusura dello stream (`resync-required`) o `replay-expired`. Testo originale: la UI aggregata richiedeva revisioni contigue. Un publisher che omette eventi irrilevanti o coalesca più revisioni globali causerebbe riallineamenti continui: definire revisioni per scope o un protocollo di intervalli compatibile, oppure mantenere la continuità attesa. È una decisione di integrazione, non risolta dal solo contatore globale del mock.
- Alla riconnessione accettare `Last-Event-ID`, legato a identità, scope, filtri e finestra. Gli eventi riprodotti devono mantenere ID stabili e ordine; nel mock `ready` segue il replay.
- Cursore non riproducibile: `410 SSE_CURSOR_EXPIRED` con `resync: true`, quindi nuova sottoscrizione e snapshot mirato. Non esiste un evento server chiamato `replay-expired` o `resync`: il primo è sintetizzato dal client alla gestione del `410`.
- La rimozione di un tentativo produce `removedAttemptIds`; all'ultima scadenza il pagamento viene eliminato con `deleted: true`. Una nuova lettura/sottoscrizione alla risorsa eliminata restituisce `404`.
- Retention e revoca devono impedire che il replay restituisca dati non più consultabili.

Lo storico del mock è limitato a 100 pubblicazioni/5 minuti, cancellato dalla retention e residente in memoria. In produzione servono una politica esplicita di replay, un canale condiviso tra istanze, backpressure e recupero da riavvio; i limiti quantitativi devono essere concordati.

## 7. Pipeline backend non simulata dal mock

### 7.1 Acquisizione e correlazione

Implementare un consumer del Registro Eventi su Event Hubs con consumer group e checkpoint store dedicati.

Ammettere solo messaggi con `esito = CAMBIO_STATO` e prefisso `payment_`, `position_` o `receipt_recipient_`. Escludere eventi di interfaccia, stati RPT/carrello e payload. Non persistere né leggere il payload base64 per ricostruire informazioni mancanti.

> **Aggiornamento 22 ottobre 2026 — destinatario ricevuta.** Gli eventi `receipt_recipient_*` **non** sono più scartati: sono proiettati come **terza entità** (destinatario ricevuta) con FSM a 4 stati (`NOTICE_GENERATED → NOTICE_SENT → {NOTIFIED | NOTICE_PENDING}`, `NOTICE_PENDING → NOTICE_SENT`). Il destinatario è identificato da `(paFiscalCode, noticeNumber)` + `stazione_recipient` (campo `info`); il `paymentToken` non lo identifica. È esposto in `PaymentDetail.recipients[]` ed entra negli aggregati (`recipientStates`, `matrices.recipient`, entità `recipient` in transitions/durations) con retention indipendente a 60 giorni. Questo supera l'esclusione indicata sopra e in AC-06.

| Campo RE ammesso | Destinazione/uso |
| --- | --- |
| `idDominio` | `paFiscalCode` |
| `noticeNumber` | NAV |
| `paymentToken` | Tentativo; necessario per `payment_*`, non atteso per `position_*` |
| `status` | Entità dal prefisso e stato dal suffisso, validato contro l'enum corretto |
| `tipoEvento` | `trigger` quando disponibile |
| `dataOraEvento` | Timestamp di transizione e regole di avvio del tentativo |
| `serviceIdentifier`, `psp`, `stazione`, `canale` | Dimensioni del tentativo, nei messaggi pertinenti |
| `uniqueId` | Deduplica tecnica |

> **Aggiornamento 4 novembre 2026 — direzione delle primitive.** Per `Overview.primitives` e `changes.primitives` il consumer legge dagli eventi di interfaccia `REQ` anche `fruitore` ed `erogatore` (solo per classificare, senza persisterli) e valorizza `direction`: `INBOUND` se `erogatore` è `NodoDeiPagamentiSPC`, `OUTBOUND` se lo è `fruitore`, altrimenti `UNKNOWN`. Non dedurla dal nome della primitiva. La direzione entra nella chiave dei conteggi per minuto e dei delta (`serviceIdentifier`, `primitive`, `direction`); `GET /api/overview/primitive-warnings` resta per primitiva. Il mock simula le parti RE per nome di primitiva.

Non convertire automaticamente `payment_UNKNOWN` in `PAYMENT_UNKNOWN` né introdurre `position_CANCELLED`. Valori non riconosciuti o chiavi indispensabili mancanti devono generare diagnostica tecnica senza modificare proiezione, conteggi o delta di business.

Gli eventi `payment_*` aggiornano esclusivamente il tentativo; gli eventi `position_*` esclusivamente la posizione. Non copiare il mutatore demo che modifica entrambe le entità nella stessa azione.

### 7.2 FSM, tempo e riconciliazione

- Applicare la FSM per entità e percorso documentato, con serializzazione per PA/NAV tramite lock o compare-and-set; mantenere il parallelismo tra coppie diverse.
- Non usare ranking globale degli stati, timestamp o ordine di ricezione per decidere la progressione. Gestire duplicati, no-op e regressioni senza riaprire tentativi terminali.
- Coprire ramo close/PSP, outcome NM3 diretto, risoluzione di `PAYMENT_UNKNOWN`, annulli e percorsi legacy/ricevuta nei limiti delle evidenze della FSM.
- Inferire stati mancanti solo se il percorso è univoco; altrimenti marcare la timeline incompleta e prevedere riconciliazione, senza inventare una storia.
- Convertire `dataOraEvento`, privo di offset e in `Europe/Rome`, usando le regole IANA: prima occorrenza nell'ora autunnale ambigua; spostamento standard in avanti e anomalia tecnica nell'ora primaverile inesistente, come da specifica di prodotto.
- Data assente/invalida: applicare la transizione ammessa con `ANOMALY` e timestamp nullo, senza ripiego sull'ora di accodamento o di elaborazione.
- Fissare l'avvio dall'evento `payment_PAYING`; se osservato prima uno stato successivo, usare la stima prevista dal prodotto. L'evento originario tardivo può correggere avvio/transizioni senza regressione.
- Completare PSP/stazione/canale mancanti quando acquisiti. Un valore non nullo contrastante non sovrascrive quello noto: generare diagnostica tecnica. Propagare anche gli aggiornamenti ammessi di `serviceIdentifier` secondo la regola di acquisizione concordata.
- Ogni modifica visibile, anche solo di dimensioni, timestamp o incompletezza, incrementa la revisione e produce il delta corrispondente. Una ripetizione senza modifica non lo fa.
- Gli annulli di business sono decisi dal Nodo, non da timer dell'osservabilità. La cancellazione per retention è un processo diverso.

### 7.3 Persistenza, inbox/outbox e pubblicazione

Realizzare in una singola transazione: deduplica del messaggio ammesso, aggiornamento della proiezione, append/correzione accettati, revisione e outbox quando esiste una modifica visibile. Confermare il checkpoint Event Hubs solo dopo il commit.

La deduplica usa `uniqueId`; in assenza, il fallback tecnico è `(eventHub, partitionId, sequenceNumber)`. Non sostituisce la validazione FSM: la stessa transizione ripubblicata con timestamp diverso può avere un `uniqueId` diverso.

Il publisher deve gestire retry, acknowledgement e duplicati senza perdere aggiornamenti committati. Usare il delta già scritto nell'outbox, non rileggere ogni pagamento per ogni notifica. Aggiornare gli aggregati una sola volta per `outboxId`, coalescare i delta e distribuire gli aggiornamenti a tutte le istanze SSE.

Servono almeno indici per coppia PA/NAV e token, più indici/read model coerenti con stato, servizio, PSP, canale, ente e stazione. Definire schema DB, cifratura, migrazioni, ricostruzione degli aggregati e processo di riconciliazione; il progetto attuale non li implementa.

## 8. Retention, autorizzazione e audit

### 8.1 Retention

- Ogni tentativo scade indipendentemente a `attemptStartedAt + 60 giorni`. Se l'avvio è assente, usare la prima elaborazione tecnica, senza esporla come avvio funzionale.
- Duplicati, regressioni e modifiche successive non prorogano la scadenza; una correzione attendibile può anticiparla, non estenderla.
- Alla scadenza eliminare token, dati e timeline del tentativo, mantenendo gli altri tentativi della coppia.
- Conservare pagamento e timeline logica finché resta almeno un tentativo; eliminare entrambi all'ultima scadenza.
- Aggiornare conteggi, serie, lookup, cataloghi derivati, cache e stream. Le copie di replay non devono reintrodurre dati scaduti.
- Inbox e outbox inoltrata seguono i 60 giorni previsti dalla specifica; le righe outbox non inoltrate non vanno eliminate silenziosamente. Definire separatamente retention di log, metriche e audit.

### 8.2 Autorizzazione e audit

Sostituire la credenziale e l'identità fisse con il sistema IAM approvato. Verificare autenticazione, perimetro enti e capacità nel backend per REST, cataloghi, cursori, SSE e replay; la guard Angular non costituisce una protezione server.

Il mock registra solo lookup/reveal, in una lista in memoria con hook audit opzionale. Il prodotto richiede anche il tracciamento degli accessi che espongono token: definire copertura di letture ordinarie e stream secondo la policy approvata.

L'audit delle operazioni sensibili deve essere persistente e non contenere il token cercato/rivelato. Il mock usa attore, azione, `attemptId` eventualmente nullo e istante; il backend deve conformarsi allo standard di audit di piattaforma. Per lookup/reveal, audit indisponibile significa operazione negata, non successo non tracciato.

La policy di visibilità token è **bloccante e non univoca nei riferimenti correnti**: vedere D-01. Non adottare implicitamente l'esposizione corrente come autorizzazione di produzione.

## 9. Elementi demo da non implementare come API di business

| Elemento mock | Cosa deve sostituirlo |
| --- | --- |
| `/__mock/control`, `/__mock/audit`, capacità `mockControls`, ruolo amministratore demo | Nessuna esposizione in produzione; harness di test separato dall'API applicativa |
| `resolve`, `scenario`, `createAttempt` | Eventi di cambio stato reali del Nodo; la console non crea tentativi né risolve pagamenti |
| `completeDimensions`, `correctTimestamps` | Acquisizione di dati successivi e riconciliazione autorizzata della proiezione |
| `gap`, `duplicate`, `expireReplay` | Scenari di test per perdita/duplicazione, replay e riallineamento |
| `advanceClock` | Cleanup reale di retention; non un endpoint per cambiare l'orologio o annullare pagamenti |
| `empty`, `failure`, `delay`, `auditFailure`, `freshness` | Condizioni reali del servizio e della pipeline, riproducibili nei test senza controlli demo pubblici |
| Fixture, prefissi sintetici, identificativi deterministici e `MOCK_NOW` | Dati di produzione dalla pipeline; fixture solo nei test |

Non richiedono nuove API di business: selezione del fuso orario, colori/etichette e progressione visuale, tab logici/tentativi, top 10/espansione matrici e durate, formattazione date e persistenza dei filtri nell'URL. Sono logiche UI che dipendono da dati backend corretti, non nuove funzioni server.

Il nome “Operatore autorizzato” e il badge globale “Aggiornamenti live attivi” sono oggi testi statici; vanno collegati alla sessione/stato reale dal frontend. I collegamenti footer con `href="#"` sono segnaposto editoriali, non prova della necessità di endpoint backend dedicati.

## 10. Divergenze e decisioni da chiudere

| ID | Evidenza rilevata | Decisione necessaria |
| --- | --- | --- |
| D-01 | `AGENTS.md` richiede token in chiaro solo ad autorizzati e mascheramento agli altri. La specifica di prodotto, `safeAttempt`, schema `Attempt` e UI attuale espongono invece `tokenDisplay` in chiaro a tutti gli autenticati | Approvare una sola policy di lettura, ricerca e reveal; aggiornare insieme requisiti, OpenAPI, backend, UI e test. Fino ad allora non considerare approvato l'accesso indiscriminato |
| D-02 | README descrive un selettore ruoli non più presente e token mascherati per i lettori; `SessionService` usa una sola identità operatore e non carica `/api/me` | Definire integrazione IAM, contratto sessione/capacità e comportamento alla revoca. La credenziale demo deve sparire dal percorso produttivo |
| D-03 | Descrizione generale OpenAPI dice che il token compare solo nel reveal; `Attempt.tokenDisplay` contiene il token. La guida SSE conserva anche un passaggio che descrive upsert sempre mascherati, contraddetto dal codice | Allineare descrizioni e schemi alla policy D-01, includendo gli upsert SSE. Non affidarsi ai nomi dei campi per classificare i dati sensibili |
| D-04 | Lista e dettaglio invocano automaticamente reveal se il token è vuoto/mascherato; il mock riserva reveal a operatore/admin | Se si adotta il mascheramento per ruolo, evitare il recupero automatico non autorizzato e concordare l'azione UX. Non risolvere estendendo implicitamente i privilegi |
| D-05 | Sviluppo configurato su `http://localhost:8080`; commenti/README descrivono URL relativo e proxy al mock `3001`. `npm start` usa porta `4201`, mentre la guida indica `4200` | Stabilire target reale per ambiente, TLS, routing same-origin o CORS e autenticazione degli stream; allineare configurazione e istruzioni di avvio |
| D-06 | `Me.id` è limitato agli utenti demo, `authentication` è `LOCAL_DEMO_ONLY`, `attemptId` impone `att_` più tre cifre e sequenza | Definire schemi produttivi scalabili e aggiornarli in ogni uso REST/SSE, compresi reveal, patch, rimozioni e lookup |
| D-07 | Cursori invalidati da qualsiasi pubblicazione globale, TTL 5 minuti, storico SSE di 100 eventi/5 minuti | Concordare snapshot/paginazione e replay sostenibili con traffico continuo e deployment multi-istanza |
| D-08 | UI aggregata richiede revisioni contigue; prodotto richiede batch/coalescing e invio solo scoped | Definire sequenziamento compatibile per snapshot/delta/replay prima di introdurre coalescing o filtri di pubblicazione |
| D-09 | Bucket solo giornalieri nel mock; UI offre anche 5/15/30 minuti. Nessun target quantitativo di scala/latency è definito | Approvare granularità, cardinalità, volumi, connessioni simultanee, latenza, disponibilità e limiti; non inventare soglie |
| D-10 | Freschezza impostata manualmente, nessuna formula di ritardo o soglia `CURRENT`/`DELAYED`/`GAP` | Definire misure per partizione, ritardo publisher, casi senza eventi e rilevazione gap |
| D-11 | FSM/analisi segnalano grafie RE e ingressi legacy non confermati; classificazioni di `PAYMENT_SEND_ERROR` e `NOTIFIED` divergono | Verificare campioni reali e versioni Nodo; nessun alias, nuovo stato o esito positivo dedotto in attesa della conferma |
| D-12 | Audit persistente, retention audit/log e copertura degli accessi ordinari non implementati; cataloghi derivati potenzialmente molto grandi | Concordare audit e limiti dei cataloghi; preservare completezza/autorizzazione senza ricorrere a scansioni o troncamenti silenziosi |

Queste decisioni non autorizzano payload, ricevute complete, `transactionId`, `sessionId`, importi o dati del debitore. I soli stati e identificativi ammessi dei destinatari sono inclusi dalla decisione prevalente del 22 ottobre.

## 11. Criteri di accettazione del backend reale

| ID | Verifica richiesta |
| --- | --- |
| AC-01 | Senza credenziali valide REST e SSE sono negati. Un utente limitato a una PA non vede altri enti in liste, cataloghi, lookup, snapshot o replay |
| AC-02 | Una coppia con due tentativi è un solo pagamento; il dettaglio mantiene entrambi, anche dopo il successo del secondo. Lo stato logico segue solo gli eventi `position_*` |
| AC-03 | Un filtro PSP soddisfatto dal primo tentativo e un filtro canale soddisfatto solo dal secondo non selezionano la coppia come se esistesse un unico tentativo corrispondente |
| AC-04 | Tutti i percorsi REST di §4 rispettano il contratto produttivo approvato; `/api/catalog` e `/api/serviceIdentifiers` sono entrambi disponibili e coerenti con il perimetro autorizzato |
| AC-05 | Le pagine rispettano dimensione/ordinamento e non saltano o duplicano righe nello snapshot concordato. Cursori alterati, scaduti o di altro perimetro non producono dati impropri |
| AC-06 | Stati omonimi delle entità restano separati; interfaccia e stati sconosciuti non contaminano proiezione o aggregati. `receipt_recipient_*` è proiettato come **terza entità distinta** (destinatario ricevuta, decisione del 22 ottobre 2026): i suoi stati omonimi (`NOTICE_GENERATED`, `NOTICE_SENT`, `NOTIFIED`) restano separati da quelli di tentativo e posizione |
| AC-07 | Riduplicazione, riconsegna dopo commit/prima del checkpoint e pubblicazione ripetuta non duplicano transizioni, conteggi o revisioni; concorrenza sulla stessa coppia non produce regressioni |
| AC-08 | Evento tardivo di attivazione corregge una stima ammessa senza riportare indietro lo stato; se il percorso è ambiguo resta `timelineIncomplete`, senza stati inventati |
| AC-09 | Data mancante dà `transitionAt: null` e `ANOMALY`, visibile nei conteggi ma esclusa da trend/durate. Testare entrambi i cambi DST di `Europe/Rome` secondo §7 |
| AC-10 | Con intervallo `[from, to)`, evento esattamente a `from` incluso ed esattamente a `to` escluso. Anche i conteggi di stato (pagamenti, tentativi, destinatari), i non risolti, le matrici e le anomalie variano con la finestra: includono solo le entità con almeno una transizione datata (o l'avvio del tentativo) nell'intervallo, con stato corrente; con `live=true` il bordo destro resta aperto. Gli elenchi `/api/payments` e `/api/attempts` con gli stessi `from`/`to` restituiscono le stesse entità dei conteggi. Durata massima 60 giorni verificata lato server |
| AC-11 | Un tentativo con avvio nullo compare negli stati solo se ha altre transizioni datate nell'intervallo, e non nel traffico; un'entità interamente senza data non rientra in nessun intervallo. Gli avvii stimati sono distinguibili e non sommati come un secondo traffico |
| AC-12 | Durate logiche e tentativi, sorgente e inferite, restano distinte; verificare il campione numerico di §5.2, esclusione dei negativi e sostituzione/azzeramento via `durationSnapshot` |
| AC-13 | Completando una dimensione nulla, il contributo passa da “Non disponibile” al codice corretto una volta sola; stato e timeline non vengono alterati. La ripetizione senza modifica è un no-op |
| AC-14 | `PAYMENT_UNKNOWN`/`PAYMENT_SEND_ERROR` producono warning fino alla risoluzione; questa non cancella la storia né implica un annullo deciso dal backend di osservabilità |
| AC-15 | Nuovo tentativo, correzioni e rimozioni sono applicabili dal solo delta contiguo. Snapshot più eventi accodati non perdono né duplicano modifiche; gap richiede un solo riallineamento mirato |
| AC-16 | Replay con `Last-Event-ID` mantiene ID, scope, finestra e ordine anche tra istanze/riavvii secondo la politica approvata; se non riproducibile restituisce `410` e non una continuità apparente |
| AC-17 | Le liste ricevono solo invalidazioni delle chiavi sottoscritte; la tabella stazioni segnala l'aggiornamento senza cambiare automaticamente pagina. Nessuna GET per singolo delta regolare del dettaglio |
| AC-18 | Combinazioni aggregate non supportate producono `422` su REST e SSE; la stessa combinazione resta ricercabile nella lista tentativi |
| AC-19 | Alla scadenza indipendente di un tentativo spariscono token/storia e relativi contributi; gli altri restano. All'ultima scadenza sparisce la coppia. Correzioni e duplicati non estendono i 60 giorni; replay e lookup non recuperano dati scaduti |
| AC-20 | Audit indisponibile nega lookup/reveal senza esporre token; la copertura degli accessi ordinari e il mascheramento rispettano D-01. Errori, cursori, log e telemetria non contengono token o credenziali |
| AC-21 | Arresto e ripartenza del consumer/publisher non perdono dati committati; backlog e guasti sono osservabili. Freschezza distingue elaborazione e pubblicazione reali |
| AC-22 | Query e dashboard usano indici/read model, senza scansione completa sincrona per richiesta. Misurare tempi, volumi e fan-out sui target approvati in D-09, non sui pochi record delle fixture |
| AC-23 | `/__mock/*`, credenziali demo e generatore di fixture non fanno parte del deployment produttivo; nessuna API consente di creare, modificare o risolvere un pagamento dalla console |

I test del mock e del frontend costituiscono casi di riferimento, non dimostrano l'implementazione di persistenza, IAM o pipeline reali. La consegna deve includere test contrattuali REST/SSE contro il backend, integrazione consumer/database/outbox, isolamento autorizzazioni, retention e prove di carico sui target concordati.

## 12. Tracciabilità dell'inventario

Percorsi relativi alla root del progetto; i numeri di riga si riferiscono alla rilevazione.

| Riferimento | Evidenza |
| --- | --- |
| `src/app/core/api/observability-api.service.ts:48-125` | Chiamate REST effettive, cataloghi combinati e apertura SSE |
| `src/app/core/auth/session.service.ts:4-14`; `src/app/core/auth/session.guard.ts:5-8` | Identità/credenziale fisse e guard locale |
| `src/app/models/domain.ts:1-159` | Stati e strutture dati utilizzate dalla UI |
| `src/app/models/time-window.ts:1-62` | Preset, intervallo personalizzato UTC e limite 60 giorni |
| `src/app/features/payments/payments.component.ts:184-282,358-409` | Lookup, paginazione, dipendenza cataloghi e recupero automatico token |
| `src/app/features/payments/payment-detail.component.ts:120-224,291-347` | Stream prima dello snapshot, riallineamento e reveal automatico |
| `src/app/features/overview/overview.component.ts:94-166,263-406` | Andamento, durate e applicazione dei delta con revisione contigua |
| `src/app/features/creditor-entities/creditors.component.ts:120-169,195-239` | Finestra, pagina enti e invalidazioni scoped |
| `src/app/features/creditor-entities/creditor-detail.component.ts:255-318` | Pagina stazioni e aggiornamento snapshot senza rilettura automatica delle stazioni |
| `src/app/core/realtime/payment-reducer.ts:30-88` | Semantica append, patch, upsert, correzioni, rimozioni e revisioni |
| `mocks/model.mjs:10-108,131-186` | Generazione fixture, esposizione `tokenDisplay` e aggregazioni in memoria |
| `mocks/server.mjs:8-39,85-103,146-229` | Ruoli demo, cursori, replay, pubblicazione e cleanup |
| `mocks/server.mjs:246-253,431-519,520-610` | Audit locale, API funzionali e protocollo SSE |
| `docs/api/openapi.json:1759-1905,1499-1596` | Vincoli demo della sessione, catalogo e formato tentativo |
| `src/environments/environment.development.ts:10-13`; `src/environments/environment.ts:9-12`; `package.json:10-16` | Target sviluppo, URL relativo in produzione e comando di avvio |
| `src/app/app.html:17-18,26,34` | Identità/badge statici e link footer segnaposto |
| `mocks/test/rest.test.mjs`, `sse.test.mjs`, `payment-delta.test.mjs`, `regression.test.mjs`, `scenarios.test.mjs` | Casi di riferimento esistenti per contratto e scenari del mock |
