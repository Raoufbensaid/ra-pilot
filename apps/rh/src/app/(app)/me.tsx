import { EmptyState, Loading, Page, PageHeader } from "@ra/kit";
import { useTranslation } from "react-i18next";
import { useMyEmployee } from "@/features/api";
import { EmployeeFile } from "@/features/employee-file";

/** Mon dossier RH (tout le monde). */
export default function Me() {
  const { t } = useTranslation();
  const me = useMyEmployee();
  return (
    <Page narrow>
      <PageHeader title={t("me.title")} subtitle={t("me.subtitle")} />
      {me.isLoading ? <Loading /> : null}
      {me.isSuccess && !me.data ? <EmptyState title={t("leave.noFile")} /> : null}
      {me.data ? <EmployeeFile id={me.data} /> : null}
    </Page>
  );
}
