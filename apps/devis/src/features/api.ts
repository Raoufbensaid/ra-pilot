/**
 * Données de Ra Devis : entreprise, clients, devis. Lecture directe des tables
 * (protégées par la RLS), écriture uniquement par les fonctions devis.*.
 */
import { useSession } from "@ra/auth";
import type { QuoteLine, QuoteStatus } from "@ra/devis-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface Company {
  name: string;
  address: string;
  siret: string;
  vatNumber: string;
  email: string;
  phone: string;
  vatApplicable: boolean;
  paymentTerms: string;
  validityDays: number;
}

export const EMPTY_COMPANY: Company = {
  name: "",
  address: "",
  siret: "",
  vatNumber: "",
  email: "",
  phone: "",
  vatApplicable: false,
  paymentTerms: "",
  validityDays: 30,
};

export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
}

export interface Party {
  name: string;
  company?: string;
  address: string;
  email: string;
  phone: string;
  siret?: string;
  vat_number?: string;
  payment_terms?: string;
}

export interface VatPartRow {
  rate: number;
  base_cents: number;
  vat_cents: number;
}

export interface Quote {
  id: string;
  clientId: string | null;
  number: string | null;
  status: QuoteStatus;
  title: string;
  issuedOn: string;
  validUntil: string;
  notes: string;
  vatApplicable: boolean;
  htCents: number;
  vatCents: number;
  ttcCents: number;
  vatByRate: VatPartRow[];
  company: Party | null;
  client: Party | null;
  sentAt: string | null;
  respondedAt: string | null;
  responderName: string | null;
  responseVia: "link" | "owner" | null;
  lines: QuoteLine[];
}

function useUserId() {
  return useSession().session?.user.id ?? null;
}

export function useCompany() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["company", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Company | null> => {
      const { data, error } = await supabase.from("company").select("*").maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        name: data.name,
        address: data.address,
        siret: data.siret,
        vatNumber: data.vat_number,
        email: data.email,
        phone: data.phone,
        vatApplicable: data.vat_applicable,
        paymentTerms: data.payment_terms,
        validityDays: data.validity_days,
      };
    },
  });
}

export function useSaveCompany() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (c: Company) => {
      const { error } = await supabase.rpc("save_company", {
        p: {
          name: c.name,
          address: c.address,
          siret: c.siret,
          vat_number: c.vatNumber,
          email: c.email,
          phone: c.phone,
          vat_applicable: c.vatApplicable,
          payment_terms: c.paymentTerms,
          validity_days: c.validityDays,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["company"] }),
  });
}

export function useClients() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["clients", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Client[]> => {
      const { data, error } = await supabase
        .from("clients")
        .select("id, name, company, email, phone, address")
        .is("archived_at", null)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSaveClient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (c: Omit<Client, "id"> & { id?: string }): Promise<string> => {
      const { data, error } = await supabase.rpc("save_client", { p: c });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["clients"] }),
  });
}

export function useArchiveClient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("archive_client", { p_client: id });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["clients"] }),
  });
}

interface QuoteRow {
  id: string;
  client_id: string | null;
  number: string | null;
  status: QuoteStatus;
  title: string;
  issued_on: string;
  valid_until: string;
  notes: string;
  vat_applicable: boolean;
  ht_cents: number;
  vat_cents: number;
  ttc_cents: number;
  vat_by_rate: VatPartRow[];
  company_snapshot: Party | null;
  client_snapshot: Party | null;
  sent_at: string | null;
  responded_at: string | null;
  responder_name: string | null;
  response_via: "link" | "owner" | null;
  quote_lines?: {
    position: number;
    label: string;
    quantity: number;
    unit: string;
    unit_price_cents: number;
    vat_rate: number;
    line_date: string | null;
  }[];
}

