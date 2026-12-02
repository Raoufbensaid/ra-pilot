/** App native : l'ajout de fichiers et l'aperçu passent par le site (navigateur du téléphone). */
import { Text, textStyles, useTheme } from "@ra/ui";

export function FilePicker({
  unavailable,
}: {
  label: string;
  onPick: (file: File) => void;
  unavailable?: string;
}) {
  const c = useTheme();
  return <Text style={[textStyles.meta, { color: c.textFaint }]}>{unavailable}</Text>;
}

export function Preview(_: { url: string; mime: string; title: string }) {
  return null;
}
