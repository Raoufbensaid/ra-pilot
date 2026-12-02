/**
 * Téléphone : choix d'un fichier dans le téléphone (tout type, 50 Mo au plus)
 * et aperçu des images. Les PDF s'ouvrent avec le bouton « Ouvrir ».
 */
import { Button } from "@ra/ui";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import { Image } from "react-native";

export interface PickedDoc {
  name: string;
  type: string;
  size: number;
  body: Blob | Uint8Array;
}

const MAX_BYTES = 52428800;

export function FilePicker({
  label,
  onPick,
}: {
  label: string;
  onPick: (file: PickedDoc) => void;
  unavailable?: string;
}) {
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset || (asset.size ?? 0) > MAX_BYTES) return;
    setBusy(true);
    try {
      const body = await new File(asset.uri).bytes();
      onPick({
        name: asset.name,
        type: asset.mimeType ?? "application/octet-stream",
        size: body.length,
        body,
      });
    } finally {
      setBusy(false);
    }
  };
  return <Button label={label} loading={busy} onPress={() => void pick()} />;
}

/** Aperçu des images dans la page. */
export function Preview({ url, mime, title }: { url: string; mime: string; title: string }) {
  if (!mime.startsWith("image/")) return null;
  return (
    <Image
      source={{ uri: url }}
      accessibilityLabel={title}
      resizeMode="contain"
      style={{ width: "100%", height: 360, borderRadius: 14 }}
    />
  );
}
