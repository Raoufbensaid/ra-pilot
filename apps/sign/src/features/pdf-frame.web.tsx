/** Aperçu du PDF dans la page (lecteur PDF du navigateur). */
export function PdfFrame({ url, title }: { url: string; title: string }) {
  return (
    <iframe
      src={url}
      title={title}
      style={{
        width: "100%",
        height: "70vh",
        minHeight: 360,
        border: "1px solid #D9DDE6",
        borderRadius: 14,
        background: "#FFFFFF",
      }}
    />
  );
}
