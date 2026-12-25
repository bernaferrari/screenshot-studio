import type { Dispatch } from "react";
import { ArrowUp, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { findNodes, nodeName, parentNode, type PickEvent } from "@/lib/callout";
import type { UiNode } from "@/lib/types";

/** The capture's elements to search and pick from, and the picked one with its parent a click away. */
export function ElementList({
  nodes,
  selected,
  query,
  onQuery,
  containers,
  onContainers,
  pinnedById,
  dispatch,
}: {
  nodes: UiNode[];
  selected: UiNode | null;
  query: string;
  onQuery(query: string): void;
  /** List layout containers too, not only elements with words, IDs or controls. */
  containers: boolean;
  onContainers(containers: boolean): void;
  /** The callout finds its element by resource ID rather than path. */
  pinnedById: boolean;
  dispatch: Dispatch<PickEvent>;
}) {
  const found = findNodes(nodes, query, containers, selected),
    parent = selected && parentNode(nodes, selected);
  return (
    <div className="space-y-3">
      <Command
        shouldFilter={false}
        className="rounded-lg border pointer-coarse:[&_[data-slot=command-input-wrapper]]:h-11"
      >
        <CommandInput
          placeholder="Find text, label, or ID…"
          aria-label="Find accessibility element"
          className="pointer-coarse:h-11 pointer-coarse:text-base"
          value={query}
          onValueChange={onQuery}
        />
        <CommandList aria-label="Accessibility elements" className="max-h-44">
          <CommandEmpty>
            No matches. Try a shorter name or include containers.
          </CommandEmpty>
          {found.map((n) => (
            <CommandItem
              key={n.path}
              value={n.path}
              onSelect={() => dispatch({ type: "select", node: n })}
              data-picked={selected?.path === n.path || undefined}
              className="cursor-pointer items-center data-picked:bg-indigo-500/10 data-picked:text-indigo-700 dark:data-picked:text-indigo-300 pointer-coarse:min-h-11"
            >
              <span className="min-w-0 flex-1 truncate text-xs">
                {nodeName(n)}
              </span>
              {selected?.path === n.path ? (
                <Check className="size-4 text-indigo-500" />
              ) : (
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {n.b[2] - n.b[0]} × {n.b[3] - n.b[1]}
                </span>
              )}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {found.length} / {nodes.length} elements
        </span>
        <Label className="text-xs pointer-coarse:min-h-11">
          <Checkbox
            checked={containers}
            onCheckedChange={(checked) => onContainers(checked === true)}
          />
          Containers
        </Label>
      </div>
      {selected && (
        <div className="space-y-2 rounded-md bg-muted p-3 text-xs">
          <p className="font-medium break-words">{nodeName(selected)}</p>
          <details className="text-muted-foreground">
            <summary className="cursor-pointer pointer-coarse:leading-[44px]">
              How this element is matched
            </summary>
            <p className="pt-1">
              {pinnedById
                ? "Pinned by resource ID"
                : "Pinned by path and class"}
            </p>
            <code className="block break-all">{selected.path}</code>
          </details>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="pointer-coarse:h-11"
            disabled={!parent}
            onClick={() => parent && dispatch({ type: "select", node: parent })}
          >
            <ArrowUp />
            Parent element
          </Button>
        </div>
      )}
    </div>
  );
}
