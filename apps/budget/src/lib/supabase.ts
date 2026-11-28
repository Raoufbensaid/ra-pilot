/**
 * Client Supabase de Ra Budget. Par défaut, il lit l'espace « budget » de la
 * base ; le compte commun se lit avec supabase.schema("pilot").
 */
import { createSupabaseClient } from "@ra/auth";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Faux si le fichier .env n'est pas encore rempli. */
export const supabaseConfigured = Boolean(url && key);

export const supabase = createSupabaseClient({ url, key, schema: "budget" });
