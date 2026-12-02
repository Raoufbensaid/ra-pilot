/** Choix d'un fichier sur le web (tout type, 50 Mo au plus). */
import { Button } from "@ra/ui";
import { useRef } from "react";

export interface PickedDoc {
  name: string;
  type: string;
  size: number;
  body: Blob | Uint8Array;
}

export function FilePicker({
  label,
  onPick,
}: {
  label: string;
  onPick: (file: PickedDoc) => void;
  unavailable?: string;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        tabIndex={-1}
        aria-hidden
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && file.size <= 52428800)
            onPick({ name: file.name, type: file.type, size: file.size, body: file });
        }}
      />
      <Button label={label} onPress={() => input.current?.click()} />
    </>
  );
}

/** Aperçu dans la page : PDF et images. */
export function Preview({ url, mime, title }: { url: string; mime: string; title: string }) {
  if (mime.startsWith("image/")) {
    return (
      <img
        src={url}
        alt={title}
        style={{ maxWidth: "100%", borderRadius: 14, border: "1px solid #D9DDE6" }}
      />
    );
  }
  if (mime === "application/pdf" || mime.startsWith("text/")) {
    return (
      <iframe
        src={url}
        title={title}
        sandbox="allow-downloads"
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
  return null;
}
