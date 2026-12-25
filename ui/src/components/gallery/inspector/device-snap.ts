import type { Card } from "@/lib/types";
type Placement = NonNullable<Card["placement"]>;
export type Guides = { x?: number; y?: number };

type Match = { value: number; guide: number };

// Measure snap distance in display pixels, so a small preview stays usable.
// Align matching edges and centers without pulling unlike edges together.
function nearest(value: number, candidates: Match[], extent: number) {
  let best: Match | undefined;
  let distance = Math.min(4, 500 / extent);
  for (const candidate of candidates) {
    const delta = Math.abs(candidate.value - value);
    if (delta < distance) {
      distance = delta;
      best = candidate;
    }
  }
  return best;
}

export function snapDevice(
  position: Placement,
  height: number,
  insets: Record<"left" | "right" | "top" | "bottom", number>,
  peers: (Placement & { height: number })[],
  canvas: DOMRect,
) {
  const { width, left, top } = position;
  const xs: Match[] = [
    { value: insets.left, guide: insets.left },
    { value: (100 - width) / 2, guide: 50 },
    { value: 100 - insets.right - width, guide: 100 - insets.right },
  ];
  const ys: Match[] = [
    { value: insets.top, guide: insets.top },
    { value: (100 - height) / 2, guide: 50 },
    { value: 100 - insets.bottom - height, guide: 100 - insets.bottom },
  ];
  for (const other of peers) {
    for (const fraction of [0, 0.5, 1]) {
      const x = other.left + fraction * other.width,
        y = other.top + fraction * other.height;
      if (x >= 0 && x <= 100)
        xs.push({ value: x - fraction * width, guide: x });
      if (y >= 0 && y <= 100)
        ys.push({ value: y - fraction * height, guide: y });
    }
  }
  const x = nearest(left, xs, canvas.width),
    y = nearest(top, ys, canvas.height);
  return {
    position: {
      left: Math.round((x?.value ?? left) * 10) / 10,
      top: Math.round((y?.value ?? top) * 10) / 10,
      width,
    },
    guides: { x: x?.guide, y: y?.guide },
  };
}
