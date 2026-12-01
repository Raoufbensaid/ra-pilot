/**
 * Recherche par code : une douchette tape le code puis « Entrée » dans le
 * champ ; sur le web, l'appareil photo lit le code-barres quand le navigateur
 * fournit BarcodeDetector (Chrome / Android). Sinon, saisie à la main.
 */
import { Button, Field, Notice, space } from "@ra/ui";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, View } from "react-native";
import { useFindCode } from "./api";

type Detector = { detect(src: ImageBitmapSource): Promise<{ rawValue: string }[]> };

function cameraSupported(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && "BarcodeDetector" in window;
}

export function ScanField({ onFound }: { onFound: (productId: string) => void }) {
  const { t } = useTranslation();
  const find = useFindCode();
  const [code, setCode] = useState("");
  const [missing, setMissing] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);

  const lookup = (value: string) => {
    if (!value.trim()) return;
    setMissing(false);
    find.mutate(value.trim(), {
      onSuccess: (id) => {
        if (id) {
          onFound(id);
          setCode("");
        } else setMissing(true);
      },
    });
  };

  const scanPhoto = async (file: File) => {
    const Ctor = (window as unknown as { BarcodeDetector: new () => Detector }).BarcodeDetector;
    const bitmap = await createImageBitmap(file);
    const found = await new Ctor().detect(bitmap);
    const value = found[0]?.rawValue;
    if (value) {
      setCode(value);
      lookup(value);
    } else setMissing(true);
  };

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field
            label={t("products.scan")}
            value={code}
            onChangeText={setCode}
            onSubmitEditing={() => lookup(code)}
            autoCapitalize="none"
          />
        </View>
        {cameraSupported() ? (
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
            <Button
              variant="secondary"
              label={t("products.camera")}
              onPress={() => input.current?.click()}
            />
          </>
        ) : null}
      </View>
      {missing ? <Notice tone="error" text={t("products.notFound")} /> : null}
    </View>
  );
}
