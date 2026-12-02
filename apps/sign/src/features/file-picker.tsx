/**
 * Choix d'un PDF hors du web : pas encore disponible dans Expo Go. L'envoi
 * se fait depuis le site (ordinateur ou app installée sur le téléphone).
 */
import { Notice } from "@ra/ui";

export function FilePicker({
  unavailable,
}: {
  label: string;
  onPick: (file: File) => void;
  unavailable?: string;
}) {
  return <Notice text={unavailable ?? ""} />;
}
