/**
 * Certificat de signature : une page imprimable (« Enregistrer en PDF » sur le
 * web) qui réunit le document, son empreinte et les traces de la signature.
 */
import { formatBytes, isSafeSignaturePath } from "@ra/sign-core";
import type { TFunction } from "i18next";
import { Platform } from "react-native";
import { language } from "@/i18n";

export interface CertificateData {
  title: string;
  fileName: string;
  fileSize: number;
  fileSha256: string;
  storageEtag: string;
  senderName: string;
  sentAt: string;
  signedName: string;
  signedAt: string;
  signaturePath: string;
  signerIp: string | null;
  signerAgent: string | null;
}

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString(language, {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function certificateHtml(d: CertificateData, t: TFunction): string {
  const row = (label: string, value: string) =>
    `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>`;
  // Le chemin est vérifié (M/L et nombres seulement) avant d'entrer dans le SVG.
  const drawing = isSafeSignaturePath(d.signaturePath)
    ? `<svg viewBox="0 0 600 200" width="300" height="100"><path d="${d.signaturePath}" stroke="#161922" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : "";
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8">
<title>${esc(t("cert.title"))} · ${esc(d.title)}</title>
<style>
  @page { margin: 18mm; }
  body { font-family: "Space Grotesk", -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #161922; font-size: 12px; }
  .kind { color: #2F47C4; font-weight: 500; }
  h1 { font-size: 24px; font-weight: 400; margin: 4px 0 20px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; color: #6E7586; font-weight: 500; width: 34%; vertical-align: top; padding: 7px 8px 7px 0; border-bottom: 1px solid #EEF0F4; }
  td { padding: 7px 0; border-bottom: 1px solid #EEF0F4; word-break: break-all; }
  .sign { margin-top: 20px; padding: 12px; border: 1px solid #D9DDE6; border-radius: 10px; }
  .muted { color: #4B5263; margin-top: 16px; line-height: 1.5; }
</style></head><body>
<div class="kind">Ra Sign</div>
<h1>${esc(t("cert.title"))}</h1>
<table>
${row(t("cert.document"), d.title)}
${row(t("cert.file"), d.fileName)}
${row(t("cert.size"), formatBytes(d.fileSize, language))}
${row(t("cert.hash"), d.fileSha256)}
${d.storageEtag ? row(t("cert.etag"), d.storageEtag) : ""}
${row(t("cert.sender"), d.senderName)}
${row(t("cert.sentAt"), dateTime(d.sentAt))}
${row(t("cert.signer"), d.signedName)}
${row(t("cert.signedAt"), dateTime(d.signedAt))}
${d.signerIp ? row(t("cert.ip"), d.signerIp) : ""}
${d.signerAgent ? row(t("cert.agent"), d.signerAgent) : ""}
</table>
<div class="sign">${drawing}<div>${esc(d.signedName)}</div></div>
<p class="muted">${esc(t("cert.consent"))}</p>
<p class="muted">${esc(t("cert.note"))}</p>
</body></html>`;
}

/** Imprime le certificat seul (web), via un cadre invisible retiré ensuite. */
export function printCertificate(d: CertificateData, t: TFunction): void {
  if (Platform.OS !== "web") return;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 0));
    win.focus();
    win.print();
  };
  frame.srcdoc = certificateHtml(d, t);
  document.body.appendChild(frame);
}
