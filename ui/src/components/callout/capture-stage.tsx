import {
  useEffect,
  useRef,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  boxBetween,
  boxStyle,
  capturePoint,
  nodeAt,
  nodeBox,
  type Pick,
  type PickEvent,
} from "@/lib/callout";
import type { UiNode } from "@/lib/types";
import type { Size } from "@/lib/viewer";

/** The reference capture: drag to draw a box, or hover and click an element. */
export function CaptureStage({
  url,
  imageRef,
  size,
  nodes,
  containers,
  pick,
  busy,
  dispatch,
}: {
  url: string;
  imageRef(image: HTMLImageElement | null): void;
  size: Size | null;
  nodes: UiNode[];
  containers: boolean;
  pick: Pick;
  busy: boolean;
  dispatch: Dispatch<PickEvent>;
}) {
  const gesture = useRef<{ id: number; start: [number, number] } | null>(null);
  const { hovered, selected, mode } = pick;
  const box = pick.preview ?? pick.box;
  const point = (e: ReactPointerEvent, size: Size) =>
    capturePoint(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
      size,
    );
  function cancel() {
    if (!gesture.current) return;
    gesture.current = null;
    dispatch({ type: "preview", box: null });
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (!gesture.current || e.key !== "Escape") return;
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
  }, [dispatch]);
  return (
    <div
      className={`capture-stage relative inline-block max-w-full touch-none ${mode === "box" ? "cursor-crosshair" : "cursor-pointer"}`}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary || gesture.current || !size || busy)
          return;
        e.preventDefault();
        gesture.current = { id: e.pointerId, start: point(e, size) };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!size || !e.isPrimary || busy) return;
        const [x, y] = point(e, size);
        if (mode === "element")
          dispatch({
            type: "hover",
            node: nodeAt(nodes, x, y, containers) || null,
          });
        else if (gesture.current?.id === e.pointerId)
          dispatch({
            type: "preview",
            box: boxBetween(gesture.current.start, [x, y]),
          });
      }}
      onPointerUp={(e) => {
        if (gesture.current?.id !== e.pointerId) return;
        if (!size || busy) return cancel();
        const { start } = gesture.current;
        gesture.current = null;
        if (mode === "element") {
          const node = nodeAt(nodes, ...point(e, size), containers);
          if (node) dispatch({ type: "select", node });
        } else {
          const box = boxBetween(start, point(e, size));
          dispatch(
            box.w && box.h
              ? { type: "box", box }
              : { type: "preview", box: null },
          );
        }
      }}
      onPointerCancel={(e) => {
        if (e.pointerId === gesture.current?.id) cancel();
      }}
      onLostPointerCapture={(e) => {
        if (e.pointerId === gesture.current?.id) cancel();
      }}
      onPointerLeave={() => dispatch({ type: "hover", node: null })}
    >
      <img
        ref={imageRef}
        src={url}
        alt="Reference capture"
        draggable={false}
        className="block h-auto max-h-[100cqh] w-auto max-w-full rounded-md shadow-sm ring-1 ring-foreground/10"
      />
      {box && size && (
        <div
          data-testid="callout-preview"
          className="pointer-events-none absolute bg-indigo-500/10 shadow-lg ring-2 ring-indigo-500"
          style={{
            ...boxStyle(box, size),
            ...(box.w > 0 &&
              box.h > 0 &&
              !gesture.current && {
                backgroundImage: `url(${JSON.stringify(url)})`,
                backgroundSize: `${(100 * size.width) / box.w}% ${(100 * size.height) / box.h}%`,
                backgroundPosition: `${(100 * box.x) / Math.max(1, size.width - box.w)}% ${(100 * box.y) / Math.max(1, size.height - box.h)}%`,
                backgroundRepeat: "no-repeat",
                borderRadius: `${(100 * Number(pick.radius)) / box.w}% / ${(100 * Number(pick.radius)) / box.h}%`,
                transform: `scale(${Math.max(1, Math.min(3, Number(pick.mag)))})`,
              }),
          }}
        />
      )}
      {hovered &&
        mode === "element" &&
        size &&
        hovered.path !== selected?.path && (
          <div
            className="pointer-events-none absolute border border-dashed border-sky-600 bg-sky-500/10"
            style={boxStyle(nodeBox(hovered), size)}
          />
        )}
    </div>
  );
}
