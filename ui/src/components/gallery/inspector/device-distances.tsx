import type { Card } from "@/lib/types";

type Rect = NonNullable<Card["placement"]> & { height: number };

// Use the same unrotated frame edges as snapping. Show the nearest visible gap
// on each side, only where the devices overlap on the perpendicular axis.
export function DeviceDistances({
  selected,
  peers,
  width,
  height,
}: {
  selected: Rect;
  peers: Rect[];
  width: number;
  height: number;
}) {
  return (
    <>
      {(["left", "top"] as const).flatMap((axis) => {
        const horizontal = axis === "left";
        const cross = horizontal ? "top" : "left";
        const length = horizontal ? "width" : "height";
        const depth = horizontal ? "height" : "width";
        return [-1, 1].map((direction) => {
          const edge = selected[axis] + (direction > 0 ? selected[length] : 0);
          let gap = Infinity,
            center = 0;
          for (const peer of peers) {
            const other = peer[axis] + (direction < 0 ? peer[length] : 0);
            const distance = direction * (other - edge);
            const start = Math.max(0, selected[cross], peer[cross]);
            const end = Math.min(
              100,
              selected[cross] + selected[depth],
              peer[cross] + peer[depth],
            );
            if (
              start < end &&
              distance > 0 &&
              distance < gap &&
              other >= 0 &&
              other <= 100
            ) {
              gap = distance;
              center = (start + end) / 2;
            }
          }
          if (!Number.isFinite(gap) || edge < 0 || edge > 100) return null;
          const from = (direction > 0 ? edge : edge - gap) + "%";
          const pixels = Math.round(
            (gap * (horizontal ? width : height)) / 100,
          );
          if (!pixels) return null;
          return (
            <span
              aria-hidden
              key={axis + direction}
              data-device-gap=""
              className="pointer-events-none absolute grid place-items-center bg-fuchsia-600"
              style={
                horizontal
                  ? {
                      left: from,
                      top: center + "%",
                      width: gap + "%",
                      height: 1,
                    }
                  : {
                      top: from,
                      left: center + "%",
                      height: gap + "%",
                      width: 1,
                    }
              }
            >
              <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-fuchsia-700 px-1 py-0.5 text-[10px] font-medium whitespace-nowrap text-white tabular-nums shadow-sm">
                {pixels} px
              </span>
            </span>
          );
        });
      })}
    </>
  );
}
