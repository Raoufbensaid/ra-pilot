/**
 * Règles de Ra Support partagées par l'écran et les tests. Le « classement
 * intelligent » et les suggestions sont des règles déterministes (mots-clés,
 * mots communs) : aucune API payante, aucun envoi de données à l'extérieur.
 */

export const STATUSES = ["new", "open", "pending", "solved", "closed"] as const;
export type TicketStatus = (typeof STATUSES)[number];
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const CATEGORIES = ["question", "billing", "account", "bug", "feature", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Sla = Record<Priority, number>;

/** Texte sans accents, en minuscules, avec des espaces autour. */
function normalize(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

const STOP = new Set(
  (
    "les des une est ma mon mes ton tes ses son sa ta pas plus rien que qui quoi dans pour par sur avec " +
    "sans mais ou et je tu il elle on nous vous ils elles ce cet cette ces au aux du de la le un " +
    "bonjour merci svp quand comment pourquoi aurai faire fait etre avoir tout tous tres bien " +
    "the and for are was you your our with this that have has not but from can how what when why " +
    "hello thanks please does voir"
  ).split(" "),
);

/** Mots significatifs (sans accents ni pluriel simple). */
export function tokens(text: string): string[] {
  return normalize(text)
    .trim()
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
}

const CATEGORY_WORDS: [Category, string[]][] = [
  [
    "billing",
    [
      "factur",
      "rembours",
      "paiement",
      "payer",
      "preleve",
      "prelevement",
      "abonnement",
      "tarif",
      "invoice",
      "refund",
      "charged",
      "payment",
      "billing",
      "subscription",
    ],
  ],
  [
    "account",
    [
      "mot de passe",
      "connexion",
      "connecter",
      "identifiant",
      "mon compte",
      "password",
      "login",
      "log in",
      "sign in",
      "account",
    ],
  ],
  [
    "bug",
    [
      "panne",
      "bug",
      "erreur",
      "marche pas",
      "ne marche",
      "fonctionne pas",
      "plante",
      "crash",
      "broken",
      "error",
      "not working",
      "does not work",
      "doesn t work",
    ],
  ],
  [
    "feature",
    [
      "suggestion",
      "idee",
      "ameliorer",
      "ajouter",
      "fonctionnalite",
      "feature",
      "would be nice",
      "could you add",
    ],
  ],
];
const URGENT = [
  "urgent",
  "bloque",
  "panne",
  "critique",
  "asap",
  "immediately",
  "down",
  "blocked",
  "critical",
];
const HIGH = [
  "rembours",
  "preleve",
  "deux fois",
  "double",
  "impossible",
  "twice",
  "refund",
  "cannot",
  "can t",
];

/** Catégorie et priorité proposées pour une nouvelle demande. */
export function classify(
  subject: string,
  body: string,
): { category: Category; priority: Priority } {
  const text = normalize(`${subject} ${body}`);
  const has = (w: string) => text.includes(w.includes(" ") ? ` ${w} ` : ` ${w}`);
  const category = CATEGORY_WORDS.find(([, words]) => words.some(has))?.[0] ?? "question";
  const priority: Priority = URGENT.some(has) ? "urgent" : HIGH.some(has) ? "high" : "normal";
  return { category, priority };
}

function rank<T extends { id: string; title: string; body: string }>(
  query: string,
  items: T[],
  max: number,
): T[] {
  const q = new Set(tokens(query));
  if (!q.size) return [];
  return items
    .map((item) => {
      const title = new Set(tokens(item.title));
      const body = new Set(tokens(item.body));
      let score = 0;
      for (const w of q) score += (title.has(w) ? 2 : 0) + (body.has(w) ? 1 : 0);
      return { item, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.item);
}

/** Articles d'aide les plus proches du texte (3 au plus). */
export const suggestArticles = <T extends { id: string; title: string; body: string }>(
  query: string,
  articles: T[],
) => rank(query, articles, 3);

/** Réponses types les plus proches du texte (3 au plus). */
export const suggestMacros = <T extends { id: string; title: string; body: string }>(
  query: string,
  macros: T[],
) => rank(query, macros, 3);

/** Échéance de première réponse selon la priorité (minutes). */
export function slaDue(createdAt: string, priority: Priority, sla: Sla): string {
  return new Date(Date.parse(createdAt) + sla[priority] * 60000).toISOString();
}

/** État du délai de première réponse. */
export function slaState(
  due: string | null,
  firstResponseAt: string | null,
  now: string,
): "ok" | "soon" | "breached" | "met" | "none" {
  if (!due) return "none";
  if (firstResponseAt) return firstResponseAt <= due ? "met" : "breached";
  const left = Date.parse(due) - Date.parse(now);
  if (left < 0) return "breached";
  return left <= 30 * 60000 ? "soon" : "ok";
}
