import { useSession } from "@ra/auth";
import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  Loading,
  Page,
  PageHeader,
  useOrg,
} from "@ra/kit";
import { Button, Card, space, Text, textStyles, useTheme } from "@ra/ui";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { type Swap, useCancelSwap, useDecideSwap, useRespondSwap, useSwaps } from "@/features/api";
import { language } from "@/i18n";

const TONE = {
  pending: "warning",
  accepted: "accent",
  approved: "ok",
  refused: "neutral",
  rejected: "danger",
  cancelled: "neutral",
} as const;

function SwapCard({ swap }: { swap: Swap }) {
  const { t } = useTranslation();
  const c = useTheme();
  const me = useSession().session?.user.id;
  const { can } = useOrg();
  const respond = useRespondSwap();
  const decide = useDecideSwap();
  const cancel = useCancelSwap();
  const busy = respond.isPending || decide.isPending || cancel.isPending;
  return (
    <Card>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: space.sm,
          alignItems: "center",
        }}
      >
        <Text style={[textStyles.label, { color: c.text, flex: 1 }]}>
          {formatDate(swap.day, language)} · {swap.start_time.slice(0, 5)}–
          {swap.end_time.slice(0, 5)}
        </Text>
        <Badge label={t(`swaps.status.${swap.status}`)} tone={TONE[swap.status]} />
      </View>
      <Text style={[textStyles.body, { color: c.textSecondary }]}>
        {t("swaps.from", { from: swap.requester_label, to: swap.target_label })}
      </Text>
      {swap.note ? (
        <Text style={[textStyles.meta, { color: c.textFaint }]}>{swap.note}</Text>
      ) : null}
      <ErrorNotice error={respond.error ?? decide.error ?? cancel.error} appKey="planning" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {swap.status === "pending" && swap.target === me ? (
          <>
            <Button
              label={t("swaps.accept")}
              disabled={busy}
              onPress={() => respond.mutate({ id: swap.id, accept: true })}
            />
            <Button
              variant="secondary"
              label={t("swaps.refuse")}
              disabled={busy}
              onPress={() => respond.mutate({ id: swap.id, accept: false })}
            />
          </>
        ) : null}
        {swap.status === "accepted" && can("manager") ? (
          <>
            <Button
              label={t("swaps.approve")}
              disabled={busy}
              onPress={() => decide.mutate({ id: swap.id, approve: true })}
            />
            <Button
              variant="secondary"
              label={t("swaps.reject")}
              disabled={busy}
              onPress={() => decide.mutate({ id: swap.id, approve: false })}
            />
          </>
        ) : null}
        {(swap.status === "pending" || swap.status === "accepted") && swap.requester === me ? (
          <Button
            variant="ghost"
            label={t("swaps.cancel")}
            disabled={busy}
            onPress={() => cancel.mutate(swap.id)}
          />
        ) : null}
      </View>
    </Card>
  );
}

/** Demandes d'échange : chacun voit ce qui l'attend (collègue, manager). */
export default function Swaps() {
  const { t } = useTranslation();
  const swaps = useSwaps();
  return (
    <Page narrow>
      <PageHeader title={t("swaps.title")} subtitle={t("swaps.subtitle")} />
      {swaps.isLoading ? <Loading /> : null}
      <ErrorNotice error={swaps.error} appKey="planning" />
      {swaps.data && swaps.data.length === 0 ? <EmptyState title={t("swaps.empty")} /> : null}
      {(swaps.data ?? []).map((s) => (
        <SwapCard key={s.id} swap={s} />
      ))}
    </Page>
  );
}
