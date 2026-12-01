import { useSession } from "@ra/auth";
import {
  addDays,
  Badge,
  Chips,
  downloadCsv,
  ErrorNotice,
  formatDate,
  formatMinutes,
  formatTime,
  isoWeekStart,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  monthBounds,
  Page,
  PageHeader,
  SelectField,
  toCsv,
  todayIso,
  useMembers,
  useOrg,
} from "@ra/kit";
import { overtimeSplit } from "@ra/time-core";
import { Button, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { ChevronLeft, ChevronRight, Download } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { type Day, useDays, useSettings, useSubmitWeek, useWeek } from "@/features/api";
import { language } from "@/i18n";

type Mode = "week" | "month";

/** Feuille de temps : détail jour par jour, totaux, envoi de la semaine, export. */
export default function Sheet() {
  const { t } = useTranslation();
  const c = useTheme();
  const me = useSession().session?.user.id ?? null;
  const { can } = useOrg();
  const members = useMembers();
  const [who, setWho] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(todayIso());
  const user = who ?? me;

  const from = mode === "week" ? isoWeekStart(anchor) : monthBounds(anchor).from;
  const to = mode === "week" ? addDays(from, 6) : monthBounds(anchor).to;
  const days = useDays(user, from, to);
  const settings = useSettings();
  const week = useWeek(isoWeekStart(anchor));
  const submit = useSubmitWeek();
  const [sent, setSent] = useState(false);

  const list = days.data ?? [];
  const worked = list.reduce((a, d) => a + d.worked_min, 0);
  const planned = list.reduce((a, d) => a + d.scheduled_min, 0);
  const late = list.reduce((a, d) => a + d.late_min, 0);
  const absent = list.reduce((a, d) => a + d.absence_min, 0);
  const rules = settings.data;
  const ot = mode === "week" && rules ? overtimeSplit(worked, rules) : null;
  const myWeek = week.data?.find((w) => w.user_id === user);

  const move = (dir: number) => {
    if (mode === "week") setAnchor(addDays(from, dir * 7));
    else {
      const [y, m] = from.split("-").map(Number);
      const d = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 + dir, 1));
      setAnchor(d.toISOString().slice(0, 10));
    }
    setSent(false);
  };

  const exportCsv = () => {
    const rows = list.map((d) => [
      d.day,
      d.first_in ? formatTime(d.first_in, language) : "",
      d.last_out ? formatTime(d.last_out, language) : "",
      d.worked_min,
      d.break_min,
      d.scheduled_min,
      d.late_min,
      d.absence_min,
      d.absence_kinds.map((k) => t(`absence.${k}`)).join(", "),
    ]);
    const header = [
      t("sheet.day"),
      t("sheet.arrival"),
      t("sheet.departure"),
      `${t("sheet.worked")} (min)`,
      "Pauses (min)",
      `${t("sheet.planned")} (min)`,
      `${t("sheet.late")} (min)`,
      `${t("sheet.absent")} (min)`,
      t("team.kind"),
    ];
    void downloadCsv(`ra-time-${from}-${to}.csv`, toCsv(header, rows));
  };

  const memberOptions = (members.data ?? []).map((m) => ({
    value: m.user_id,
    label: m.label,
    hint: m.job_title,
  }));

  return (
    <Page>
      <PageHeader
        title={t("sheet.title")}
        subtitle={t("sheet.subtitle")}
        actions={
          <Button
            variant="secondary"
            label={t("kit.exportCsv")}
            icon={<Download size={16} color={c.text} strokeWidth={1.75} />}
            onPress={exportCsv}
          />
        }
      />
      <View
        style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md, alignItems: "flex-end" }}
      >
        {can("manager") ? (
          <View style={{ flexGrow: 1, flexBasis: 240 }}>
            <SelectField
              label={t("sheet.who")}
              value={user}
              options={memberOptions}
              onChange={(v) => {
                setWho(v);
                setSent(false);
              }}
            />
          </View>
        ) : null}
        <Chips<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: "week", label: t("sheet.week") },
            { value: "month", label: t("sheet.month") },
          ]}
        />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("sheet.prev")}
          onPress={() => move(-1)}
          hitSlop={8}
        >
          <ChevronLeft size={22} color={c.text} strokeWidth={1.75} />
        </Pressable>
        <Text style={[textStyles.label, { color: c.text, flex: 1, textAlign: "center" }]}>
          {formatDate(from, language, false)} – {formatDate(to, language)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("sheet.next")}
          onPress={() => move(1)}
          hitSlop={8}
        >
          <ChevronRight size={22} color={c.text} strokeWidth={1.75} />
        </Pressable>
      </View>

      <ErrorNotice error={days.error} appKey="time" />
      {days.isLoading ? <Loading /> : null}

      <KpiRow>
        <Kpi
          label={t("sheet.worked")}
          value={formatMinutes(worked, language)}
          hint={`${t("sheet.planned")} ${formatMinutes(planned, language)}`}
          tone="accent"
        />
        <Kpi
          label={t("sheet.gap")}
          value={formatMinutes(worked - planned, language)}
          tone={worked - planned < 0 ? "warning" : "neutral"}
        />
        <Kpi label={t("sheet.late")} value={formatMinutes(late, language)} />
        <Kpi label={t("sheet.absent")} value={formatMinutes(absent, language)} />
      </KpiRow>
      {ot && rules && ot.tier1 + ot.tier2 > 0 ? (
        <KpiRow>
          <Kpi
            label={t("sheet.overtime1", { rate: rules.ot_tier1_rate })}
            value={formatMinutes(ot.tier1, language)}
          />
          <Kpi
            label={t("sheet.overtime2", { rate: rules.ot_tier2_rate })}
            value={formatMinutes(ot.tier2, language)}
          />
        </KpiRow>
      ) : null}

      <ListCard>
        {list.map((d: Day) => (
          <ListRow
            key={d.day}
            title={new Date(`${d.day}T00:00:00Z`).toLocaleDateString(language, {
              weekday: "long",
              day: "numeric",
              month: "short",
              timeZone: "UTC",
            })}
            meta={[
              d.first_in ? `${t("sheet.arrival")} ${formatTime(d.first_in, language)}` : "",
              d.last_out ? `${t("sheet.departure")} ${formatTime(d.last_out, language)}` : "",
              d.late_min > 0 ? `${t("sheet.late")} ${formatMinutes(d.late_min, language)}` : "",
              d.absence_kinds.length
                ? d.absence_kinds.map((k) => t(`absence.${k}`)).join(", ")
                : "",
              d.open ? t("sheet.open") : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            right={
              <View style={{ alignItems: "flex-end" }}>
                <Text style={[textStyles.label, { color: c.text, fontVariant: ["tabular-nums"] }]}>
                  {formatMinutes(d.worked_min, language)}
                </Text>
                {d.scheduled_min ? (
                  <Text style={[textStyles.meta, { color: c.textFaint }]}>
                    / {formatMinutes(d.scheduled_min, language)}
                  </Text>
                ) : null}
              </View>
            }
          />
        ))}
      </ListCard>

      {mode === "week" && user === me && myWeek ? (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <Badge
              label={t(`status.${myWeek.status}`)}
              tone={
                myWeek.status === "approved"
                  ? "ok"
                  : myWeek.status === "rejected"
                    ? "danger"
                    : "neutral"
              }
            />
            {myWeek.comment ? (
              <Text style={[textStyles.meta, { color: c.textSecondary, flex: 1 }]}>
                {t("sheet.managerComment", { comment: myWeek.comment })}
              </Text>
            ) : null}
          </View>
          {myWeek.status !== "approved" ? (
            <Button
              label={t("sheet.submit")}
              loading={submit.isPending}
              onPress={() => submit.mutate(from, { onSuccess: () => setSent(true) })}
            />
          ) : null}
          {sent ? <Notice text={t("sheet.submitted")} /> : null}
          <ErrorNotice error={submit.error} appKey="time" />
        </View>
      ) : null}
    </Page>
  );
}
