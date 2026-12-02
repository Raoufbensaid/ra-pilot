# Ra CRM et Ra Sign V1 : conception

Même socle que Ra Devis : un schéma par app, tables en lecture seule protégées
par la RLS, écritures par des fonctions `security definer` à erreurs codées,
logique pure testée dans un paquet `@ra/<app>-core`, passerelle
`<app>.pilot_dashboard()` vers le tableau de bord Ra Pilot. Aucune dépendance
nouvelle ni service payant.

## Ra CRM : suivre ses clients

### Ce que fait l'app

- **Contacts** : nom, société, e-mail, téléphone, adresse, notes, et un statut
  (prospect, client, inactif). On peut les retirer de la liste (archivés).
- **Journal** : sur chaque contact, on note ce qui s'est passé (appel, e-mail,
  rendez-vous, note), avec la date.
- **Tâches** : des relances datées, liées ou non à un contact, à cocher quand
  c'est fait. L'écran « Aujourd'hui » montre les tâches en retard, du jour et
  à venir.
- **Affaires** : un titre, un montant, un contact, une date prévue et une
  étape (nouveau, proposition, négociation, gagné, perdu). L'écran
  « Affaires » montre le pipeline par étape avec le total de chaque étape.
- **Ra Pilot** : tâches en retard ou du jour dans « À traiter » ; pipeline
  ouvert, affaires gagnées ce mois et tâches en retard dans une section Ra CRM.

### Règles

- Montants en centimes entiers.
- Une affaire passée à « gagné » ou « perdu » reçoit sa date de clôture ; si
  elle revient à une étape ouverte, la date est effacée.
- Une affaire gagnée fait passer son contact au statut « client ».
- Une tâche est « en retard » si sa date est passée et qu'elle n'est pas faite.

## Ra Sign : faire signer des documents en ligne

### Ce que fait l'app

- **Nouvelle demande** : on choisit un PDF (10 Mo au plus), on donne un titre,
  le nom (et l'e-mail, facultatif) de la personne qui signe, un message et une
  date limite. La demande part tout de suite : on reçoit un lien à transmettre.
- **Page de signature** (`/sign/s/<lien>`, sans compte) : la personne lit le
  document, coche « J'ai lu le document et je l'accepte », écrit son nom,
  dessine sa signature et signe ; ou elle refuse, avec un motif facultatif.
- **Preuve** : au moment de la signature sont enregistrés le nom écrit, le
  dessin, la date et l'heure, l'adresse IP et le navigateur. L'empreinte
  SHA-256 du PDF, calculée à l'envoi, prouve que le document n'a pas changé.
  Un **certificat de signature** imprimable (PDF) réunit ces éléments.
- **Suivi** : en attente, signé, refusé, annulé, expiré. On peut copier ou
  partager le lien, en créer un nouveau (l'ancien ne marche plus), annuler une
  demande ou la supprimer.
- **Ra Pilot** : demandes à relancer dans « À traiter » ; demandes en attente
  et documents signés ce mois dans une section Ra Sign.

### Stockage

- Bucket privé `sign-documents`, un dossier par compte (`<user_id>/…`), PDF
  seulement, 10 Mo au plus. Seul le propriétaire lit, dépose et supprime.
- La personne qui signe lit le PDF par un lien de lecture temporaire créé par
  le propriétaire à l'envoi (valable jusqu'à 30 jours après la date limite),
  rendu seulement à qui a le lien de signature.

## Choix faits sans Raouf (à valider)

1. CRM : une affaire gagnée passe le contact en « client ».
2. CRM : Ra CRM et Ra Devis restent séparés (pas de partage des clients), pour
   respecter l'isolation entre apps ; une passerelle nommée pourra venir.
3. Sign : un seul signataire par demande, pas de brouillon (la demande part à
   la création), pas d'e-mail envoyé par l'app (on transmet le lien soi-même).
4. Sign : date limite par défaut à 14 jours ; à relancer si envoyée depuis plus
   de 7 jours ou si la date limite est dans 3 jours ou moins.
5. Sign : signature électronique simple (nom écrit + dessin + traces), sans
   certificat qualifié : suffisante pour un devis, un bon de commande ou un
   accord simple, pas pour un acte qui exige une signature qualifiée.
6. Sign : le PDF signé n'est pas modifié ; la preuve est le certificat à part.
7. Sign : envoi de PDF depuis le navigateur (ordinateur ou app installée sur le
   téléphone), pas encore depuis Expo Go.
