import { useEffect, useRef, useState } from "react";
import {
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  Columns2,
  ChevronDown,
  Move,
} from "lucide-react";
import { useEditHistory, EditHistoryButtons } from "./edit-history";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { asset, errorMessage, request } from "@/lib/api";
import { previewURL } from "@/lib/media";
import {
  boundsFor,
  cardsFor,
  devicesFor,
  placementsFor,
  type ProjectModel,
  type ProjectSession,
} from "@/lib/project";
import type { Card, Galleries } from "@/lib/types";
import { snapDevice, type Guides } from "./device-snap";
import { Framing, type FramingMode } from "./framing";
import { DevicePicker, deviceName } from "./device-picker";
import {
  measurePlacement,
  placeDevice,
} from "../../../../../src/renderer/device-placement";
import { ScrubNumber } from "@/components/ui/scrub-number";

type Placement = NonNullable<Card["placement"]>;
type Measurement = {
  presetRatio: number;
  box: Placement;
  ratio: number;
  image?: string;
  transform: string;
};
const nodeFor = (doc: Document | null | undefined, index: number) =>
  doc?.querySelector<HTMLElement>(`[data-device-index="${index}"]`);
const deviceAt = (doc: Document | null | undefined, x: number, y: number) => {
  const hit = doc
    ?.elementsFromPoint(x, y)
    .find((element) => element.hasAttribute("data-device-index"));
  return hit ? Number(hit.getAttribute("data-device-index")) : undefined;
};
const titleFor = (card: Card) =>
  devicesFor(card).length > 1 ? "Position devices" : "Position device";
type Props = {
  model: ProjectModel;
  session: ProjectSession;
  card: Card;
  kind: string;
  locale: string;
  index: number;
};

export function Composition({
  wide,
  onPositionChange,
  ...props
}: Props & { wide: boolean; onPositionChange(wide: boolean | null): void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    onPositionChange(wide);
    return () => onPositionChange(null);
  }, [open, wide, onPositionChange]);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Move /> {titleFor(props.card)}
      </Button>
      {open && <Editor {...props} close={() => setOpen(false)} />}
    </>
  );
}

const round = (value: number) => Math.round(value * 10) / 10;

