import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  Columns2,
  LoaderCircle,
  ChevronDown,
  Move,
  RotateCcw,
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
import { ScrubNumber } from "@/components/ui/scrub-number";
import { EditorSize, fullScreenStyle } from "@/components/ui/editor-size";
import { PositionHelp } from "./position-help";
import { DeviceDistances } from "./device-distances";
import { useCompositionPreview } from "./use-composition-preview";
import { deviceFraming, round, type Alignment } from "./device-framing";

type Placement = NonNullable<Card["placement"]>;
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

const positions = {
  Left: AlignHorizontalJustifyStart,
  Center: AlignHorizontalJustifyCenter,
  Right: AlignHorizontalJustifyEnd,
};
const sides = Object.keys(positions) as Alignment[];
const samePosition = (a?: Placement | null, b?: Placement | null) =>
  a?.left === b?.left && a?.top === b?.top && a?.width === b?.width;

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
  const [expanded, setExpanded] = useState(false);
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
  const [hovered, setHovered] = useState<number>();
  const [guide, setGuide] = useState<Guides>();
  const [manipulating, setManipulating] = useState(false);
  const [draft, setDraft] = useState<Placement>();
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const drag = useRef<{
    id: number;
    device: number;
    x: number;
    y: number;
    start: Placement;
    dx: number;
    dy: number;
    handle: string;
    latest?: Placement;
  } | null>(null);
  const url = previewURL(model, locale, kind, index, session.revision(locale));
  const compositionURL = (placements: typeof positionsByDevice) =>
    url +
    placements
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
  const src = compositionURL(positionsByDevice);
  const {
    frame,
    measurements,
    preview,
    pending,
    headline,
    error: renderError,
  } = useCompositionPreview(src, profile, positionsByDevice, selected, draft);
  const current = positionsByDevice[selected];
  const measured = measurements[selected]?.theme;
  const value = draft ?? current ?? measured;
  const deviceRatio = measurements[selected]?.ratio ?? 1;
  const error = saveError || renderError;
  const apply = (next: Placement | null, device = selected) => {
    setDraft(undefined);
    setManual(undefined);
    // Returning to an unmodified theme position must not pin the frame to
    // today's pixel measurements. An explicit saved override stays distinct.
    if (!initial[device] && samePosition(next, measurements[device]?.theme))
      next = null;
    if (samePosition(positionsByDevice[device], next)) return;
    const positions = positionsByDevice.slice();
    positions[device] = next;
    history.push({ positions, device });
    setSaveError("");
  };
  const changed = positionsByDevice.some(
    (p, i) => !samePosition(p, initial[i]),
  );
  const canSave = changed && !busy && !draft && !pending && !renderError;
  const save = async () => {
    if (!canSave) return;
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
      setSaveError(errorMessage(e));
      setBusy(false);
    }
  };

  const ratio = profile.width / profile.height;
  const aspect = measurements[selected]?.presetRatio ?? deviceRatio;
  const transform = measurements[selected]?.transform ?? "none";
  const { offset, insets, framing } = useMemo(() => {
    const bounds = boundsFor(
      model.config,
      [kind, card.feature, ...(card.layout || "").split(/\s+/)],
      card.bounds,
    );
    return deviceFraming(profile, aspect, transform, bounds, headline);
  }, [model.config, card, kind, profile, aspect, transform, headline]);
  const alignmentBase = current ?? measured;
  const aligned =
    manual === "left"
      ? undefined
      : alignmentBase &&
        sides.find(
          (side) =>
            Math.abs(offset(side, alignmentBase.width) - alignmentBase.left) <
            0.05,
        );
  const focusLeft = () => {
    setManual("left");
    requestAnimationFrame(() =>
      controls.current
        ?.querySelector<HTMLInputElement>('input[aria-label="left percentage"]')
        ?.focus(),
    );
  };
  const selectDevice = (device: number) => {
    if (device !== selected) {
      select(device);
      setManual(undefined);
    }
  };
  const resize = (base: Placement, width: number): Placement => ({
    ...base,
    left: aligned ? offset(aligned, width) : base.left,
    width,
  });
  const change = (base: Placement, key: keyof Placement, n: number) =>
    key === "width" ? resize(base, n) : { ...base, [key]: n };
  const heightFactor = ratio * deviceRatio;
  const preset = framing.find(
    (f) => value && f.width === value.width && f.top === value.top,
  );
  const mode: FramingMode =
    manual === "width" || !preset ? "Custom" : preset.name;
  const presetPosition = ({
    width,
    top,
  }: Pick<Placement, "width" | "top">) => ({
    width,
    top,
    left:
      aligned || !value
        ? offset(aligned ?? "Center", width)
        : round(
            Math.max(
              insets(width).left,
              Math.min(
                100 - insets(width).right - width,
                value.left + (value.width - width) / 2,
              ),
            ),
          ),
  });
  const original = initial[selected] ?? measured;
  const peers = measurements.flatMap((m, i) => {
    if (i === selected || locked[i]) return [];
    const position = positionsByDevice[i] ?? m.box;
    return [{ ...position, height: position.width * m.ratio * ratio }];
  });
  const setFraming = (name: FramingMode) => {
    if (!value) return;
    if (name === "Custom") {
      const last = custom.current.get(selected);
      if (mode !== "Custom" && last) {
        apply(resize(last, last.width));
      } else setManual("width");
      return;
    }
    if (mode === "Custom") custom.current.set(selected, value);
    apply(presetPosition(framing.find((f) => f.name === name)!));
  };
  const size = {
    aspectRatio: String(ratio),
    width: `min(100%, calc(100cqh * ${ratio}))`,
  };
  const endGesture = (cancel: boolean) => {
    const gesture = drag.current;
    drag.current = null;
    setGuide(undefined);
    setManipulating(false);
    if (!gesture?.latest) return;
    if (cancel) {
      setDraft(undefined);
    } else apply(gesture.latest, gesture.device);
  };
  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (open || busy) return;
        if (details.reason === "escape-key") {
          if (drag.current) {
            endGesture(true);
            return;
          }
          if (expanded) {
            setExpanded(false);
            return;
          }
        }
        close();
      }}
    >
      <DialogContent
        onKeyDown={busy || draft ? undefined : history.shortcuts}
        showCloseButton={false}
        overlayClassName="bg-black/25"
        style={expanded ? fullScreenStyle : undefined}
        className={`position-editor max-h-[94dvh] gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl ${multi ? "h-[720px]" : "h-[620px]"} ${compare || (multi && ratio > 1) ? "sm:max-w-[min(1100px,94vw)]" : "sm:max-w-[min(840px,94vw)]"}`}
      >
        <div
          className="flex min-h-0 min-w-0 flex-col bg-muted/70"
          style={{
            backgroundImage:
              "radial-gradient(circle, color-mix(in srgb, currentColor 9%, transparent) 0.8px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-4 max-md:px-2 max-md:pt-2">
            <EditHistoryButtons
              history={history}
              label="position"
              disabled={busy || !!draft}
            />
            <div className="flex items-center gap-2">
              <EditorSize expanded={expanded} onChange={setExpanded} />
              <Button
                aria-pressed={compare}
                variant="outline"
                className="h-9 gap-2 bg-background pointer-coarse:h-11 aria-pressed:bg-foreground aria-pressed:text-background"
                onClick={() => setCompare(!compare)}
              >
                <Columns2 />
                Compare
              </Button>
            </div>
          </div>
          <div
            className={`grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-5 px-5 py-5 max-md:gap-2 max-md:p-2 ${compare ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {compare && (
              <div className="flex min-w-0 flex-col items-center gap-3">
                <div className="relative max-w-full">
                  <select
                    aria-label="Compare theme"
                    className="h-8 pointer-coarse:h-11 pointer-coarse:text-base max-w-full cursor-pointer appearance-none rounded-lg bg-background pr-8 pl-3 text-xs font-medium capitalize shadow-xs ring-1 ring-foreground/10"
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
                  <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-2.5 size-3" />
                </div>
                <div className="grid w-full min-h-0 flex-1 place-items-center [container-type:size]">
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
              </div>
            )}
            <div className="flex min-w-0 flex-col items-center gap-3">
              {compare && (
                <span className="flex h-8 pointer-coarse:h-11 items-center text-xs font-medium text-muted-foreground">
                  Your edit
                </span>
              )}
              <div className="grid w-full min-h-0 flex-1 place-items-center [container-type:size]">
                <div
                  style={size}
                  data-device-canvas=""
                  aria-busy={pending}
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
                  onBlur={() => {
                    if (drag.current) endGesture(true);
                  }}
                  onPointerLeave={() => setHovered(undefined)}
                  className="group relative cursor-grab touch-none overflow-hidden rounded-lg bg-muted shadow-lg ring-1 ring-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 active:cursor-grabbing"
                  onPointerDown={(e) => {
                    if (
                      busy ||
                      draft ||
                      !e.isPrimary ||
                      e.button !== 0 ||
                      drag.current
                    )
                      return;
                    const handle =
                      (e.target as HTMLElement).dataset.resize || "";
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
                      positionsByDevice[target] ?? measurements[target]?.theme;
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
                      dx: 0,
                      dy: 0,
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
                    const speed = e.altKey ? 0.1 : 1;
                    gesture.dx += (100 * (e.clientX - x) * speed) / box.width;
                    gesture.dy += (100 * (e.clientY - y) * speed) / box.height;
                    gesture.x = e.clientX;
                    gesture.y = e.clientY;
                    const { dx, dy } = gesture;
                    let next: Placement;
                    if (handle) {
                      // Free placement anchors the opposite corner. Aligned frames
                      // keep their axis, so a centered frame grows on both sides.
                      const left = handle.includes("left"),
                        top = handle.includes("top");
                      const dw =
                          (left ? -dx : dx) * (aligned === "Center" ? 2 : 1),
                        dh = (top ? -dy : dy) / heightFactor;
                      const delta = Math.abs(dw) > Math.abs(dh) ? dw : dh;
                      const width = round(
                        Math.min(150, Math.max(1, start.width + delta)),
                      );
                      next = {
                        width,
                        left: aligned
                          ? offset(aligned, width)
                          : left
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
                        const snapped = snapDevice(
                          next,
                          next.width * heightFactor,
                          insets(next.width),
                          peers,
                          box,
                        );
                        next = snapped.position;
                        setGuide(snapped.guides);
                      }
                    }
                    gesture.latest = next;
                    setDraft(next);
                  }}
                  onPointerUp={(e) => {
                    if (e.pointerId === drag.current?.id) endGesture(false);
                  }}
                  onPointerCancel={(e) => {
                    if (e.pointerId === drag.current?.id) endGesture(true);
                  }}
                  onLostPointerCapture={(e) => {
                    if (e.pointerId === drag.current?.id) endGesture(true);
                  }}
                >
                  {preview}
                  {pending && !draft && (
                    <span
                      role="status"
                      className="pointer-events-none absolute top-2 right-2 rounded-full bg-popover p-1.5 shadow-sm ring-1 ring-foreground/10 motion-safe:animate-in motion-safe:fade-in motion-safe:delay-300 motion-safe:fill-mode-both"
                    >
                      <LoaderCircle
                        aria-hidden
                        className="size-4 motion-safe:animate-spin"
                      />
                      <span className="sr-only">Rendering preview…</span>
                    </span>
                  )}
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
                          className="pointer-events-auto absolute grid size-8 place-items-center touch-none pointer-coarse:size-11"
                          style={{
                            left: corner.includes("left") ? "0%" : "100%",
                            top: corner.includes("top") ? "0%" : "100%",
                            transform: "translate(-50%,-50%)",
                            cursor: ["top-left", "bottom-right"].includes(
                              corner,
                            )
                              ? "nwse-resize"
                              : "nesw-resize",
                          }}
                        >
                          <span className="pointer-events-none size-2.5 rounded-[3px] border border-indigo-500 bg-white shadow-sm" />
                        </span>
                      ))}
                    </div>
                  )}
                  {multi && draft && (
                    <DeviceDistances
                      selected={{
                        ...draft,
                        height: draft.width * heightFactor,
                      }}
                      peers={peers}
                      width={profile.width}
                      height={profile.height}
                    />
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
        <div className="flex min-h-0 min-w-0 flex-col bg-popover ring-1 ring-border">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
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
                      disabled={
                        busy || !value || !measurements[selected] || !!draft
                      }
                      className="flex h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-indigo-600 aria-pressed:text-white aria-pressed:shadow-xs"
                      onClick={() => {
                        if (!value) return;
                        if (side === "Free") {
                          const last = freeOffsets.current.get(selected);
                          if (aligned && last !== undefined)
                            apply({ ...value, left: last });
                          else focusLeft();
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
              <Framing
                templates={
                  value
                    ? framing.map((f) => ({
                        ...f,
                        src: compositionURL(
                          positionsByDevice.map((p, i) =>
                            i === selected ? presetPosition(f) : p,
                          ),
                        ),
                      }))
                    : []
                }
                ratio={ratio}
                active={mode}
                disabled={busy || !value || !measurements[selected] || !!draft}
                customFocus={() =>
                  controls.current?.querySelector<HTMLInputElement>(
                    'input[aria-label="width percentage"]',
                  ) ?? null
                }
                onChange={setFraming}
              />
            </div>
            <div
              ref={controls}
              className="grid grid-cols-2 items-center gap-2 px-6 py-4"
            >
              <div className="col-span-2 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <h3 className="text-[13px] font-medium">Position</h3>
                  <PositionHelp />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="-mr-2 h-7 text-xs pointer-coarse:h-11"
                  aria-label="Restore saved position"
                  title="Restore the position from when you opened the editor"
                  disabled={
                    busy || !!draft || samePosition(current, initial[selected])
                  }
                  onClick={() => apply(initial[selected] ?? null)}
                >
                  <RotateCcw className="size-3.5" />
                  Restore
                </Button>
              </div>
              {(["left", "top", "width"] as const).map((key) => (
                <div
                  key={key}
                  className={key === "width" ? "col-span-2" : "min-w-0"}
                >
                  <ScrubNumber
                    onReset={() => {
                      if (value && original)
                        apply(change(value, key, original[key]));
                    }}
                    name={key + " percentage"}
                    label={{ left: "X", top: "Y", width: "Width" }[key]}
                    unit="%"
                    min={key === "width" ? 1 : -100}
                    max={key === "width" ? 150 : 100}
                    step={0.1}
                    value={value?.[key]}
                    disabled={!value || busy || !measurements[selected]}
                    onPreview={(n) => value && setDraft(change(value, key, n))}
                    onCancel={() => setDraft(undefined)}
                    onCommit={(n) => value && apply(change(value, key, n))}
                  />
                </div>
              ))}
              <p className="col-span-2 text-xs leading-relaxed text-muted-foreground">
                Drag a value or click to type.{" "}
                <span className="max-md:hidden pointer-coarse:hidden">
                  Double-click a label to reset it.
                </span>
              </p>
            </div>
            {comparisonError && (
              <p
                role="status"
                className="px-6 pb-3 text-xs text-muted-foreground"
              >
                {comparisonError}
              </p>
            )}
          </div>
          {error && (
            <p
              role="alert"
              className="mx-5 mb-3 max-h-[18dvh] overflow-auto rounded-lg bg-destructive/10 p-3 text-xs leading-relaxed text-destructive [overflow-wrap:anywhere]"
            >
              {error}
            </p>
          )}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t bg-popover p-4 max-md:p-3 pointer-coarse:[&_button]:min-h-11">
            <Button
              variant="ghost"
              className="ml-auto"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button disabled={!canSave} onClick={save}>
              {multi ? "Save positions" : "Save position"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
