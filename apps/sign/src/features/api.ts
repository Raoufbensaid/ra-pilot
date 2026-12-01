/**
 * Données de Ra Sign : demandes de signature. Lecture directe de la table
 * (protégée par la RLS), écriture uniquement par les fonctions sign.*. Le PDF
 * va dans le bucket privé sign-documents, dans le dossier du compte.
 */
import { useSession } from "@ra/auth";
import { DEFAULT_DAYS, type RequestStatus } from "@ra/sign-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Platform } from "react-native";
import { todayIso } from "@/lib/format";
import { supabase } from "@/lib/supabase";

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const BUCKET = "sign-documents";

export interface SignRequest {
  id: string;
  title: string;
  message: string;
  senderName: string;
  signerName: string;
  signerEmail: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  fileSha256: string;
  storageEtag: string;
  status: RequestStatus;
  sentAt: string;
  expiresOn: string;
  signedAt: string | null;
  signedName: string | null;
  signaturePath: string | null;
  signerIp: string | null;
  signerAgent: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  canceledAt: string | null;
}

interface Row {
  id: string;
  title: string;
  message: string;
  sender_name: string;
  signer_name: string;
  signer_email: string;
  file_path: string;
  file_name: string;
  file_size: number;
  file_sha256: string;
  storage_etag: string;
  status: RequestStatus;
  sent_at: string;
  expires_on: string;
  signed_at: string | null;
  signed_name: string | null;
  signature_path: string | null;
  signer_ip: string | null;
  signer_agent: string | null;
  declined_at: string | null;
  decline_reason: string | null;
  canceled_at: string | null;
}

function toRequest(r: Row): SignRequest {
  return {
    id: r.id,
    title: r.title,
    message: r.message,
    senderName: r.sender_name,
    signerName: r.signer_name,
    signerEmail: r.signer_email,
    filePath: r.file_path,
    fileName: r.file_name,
    fileSize: r.file_size,
    fileSha256: r.file_sha256,
    storageEtag: r.storage_etag,
    status: r.status,
    sentAt: r.sent_at,
    expiresOn: r.expires_on,
    signedAt: r.signed_at,
    signedName: r.signed_name,
    signaturePath: r.signature_path,
    signerIp: r.signer_ip,
    signerAgent: r.signer_agent,
    declinedAt: r.declined_at,
    declineReason: r.decline_reason,
    canceledAt: r.canceled_at,
  };
}

/** Code d'erreur renvoyé par une fonction sign.* (« expired »…). */
export function errorCode(error: unknown): string | null {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : null;
}

function useUserId(): string | null {
  return useSession().session?.user.id ?? null;
}

function useWrite<A, R>(fn: (args: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: ["requests"] }),
  });
}

export function useRequests() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["requests", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<SignRequest[]> => {
      const { data, error } = await supabase
        .from("requests")
        .select("*")
        .order("sent_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as Row[]).map(toRequest);
    },
  });
}

/** Adresse de la page de signature pour un lien. */
export function signLink(token: string): string {
  const origin =
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : (process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-pilot.pages.dev");
  return `${origin}/sign/s/${token}`;
}

/** Secondes jusqu'à 30 jours après la date limite : durée du lien de lecture du PDF. */
function readSeconds(expiresOn: string): number {
  const end = new Date(`${expiresOn}T23:59:59Z`).getTime() + 30 * 86400000;
  return Math.max(3600, Math.round((end - Date.now()) / 1000));
}

async function readUrl(path: string, expiresOn: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, readSeconds(expiresOn));
  if (error || !data) throw error ?? new Error("signed_url");
  return data.signedUrl;
}

/** Empreinte SHA-256 (hexadécimal) d'un fichier, calculée dans le navigateur. */
export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface NewRequest {
  file: File;
  title: string;
  message: string;
  senderName: string;
  signerName: string;
  signerEmail: string;
  expiresOn: string;
}

/** Dépose le PDF, puis crée la demande ; rend son id et le lien de signature. */
export function useCreateRequest() {
  const userId = useUserId();
  return useWrite(async (r: NewRequest): Promise<{ id: string; token: string }> => {
    if (!userId) throw new Error("forbidden");
    const path = `${userId}/${crypto.randomUUID()}.pdf`;
    const hash = await sha256Hex(r.file);
    const up = await supabase.storage
      .from(BUCKET)
      .upload(path, r.file, { contentType: "application/pdf", upsert: false });
    if (up.error) throw new Error("upload");
    try {
      const { data, error } = await supabase.rpc("create_request", {
        p: {
          title: r.title.trim(),
          message: r.message.trim(),
          sender_name: r.senderName.trim(),
          signer_name: r.signerName.trim(),
          signer_email: r.signerEmail.trim(),
          file_path: path,
          file_name: r.file.name.slice(0, 255),
          file_size: r.file.size,
          file_sha256: hash,
          file_url: await readUrl(path, r.expiresOn),
          expires_on: r.expiresOn,
        },
      });
      if (error) throw error;
      return data as { id: string; token: string };
    } catch (e) {
      // La demande n'existe pas : le PDF déposé ne sert à rien.
      await supabase.storage.from(BUCKET).remove([path]);
      throw e;
    }
  });
}

/**
 * Nouveau lien de signature (l'ancien ne marche plus). Une demande expirée
 * repart pour 14 jours.
 */
export function useRenewLink() {
  return useWrite(async (r: SignRequest): Promise<string> => {
    const today = todayIso();
    const expiresOn = r.expiresOn >= today ? r.expiresOn : addDays(today, DEFAULT_DAYS);
    const { data, error } = await supabase.rpc("renew_link", {
      p_request: r.id,
      p_file_url: await readUrl(r.filePath, expiresOn),
      p_expires_on: expiresOn,
    });
    if (error) throw error;
    return data as string;
  });
}

export function useCancelRequest() {
  return useWrite(async (id: string) => {
    const { error } = await supabase.rpc("cancel_request", { p_request: id });
    if (error) throw error;
  });
}

/** Supprime la demande, puis son PDF du stockage. */
export function useDeleteRequest() {
  return useWrite(async (id: string) => {
    const { data, error } = await supabase.rpc("delete_request", { p_request: id });
    if (error) throw error;
    await supabase.storage.from(BUCKET).remove([data as string]);
  });
}

/** Lien de lecture court (une heure) pour que le propriétaire ouvre son PDF. */
export async function ownerPdfUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data) throw error ?? new Error("signed_url");
  return data.signedUrl;
}
