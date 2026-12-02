/**
 * Ouverture d'un lien de partage de Ra Docs.
 *
 * Reçoit { token } (page publique /docs/s/<jeton>, sans compte). La base vérifie
 * le lien (révocation, expiration, limite de téléchargements) et le compte ;
 * la fonction délivre ensuite une adresse de lecture valable 60 secondes
 * seulement. Aucune adresse longue durée n'est stockée ni partagée.
 *
 * Clé serveur fournie par Supabase dans l'environnement de la fonction : rien
 * à saisir. Déploiement (avec accord) :
 *   pnpm exec supabase functions deploy docs-share --no-verify-jwt --use-api --yes
 */

const BUCKET = "docs-files";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "content-type",
      "Cache-Control": "no-store",
    },
  });
}

function serviceKey(): string | undefined {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, string>;
      const key = parsed.default ?? Object.values(parsed)[0];
      if (key) return key;
    } catch {
      // On essaie l'ancienne clé.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? undefined;
}

function headers(key: string, profile?: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (profile) {
    h["Accept-Profile"] = profile;
    h["Content-Profile"] = profile;
  }
  if (key.startsWith("eyJ")) h.Authorization = `Bearer ${key}`;
  return h;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json({});
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let token = "";
  try {
    token = String(((await req.json()) as { token?: unknown }).token ?? "");
  } catch {
    return json({ error: "invalid_link" }, 400);
  }
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return json({ error: "invalid_link" }, 400);
  const key = serviceKey();
  const url = Deno.env.get("SUPABASE_URL");
  if (!key || !url) return json({ error: "server_key_missing" }, 500);

  const claim = await fetch(`${url}/rest/v1/rpc/share_claim`, {
    method: "POST",
    headers: headers(key, "docs"),
    body: JSON.stringify({ p_token: token }),
  });
  if (!claim.ok) return json({ error: "invalid_link" }, 404);
  const info = (await claim.json()) as {
    path: string;
    title: string;
    file_name: string;
    mime: string;
    size_bytes: number;
    expires_at: string;
  };

  const signed = await fetch(`${url}/storage/v1/object/sign/${BUCKET}/${info.path}`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({ expiresIn: 60 }),
  });
  if (!signed.ok) return json({ error: "storage" }, 502);
  const { signedURL } = (await signed.json()) as { signedURL: string };
  return json({
    title: info.title,
    file_name: info.file_name,
    mime: info.mime,
    size_bytes: info.size_bytes,
    expires_at: info.expires_at,
    url: `${url}/storage/v1${signedURL}`,
  });
});
