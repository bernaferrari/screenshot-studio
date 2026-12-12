import { Check, SlidersHorizontal } from "lucide-react";

export type FramingMode = "Full device" | "Close-up" | "Custom";
const modes: FramingMode[] = ["Full device", "Close-up", "Custom"];

/** The actual capture, shown once in full and once with a tighter crop. */
export function Framing({
  image,
  ratio,
  active,
  disabled,
  onChange,
}: {
  image?: string;
  ratio: number;
  active: FramingMode;
  disabled: boolean;
  onChange: (mode: FramingMode) => void;
}) {
  const landscape = ratio < 1;
  return (
    <div role="group" aria-label="Framing" className="grid grid-cols-3 gap-2">
      {modes.map((mode) => {
        const full = mode === "Full device";
        const width = Math.min(54, 47 / ratio) * (full ? 1 : 1.68);
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active === mode}
            disabled={disabled}
            onClick={() => onChange(mode)}
            className="group relative min-w-0 cursor-pointer overflow-hidden rounded-xl border bg-muted/45 pb-2 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted aria-pressed:border-indigo-500 aria-pressed:bg-indigo-500/10 aria-pressed:text-indigo-700 aria-pressed:ring-1 aria-pressed:ring-indigo-500 dark:aria-pressed:text-indigo-300"
          >
            <span
              aria-hidden
              className="relative mb-1.5 flex h-16 items-start justify-center overflow-hidden"
            >
              {mode === "Custom" ? (
                <SlidersHorizontal
                  className="size-6 self-center"
                  strokeWidth={1.6}
                />
              ) : image ? (
                <span
                  className="absolute overflow-hidden bg-zinc-800 p-[2px] shadow-md ring-1 ring-black/10"
                  style={{
                    width: width + 4,
                    top: full ? (60 - width * ratio) / 2 : landscape ? 14 : 9,
                    borderRadius: landscape ? 4 : 6,
                  }}
                >
                  <img
                    alt=""
                    draggable={false}
                    src={image}
                    className="block w-full rounded-[3px]"
                  />
                </span>
              ) : null}
            </span>
            {mode}
            {active === mode && (
              <span
                aria-hidden
                className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-indigo-600 text-white shadow-xs"
              >
                <Check className="size-3" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
