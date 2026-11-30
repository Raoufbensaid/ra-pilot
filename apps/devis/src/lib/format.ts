import type { Language } from "@ra/i18n";

/** 123456 → « 1 234,56 € » (français) ou « €1,234.56 » (anglais). */
export function formatCents(cents: number, lang: Language): string {
  const euros = Math.floor(Math.abs(cents) / 100);
  const rest = String(Math.abs(cents) % 100).padStart(2, "0");
  const sign = cents < 0 ? "-" : "";
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "fr" ? " " : ",");
  return lang === "fr" ? `${sign}${grouped},${rest} €` : `${sign}€${grouped}.${rest}`;
}

/** « 2026-12-01 » → « 1 déc. 2026 » (ou le format anglais). */
export function formatDate(iso: string, lang: Language): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1).toLocaleDateString(lang, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Date du jour au format « AAAA-MM-JJ », en heure locale. */
export function todayIso(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

/** « 12,5 » ou « 12.5 » → 1250 centimes ; null si la saisie n'est pas un montant. */
export function parseEuros(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** « 1,5 » → 1.5 ; null si ce n'est pas une quantité positive à 3 décimales au plus. */
export function parseQuantity(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,3})?$/.test(clean)) return null;
  const n = Number(clean);
  return n > 0 ? n : null;
}

/** 1250 → « 12,50 » pour un champ de saisie. */
export function centsToInput(cents: number, lang: Language): string {
  const s = (cents / 100).toFixed(2);
  return lang === "fr" ? s.replace(".", ",") : s;
}
