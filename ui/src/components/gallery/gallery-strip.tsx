import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Crop, Maximize2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Status } from "@/components/common";
import { useMediaViewer } from "@/components/viewer/media-viewer";
import { language, position, pretty } from "@/lib/format";
import { artworkMedia } from "@/lib/media";
import { devicesFor, type ProjectModel } from "@/lib/project";
import type { Source } from "@/lib/route";
import type { Card as GalleryCard } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CardFrame, type FrameState } from "./card-frame";

/** What the strip's cards report, by language, gallery, card and preview source. */
export type FrameStates = ReadonlyMap<string, FrameState>;
export const frameKey = (locale: string, kind: string, index: number, source: Source) =>
  `${locale}|${kind}|${index}|${source}`;

interface StripProps {
  model: ProjectModel;
  locale: string;
  kind: string;
  cards: GalleryCard[];
  height: number;
  source: Source;
  joined: boolean;
  revision: string;
  cardRevision(card: GalleryCard): string;
  exportRevision: number;
  selected: number | null;
  onSelect(index: number): void;
  onPicker(kind: string, index: number): void;
  onState(key: string, state: FrameState): void;
  states: FrameStates;
}

const smooth = (): ScrollBehavior =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";

/** A gallery's cards side by side, as the store carousel shows them. Clicking a card inspects it. */
export function GalleryStrip(props: StripProps) {
  const { model, locale, kind, cards, height, source, joined, selected } =
    props;
  const scroll = useRef<HTMLDivElement>(null),
    [range, setRange] = useState(""),
    [edges, setEdges] = useState<[boolean, boolean]>([true, true]);
  const viewport = () =>
    scroll.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    ) || null;
  const update = useCallback(() => {
    const node = viewport();
    if (!node?.clientWidth) return;
    setEdges([
      node.scrollLeft < 2,
      node.scrollLeft >= node.scrollWidth - node.clientWidth - 2,
    ]);
    const bound = node.getBoundingClientRect(),
      visible = [...node.querySelectorAll(".screenshot-card")]
        .map((el, i) => {
          const b = el.getBoundingClientRect();
          return b.right > bound.left + 20 && b.left < bound.right - 20
            ? i + 1
            : 0;
        })
        .filter(Boolean);
    setRange(
      visible.length
        ? `${visible[0]}${visible.at(-1) !== visible[0] ? `–${visible.at(-1)}` : ""} / ${cards.length}`
        : `0 / ${cards.length}`,
    );
  }, [cards.length]);
  useEffect(() => {
    const node = viewport(),
      observer = new ResizeObserver(update);
    if (node) observer.observe(node);
    return () => observer.disconnect();
  }, [height, joined, update]);
  // Keep the inspected card in view.
  useEffect(() => {
    if (selected === null) return;
    // Scroll the strip only, never the page.
    const strip = viewport(),
      node = strip?.querySelectorAll<HTMLElement>(".screenshot-card")[selected];
    if (!strip || !node) return;
    const bounds = strip.getBoundingClientRect(),
      box = node.getBoundingClientRect();
    if (box.left < bounds.left)
      strip.scrollBy({ left: box.left - bounds.left - 20, behavior: smooth() });
    else if (box.right > bounds.right)
      strip.scrollBy({
        left: box.right - bounds.right + 20,
        behavior: smooth(),
      });
  }, [selected, height, joined]);
  const move = (direction: number) => {
    const node = viewport();
    node?.scrollBy({
      left: direction * node.clientWidth * 0.85,
      behavior: smooth(),
    });
  };
  const label = model.profiles[kind].label || pretty(kind);
  return (
    <div
      className="canvas-surface group/strip relative overflow-hidden rounded-xl border bg-muted/40"
      data-joined={joined}
      data-preview-source={source}
    >
      <ScrollArea
        orientation="horizontal"
        ref={scroll}
        className="gallery-scroll w-full"
        onScrollCapture={update}
        role="region"
        aria-label={`${label} screenshot cards`}
        aria-description={`${model.profiles[kind].width} × ${model.profiles[kind].height} · ${language(locale)}${range ? ` · showing ${range}` : ""}`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            move(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div
          className={cn(
            "flex w-max items-start px-5 pt-5 pb-3",
            joined ? "gap-0" : "gap-5",
          )}
        >
          {cards.map((card, index) => (
            <PreviewCard key={index} {...props} card={card} index={index} />
          ))}
        </div>
      </ScrollArea>
      <StripArrow
        side="left"
        label="Previous screenshot cards"
        hidden={edges[0]}
        onClick={() => move(-1)}
      />
      <StripArrow
        side="right"
        label="Next screenshot cards"
        hidden={edges[1]}
        onClick={() => move(1)}
      />
    </div>
  );
}

/** A round arrow on the strip's edge, shown while there is more to scroll that way. */
function StripArrow({
  side,
  label,
  hidden,
  onClick,
}: {
  side: "left" | "right";
  label: string;
  hidden: boolean;
  onClick(): void;
}) {
  const Icon = side === "left" ? ArrowLeft : ArrowRight;
  return (
    <button
      type="button"
      aria-label={label}
      disabled={hidden}
      aria-hidden={hidden}
      onClick={onClick}
      className={cn(
        "absolute top-[calc(50%-1.5rem)] z-20 grid size-9 -translate-y-1/2 place-items-center rounded-full border bg-background/90 text-foreground shadow-md backdrop-blur transition-[opacity,scale] duration-150 ease-out outline-none hover:bg-background active:scale-95 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        side === "left" ? "left-3" : "right-3",
        hidden
          ? "pointer-events-none scale-90 opacity-0"
          : "opacity-0 group-hover/strip:opacity-100 group-focus-within/strip:opacity-100 [@media(hover:none)]:opacity-100",
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}

const PreviewCard = memo(function PreviewCard({
  model,
  locale,
  kind,
  cards,
  card,
  index,
  height,
  source,
  revision,
  cardRevision,
  exportRevision,
  joined,
  selected,
  onSelect,
  onPicker,
  onState,
  states,
}: StripProps & { card: GalleryCard; index: number }) {
  const openViewer = useMediaViewer();
  const key = frameKey(locale, kind, index, source),
    state = states.get(key),
    width = (height * model.profiles[kind].width) / model.profiles[kind].height,
    name = pretty(card.feature),
    active = selected === index;
  const view = (event: React.MouseEvent) =>
    openViewer(
      {
        items: artworkMedia(model, locale, kind, cards, { source, revision, exportRevision }),
        index,
        title: `${model.config.app || "Screenshots"} · ${model.profiles[kind].label || pretty(kind)}`,
      },
      event.currentTarget,
    );
  const report = state?.status === "ready" ? state.report : null;
  const problems = report
    ? [
        report.missingCopy?.length ? (
          <Status key="copy" tone="warning">
            Copy needed
          </Status>
        ) : null,
        report.fallbackCaptures?.length ? (
          <Status key="capture" tone="warning">
            {model.reference} capture
          </Status>
        ) : null,
        report.fixedCallouts?.length ? (
          <Status key="callout" tone="warning">
            Check callout
          </Status>
        ) : null,
        report.fit === 0 ? (
          <Status key="fit" tone="danger">
            Copy too long
          </Status>
        ) : null,
      ].filter(Boolean)
    : [];
  const status =
    source === "exported" ? (
      state?.status === "missing" ? (
        <Status tone="warning">Not exported</Status>
      ) : null
    ) : state?.status === "failed" ? (
      <Status tone="danger">Render failed</Status>
    ) : !report ? (
      <span className="sr-only">Rendering…</span>
    ) : (
      <>
        {problems}
        {report.fit > 0 && report.fit < 1 && (
          <span className="text-muted-foreground">
            Text scaled to {Math.round(report.fit * 100)}%
          </span>
        )}
      </>
    );
  return (
    <div
      className="screenshot-card group/card relative shrink-0"
      style={{ width }}
      data-selected={active || undefined}
    >
      <button
        type="button"
        aria-label={`Inspect ${name}`}
        aria-pressed={active}
        onClick={() => onSelect(index)}
        className={cn(
          "frame relative block cursor-pointer outline-2 outline-offset-[3px] outline-transparent transition-[outline-color,box-shadow] duration-150",
          joined
            ? "rounded-none"
            : "rounded-lg shadow-[0_1px_2px_rgb(0_0_0/0.06),0_4px_14px_-4px_rgb(0_0_0/0.12)]",
          active
            ? cn("z-10 outline-indigo-500 dark:outline-indigo-400", joined && "-outline-offset-2")
            : "hover:outline-indigo-500/40 focus-visible:outline-indigo-500",
        )}
      >
        <CardFrame
          {...{
            model,
            locale,
            kind,
            card,
            index,
            height,
            source,
            revision: cardRevision(card),
            exportRevision,
          }}
          className={joined ? "rounded-none" : "rounded-lg ring-1 ring-foreground/10"}
          onState={(next) => onState(key, next)}
        />
      </button>
      <div className="pointer-events-none absolute top-2 right-2 z-20 flex gap-0.5 rounded-lg bg-popover/95 p-0.5 opacity-0 shadow-sm ring-1 ring-foreground/10 backdrop-blur motion-safe:transition-opacity motion-safe:duration-150 group-data-selected/card:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100 [@media(hover:none)]:opacity-100">
        {devicesFor(card).length > 0 && (
          <CardAction label="Pick callout" onClick={() => onPicker(kind, index)}>
            <Crop />
          </CardAction>
        )}
        <CardAction
          label={`Open ${name} in image viewer`}
          onClick={view}
          disabled={source === "exported" && state?.status === "missing"}
        >
          <Maximize2 />
        </CardAction>
      </div>
      <div className={cn("flex min-h-12 flex-col gap-1 pt-2.5", joined ? "px-2" : "px-0.5")}>
        <div className="flex min-w-0 items-baseline gap-2 text-[13px]">
          <span className="text-xs text-muted-foreground tabular-nums">
            {position(index)}
          </span>
          <span
            className={cn(
              "truncate",
              active ? "font-medium text-indigo-700 dark:text-indigo-300" : "font-medium text-foreground/85",
            )}
          >
            {name}
          </span>
        </div>
        <div className="flex min-h-5 flex-wrap items-center gap-1 text-xs">
          {status}
        </div>
      </div>
    </div>
  );
});

/** A small action floating over a card's corner. */
function CardAction({
  label,
  children,
  ...props
}: React.ComponentProps<"button"> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="pointer-events-auto grid size-8 pointer-coarse:size-11 place-items-center rounded-md text-foreground outline-none transition-colors hover:bg-indigo-500/10 hover:text-indigo-700 dark:hover:text-indigo-300 focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5"
            {...props}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
