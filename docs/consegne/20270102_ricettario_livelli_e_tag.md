# Ricettario: due elenchi, sottocategorie a livelli, tag

- Migrazioni `20261231000012` (`ricettario_livelli_e_tag`) e `20261231000013` (`ricettario_due_difetti`). Su work con `npm run migra -- --salta 20261201000001 --salta 20261203000002 --conferma`, subito prima di «Approve and deploy».
- Dopo le migrazioni si ripubblica la funzione online: `npm run funzione operazioni-atomiche -- --conferma`. «Salse e conserve» passa nell'elenco delle preparazioni.
- Limite: il nome di una sottocategoria è unico dentro la categoria, a qualunque livello. MEMO a voce propone solo le categorie di partenza.
- Ricerca per livello e più tag, per ingrediente e abbinamenti: passi 2 e 3, non fatti.
