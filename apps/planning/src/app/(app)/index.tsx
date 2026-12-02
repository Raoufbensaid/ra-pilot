import {
  addDays,
  Badge,
  Chips,
  downloadCsv,
  EmptyState,
  ErrorNotice,
  formatDate,
  formatMinutes,
  isoWeekStart,
  Loading,
  Page,
  PageHeader,
  toCsv,
  todayIso,
  useMembers,
  useOrg,
  useWide,
} from "@ra/kit";
import { buildGrid, type Mode, periodDays } from "@ra/planning-core";
import { Button, Card, Notice, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { AlertCircle, ChevronLeft, ChevronRight, Download, Plus } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { type Shift, useCopyWeek, usePublish, useShifts } from "@/features/api";
import { type EditorTarget, ShiftEditor } from "@/features/shift-editor";
import { language } from "@/i18n";

function ShiftChip({ shift, onPress }: { shift: Shift; onPress?: () => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const draft = shift.status === "draft";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${shift.start_time.slice(0, 5)}–${shift.end_time.slice(0, 5)} ${shift.label}`}
      onPress={onPress}
      disabled={!onPress}
      style={{
        backgroundColor: draft ? c.surface : c.accentSoft,
        borderWidth: draft ? 1 : 0,
        borderStyle: draft ? "dashed" : "solid",
        borderColor: c.accentEdge,
        borderRadius: radius.sm,
        padding: 6,
        gap: 2,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text
          style={[
            textStyles.meta,
            { color: draft ? c.text : c.onAccentSoft, fontVariant: ["tabular-nums"] },
          ]}
        >
          {shift.start_time.slice(0, 5)}–{shift.end_time.slice(0, 5)}
        </Text>
        {shift.warnings.length ? <AlertCircle size={13} color={c.warning} strokeWidth={2} /> : null}
      </View>
      {shift.label ? (
        <Text
          style={[
            textStyles.meta,
            { fontSize: 11, color: draft ? c.textSecondary : c.onAccentSoft },
          ]}
          numberOfLines={1}
        >
          {shift.label}
        </Text>
      ) : null}
      {draft ? (
        <Text style={[textStyles.meta, { fontSize: 10, color: c.textFaint }]}>
          {t("board.draft")}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Planning de l'équipe : grille (ou agenda), brouillons, publication, export. */
export default function Board() {
  const { t } = useTranslation();
  const c = useTheme();
  const wide = useWide();
  const { can } = useOrg();
  const manager = can("manager");
  const members = useMembers();
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(todayIso());
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const days = periodDays(mode, anchor);
  const from = days[0] ?? anchor;
  const to = days[days.length - 1] ?? anchor;
  const shifts = useShifts(from, to);
  const publish = usePublish();
  const copy = useCopyWeek();
  const list = shifts.data ?? [];
  const drafts = list.filter((s) => s.status === "draft").length;
  const flagged = list.filter((s) => s.warnings.length > 0).length;

  const move = (dir: number) => {
    setInfo(null);
    if (mode === "day") setAnchor(addDays(anchor, dir));
    else if (mode === "week") setAnchor(addDays(anchor, dir * 7));
    else {
      const [y, m] = anchor.split("-").map(Number);
      setAnchor(new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 + dir, 1)).toISOString().slice(0, 10));
    }
  };

  const exportCsv = () =>
    void downloadCsv(
      t("board.csvName", { from }),
      toCsv(
        ["Jour", "Collaborateur", "Début", "Fin", "Pause (min)", "Durée (min)", "Poste", "Statut"],
        list.map((s) => [
          s.day,
          s.label_user || t("board.open"),
          s.start_time.slice(0, 5),
          s.end_time.slice(0, 5),
          s.break_min,
          s.minutes,
          s.label,
          s.status,
        ]),
      ),
    );

  const grid = buildGrid(
    (members.data ?? []).map((m) => ({ user_id: m.user_id, label: m.label })),
    list,
    days,
  );
  const useGrid = wide && mode !== "month";

  return (
    <Page>
      <PageHeader
        title={t("board.title")}
        subtitle={t("board.subtitle")}
        actions={
          <>
            <Button
              variant="secondary"
              label={t("kit.exportCsv")}
              icon={<Download size={16} color={c.text} strokeWidth={1.75} />}
              onPress={exportCsv}
            />
            {manager ? (
              <Button
                label={t("board.publish")}
                loading={publish.isPending}
                disabled={drafts === 0}
                onPress={() =>
                  publish.mutate(
                    { from, to },
                    { onSuccess: (n) => setInfo(t("board.published", { count: n })) },
                  )
                }
              />
            ) : null}
          </>
        }
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md }}>
        <Chips<Mode>
          value={mode}
          onChange={setMode}
          options={(["day", "week", "month"] as const).map((m) => ({
            value: m,
            label: t(`mode.${m}`),
          }))}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexGrow: 1 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("board.prev")}
            onPress={() => move(-1)}
            hitSlop={8}
          >
            <ChevronLeft size={22} color={c.text} strokeWidth={1.75} />
          </Pressable>
          <Text style={[textStyles.label, { color: c.text, flex: 1, textAlign: "center" }]}>
            {from === to
              ? formatDate(from, language)
              : `${formatDate(from, language, false)} – ${formatDate(to, language)}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("board.next")}
            onPress={() => move(1)}
            hitSlop={8}
          >
            <ChevronRight size={22} color={c.text} strokeWidth={1.75} />
          </Pressable>
        </View>
        {manager && mode === "week" ? (
          <Button
            variant="ghost"
            label={t("board.copyPrev")}
            loading={copy.isPending}
            onPress={() =>
              copy.mutate(
                { from: addDays(isoWeekStart(from), -7), to: isoWeekStart(from) },
                { onSuccess: (n) => setInfo(t("board.copied", { count: n })) },
              )
            }
          />
        ) : null}
      </View>
      {info ? <Notice text={info} /> : null}
      {flagged > 0 && manager ? (
        <Notice tone="error" text={t("board.conflicts", { count: flagged })} />
      ) : null}
      <ErrorNotice error={shifts.error ?? publish.error ?? copy.error} appKey="planning" />
      {shifts.isLoading ? <Loading /> : null}

      {useGrid ? (
        <ScrollView horizontal>
          <View
            style={{
              minWidth: 160 + days.length * 130,
              gap: 0,
              backgroundColor: c.surface,
              borderRadius: radius.lg,
              boxShadow: shadow.block,
              overflow: "hidden",
            }}
          >
            <View
              style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.border }}
            >
              <View style={{ width: 160, padding: space.sm }} />
              {days.map((d) => (
                <View
                  key={d}
                  style={{
                    width: 130,
                    padding: space.sm,
                    backgroundColor: d === todayIso() ? c.background : undefined,
                  }}
                >
                  <Text style={[textStyles.meta, { color: c.textSecondary }]}>
                    {new Date(`${d}T00:00:00Z`).toLocaleDateString(language, {
                      weekday: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })}
                  </Text>
                </View>
              ))}
            </View>
            {grid.map((row) => (
              <View
                key={row.user_id ?? "open"}
                style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.border }}
              >
                <View style={{ width: 160, padding: space.sm, justifyContent: "center" }}>
                  <Text style={[textStyles.label, { color: c.text }]} numberOfLines={1}>
                    {row.label ?? t("board.open")}
                  </Text>
                  <Text style={[textStyles.meta, { color: c.textFaint }]}>
                    {formatMinutes(
                      row.cells.flat().reduce((a, s) => a + s.minutes, 0),
                      language,
                    )}
                  </Text>
                </View>
                {row.cells.map((cell, i) => (
                  <View key={days[i]} style={{ width: 130, padding: 6, gap: 4, minHeight: 64 }}>
                    {cell.map((s) => (
                      <ShiftChip
                        key={s.id}
                        shift={s}
                        onPress={
                          manager
                            ? () => setEditing({ shift: s, day: s.day, user_id: s.user_id })
                            : undefined
                        }
                      />
                    ))}
                    {manager ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("board.add")}
                        onPress={() =>
                          setEditing({ shift: null, day: days[i] ?? from, user_id: row.user_id })
                        }
                        style={{
                          alignItems: "center",
                          paddingVertical: 4,
                          borderRadius: radius.sm,
                        }}
                      >
                        <Plus size={14} color={c.textFaint} strokeWidth={1.75} />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={{ gap: space.md }}>
          {days.map((d) => {
            const today = list.filter((s) => s.day === d);
            if (mode === "month" && today.length === 0) return null;
            return (
              <Card key={d}>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text style={[textStyles.label, { color: c.text }]}>
                    {new Date(`${d}T00:00:00Z`).toLocaleDateString(language, {
                      weekday: "long",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </Text>
                  {manager ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("board.add")}
                      hitSlop={8}
                      onPress={() => setEditing({ shift: null, day: d, user_id: null })}
                    >
                      <Plus size={18} color={c.text} strokeWidth={1.75} />
                    </Pressable>
                  ) : null}
                </View>
                {today.length === 0 ? (
                  <Text style={[textStyles.meta, { color: c.textFaint }]}>—</Text>
                ) : null}
                {today.map((s) => (
                  <Pressable
                    key={s.id}
                    disabled={!manager}
                    onPress={() => setEditing({ shift: s, day: s.day, user_id: s.user_id })}
                    style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
                  >
                    <Text
                      style={[
                        textStyles.body,
                        { color: c.text, width: 110, fontVariant: ["tabular-nums"] },
                      ]}
                    >
                      {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                    </Text>
                    <Text style={[textStyles.body, { color: c.text, flex: 1 }]} numberOfLines={1}>
                      {s.label_user || t("board.open")}
                      {s.label ? ` · ${s.label}` : ""}
                    </Text>
                    {s.status === "draft" ? <Badge label={t("board.draft")} /> : null}
                    {s.warnings.length ? (
                      <AlertCircle size={16} color={c.warning} strokeWidth={2} />
                    ) : null}
                  </Pressable>
                ))}
              </Card>
            );
          })}
          {list.length === 0 && !shifts.isLoading ? <EmptyState title={t("board.empty")} /> : null}
        </View>
      )}
      <ShiftEditor target={editing} onClose={() => setEditing(null)} />
    </Page>
  );
}
