import {
  Badge,
  Chips,
  centsToInput,
  EmptyState,
  ErrorNotice,
  formatCents,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  parseEuros,
  SearchBox,
  Section,
  SelectField,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  type Product,
  useArchiveProduct,
  useCatalog,
  useSaveProduct,
  useSaveWarehouse,
  useSuppliers,
  useWarehouses,
} from "@/features/api";
import { ScanField } from "@/features/scan";
import { language } from "@/i18n";

const NONE = "__none__";
const qty = (v: number) => Number(v).toLocaleString(language, { maximumFractionDigits: 3 });

function Editor({ product, onDone }: { product: Product | null; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveProduct();
  const suppliers = useSuppliers();
  const [f, setF] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setF({
      sku: product?.sku ?? "",
      barcode: product?.barcode ?? "",
      name: product?.name ?? "",
      category: product?.category ?? "",
      unit: product?.unit ?? "u",
      price: product ? centsToInput(product.price_cents, language) : "",
      min: product ? String(product.min_qty) : "0",
      reorder: product ? String(product.reorder_qty) : "0",
      supplier: product?.supplier_id ?? NONE,
    });
  }, [product]);
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const submit = () => {
    const price = f.price?.trim() ? parseEuros(f.price) : 0;
    const min = Number((f.min ?? "0").replace(",", "."));
    const reorder = Number((f.reorder ?? "0").replace(",", "."));
    if (price === null) return setError(t("kit.invalidAmount"));
    if (!(min >= 0) || !(reorder >= 0)) return setError(t("kit.invalidNumber"));
    if (!f.sku?.trim() || !f.name?.trim()) return setError(t("kit.required"));
    setError(null);
    save.mutate(
      {
        id: product?.id ?? null,
        data: {
          sku: f.sku,
          barcode: f.barcode,
          name: f.name,
          category: f.category,
          unit: f.unit,
          price_cents: price,
          min_qty: min,
          reorder_qty: reorder,
          supplier_id: f.supplier === NONE ? "" : f.supplier,
        },
      },
      { onSuccess: onDone },
    );
  };
  return (
    <Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 160 }}>
          <Field
            label={t("products.sku")}
            value={f.sku ?? ""}
            onChangeText={set("sku")}
            autoCapitalize="characters"
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 160 }}>
          <Field
            label={t("products.barcode")}
            value={f.barcode ?? ""}
            onChangeText={set("barcode")}
          />
        </View>
      </View>
      <Field
        label={t("products.name")}
        value={f.name ?? ""}
        onChangeText={set("name")}
        maxLength={200}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 160 }}>
          <Field
            label={t("products.category")}
            value={f.category ?? ""}
            onChangeText={set("category")}
          />
        </View>
        <View style={{ width: 100 }}>
          <Field label={t("products.unit")} value={f.unit ?? ""} onChangeText={set("unit")} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Field
            label={t("products.price")}
            value={f.price ?? ""}
            onChangeText={set("price")}
            keyboardType="decimal-pad"
          />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Field
            label={t("products.minQty")}
            value={f.min ?? ""}
            onChangeText={set("min")}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label={t("products.reorderQty")}
            value={f.reorder ?? ""}
            onChangeText={set("reorder")}
            keyboardType="decimal-pad"
          />
        </View>
      </View>
      <SelectField
        label={t("products.supplier")}
        value={f.supplier ?? NONE}
        onChange={set("supplier")}
        options={[
          { value: NONE, label: t("products.noSupplier") },
          ...(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name })),
        ]}
      />
      {error ? <Notice tone="error" text={error} /> : null}
      <ErrorNotice error={save.error} appKey="stock" />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button label={t("kit.save")} onPress={submit} loading={save.isPending} />
        <Button variant="ghost" label={t("kit.cancel")} onPress={onDone} />
      </View>
    </Card>
  );
}

