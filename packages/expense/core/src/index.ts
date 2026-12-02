/**
 * Règles de Ra Expense : lecture assistée d'un ticket (sur le texte de l'OCR,
 * sans service payant), barème kilométrique, plafonds, comptes comptables.
 * La base reste la référence pour les calculs enregistrés.
 */

export const CATEGORIES = [
  "meal",
  "hotel",
  "transport",
  "fuel",
  "toll",
  "parking",
  "mileage",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Barème kilométrique simplifié (jusqu'à 5 000 km par an), en euros par km, par puissance fiscale. */
export const MILEAGE_RATES: Record<string, number> = {
  "3": 0.529,
  "4": 0.606,
  "5": 0.636,
  "6": 0.665,
  "7": 0.697,
};

export function mileageCents(km: number, cv: number, rates: Record<string, number>): number {
  if (!(km > 0)) return 0;
  const key = String(Math.min(7, Math.max(3, Math.round(cv))));
  return Math.round(km * (rates[key] ?? 0) * 100);
}

export function overCap(
  category: Category,
  amountCents: number,
  caps: Partial<Record<Category, number>>,
): boolean {
  const cap = caps[category];
  return typeof cap === "number" && amountCents > cap;
}

/** Plan comptable général : 6251 voyages et déplacements, 6256 missions, 6288 divers. */
export function accountFor(category: Category): string {
  if (category === "meal") return "625600";
  if (category === "other") return "628800";
  return "625100";
}

const KEYWORDS: [Category, RegExp][] = [
  ["toll", /p[ée]age|autoroute|aprr|vinci autoroutes|sanef/i],
  ["parking", /parking|stationnement|indigo|saemes/i],
  ["fuel", /carburant|gazole|diesel|sp95|sp98|essence|station|totalenergies|esso|shell|bp /i],
  ["hotel", /h[ôo]tel|nuit[ée]e|ibis|novotel|airbnb|booking/i],
  ["transport", /sncf|tgv|ter |train|taxi|uber|vtc|ratp|m[ée]tro|bus|avion|air france|easyjet/i],
  ["meal", /restaurant|brasserie|caf[ée]|bistro|repas|menu|plat|boulangerie|traiteur/i],
];

export function guessCategory(text: string): Category {
  for (const [cat, re] of KEYWORDS) if (re.test(text)) return cat;
  return "other";
}

const AMOUNT = /(\d{1,6}(?:[ .]\d{3})*[.,]\d{2})(?!\d)/g;

function toCents(s: string): number {
  return Math.round(Number(s.replace(/[ .](?=\d{3}(?:\D|$))/g, "").replace(",", ".")) * 100);
}

function title(s: string): string {
  return s.toLowerCase().replace(/(^|\s|-)\p{L}/gu, (m) => m.toUpperCase());
}

export interface ReceiptGuess {
  amountCents: number | null;
  vatCents: number | null;
  date: string | null;
  merchant: string;
  category: Category;
}

/** Montant TTC, TVA, date, commerçant et catégorie, à partir du texte lu sur le ticket. */
export function extractReceipt(text: string): ReceiptGuess {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let amount: number | null = null;
  let vat: number | null = null;
  for (const l of lines) {
    const found = [...l.matchAll(AMOUNT)].map((m) => toCents(m[1] ?? "0"));
    if (found.length === 0) continue;
    if (/tva|vat/i.test(l)) vat = found[found.length - 1] ?? vat;
    else if (/total|ttc|net [àa] payer|montant/i.test(l))
      amount = found[found.length - 1] ?? amount;
  }
  if (amount === null) {
    const all = lines
      .filter((l) => !/tva|vat/i.test(l))
      .flatMap((l) => [...l.matchAll(AMOUNT)].map((m) => toCents(m[1] ?? "0")));
    amount = all.length ? Math.max(...all) : null;
  }
  let date: string | null = null;
  const fr = /\b(\d{2})[/.-](\d{2})[/.-](\d{2,4})\b/.exec(text);
  const isoM = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoM) date = `${isoM[1]}-${isoM[2]}-${isoM[3]}`;
  else if (fr) {
    const y = (fr[3] ?? "").length === 2 ? `20${fr[3]}` : fr[3];
    date = `${y}-${fr[2]}-${fr[1]}`;
  }
  if (date && Number.isNaN(Date.parse(`${date}T00:00:00Z`))) date = null;
  const first = lines.find((l) => /\p{L}{3,}/u.test(l) && !AMOUNT.test(l));
  AMOUNT.lastIndex = 0;
  return {
    amountCents: amount,
    vatCents: vat,
    date,
    merchant: first ? title(first).slice(0, 120) : "",
    category: guessCategory(text),
  };
}
