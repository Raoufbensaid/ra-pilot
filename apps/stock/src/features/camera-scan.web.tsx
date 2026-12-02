/**
 * Web : l'appareil photo lit le code-barres quand le navigateur fournit
 * BarcodeDetector (Chrome / Android). Sinon, pas de bouton : saisie à la main.
 */
import { Button } from "@ra/ui";
import { useRef } from "react";

type Detector = { detect(src: ImageBitmapSource): Promise<{ rawValue: string }[]> };

export function CameraScan({
  label,
  onCode,
  onMiss,
}: {
  label: string;
  onCode: (code: string) => void;
  onMiss: () => void;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) return null;

  const scanPhoto = async (file: File) => {
    const Ctor = (window as unknown as { BarcodeDetector: new () => Detector }).BarcodeDetector;
    const found = await new Ctor().detect(await createImageBitmap(file));
    const value = found[0]?.rawValue;
    if (value) onCode(value);
    else onMiss();
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        tabIndex={-1}
        aria-hidden
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void scanPhoto(f);
        }}
      />
      <Button variant="secondary" label={label} onPress={() => input.current?.click()} />
    </>
  );
}
