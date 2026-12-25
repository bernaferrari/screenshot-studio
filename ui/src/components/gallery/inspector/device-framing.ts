import type { Bounds } from "../../../../../src/core/layout";
import type { Profile } from "@/lib/types";

export type Alignment = "Left" | "Center" | "Right";
export const round = (value: number) => Math.round(value * 10) / 10;

/** Account for the frame's rotation and perspective around its center. The
 * projected corners may extend outside its layout box by different amounts. */
function projectedEdges(matrix: DOMMatrixReadOnly, w: number, h: number) {
  let left = 0,
    right = 0,
    top = 0,
    bottom = 0;
  for (const x of [-w / 2, w / 2]) {
    for (const y of [-h / 2, h / 2]) {
      const point = matrix.transformPoint({ x, y });
      if (point.w <= 0) return null;
      const px = point.x / point.w,
        py = point.y / point.w;
      left = Math.max(left, -px - w / 2);
      right = Math.max(right, px - w / 2);
      top = Math.max(top, -py - h / 2);
      bottom = Math.max(bottom, py - h / 2);
    }
  }
  return { left, right, top, bottom };
}

/** Reserve the side of a portrait layout occupied by the headline. A narrow
 * text column beside a landscape device doesn't reserve the full row. */
export function headlineSpace(doc: Document | null) {
  const card = doc?.querySelector("main.campaign")?.getBoundingClientRect();
  const header = doc?.querySelector("header")?.getBoundingClientRect();
  if (!card?.height || !header?.height || header.width < card.width / 2)
    return undefined;
  const top = (100 * (header.top - card.top)) / card.height;
  const bottom = (100 * (header.bottom - card.top)) / card.height;
  return top > 50
    ? { below: true, space: Math.ceil(100 - top) + 2 }
    : { below: false, space: Math.ceil(bottom) + 2 };
}

export function deviceFraming(
  { width: W, height: H }: Profile,
  aspect: number,
  transform: string,
  bounds: Bounds | null,
  headline?: ReturnType<typeof headlineSpace>,
) {
  const matrix = transform !== "none" ? new DOMMatrixReadOnly(transform) : null;
  const margin = bounds?.margin ?? 0;
  const insetX = Math.max(5, bounds?.sides ? 0 : Math.ceil((100 * margin) / W));
  const insetY = Math.max(5, bounds?.top ? 0 : Math.ceil((100 * margin) / H));
  function insets(width: number) {
    const w = (width * W) / 100;
    const edges = matrix && projectedEdges(matrix, w, w * aspect);
    return {
      projectable: !matrix || !!edges,
      left: insetX + (edges ? (100 * edges.left) / W : 0),
      right: insetX + (edges ? (100 * edges.right) / W : 0),
      top: insetY + (edges ? (100 * edges.top) / H : 0),
      bottom: 5 + (edges ? (100 * edges.bottom) / H : 0),
    };
  }
  function offset(side: Alignment, width: number) {
    if (side === "Center") return round((100 - width) / 2);
    const edges = insets(width);
    return round(side === "Left" ? edges.left : 100 - edges.right - width);
  }
  // Fit and zoom face away from the copy. A hanging device may crop at
  // the top only when the layout permits it.
  const hanging = headline?.below;
  const visible =
    bounds && ((aspect < 1 && !bounds.cut) || (hanging && !bounds.top))
      ? 1
      : Math.max(0.5, bounds?.visible ?? 0.6);
  function preset(limit: number, space: number, fraction: number, end: number) {
    const start = Math.max(space, headline?.space ?? 0);
    // Perspective varies with width. Find the largest whole percentage
    // that fits at all three alignments, including the projected corners.
    let low = 0,
      high = Math.floor(limit),
      top = 0;
    while (low < high) {
      const width = Math.ceil((low + high) / 2);
      const pad = insets(width);
      const above = pad.top - insetY,
        below = pad.bottom - 5;
      const height = (width * W * aspect) / H + above + below;
      const edge = Math.max(start, hanging ? 5 : insetY);
      const fits =
        pad.projectable &&
        width + 2 * Math.max(pad.left, pad.right) <= 98 &&
        edge + height * fraction <=
          (hanging && !bounds?.top ? Math.min(end, 100 - insetY) : end);
      if (fits) {
        low = width;
        top = round((hanging ? 100 - edge - height : edge) + above);
      } else high = width - 1;
    }
    return { width: low, top };
  }
  const zoom = preset(88, 30, visible, 98);
  const fit = preset(Math.min(54, zoom.width * 0.64), 35, 1, 90);
  const framing = [
    { name: "Fit device", ...fit },
    { name: "Zoom in", ...zoom },
  ] as const;
  return { insets, offset, framing: framing.filter((f) => f.width >= 1) };
}
