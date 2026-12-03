# Raggruppamento compatto dei casi non risolti

## Contesto e obiettivo

La matrice attuale mostra tutti i 18 stati del tentativo come colonne. La vista
è completa ma molto larga; inoltre, la lettura dei casi non risolti richiede di
scansionare stati non pertinenti al warning. La nuova vista deve mettere in
primo piano `PAYMENT_UNKNOWN` e `PAYMENT_SEND_ERROR`, lasciando consultabili
tutti gli altri stati senza abbreviarli o rinominarli.

## Comportamento

- **Per PSP** e **Per canale** mantengono una riga per valore, compresa la riga
  `Non disponibile`.
- La vista sintetica mostra le colonne `PAYMENT_UNKNOWN`,
  `PAYMENT_SEND_ERROR`, `Non risolti` e `Totale tentativi`.
- `Totale tentativi` è la somma dei conteggi correnti di tutti i 18 stati nella
  riga; uno stato assente dalla risposta vale zero. I conteggi seguono il
  contratto API: interi non negativi. È un totale di tentativi, non un conteggio
  delle chiamate primitive.
- Ogni riga PSP/canale ha un controllo espandibile che mostra i 18 stati con i
  rispettivi conteggi, usando i codici originali del Nodo. Più righe possono
  restare espanse; ogni controllo apre o chiude solo la propria riga.
- Le righe sono ordinate per `Non risolti` decrescente; a parità, per
  `Totale tentativi` decrescente; a ulteriore parità, per valore in ordine
  crescente tramite confronto binario delle stringhe JavaScript (`<`/`>`),
  indipendente dalla locale. `Non disponibile` è sempre in fondo, a prescindere
  dai conteggi. L'ordinamento precede il limite iniziale di 10 righe;
  **Mostra tutti** compare solo oltre 10 righe ed espone tutte le righe nello
  stesso ordine.
- I link PSP/canale continuano ad aprire i tentativi filtrati per la dimensione
  selezionata.
- **Per destinatario** resta una modalità separata con i quattro stati originali
  del destinatario (`NOTICE_GENERATED`, `NOTICE_SENT`, `NOTICE_PENDING`,
  `NOTIFIED`) mostrati con i codici completi, senza abbreviazioni, traduzioni o
  rinominazioni, e i conteggi già forniti dall'API. Non si applica ai
  destinatari il totale dei tentativi.

## Dati e integrazione

Non sono richieste modifiche API: `matrices.psp` e `matrices.canale` forniscono
già i conteggi per stato, e `matrices.recipient` resta la sorgente della vista
destinatari. Il totale per riga è derivato dalla matrice corrente. Gli
aggiornamenti SSE si riflettono nei riepiloghi e nei dettagli espansi senza
perdere la dimensione selezionata o le espansioni. Se una riga espansa cambia
posizione, resta espansa; se esce dal limite iniziale di 10, lo stato di
espansione resta associato al suo valore e viene riutilizzato se torna visibile.

## Accessibilità e stati della vista

Il controllo di espansione è un pulsante con `aria-expanded` e `aria-controls`;
il nome accessibile identifica dimensione e valore della riga, ad esempio
“Mostra stati per PSP ABI00001”. Gli stati espansi sono indipendenti per
dimensione e vengono conservati quando si passa da PSP a canale e viceversa.
Si mantengono gli stati vuoto, loading ed errore già gestiti dalla pagina,
l'ordinamento e i link esistenti. La visualizzazione di tutti gli stati resta
scorrevole sui dispositivi stretti.

## Verifiche di accettazione

- La somma dei 18 conteggi coincide con `Totale tentativi`, inclusi gli stati
  non-warning; uno stato assente vale zero e un conteggio esplicito zero resta
  zero.
- Il totale `Non risolti` coincide con la somma di
  `PAYMENT_UNKNOWN` e `PAYMENT_SEND_ERROR`.
- Le righe sono ordinate prima per non risolti e poi per tentativi totali.
- Le parità successive seguono il confronto binario JavaScript (`<`/`>`),
  `Non disponibile` è in fondo e il limite 10 si applica dopo l'ordinamento;
  **Mostra tutti** conserva lo stesso ordine.
- L'espansione espone tutti i codici originali e conteggi corretti; i dati
  aggiornati via SSE sono visibili anche a riga aperta, e l'espansione resta
  associata alla riga se l'ordinamento cambia.
- I pulsanti di espansione hanno nomi accessibili specifici per dimensione e
  riga; espansioni PSP e canale sono indipendenti e sopravvivono al cambio vista.
- PSP, canale e destinatario restano modalità distinte; la vista destinatari
  conserva i quattro codici completi (`NOTICE_GENERATED`, `NOTICE_SENT`,
  `NOTICE_PENDING`, `NOTIFIED`) e non riusa i conteggi tentativi.
- Restano funzionanti **Mostra tutti**, la riga `Non disponibile` e i link di
  drill-down per PSP/canale.

## Fuori ambito

Non si aggiungono conteggi di primitive per PSP: il dato concordato è il numero
di tentativi aggregato per stato. Non cambiano il contratto API, le definizioni
degli stati, la retention o i filtri.
