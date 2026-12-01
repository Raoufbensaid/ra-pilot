/** Textes communs à toutes les apps Ra Pilot (français). */
export const fr = {
  auth: {
    modeCode: "Code par e-mail",
    modePassword: "Mot de passe",
    email: "Adresse e-mail",
    emailPlaceholder: "toi@exemple.fr",
    password: "Mot de passe",
    passwordHint: "8 caractères minimum, avec des lettres et des chiffres.",
    sendCode: "Recevoir un code",
    codeSent: "Code envoyé à {{email}}. Regarde aussi dans tes spams.",
    code: "Code reçu par e-mail",
    verify: "Valider le code",
    resend: "Renvoyer le code",
    changeEmail: "Changer d'adresse",
    signIn: "Se connecter",
    signUp: "Créer mon compte",
    toSignUp: "Pas encore de compte ? Créer un compte",
    toSignIn: "Déjà un compte ? Se connecter",
    forgot: "Mot de passe oublié ?",
    forgotHelp:
      "Connecte-toi avec un code reçu par e-mail, puis choisis un nouveau mot de passe dans ton profil.",
    confirmSignUp: "Pour confirmer ton compte, saisis le code envoyé à {{email}}.",
    notConfigured:
      "Supabase n'est pas encore configuré : remplis le fichier .env de l'app puis relance Expo.",
    activation: {
      title: "Active {{app}}",
      body: "Pour la sécurité de ton compte, confirme que c'est bien toi avant d'activer {{app}}.",
      sendCodeTo: "Recevoir un code à {{email}}",
      confirm: "Confirmer et activer",
      cancel: "Annuler",
      failed: "Activation impossible. Réessaie.",
      checking: "Vérification de ton accès…",
      unreachable: "Impossible de vérifier ton accès. Vérifie ta connexion.",
      retry: "Réessayer",
    },
    errors: {
      invalidCredentials: "E-mail ou mot de passe incorrect.",
      userExists: "Un compte existe déjà avec cet e-mail. Connecte-toi plutôt.",
      weakPassword:
        "Mot de passe trop faible : 8 caractères minimum, avec des lettres et des chiffres.",
      rateLimit: "Trop de demandes. Attends quelques minutes avant de réessayer.",
      badCode: "Code incorrect ou expiré. Demande un nouveau code.",
      invalidEmail: "Cette adresse e-mail n'est pas valide.",
      unknownAccount: "Impossible de se connecter avec cette adresse.",
      network: "Pas de connexion internet. Vérifie ton réseau.",
      generic: "Une erreur est survenue. Réessaie.",
      emailRequired: "Saisis ton adresse e-mail.",
      passwordRequired: "Saisis ton mot de passe.",
      codeRequired: "Saisis le code reçu.",
    },
  },
};

export type CommonMessages = typeof fr;
