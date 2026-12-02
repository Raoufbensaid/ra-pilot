/**
 * Calculs communs aux apps d'entreprise : montants en centimes, durées en
 * minutes, dates « AAAA-MM-JJ », rôles et export CSV. Sans dépendance, testés.
 */

export type Language = "fr" | "en";
export type OrgRole = "owner" | "admin" | "manager" | "member";

/** 123456 → « 1 234,56 € » (français) ou « €1,234.56 » (anglais). */
export function formatCents(cents: number, lang: Language): string {
  const euros = Math.floor(Math.abs(cents) / 100);
  const rest = String(Math.abs(cents) % 100).padStart(2, "0");
  const sign = cents < 0 ? "-" : "";
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "fr" ? " " : ",");
  return lang === "fr" ? `${sign}${grouped},${rest} €` : `${sign}€${grouped}.${rest}`;
}

/** « 12,5 » ou « 12.5 » → 1250 centimes ; null si la saisie n'est pas un montant. */
export function parseEuros(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** 1250 → « 12,50 » pour un champ de saisie. */
export function centsToInput(cents: number, lang: Language): string {
  const s = (cents / 100).toFixed(2);
  return lang === "fr" ? s.replace(".", ",") : s;
}

/** « 1,5 » → 1.5 ; null si ce n'est pas une quantité positive à 3 décimales au plus. */
export function parseQuantity(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,3})?$/.test(clean)) return null;
  const n = Number(clean);
  return n > 0 ? n : null;
}

/** 450 → « 7 h 30 » (français) ou « 7h30 » (anglais). */
export function formatMinutes(minutes: number, lang: Language): string {
  const sign = minutes < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (lang === "fr")
    return m === 0 ? `${sign}${h} h` : `${sign}${h} h ${String(m).padStart(2, "0")}`;
  return `${sign}${h}h${String(m).padStart(2, "0")}`;
}

/** « 7:30 », « 7h30 », « 7 » ou « 7,5 » → minutes (0 à 24 h) ; sinon null. */
export function parseHours(text: string): number | null {
  const clean = text.trim().toLowerCase().replace(/\s/g, "");
  const hm = /^(\d{1,2})[:h](\d{1,2})?$/.exec(clean);
  let minutes: number | null = null;
  if (hm) {
    const m = Number(hm[2] ?? 0);
    if (m < 60) minutes = Number(hm[1]) * 60 + m;
  } else if (/^\d{1,2}([.,]\d{1,2})?$/.test(clean)) {
    minutes = Math.round(Number(clean.replace(",", ".")) * 60);
  }
  return minutes !== null && minutes <= 24 * 60 ? minutes : null;
}

function toDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1));
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Date du jour au format « AAAA-MM-JJ », en heure locale. */
export function todayIso(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Lundi de la semaine de la date. */
export function isoWeekStart(iso: string): string {
  const d = toDate(iso);
  const day = (d.getUTCDay() + 6) % 7;
  return addDays(iso, -day);
}

export function monthBounds(iso: string): { from: string; to: string } {
  const d = toDate(iso);
  const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  return { from: toIso(from), to: toIso(to) };
}

/** « 2026-12-01 » → « 1 déc. 2026 » (ou le format anglais). */
export function formatDate(iso: string, lang: Language, withYear = true): string {
  return toDate(iso).toLocaleDateString(lang, {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** Heure locale « 08:05 » d'un horodatage ISO. */
export function formatTime(timestamp: string, lang: Language): string {
  return new Date(timestamp).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
}

const RANK: Record<OrgRole, number> = { member: 1, manager: 2, admin: 3, owner: 4 };

export function roleAtLeast(role: OrgRole | null | undefined, min: OrgRole): boolean {
  return role ? RANK[role] >= RANK[min] : false;
}

/**
 * Tableau → CSV pour Excel en français : séparateur « ; », BOM UTF-8, fins de
 * ligne CRLF. Les cellules commençant par = + - @ sont préfixées d'une
 * apostrophe (pas de formule exécutée à l'ouverture).
 */
export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v === null) return "";
    if (typeof v === "number") return String(v);
    // Formule possible même après des espaces ou caractères de contrôle, ou
    // avec les signes pleine largeur (＝＋－＠) qu'Excel accepte aussi.
    let i = 0;
    while (i < v.length && (v.charCodeAt(i) < 32 || /\s/.test(v.charAt(i)))) i += 1;
    const risky = i > 0 || /^[=+\-@＝＋－＠]/.test(v.slice(i));
    const safe = risky ? `'${v}` : v;
    return /[;"\r\n]/.test(safe) || safe !== v ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [header, ...rows].map((r) => r.map(cell).join(";"));
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** Code d'erreur métier renvoyé par la base (« forbidden », « not_found »…). */
export function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const message = String((error as { message?: unknown }).message ?? "");
    if (/network|fetch/i.test(message)) return "network";
    if (/^[a-z_]+$/.test(message)) return message;
    const code = (error as { code?: unknown }).code;
    if (code === "42501") return "forbidden";
  }
  return "generic";
}

/**
 * Message lisible d'une erreur. Les textes de l'app sont fusionnés à la racine
 * par setupI18n : ses codes sont donc sous « errors.<code> » (ou, plus ancien,
 * « <app>.errors.<code> »), puis viennent les messages communs du kit.
 */
export function errorText(
  error: unknown,
  i18n: { exists: (key: string) => boolean; t: (key: string) => string },
  appKey?: string,
): string {
  const code = errorCode(error);
  const keys = [
    ...(appKey ? [`${appKey}.errors.${code}`] : []),
    `errors.${code}`,
    `kit.errors.${code}`,
  ];
  const found = keys.find((k) => i18n.exists(k));
  if (found) return i18n.t(found);
  if (code.startsWith("invalid_")) return i18n.t("kit.errors.invalid_input");
  return i18n.t("kit.errors.generic");
}

/** Décode du base64 en octets (atob existe sur Hermes et sur le web). */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Nom de fichier unique (crypto.randomUUID n'existe pas sur le téléphone). */
export function randomName(): string {
  const part = () => Math.random().toString(36).slice(2, 10).padEnd(8, "0");
  return `${Date.now().toString(36)}${part()}${part()}`;
}
