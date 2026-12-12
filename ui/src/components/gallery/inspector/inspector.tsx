import type { MouseEvent } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  Maximize2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton, Kbd } from "@/components/common";
import { reportNotes } from "@/lib/report";
import { position, pretty } from "@/lib/format";
import {
  cardsFor,
  devicesFor,
  type ProjectModel,
  type ProjectSession,
} from "@/lib/project";
import type { ReviewIssue } from "@/lib/types";
import type { FrameState } from "../card-frame";
import { CardCaptures } from "./card-captures";
import { CardChecks } from "./card-checks";
import { Composition } from "./composition";
import { CardLayout } from "./card-layout";
import { CardWords } from "./card-words";

interface InspectorProps {
  session: ProjectSession;
  model: ProjectModel;
  kind: string;
  index: number;
  locale: string;
  state: FrameState | undefined;
  issues: ReviewIssue[];
  onClose(): void;
  onMove(direction: number): void;
  onPicker(): void;
  wide: boolean;
  onPositionChange(wide:boolean|null):void;
  onView(event: MouseEvent): void;
}

/** Everything about one card: its words in this language (editable), what the render and export noticed, its captures, callouts and gallery.json entry. */
export function Inspector({
  session,
  model,
  kind,
  index,
  locale,
  state,
  issues,
  onClose,
  onMove,
  onPicker, wide, onPositionChange,
  onView,
}: InspectorProps) {
  const cards = cardsFor(model.galleries, kind),
    card = cards[index],
    profile = model.profiles[kind];
  const report = state?.status === "ready" ? state.report : null,
    attention =
      state?.status === "failed" ||
      state?.status === "missing" ||
      issues.length > 0 ||
      reportNotes(report, model.reference).length > 0,
    clean = state?.status === "ready" && !attention;
  return (
    <div
      className="inspector flex min-h-0 flex-col"
      data-card={index}
      aria-label={`${pretty(card.feature)} card`}
      role="region"
    >
      <header className="flex items-center gap-2 border-b py-3 pr-3 pl-5">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] leading-tight font-semibold">
            {pretty(card.feature)}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
            <span>
              {profile.label || pretty(kind)} · {position(index)} of{" "}
              {cards.length}
            </span>
            {clean && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <span aria-hidden>·</span>
                <Check className="size-3" />
                No issues
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          {/* A title, not a tooltip: focus comes back here when the viewer closes, and Esc must still close the inspector. */}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open in viewer"
            title="Open in viewer"
            disabled={state?.status === "missing"}
            onClick={onView}
          >
            <Maximize2 />
          </Button>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          <IconButton
            label="Previous card"
            onClick={() => onMove(-1)}
            disabled={index === 0}
          >
            <ChevronLeft />
          </IconButton>
          <IconButton
            label="Next card"
            onClick={() => onMove(1)}
            disabled={index === cards.length - 1}
          >
            <ChevronRight />
          </IconButton>
          <IconButton label="Close inspector" onClick={onClose}>
            <X />
          </IconButton>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {attention && (
          <CardChecks
            state={state}
            issues={issues}
            reference={model.reference}
          />
        )}
        {devicesFor(card).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
            {devicesFor(card).some(device => (device.frame ?? profile.frame) !== "none") && (
              <Composition key={JSON.stringify([model.base, kind, index, locale, card])} {...{model, session, kind, index, locale, card,wide,onPositionChange}} />
            )}
            <Button variant="outline" size="sm" onClick={onPicker}>
              <Crop /> {card.callouts?.length ? "Edit callout" : "Pick callout"}
            </Button>
          </div>
        )}
        <CardWords
          session={session}
          model={model}
          kind={kind}
          card={card}
          locale={locale}
        />
        <CardCaptures model={model} card={card} locale={locale} revision={session.revision(locale)} />
        <CardLayout model={model} kind={kind} card={card} index={index} />
      </div>
      <footer className="hidden items-center gap-3 border-t bg-muted/30 px-5 py-2 text-[11px] text-muted-foreground sm:flex">
        <span className="flex items-center gap-1">
          <Kbd>←</Kbd>
          <Kbd>→</Kbd>
          move
        </span>
        <span className="flex items-center gap-1">
          <Kbd>Esc</Kbd>
          close
        </span>
      </footer>
    </div>
  );
}
