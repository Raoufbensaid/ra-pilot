import {
  EmptyState,
  ErrorNotice,
  formatCents,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  SearchBox,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { type Supplier, useArchiveSupplier, useSaveSupplier, useSuppliers } from "@/features/api";
import { language } from "@/i18n";

const EMPTY = {
  name: "",
  contact_name: "",
  email: "",
  phone: "",
  address: "",
  siret: "",
  payment_days: "30",
  notes: "",
  rating: "",
};

function Editor({ supplier, onDone }: { supplier: Supplier | null; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveSupplier();
  const [f, setF] = useState<Record<string, string>>(
    supplier
      ? {
          name: supplier.name,
          contact_name: supplier.contact_name,
          email: supplier.email,
          phone: supplier.phone,
          address: supplier.address,
          siret: supplier.siret,
          payment_days: String(supplier.payment_days),
          notes: supplier.notes,
          rating: supplier.rating ? String(supplier.rating) : "",
        }
      : EMPTY,
  );
  const [error, setError] = useState<string | null>(null);
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Card>
      <Field
        label={t("suppliers.name")}
        value={f.name ?? ""}
        onChangeText={set("name")}
        maxLength={200}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field
            label={t("suppliers.contact")}
            value={f.contact_name ?? ""}
            onChangeText={set("contact_name")}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field
            label={t("suppliers.email")}
            value={f.email ?? ""}
            onChangeText={set("email")}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 160 }}>
          <Field
            label={t("suppliers.phone")}
            value={f.phone ?? ""}
            onChangeText={set("phone")}
            keyboardType="phone-pad"
          />
        </View>
      </View>
      <Field
        label={t("suppliers.address")}
        value={f.address ?? ""}
        onChangeText={set("address")}
        maxLength={500}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 180 }}>
          <Field
            label={t("suppliers.siret")}
            value={f.siret ?? ""}
            onChangeText={set("siret")}
            keyboardType="number-pad"
          />
        </View>
        <View style={{ width: 160 }}>
          <Field
            label={t("suppliers.days")}
            value={f.payment_days ?? ""}
            onChangeText={set("payment_days")}
            keyboardType="number-pad"
          />
        </View>
        <View style={{ width: 120 }}>
          <Field
            label={t("suppliers.rating")}
            value={f.rating ?? ""}
            onChangeText={set("rating")}
            keyboardType="number-pad"
          />
        </View>
      </View>
      <Field
        label={t("suppliers.notes")}
        value={f.notes ?? ""}
        onChangeText={set("notes")}
        multiline
        maxLength={2000}
      />
      {error ? <Notice tone="error" text={error} /> : null}
      <ErrorNotice error={save.error} appKey="achats" />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button
          label={t("kit.save")}
          loading={save.isPending}
          onPress={() => {
            if (!f.name?.trim()) return setError(t("kit.required"));
            if (f.siret && !/^\d{14}$/.test(f.siret)) return setError(t("errors.invalid_supplier"));
            setError(null);
            save.mutate(
              {
                id: supplier?.id ?? null,
                data: { ...f, payment_days: Number(f.payment_days) || 30 },
              },
              { onSuccess: onDone },
            );
          }}
        />
        <Button variant="ghost" label={t("kit.cancel")} onPress={onDone} />
      </View>
    </Card>
  );
}

/** Fournisseurs : coordonnées, conditions, volume d'achat. */
export default function Suppliers() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useSuppliers();
  const archive = useArchiveSupplier();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined);
  const shown = (list.data ?? []).filter(
    (s) => !s.archived_at && (!query || matches(`${s.name} ${s.contact_name} ${s.email}`, query)),
  );
  return (
    <Page narrow>
      <PageHeader
        title={t("suppliers.title")}
        subtitle={t("suppliers.subtitle")}
        actions={
          can("manager") ? (
            <Button label={t("suppliers.new")} onPress={() => setEditing(null)} />
          ) : undefined
        }
      />
      {editing !== undefined ? (
        <Editor
          key={editing?.id ?? "new"}
          supplier={editing}
          onDone={() => setEditing(undefined)}
        />
      ) : null}
      <SearchBox value={query} onChange={setQuery} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? archive.error} appKey="achats" />
      {list.data && shown.length === 0 ? <EmptyState title={t("suppliers.empty")} /> : null}
      <ListCard>
        {shown.map((s) => (
          <ListRow
            key={s.id}
            title={s.name}
            meta={[
              s.contact_name,
              s.email,
              s.phone,
              `${s.payment_days} j`,
              t("suppliers.spend", { amount: formatCents(s.spend_year_cents, language) }),
              s.rating ? "★".repeat(s.rating) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            right={
              can("manager") ? (
                <View style={{ flexDirection: "row" }}>
                  <Button variant="ghost" label={t("kit.edit")} onPress={() => setEditing(s)} />
                  <Button
                    variant="ghost"
                    label={t("suppliers.archive")}
                    onPress={() => archive.mutate({ id: s.id, archived: true })}
                  />
                </View>
              ) : undefined
            }
          />
        ))}
      </ListCard>
    </Page>
  );
}
