import { useState } from "react";
import { Status } from "@/components/common";
import { useMediaViewer } from "@/components/viewer/media-viewer";
import { asset } from "@/lib/api";
import { language } from "@/lib/format";
import { devicesFor, type ProjectModel } from "@/lib/project";
import type { Callout, Card } from "@/lib/types";
import { Section } from "./section";

/** The card's captures in this language (the reference's where one is missing), and its callouts. */
export function CardCaptures({
  model,
  card,
  locale,
  revision,
}: {
  model: ProjectModel;
  card: Card;
  locale: string;
  revision: string;
}) {
  const devices = devicesFor(card);
  return (
    <Section
      title={devices.length === 1 ? "Capture" : `Captures`}
      aside={
        devices.length > 1 ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {devices.length}
          </span>
        ) : undefined
      }
    >
      {devices.length ? (
        <div className="space-y-2">
          {devices.map((device, i) => (
            <Capture
              key={`${locale}:${device.raw}:${i}:${revision}`}
              revision={revision}
              model={model}
              locale={locale}
              raw={device.raw}
              role={device.role}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Art only: this card shows no capture.
        </p>
      )}
      {(card.callouts || []).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Callouts</p>
          <ul className="space-y-1.5">
            {card.callouts!.map((callout, i) => (
              <CalloutRow key={i} callout={callout} />
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function Capture({
  model,
  locale,
  raw,
  revision,
  role,
}: {
  model: ProjectModel;
  locale: string;
  raw: string;
  revision: string;
  role?: string;
}) {
  const openViewer = useMediaViewer();
  const [from, setFrom] = useState<string | null>(locale);
  const src = from ? asset(model.base, `../${from}/raw/${raw.split("/").map(encodeURIComponent).join("/")}?v=${encodeURIComponent(revision)}`) : null;
  const fallback = from && from !== locale;
  return (
    <figure className="flex min-w-0 items-center gap-3 rounded-lg border bg-muted/20 p-2 pr-3">
      <button
        type="button"
        aria-label={`Show capture ${raw}`}
        disabled={!src}
        onClick={(event) =>
          src &&
          openViewer(
            {
              items: [
                {
                  id: src,
                  type: "image",
                  src,
                  title: raw,
                  description: `${language(from || locale)} capture`,
                  filename: raw.split("/").at(-1),
                },
              ],
            },
            event.currentTarget,
          )
        }
        className="block aspect-[9/16] w-12 shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-muted ring-1 ring-black/10 outline-none transition-transform duration-150 hover:scale-[1.03] focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:cursor-default"
      >
        {src ? (
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            className="size-full object-cover object-top"
            onError={() =>
              setFrom(from !== model.reference ? model.reference : null)
            }
          />
        ) : (
          <span className="grid size-full place-items-center p-1 text-center text-[10px] text-muted-foreground">
            Missing
          </span>
        )}
      </button>
      <figcaption className="min-w-0 flex-1 space-y-1">
        <span className="block truncate font-mono text-xs" title={raw}>
          {raw.split("/").at(-1)}
        </span>
        <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          {src ? language(from || locale) : "No capture in any language"}
          {role && <span>· {role}</span>}
          {fallback && (
            <Status tone="warning" className="text-[10px]">
              Reference fallback
            </Status>
          )}
        </span>
      </figcaption>
    </figure>
  );
}

function CalloutRow({ callout }: { callout: Callout }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs">
      <span className="font-mono tabular-nums">
        {callout.w}×{callout.h} at {callout.x},{callout.y}
      </span>
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {callout.mag ? `×${callout.mag}` : null}
        {callout.target ? (
          <Status tone="info" className="text-[10px]">
            {callout.targetMode === "element" ? "Element" : "Anchored"}
          </Status>
        ) : (
          <Status className="text-[10px]">Box</Status>
        )}
      </span>
    </li>
  );
}
