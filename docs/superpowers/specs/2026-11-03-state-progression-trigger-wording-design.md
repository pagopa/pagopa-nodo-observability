# Chiarezza delle cause nella state-progression

## Obiettivo e perimetro

Rendere non ambigue le descrizioni delle transizioni nella state-progression,
distinguendo l'esito KO contenuto nella request di una primitiva da un KO
restituito nella response. Le modifiche riguardano solo le etichette dello
schema consultabile; stati, archi, storico osservato e comportamento runtime
restano invariati.

## Decisioni

- Per `PAYING → INSERTED` sulla posizione, descrivere le cause come
  «Request `closePayment` V1/V2 (PM→Nodo) con `outcome=KO`; annullo di
  validazione `closePaymentV2` su PA OLD senza RPT (request ricevuta, Nodo
  risponde 422 KO); request `sendPaymentResult` V1/V2 (Nodo→PM) con
  `outcome=KO`; request `sendPaymentOutcome` V1/V2 (PSP→Nodo) con
  `outcome=KO` (solo NM3); `mod3CancelV2`: scadenza NMU se tutti i token del
  gruppo sono ancora `PAYMENT_UNKNOWN`».
- Per `PAYING → CANCELLED` sul tentativo, usare «Request `closePayment` V1/V2
  (PM→Nodo) con `outcome=KO`; annullo di validazione `closePaymentV2` su PA
  OLD senza RPT (Nodo response 422 KO)».
- Per `PAYMENT_REFUSED → CANCELLED` e `PAYMENT_SEND_ERROR → CANCELLED` sul
  tentativo, usare «Request `sendPaymentResult` V1/V2 (Nodo→PM) con
  `outcome=KO`».
- Per `PAYING → FAILED` sul tentativo, usare «Request
  `sendPaymentOutcome` V1/V2 (PSP→Nodo) con `outcome=KO`, solo NM3; non è un
  KO della response».
- Per `PAYING_RPT → CANCELLED` sul tentativo, specificare «request
  `closePaymentV2` (PM→Nodo) con `outcome=KO`, percorso PA OLD».
- `outcome` è il campo della request. Un eventuale KO della response PM a
  `sendPaymentResult` è informativo e non è la causa di queste transizioni.
  Il KO della response 422 di `closePaymentV2` nel caso PA OLD senza RPT
  segnala invece l'annullo di validazione: non va confuso con
  `outcome=KO` della request PM→Nodo.
- Applicare queste formulazioni a tutti gli archi indicati, senza cambiare
  stati, transizioni, storico osservato o altre descrizioni.

## Verifiche di accettazione

- Tutte le descrizioni interessate identificano request, primitiva, direzione
  e `outcome=KO` secondo le formulazioni sopra; l'annullo di validazione
  PA OLD senza RPT è distinto dal KO della request e dal KO della response
  che lo segnala.
- I test del modello verificano i testi esatti degli archi indicati e
  confermano che il KO della response PM non compare come causa.
- Stati, transizioni, storico osservato e altre descrizioni restano invariati.
