import { useEffect, useReducer, useState } from "react";
import { EditorSize, fullScreenStyle } from "@/components/ui/editor-size";
import { MousePointer2, Scan, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Choice, ErrorNotice, StatusDot } from "@/components/common";
import { asset, errorMessage, request } from "@/lib/api";
import {
  pickedCallout,
  pickReducer,
  placeCallout,
  savedCallout,
  savedNode,
  startPick,
  calloutError,
} from "@/lib/callout";
import { copyText, pretty } from "@/lib/format";
import {
  cardsFor,
  devicesFor,
  encodeAssetPath,
  nodesFile,
  type ProjectModel,
  type ProjectSession,
} from "@/lib/project";
import type { Card, Galleries } from "@/lib/types";
import { CalloutSettings } from "./callout-settings";
import { CaptureStage } from "./capture-stage";
import { ElementList } from "./element-list";
import { PickerActions } from "./picker-actions";
import { useReferenceCapture } from "./use-reference-capture";

export interface PickerSelection {
  card: Card;
  kind: string;
  index: number;
}

/** Pick a card's callout on its reference capture: an element from the layout map, or a box drawn by hand. */
export function CalloutPicker({
  selection,
  onClose,
  session,
  model,
}: {
  selection: PickerSelection | null;
  onClose(): void;
  session: ProjectSession;
  model: ProjectModel;
}) {
  if (!selection) return null;
  return (
    <Picker
      key={`${selection.kind}-${selection.index}`}
      {...{ selection, onClose, session, model }}
    />
  );
}

