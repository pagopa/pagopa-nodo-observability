# Chiarezza degli stati e relazione pagamento-tentativi

Data: 23 ottobre 2026.
Stato: implementato e verificato su frontend e worker; gate Nodo sul ramo
archiviato ancora aperto. Evidenze e limiti nel
[piano di esecuzione](../plans/2026-10-23-payment-state-clarity.md).

## Obiettivo e perimetro approvato

Rendere espliciti ordine per fasi, ramificazioni e relazioni tra pagamento
logico, tentativi e destinatari, con una revisione coordinata di dettaglio,
liste, dashboard e viste ente. Non realizzare un editor o un grafo
interattivo completo. Non modificare IAM, visibilita dei token o accesso
in sola lettura.

Fonti:

- `docs/analysis/Cambiamento di stati-221026-152110.pdf`, pp. 1-4.
- `docs/analysis/Raccordo Cambiamento di stati 221026.md`, in particolare D-01-D-05.
- `docs/spec/FSM stati di pagamento.md`.
- `docs/mockups/03-dettaglio-pagamento.html` e gli altri mockup di lista/dashboard.
- Linee guida frontend fornite per il progetto.

## Decisioni UX

1. Conservare la gerarchia dei mockup: posizione, tentativi, destinatari.
   La progressione non deve piu collegare ogni stato al successivo enum:
   l'ordine degli enum non e una FSM.
2. Mostrare la storia osservata come sequenza delle transizioni fornita
   dal servizio, con ripetizioni, provenienza, trigger e data-ora di ogni
   passaggio. Separare uno schema consultabile dei percorsi documentati:
   nessun nodo possibile rappresenta un evento realmente accaduto.
3. Raggruppare il percorso in fasi visuali: attivazione, prenotazione/notifica
   PSP, esito del pagamento, generazione/archiviazione e consegna ricevuta.
   Le fasi non sostituiscono gli stati del Nodo e non sono filtri API nuovi.
4. Aggiungere un riepilogo posizione-tentativi con collegamenti alle storie
   tramite gli identificativi tecnici gia disponibili. Non attribuire un
   cambio della posizione a un tentativo usando solo timestamp o stato.
5. Usare codice originale e spiegazioni specifiche per entita: accettazione
   PSP non e saldo, archiviazione non e consegna, `NOTIFIED` non prova
   outcome applicativo PA positivo, `FAILED` non e `CANCELLED`.
6. Uniformare descrizioni e ordine per fase in filtri, liste, dashboard ed
   enti. Non creare nuovi KPI, classificazioni finanziarie o totali
   destinatari dedotti dal client.

## Invarianti e limiti

- Posizione identificata da PA/NAV; tentativo da paymentToken, con
  attemptId tecnico per navigazione e aggiornamenti.
- La posizione puo nascere direttamente in `PAYING`.
- Un annullo puo riaprire la posizione in `INSERTED`, non in `CANCELLED`.
- Il percorso con outcome diretto non richiede `PAYMENT_ACCEPTED`.
- La posizione `NOTICE_STORED` non passa a `NOTIFIED`; il tentativo puo
  invece avanzare nella consegna secondo il percorso applicabile.
- Il PDF descrive `NOTICE_STORED -> NOTICE_SENT` sul tentativo, mentre
  grafo e test locali lo considerano terminale. Mostrare la distinzione
  documentale; prima di estendere le possibilita operative del grafo
  servono conferme Nodo sul ramo/versione applicabile.
- La risposta della PA intestataria e le risposte di tutti i destinatari
  sono condizioni diverse. Senza relazione destinatario-tentativo e senza
  completezza del set certificata dal servizio, non assegnare destinatari
  a un token e non visualizzare avanzamenti del tipo "2 di 3".
- I percorsi legacy e gli ingressi non confermati restano visibili come
  tali, senza inventare archi o eventi intermedi.
- Warning solo visuali per gli stati non risolti gia previsti; non aggiungere
  soglie temporali, notifiche esterne o cancellazioni client.
- Retention indipendente per tentativo: i conteggi del dettaglio descrivono
  solo i record disponibili, non tutta la storia del pagamento.

## Architettura

Catalogo semantico e configurazione di presentazione tipizzati per entita,
separati dalla sequenza degli eventi. Componenti condivisi privi di logica
di business rendono badge e percorsi gia preparati. La feature payments
costruisce con funzioni pure e computed i riepiloghi dai dati disponibili.
Si mantengono REST/SSE e il riduttore esistenti, senza migrazioni generalizzate.

Contratto e mock devono essere riallineati alla decisione destinatari gia
presente nella FSM. Questo e un prerequisito d'integrazione, non una
correzione da nascondere con array vuoti o risposte di successo fittizie.
Le specifiche piu vecchie che escludono destinatari o prevedono token
mascherati/capability vanno raccordate alle decisioni piu recenti.

## Accessibilita e accettazione

Stato corrente, osservato, inferito e percorso possibile distinguibili anche
senza colore. Descrizioni disponibili da tastiera e non solo al passaggio
del mouse. Layout tablet/desktop con alternativa testuale ai rami grafici.
Nessun payload evento o esito applicativo PA aggiuntivo.

Accettare solo se sono distinguibili outcome diretto, annullo e nuovo token,
accettazione PSP in attesa di outcome, risoluzione di UNKNOWN, consegna
parziale, posizione archiviata con tentativo notificato, retry, legacy,
date anomale, retention e aggiornamenti SSE.
