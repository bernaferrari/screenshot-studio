import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";

type Props = {
  label: string;
  name?: string;
  unit: string;
  value?: number | string;
  min: number;
  max?: number;
  step: number;
  disabled?: boolean;
  onPreview?: (n: number) => void;
  onCancel?: () => void;
  onCommit: (n: number) => void;
  /** Live text editing for forms that validate incomplete values. */
  onTextChange?: (text: string) => void;
};

/** Keep the capture target mounted as the value changes. A drag commits once. */
export function ScrubNumber({
  label,
  name = label,
  unit,
  value,
  min,
  max = Infinity,
  step,
  disabled,
  onPreview,
  onCancel,
  onCommit,
  onTextChange,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const gesture = useRef<{
    id: number;
    x: number;
    start: number;
    cancel?: () => void;
    latest?: number;
  } | null>(null);
  const [draft, setDraft] = useState<number>();
  const normalize = (n: number) =>
    Math.max(
      min,
      Math.min(max, Number((Math.round(n / step) * step).toFixed(6))),
    );

  function cancel() {
    const drag = gesture.current;
    gesture.current = null;
    setDraft(undefined);
    if (drag?.latest !== undefined) drag.cancel?.();
  }

  const dragging = draft !== undefined;
  useEffect(() => {
    if (!dragging) return;
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }
    window.addEventListener("keydown", escape, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", cancel);
    };
  }, [dragging]);

  return (
    <div
      title="Drag left or right to adjust · Shift for larger steps · Click to type"
      data-dragging={dragging || undefined}
      className="group flex h-10 min-w-0 touch-pan-y cursor-ew-resize select-none items-center gap-1.5 rounded-lg border border-transparent bg-muted px-2.5 text-[13px] tabular-nums transition-colors hover:border-foreground/15 focus-within:border-ring focus-within:bg-background focus-within:ring-2 focus-within:ring-ring/20 data-dragging:border-indigo-500 data-dragging:bg-indigo-500/10 has-disabled:cursor-default has-disabled:opacity-50"
      onPointerDown={(e) => {
        if (disabled || e.button !== 0 || !e.isPrimary || gesture.current)
          return;
        if (
          e.target === input.current &&
          input.current === document.activeElement
        )
          return;
        e.preventDefault();
        if (document.activeElement instanceof HTMLInputElement)
          document.activeElement.blur();
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current = {
          id: e.pointerId,
          x: e.clientX,
          start: Number(value) || 0,
          cancel: onCancel,
        };
      }}
      onPointerMove={(e) => {
        const drag = gesture.current;
        if (!drag || drag.id !== e.pointerId) return;
        const dx = Math.trunc(e.clientX - drag.x);
        if (drag.latest === undefined && Math.abs(dx) < 3) return;
        // Apply modifiers only to new movement, so Shift never jumps the value.
        drag.x += dx;
        const n = normalize(
          (drag.latest ?? drag.start) + dx * step * (e.shiftKey ? 10 : 1),
        );
        if (n === drag.latest) return;
        drag.latest = n;
        setDraft(n);
        onPreview?.(n);
      }}
      onPointerUp={(e) => {
        const drag = gesture.current;
        if (!drag || drag.id !== e.pointerId) return;
        gesture.current = null;
        setDraft(undefined);
        if (drag.latest === undefined) {
          input.current?.focus();
          input.current?.select();
        } else if (drag.latest === drag.start) drag.cancel?.();
        else onCommit(drag.latest);
      }}
      onLostPointerCapture={(e) => {
        if (gesture.current?.id === e.pointerId) cancel();
      }}
      onPointerCancel={(e) => {
        if (gesture.current?.id === e.pointerId) cancel();
      }}
    >
      <GripVertical
        aria-hidden
        className="-ml-1 size-3.5 shrink-0 text-muted-foreground/55 group-hover:text-foreground group-data-dragging:text-indigo-500"
      />
      <span aria-hidden className="font-medium text-muted-foreground">
        {label}
      </span>
      <input
        ref={input}
        type="number"
        aria-label={name}
        min={min}
        max={Number.isFinite(max) ? max : undefined}
        step={step}
        disabled={disabled}
        className="min-w-0 flex-1 cursor-ew-resize text-right font-medium outline-none focus:cursor-text focus:select-text [&::-webkit-inner-spin-button]:appearance-none [appearance:textfield]"
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        {...(onTextChange
          ? {
              value: draft ?? value ?? "",
              onChange: (e) => onTextChange(e.target.value),
            }
          : {
              defaultValue: draft ?? value,
              onBlur: (e) => {
                const n = e.currentTarget.valueAsNumber;
                const next = Number.isFinite(n) ? normalize(n) : value;
                e.currentTarget.value = String(next ?? "");
                if (typeof next === "number" && next !== value) onCommit(next);
              },
            })}
        key={onTextChange ? "live" : String(draft ?? value)}
      />
      <span aria-hidden className="text-xs text-muted-foreground">
        {unit}
      </span>
    </div>
  );
}
