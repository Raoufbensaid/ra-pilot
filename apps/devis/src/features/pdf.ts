/**
 * PDF d'un devis : une page HTML imprimable, au même contenu que QuoteDocument.
 * Sur le web, la fenêtre d'impression propose « Enregistrer en PDF » ; sur le
 * téléphone, le PDF est créé puis partagé. Outils gratuits (expo-print).
 */
import { formatRate, lineTotal } from "@ra/devis-core";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { TFunction } from "i18next";
import { Platform } from "react-native";
import { language } from "@/i18n";
import { formatCents, formatDate } from "@/lib/format";
import { partyLines, type QuoteDoc } from "./document";

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, "<br>");
}

export function quoteHtml(doc: QuoteDoc, t: TFunction): string {
  const money = (cents: number) => esc(formatCents(cents, language));
  const party = (title: string, p: QuoteDoc["company"], ids: boolean) => `
    <div class="party"><div class="label">${esc(title)}</div>
      <div class="name">${esc(p?.name || "—")}</div>
      ${partyLines(p, ids)
        .map((l) => `<div>${esc(l)}</div>`)
        .join("")}
    </div>`;
  const vatCol = doc.vatApplicable;
  const rows = doc.lines
    .map(
      (
        l,
      ) => `<tr><td>${esc(l.label)}${l.date ? `<div class="ldate">${esc(formatDate(l.date, language))}</div>` : ""}</td>
        <td class="n">${esc(String(l.quantity).replace(".", language === "fr" ? "," : "."))}${l.unit ? ` ${esc(l.unit)}` : ""}</td>
        <td class="n">${money(l.unitPriceCents)}</td>
        ${vatCol ? `<td class="n">${esc(formatRate(l.vatRate, language))}</td>` : ""}
        <td class="n">${money(lineTotal(l))}</td></tr>`,
    )
    .join("");
  const vatRows = doc.vatByRate
    .map(
      (v) =>
        `<tr><td>${esc(t("doc.vatLine", { rate: formatRate(v.rate, language) }))}</td><td class="n">${money(v.vat_cents)}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8">
<title>${esc(t("doc.quote"))} ${esc(doc.number ?? "")}</title>
<style>
  @page { margin: 18mm; }
  body { font-family: "Space Grotesk", -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #161922; font-size: 12px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
  .kind { color: #7A5200; font-weight: 500; font-size: 12px; }
  .number { font-size: 26px; font-weight: 300; letter-spacing: -0.02em; }
  .dates { text-align: right; color: #4B5263; }
  .parties { display: flex; gap: 32px; margin-bottom: 20px; }
  .party { flex: 1; color: #4B5263; line-height: 1.5; }
  .label { color: #6E7586; font-size: 11px; font-weight: 500; }
  .name { color: #161922; font-weight: 500; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; color: #6E7586; font-weight: 500; font-size: 11px; border-bottom: 1px solid #D9DDE6; padding: 6px 4px; }
  td { padding: 8px 4px; border-bottom: 1px solid #EEF0F4; vertical-align: top; }
  .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  th.n { text-align: right; }
  .totals { margin-left: auto; width: 280px; margin-top: 12px; }
  .totals td { border: none; padding: 3px 4px; }
  .grand td { border-top: 1px solid #D9DDE6; font-size: 15px; font-weight: 500; padding-top: 8px; }
  .ldate { color: #6E7586; font-size: 11px; margin-top: 2px; }
  .muted { color: #4B5263; margin-top: 14px; line-height: 1.5; }
  .agreed { margin-top: 18px; padding: 10px 12px; background: #DDF5E6; color: #155C33; border-radius: 8px; }
  .sign { margin-top: 28px; border: 1px dashed #D9DDE6; height: 70px; width: 260px; padding: 6px; color: #6E7586; }
</style></head><body>
<div class="head"><div><div class="kind">${esc(t("doc.quote"))}</div>
  <div class="number">${esc(doc.number ?? t("doc.draft"))}</div></div>
  <div class="dates">${esc(t("doc.issuedOn"))} · ${esc(formatDate(doc.issuedOn, language))}<br>
  ${esc(t("doc.validUntil"))} · ${esc(formatDate(doc.validUntil, language))}</div></div>
<div class="parties">${party(t("doc.from"), doc.company, true)}${party(t("doc.to"), doc.client, false)}</div>
${doc.title ? `<p><span class="label">${esc(t("doc.subject"))} · </span>${esc(doc.title)}</p>` : ""}
<table><thead><tr><th>${esc(t("doc.designation"))}</th><th class="n">${esc(t("doc.qty"))}</th>
  <th class="n">${esc(t("doc.unitPrice"))}</th>${vatCol ? `<th class="n">${esc(t("doc.vat"))}</th>` : ""}
  <th class="n">${esc(t("doc.total"))}</th></tr></thead><tbody>${rows}</tbody></table>
<table class="totals">${vatCol ? `<tr><td>${esc(t("doc.ht"))}</td><td class="n">${money(doc.htCents)}</td></tr>` : ""}${vatRows}
  <tr class="grand"><td>${esc(vatCol ? t("doc.ttc") : t("doc.ht"))}</td><td class="n">${money(doc.ttcCents)}</td></tr></table>
${vatCol ? "" : `<div class="muted">${esc(t("doc.franchise"))}</div>`}
${doc.company?.payment_terms ? `<div class="muted"><span class="label">${esc(t("doc.payment"))} · </span>${esc(doc.company.payment_terms)}</div>` : ""}
${doc.notes ? `<div class="muted">${esc(doc.notes)}</div>` : ""}
${
  doc.accepted && doc.responderName && doc.respondedAt
    ? `<div class="agreed"><b>${esc(t("doc.agreement"))}</b><br>${esc(
        t("doc.agreedBy", {
          name: doc.responderName,
          date: formatDate(doc.respondedAt.slice(0, 10), language),
        }),
      )}</div>`
    : `<div class="sign">${esc(t("doc.agreement"))}</div>`
}
</body></html>`;
}

/** Imprime une page HTML seule (web), via un cadre invisible retiré ensuite. */
function printHtmlOnWeb(html: string): void {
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
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

/** Imprime ou partage le PDF du devis. */
export async function exportPdf(doc: QuoteDoc, t: TFunction): Promise<void> {
  const html = quoteHtml(doc, t);
  if (Platform.OS === "web") {
    // expo-print ignore `html` sur le web et imprime la page entière :
    // on imprime le document seul, dans un cadre invisible.
    printHtmlOnWeb(html);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
  } else {
    await Print.printAsync({ uri });
  }
}
