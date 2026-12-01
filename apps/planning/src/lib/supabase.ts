/**
 * Client Supabase de Ra Planning : espace « planning » par défaut. Le compte,
 * l'organisation et l'activation passent par l'espace commun « pilot ».
 */
import { createSupabaseClient } from "@ra/auth";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Faux si le fichier .env n'est pas encore rempli. */
export const supabaseConfigured = Boolean(url && key);

export const supabase = createSupabaseClient({ url, key, schema: "planning" });
