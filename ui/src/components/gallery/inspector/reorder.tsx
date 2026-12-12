import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, ListOrdered } from "lucide-react";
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
import {
  cardsFor,
  withCopy,
  plainHeadline,
  type ProjectModel,
  type ProjectSession,
} from "@/lib/project";
import type { Galleries } from "@/lib/types";
import { previewURL } from "@/lib/media";
import { pretty } from "@/lib/format";

type Props = {
  model: ProjectModel;
  session: ProjectSession;
  kind: string;
  locale: string;
  onClose(): void;
};

export function Reorder({ model, session, kind, locale, onClose }: Props) {
  const history = useEditHistory<number[]>([]);
  const order = history.value;
  const [target, setTarget] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef<number | null>(null);
  const cards = cardsFor(model.galleries, kind);
  if (cards.length < 2 || !Array.isArray(model.galleries[kind])) return null;
  // An override is attached to its parent's index, including across multiple levels of inheritance.
  const affected = new Set([kind]);
  for (const parent of affected) {
    for (const [name, gallery] of Object.entries(model.galleries)) {
      if (!Array.isArray(gallery) && parent === gallery.inherits)
        affected.add(name);
    }
  }
  const move = (from: number, to: number) => {
    if (busy || from === to || to < 0 || to >= order.length) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    history.push(next);
  };
  const save = async () => {
    setBusy(true);
    try {
      const galleries = await request<Galleries>(
        asset(model.base, "../gallery.json"),
      );
      const saved = JSON.stringify(galleries);
      const { $schema: _, ...data } = galleries;
      if (JSON.stringify(data) !== JSON.stringify(model.galleries))
        throw new Error(
          "The gallery changed. Reopen the order dialog to review it.",
        );
      for (const name of affected) {
        const gallery = galleries[name];
        if (Array.isArray(gallery))
          galleries[name] = order.map((i) => gallery[i]);
        else gallery.cards = order.map((i) => gallery.cards[i]);
      }
      await session.saveGallery(galleries, saved);
      history.start([]);
      toast.success("Card order saved");
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          history.start(cards.map((_, i) => i));
          setError("");
        }}
      >
        <ListOrdered /> Reorder cards
      </Button>
      <Dialog
        open={order.length > 0}
        onOpenChange={(open) => !open && !busy && history.start([])}
      >
        <DialogContent
          onKeyDown={busy ? undefined : history.shortcuts}
          className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto p-3 shadow-xl sm:max-w-lg sm:p-5"
        >
          <DialogTitle className="pr-8 text-base font-semibold">
            Reorder cards
          </DialogTitle>
          <DialogDescription>
            Drag a card or use the arrows to reorder{" "}
            {Array.from(affected)
              .map((name) => pretty(name))
              .join(", ")}{" "}
            across all languages. Export again to update saved images.
          </DialogDescription>
          {model.config.readmeStrips?.some((strip) =>
            affected.has(strip.kind),
          ) && (
            <p className="text-xs">
              README strips keep their numbered positions. Review which cards
              they show after reordering.
            </p>
          )}
          <ol className="min-w-0 divide-y rounded-xl border px-1 sm:px-3">
            {order.map((index, i) => {
              const name = pretty(cards[index].feature);
              const { card } = withCopy(
                cards[index],
                kind,
                session.draft(locale).data,
                session.draft(model.reference).data,
              );
              const headline = card.title
                ? plainHeadline(card.title).trim()
                : "";
              const profile = model.profiles[kind];
              return (
                <li
                  key={index}
                  draggable={!busy}
                  data-drop={
                    target === i && drag.current !== null
                      ? drag.current < i
                        ? "after"
                        : "before"
                      : undefined
                  }
                  className="relative data-[drop=before]:before:absolute data-[drop=before]:before:inset-x-0 data-[drop=before]:before:top-0 data-[drop=before]:before:h-0.5 data-[drop=before]:before:bg-indigo-500 data-[drop=after]:after:absolute data-[drop=after]:after:inset-x-0 data-[drop=after]:after:bottom-0 data-[drop=after]:after:h-0.5 data-[drop=after]:after:bg-indigo-500 flex min-w-0 cursor-grab items-center gap-1 py-2 active:cursor-grabbing sm:gap-2"
                  onDragStart={(e) => {
                    drag.current = i;
                    e.dataTransfer.setData("text/plain", String(i));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setTarget(
                      drag.current !== null && drag.current !== i
                        ? i
                        : undefined,
                    );
                  }}
                  onDragEnd={() => {
                    setTarget(undefined);
                    drag.current = null;
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag.current !== null) move(drag.current, i);
                    setTarget(undefined);
                    drag.current = null;
                  }}
                >
                  <GripVertical className="hidden size-4 text-muted-foreground sm:block" />
                  <span className="w-6 text-center text-xs text-muted-foreground tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                    <iframe
                      title={name + " preview"}
                      aria-hidden
                      tabIndex={-1}
                      loading="lazy"
                      className="pointer-events-none rounded-sm ring-1 ring-foreground/10"
                      style={{
                        width: 56 * Math.min(1, profile.width / profile.height),
                        height:
                          56 * Math.min(1, profile.height / profile.width),
                      }}
                      src={
                        previewURL(
                          model,
                          locale,
                          kind,
                          index,
                          session.revision(locale),
                        ) + "&fit"
                      }
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {headline || name}
                    </p>
                    {headline && (
                      <p className="truncate text-xs text-muted-foreground">
                        {name}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${name} up`}
                    disabled={busy || !i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${name} down`}
                    disabled={busy || i === order.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown />
                  </Button>
                </li>
              );
            })}
          </ol>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="sticky -bottom-3 flex justify-end gap-2 bg-popover pt-2">
            <div className="mr-auto">
              <EditHistoryButtons
                label="reorder"
                history={history}
                disabled={busy}
              />
            </div>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => history.start([])}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || order.every((n, i) => n === i)}
              onClick={save}
            >
              Save order
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
