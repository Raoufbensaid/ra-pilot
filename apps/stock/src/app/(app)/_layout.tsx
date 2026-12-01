import { AppShell, ErrorNotice, Loading, useOrg } from "@ra/kit";
import { Slot } from "expo-router";
import { View } from "react-native";
import { useNav } from "@/nav";

/** Coquille de Ra Stock : menu, organisation courante, page. */
export default function AppLayout() {
  const { org, loading, error } = useOrg();
  const items = useNav();
  return (
    <AppShell appId="stock" items={items}>
      {loading ? <Loading /> : null}
      {error ? (
        <View style={{ padding: 24 }}>
          <ErrorNotice error={error} />
        </View>
      ) : null}
      {org ? <Slot /> : null}
    </AppShell>
  );
}
