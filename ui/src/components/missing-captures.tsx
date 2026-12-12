import { SearchField } from "./common";
import { useState, useMemo } from "react";
import { ArrowUpRight, Copy, Images } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "./ui/dialog";
import { language, pretty, copyText, plural } from "@/lib/format";
import { cardsFor, requiredRaws, type ProjectModel } from "@/lib/project";
import type { Route } from "@/lib/route";

export function MissingCaptures({
  locale,
  files,
  model,
  route,
  label = "Missing images",
}: {
  locale: string;
  label?: string;
  files: string[];
  model: ProjectModel;
  route: Route;
}) {
  const [open, setOpen] = useState(false);
  const folder = locale + "/raw/";
  const [query, setQuery] = useState("");
  const locations = useMemo(() => {
    const map = new Map<
      string,
      { kind: string; index: number; name: string }[]
    >();
    if (open)
      for (const kind of Object.keys(model.galleries)) {
        if (model.profiles[kind]?.defaultLocaleOnly) continue;
        cardsFor(model.galleries, kind).forEach((card, index) => {
          const name =
            pretty(card.feature) +
            " · " +
            (model.profiles[kind]?.label || pretty(kind));
          for (const file of requiredRaws(card)) {
            const uses = map.get(file) ?? [];
            uses.push({ kind, index, name });
            map.set(file, uses);
          }
        });
      }
    return map;
  }, [model, open]);
  const needle = query.trim().toLowerCase();
  // Surface a matching gallery first, even when a shared file is also used by other cards.
  const matches = (target: { name: string; kind: string }) =>
    target.name.toLowerCase().includes(needle) ||
    target.kind.toLowerCase().includes(needle);
  const visible = needle
    ? files
        .filter(
          (file) =>
            file.toLowerCase().includes(needle) ||
            locations.get(file)?.some(matches),
        )
        .sort(
          (a, b) =>
            Number(b.toLowerCase().includes(needle)) -
            Number(a.toLowerCase().includes(needle)),
        )
    : files;
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={"Missing captures for " + language(locale)}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <Images />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_auto_minmax(0,1fr)_auto] gap-3 p-5 sm:max-w-xl">
          <DialogTitle className="pr-6">
            {language(locale)} · {plural(files.length, "missing image")}
          </DialogTitle>
          <DialogDescription>
            These cards use {language(model.reference)} captures. Add translated
            screenshots to <code className="whitespace-nowrap">{folder}</code>{" "}
            using the paths below.
          </DialogDescription>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <SearchField
                label="Search missing images"
                placeholder="Search cards, galleries or files…"
                value={query}
                onChange={setQuery}
              />
            </div>
            <span
              role="status"
              className="text-xs text-muted-foreground tabular-nums"
            >
              {visible.length} of {files.length}
            </span>
          </div>
          <ul className="min-h-0 divide-y overflow-y-auto rounded-lg border">
            {!visible.length && (
              <li className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                No matching screenshots
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setQuery("")}
                >
                  Clear search
                </Button>
              </li>
            )}
            {visible.map((file) => {
              const uses = locations.get(file) ?? [];
              const targets = needle
                ? [...uses].sort(
                    (a, b) => Number(matches(b)) - Number(matches(a)),
                  )
                : uses;
              const rows = targets.map((target, i) => (
                <div
                  key={target.kind + ":" + target.index}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words">
                      {target.name}
                    </p>
                    {i === 0 && (
                      <code className="break-all text-xs text-muted-foreground">
                        {file}
                      </code>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setOpen(false);
                      route.go({
                        view: "gallery",
                        locale,
                        kind: target.kind,
                        card: target.index,
                        store: null,
                        source: "live",
                      });
                    }}
                  >
                    Open card <ArrowUpRight />
                  </Button>
                </div>
              ));
              return (
                <li key={file} className="px-3 py-2">
                  {rows[0]}
                  {rows.length > 1 && (
                    <details className="mt-1 text-xs">
                      <summary className="cursor-pointer py-1 text-muted-foreground">
                        Also used by {plural(rows.length - 1, "other card")}
                      </summary>
                      <div className="ml-1 border-l pl-3">{rows.slice(1)}</div>
                    </details>
                  )}
                  {!targets.length && (
                    <code className="break-all text-xs">{file}</code>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex justify-between gap-2">
            <Button
              variant="outline"
              disabled={!visible.length}
              onClick={() =>
                copyText(visible.map((f) => folder + f).join("\n"))
                  .then(() => toast.success("Paths copied"))
                  .catch(() =>
                    toast.error(
                      "Clipboard unavailable. Select the paths to copy them.",
                    ),
                  )
              }
            >
              <Copy />
              {needle ? "Copy matches" : "Copy paths"}
            </Button>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
