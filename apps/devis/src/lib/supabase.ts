/**
 * Client Supabase de Ra Devis. L'app n'a pas encore de données à elle : elle se
 * sert du compte commun (espace « pilot ») pour la connexion et l'activation.
 */
import { createSupabaseClient } from "@ra/auth";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Faux si le fichier .env n'est pas encore rempli. */
export const supabaseConfigured = Boolean(url && key);

export const supabase = createSupabaseClient({ url, key, schema: "pilot" });
