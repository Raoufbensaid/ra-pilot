import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** Vrai si la personne a demandé de réduire les animations. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduced(value);
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

/** Transition web de la touche (140 ms) ; rien sur mobile ni en mouvement réduit. */
export function pressTransition(reduced: boolean): object {
  if (reduced || Platform.OS !== "web") return {};
  return {
    transitionProperty: "transform, box-shadow, background-color",
    transitionDuration: "140ms",
    transitionTimingFunction: EASE,
  };
}
