import {
  Badge,
  DateField,
  ErrorNotice,
  formatDate,
  isIsoDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
  SelectField,
} from "@ra/kit";
import { Button, Card, confirm, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Platform, View } from "react-native";
import {
  type Doc,
  type EntityKind,
  fileUrl,
  useArchive,
  useCreateShare,
  useDeleteDoc,
  useDoc,
  useFolders,
  useRevokeShare,
  useSaveDoc,
  useUpload,
  type Visibility,
} from "@/features/api";
import { FilePicker, Preview } from "@/features/file-picker";
import { language } from "@/i18n";
import { sizeLabel } from "../index";

const NONE = "__none__";
const ENTITIES: EntityKind[] = ["client", "project", "employee", "ticket", "supplier"];

function Details({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const folders = useFolders();
  const save = useSaveDoc();
  const [f, setF] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(
    () =>
      setF({
        title: doc.title,
        description: doc.description,
        tags: doc.tags.join(", "),
        folder: doc.folder_id ?? NONE,
        visibility: doc.visibility,
        entity: doc.entity_kind ?? NONE,
        entity_id: doc.entity_id ?? "",
        retention: doc.retention_until ?? "",
      }),
    [doc],
  );
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Card>
      <Field
        label={t("doc.titleField")}
        value={f.title ?? ""}
        onChangeText={set("title")}
        maxLength={200}
        editable={doc.can_edit}
      />
      <Field
        label={t("doc.description")}
        value={f.description ?? ""}
        onChangeText={set("description")}
        multiline
        maxLength={2000}
        editable={doc.can_edit}
      />
      <Field
        label={t("doc.tags")}
        value={f.tags ?? ""}
        onChangeText={set("tags")}
        editable={doc.can_edit}
      />
      {doc.can_edit ? (
        <>
          <SelectField
            label={t("doc.folder")}
            value={f.folder ?? NONE}
            onChange={set("folder")}
            options={[
              { value: NONE, label: t("doc.noFolder") },
              ...(folders.data ?? []).map((x) => ({ value: x.id, label: x.name })),
            ]}
          />
          <SelectField<Visibility>
            label={t("doc.visibility")}
            value={(f.visibility as Visibility) ?? "org"}
            onChange={set("visibility")}
            options={(["org", "managers", "private"] as const).map((v) => ({
              value: v,
              label: t(`visibility.${v}`),
            }))}
          />
          {doc.entity_kind !== "signature" ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <View style={{ flexGrow: 1, flexBasis: 180 }}>
                <SelectField
                  label={t("doc.entity")}
                  value={f.entity ?? NONE}
                  onChange={set("entity")}
                  options={[
                    { value: NONE, label: t("doc.noEntity") },
                    ...ENTITIES.map((e) => ({ value: e, label: t(`entity.${e}`) })),
                  ]}
                />
              </View>
              {f.entity !== NONE ? (
                <View style={{ flexGrow: 1, flexBasis: 180 }}>
                  <Field
                    label={t("doc.entityId")}
                    value={f.entity_id ?? ""}
                    onChangeText={set("entity_id")}
                    maxLength={80}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          <DateField
            label={t("doc.retention")}
            value={f.retention ?? ""}
            onChange={set("retention")}
          />
          <Text style={[textStyles.meta]}>{t("doc.retentionHint")}</Text>
          {error ? <Notice tone="error" text={error} /> : null}
          {saved ? <Notice text={t("kit.saved")} /> : null}
          <ErrorNotice error={save.error} appKey="docs" />
          <Button
            label={t("kit.save")}
            loading={save.isPending}
            onPress={() => {
              if (f.retention && !isIsoDate(f.retention)) return setError(t("kit.invalidDate"));
              setError(null);
              setSaved(false);
              save.mutate(
                {
                  id: doc.id,
                  data: {
                    title: f.title,
                    description: f.description,
                    folder_id: f.folder === NONE ? "" : f.folder,
                    visibility: f.visibility,
                    tags: (f.tags ?? "")
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                    entity_kind:
                      doc.entity_kind === "signature"
                        ? "signature"
                        : f.entity === NONE
                          ? ""
                          : f.entity,
                    entity_id:
                      doc.entity_kind === "signature"
                        ? doc.entity_id
                        : f.entity === NONE
                          ? ""
                          : f.entity_id,
                    retention_until: f.retention,
                  },
                },
                { onSuccess: () => setSaved(true) },
              );
            }}
          />
        </>
      ) : null}
    </Card>
  );
}

/** Fiche d'un document : aperçu, informations, versions, partage, historique. */
export default function DocScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const doc = useDoc(String(id));
  const upload = useUpload();
  const share = useCreateShare();
  const revoke = useRevokeShare();
  const archive = useArchive();
  const del = useDeleteDoc();
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [days, setDays] = useState("7");
  const [max, setMax] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const d = doc.data;
  const current = d?.versions.find((v) => v.version === d.current_version);

  useEffect(() => {
    setPreview(null);
    if (current && (Platform.OS === "web" || current.mime.startsWith("image/")))
      void fileUrl(current.storage_path).then(setPreview);
  }, [current]);

  const open = async (path: string) => {
    const url = await fileUrl(path);
    if (!url) return;
    if (Platform.OS === "web") window.open(url, "_blank", "noopener");
    else void Linking.openURL(url);
  };

  return (
    <Page narrow>
      <Button variant="ghost" label={t("doc.back")} onPress={() => router.navigate("/" as never)} />
      {doc.isLoading ? <Loading /> : null}
      <ErrorNotice
        error={
          doc.error ?? upload.error ?? share.error ?? revoke.error ?? archive.error ?? del.error
        }
        appKey="docs"
      />
      {d ? (
        <>
          <PageHeader
            title={d.title}
            subtitle={[
              t("doc.by", { name: d.author }),
              d.entity_kind ? `${t(`entity.${d.entity_kind}`)} ${d.entity_id ?? ""}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            actions={
              <Badge
                label={t(`visibility.${d.visibility}`)}
                tone={d.visibility === "org" ? "neutral" : "warning"}
              />
            }
          />
          {current ? (
            <Section title={t("doc.preview")}>
              {preview ? <Preview url={preview} mime={current.mime} title={d.title} /> : null}
              <Button
                variant="secondary"
                label={`${t("doc.open")} · ${current.file_name}`}
                onPress={() => void open(current.storage_path)}
              />
            </Section>
          ) : (
            <Notice text={t("doc.noFile")} />
          )}
          <Section title={t("doc.details")}>
            <Details doc={d} />
          </Section>
          <Section title={t("doc.versions")}>
            <ListCard>
              {d.versions.map((v) => (
                <ListRow
                  key={v.version}
                  title={`v${v.version} · ${v.file_name}`}
                  meta={[
                    sizeLabel(v.size_bytes),
                    new Date(v.at).toLocaleString(language),
                    v.by,
                    v.note,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onPress={() => void open(v.storage_path)}
                />
              ))}
            </ListCard>
            {d.can_edit && !d.archived_at ? (
              <Card>
                <Field
                  label={t("doc.versionNote")}
                  value={note}
                  onChangeText={setNote}
                  maxLength={500}
                />
                <FilePicker
                  label={t("doc.newVersion")}
                  unavailable=""
                  onPick={(file) =>
                    upload.mutate(
                      { file: file.body, name: file.name, type: file.type, docId: d.id, note },
                      { onSuccess: () => setNote("") },
                    )
                  }
                />
              </Card>
            ) : null}
          </Section>
          {d.can_edit && current && !d.archived_at ? (
            <Section title={t("doc.share")}>
              <Card>
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={t("doc.shareDays")}
                      value={days}
                      onChangeText={setDays}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={t("doc.shareMax")}
                      value={max}
                      onChangeText={setMax}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
                <Button
                  variant="secondary"
                  label={t("doc.createShare")}
                  loading={share.isPending}
                  onPress={() =>
                    share.mutate(
                      { doc: d, days: Number(days) || 7, max: max.trim() ? Number(max) : null },
                      { onSuccess: setLink },
                    )
                  }
                />
                {link ? <Notice text={`${t("doc.shareCreated")} ${link}`} /> : null}
              </Card>
              {d.shares.length ? (
                <ListCard>
                  {d.shares.map((s) => (
                    <ListRow
                      key={s.id}
                      title={formatDate(s.expires_at.slice(0, 10), language)}
                      meta={
                        t("doc.downloads", { n: s.downloads }) +
                        (s.max_downloads ? ` / ${s.max_downloads}` : "")
                      }
                      right={
                        s.revoked ? (
                          <Badge label={t("doc.revoked")} />
                        ) : (
                          <Button
                            variant="ghost"
                            label={t("doc.revoke")}
                            onPress={() => revoke.mutate(s.id)}
                          />
                        )
                      }
                    />
                  ))}
                </ListCard>
              ) : null}
            </Section>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {d.can_edit ? (
              <Button
                variant="secondary"
                label={d.archived_at ? t("doc.unarchive") : t("doc.archive")}
                onPress={() => archive.mutate({ id: d.id, archived: !d.archived_at })}
              />
            ) : null}
            {d.can_delete ? (
              <Button
                variant="danger"
                label={t("doc.delete")}
                onPress={() =>
                  confirm(t("kit.deleteConfirm"), t("kit.delete"), t("kit.cancel"), () =>
                    del.mutate(d.id, { onSuccess: () => router.navigate("/" as never) }),
                  )
                }
              />
            ) : null}
          </View>
          {d.history.length ? (
            <Section title={t("doc.history")}>
              <ListCard>
                {d.history.slice(0, 30).map((h, i) => (
                  <ListRow
                    key={`${h.at}-${h.action}-${i.toString()}`}
                    title={h.action}
                    meta={`${new Date(h.at).toLocaleString(language)} · ${h.by}`}
                  />
                ))}
              </ListCard>
            </Section>
          ) : null}
          <Text style={[textStyles.meta, { color: c.textFaint }]}>
            {d.retention_until
              ? `${t("doc.retention")} ${formatDate(d.retention_until, language)}`
              : ""}
          </Text>
        </>
      ) : null}
    </Page>
  );
}
