import { setupI18n } from "@ra/i18n";

const fr = {
  soon: {
    kicker: "Bientôt",
    title: "arrive bientôt",
    body: "Ra Devis est en préparation. Ton compte est prêt : tu retrouveras l'app ici dès son ouverture.",
    back: "Retour à Ra Pilot",
    signOut: "Se déconnecter",
  },
};

const en: typeof fr = {
  soon: {
    kicker: "Coming soon",
    title: "is coming soon",
    body: "Ra Devis is on its way. Your account is ready: you'll find the app here as soon as it opens.",
    back: "Back to Ra Pilot",
    signOut: "Sign out",
  },
};

/** Textes de Ra Devis, ajoutés aux textes communs de Ra Pilot (connexion…). */
export const language = setupI18n({ fr, en });
