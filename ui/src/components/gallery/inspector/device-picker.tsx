import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pretty } from "@/lib/format";
import type { DeviceSpec } from "@/lib/types";

export function deviceName(spec: DeviceSpec) {
  return (
    spec.label ||
    pretty(
      spec.raw
        .split("/")
        .pop()
        ?.replace(/\.[^.]+$/, ""),
    ) ||
    pretty(spec.role)
  );
}

/** Keep every device reachable even when a larger one covers it on the canvas. */
export function DevicePicker({
  devices,
  profileNames,
  locked,
  active,
  previews,
  edited,
  disabled,
  onSelect,
  onReset,
}: {
  devices: DeviceSpec[];
  profileNames: string[];
  locked: boolean[];
  active: number;
  previews: (string | undefined)[];
  edited: boolean[];
  disabled: boolean;
  onSelect(index: number): void;
  onReset(): void;
}) {
  const compact = devices.length > 2;
  const names = devices.map(deviceName);
  const label = (i: number) =>
    names.indexOf(names[i]) !== names.lastIndexOf(names[i])
      ? profileNames[i] || pretty(devices[i].role) || names[i]
      : names[i];
  return (
    <section className="mx-6 border-t py-3" aria-label="Devices">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[13px] font-medium">
          {compact ? (
            <span className="block max-w-40 truncate">
              {active + 1} · {label(active)}
            </span>
          ) : (
            "Devices"
          )}
        </h3>
        <Button
          size="sm"
          variant="ghost"
          className="-mr-2 h-7 text-xs"
          disabled={disabled || !edited[active]}
          onClick={onReset}
          title="Use the theme position for the selected device"
          aria-label="Reset selected device"
        >
          <RotateCcw className="size-3.5" />
          Reset
        </Button>
      </div>
      <div
        className={`grid max-h-36 gap-1.5 overflow-y-auto p-0.5 ${compact ? "grid-cols-[repeat(auto-fit,minmax(44px,1fr))]" : "grid-cols-2"}`}
        role="group"
        aria-label="Select a device"
      >
        {devices.map((device, i) => {
          const name = label(i);
          return (
            <button
              type="button"
              key={i}
              aria-pressed={i === active}
              aria-label={`Device ${i + 1}, ${name}`}
              disabled={disabled || locked[i]}
              title={locked[i] ? "Full-canvas image" : device.raw}
              onClick={() => onSelect(i)}
              className={`relative flex min-w-0 cursor-pointer items-center rounded-lg border text-left hover:bg-muted disabled:opacity-50 aria-pressed:border-indigo-500 aria-pressed:bg-indigo-500/5 focus-visible:outline-offset-[-2px] ${compact ? "flex-col justify-center gap-1 py-1" : "gap-2 p-2"}`}
            >
              <span className="grid h-9 w-6 shrink-0 place-items-center">
                {previews[i] && (
                  <img
                    alt=""
                    src={previews[i]}
                    className="max-h-9 max-w-6 rounded-[3px] shadow-sm ring-1 ring-foreground/15"
                  />
                )}
              </span>
              {compact ? (
                <span className="text-[11px] tabular-nums">
                  {i + 1}
                  {edited[i] && (
                    <span className="absolute top-1 right-1 size-1.5 rounded-full bg-indigo-500" />
                  )}
                </span>
              ) : (
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    Device {i + 1}
                    {edited[i] && (
                      <span
                        aria-label="Custom position"
                        className="size-1.5 rounded-full bg-indigo-500"
                      />
                    )}
                  </span>
                  <span className="block truncate text-xs font-medium">
                    {name}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
