/**
 * Logique pure de Ra Devis : totaux, TVA, numéros, statuts. Les mêmes règles
 * sont appliquées par la base (devis.*), qui recalcule tout à l'enregistrement.
 * Montants en centimes entiers ; taux de TVA en points de base (2000 = 20 %).
 */

/** Taux de TVA proposés, en points de base. */
export const VAT_RATES = [0, 550, 1000, 2000] as const;
export type VatRate = (typeof VAT_RATES)[number];

export interface QuoteLine {
  label: string;
  /** Jusqu'à 3 décimales. */
  quantity: number;
  unit: string;
  /** Prix unitaire hors taxes, en centimes. */
  unitPriceCents: number;
  vatRate: number;
}

export interface VatPart {
  rate: number;
  baseCents: number;
  vatCents: number;
}

export interface QuoteTotals {
  htCents: number;
  vatByRate: VatPart[];
  vatCents: number;
  ttcCents: number;
}

export type QuoteStatus = "draft" | "sent" | "accepted" | "refused";
export type QuoteState = QuoteStatus | "expired";

/** Quantité en millièmes entiers : évite les erreurs de virgule flottante. */
function milli(quantity: number): number {
  return Math.round(quantity * 1000);
}

/** Division entière arrondie à la moitié supérieure (valeurs positives). */
function roundDiv(numerator: number, denominator: number): number {
  return Math.floor((numerator + denominator / 2) / denominator);
}

/** Total HT d'une ligne : quantité × prix, arrondi au centime. */
export function lineTotal(line: QuoteLine): number {
  return roundDiv(milli(line.quantity) * line.unitPriceCents, 1000);
}

/**
 * Totaux d'un devis. La TVA se calcule par taux, sur la somme des lignes de ce
 * taux, et s'arrondit une seule fois. En franchise de TVA, aucune TVA.
 */
export function quoteTotals(lines: QuoteLine[], vatApplicable: boolean): QuoteTotals {
  const htCents = lines.reduce((s, l) => s + lineTotal(l), 0);
  if (!vatApplicable) return { htCents, vatByRate: [], vatCents: 0, ttcCents: htCents };
  const bases = new Map<number, number>();
  for (const l of lines) {
    if (l.vatRate > 0) bases.set(l.vatRate, (bases.get(l.vatRate) ?? 0) + lineTotal(l));
  }
  const vatByRate = [...bases.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, baseCents]) => ({ rate, baseCents, vatCents: roundDiv(baseCents * rate, 10000) }));
  const vatCents = vatByRate.reduce((s, v) => s + v.vatCents, 0);
  return { htCents, vatByRate, vatCents, ttcCents: htCents + vatCents };
}

/** « D-2026-0001 ». */
export function formatQuoteNumber(year: number, seq: number): string {
  return `D-${year}-${String(seq).padStart(4, "0")}`;
}

/** Statut affiché : un devis envoyé sans réponse expire après sa date de validité. */
export function quoteState(status: QuoteStatus, validUntil: string, today: string): QuoteState {
  return status === "sent" && validUntil < today ? "expired" : status;
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Devis à relancer : envoyé depuis plus de 7 jours, ou qui expire dans 7 jours ou moins. */
export function needsFollowUp(
  quote: { status: QuoteStatus; sentOn: string | null; validUntil: string },
  today: string,
): boolean {
  if (quote.status !== "sent" || quote.sentOn === null) return false;
  if (quote.validUntil < today) return false;
  return quote.sentOn < addDays(today, -7) || quote.validUntil <= addDays(today, 7);
}

export type DraftError =
  | "client_missing"
  | "lines_missing"
  | "label_missing"
  | "quantity_invalid"
  | "price_invalid"
  | "vat_invalid";

/** Ce qui empêche d'envoyer un devis (liste vide : il peut partir). */
export function validateDraft(draft: {
  clientId: string | null;
  lines: QuoteLine[];
}): DraftError[] {
  const errors = new Set<DraftError>();
  if (!draft.clientId) errors.add("client_missing");
  if (draft.lines.length === 0) errors.add("lines_missing");
  for (const l of draft.lines) {
    if (l.label.trim() === "") errors.add("label_missing");
    if (!(milli(l.quantity) > 0)) errors.add("quantity_invalid");
    if (!Number.isInteger(l.unitPriceCents) || l.unitPriceCents < 0) errors.add("price_invalid");
    if (!(VAT_RATES as readonly number[]).includes(l.vatRate)) errors.add("vat_invalid");
  }
  return [...errors];
}

/** « 2000 » → « 20 % », « 550 » → « 5,5 % ». */
export function formatRate(rate: number, lang: "fr" | "en" = "fr"): string {
  const value = (rate / 100).toString();
  return lang === "fr" ? `${value.replace(".", ",")} %` : `${value}%`;
}
