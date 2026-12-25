import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PickerActions({
  valid,
  busy,
  count,
  onCancel,
  onRemove,
}: {
  valid: boolean;
  busy: boolean;
  count: number;
  onCancel(): void;
  onRemove(): void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="shrink-0 space-y-3 border-t bg-popover px-4 py-3 pointer-coarse:[&_button]:min-h-11">
      {confirm && (
        <p className="text-sm" role="alert">
          {count > 1
            ? `Remove all ${count} callouts from this card in every language?`
            : "Remove this callout in every language?"}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {!confirm && count > 0 && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="mr-auto text-destructive pointer-coarse:size-11"
            disabled={busy}
            aria-label="Remove callouts"
            title="Remove callouts"
            onClick={() => setConfirm(true)}
          >
            <Trash2 />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => (confirm ? setConfirm(false) : onCancel())}
        >
          Cancel
        </Button>
        {confirm ? (
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={onRemove}
          >
            {count > 1 ? "Remove all" : "Remove"}
          </Button>
        ) : (
          <Button
            type="submit"
            aria-label="Save as this card's callout"
            disabled={!valid}
          >
            {busy && <Loader2 className="motion-safe:animate-spin" />}Save
            callout
          </Button>
        )}
      </div>
    </div>
  );
}
