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

/** Taux (« 20 % », « 5,5% ») : jamais un montant. */
const RATE = /(?<![\d.,])\d{1,2}(?:[.,]\d{1,2})?\s*%/g;
/** Identifiants de l'entreprise (n° de TVA, SIRET, RCS…) : jamais un montant. */
const COMPANY_ID =
  /intra\s*com|n\s*[°o]\.?\s*(?:de\s*)?tva|tva\s*:\s*fr|siret|siren|\brcs\b|capital/i;
const VAT_WORD = /\btva\b|\bvat\b/i;

function amountsIn(line: string): number[] {
  return [...line.replace(RATE, " ").matchAll(AMOUNT)].map((m) => toCents(m[1] ?? "0"));
}

/** TVA d'une ligne : dans « HT TVA TTC », celle qui vérifie HT + TVA = TTC ; sinon la plus petite. */
function vatOf(found: number[]): number | null {
  for (let i = 0; i + 2 < found.length; i++) {
    const [ht, tva, ttc] = [found[i] ?? 0, found[i + 1] ?? 0, found[i + 2] ?? 0];
    if (Math.abs(ht + tva - ttc) <= 1) return tva;
  }
  return found.length ? Math.min(...found) : null;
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
    .filter((l) => l && !COMPANY_ID.test(l));
  let amount: number | null = null;
  const vats: number[] = [];
  let vatTotal: number | null = null;
  let tableHeader = false;
  for (const l of lines) {
    const found = amountsIn(l);
    const header = tableHeader;
    tableHeader = false;
    if (VAT_WORD.test(l)) {
      if (found.length === 0) {
        tableHeader = /\bht\b|ttc/i.test(l);
        continue;
      }
      const v = vatOf(found);
      if (v === null) continue;
      if (/total/i.test(l)) vatTotal = v;
      else vats.push(v);
    } else if (header && found.length >= 2) {
      const v = vatOf(found);
      if (v !== null) vats.push(v);
    } else if (found.length && /total|ttc|net [àa] payer|montant/i.test(l)) {
      if (/\bht\b/i.test(l) && !/ttc/i.test(l)) continue;
      amount = found[found.length - 1] ?? amount;
    }
  }
  if (amount === null) {
    const all = lines.filter((l) => !VAT_WORD.test(l)).flatMap(amountsIn);
    amount = all.length ? Math.max(...all) : null;
  }
  let vat = vatTotal ?? (vats.length ? vats.reduce((a, b) => a + b, 0) : null);
  if (vat !== null && amount !== null && vat >= amount) vat = null;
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
