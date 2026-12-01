import type { ReactNode } from "react";
import { ArrowRight, ChartNoAxesColumn, Copy } from "lucide-react";
import { Button } from "./ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "./ui/popover";
import { SidebarTrigger } from "./ui/sidebar";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ProjectActions } from "./projects/project-dialogs";
import { ProjectMenu } from "./projects/project-menu";
import { ago, copyText, plural } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import type { LiveState } from "@/lib/live";
import type { ProjectModel } from "@/lib/project";
import type { Route } from "@/lib/route";
import type { StudioProject } from "@/lib/types";
import { cn } from "@/lib/utils";

function LiveIndicator({ state }: { state: LiveState }) {
  // Following the files is the normal state; say so only to screen readers.
  if (state === "live")
    return (
      <span className="live-indicator sr-only" data-state={state} role="status">
        Live: previews update as soon as the project's files change.
      </span>
    );
  const [label, hint, dot] =
    state === "connecting"
      ? [
          "Reconnecting",
          "Reconnecting to the studio to follow file changes.",
          "bg-amber-500 animate-pulse",
        ]
      : [
          "Not following files",
          "File changes aren't followed. Reload the page to see them.",
          "bg-muted-foreground/50",
        ];
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className="live-indicator mr-1 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            data-state={state}
            tabIndex={0}
          />
        }
      >
        <span className={cn("size-1.5 rounded-full", dot)} aria-hidden />
        {label}
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

function Stat({
  label,
  value,
  total,
  detail,
}: {
  label: string;
  value: ReactNode;
  /** With a total, the value is a count out of it, drawn as a bar. */
  total?: number;
  detail?: ReactNode;
}) {
  const n = typeof value === "number" ? value : undefined,
    short = total != null && n != null && n < total;
  return (
    <div className="min-w-0 space-y-1.5 rounded-lg bg-muted/50 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="space-y-1.5">
        <p className="text-lg leading-none font-semibold tracking-tight tabular-nums">
          <span className={short ? "text-amber-700 dark:text-amber-300" : undefined}>
            {value}
          </span>
          {total != null && (
            <span className="text-sm font-normal text-muted-foreground"> / {total}</span>
          )}
        </p>
        {total != null && n != null && (
          <div aria-hidden className="h-1 overflow-hidden rounded-full bg-foreground/10">
            <div
              className={cn("h-full rounded-full", short ? "bg-amber-500" : "bg-emerald-500")}
              style={{ width: `${total ? Math.min(100, (n / total) * 100) : 100}%` }}
            />
          </div>
        )}
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </dd>
    </div>
  );
}

/** The project's name, where it lives, its numbers at a glance, and its sections (children). */
export function ProjectHeader({
  summary,
  model,
  live,
  counts,
  reviewing,
  route,
  actions,
  children,
}: {
  summary: StudioProject | undefined;
  model: ProjectModel;
  live: LiveState;
  counts: { errors: number; warnings: number; notes: number };
  reviewing: boolean;
  route: Route;
  actions: ProjectActions;
  children: ReactNode;
}) {
  const now = useNow(),
    name = summary?.name || model.config.app || "Project",
    totals = summary?.totals,
    galleries = Object.keys(model.galleries).length,
    issues = counts.errors + counts.warnings;
  const reviewURL = `${route.base}?view=review`;
  return (
    <header className="sticky top-0 z-20 -mx-4 border-b bg-background/95 px-4 backdrop-blur-sm md:-mx-6 md:px-6">
      <div className="flex h-14 items-center gap-3">
        <SidebarTrigger className="-ml-1" />
        <h1 className="sr-only">{name}</h1>
        <div className="min-w-0">{children}</div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <LiveIndicator state={live} />
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Project details"
                  title="Project details"
                />
              }
            >
              <ChartNoAxesColumn />
            </PopoverTrigger>
            <PopoverContent className="w-[22rem]">
              <div className="space-y-1 border-b px-4 py-3">
                <PopoverTitle>{name}</PopoverTitle>
                {summary && (
                  <button
                    type="button"
                    title="Copy the project folder"
                    onClick={() =>
                      copyText(summary.root)
                        .then(() => toast.success("Project folder copied"))
                        .catch(() => toast.error("Clipboard access is unavailable."))
                    }
                    className="group/path flex max-w-full items-center gap-1.5 rounded font-mono text-[11px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="truncate">{summary.displayRoot}</span>
                    <Copy className="size-3 shrink-0 opacity-0 transition-opacity group-hover/path:opacity-100" />
                  </button>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-2 p-3">
                <Stat
                  label="Cards"
                  value={summary ? summary.cardCount : "–"}
                  detail={`in ${plural(galleries, "gallery", "galleries")}`}
                />
                <Stat
                  label="Languages complete"
                  value={summary ? summary.completeLocales : "–"}
                  total={summary ? summary.locales.length : model.locales.length}
                />
                {totals && (
                  <Stat
                    label="Captures"
                    value={totals.captures}
                    total={totals.expectedCaptures}
                  />
                )}
                {totals && (
                  <Stat
                    label="Exports"
                    value={totals.exports}
                    total={totals.expectedExports}
                    detail={`Last ${summary?.lastExport ? ago(summary.lastExport, now) : "never"}`}
                  />
                )}
              </dl>
              <Link
                to={reviewURL}
                className="flex items-center gap-2 border-t px-4 py-3 text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full",
                    counts.errors
                      ? "bg-destructive"
                      : issues
                        ? "bg-amber-500"
                        : "bg-emerald-500",
                  )}
                />
                <span className="text-muted-foreground">To fix</span>
                <span className="font-medium">
                  {reviewing && !issues && !counts.notes
                    ? "Checking…"
                    : issues
                      ? [
                          counts.errors && plural(counts.errors, "error"),
                          counts.warnings && plural(counts.warnings, "warning"),
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "Nothing"}
                </span>
                <ArrowRight className="ml-auto size-4 text-muted-foreground" />
              </Link>
            </PopoverContent>
          </Popover>
          {summary && <ProjectMenu project={summary} actions={actions} />}
        </div>
      </div>
    </header>
  );
}
