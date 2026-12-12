import { ChevronRight } from "lucide-react";
import type { Dispatch } from "react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrubNumber } from "@/components/ui/scrub-number";
import type { Pick, PickEvent } from "@/lib/callout";
import type { Callout } from "@/lib/types";

const boxFields = [
  ["x", "X"],
  ["y", "Y"],
  ["w", "Width"],
  ["h", "Height"],
] as const;

/** Magnification and corner radius, and under Precise selection the box in numbers and the callout's JSON. */
export function CalloutSettings({
  pick,
  value,
  dispatch,
  onCopy,
}: {
  pick: Pick;
  value: Callout | null;
  onCopy(): void;
  dispatch: Dispatch<PickEvent>;
}) {
  return (
    <>
      <div className="grid gap-2">
        {(["mag", "radius"] as const).map((field) => {
          const mag = field === "mag";
          const update = (value: string) =>
            dispatch({ type: "set", field, value });
          return (
            <ScrubNumber
              key={field}
              label={mag ? "Magnification" : "Corner radius"}
              unit={mag ? "×" : "px"}
              min={mag ? 1 : 0}
              max={mag ? 3 : undefined}
              step={mag ? 0.01 : 1}
              value={pick[field]}
              onTextChange={update}
              onPreview={(n) => update(String(n))}
              onCancel={() => update(pick[field])}
              onCommit={(n) => update(String(n))}
            />
          );
        })}
      </div>
      <Collapsible>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="group/precise -ml-2 text-muted-foreground hover:text-foreground"
            />
          }
        >
          <ChevronRight className="transition-transform group-data-panel-open/precise:rotate-90" />
          Precise selection
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-3">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,148px),1fr))] gap-2">
            {boxFields.map(([key, label]) => (
              <ScrubNumber
                key={key}
                label={label}
                unit="px"
                min={key === "w" || key === "h" ? 1 : 0}
                step={1}
                value={pick.box?.[key] ?? 0}
                onTextChange={(text) =>
                  dispatch({ type: "edit", key, value: Number(text) })
                }
                onCommit={(value) => dispatch({ type: "edit", key, value })}
              />
            ))}
          </div>
          <pre className="max-h-40 overflow-auto rounded-md bg-muted p-3 text-[10px]">
            {value ? JSON.stringify(value, null, 2) : "Draw a selection"}
          </pre>
          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={onCopy}
            disabled={!value}
          >
            Copy JSON
          </Button>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}
