/** Choix d'un PDF sur le web : champ fichier du navigateur, caché derrière un bouton. */
import { Button } from "@ra/ui";
import { useRef } from "react";

export function FilePicker({
  label,
  onPick,
}: {
  label: string;
  onPick: (file: File) => void;
  /** Inutilisé sur le web. */
  unavailable?: string;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        tabIndex={-1}
        aria-hidden
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          e.target.value = "";
        }}
      />
      <Button variant="secondary" label={label} onPress={() => input.current?.click()} />
    </>
  );
}