function toQuote(r: QuoteRow): Quote {
  return {
    id: r.id,
    clientId: r.client_id,
    number: r.number,
    status: r.status,
    title: r.title,
    issuedOn: r.issued_on,
    validUntil: r.valid_until,
    notes: r.notes,
    vatApplicable: r.vat_applicable,
    htCents: Number(r.ht_cents),
    vatCents: Number(r.vat_cents),
    ttcCents: Number(r.ttc_cents),
    vatByRate: r.vat_by_rate,
    company: r.company_snapshot,
    client: r.client_snapshot,
    sentAt: r.sent_at,
    respondedAt: r.responded_at,
    responderName: r.responder_name,
    responseVia: r.response_via,
    lines: [...(r.quote_lines ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((l) => ({
        label: l.label,
        quantity: Number(l.quantity),
        unit: l.unit,
        unitPriceCents: Number(l.unit_price_cents),
        vatRate: l.vat_rate,
        date: l.line_date,
      })),
  };
}

export function useQuotes() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["quotes", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Quote[]> => {
      const { data, error } = await supabase
        .from("quotes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as QuoteRow[]).map(toQuote);
    },
  });
}

export function useQuote(id: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: ["quotes", userId, id],
    enabled: userId !== null && Boolean(id),
    queryFn: async (): Promise<Quote> => {
      const { data, error } = await supabase
        .from("quotes")
        .select("*, quote_lines(*)")
        .eq("id", id as string)
        .single();
      if (error) throw error;
      return toQuote(data as QuoteRow);
    },
  });
}

export interface QuoteDraft {
  id?: string;
  clientId: string | null;
  title: string;
  issuedOn: string;
  validUntil: string;
  notes: string;
  lines: QuoteLine[];
}

function useQuoteMutation<A, R>(fn: (args: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: ["quotes"] }),
  });
}

export function useSaveQuote() {
  return useQuoteMutation(async (d: QuoteDraft): Promise<string> => {
    const { data, error } = await supabase.rpc("save_quote", {
      p: {
        id: d.id ?? null,
        client_id: d.clientId,
        title: d.title,
        issued_on: d.issuedOn,
        valid_until: d.validUntil,
        notes: d.notes,
        lines: d.lines.map((l) => ({
          label: l.label,
          quantity: l.quantity,
          unit: l.unit,
          unit_price_cents: l.unitPriceCents,
          vat_rate: l.vatRate,
          date: l.date ?? null,
        })),
      },
    });
    if (error) throw error;
    return data as string;
  });
}

/** Adresse publique d'un devis envoyé, à transmettre au client. */
export function quoteLink(token: string): string {
  const site =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : (process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-pilot.pages.dev");
  return `${site}/devis/q/${token}`;
}

export function useSendQuote() {
  return useQuoteMutation(async (id: string): Promise<{ number: string; token: string }> => {
    const { data, error } = await supabase.rpc("send_quote", { p_quote: id });
    if (error) throw error;
    return data as { number: string; token: string };
  });
}

export function useRenewLink() {
  return useQuoteMutation(async (id: string): Promise<string> => {
    const { data, error } = await supabase.rpc("renew_link", { p_quote: id });
    if (error) throw error;
    return data as string;
  });
}

export function useSetStatus() {
  return useQuoteMutation(async (a: { id: string; status: "sent" | "accepted" | "refused" }) => {
    const { error } = await supabase.rpc("set_quote_status", { p_quote: a.id, p_status: a.status });
    if (error) throw error;
  });
}

export function useDuplicateQuote() {
  return useQuoteMutation(async (id: string): Promise<string> => {
    const { data, error } = await supabase.rpc("duplicate_quote", { p_quote: id });
    if (error) throw error;
    return data as string;
  });
}

export function useDeleteQuote() {
  return useQuoteMutation(async (id: string) => {
    const { error } = await supabase.rpc("delete_quote", { p_quote: id });
    if (error) throw error;
  });
}

/** Code d'erreur métier renvoyé par la base (« company_missing »…), sinon null. */
export function errorCode(e: unknown): string | null {
  const message = (e as { message?: string } | null)?.message ?? "";
  return /^[a-z_]+$/.test(message) ? message : null;
}
