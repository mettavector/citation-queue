import { resolveComposerDispatchMode } from "@t3tools/client-runtime/state/composer-dispatch";
import { useGT } from "gt-react";
import { useState, type PointerEventHandler } from "react";

import { useStableCallback } from "~/hooks/useStableCallback";
import { isMacPlatform } from "~/lib/utils";
import { useShortcutModifierState } from "~/shortcutModifierState";

export function useComposerSendAction({
  running,
  activeTurnDefault = "steer",
  canSteer = true,
  alternateShortcutLabel,
}: {
  running: boolean;
  activeTurnDefault?: "steer" | "queue";
  canSteer?: boolean;
  alternateShortcutLabel: string | null;
}) {
  const gt = useGT();
  const isMac = isMacPlatform(navigator.platform);
  const key: "metaKey" | "ctrlKey" = isMac ? "metaKey" : "ctrlKey";
  const keyboard = useShortcutModifierState()[key];
  const [pointer, setPointer] = useState<boolean | null>(null);

  // Paste clears shortcut hints for dictation. Over Send, preview what a click would do.
  const syncPointer: PointerEventHandler<HTMLButtonElement> = (event) => {
    const override = event[key] === keyboard ? null : event[key];
    if (override !== pointer) setPointer(override);
  };

  // Send can be replaced by Stop without a pointerleave or a change to the keyboard snapshot.
  const watchModifier = useStableCallback((button: HTMLButtonElement | null) => {
    const view = button?.ownerDocument.defaultView;
    if (!view) return;
    const controller = new AbortController();
    const capture = { capture: true, signal: controller.signal };
    const clear = () => setPointer(null);
    const onKey = (event: KeyboardEvent) => {
      setPointer((current) => (event[key] === current ? current : null));
    };
    view.addEventListener("keydown", onKey, capture);
    view.addEventListener("keyup", onKey, capture);
    view.addEventListener("paste", clear, capture);
    view.addEventListener("blur", clear, { signal: controller.signal });
    return () => {
      controller.abort();
      clear();
    };
  });
  const alternateModifier = pointer ?? keyboard;
  const isQueuing =
    resolveComposerDispatchMode({
      running,
      activeTurnDefault,
      canSteer,
      alternateModifier,
    }) === "queue";
  const alternateAction = resolveComposerDispatchMode({
    running,
    activeTurnDefault,
    canSteer,
    alternateModifier: true,
  });
  const modifier = isMac ? "⌘" : "Ctrl";
  const dispatchTooltip =
    alternateAction === "queue"
      ? alternateShortcutLabel
        ? gt`Click to steer, ${{ modifier }}-click or ${{ shortcut: alternateShortcutLabel }} to queue`
        : gt`Click to steer, ${{ modifier }}-click to queue`
      : alternateShortcutLabel
        ? gt`Click to queue, ${{ modifier }}-click or ${{ shortcut: alternateShortcutLabel }} to steer`
        : gt`Click to queue, ${{ modifier }}-click to steer`;

  return {
    isQueuing,
    queuesByShortcut: alternateAction === "queue",
    modifierKey: key,
    dispatchTooltip: running && canSteer ? dispatchTooltip : null,
    buttonProps: {
      ref: pointer === null ? undefined : watchModifier,
      onPointerEnter: syncPointer,
      onPointerMove: syncPointer,
      onPointerDownCapture: syncPointer,
      onPointerLeave: () => setPointer(null),
    },
  };
}
