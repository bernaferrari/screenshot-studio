import { MissingCaptures } from "./missing-captures";
import { useState } from "react";
import { Image, Languages, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, SearchField, StatusDot, type Tone } from "./common";
import { language } from "@/lib/format";
import {
  copyCoverage,
  type ProjectModel,
  type ProjectSession,
} from "@/lib/project";
import type { Route } from "@/lib/route";
import type { LocaleCoverage, ReviewIssue, StudioProject } from "@/lib/types";

type Filter = "all" | "work" | "complete";
interface Row {
  locale: string;
  copy: { total: number; translated: number };
  saved: LocaleCoverage | undefined;
  status: [string, Tone];
  done: boolean;
}

const nextStep: Record<LocaleCoverage["next"], [string, Tone]> = {
  copy: ["Copy needed", "warning"],
  capture: ["Captures needed", "warning"],
  layout: ["Layout maps needed", "warning"],
  export: ["Export needed", "info"],
  review: ["Complete", "success"],
  cards: ["No cards yet", "muted"],
};

/** Every language with what it still needs: words (live, unsaved included), captures, layout maps and exports. */
export function LanguagesView({
  session,
  model,
  route,
  issues,
  summary,
}: {
  session: ProjectSession;
  model: ProjectModel;
  route: Route;
  issues: ReviewIssue[];
  summary: StudioProject | undefined;
}) {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState<Filter>("all");
  const rows: Row[] = model.locales.map((locale) => {
    const copy = copyCoverage(session.drafts, model.reference, locale, model),
      saved = summary?.locales.find((l) => l.locale === locale),
      copyDone = copy.translated === copy.total,
      status: [string, Tone] = !copyDone
        ? nextStep.copy
        : !saved
          ? ["Copy complete", "success"]
          : saved.next === "copy"
            ? ["Copy unsaved", "info"]
            : nextStep[saved.next];
    return {
      locale,
      copy,
      saved,
      status,
      done: copyDone && (saved ? saved.complete : true),
    };
  });
  const needle = query.toLowerCase(),
    visible = rows.filter(
      (row) =>
        `${language(row.locale)} ${row.locale}`
          .toLowerCase()
          .includes(needle) &&
        (filter === "all" || (filter === "work" ? !row.done : row.done)),
    ),
    unfinished = rows.find((row) => row.copy.translated < row.copy.total),
    copyComplete = rows.filter(
      (row) => row.copy.translated === row.copy.total,
    ).length;
  const counts: Record<Filter, number> = {
    all: rows.length,
    work: rows.filter((row) => !row.done).length,
    complete: rows.filter((row) => row.done).length,
  };
  return (
    <div className="@container/languages space-y-4">
      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as Filter)}
        className="gap-4"
      >
        <div className="flex flex-col gap-3 @min-[50rem]/languages:flex-row @min-[50rem]/languages:items-center">
          <TabsList
            aria-label="Language filters"
            className="h-auto w-full @min-[28rem]/languages:w-fit"
          >
            {(
              [
                ["all", "All languages"],
                ["work", "Needs work"],
                ["complete", "Complete"],
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="gap-1.5 px-2.5 text-xs sm:text-sm"
              >
                {label}
                <span
                  aria-hidden
                  className="text-xs font-normal text-muted-foreground tabular-nums @max-[28rem]/languages:hidden"
                >
                  {counts[value]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="w-full @min-[50rem]/languages:max-w-64">
            <SearchField
              label="Search languages"
              value={query}
              onChange={setQuery}
              placeholder="Find a language…"
            />
          </div>
          <span className="sr-only" role="status">
            {visible.length} of {model.locales.length} languages
          </span>
          <Button
            variant="outline"
            className="@min-[50rem]/languages:ml-auto"
            title={
              copyComplete === rows.length
                ? "Every language has all its words"
                : `${rows.length - copyComplete} languages still need words`
            }
            onClick={() =>
              route.go({
                view: "copy",
                locale: unfinished?.locale || model.reference,
              })
            }
          >
            <Type />
            {unfinished ? "Continue translation" : "Review copy"}
          </Button>
        </div>
        <TabsContent keepMounted value={filter} className="mt-0">
          {visible.length ? (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {visible.map((row) => (
                <LanguageRow
                  key={row.locale}
                  row={row}
                  model={model}
                  missing={
                    issues.find(
                      (i) => i.locale === row.locale && i.missingCaptures,
                    )?.missingCaptures
                  }
                  reference={model.reference}
                  route={route}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No matching languages"
              description="Try a language name or code, or clear the filter."
              icon={Languages}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          )}
        </TabsContent>
      </Tabs>
      <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
        Words include unsaved edits. Export counts include images that use
        reference captures.
      </p>
    </div>
  );
}

function LanguageRow({
  row,
  missing,
  model,
  reference,
  route,
}: {
  row: Row;
  missing?: string[];
  model: ProjectModel;
  reference: string;
  route: Route;
}) {
  const { locale, copy, saved, status } = row,
    name = language(locale);
  const counts: [string, number, number][] = [
    ["Words", copy.translated, copy.total],
    ...(saved
      ? ([
          ["Captures", saved.captures, saved.expectedCaptures],
          // Only captures with callouts need a layout map.
          ...(saved.expectedLayouts
            ? [["Layout maps", saved.layouts, saved.expectedLayouts]]
            : []),
          ["Exports", saved.exports, saved.expectedExports],
        ] as [string, number, number][])
      : []),
  ];
  return (
    <li
      className="language-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3 transition-colors hover:bg-muted/40 @min-[52rem]/languages:grid-cols-[minmax(11rem,1fr)_9rem_minmax(15rem,1.6fr)_13rem]"
      data-locale={locale}
      aria-label={name}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background font-mono text-[11px] font-medium text-muted-foreground"
        >
          {locale.split("-")[0].toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{name}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {locale}
            {locale === reference ? " · reference" : ""}
          </p>
        </div>
      </div>
      <StatusDot
        tone={status[1]}
        className="col-span-2 text-foreground/80 @min-[52rem]/languages:col-span-1"
      >
        {locale === reference && status[1] === "success"
          ? "Reference"
          : status[0]}
      </StatusDot>
      <dl className="col-span-2 flex flex-wrap gap-x-5 gap-y-1.5 text-xs tabular-nums @min-[52rem]/languages:col-span-1">
        {counts.map(([label, n, total]) => {
          const short = n < total;
          return (
            <div key={label} className="min-w-16 space-y-1">
              <div className="flex gap-1">
                <dt className="text-muted-foreground">{label}</dt>
                <dd
                  className={
                    short
                      ? "font-medium text-amber-700 dark:text-amber-300"
                      : "font-medium"
                  }
                >
                  {n}
                  <span className="font-normal text-muted-foreground">
                    /{total}
                  </span>
                  {label === "Words" && (
                    <span className="sr-only">
                      {` ${copy.translated} / ${copy.total} copy fields`}
                    </span>
                  )}
                </dd>
              </div>
              <div
                aria-hidden
                className={`h-0.5 overflow-hidden rounded-full bg-muted ${short ? "" : "invisible"}`}
              >
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${total ? (n / total) * 100 : 100}%` }}
                />
              </div>
            </div>
          );
        })}
      </dl>
      <div className="col-start-2 row-start-1 flex items-center justify-end gap-1 @min-[52rem]/languages:col-start-4 @max-[28rem]/languages:col-span-2 @max-[28rem]/languages:col-start-1 @max-[28rem]/languages:row-start-4 @max-[28rem]/languages:justify-start">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`View ${name} gallery`}
          title="Gallery"
          className="text-muted-foreground"
          onClick={() => route.go({ view: "gallery", locale, card: null })}
        >
          <Image />
          <span className="@min-[28rem]/languages:hidden">Gallery</span>
        </Button>
        {missing?.length ? (
          <MissingCaptures
            locale={locale}
            files={missing}
            model={model}
            route={route}
          />
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          title="Edit words"
          aria-label={`Edit ${name} copy`}
          onClick={() => route.go({ view: "copy", locale })}
        >
          <Type />
          <span
            className={missing?.length ? "@min-[28rem]/languages:hidden" : ""}
          >
            Edit words
          </span>
        </Button>
      </div>
    </li>
  );
}
