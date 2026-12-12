import { MissingCaptures } from "./missing-captures";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileWarning,
  Info,
  Loader2,
  OctagonAlert,
  RefreshCw,
  Type,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorNotice } from "./common";
import { ago, language, plural, position, pretty } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import type { ProjectModel } from "@/lib/project";
import { issueCounts, type ReviewSession } from "@/lib/review";
import type { Route } from "@/lib/route";
import type { ReviewIssue } from "@/lib/types";
import { cn } from "@/lib/utils";

type Filter = "all" | "error" | "warning" | "info";
const levels = {
  error: { icon: OctagonAlert, color: "text-destructive", label: "Error" },
  warning: {
    icon: AlertTriangle,
    color: "text-amber-600 dark:text-amber-400",
    label: "Warning",
  },
  info: { icon: Info, color: "text-sky-600 dark:text-sky-400", label: "Note" },
};

/** Everything to fix in the project: the file check, and what the last export noticed, each linked to its card. */
export function ReviewView({
  review: session,
  model,
  route,
}: {
  review: ReviewSession;
  model: ProjectModel;
  route: Route;
}) {
  const [filter, setFilter] = useState<Filter>("all"),
    now = useNow();
  const { review, error, loading, refresh } = session;
  if (error && !review)
    return <ErrorNotice title="The review could not run" message={error} />;
  if (!review)
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  const counts = issueCounts(review.issues),
    issues = review.issues.filter(
      (issue) => filter === "all" || issue.level === filter,
    ),
    groups = new Map<string, ReviewIssue[]>();
  // Issues with the same fix are one task: "capture this language" for 40 files reads as one group, not 40 boxes.
  for (const issue of issues) {
    const key = issue.missingCaptures
      ? "captures"
      : `${issue.level}|${issue.fix || issue.message}`;
    groups.set(key, [...(groups.get(key) || []), issue]);
  }
  const { counted } = review.check,
    last = review.lastExport;

  return (
    <div className="review space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as Filter)}
        >
          <TabsList aria-label="Issue filters" className="h-auto">
            {(
              [
                ["all", "All", review.issues.length],
                ["error", "Errors", counts.errors],
                ["warning", "Warnings", counts.warnings],
                ["info", "Notes", counts.notes],
              ] as const
            ).map(([value, label, count]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="gap-1.5 px-2.5 text-xs sm:text-sm"
              >
                {label}
                <Badge
                  variant="secondary"
                  className="min-w-5 justify-center rounded-sm px-1 text-[10px] tabular-nums"
                >
                  {count}
                </Badge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span role="status">
            {loading ? "Checking…" : `Checked ${ago(review.checkedAt, now)}`} ·{" "}
            {plural(counted.cards, "card")},{" "}
            {plural(counted.captures, "capture")},{" "}
            {plural(counted.locales, "language")}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Recheck files
          </Button>
        </div>
      </div>

      {error && (
        <ErrorNotice title="Could not refresh these results" message={error} />
      )}
      {last ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {last.ok ? (
            <CheckCircle2 className="mr-1.5 inline size-3.5 text-emerald-600" />
          ) : (
            <FileWarning className="mr-1.5 inline size-3.5" />
          )}
          Last export {ago(last.finishedAt, now)}
          {last.options?.locales?.length
            ? ` · ${last.options.locales.map(language).join(", ")}`
            : " · every language"}
          {last.options?.gallery
            ? ` · ${model.profiles[last.options.gallery]?.label || last.options.gallery} only`
            : ""}{" "}
          · {plural(last.cards, "card")} ·{" "}
          <span
            className={
              last.ok
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-destructive"
            }
          >
            {last.ok ? "succeeded" : "failed"}
          </span>
        </p>
      ) : (
        <Alert>
          <Info />
          <AlertTitle>No export report yet</AlertTitle>
          <AlertDescription>
            <p>
              The check reads your files. Export renders every card and checks
              the result too: copy that overflows, devices cut off, backgrounds
              that break between cards. Run{" "}
              <code className="rounded bg-muted px-1 py-0.5">
                npx screenshot-studio export
              </code>{" "}
              and its findings appear here.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {!review.issues.length ? (
        <EmptyState
          icon={CheckCircle2}
          title="No issues found"
          description={`Files checked · ${plural(counted.galleries, "gallery", "galleries")}, ${plural(counted.cards, "card")}, ${plural(counted.captures, "capture")} and ${plural(counted.locales, "language")}.`}
        />
      ) : !issues.length ? (
        <EmptyState
          icon={CheckCircle2}
          title={`No ${filter === "error" ? "errors" : filter === "warning" ? "warnings" : "notes"}`}
          description="Other issues are hidden by this filter."
          action={
            <Button variant="outline" onClick={() => setFilter("all")}>
              Show all issues
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {[...groups].map(([key, list]) => (
            <IssueGroup key={key} list={list} model={model} route={route} />
          ))}
        </div>
      )}
    </div>
  );
}

const PREVIEW = 4;

/** Text with `code` spans, as checks write commands and file names. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
          <code
            key={i}
            className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** Issues that share a fix: the fix once, then each file it concerns. */
function IssueGroup({
  list,
  model,
  route,
}: {
  list: ReviewIssue[];
  model: ProjectModel;
  route: Route;
}) {
  const [open, setOpen] = useState(false),
    first = list[0],
    level = levels[first.level],
    Icon = level.icon,
    shared = list.length > 1 && !!first.fix,
    shown = open ? list : list.slice(0, PREVIEW);
  if (first.missingCaptures)
    return (
      <Card className="gap-0 overflow-hidden py-0 shadow-none">
        <div className="flex items-start gap-3 border-b bg-muted/25 px-5 py-4">
          <Icon
            aria-label={level.label}
            className={cn("mt-0.5 size-4 shrink-0", level.color)}
          />
          <div>
            <h2 className="font-medium">Missing localized screenshots</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {plural(list.length, "language")} using{" "}
              {language(model.reference)} images. Open a list to see the
              affected cards and filenames.
            </p>
          </div>
        </div>
        <ul className="divide-y">
          {list.map((issue) => (
            <li
              className="review-issue grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 sm:grid-cols-[1fr_auto_auto]"
              data-level={issue.level}
              key={issue.id}
            >
              <div className="min-w-0 text-sm font-medium">
                {language(issue.locale!)}{" "}
                <span className="ml-1 font-mono text-xs font-normal text-muted-foreground">
                  {issue.locale}
                </span>
              </div>
              <span className="col-start-1 text-xs text-muted-foreground tabular-nums sm:col-start-2">
                {issue.missingCaptures!.length} missing
              </span>
              <div className="col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1">
                <MissingCaptures
                  label="View files"
                  files={issue.missingCaptures!}
                  locale={issue.locale!}
                  model={model}
                  route={route}
                />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    );
  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-none">
      {shared && (
        <h2 className="flex items-start gap-3 border-b px-4 py-3">
          <Icon
            className={cn("mt-0.5 size-4 shrink-0", level.color)}
            aria-label={level.label}
          />
          <span className="min-w-0 flex-1 text-sm leading-snug font-medium">
            <Rich text={first.fix!} />
          </span>
          <Badge
            variant="secondary"
            className="shrink-0 rounded-md tabular-nums"
          >
            {list.length}
          </Badge>
        </h2>
      )}
      <ul className="divide-y">
        {shown.map((issue) => (
          <IssueRow
            key={issue.id}
            issue={issue}
            model={model}
            route={route}
            compact={shared}
          />
        ))}
      </ul>
      {list.length > PREVIEW && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-center gap-1.5 border-t bg-muted/30 py-2 text-xs font-medium text-muted-foreground outline-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          {open ? "Show fewer" : `Show ${list.length - PREVIEW} more`}
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
      )}
    </Card>
  );
}

function IssueRow({
  issue,
  model,
  route,
  compact,
}: {
  issue: ReviewIssue;
  model: ProjectModel;
  route: Route;
  /** In a group whose header already says the fix and level. */
  compact: boolean;
}) {
  const level = levels[issue.level],
    Icon = level.icon,
    copyFile = issue.file.match(/^([^/]+)\/copy\.json$/)?.[1];
  return (
    <li
      className={cn(
        "review-issue flex items-center gap-3",
        compact ? "py-2 pr-3 pl-11" : "items-start p-4",
      )}
      data-level={issue.level}
    >
      {!compact && (
        <Icon
          className={cn("mt-0.5 size-4 shrink-0", level.color)}
          aria-label={level.label}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 space-y-1">
          <p
            className={cn(
              "leading-snug",
              compact ? "text-[13px]" : "text-sm font-medium",
            )}
          >
            <Rich text={issue.message} />
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            {issue.file && (
              <code className="font-mono text-[11px]">{issue.file}</code>
            )}
            {issue.path && (
              <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
                {issue.path}
              </code>
            )}
            {issue.card && (
              <>
                <span aria-hidden>·</span>
                <span>
                  {model.profiles[issue.card.kind]?.label ||
                    pretty(issue.card.kind)}{" "}
                  {position(issue.card.index)} · {pretty(issue.card.feature)}
                </span>
              </>
            )}
            {issue.locale && (
              <>
                <span aria-hidden>·</span>
                <span>{language(issue.locale)}</span>
              </>
            )}
            <span aria-hidden>·</span>
            <span>{issue.source === "export" ? "Last export" : "Check"}</span>
          </p>
          {issue.fix && !compact && (
            <p className="flex gap-1.5 pt-0.5 text-xs leading-relaxed text-foreground/80">
              <ArrowRight className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
              <span>
                <Rich text={issue.fix} />
              </span>
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-1 sm:ml-auto">
          {copyFile && model.locales.includes(copyFile) && !issue.card && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => route.go({ view: "copy", locale: copyFile })}
            >
              <Type />
              Edit words
            </Button>
          )}
          {issue.card && model.galleries[issue.card.kind] && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Open card ${pretty(issue.card.feature)}`}
              onClick={() =>
                route.go({
                  view: "gallery",
                  kind: issue.card!.kind,
                  card: issue.card!.index,
                  locale: issue.locale || null,
                  store: null,
                })
              }
            >
              Open card
              <ArrowRight />
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
