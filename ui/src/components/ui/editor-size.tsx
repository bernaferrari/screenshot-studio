import { Maximize, Minimize } from "lucide-react";
import { Button } from "./button";

export const fullScreenStyle = {
  height: "100dvh",
  maxHeight: "100dvh",
  maxWidth: "100vw",
  borderRadius: 0,
};

export function EditorSize({
  expanded,
  onChange,
}: {
  expanded: boolean;
  onChange: (expanded: boolean) => void;
}) {
  const Icon = expanded ? Minimize : Maximize;
  const label = expanded ? "Exit full screen" : "Full screen";
  return (
    <Button
      type="button"
      size="icon"
      variant="outline"
      className="size-9 bg-popover shadow-xs pointer-coarse:size-11"
      aria-label={label}
      title={label}
      onClick={() => onChange(!expanded)}
    >
      <Icon />
    </Button>
  );
}
