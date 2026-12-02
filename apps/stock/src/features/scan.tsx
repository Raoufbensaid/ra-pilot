/**
 * Recherche par code : une douchette tape le code puis « Entrée » dans le
 * champ ; l'appareil photo lit le code-barres (téléphone, et navigateurs qui
 * fournissent BarcodeDetector). Sinon, saisie à la main.
 */
import { Field, Notice, space } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useFindCode } from "./api";
import { CameraScan } from "./camera-scan";

export function ScanField({ onFound }: { onFound: (productId: string) => void }) {
  const { t } = useTranslation();
  const find = useFindCode();
  const [code, setCode] = useState("");
  const [missing, setMissing] = useState(false);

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
        <CameraScan
          label={t("products.camera")}
          onCode={(value) => {
            setCode(value);
            lookup(value);
          }}
          onMiss={() => setMissing(true)}
        />
      </View>
      {missing ? <Notice tone="error" text={t("products.notFound")} /> : null}
    </View>
  );
}
