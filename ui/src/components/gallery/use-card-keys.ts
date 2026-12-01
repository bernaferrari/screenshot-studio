import { useLayoutEffect } from "react";
import { typing } from "@/lib/hooks";

/** While a card is inspected: Escape closes the inspector; ← and → move between cards, unless typing or a dialog is open. */
export function useCardKeys(
  enabled: boolean,
  close: () => void,
  move: (direction: number) => void,
): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    const keys = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        typing(event) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (
        document.querySelector(
          '[role="dialog"]:not(.inspector-sheet):not([data-closed]), [role="alertdialog"], [role="menu"], [role="listbox"]',
        )
      )
        return;
      if (event.key === "Escape") close();
      else if (event.key === "ArrowLeft") move(-1);
      else if (event.key === "ArrowRight") move(1);
      else return;
      event.preventDefault();
    };
    // A focused inspector button can open a tooltip, which consumes Escape.
    // Close the inspector first when no dialog or menu is handling the key.
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") keys(event); };
    addEventListener("keydown", escape, true);
    addEventListener("keydown", keys);
    return () => {
      removeEventListener("keydown", escape, true);
      removeEventListener("keydown", keys);
    };
  }, [enabled, close, move]);
}
