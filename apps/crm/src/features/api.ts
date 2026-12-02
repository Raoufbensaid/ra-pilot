/**
 * Données de Ra CRM : contacts, journal, tâches, affaires. Lecture directe des
 * tables (protégées par la RLS), écriture uniquement par les fonctions crm.*.
 */
import { useSession } from "@ra/auth";
import type { ActivityKind, ContactStatus, Stage } from "@ra/crm-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface Contact {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  status: ContactStatus;
}

export interface Activity {
  id: string;
  contactId: string;
  kind: ActivityKind;
  body: string;
  happenedOn: string;
}

export interface Task {
  id: string;
  contactId: string | null;
  title: string;
  dueOn: string;
  doneAt: string | null;
}

export interface DealRow {
  id: string;
  contactId: string | null;
  title: string;
  amountCents: number;
  stage: Stage;
  expectedOn: string | null;
  closedOn: string | null;
}

/** Code d'erreur renvoyé par une fonction crm.* (« invalid_deal »…). */
export function errorCode(error: unknown): string | null {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : null;
}

function useUserId(): string | null {
  return useSession().session?.user.id ?? null;
}

/** Après une écriture, tout Ra CRM se recharge (petits volumes). */
function useWrite<A, R>(fn: (args: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: ["crm"] }),
  });
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

// ── Contacts ──────────────────────────────────────────────────────────────
export function useContacts() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["crm", "contacts", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Contact[]> => {
      const { data, error } = await supabase
        .from("contacts")
        .select("id, name, company, email, phone, address, notes, status")
        .is("archived_at", null)
        .order("name");
      if (error) throw error;
      return (data ?? []) as Contact[];
    },
  });
}

export type ContactInput = Omit<Contact, "id"> & { id?: string };

export function useSaveContact() {
  return useWrite((c: ContactInput) => rpc<string>("save_contact", { p: c }));
}

export function useArchiveContact() {
  return useWrite((id: string) => rpc<void>("archive_contact", { p_contact: id }));
}

// ── Journal ───────────────────────────────────────────────────────────────
export function useActivities(contactId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: ["crm", "activities", userId, contactId],
    enabled: userId !== null && Boolean(contactId),
    queryFn: async (): Promise<Activity[]> => {
      const { data, error } = await supabase
        .from("activities")
        .select("id, contact_id, kind, body, happened_on")
        .eq("contact_id", contactId ?? "")
        .order("happened_on", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((a) => ({
        id: a.id,
        contactId: a.contact_id,
        kind: a.kind,
        body: a.body,
        happenedOn: a.happened_on,
      }));
    },
  });
}

export function useAddActivity() {
  return useWrite(
    (a: { contactId: string; kind: ActivityKind; body: string; happenedOn: string }) =>
      rpc<string>("add_activity", {
        p: { contact_id: a.contactId, kind: a.kind, body: a.body, happened_on: a.happenedOn },
      }),
  );
}

export function useDeleteActivity() {
  return useWrite((id: string) => rpc<void>("delete_activity", { p_activity: id }));
}

// ── Tâches ────────────────────────────────────────────────────────────────
/** Tâches à faire, et celles faites ces 7 derniers jours. */
export function useTasks() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["crm", "tasks", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Task[]> => {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const { data, error } = await supabase
        .from("tasks")
        .select("id, contact_id, title, due_on, done_at")
        .or(`done_at.is.null,done_at.gte.${since}`)
        .order("due_on")
        .order("title");
      if (error) throw error;
      return (data ?? []).map((t) => ({
        id: t.id,
        contactId: t.contact_id,
        title: t.title,
        dueOn: t.due_on,
        doneAt: t.done_at,
      }));
    },
  });
}

export function useSaveTask() {
  return useWrite((t: { id?: string; contactId: string | null; title: string; dueOn: string }) =>
    rpc<string>("save_task", {
      p: { id: t.id ?? null, contact_id: t.contactId, title: t.title, due_on: t.dueOn },
    }),
  );
}

export function useSetTaskDone() {
  return useWrite((a: { id: string; done: boolean }) =>
    rpc<void>("set_task_done", { p_task: a.id, p_done: a.done }),
  );
}

export function useDeleteTask() {
  return useWrite((id: string) => rpc<void>("delete_task", { p_task: id }));
}

// ── Affaires ──────────────────────────────────────────────────────────────
export function useDeals() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["crm", "deals", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<DealRow[]> => {
      const { data, error } = await supabase
        .from("deals")
        .select("id, contact_id, title, amount_cents, stage, expected_on, closed_on")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((d) => ({
        id: d.id,
        contactId: d.contact_id,
        title: d.title,
        amountCents: Number(d.amount_cents),
        stage: d.stage,
        expectedOn: d.expected_on,
        closedOn: d.closed_on,
      }));
    },
  });
}

export function useSaveDeal() {
  return useWrite(
    (d: {
      id?: string;
      contactId: string | null;
      title: string;
      amountCents: number;
      stage: Stage;
      expectedOn: string | null;
    }) =>
      rpc<string>("save_deal", {
        p: {
          id: d.id ?? null,
          contact_id: d.contactId,
          title: d.title,
          amount_cents: d.amountCents,
          stage: d.stage,
          expected_on: d.expectedOn,
        },
      }),
  );
}

export function useDeleteDeal() {
  return useWrite((id: string) => rpc<void>("delete_deal", { p_deal: id }));
}
