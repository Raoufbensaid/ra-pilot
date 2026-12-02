import {
  Badge,
  Chips,
  EmptyState,
  ErrorNotice,
  formatDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  SearchBox,
  useOrg,
} from "@ra/kit";
import { Button, confirm, Field, space, Text, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { FileText, Folder, FolderOpen, Image as ImageIcon } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useDeleteFolder, useFolders, useSaveFolder, useSearch, useUpload } from "@/features/api";
import { FilePicker } from "@/features/file-picker";
import { language } from "@/i18n";

type TypeFilter = "all" | "pdf" | "image" | "text";
const MIME: Record<TypeFilter, string> = {
  all: "",
  pdf: "application/pdf",
  image: "image/",
  text: "text/",
};

export function sizeLabel(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", language === "fr" ? "," : ".")} Mo`;
}

/** Explorateur : dossiers, recherche, filtres, ajout de fichiers. */
export default function Browse() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const folders = useFolders();
  const saveFolder = useSaveFolder();
  const delFolder = useDeleteFolder();
  const upload = useUpload();
  const [folder, setFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [archived, setArchived] = useState(false);
  const [newFolder, setNewFolder] = useState("");
  const results = useSearch({ q: query, folder_id: folder ?? "", mime: MIME[type], archived });

  return (
    <Page>
      <PageHeader
        title={t("browse.title")}
        subtitle={t("browse.subtitle")}
        actions={
          <FilePicker
            label={upload.isPending ? t("browse.uploading") : t("browse.upload")}
            unavailable=""
            onPick={(file) =>
              upload.mutate(
                {
                  file: file.body,
                  name: file.name,
                  type: file.type,
                  docId: null,
                  meta: { title: file.name.replace(/\.[^.]+$/, ""), folder_id: folder ?? "" },
                },
                { onSuccess: (id) => router.navigate(`/doc/${id}` as never) },
              )
            }
          />
        }
      />
      <ErrorNotice
        error={upload.error ?? folders.error ?? saveFolder.error ?? delFolder.error}
        appKey="docs"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.sm }}
      >
        <Pressable
          onPress={() => setFolder(null)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            padding: space.sm,
            borderRadius: 10,
            backgroundColor: folder === null ? c.primary : c.surface,
          }}
        >
          <FolderOpen size={16} color={folder === null ? c.onPrimary : c.text} strokeWidth={1.75} />
          <Text style={[textStyles.meta, { color: folder === null ? c.onPrimary : c.text }]}>
            {t("browse.all")}
          </Text>
        </Pressable>
        {(folders.data ?? []).map((f) => (
          <Pressable
            key={f.id}
            onPress={() => setFolder(f.id)}
            onLongPress={() =>
              can("manager") &&
              confirm(t("browse.deleteFolder"), t("kit.delete"), t("kit.cancel"), () =>
                delFolder.mutate(f.id),
              )
            }
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              padding: space.sm,
              borderRadius: 10,
              backgroundColor: folder === f.id ? c.primary : c.surface,
            }}
          >
            <Folder size={16} color={folder === f.id ? c.onPrimary : c.text} strokeWidth={1.75} />
            <Text style={[textStyles.meta, { color: folder === f.id ? c.onPrimary : c.text }]}>
              {f.name} ({f.count})
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field
            label={t("browse.folderName")}
            value={newFolder}
            onChangeText={setNewFolder}
            maxLength={120}
          />
        </View>
        <Button
          variant="secondary"
          label={t("browse.newFolder")}
          loading={saveFolder.isPending}
          onPress={() =>
            newFolder.trim() &&
            saveFolder.mutate(
              { parent: null, name: newFolder },
              { onSuccess: () => setNewFolder("") },
            )
          }
        />
      </View>
      <SearchBox value={query} onChange={setQuery} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <Chips<TypeFilter>
          value={type}
          onChange={setType}
          options={(["all", "pdf", "image", "text"] as const).map((k) => ({
            value: k,
            label: t(`browse.types.${k}`),
          }))}
        />
        <Chips
          value={archived ? "yes" : "no"}
          onChange={(v) => setArchived(v === "yes")}
          options={[
            { value: "no", label: t("kit.all") },
            { value: "yes", label: t("browse.archived") },
          ]}
        />
      </View>
      {results.isLoading ? <Loading /> : null}
      <ErrorNotice error={results.error} appKey="docs" />
      {results.data && results.data.length === 0 ? (
        <EmptyState title={t("browse.empty")} body={t("browse.emptyBody")} />
      ) : null}
      {(results.data ?? []).length ? (
        <ListCard>
          {(results.data ?? []).map((d) => (
            <ListRow
              key={d.id}
              title={d.title}
              leading={
                d.mime?.startsWith("image/") ? (
                  <ImageIcon size={20} color={c.textSecondary} strokeWidth={1.5} />
                ) : (
                  <FileText size={20} color={c.textSecondary} strokeWidth={1.5} />
                )
              }
              meta={[
                d.file_name ?? t("doc.noFile"),
                sizeLabel(d.size_bytes),
                formatDate(d.updated_at.slice(0, 10), language),
                d.entity_kind ? t(`entity.${d.entity_kind}`) : "",
                d.tags.map((x) => `#${x}`).join(" "),
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  {d.current_version > 1 ? (
                    <Badge label={t("browse.version", { n: d.current_version })} />
                  ) : null}
                  {d.visibility !== "org" ? (
                    <Badge label={t(`visibility.${d.visibility}`)} tone="warning" />
                  ) : null}
                </View>
              }
              onPress={() => router.navigate(`/doc/${d.id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
