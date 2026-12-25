import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Card, Profile } from "@/lib/types";
import { headlineSpace } from "./device-framing";
import { measurePreview } from "./device-preview";

type Placement = NonNullable<Card["placement"]>;
type Measurement = ReturnType<typeof measurePreview> & {
  theme?: Placement;
  presetRatio: number;
};

type Rendered = {
  src: string;
  error: string;
  positions: (Placement | null)[];
  measurements: Measurement[];
  headline?: ReturnType<typeof headlineSpace>;
};

/** Keep one interactive preview while its replacement renders. Only the
 * current URL's report can enable Save, including during quick undo/redo. */
export function useCompositionPreview(
  src: string,
  profile: Profile,
  positions: (Placement | null)[],
  selected: number,
  draft?: Placement,
) {
  const [rendered, setRendered] = useState<Rendered>();
  const incoming = useRef<HTMLIFrameElement>(null);
  const previous = useRef<HTMLIFrameElement>(null);
  const pending = rendered?.src !== src;
  const frame = pending && rendered ? previous : incoming;
  useEffect(() => {
    if (!pending) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const doc = incoming.current?.contentDocument;
      const { report, renderError } = doc?.documentElement?.dataset ?? {};
      if (!report && !renderError && Date.now() - started < 180_000) return;
      window.clearInterval(timer);
      const nodes = positions.map((_, i) =>
        doc?.querySelector<HTMLElement>(`[data-device-index="${i}"]`),
      );
      const measurements = nodes.every((node): node is HTMLElement => !!node)
        ? nodes.map((node, i) => {
            const m = measurePreview(node, profile);
            const old = rendered?.measurements[i];
            return {
              ...m,
              theme: positions[i] ? old?.theme : m.box,
              // Pixel rounding at different zoom levels must not change a preset.
              presetRatio: old?.presetRatio ?? m.ratio,
            };
          })
        : [];
      let error = renderError?.replace(/^Uncaught Error: /, "") ?? "";
      if (!error && (!report || !measurements.length))
        error =
          "The card could not render. Check the theme and captures, then reopen the editor.";
      else if (!error && report && !JSON.parse(report).fit)
        error = "Leave more room for the headline or undo the last change.";
      setRendered({
        src,
        positions,
        error,
        measurements,
        headline: headlineSpace(doc ?? null),
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [src, positions, profile, pending, rendered]);

  useLayoutEffect(() => {
    rendered?.measurements.forEach((m, i) => {
      if (i === selected && draft) m.preview(draft);
      else if (positions[i] !== rendered.positions[i])
        m.preview(positions[i] ?? m.theme);
      else m.preview();
    });
  }, [rendered, positions, selected, draft]);

  const sources = pending && rendered ? [rendered.src, src] : [src];
  return {
    frame,
    measurements: rendered?.measurements ?? [],
    headline: rendered?.headline,
    error: pending ? "" : rendered.error,
    pending,
    preview: sources.map((source) => (
      <iframe
        key={source}
        ref={source === src ? incoming : previous}
        title={source === src ? "New composition" : "Previous composition"}
        aria-hidden={source !== src}
        tabIndex={-1}
        className="pointer-events-none absolute inset-0 size-full"
        style={{
          visibility:
            rendered && source !== rendered.src ? "hidden" : "visible",
        }}
        src={source + "&fit"}
      />
    )),
  };
}
