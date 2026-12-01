/** App native : l'ajout de justificatif se fait depuis le site (navigateur du téléphone). */
import { Text, textStyles, useTheme } from "@ra/ui";

export interface PickedFile {
  blob: Blob;
  type: string;
  ext: string;
  dataUrl: string | null;
}

export function ReceiptPicker({
  unavailable,
}: {
  label: string;
  onPick: (f: PickedFile) => void;
  unavailable?: string;
}) {
  const c = useTheme();
  return <Text style={[textStyles.meta, { color: c.textFaint }]}>{unavailable}</Text>;
}
