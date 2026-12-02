/**
 * Téléphone : photo du justificatif (appareil photo ou galerie). L'image part
 * en octets vers le stockage et en data URL vers la lecture du ticket.
 */
import { base64ToBytes } from "@ra/kit";
import { Button, space } from "@ra/ui";
import * as ImagePicker from "expo-image-picker";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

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
};

export function ReceiptPicker({ onPick }: { label: string; onPick: (f: PickedFile) => void }) {
  const { t } = useTranslation();
  const take = async (camera: boolean) => {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.7,
      base64: true,
    };
    const result = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset?.base64) return;
    const type = asset.mimeType && EXT[asset.mimeType] ? asset.mimeType : "image/jpeg";
    onPick({
      blob: base64ToBytes(asset.base64),
      type,
      ext: EXT[type] ?? "jpg",
      dataUrl: `data:${type};base64,${asset.base64}`,
    });
  };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      <Button variant="secondary" label={t("report.camera")} onPress={() => void take(true)} />
      <Button variant="ghost" label={t("report.library")} onPress={() => void take(false)} />
    </View>
  );
}