function Editor({
  model,
  session,
  card,
  kind,
  index,
  locale,
  close,
}: Props & { close(): void }) {
  const profile = model.profiles[kind];
  const [compare, setCompare] = useState(false);
  const [look, setLook] = useState("");
  const [comparisonError, setComparisonError] = useState("");
  const comparison = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    setComparisonError("");
    if (!look || !compare) return;
    const start = Date.now();
    const timer = window.setInterval(() => {
      const data =
        comparison.current?.contentDocument?.documentElement?.dataset;
      if (data?.ready) window.clearInterval(timer);
      else if (data?.renderError || Date.now() - start > 30000) {
        setComparisonError(
          "This theme could not render the card. Choose another theme.",
        );
        window.clearInterval(timer);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [look, compare]);
  const [themes, setThemes] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    request<string[]>("/__studio_themes/index.json", {
      signal: controller.signal,
    })
      .then((names) => {
        if (Array.isArray(names)) setThemes(names);
      })
      .catch(() => {
        /* Offline editors still compare against the saved card. */
      });
    return () => controller.abort();
  }, []);
  const devices = devicesFor(card);
  const multi = devices.length > 1;
  const locked = devices.map(
    (device) => (device.frame ?? profile.frame) === "none",
  );
  const profileNames = devices.map((device) => {
    const key = device.profile ?? device.raw.split("/")[0];
    return model.profiles[key]?.label ?? "";
  });
  const initial = placementsFor(card);
  const [selected, select] = useState(() =>
    Math.max(
      0,
      devices.findIndex((device) => (device.frame ?? profile.frame) !== "none"),
    ),
  );
  const custom = useRef(new Map<number, Placement>());
  const freeOffsets = useRef(new Map<number, number>());
  const [manual, setManual] = useState<"width" | "left">();
  const controls = useRef<HTMLDivElement>(null);
  const history = useEditHistory(
    { positions: initial, device: selected },
    (step) => {
      setManual(undefined);
      select(step.device);
    },
  );
  const positionsByDevice = history.value.positions;
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [hovered, setHovered] = useState<number>();
  const [guide, setGuide] = useState<Guides>();
  const [manipulating, setManipulating] = useState(false);
  const [draft, setDraft] = useState<Placement>();
  const measured = measurements[selected]?.box;
  const deviceRatio = measurements[selected]?.ratio ?? 1;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [valid, setValid] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const drag = useRef<{
    id: number;
    device: number;
    x: number;
    y: number;
    start: Placement;
    handle: string;
    latest?: Placement;
  } | null>(null);
  const current = positionsByDevice[selected];
  const value = draft ?? current ?? measured;
  const url = previewURL(model, locale, kind, index, session.revision(locale));
  const src =
    url +
    positionsByDevice
      .map((p, i) => {
        if (!p && !initial[i]) return "";
        return (
          "&placement" +
          (i || "") +
          "=" +
          (p ? `${p.left},${p.top},${p.width}` : "auto")
        );
      })
      .join("");
  const count = devices.length;
  useEffect(() => {
    setValid("");
    setError("");
    const started = Date.now();
    const timer = window.setInterval(() => {
      const doc = frame.current?.contentDocument;

      const report = doc?.documentElement?.dataset.report;
      const failure = doc?.documentElement?.dataset.renderError;
      if (!report && !failure && Date.now() - started < 30000) return;
      window.clearInterval(timer);
      const nodes = Array.from({ length: count }, (_, i) => nodeFor(doc, i));
      if (nodes.every((node): node is HTMLElement => !!node)) {
        const measured = nodes.map((node) => ({
          box: measurePlacement(node, profile.width, profile.height),
          ratio: node.offsetHeight / Math.max(1, node.offsetWidth),
          image: node.querySelector<HTMLImageElement>("img[data-app-capture]")
            ?.src,
          transform:
            doc?.defaultView?.getComputedStyle(node).transform ?? "none",
        }));
        // Pixel rounding at different zoom levels must not change a preset.
        setMeasurements((previous) =>
          measured.map((m, i) => ({
            ...m,
            presetRatio: previous[i]?.presetRatio ?? m.ratio,
          })),
        );
      }
      if (nodes.some((node) => !node) || !report || !JSON.parse(report).fit) {
        setError(
          failure?.replace(/^Uncaught Error: /, "") ||
            "Check the device bounds and leave room for the headline. Undo to restore the last position.",
        );
        return;
      }
      setValid(src);
    }, 100);
    return () => window.clearInterval(timer);
  }, [src, profile.width, profile.height, count]);
  const apply = (next: Placement | null, device = selected) => {
    const previous = positionsByDevice[device] ?? measurements[device]?.box;
    setDraft(undefined);
    setManual(undefined);
    if (
      next &&
      previous &&
      previous.left === next.left &&
      previous.top === next.top &&
      previous.width === next.width
    )
      return;
    const positions = positionsByDevice.slice();
    positions[device] = next;
    history.push({ positions, device });
    setError("");
  };
  const adjust = (next: Placement, device = selected) => {
    setDraft(next);
    const node = nodeFor(frame.current?.contentDocument, device);
    if (node) placeDevice(node, next, profile.width, profile.height);
  };
  const changed = positionsByDevice.some(
    (p, i) =>
      p?.left !== initial[i]?.left ||
      p?.top !== initial[i]?.top ||
      p?.width !== initial[i]?.width,
  );
  const save = async () => {
    if (busy || !changed || draft || valid !== src) return;
    setBusy(true);
    try {
      const galleries = await request<Galleries>(
        asset(model.base, "../gallery.json"),
      );
      const saved = JSON.stringify(galleries);
      if (
        JSON.stringify(cardsFor(galleries, kind)[index]) !==
        JSON.stringify(card)
      )
        throw new Error(
          "This card changed. Reopen it to edit the latest version.",
        );
      const gallery = galleries[kind];
      const entry = (Array.isArray(gallery) ? gallery : gallery.cards)[index];
      if (multi || card.placements) {
        delete entry.placement;
        if (positionsByDevice.some(Boolean) || !Array.isArray(gallery))
          entry.placements = positionsByDevice;
        else delete entry.placements;
      } else if (current) entry.placement = current;
      await session.saveGallery(galleries, saved);
      toast.success(multi ? "Device positions saved" : "Device position saved");
      close();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const ratio = profile.width / profile.height;
  const bounds = boundsFor(
    model.config,
    [kind, card.feature, ...(card.layout || "").split(/\s+/)],
    card.bounds,
  );
  const inset = Math.max(
    5,
    Math.ceil((100 * (bounds?.margin ?? 0)) / profile.width),
  );
  const positions = {
    Left: AlignHorizontalJustifyStart,
    Center: AlignHorizontalJustifyCenter,
    Right: AlignHorizontalJustifyEnd,
  };
  type Alignment = keyof typeof positions;
  const offset = (side: Alignment, width: number) =>
    round(
      side === "Left"
        ? inset
        : side === "Right"
          ? 100 - inset - width
          : (100 - width) / 2,
    );
  const sides = Object.keys(positions) as Alignment[];
  const alignmentBase = current ?? measured;
  const aligned =
    manual === "left"
      ? undefined
      : alignmentBase &&
        sides.find(
          (side) =>
            Math.abs(offset(side, alignmentBase.width) - alignmentBase.left) <
            0.11,
        );
  const focusField = (field: "width" | "left") => {
    setManual(field);
    requestAnimationFrame(() =>
      controls.current
        ?.querySelector<HTMLInputElement>(
          `input[aria-label="${field} percentage"]`,
        )
        ?.focus(),
    );
  };
  const selectDevice = (device: number) => {
    if (device !== selected) {
      select(device);
      setManual(undefined);
    }
  };
  const resize = (width: number, top: number): Placement => ({
    left: aligned
      ? offset(aligned, width)
      : (value?.left ?? offset("Center", width)),
    top,
    width,
  });
  const change = (base: Placement, key: keyof Placement, n: number) =>
    key === "width" ? resize(n, base.top) : { ...base, [key]: n };
  // Full device leaves a bottom margin. Close-up uses the project's permitted crop.
  const heightFactor = ratio * deviceRatio;
  const presetFactor =
    ratio * (measurements[selected]?.presetRatio ?? deviceRatio);
  const framing = [
    {
      name: "Full device",
      top: 35,
      width: Math.floor(Math.min(58, 59 / presetFactor)),
    },
    {
      name: "Close-up",
      top: 30,
      width: Math.floor(
        Math.min(
          88 - 2 * inset,
          68 / (presetFactor * Math.max(0.5, bounds?.visible ?? 0.6)),
        ),
      ),
    },
  ];
  const preset = framing.find(
    (f) =>
      value && Math.abs(f.width - value.width) <= 0.5 && f.top === value.top,
  );
  const mode: FramingMode =
    manual === "width" || !preset ? "Custom" : (preset.name as FramingMode);
  const setFraming = (name: FramingMode) => {
    if (!value) return;
    if (name === "Custom") {
      const last = custom.current.get(selected);
      if (mode !== "Custom" && last) {
        apply({
          ...last,
          left: aligned ? offset(aligned, last.width) : last.left,
        });
      } else focusField("width");
      return;
    }
    if (mode === "Custom") custom.current.set(selected, value);
    const { width, top } = framing.find((f) => f.name === name)!;
    apply({ width, top, left: offset(aligned ?? "Center", width) });
  };
  const size = {
    aspectRatio: String(ratio),
    width: `min(100%, ${640 * ratio}px, ${(compare ? 61 : 67) * ratio}dvh, var(--preview-limit,100%))`,
  };
  const endGesture = (cancel: boolean) => {
    const gesture = drag.current;
    drag.current = null;
    setGuide(undefined);
    setManipulating(false);
    if (!gesture?.latest) return;
    if (cancel) {
      adjust(gesture.start, gesture.device);
      setDraft(undefined);
    } else apply(gesture.latest, gesture.device);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent
        onKeyDown={busy || draft ? undefined : history.shortcuts}
        showCloseButton={false}
        overlayClassName="bg-black/25"
        className={`max-h-[94dvh] grid-cols-[minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] max-md:grid-rows-[minmax(0,44dvh)_minmax(0,1fr)] gap-0 overflow-auto rounded-2xl p-0 shadow-2xl md:grid-cols-[minmax(0,1fr)_308px] ${compare || (multi && ratio > 1) ? "sm:max-w-[min(1100px,94vw)]" : "sm:max-w-[min(840px,94vw)]"}`}
      >
        <div
          className="flex min-h-0 min-w-0 flex-col bg-muted/70 max-md:[--preview-limit:var(--compact-width)]"

          style={{
            ...{
              "--compact-width": `calc((44dvh - ${compare ? 134 : 90}px) * ${ratio})`,
            },
            backgroundImage:
              "radial-gradient(circle, color-mix(in srgb, currentColor 9%, transparent) 0.8px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-4">
            <EditHistoryButtons
              history={history}
              label="position"
              disabled={busy || !!draft}
            />
            <Button
              aria-pressed={compare}
              variant="outline"
              className="h-9 gap-2 bg-background aria-pressed:bg-foreground aria-pressed:text-background"
              onClick={() => setCompare(!compare)}
            >
              <Columns2 />
              Compare
            </Button>
          </div>
          <div
            className={`grid flex-1 items-center justify-items-center gap-5 px-5 py-5 max-md:gap-2 max-md:p-2 ${compare ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {compare && (
              <div className="grid w-full min-w-0 justify-items-center gap-3">
                <div className="relative max-w-full">
                  <select
                    aria-label="Compare theme"
                    className="h-8 max-w-full cursor-pointer appearance-none rounded-lg bg-background pr-8 pl-3 text-xs font-medium capitalize shadow-xs ring-1 ring-foreground/10"
                    value={look}
                    onChange={(e) => setLook(e.target.value)}
                  >
                    <option value="">Saved theme</option>
                    {themes.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-2.5 right-2.5 size-3" />
                </div>
                <iframe
                  tabIndex={-1}
                  key={look}
                  ref={comparison}
                  title="Saved composition"
                  className="pointer-events-none rounded-lg shadow-lg ring-1 ring-foreground/10"
                  style={size}
                  src={url + "&fit&look=" + encodeURIComponent(look)}
                />
              </div>
            )}
            <div className="grid w-full min-w-0 justify-items-center gap-3">
              {compare && (
                <span className="flex h-8 items-center text-xs font-medium text-muted-foreground">
                  Your edit
                </span>
              )}
              <div
                style={size}
                data-device-canvas=""
                aria-label={
                  multi
                    ? `Move ${deviceName(devices[selected])} with the arrow keys`
                    : "Move device with the arrow keys"
                }
                tabIndex={0}
                onKeyDown={(e) => {
                  if (
                    !value ||
                    busy ||
                    draft ||
                    ![
                      "ArrowLeft",
                      "ArrowRight",
                      "ArrowUp",
                      "ArrowDown",
                    ].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  const step = e.shiftKey ? 1 : 0.1;
                  apply({
                    ...value,
                    left: round(
                      value.left +
                        (e.key === "ArrowRight"
                          ? step
                          : e.key === "ArrowLeft"
                            ? -step
                            : 0),
                    ),
                    top: round(
                      value.top +
                        (e.key === "ArrowDown"
                          ? step
                          : e.key === "ArrowUp"
                            ? -step
                            : 0),
                    ),
                  });
                }}
                onPointerLeave={() => setHovered(undefined)}
                className="group relative cursor-grab touch-none overflow-hidden rounded-lg shadow-lg ring-1 ring-foreground/10 active:cursor-grabbing"
                onPointerDown={(e) => {
                  if (busy || e.button !== 0 || drag.current) return;
                  const handle = (e.target as HTMLElement).dataset.resize || "";
                  const box = e.currentTarget.getBoundingClientRect();
                  const target =
                    multi &&
                    !handle &&
                    !(e.target as HTMLElement).hasAttribute(
                      "data-move-selected",
                    )
                      ? deviceAt(
                          frame.current?.contentDocument,
                          e.clientX - box.left,
                          e.clientY - box.top,
                        )
                      : selected;
                  if (
                    target === undefined ||
                    !devices[target] ||
                    (devices[target].frame ?? profile.frame) === "none"
                  )
                    return;
                  const start =
                    positionsByDevice[target] ?? measurements[target]?.box;
                  if (!start) return;
                  e.currentTarget.focus({ preventScroll: true });
                  selectDevice(target);
                  setHovered(undefined);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = {
                    id: e.pointerId,
                    x: e.clientX,
                    y: e.clientY,
                    start,
                    handle,
                    device: target,
                  };
                  setManipulating(true);
                }}
                onPointerMove={(e) => {
                  const gesture = drag.current;
                  if (!gesture && multi) {
                    const box = e.currentTarget.getBoundingClientRect();
                    setHovered(
                      deviceAt(
                        frame.current?.contentDocument,
                        e.clientX - box.left,
                        e.clientY - box.top,
                      ),
                    );
                  }
                  if (!gesture || gesture.id !== e.pointerId) return;
                  const { x, y, start, handle } = gesture;
                  const box = e.currentTarget.getBoundingClientRect();
                  const dx = (100 * (e.clientX - x)) / box.width;
                  const dy = (100 * (e.clientY - y)) / box.height;
                  let next: Placement;
                  if (handle) {
                    // Fix the opposite corner and preserve the device aspect ratio.
                    const left = handle.includes("left"),
                      top = handle.includes("top");
                    const dw = left ? -dx : dx,
                      dh = (top ? -dy : dy) / heightFactor;
                    const delta = Math.abs(dw) > Math.abs(dh) ? dw : dh;
                    const width = round(
                      Math.min(150, Math.max(5, start.width + delta)),
                    );
                    next = {
                      width,
                      left: left
                        ? round(start.left + start.width - width)
                        : start.left,
                      top: top
                        ? round(
                            start.top + (start.width - width) * heightFactor,
                          )
                        : start.top,
                    };
                  } else {
                    next = {
                      ...start,
                      left: round(start.left + dx),
                      top: round(start.top + dy),
                    };
                    if (e.altKey) setGuide(undefined);
                    else {
                      const peers = measurements.flatMap((m, i) => {
                        if (i === gesture.device || locked[i]) return [];
                        const position = positionsByDevice[i] ?? m.box;
                        return [
                          {
                            ...position,
                            height: position.width * m.ratio * ratio,
                          },
                        ];
                      });
                      const snapped = snapDevice(
                        next,
                        next.width * heightFactor,
                        inset,
                        peers,
                        box,
                      );
                      next = snapped.position;
                      setGuide(snapped.guides);
                    }
                  }
                  gesture.latest = next;
                  adjust(next, gesture.device);
                }}
                onPointerCancel={(e) => {
                  if (e.pointerId === drag.current?.id) endGesture(true);
                }}
                onLostPointerCapture={(e) => {
                  if (e.pointerId === drag.current?.id) endGesture(false);
                }}
              >
                <iframe
                  key={src}
                  ref={frame}
                  tabIndex={-1}
                  title="New composition"
                  className="pointer-events-none absolute inset-0 size-full"
                  src={src + "&fit"}
                />
                {hovered !== undefined &&
                  hovered !== selected &&
                  measurements[hovered] && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute border border-dashed border-indigo-500 bg-indigo-500/5"
                      style={{
                        left: measurements[hovered].box.left + "%",
                        top: measurements[hovered].box.top + "%",
                        width: measurements[hovered].box.width + "%",
                        height:
                          measurements[hovered].box.width *
                            measurements[hovered].ratio *
                            ratio +
                          "%",
                        transform: measurements[hovered].transform,
                      }}
                    />
                  )}
                {value && (
                  <div
                    aria-hidden
                    className={`pointer-events-none absolute border border-indigo-500 ${multi ? "" : "opacity-0 pointer-coarse:opacity-100 group-focus:opacity-100 group-hover:opacity-100 group-active:opacity-100"}`}
                    style={{
                      transform: measurements[selected]?.transform,
                      left: value.left + "%",
                      top: value.top + "%",
                      width: value.width + "%",
                      height: value.width * deviceRatio * ratio + "%",
                    }}
                  >
                    {multi && (
                      <span
                        data-move-selected=""
                        className="pointer-events-auto absolute left-1/2 top-0 grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white shadow-sm ring-2 ring-white active:cursor-grabbing"
                      >
                        {selected + 1}
                      </span>
                    )}
                    {[
                      "top-left",
                      "top-right",
                      "bottom-left",
                      "bottom-right",
                    ].map((corner) => (
                      <span
                        key={corner}
                        data-resize={corner}
                        className="pointer-events-auto absolute grid size-8 place-items-center touch-none"
                        style={{
                          left: corner.includes("left") ? "0%" : "100%",
                          top: corner.includes("top") ? "0%" : "100%",
                          transform: "translate(-50%,-50%)",
                          cursor: ["top-left", "bottom-right"].includes(corner)
                            ? "nwse-resize"
                            : "nesw-resize",
                        }}
                      >
                        <span className="pointer-events-none size-2.5 rounded-[3px] border border-indigo-500 bg-white shadow-sm" />
                      </span>
                    ))}
                  </div>
                )}
                {guide?.y !== undefined && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-indigo-600"
                    style={{ top: guide.y + "%" }}
                  />
                )}
                {guide?.x !== undefined && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 border-l border-dashed border-indigo-600"
                    style={{ left: guide.x + "%" }}
                  />
                )}
              </div>
            </div>
          </div>
          <p className="flex items-center justify-center gap-2 pb-5 max-md:hidden text-xs text-muted-foreground">
            <Move className="size-3.5" />
            {manipulating && value ? (
              <span className="tabular-nums">
                X {value.left}% · Y {value.top}% · Width {value.width}%
              </span>
            ) : multi ? (
              "Select a device · Drag to move or resize"
            ) : (
              "Drag to move · Drag a corner to resize"
            )}
          </p>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col overflow-y-auto border-t md:border-t-0 md:border-l">
          <div className="px-6 py-4 max-md:py-3">
            <DialogTitle className="text-lg font-semibold tracking-tight">
              {titleFor(card)}
            </DialogTitle>
            <DialogDescription className="mt-1 text-[13px]">
              Applies to all languages.
            </DialogDescription>
          </div>
          {multi && (
            <DevicePicker
              devices={devices}
              locked={locked}
              profileNames={profileNames}
              active={selected}
              previews={measurements.map((m) => m.image)}
              edited={positionsByDevice.map(Boolean)}
              disabled={busy || !!draft}
              onSelect={selectDevice}
              onReset={() => apply(null)}
            />
          )}
          <div className="mx-6 border-y py-4 max-md:py-3">
            <h3 className="mb-2.5 text-[13px] font-medium">Alignment</h3>
            <div
              role="group"
              aria-label="Alignment"
              className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1"
            >
              {([...sides, "Free"] as const).map((side) => {
                const Icon = side === "Free" ? Move : positions[side];
                return (
                  <button
                    type="button"
                    key={side}
                    aria-pressed={(aligned ?? "Free") === side}
                    disabled={busy || !value}
                    className="flex h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-indigo-600 aria-pressed:text-white aria-pressed:shadow-xs"
                    onClick={() => {
                      if (!value) return;
                      if (side === "Free") {
                        const last = freeOffsets.current.get(selected);
                        if (aligned && last !== undefined)
                          apply({ ...value, left: last });
                        else focusField("left");
                      } else {
                        if (!aligned)
                          freeOffsets.current.set(selected, value.left);
                        apply({ ...value, left: offset(side, value.width) });
                      }
                    }}
                  >
                    <Icon className="size-4" aria-hidden />
                    {side}
                  </button>
                );
              })}
            </div>
            <h3 className="mt-5 max-md:mt-3 mb-2.5 text-[13px] font-medium">
              Framing
            </h3>
            <Framing
              image={measurements[selected]?.image}
              ratio={deviceRatio}
              active={mode}
              disabled={busy || !measured}
              onChange={setFraming}
            />
          </div>
          <div
            ref={controls}
            className="grid grid-cols-2 items-center gap-2 px-6 py-4"
          >
            <h3 className="col-span-2 text-[13px] font-medium">Position</h3>
            {(["left", "top", "width"] as const).map((key) => (
              <div
                key={key}
                className={key === "width" ? "col-span-2" : "min-w-0"}
              >
                <ScrubNumber
                  name={key + " percentage"}
                  label={{ left: "X", top: "Y", width: "Width" }[key]}
                  unit="%"
                  min={key === "width" ? 5 : -100}
                  max={key === "width" ? 150 : 100}
                  step={0.1}
                  value={value?.[key]}
                  disabled={!value || busy}
                  onPreview={(n) => value && adjust(change(value, key, n))}
                  onCancel={() => {
                    if (value) adjust(value);
                    setDraft(undefined);
                  }}
                  onCommit={(n) => value && apply(change(value, key, n))}
                />
              </div>
            ))}
          </div>
          {comparisonError && (
            <p
              role="status"
              className="px-6 pb-3 text-xs text-muted-foreground"
            >
              {comparisonError}
            </p>
          )}
          {error && (
            <p role="alert" className="px-6 pb-3 text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="sticky bottom-0 mt-auto flex items-center justify-end gap-2 border-t bg-popover p-4 max-md:p-3">
            <Button
              variant="ghost"
              className="ml-auto"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              disabled={!changed || busy || !!draft || valid !== src}
              onClick={save}
            >
              {multi ? "Save positions" : "Save position"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
