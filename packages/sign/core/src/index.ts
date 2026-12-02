/**
 * Logique pure de Ra Sign : statuts, relances, validation d'une demande,
 * signature dessinée. La base (sign.*) applique les mêmes règles.
 * Dates au format « AAAA-MM-JJ ».
 */

export type RequestStatus = "sent" | "signed" | "declined" | "canceled";
export type RequestState = RequestStatus | "expired";

/** PDF de 10 Mo au plus. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Date limite proposée : dans 14 jours. */
export const DEFAULT_DAYS = 14;
/** Chemin de signature : 50 000 caractères au plus. */
export const MAX_SIGNATURE_LENGTH = 50000;

/** Statut affiché : une demande en attente expire après sa date limite. */
export function requestState(
  status: RequestStatus,
  expiresOn: string,
  today: string,
): RequestState {
  return status === "sent" && expiresOn < today ? "expired" : status;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** À relancer : envoyée depuis plus de 7 jours, ou date limite dans 3 jours ou moins. */
export function needsFollowUp(
  r: { status: RequestStatus; sentOn: string; expiresOn: string },
  today: string,
): boolean {
  if (r.status !== "sent" || r.expiresOn < today) return false;
  return r.sentOn < addDays(today, -7) || r.expiresOn <= addDays(today, 3);
}

function isIsoDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

export type RequestError =
  | "title_missing"
  | "signer_missing"
  | "email_invalid"
  | "file_missing"
  | "file_too_big"
  | "file_not_pdf"
  | "date_invalid";

/** Ce qui empêche d'envoyer une demande (liste vide : elle peut partir). */
export function validateRequest(
  r: {
    title: string;
    signerName: string;
    signerEmail: string;
    fileBytes: number;
    fileType: string;
    expiresOn: string;
  },
  today: string,
): RequestError[] {
  const errors: RequestError[] = [];
  if (r.title.trim() === "") errors.push("title_missing");
  if (r.signerName.trim() === "") errors.push("signer_missing");
  const email = r.signerEmail.trim();
  if (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("email_invalid");
  if (!(r.fileBytes > 0)) errors.push("file_missing");
  else if (r.fileBytes > MAX_FILE_BYTES) errors.push("file_too_big");
  if (r.fileBytes > 0 && r.fileType !== "application/pdf") errors.push("file_not_pdf");
  if (!isIsoDate(r.expiresOn) || r.expiresOn < today) errors.push("date_invalid");
  return errors;
}

export interface Point {
  x: number;
  y: number;
}

/** Traits dessinés → chemin SVG (« M x y L x y … »), coordonnées entières. */
export function strokesToPath(strokes: Point[][]): string {
  return strokes
    .filter((s) => s.length > 0)
    .map((s) => {
      const pts = s.length === 1 ? [s[0], s[0]] : s;
      return pts
        .map((p, i) => `${i === 0 ? "M" : "L"}${Math.round(p?.x ?? 0)} ${Math.round(p?.y ?? 0)}`)
        .join(" ");
    })
    .join(" ");
}

/** Chemin de signature sûr : seulement des M/L et des nombres, longueur bornée. */
export function isSafeSignaturePath(path: string): boolean {
  return (
    path.length > 0 &&
    path.length <= MAX_SIGNATURE_LENGTH &&
    /^M-?\d+ -?\d+( [ML]-?\d+ -?\d+)*$/.test(path)
  );
}

/** 1572864 → « 1,5 Mo » (ou « 1.5 MB »). */
export function formatBytes(bytes: number, lang: "fr" | "en" = "fr"): string {
  const units = lang === "fr" ? ["o", "Ko", "Mo"] : ["B", "KB", "MB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = Math.round(value * 10) / 10;
  const text = String(rounded);
  return `${lang === "fr" ? text.replace(".", ",") : text} ${units[unit]}`;
}

/** Empreinte raccourcie pour l'affichage : « a1b2 c3d4 e5f6 a7b8 … ». */
export function shortHash(hash: string): string {
  return `${(hash.slice(0, 16).match(/.{1,4}/g) ?? []).join(" ")} …`;
}
