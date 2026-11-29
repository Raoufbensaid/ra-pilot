/**
 * Client Supabase du portail. Il lit l'espace « pilot » (compte commun, apps
 * activées) ; le résumé de Ra Budget passe par la seule passerelle prévue,
 * budget.pilot_summary, qui ne renvoie que des totaux.
 */
import { createSupabaseClient } from "@ra/auth";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Faux si le fichier .env n'est pas encore rempli. */
export const supabaseConfigured = Boolean(url && key);

export const supabase = createSupabaseClient({ url, key, schema: "pilot" });
