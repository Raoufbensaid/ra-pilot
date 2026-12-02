/**
 * Choix ou photo d'un justificatif sur le web : sur téléphone, le navigateur
 * propose directement l'appareil photo.
 */
import { Button } from "@ra/ui";
import { useRef } from "react";

export interface PickedFile {
  blob: Blob | Uint8Array;
  type: string;
  ext: string;
  dataUrl: string | null;
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export function ReceiptPicker({
  label,
  onPick,
}: {
  label: string;
  onPick: (f: PickedFile) => void;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        capture="environment"
        tabIndex={-1}
        aria-hidden
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file || !EXT[file.type]) return;
          if (file.type === "application/pdf") {
            onPick({ blob: file, type: file.type, ext: "pdf", dataUrl: null });
            return;
          }
          const reader = new FileReader();
          reader.onload = () =>
            onPick({
              blob: file,
              type: file.type,
              ext: EXT[file.type] ?? "jpg",
              dataUrl: String(reader.result),
            });
          reader.readAsDataURL(file);
        }}
      />
      <Button variant="secondary" label={label} onPress={() => input.current?.click()} />
    </>
  );
}
