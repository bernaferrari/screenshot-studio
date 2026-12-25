import { Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";

export function PositionHelp() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Position shortcuts"
            className="size-7 text-muted-foreground pointer-coarse:size-11"
          />
        }
      >
        <Keyboard />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[min(80dvh,var(--available-height))] overflow-auto p-4"
      >
        <PopoverTitle>Position shortcuts</PopoverTitle>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs leading-relaxed [&_dd]:text-muted-foreground [&_dt]:font-medium">
          <dt>Arrow keys</dt>
          <dd>Nudge on the canvas</dd>
          <dt>Shift</dt>
          <dd>Take larger steps</dd>
          <dt>Alt or Option</dt>
          <dd>Drag precisely and skip snapping</dd>
          <dt>Double-click label</dt>
          <dd>Reset one value</dd>
          <dt>Alt + Backspace</dt>
          <dd>Reset the focused field</dd>
          <dt>⌘ or Ctrl + Z</dt>
          <dd>Undo a change</dd>
          <dt>⌘ or Ctrl + Shift + Z</dt>
          <dd>Redo a change</dd>
          <dt>Esc</dt>
          <dd>Cancel a drag or exit full screen</dd>
        </dl>
      </PopoverContent>
    </Popover>
  );
}
