# Ra Sign

- **Code** : `apps/sign` (`@ra/sign-app`), logique pure dans `packages/sign/core` (`@ra/sign-core`).
- **Web** : https://ra-pilot.pages.dev/sign/ ; page de signature publique `/sign/s/<jeton>`.
- **Couleur** : pervenche (#B4C3FF).
- **Données** : schéma `sign` (`requests`, `request_links`) et bucket privé `sign-documents` (PDF, 10 Mo, un dossier par compte), migration `20261203110000_sign.sql`, test `supabase/tests/sign/sign.sql`.
- **Conception** : [../superpowers/specs/2026-12-01-ra-sign-crm-design.md](../superpowers/specs/2026-12-01-ra-sign-crm-design.md).

## Ce que fait l'app

- **Nouvelle demande** : un PDF (envoyé depuis le navigateur), un titre, l'expéditeur, la personne qui signe, un message, une date limite. La demande part tout de suite avec un lien à transmettre.
- **Page de signature** (sans compte) : lecture du PDF, case « J'ai lu le document et je l'accepte », nom écrit, signature dessinée ; ou refus avec un motif.
- **Preuve** : nom, dessin, date et heure, adresse IP et navigateur, empreinte SHA-256 du PDF calculée à l'envoi ; **certificat de signature** imprimable.
- **Suivi** : en attente, signé, refusé, annulé, expiré ; copier ou partager le lien, nouveau lien, annulation, suppression (avec le PDF).
- **Ra Pilot** : `sign.pilot_dashboard()` donne les demandes à relancer et les chiffres de la section Ra Sign.

## Règles

- Le lien de signature ne s'affiche qu'à sa création ; seule son empreinte est gardée en base.
- La personne qui signe lit le PDF par un lien de lecture temporaire créé à l'envoi (valable jusqu'à 30 jours après la date limite).
- Signature électronique simple : pas de certificat qualifié.
