import { Page } from "@ra/kit";
import { Button } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { EmployeeFile } from "@/features/employee-file";

/** Fiche d'un collaborateur. */
export default function Person() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Page narrow>
      <Button
        variant="ghost"
        label={t("person.back")}
        onPress={() => router.navigate("/people" as never)}
      />
      <EmployeeFile id={String(id)} />
    </Page>
  );
}
