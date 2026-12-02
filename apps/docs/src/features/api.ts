/** Appels à la base de Ra Docs (espace « docs ») et à son stockage privé. */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

const S = "docs";
export const BUCKET = "docs-files";

export type Visibility = "org" | "managers" | "private";
export type EntityKind = "client" | "project" | "employee" | "ticket" | "signature" | "supplier";

export interface Folder {
  id: string;
  parent_id: string | null;
  name: string;
  count: number;
}

export interface DocRow {
  id: string;
  title: string;
  folder_id: string | null;
  tags: string[];
  visibility: Visibility;
  entity_kind: EntityKind | null;
  entity_id: string | null;
  current_version: number;
  updated_at: string;
  archived: boolean;
  retention_until: string | null;
  file_name: string | null;
  mime: string | null;
  size_bytes: number | null;
}

export interface Version {
  version: number;
  storage_path: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  note: string;
  at: string;
  by: string;
}

export interface Doc {
  id: string;
  org_id: string;
  folder_id: string | null;
  title: string;
  description: string;
  tags: string[];
  visibility: Visibility;
  entity_kind: EntityKind | null;
  entity_id: string | null;
  retention_until: string | null;
  archived_at: string | null;
  current_version: number;
  can_edit: boolean;
  can_delete: boolean;
  author: string;
  versions: Version[];
  shares: {
    id: string;
    expires_at: string;
    downloads: number;
    max_downloads: number | null;
    revoked: boolean;
    created_at: string;
  }[];
  history: { at: string; action: string; by: string }[];
}

export interface SignedRequest {
  id: string;
  title: string;
  file_name: string;
  file_path: string;
  signer_name: string;
  signed_at: string;
  imported: boolean;
}

function useQ<T>(
  key: unknown[],
  fn: string,
  args: Record<string, unknown>,
  enabled = true,
  withOrg = true,
) {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["docs", org, ...key],
    enabled: org !== null && enabled,
    queryFn: () => callRpc<T>(client, S, fn, withOrg ? { p_org: org, ...args } : args),
  });
}

function useM<A, R = unknown>(
  fn: string,
  toArgs: (a: A, org: string | null) => Record<string, unknown>,
) {
  const client = useKitClient();
  const org = useOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: A) => callRpc<R>(client, S, fn, toArgs(a, org)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["docs"] }),
  });
}

export const useFolders = () => useQ<Folder[]>(["folders"], "folders_list", {});
export const useSearch = (filters: Record<string, unknown>) =>
  useQ<DocRow[]>(["search", filters], "search", { p: filters });
export const useDoc = (id: string) =>
  useQ<Doc>(["doc", id], "document_get", { p_id: id }, true, false);
export const useSigned = () => useQ<SignedRequest[]>(["signed"], "my_signed_requests", {});
export const useStats = (enabled: boolean) =>
  useQ<{
    documents: number;
    archived: number;
    size_bytes: number;
    active_shares: number;
    retention_ending: number;
  }>(["stats"], "stats", {}, enabled);

export const useSaveFolder = () =>
  useM<{ parent: string | null; name: string }, string>("save_folder", (a, org) => ({
    p_org: org,
    p_id: null,
    p_parent: a.parent,
    p_name: a.name,
  }));
export const useDeleteFolder = () => useM<string>("delete_folder", (id) => ({ p_id: id }));
export const useSaveDoc = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_document", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useArchive = () =>
  useM<{ id: string; archived: boolean }>("set_archived", (a) => ({
    p_id: a.id,
    p_archived: a.archived,
  }));
export const useRevokeShare = () => useM<string>("revoke_share", (id) => ({ p_id: id }));

function extOf(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name);
  return (m?.[1] ?? "bin").toLowerCase();
}

/** Envoie un fichier comme nouvelle version d'un document (création du document si besoin). */
export function useUpload() {
  const client = useKitClient();
  const org = useOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: {
      file: Blob;
      name: string;
      type: string;
      docId: string | null;
      meta?: Record<string, unknown>;
      note?: string;
    }) => {
      if (!org) throw new Error("forbidden");
      const id =
        a.docId ??
        (await callRpc<string>(client, S, "save_document", {
          p_org: org,
          p_id: null,
          p: a.meta ?? { title: a.name },
        }));
      const path = `${org}/${id}/${crypto.randomUUID().replace(/-/g, "")}.${extOf(a.name)}`;
      const up = await supabase.storage
        .from(BUCKET)
        .upload(path, a.file, { contentType: a.type || "application/octet-stream" });
      if (up.error) throw up.error;
      await callRpc<number>(client, S, "add_version", {
        p_doc: id,
        p_path: path,
        p_file_name: a.name,
        p_note: a.note ?? "",
      });
      return id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["docs"] }),
  });
}

/** Suppression définitive : la base renvoie les fichiers à retirer du stockage. */
export function useDeleteDoc() {
  const client = useKitClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const paths = await callRpc<string[]>(client, S, "delete_document", { p_id: id });
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["docs"] }),
  });
}

/** Lien de partage : jeton public ; le fichier n'est délivré qu'à l'ouverture (60 s). */
export function useCreateShare() {
  const client = useKitClient();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { doc: Doc; days: number; max: number | null }) => {
      const days = Math.min(30, Math.max(1, a.days));
      const expires = new Date(Date.now() + days * 86400000 - 60000).toISOString();
      const token = await callRpc<string>(client, S, "create_share", {
        p_doc: a.doc.id,
        p_expires: expires,
        p_max: a.max,
      });
      const base =
        typeof window !== "undefined"
          ? window.location.origin
          : (process.env.EXPO_PUBLIC_SITE_URL ?? "");
      return `${base}/docs/s/${token}`;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["docs"] }),
  });
}

/** Ouverture publique d'un lien (sans compte) par la fonction serveur docs-share. */
export async function openShare(
  token: string,
): Promise<{
  title: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  expires_at: string;
  url: string;
}> {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const res = await fetch(`${base}/functions/v1/docs-share`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "",
    },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error("invalid_link");
  return res.json();
}

export async function fileUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

/** Copie un document signé de Ra Sign dans Ra Docs. */
export function useImportSigned() {
  const upload = useUpload();
  return useMutation({
    mutationFn: async (r: SignedRequest) => {
      const dl = await supabase.storage.from("sign-documents").download(r.file_path);
      if (dl.error || !dl.data) throw dl.error ?? new Error("invalid_file");
      return upload.mutateAsync({
        file: dl.data,
        name: r.file_name,
        type: "application/pdf",
        docId: null,
        meta: {
          title: r.title,
          tags: ["signé"],
          entity_kind: "signature",
          entity_id: r.id,
          description: `Signé par ${r.signer_name}`,
        },
        note: `Signé le ${r.signed_at.slice(0, 10)}`,
      });
    },
  });
}
