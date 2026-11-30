# Ra Devis : conception de la V1

- **Date** : 30/11/2026.
- **Demande de Raouf** : « Lancer Ra Devis ! Ne t'arrête pas tant que tu n'as pas fini de le faire jusqu'au bout. »
- **Statut** : Raouf a demandé de tout faire sans s'arrêter. Les choix métier ci-dessous sont donc **mes propositions**, marquées _mon choix_, faciles à changer après son retour. La mise en production attend son accord (règle du projet).

## 1. Intention

Ra Devis permet de **créer un devis propre en quelques minutes, l'envoyer à un client par un lien, et savoir s'il est accepté**, sans logiciel payant. Les chiffres et les devis à relancer remontent dans le tableau de bord Ra Pilot.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs (V1) :**

- les informations de **ton entreprise**, imprimées sur chaque devis ;
- un **carnet de clients** propre à Ra Devis ;
- **créer, modifier, dupliquer** un devis (lignes, quantités, prix HT, TVA) avec les totaux en direct ;
- **envoyer** un devis : il reçoit son numéro définitif et un **lien public** à transmettre au client (copier, partager) ;
- une **page publique** où le client lit le devis et répond « Bon pour accord » (avec son nom) ou « Refuser » ;
- **PDF** du devis (impression ou enregistrement en PDF), dans l'app et sur la page publique ;
- statuts : brouillon, envoyé, accepté, refusé, expiré ; marquer accepté ou refusé à la main (accord par téléphone) ;
- dans **Ra Pilot** : les devis à relancer dans « À traiter » et une section de chiffres Ra Devis.

**Non-objectifs (V1) :**

- l'envoi d'e-mails par Ra Devis (le lien se partage depuis ton téléphone ou ta messagerie) ;
- la facturation (future app Ra Facture), les acomptes, les remises globales, le logo ;
- la signature électronique avancée (rôle de Ra Sign) ;
- le partage des clients avec Ra CRM (une passerelle viendra avec Ra CRM).

**Anti-objectifs :**

- un total faux d'un centime, ou différent entre l'app, la page publique et le PDF ;
- un devis envoyé qui change après coup (le client doit lire ce qu'on lui a envoyé) ;
- des numéros de devis en double ;
- un client qui voit le devis d'un autre, ou une app qui lit les tables d'une autre ;
- un service payant.

## 3. Approches

- **A, retenue : lien public + PDF, sans e-mail serveur.** Le devis envoyé a un lien unique (jeton de 256 bits, seule l'empreinte est stockée, comme les liens de Ra Budget). Tu le transmets par ta messagerie ; le client répond sur la page. Gratuit, et pas de quota Brevo consommé.
- **B : envoi par e-mail depuis Ra Devis (Brevo).** Écartée pour la V1 : consomme le quota partagé avec Ra Budget (300 par jour) et demande une file d'envoi dédiée. Facile à ajouter ensuite.
- **C : PDF seulement, sans page publique.** Écartée : on ne saurait pas si le devis est accepté, et rien ne remonterait dans Ra Pilot.

## 4. Règles métier (_mes choix_)

- **Montants** en centimes entiers. Prix saisis **HT**.
- **Total d'une ligne** = arrondi(quantité × prix unitaire HT), quantité jusqu'à 3 décimales.
- **TVA** : taux 0 %, 5,5 %, 10 %, 20 %, par ligne. La TVA se calcule **par taux**, sur la somme des lignes de ce taux, arrondie au centime. Total TTC = HT + TVA.
- **Franchise de TVA** (auto-entrepreneur) : réglage de l'entreprise. Si la TVA ne s'applique pas, aucune TVA n'est calculée et le devis porte « TVA non applicable, art. 293 B du CGI ».
- **Numéro** : attribué à l'envoi (pas au brouillon, pour éviter les trous), au format `D-2026-0001`, suite continue par année et par compte.
- **Validité** : 30 jours par défaut (réglable). Un devis envoyé sans réponse après sa date de validité est **expiré** et ne peut plus être accepté par le lien.
- **Figé à l'envoi** : les lignes, les totaux, ton entreprise et le client sont copiés dans le devis au moment de l'envoi. Un devis envoyé ne se modifie plus ; on le duplique pour en faire une nouvelle version.
- **Mentions** imprimées : numéro, dates d'émission et de validité, ton entreprise (nom, adresse, SIRET, TVA intracommunautaire, contact), le client, le détail des lignes, les totaux HT, TVA par taux et TTC, les conditions de paiement, et « Bon pour accord » avec le nom et la date de réponse.
- **À relancer** (tableau de bord) : un devis envoyé, sans réponse, envoyé depuis plus de 7 jours **ou** qui expire dans 7 jours ou moins.

## 5. Architecture

- **Logique pure** : nouveau paquet `@ra/devis-core` (`packages/devis/core`) : totaux, TVA par taux, numéro, statut affiché, validation, relance. Testé avec Vitest.
- **Données** : schéma `devis` (créé vide pendant la restructuration), exposé à l'API. Tables `company`, `clients`, `counters`, `quotes`, `quote_lines`, `quote_links`. RLS : chacun ne lit que les siens. Écritures uniquement par des fonctions `security definer` qui **recalculent les totaux** avec les mêmes règles que `@ra/devis-core` (un test vérifie l'égalité sur des exemples identiques).
- **Page publique** : deux fonctions ouvertes sans compte, `token_view_quote` et `token_respond_quote`, ajoutées volontairement à `security.sql`.
- **Ra Pilot** : passerelle `devis.pilot_dashboard()` (devis à relancer, montant en attente, accepté ce mois, taux d'acceptation sur 90 jours). Le portail la lit seulement si Ra Devis est activée.
- **App** `apps/devis` (Expo, couleur miel) : onglets Devis, Clients, Entreprise ; éditeur ; fiche d'un devis ; page publique `/devis/q/<jeton>` hors connexion. PDF avec `expo-print` (gratuit).
- **Catalogue** : Ra Devis passe de « bientôt » à « disponible ».

## 6. Vérification

- Vitest : totaux, arrondis, TVA par taux, franchise, numéro, statuts, relance, validation.
- SQL (transaction annulée) : droits (personne ne lit les devis d'un autre), totaux serveur identiques aux exemples Vitest, numérotation continue sans doublon, devis figé à l'envoi, lien : lecture, acceptation, refus, expiration, jeton faux, réponse unique ; passerelle Ra Pilot.
- Navigateur : parcours complet en largeur téléphone et ordinateur, sans erreur console.
- Production (migration, exposition du schéma, fusion) seulement avec l'accord de Raouf.

## 7. Retour en arrière

Branche `feat/ra-devis`. La migration ne touche aucune donnée existante ; une migration inverse peut supprimer les tables du schéma `devis`. Le catalogue peut repasser Ra Devis en « bientôt ».
