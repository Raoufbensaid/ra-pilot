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
  /** Date facultative de la ligne (« AAAA-MM-JJ »), pour distinguer les lignes. */
  date?: string | null;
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
  | "vat_invalid"
  | "date_invalid";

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
    if (l.date != null && !isValidIso(l.date)) errors.add("date_invalid");
  }
  return [...errors];
}

/** « 2000 » → « 20 % », « 550 » → « 5,5 % ». */
export function formatRate(rate: number, lang: "fr" | "en" = "fr"): string {
  const value = (rate / 100).toString();
  return lang === "fr" ? `${value.replace(".", ",")} %` : `${value}%`;
}

/** Unité d'une ligne : le code est imprimé sur le devis (« 2,5 h »). */
export interface Unit {
  code: string;
  fr: string;
  en: string;
}

/** Unités proposées dans l'éditeur, des plus courantes aux plus rares. */
export const UNITS: readonly Unit[] = [
  { code: "u", fr: "Unité (u)", en: "Unit (u)" },
  { code: "pce", fr: "Pièce (pce)", en: "Piece (pce)" },
  { code: "forfait", fr: "Forfait", en: "Flat rate (forfait)" },
  { code: "h", fr: "Heure (h)", en: "Hour (h)" },
  { code: "demi-jour", fr: "Demi-journée", en: "Half day (demi-jour)" },
  { code: "jour", fr: "Jour", en: "Day (jour)" },
  { code: "sem.", fr: "Semaine (sem.)", en: "Week (sem.)" },
  { code: "mois", fr: "Mois", en: "Month (mois)" },
  { code: "an", fr: "An", en: "Year (an)" },
  { code: "lot", fr: "Lot", en: "Batch (lot)" },
  { code: "ens.", fr: "Ensemble (ens.)", en: "Set (ens.)" },
  { code: "m", fr: "Mètre (m)", en: "Metre (m)" },
  { code: "ml", fr: "Mètre linéaire (ml)", en: "Linear metre (ml)" },
  { code: "m²", fr: "Mètre carré (m²)", en: "Square metre (m²)" },
  { code: "m³", fr: "Mètre cube (m³)", en: "Cubic metre (m³)" },
  { code: "km", fr: "Kilomètre (km)", en: "Kilometre (km)" },
  { code: "kg", fr: "Kilogramme (kg)", en: "Kilogram (kg)" },
  { code: "t", fr: "Tonne (t)", en: "Tonne (t)" },
  { code: "L", fr: "Litre (L)", en: "Litre (L)" },
  { code: "page", fr: "Page", en: "Page (page)" },
  { code: "mot", fr: "Mot", en: "Word (mot)" },
];

/** Libellé d'une unité ; une ancienne unité saisie librement reste telle quelle. */
export function unitLabel(code: string, lang: "fr" | "en" = "fr"): string {
  const unit = UNITS.find((u) => u.code === code);
  return unit ? unit[lang] : code;
}

/** Vraie date du calendrier, entre 2000 et 2100, au format « AAAA-MM-JJ ». */
function isValidIso(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/**
 * Date de ligne tapée à la main : « 30/11/2026 », « 3-1-26 », « 30.11.2026 »
 * ou « 2026-11-30 » (calendrier). Vide : pas de date.
 */
export function parseLineDate(text: string): { ok: true; iso: string | null } | { ok: false } {
  const t = text.trim();
  if (t === "") return { ok: true, iso: null };
  let iso: string | null = null;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (dmy) {
    const year = dmy[3]?.length === 2 ? `20${dmy[3]}` : dmy[3];
    iso = `${year}-${dmy[2]?.padStart(2, "0")}-${dmy[1]?.padStart(2, "0")}`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    iso = t;
  }
  return iso && isValidIso(iso) ? { ok: true, iso } : { ok: false };
}

/** « 2026-01-03 » → « 03/01/2026 ». */
export function formatLineDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
