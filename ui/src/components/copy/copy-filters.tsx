import type { ReactNode } from "react";
import { Toggle } from "@/components/ui/toggle";
import { Choice, SearchField } from "@/components/common";
import { position, pretty } from "@/lib/format";

/** Search the copy, show only missing fields, or jump to a card's words. */
export function CopyFilters({
  query,
  onQuery,
  missing,
  onMissing,
  keys,
  onJump,
  children,
}: {
  query: string;
  onQuery(query: string): void;
  missing: boolean;
  onMissing(missing: boolean): void;
  keys: string[];
  onJump(key: string): void;
  /** Whatever ends the bar: saving. */
  children?: ReactNode;
}) {
  return (
    <div className="sticky top-[4.25rem] z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-background/95 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_6px_16px_-8px_rgb(0_0_0/0.12)] backdrop-blur-sm">
      <div className="min-w-44 flex-1">
        <SearchField
          label="Search copy"
          value={query}
          onChange={onQuery}
          placeholder="Find a card or phrase…"
        />
      </div>
      <Toggle
        pressed={missing}
        onPressedChange={onMissing}
        aria-label="Missing only"
        className="text-muted-foreground aria-pressed:text-foreground"
      >
        Missing only
      </Toggle>
      <Choice
        label="Jump to copy card"
        value="_jump"
        onChange={(key) => key !== "_jump" && onJump(key)}
        items={[
          { value: "_jump", label: "Jump to card…" },
          ...keys.map((key, i) => ({
            value: key,
            label: `${position(i)} · ${pretty(key)}`,
          })),
        ]}
        className="w-40"
      />
      {children}
    </div>
  );
}
