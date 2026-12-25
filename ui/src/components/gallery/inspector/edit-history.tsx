import { useState, type KeyboardEvent } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** One history per dialog. Typing in a field keeps its native undo stack. */
export function useEditHistory<T>(
  initial: T,
  onNavigate?: (change: T) => void,
) {
  const [steps, setSteps] = useState([initial]);
  const [at, setAt] = useState(0);
  function start(value: T) {
    setSteps([value]);
    setAt(0);
  }
  function push(value: T) {
    setSteps([...steps.slice(0, at + 1), value]);
    setAt(at + 1);
  }
  const canUndo = at > 0,
    canRedo = at < steps.length - 1;
  function undo() {
    if (canUndo) {
      onNavigate?.(steps[at]);
      setAt(at - 1);
    }
  }
  function redo() {
    if (canRedo) {
      onNavigate?.(steps[at + 1]);
      setAt(at + 1);
    }
  }
  function shortcuts(event: KeyboardEvent) {
    if (
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.defaultPrevented ||
      (event.target instanceof HTMLElement &&
        event.target.closest("input,textarea,[contenteditable=true]"))
    )
      return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    if (key === "y" || event.shiftKey) redo();
    else undo();
  }
  return {
    value: steps[at],
    start,
    push,
    undo,
    redo,
    canUndo,
    canRedo,
    shortcuts,
  };
}

export function EditHistoryButtons({
  history,
  label,
  disabled,
}: {
  history: Pick<
    ReturnType<typeof useEditHistory>,
    "canUndo" | "canRedo" | "undo" | "redo"
  >;
  label: string;
  disabled: boolean;
}) {
  return (
    <div className="flex rounded-lg bg-background shadow-xs ring-1 ring-foreground/10">
      <Button
        variant="ghost"
        size="icon"
        className="size-9 pointer-coarse:size-11"
        aria-label={"Undo " + label}
        title="Undo"
        disabled={disabled || !history.canUndo}
        onClick={history.undo}
      >
        <Undo2 />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-9 pointer-coarse:size-11"
        aria-label={"Redo " + label}
        title="Redo"
        disabled={disabled || !history.canRedo}
        onClick={history.redo}
      >
        <Redo2 />
      </Button>
    </div>
  );
}
