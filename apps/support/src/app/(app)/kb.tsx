import {
  Badge,
  EmptyState,
  ErrorNotice,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  SearchBox,
  Section,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, space, Text, textStyles } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";
import {
  type Article,
  type Macro,
  useArticles,
  useDeleteArticle,
  useDeleteMacro,
  useMacros,
  useSaveArticle,
  useSaveMacro,
} from "@/features/api";

function ArticleEditor({ article, onDone }: { article?: Article; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveArticle();
  const remove = useDeleteArticle();
  const [f, setF] = useState({
    title: article?.title ?? "",
    category: article?.category ?? "",
    body: article?.body ?? "",
    published: article?.published ?? false,
  });
  return (
    <Card>
      <Field
        label={t("kb.titleField")}
        value={f.title}
        onChangeText={(v) => setF({ ...f, title: v })}
        maxLength={200}
      />
      <Field
        label={t("kb.category")}
        value={f.category}
        onChangeText={(v) => setF({ ...f, category: v })}
        maxLength={80}
      />
      <Field
        label={t("kb.body")}
        value={f.body}
        onChangeText={(v) => setF({ ...f, body: v })}
        multiline
        maxLength={20000}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: f.published }}
        onPress={() => setF({ ...f, published: !f.published })}
      >
        <Text style={textStyles.body}>
          {f.published ? "☑" : "☐"} {t("kb.published")}
        </Text>
      </Pressable>
      <ErrorNotice error={save.error ?? remove.error} appKey="support" />
      <Button
        label={t("kb.save")}
        loading={save.isPending}
        onPress={() => save.mutate({ id: article?.id ?? null, data: f }, { onSuccess: onDone })}
      />
      {article ? (
        <Button
          variant="ghost"
          label={t("kb.delete")}
          onPress={() => remove.mutate(article.id, { onSuccess: onDone })}
        />
      ) : null}
    </Card>
  );
}

function MacroEditor({ macro, onDone }: { macro?: Macro; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveMacro();
  const remove = useDeleteMacro();
  const [title, setTitle] = useState(macro?.title ?? "");
  const [body, setBody] = useState(macro?.body ?? "");
  return (
    <Card>
      <Field label={t("kb.titleField")} value={title} onChangeText={setTitle} maxLength={200} />
      <Field label={t("kb.body")} value={body} onChangeText={setBody} multiline maxLength={10000} />
      <ErrorNotice error={save.error ?? remove.error} appKey="support" />
      <Button
        label={t("kb.save")}
        loading={save.isPending}
        onPress={() => save.mutate({ id: macro?.id ?? null, title, body }, { onSuccess: onDone })}
      />
      {macro ? (
        <Button
          variant="ghost"
          label={t("kb.delete")}
          onPress={() => remove.mutate(macro.id, { onSuccess: onDone })}
        />
      ) : null}
    </Card>
  );
}

/** Base de connaissances et réponses types. */
export default function KnowledgeBase() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const manager = can("manager");
  const articles = useArticles();
  const macros = useMacros();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editingMacro, setEditingMacro] = useState<string | null>(null);
  const rows = (articles.data ?? []).filter((a) =>
    matches(`${a.title} ${a.category} ${a.body}`, query),
  );
  return (
    <Page narrow>
      <PageHeader
        title={t("kb.title")}
        subtitle={t("kb.subtitle")}
        actions={
          manager ? (
            <Button
              label={t("kb.new")}
              onPress={() => setEditing(editing === "new" ? null : "new")}
            />
          ) : null
        }
      />
      {editing === "new" ? <ArticleEditor onDone={() => setEditing(null)} /> : null}
      <SearchBox value={query} onChange={setQuery} />
      {articles.isLoading ? <Loading /> : null}
      <ErrorNotice error={articles.error ?? macros.error} appKey="support" />
      {articles.data && !rows.length ? <EmptyState title={t("kb.empty")} /> : null}
      {rows.length ? (
        <ListCard>
          {rows.map((a) =>
            editing === a.id ? (
              <ArticleEditor key={a.id} article={a} onDone={() => setEditing(null)} />
            ) : (
              <ListRow
                key={a.id}
                title={a.title}
                meta={[a.category, a.body.slice(0, 120)].filter(Boolean).join(" · ")}
                right={a.published ? null : <Badge label={t("kb.draft")} />}
                onPress={manager ? () => setEditing(a.id) : undefined}
              />
            ),
          )}
        </ListCard>
      ) : null}

      <Section
        title={t("kb.macros")}
        right={
          manager ? (
            <Button
              variant="ghost"
              label={t("kb.macroNew")}
              onPress={() => setEditingMacro(editingMacro === "new" ? null : "new")}
            />
          ) : null
        }
      >
        {editingMacro === "new" ? <MacroEditor onDone={() => setEditingMacro(null)} /> : null}
        {macros.data && !macros.data.length ? <EmptyState title={t("kb.macroEmpty")} /> : null}
        {(macros.data ?? []).length ? (
          <ListCard>
            {(macros.data ?? []).map((m) =>
              editingMacro === m.id ? (
                <MacroEditor key={m.id} macro={m} onDone={() => setEditingMacro(null)} />
              ) : (
                <ListRow
                  key={m.id}
                  title={m.title}
                  meta={m.body.slice(0, 140)}
                  onPress={manager ? () => setEditingMacro(m.id) : undefined}
                />
              ),
            )}
          </ListCard>
        ) : null}
      </Section>
      <Text style={{ height: space.lg }} />
    </Page>
  );
}
