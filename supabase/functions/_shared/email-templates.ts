/**
 * Modèles des e-mails de Ra Budget, en français, dans le style de l'e-mail
 * de code de connexion. Module pur (sans Deno ni réseau) : testé avec Vitest.
 */

export interface OutboxEmail {
  kind: string;
  payload: Record<string, unknown>;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** 123456 → « 1 234,56 € ». */
export function formatEuros(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const euros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const rest = (abs % 100).toString().padStart(2, "0");
  return `${sign}${euros},${rest} €`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function str(payload: Record<string, unknown>, key: string, fallback = ""): string {
  const v = payload[key];
  return typeof v === "string" ? v : fallback;
}

function cents(payload: Record<string, unknown>, key: string): number {
  const v = payload[key];
  return typeof v === "number" ? v : 0;
}

function token(payload: Record<string, unknown>): string {
  const t = str(payload, "token");
  if (!t) throw new Error("missing_token");
  return encodeURIComponent(t);
}

interface Parts {
  subject: string;
  title: string;
  /** Paragraphes en texte brut (échappés pour le HTML). */
  lines: string[];
  /** Bouton facultatif : sans lien, l'e-mail est seulement informatif. */
  button?: string;
  url?: string;
  footer: string;
}

function layout(p: Parts): RenderedEmail {
  const paragraphs = p.lines
    .map((l) => `<p style="margin: 0 0 12px;">${escapeHtml(l)}</p>`)
    .join("\n  ");
  // Charte du portfolio : fond porcelaine, carte blanche, bouton ardoise.
  // Space Grotesk si la messagerie l'a, sinon la police du système.
  const font = `'Space Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
  const button =
    p.url && p.button
      ? `<p style="margin: 24px 0 20px;"><a href="${escapeHtml(p.url)}" style="display: inline-block; background: #2A2F3D; color: #FFFFFF; text-decoration: none; font-weight: 500; font-size: 15px; line-height: 50px; padding: 0 24px; border-radius: 14px; border-bottom: 5px solid #141822;">${escapeHtml(p.button)}</a></p>`
      : "";
  const link = p.url
    ? `<p style="color: #6E7586; font-size: 12px; word-break: break-all; margin: 16px 0 0;">${escapeHtml(p.url)}</p>`
    : "";
  const html = `<div style="background: #EEF0F4; padding: 24px 12px; font-family: ${font};">
<div style="max-width: 440px; margin: 0 auto; background: #FFFFFF; border-radius: 20px; border-bottom: 6px solid #D9DDE6; padding: 28px 24px; color: #161922;">
  <p style="margin: 0 0 16px; font-size: 15px; font-weight: 500; color: #161922;"><span style="display: inline-block; width: 32px; height: 32px; line-height: 32px; text-align: center; border-radius: 9px; background: #BDEBDC; color: #0B6B52; font-weight: 600; margin-right: 10px;">&lsaquo; &rsaquo;</span>Ra Budget</p>
  <h1 style="font-size: 26px; line-height: 1.05; font-weight: 300; letter-spacing: -0.03em; margin: 0 0 16px; color: #161922;">${escapeHtml(p.title)}</h1>
  <div style="font-size: 15px; line-height: 1.6; color: #4B5263;">
  ${paragraphs}
  </div>
  ${button}
  <p style="color: #6E7586; font-size: 13px; margin: 0;">${escapeHtml(p.footer)}</p>
  ${link}
</div>
</div>`;
  const action = p.url && p.button ? ["", `${p.button} : ${p.url}`] : [];
  const text = [p.title, "", ...p.lines, ...action, "", p.footer].join("\n");
  return { subject: p.subject, html, text };
}

/** « on te doit 150,00 € », « tu dois 30,00 € » ou « tu es à l'équilibre ». */
function balanceText(amount: number): string {
  if (amount > 0) return `on te doit ${formatEuros(amount)}`;
  if (amount < 0) return `tu dois ${formatEuros(-amount)}`;
  return "tu es à l'équilibre";
}

/** Construit l'e-mail à partir d'une ligne de la file d'envoi. */
export function renderEmail(email: OutboxEmail, siteUrl: string): RenderedEmail {
  const site = siteUrl.replace(/\/+$/, "");
  const p = email.payload ?? {};
  const team = str(p, "team_name", "ta Team");

  switch (email.kind) {
    case "team_invitation": {
      const inviter = str(p, "inviter");
      return layout({
        subject: `Invitation dans la Team « ${team} »`,
        title: `Rejoins la Team « ${team} »`,
        lines: [
          inviter
            ? `${inviter} t'invite à partager les dépenses de la Team « ${team} » sur Ra Budget.`
            : `Tu es invité·e à partager les dépenses de la Team « ${team} » sur Ra Budget.`,
          "Connecte-toi avec cette adresse e-mail pour accepter ou refuser l'invitation.",
        ],
        button: "Voir l'invitation",
        url: `${site}/invite/${token(p)}`,
        footer:
          "Ce lien est valable 7 jours. Si tu ne connais pas cette personne, ignore simplement cet e-mail.",
      });
    }
    case "approve_expense": {
      const title = str(p, "title", "Dépense");
      const name = str(p, "name");
      const payer = str(p, "payer");
      return layout({
        subject: `Valide la dépense « ${title} » (${team})`,
        title: p.corrected === true ? "Une dépense a été corrigée" : "Une dépense à valider",
        lines: [
          name ? `Bonjour ${name},` : "Bonjour,",
          p.corrected === true
            ? `La dépense « ${title} » de la Team « ${team} » a été corrigée. Vérifie la nouvelle version.`
            : `Une dépense de la Team « ${team} » te concerne : « ${title} »${payer ? `, payée par ${payer}` : ""}.`,
          `Total : ${formatEuros(cents(p, "total_cents"))} — ta part : ${formatEuros(cents(p, "share_cents"))}.`,
          "Ouvre le lien pour la valider ou signaler une erreur. Pas besoin de compte.",
        ],
        button: "Voir la dépense",
        url: `${site}/t/${token(p)}`,
        footer:
          "Ce lien ne sert qu'une fois et reste valable 7 jours. Ne le transfère pas : il agit en ton nom.",
      });
    }
    case "approval_requested": {
      const title = str(p, "title", "Dépense");
      const teamId = encodeURIComponent(str(p, "team_id"));
      const expenseId = encodeURIComponent(str(p, "expense_id"));
      return layout({
        subject: `Dépense à valider : « ${title} » (${team})`,
        title: p.corrected === true ? "Une dépense a été corrigée" : "Une dépense à valider",
        lines: [
          `La dépense « ${title} » de la Team « ${team} » attend ta validation.`,
          `Total : ${formatEuros(cents(p, "total_cents"))} — ta part : ${formatEuros(cents(p, "share_cents"))}.`,
        ],
        button: "Ouvrir dans Ra Budget",
        url: `${site}/teams/${teamId}/expenses/${expenseId}`,
        footer: "Tu reçois cet e-mail parce que tu participes à cette Team.",
      });
    }
    case "approve_settlement": {
      const name = str(p, "name");
      return layout({
        subject: `Valide le bilan de la Team « ${team} »`,
        title: "Le bilan est prêt",
        lines: [
          name ? `Bonjour ${name},` : "Bonjour,",
          `La Team « ${team} » demande la clôture des comptes. Total des dépenses : ${formatEuros(cents(p, "total_cents"))}.`,
          `D'après ce bilan, ${balanceText(cents(p, "balance_cents"))}.`,
          "Ouvre le lien pour vérifier le bilan et les virements proposés, puis valide-le ou signale un problème. Pas besoin de compte.",
        ],
        button: "Voir le bilan",
        url: `${site}/t/${token(p)}`,
        footer:
          "Ce lien ne sert qu'une fois et reste valable 7 jours. Ne le transfère pas : il agit en ton nom.",
      });
    }
    case "settlement_requested": {
      return layout({
        subject: `Bilan à valider : Team « ${team} »`,
        title: "Le bilan est prêt",
        lines: [
          `La Team « ${team} » demande la clôture des comptes. Total des dépenses : ${formatEuros(cents(p, "total_cents"))}.`,
          `D'après ce bilan, ${balanceText(cents(p, "balance_cents"))}. Vérifie-le et valide-le dans Ra Budget.`,
        ],
        button: "Ouvrir dans Ra Budget",
        url: `${site}/teams/${encodeURIComponent(str(p, "team_id"))}`,
        footer: "Tu reçois cet e-mail parce que tu participes à cette Team.",
      });
    }
    case "repayment_due": {
      const to = str(p, "to_name", "un membre");
      const amount = formatEuros(cents(p, "amount_cents"));
      const name = str(p, "name");
      const guest = p.guest === true;
      return layout({
        subject: `Tu dois ${amount} à ${to} (${team})`,
        title: "Le bilan est validé",
        lines: [
          name ? `Bonjour ${name},` : "Bonjour,",
          `Tout le monde a validé le bilan de la Team « ${team} ». Pour solder les comptes, tu dois envoyer ${amount} à ${to}.`,
          guest
            ? `Envoie-lui l'argent par le moyen de ton choix (virement, espèces…). ${to} confirmera la réception.`
            : `Envoie-lui l'argent par le moyen de ton choix, puis indique-le dans Ra Budget. ${to} confirmera la réception.`,
        ],
        button: guest ? undefined : "Ouvrir dans Ra Budget",
        url: guest ? undefined : `${site}/teams/${encodeURIComponent(str(p, "team_id"))}`,
        footer: "Tu reçois cet e-mail parce que tu participes à cette Team.",
      });
    }
    case "confirm_receipts": {
      const total = formatEuros(cents(p, "total_remaining_cents"));
      const name = str(p, "name");
      const raw = Array.isArray(p.lines) ? p.lines : [];
      const lines = raw
        .filter((l): l is Record<string, unknown> => typeof l === "object" && l !== null)
        .map((l) => {
          const from = str(l, "from_name", "Un membre");
          const declared =
            cents(l, "declared_cents") > 0 ? ` (${from} indique te l'avoir envoyé)` : "";
          return `• ${from} : ${formatEuros(cents(l, "remaining_cents"))}${declared}`;
        });
      return layout({
        subject: `Confirme les ${total} que tu dois recevoir (${team})`,
        title: "Confirme ce que tu as reçu",
        lines: [
          name ? `Bonjour ${name},` : "Bonjour,",
          `Pour solder la Team « ${team} », tu dois recevoir ${total} au total :`,
          ...lines,
          "Quand l'argent est arrivé, ouvre le lien : tu peux tout confirmer d'un coup, ou personne par personne, même en partie.",
        ],
        button: "Confirmer ce que j'ai reçu",
        url: `${site}/t/${token(p)}`,
        footer:
          "Ce lien ne sert qu'une fois et reste valable 7 jours. S'il reste quelque chose à recevoir, tu en recevras un nouveau.",
      });
    }
    case "confirm_repayment": {
      const from = str(p, "from_name", "Un membre");
      const declared = cents(p, "declared_cents");
      const name = str(p, "name");
      return layout({
        subject: `As-tu reçu l'argent de ${from} ? (${team})`,
        title: "Confirme ce que tu as reçu",
        lines: [
          name ? `Bonjour ${name},` : "Bonjour,",
          `Pour solder la Team « ${team} », ${from} doit te rembourser ${formatEuros(cents(p, "amount_cents"))}. Reste à recevoir : ${formatEuros(cents(p, "remaining_cents"))}.`,
          ...(declared > 0 ? [`${from} indique t'avoir envoyé ${formatEuros(declared)}.`] : []),
          "Quand l'argent est arrivé, ouvre le lien et indique le montant reçu, même partiel.",
        ],
        button: "Confirmer la réception",
        url: `${site}/t/${token(p)}`,
        footer:
          "Ce lien ne sert qu'une fois et reste valable 7 jours. Après une réception partielle, tu en recevras un nouveau pour le reste.",
      });
    }
    case "repayment_declared": {
      const from = str(p, "from_name", "Un membre");
      const amount = formatEuros(cents(p, "amount_cents"));
      return layout({
        subject: `${from} indique t'avoir envoyé ${amount} (${team})`,
        title: "Un remboursement est en route",
        lines: [
          `${from} indique t'avoir envoyé ${amount} pour la Team « ${team} ».`,
          "Quand tu l'as bien reçu, confirme-le dans Ra Budget : seule ta confirmation compte.",
        ],
        button: "Ouvrir dans Ra Budget",
        url: `${site}/teams/${encodeURIComponent(str(p, "team_id"))}`,
        footer: "Tu reçois cet e-mail parce que tu participes à cette Team.",
      });
    }
    default:
      throw new Error("unknown_kind");
  }
}
