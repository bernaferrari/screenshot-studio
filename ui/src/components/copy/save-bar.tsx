import type { MouseEvent } from "react";
import { Check, Eye, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/common";
import type { Draft } from "@/lib/drafts";
import { modifierKey } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Whether the words are saved, the preview on narrow screens, and Save copy: the end of the copy toolbar. */
export function SaveBar({
  draft,
  dirty,
  locale,
  onPreview,
}: {
  draft: Draft;
  dirty: boolean;
  locale: string;
  /** Open the saved card in the viewer; missing when the words show on no card. */
  onPreview: ((event: MouseEvent) => void) | undefined;
}) {
  return (
    <div className="ml-auto flex items-center gap-2">
      <span
        role="status"
        className={cn(
          "flex items-center gap-1.5 px-1 text-xs whitespace-nowrap",
          draft.error
            ? "text-destructive"
            : dirty
              ? "text-amber-800 dark:text-amber-300"
              : "text-muted-foreground",
        )}
      >
        {draft.saving ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : dirty ? (
          <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />
        ) : (
          <Check className="size-3.5" />
        )}
        {draft.saving
          ? "Saving…"
          : dirty
            ? "Unsaved · kept in this tab"
            : "All changes saved"}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="xl:hidden"
        onClick={onPreview}
        disabled={!onPreview}
      >
        <Eye />
        Preview
      </Button>
      <Button
        type="submit"
        size="sm"
        variant={dirty ? "default" : "outline"}
        aria-label={`Save ${locale}/copy.json`}
        title={`Save ${locale}/copy.json (${modifierKey} ↵)`}
        disabled={!dirty || draft.saving || draft.conflict}
      >
        {draft.saving ? <Loader2 className="animate-spin" /> : null}
        Save
        {dirty && !draft.saving && (
          <Kbd className="-mr-1 hidden border-0 bg-primary-foreground/15 text-primary-foreground lg:inline-flex">
            {modifierKey}↵
          </Kbd>
        )}
      </Button>
    </div>
  );
}
