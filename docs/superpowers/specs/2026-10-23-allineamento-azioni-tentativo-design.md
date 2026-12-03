# Allineamento azioni del tentativo

## Obiettivo

Visualizzare i controlli **Check DB** e **Recupera tentativo da RE** affiancati nella scheda del tentativo, mantenendoli accessibili e senza cambiare la logica o l'ordine delle operazioni.

## Soluzione

Rendere disponibile nel componente Check DB uno slot di contenuto per l'azione aggiuntiva del tentativo. Il componente racchiude il proprio pulsante e il contenuto proiettato in un gruppo semantico `role="group"` con nome accessibile **"Azioni diagnostiche del tentativo"**, Flexbox, spazio tra i controlli e `flex-wrap: wrap`. Solo i pulsanti appartengono alla riga; l'avviso per `serviceIdentifier` assente, loading, errori e risultati Check DB restano fuori dal gruppo e dopo la riga nel flusso del documento. Il pulsante RE continua a essere dichiarato nel dettaglio pagamento e mantiene handler e stato disabled.

## Alternative considerate

- **Slot di azione nel componente Check DB con riga Flexbox responsiva (scelta approvata):** tiene insieme soltanto i controlli, senza rendere flex item i risultati diagnostici; non richiede un breakpoint arbitrario.
- **Griglia con breakpoint:** consente colonne esplicite ma introduce una soglia di layout non necessaria.
- **Spostare entrambi i pulsanti nel componente padre:** altera la responsabilità del componente Check DB senza un beneficio funzionale.

## Verifica

Aggiungere un test d'integrazione che selezioni il gruppo con `getByRole('group', { name: 'Azioni diagnostiche del tentativo' })`, verifichi che contenga entrambi i pulsanti **Check DB** e **Recupera tentativo da RE**, e che il pulsante RE mantenga lo stato disabled previsto. Aggiungere/aggiornare test del componente Check DB per service identifier assente, loading, errore e risultato, verificando in ciascun caso che il contenuto compaia dopo il gruppo azioni e ne sia un fratello, non un discendente. Verificare nel CSS renderizzato `flex-wrap: wrap`. In una verifica browser manuale a viewport di 320 CSS px, controllare con `getBoundingClientRect()` che i due pulsanti abbiano coordinate `top` diverse e che ogni output Check DB abbia `top >= group.bottom`, non sia discendente del gruppo e resti visibile sotto di esso, senza breakpoint espliciti. Mantenere gli altri test esistenti e verificare poi il test Angular mirato, lint e build.
