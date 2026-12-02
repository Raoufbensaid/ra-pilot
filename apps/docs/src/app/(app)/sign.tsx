import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
} from "@ra/kit";
import { Button, Notice } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useImportSigned, useSigned } from "@/features/api";
import { language } from "@/i18n";

/** Import des documents signés de Ra Sign dans Ra Docs. */
export default function FromSign() {
  const { t } = useTranslation();
  const list = useSigned();
  const imp = useImportSigned();
  const [done, setDone] = useState(false);
  return (
    <Page narrow>
      <PageHeader title={t("sign.title")} subtitle={t("sign.subtitle")} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? imp.error} appKey="docs" />
      {done ? <Notice text={t("sign.done")} /> : null}
      {list.data && list.data.length === 0 ? <EmptyState title={t("sign.empty")} /> : null}
      <ListCard>
        {(list.data ?? []).map((r) => (
          <ListRow
            key={r.id}
            title={r.title}
            meta={`${r.signer_name} · ${formatDate(r.signed_at.slice(0, 10), language)} · ${r.file_name}`}
            right={
              r.imported ? (
                <Badge label={t("sign.imported")} tone="ok" />
              ) : (
                <Button
                  variant="secondary"
                  label={t("sign.import")}
                  loading={imp.isPending && imp.variables?.id === r.id}
                  onPress={() =>
                    imp.mutate(r, {
                      onSuccess: (id) => {
                        setDone(true);
                        router.navigate(`/doc/${id}` as never);
                      },
                    })
                  }
                />
              )
            }
          />
        ))}
      </ListCard>
    </Page>
  );
}