/** Catalogue : recherche, scan, fiches, quantités par entrepôt, entrepôts. */
export default function Products() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const catalog = useCatalog();
  const warehouses = useWarehouses();
  const archive = useArchiveProduct();
  const addWarehouse = useSaveWarehouse();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"active" | "low" | "archived">("active");
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const [warehouseName, setWarehouseName] = useState("");
  const list = (catalog.data ?? []).filter(
    (p) =>
      (filter === "archived" ? p.archived : !p.archived) &&
      (filter !== "low" || (p.min_qty > 0 && p.qty <= p.min_qty)) &&
      (!query || matches(`${p.sku} ${p.name} ${p.category} ${p.barcode ?? ""}`, query)),
  );
  const whName = (id: string) => warehouses.data?.find((w) => w.id === id)?.name ?? "?";
  return (
    <Page>
      <PageHeader
        title={t("products.title")}
        subtitle={t("products.subtitle")}
        actions={
          can("manager") ? (
            <Button label={t("products.add")} onPress={() => setEditing(null)} />
          ) : undefined
        }
      />
      {editing !== undefined ? (
        <Editor product={editing} onDone={() => setEditing(undefined)} />
      ) : null}
      <ScanField
        onFound={(id) => {
          const p = catalog.data?.find((x) => x.id === id);
          if (p) {
            setQuery(p.sku);
            setFilter(p.archived ? "archived" : "active");
          }
        }}
      />
      <SearchBox value={query} onChange={setQuery} />
      <Chips
        value={filter}
        onChange={setFilter}
        options={[
          { value: "active", label: t("kit.all") },
          { value: "low", label: t("products.low") },
          { value: "archived", label: t("products.unarchive") },
        ]}
      />
      {catalog.isLoading ? <Loading /> : null}
      <ErrorNotice error={catalog.error ?? archive.error} appKey="stock" />
      {catalog.data && catalog.data.length === 0 ? (
        <EmptyState title={t("products.empty")} body={t("products.emptyBody")} />
      ) : null}
      {list.length ? (
        <ListCard>
          {list.map((p) => (
            <ListRow
              key={p.id}
              title={`${p.sku} · ${p.name}`}
              meta={[
                p.category,
                formatCents(p.price_cents, language),
                `${t("products.cost")} ${formatCents(p.cost_cents, language)}`,
                Object.entries(p.levels)
                  .map(([w, q]) => `${whName(w)} ${qty(q)}`)
                  .join(", "),
                p.supplier_name,
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Badge
                    label={`${qty(p.qty)} ${p.unit}`}
                    tone={p.min_qty > 0 && p.qty <= p.min_qty ? "warning" : "neutral"}
                  />
                  {can("manager") ? (
                    <View style={{ flexDirection: "row" }}>
                      <Button
                        variant="ghost"
                        label={t("products.edit")}
                        onPress={() => setEditing(p)}
                      />
                      <Button
                        variant="ghost"
                        label={p.archived ? t("products.unarchive") : t("products.archive")}
                        onPress={() => archive.mutate({ id: p.id, archived: !p.archived })}
                      />
                    </View>
                  ) : null}
                </View>
              }
            />
          ))}
        </ListCard>
      ) : null}
      <Section title={t("products.warehouses")}>
        <Card>
          {(warehouses.data ?? []).map((w) => (
            <Text key={w.id} style={[textStyles.body, { color: c.text }]}>
              {w.name}
            </Text>
          ))}
          {can("manager") ? (
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("products.warehouseName")}
                  value={warehouseName}
                  onChangeText={setWarehouseName}
                  maxLength={80}
                />
              </View>
              <Button
                variant="secondary"
                label={t("products.newWarehouse")}
                loading={addWarehouse.isPending}
                onPress={() =>
                  warehouseName.trim() &&
                  addWarehouse.mutate(
                    { name: warehouseName },
                    { onSuccess: () => setWarehouseName("") },
                  )
                }
              />
            </View>
          ) : null}
          <ErrorNotice error={addWarehouse.error} appKey="stock" />
        </Card>
      </Section>
    </Page>
  );
}
