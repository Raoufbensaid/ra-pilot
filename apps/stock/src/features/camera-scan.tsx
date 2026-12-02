/**
 * Téléphone : lecture du code-barres en direct avec l'appareil photo
 * (expo-camera, gratuit). Le premier code lu ferme la caméra.
 */
import { Button, space } from "@ra/ui";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function CameraScan({
  label,
  onCode,
}: {
  label: string;
  onCode: (code: string) => void;
  onMiss: () => void;
}) {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const [open, setOpen] = useState(false);
  const done = useRef(false);

  const start = async () => {
    const granted = permission?.granted || (await requestPermission()).granted;
    if (!granted) return;
    done.current = false;
    setOpen(true);
  };

  return (
    <>
      <Button variant="secondary" label={label} onPress={() => void start()} />
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr"],
            }}
            onBarcodeScanned={({ data }) => {
              if (done.current || !data) return;
              done.current = true;
              setOpen(false);
              onCode(data);
            }}
          />
          <View style={styles.bar}>
            <Button
              variant="secondary"
              label={t("products.cameraClose")}
              onPress={() => setOpen(false)}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  camera: { flex: 1 },
  bar: { padding: space.md },
});
