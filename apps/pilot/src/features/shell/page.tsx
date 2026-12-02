import { space } from "@ra/ui";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useWide } from "./nav";

/** Page du portail : défile, sur une largeur confortable. */
export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  const wide = useWide();
  return (
    <ScrollView contentContainerStyle={[s.scroll, !wide && { padding: space.lg }]}>
      <View style={[s.column, narrow && { maxWidth: 560 }]}>{children}</View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: space.xl },
  column: { width: "100%", maxWidth: 1120, alignSelf: "center", gap: space.lg },
});
