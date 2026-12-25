import { useRef, useState } from "react";
import {
  Check,
  ChevronsUpDown,
  Scan,
  SlidersHorizontal,
  ZoomIn,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";

const icons = {
  "Fit device": Scan,
  "Zoom in": ZoomIn,
  Custom: SlidersHorizontal,
};
export type FramingMode = keyof typeof icons;
type Template = {
  name: Exclude<FramingMode, "Custom">;
  width: number;
  src: string;
};

export function Framing({
  templates,
  ratio,
  active,
  disabled,
  customFocus,
  onChange,
}: {
  templates: Template[];
  ratio: number;
  active: FramingMode;
  disabled: boolean;
  customFocus: () => HTMLInputElement | null;
  onChange: (mode: FramingMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const focusWidth = useRef(false);
  const mobile = useIsMobile();
  const Icon = icons[active];
  function choose(mode: FramingMode) {
    focusWidth.current = mode === "Custom";
    setOpen(false);
    onChange(mode);
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) focusWidth.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger
        disabled={disabled}
        aria-label={"Framing, " + active}
        className="mt-4 flex h-10 pointer-coarse:h-11 w-full items-center gap-2 rounded-lg border bg-background px-3 text-[13px] font-medium shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 data-popup-open:border-indigo-500"
      >
        Framing
        <Icon
          aria-hidden
          className="ml-auto size-4 text-indigo-600 dark:text-indigo-400"
        />
        {active}
        <ChevronsUpDown
          aria-hidden
          className="size-3.5 text-muted-foreground"
        />
      </PopoverTrigger>
      <PopoverContent
        finalFocus={() => (focusWidth.current ? customFocus() : true)}
        side={mobile ? "top" : "left"}
        align="center"
        sideOffset={10}
        className="w-[min(380px,calc(100vw-32px))] max-h-[min(90dvh,var(--available-height))] overflow-y-auto overscroll-contain p-3"
      >
        <PopoverTitle className="mb-3 px-1">Choose framing</PopoverTitle>
        {!templates.length && (
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            Neither preset fits the card margins. Choose Custom to set the size.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {templates.map(({ name, width, src }) => (
            <div key={name} className="group relative min-w-0">
              <button
                type="button"
                aria-label={name}
                aria-pressed={active === name}
                onClick={() => choose(name)}
                className="w-full rounded-lg border bg-muted/50 p-2 text-left transition-colors hover:bg-muted aria-pressed:border-indigo-500 aria-pressed:bg-indigo-500/10 aria-pressed:ring-1 aria-pressed:ring-indigo-500"
              >
                <span
                  aria-hidden
                  className={
                    ratio > 1 ? "block h-24" : "block h-[min(24dvh,196px)]"
                  }
                />
                <span className="mt-2 flex items-center justify-between px-1 text-[13px] font-semibold">
                  {name}
                  {active === name && (
                    <Check className="size-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                </span>
                <span className="block px-1 text-xs tabular-nums text-muted-foreground">
                  {width}% of canvas width
                </span>
              </button>
              <div
                inert
                className={`pointer-events-none absolute inset-x-2 top-2 grid place-items-center ${ratio > 1 ? "h-24" : "h-[min(24dvh,196px)]"}`}
              >
                <iframe
                  title={name + " preview"}
                  tabIndex={-1}
                  src={src + "&fit"}
                  style={{
                    width: `min(100%, calc(${ratio > 1 ? "96px" : "min(24dvh,196px)"} * ${ratio}))`,
                    aspectRatio: ratio,
                  }}
                  className="pointer-events-none rounded-md shadow-sm ring-1 ring-foreground/10 motion-safe:transition-transform motion-safe:duration-150 motion-safe:pointer-fine:group-hover:scale-[1.02]"
                />
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={active === "Custom"}
          onClick={() => choose("Custom")}
          className="mt-2 flex h-10 pointer-coarse:h-11 w-full items-center gap-2 rounded-lg px-3 text-[13px] font-medium hover:bg-muted aria-pressed:bg-indigo-500/10"
        >
          <SlidersHorizontal className="size-4" />
          Custom
          {active === "Custom" && (
            <Check className="ml-auto size-4 text-indigo-600 dark:text-indigo-400" />
          )}
        </button>
      </PopoverContent>
    </Popover>
  );
}
