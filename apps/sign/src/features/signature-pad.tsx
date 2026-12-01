/**
 * Cadre où l'on dessine sa signature, au doigt ou à la souris. Rend un chemin
 * SVG simple (« M x y L x y … ») dans un repère de 600 × 200.
 */
import { type Point, strokesToPath } from "@ra/sign-core";
import { type Palette, radius, Text, textStyles, useTheme } from "@ra/ui";
import { useRef, useState } from "react";
import { PanResponder, Platform, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

export const PAD_WIDTH = 600;
export const PAD_HEIGHT = 200;

export function SignaturePad({
  onChange,
  clearLabel,
  label,
}: {
  onChange: (path: string) => void;
  clearLabel: string;
  label: string;
}) {
  const c = useTheme();
  const s = styles(c);
  const size = useRef({ width: 1, height: 1 });
  const strokes = useRef<Point[][]>([]);
  const [path, setPath] = useState("");
  // Le geste est créé une seule fois : il lit le dernier onChange par cette référence.
  const changed = useRef(onChange);
  changed.current = onChange;

  // Position du doigt dans le cadre (les dessins dedans ne captent pas le geste).
  const toPoint = (locationX: number, locationY: number): Point => {
    const x = (locationX / size.current.width) * PAD_WIDTH;
    const y = (locationY / size.current.height) * PAD_HEIGHT;
    return {
      x: Math.min(PAD_WIDTH, Math.max(0, x)),
      y: Math.min(PAD_HEIGHT, Math.max(0, y)),
    };
  };

  const redraw = () => {
    const next = strokesToPath(strokes.current);
    setPath(next);
    changed.current(next);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        strokes.current = [...strokes.current, [toPoint(locationX, locationY)]];
        redraw();
      },
      onPanResponderMove: (e) => {
        const last = strokes.current[strokes.current.length - 1];
        if (!last) return;
        last.push(toPoint(e.nativeEvent.locationX, e.nativeEvent.locationY));
        redraw();
      },
    }),
  ).current;

  return (
    <View style={{ gap: 6 }}>
      <View style={s.head}>
        <Text style={s.label}>{label}</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            strokes.current = [];
            redraw();
          }}
        >
          <Text style={s.clear}>{clearLabel}</Text>
        </Pressable>
      </View>
      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          size.current = { width: width || 1, height: height || 1 };
        }}
        style={[
          s.pad,
          Platform.OS === "web" ? ({ touchAction: "none", cursor: "crosshair" } as object) : null,
        ]}
        {...responder.panHandlers}
        accessibilityLabel={label}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${PAD_WIDTH} ${PAD_HEIGHT}`}
          pointerEvents="none"
        >
          {path ? (
            <Path
              d={path}
              stroke={c.text}
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </Svg>
        <View style={s.line} pointerEvents="none" />
      </View>
    </View>
  );
}

/** Affiche une signature enregistrée. */
export function SignatureView({ path }: { path: string }) {
  const c = useTheme();
  return (
    <View style={{ width: "100%", maxWidth: 360, aspectRatio: PAD_WIDTH / PAD_HEIGHT }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${PAD_WIDTH} ${PAD_HEIGHT}`}>
        <Path
          d={path}
          stroke={c.text}
          strokeWidth={4}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    label: { ...textStyles.kicker, color: c.textSecondary },
    clear: { ...textStyles.meta, color: c.accent },
    pad: {
      width: "100%",
      aspectRatio: PAD_WIDTH / PAD_HEIGHT,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: radius.md,
      overflow: "hidden",
    },
    line: {
      position: "absolute",
      left: "8%",
      right: "8%",
      bottom: "22%",
      borderBottomWidth: 1,
      borderBottomColor: c.edge,
      borderStyle: "dashed",
    },
  });