function Picker({
  selection,
  onClose,
  session,
  model,
}: {
  selection: PickerSelection;
  onClose(): void;
  session: ProjectSession;
  model: ProjectModel;
}) {
  const [expanded, setExpanded] = useState(false);
  const { card, kind, index } = selection,
    devices = devicesFor(card),
    [device, setDevice] = useState(card.callouts?.[0]?.device || 0),
    saved = savedCallout(card, device),
    [pick, dispatch] = useReducer(pickReducer, saved, startPick),
    [query, setQuery] = useState(""),
    [containers, setContainers] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [image, setImage] = useState<HTMLImageElement | null>(null);
  const raw = saved.raw || devices[device]?.raw,
    reference = `../${model.reference}/raw/`,
    url = asset(model.base, reference + encodeAssetPath(raw)),
    capture = useReferenceCapture(
      image,
      url,
      asset(model.base, reference + encodeAssetPath(nodesFile(raw))),
    ),
    { size, nodes } = capture;

  // The stage remounts for each device, including devices that share a capture.
  useEffect(() => {
    if (!nodes.length || pick.drawn) return;
    // Anchored boxes keep their offsets until the user explicitly selects an element.
    if (saved.targetMode === "box" || (saved.target && !saved.targetMode))
      return;
    const node =
      saved.targetMode === "element" ? savedNode(saved, nodes) : undefined;
    dispatch(node ? { type: "select", node } : { type: "elements" });
  }, [nodes]);

  const value = pickedCallout(pick, saved, nodes, device),
    problem =
      value && size && !capture.loading && !capture.error
        ? calloutError(value, size, pick.selected)
        : "",
    valid =
      !!value &&
      !!size &&
      !capture.loading &&
      !capture.error &&
      !busy &&
      !pick.preview &&
      !problem;
  const chooseDevice = (next: number) => {
    if (device === next) return;
    setDevice(next);
    setQuery("");
    setError("");
    dispatch({ type: "reset", saved: savedCallout(card, next) });
  };
  const write = async (clear: boolean) => {
    if (busy || (!clear && !valid)) return;
    setBusy(true);
    setError("");
    try {
      // Merge changes to other devices and cards, while rejecting a stale target.
      const gallery = await request<Galleries>(
        asset(model.base, "../gallery.json"),
      );
      const cards = gallery[kind] ? cardsFor(gallery, kind) : [];
      const current = cards[index];
      const matchesTarget = (candidate: Card) =>
        candidate.feature === card.feature &&
        devicesFor(candidate)[device]?.raw === devices[device]?.raw;
      const ambiguous =
        cards.filter(matchesTarget).length > 1 &&
        JSON.stringify(current) !== JSON.stringify(card);
      const calloutsMatch =
        current &&
        (clear
          ? JSON.stringify(current.callouts || []) ===
            JSON.stringify(card.callouts || [])
          : JSON.stringify(savedCallout(current, device)) ===
            JSON.stringify(saved));
      if (!current || !matchesTarget(current) || ambiguous || !calloutsMatch) {
        throw new Error(
          "This card or callout changed. Close the picker and reopen it to edit the current card.",
        );
      }
      const savedGallery = JSON.stringify(gallery);
      placeCallout(
        gallery,
        kind,
        index,
        clear ? null : value,
        device,
        current.callouts,
      );
      await session.saveGallery(gallery, savedGallery);
      toast.success(clear ? "Callouts removed" : "Callout saved");
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (open || busy) return;
        if (expanded && details.reason === "escape-key") setExpanded(false);
        else onClose();
      }}
    >
      <DialogContent
        style={expanded ? fullScreenStyle : undefined}
        showCloseButton={false}
        className="h-[min(94dvh,780px)] max-md:h-[94dvh] grid-rows-[minmax(0,1fr)] overflow-clip rounded-2xl p-0 shadow-2xl sm:max-w-[min(960px,94vw)]"
        overlayClassName="bg-black/25"
      >
        <div
          className={`callout-editor grid min-h-0 min-w-0 ${expanded ? "[--editor-stage:48%]" : ""}`}
        >
          <div
            className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] gap-2 overflow-hidden bg-muted/70 p-3 md:pb-6"
            style={{
              backgroundImage:
                "radial-gradient(circle, color-mix(in srgb, currentColor 9%, transparent) 0.8px, transparent 1px)",
              backgroundSize: "14px 14px",
            }}
          >
            <div className="relative z-10 flex items-center justify-between gap-2">
              <EditorSize expanded={expanded} onChange={setExpanded} />
              <p className="text-center text-xs text-muted-foreground">
                {pick.mode === "element"
                  ? "Select an element to magnify"
                  : "Drag over the area to magnify"}
              </p>
              <DialogClose
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="pointer-coarse:size-11"
                    aria-label="Close"
                  />
                }
              >
                <X />
              </DialogClose>
            </div>
            <div className="grid min-h-0 min-w-0 place-items-center [container-type:size]">
              <CaptureStage
                key={device}
                url={url}
                imageRef={setImage}
                size={size}
                nodes={nodes}
                containers={containers}
                pick={pick}
                busy={busy}
                dispatch={dispatch}
              />
            </div>
          </div>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void write(false);
            }}
            className="flex min-h-0 min-w-0 flex-col overflow-y-auto bg-popover ring-1 ring-border"
          >
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-5">
              <DialogHeader>
                <DialogTitle className="text-lg font-semibold tracking-tight">
                  Pick a callout
                </DialogTitle>
                <DialogDescription>
                  {pretty(card.feature)} · {model.reference} reference image
                </DialogDescription>
              </DialogHeader>
              {devices.length > 1 && (
                <Choice
                  label="Device"
                  value={String(device)}
                  onChange={(v) => chooseDevice(Number(v))}
                  items={devices.map((d, i) => ({
                    value: String(i),
                    label: d.role ? pretty(d.role) : `Device ${i + 1}`,
                  }))}
                  className="w-full pointer-coarse:min-h-11"
                />
              )}
              <Tabs
                value={pick.mode}
                onValueChange={(v) =>
                  dispatch({ type: v === "box" ? "draw" : "elements" })
                }
              >
                <TabsList className="w-full pointer-coarse:h-[51px]">
                  <TabsTrigger
                    value="element"
                    disabled={!nodes.length}
                    className="flex-1 transition-colors"
                  >
                    <MousePointer2 />
                    Element
                  </TabsTrigger>
                  <TabsTrigger value="box" className="flex-1 transition-colors">
                    <Scan />
                    Draw box
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <p
                className="text-xs leading-relaxed text-muted-foreground"
                role="status"
              >
                {!nodes.length
                  ? capture.message
                  : pick.mode === "element"
                    ? pick.selected
                      ? "Other languages follow the selected element."
                      : "Pick an element to follow it in every language."
                    : pick.selected || value?.target
                      ? "Drawing a new box removes the element anchor."
                      : "Check the box in other languages after saving."}
              </p>
              {pick.mode === "element" && (
                <ElementList
                  nodes={nodes}
                  selected={pick.selected}
                  query={query}
                  onQuery={setQuery}
                  containers={containers}
                  onContainers={setContainers}
                  pinnedById={!!value?.targetId}
                  dispatch={dispatch}
                />
              )}
              <StatusDot
                tone={problem ? "warning" : value ? "success" : "muted"}
              >
                {value
                  ? `${value.w} × ${value.h} px selected`
                  : "Select an element or draw a box"}
              </StatusDot>
              <CalloutSettings
                saved={saved}
                pick={pick}
                value={problem ? null : value}
                dispatch={dispatch}
                onCopy={() =>
                  copyText(JSON.stringify(value))
                    .then(() => toast.success("Callout JSON copied"))
                    .catch(() =>
                      setError(
                        "Select and copy the JSON under Precise selection.",
                      ),
                    )
                }
              />
            </div>
            {problem && (
              <p
                role="alert"
                className="px-5 pb-3 text-xs leading-relaxed text-destructive"
              >
                {problem}
              </p>
            )}
            {(error || capture.error) && (
              <ErrorNotice message={error || capture.error} />
            )}
            <PickerActions
              valid={valid}
              busy={busy}
              count={card.callouts?.length || 0}
              onCancel={onClose}
              onRemove={() => void write(true)}
            />
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
