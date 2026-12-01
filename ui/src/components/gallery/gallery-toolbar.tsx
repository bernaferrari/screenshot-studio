import { useId, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import {
  Settings2,
  GalleryHorizontal,
  Image,
  Monitor,
  Smartphone,
  Store,
  Tablet,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Choice } from "@/components/common";
import { language, plural } from "@/lib/format";
import { cardsFor, type ProjectModel } from "@/lib/project";
import type { Route } from "@/lib/route";

const galleryIcon = (kind: string) =>
  kind === "phone"
    ? Smartphone
    : kind === "desktop"
      ? Monitor
      : kind.startsWith("tablet")
        ? Tablet
        : Image;

/** Which gallery, language and source to show, and how: store page, joined, preview size. */
export function GalleryToolbar({
  model,
  route,
  kind,
  locale,
  label,
  height,
  onHeight,
}: {
  model: ProjectModel;
  route: Route;
  kind: string;
  locale: string;
  /** A gallery's name. */
  label(kind: string): string;
  height: number;
  onHeight(height: number): void;
}) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId();
  const baseLanguage = locale.split("-")[0];
  const languageLabel = model.locales.some(code => code !== locale && code.split("-")[0] === baseLanguage)
    ? language(locale) : language(baseLanguage);
  const kinds = Object.keys(model.galleries),
    chooseKind = (next: string) => route.go({ kind: next, card: null });
  const count = (type: string) => cardsFor(model.galleries, type).length;
  return (
    <div className="gallery-toolbar flex flex-col @min-[36rem]/gallery:flex-row @min-[36rem]/gallery:items-center @min-[36rem]/gallery:gap-1.5 @min-[36rem]/gallery:border-b @min-[36rem]/gallery:py-2 @min-[56rem]/gallery:py-0">
      <div className="flex min-w-0 flex-1 items-center gap-2 border-b py-2 @min-[36rem]/gallery:border-b-0 @min-[36rem]/gallery:py-0 @min-[56rem]/gallery:gap-4">
        <Tabs
          value={kind}
          onValueChange={(next) => {
            if (next) chooseKind(next);
          }}
          className="hidden min-w-0 flex-1 @min-[56rem]/gallery:flex"
        >
          <TabsList
            activateOnFocus={false}
            aria-label="Device galleries"
            variant="line"
            className="flex h-auto w-full min-w-0 justify-start gap-0.5 overflow-x-auto overflow-y-hidden rounded-none px-0 py-1.5 [scrollbar-width:none]"
          >
            {kinds.map((type) => {
              const Icon = galleryIcon(type);
              return (
                <TabsTrigger
                  key={type}
                  value={type}
                  className="h-8 flex-none gap-1.5 px-2.5 group-data-horizontal/tabs:after:bottom-[-7px]"
                >
                  <Icon className="opacity-70 @max-[90rem]/gallery:hidden" />
                  {label(type)}
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                    {count(type)}
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
        <div className="min-w-0 flex-1 @min-[36rem]/gallery:w-36 @min-[36rem]/gallery:flex-none @min-[56rem]/gallery:hidden">
          <Choice
            label="Device gallery"
            selectedLabel={label(kind)}
            value={kind}
            onChange={chooseKind}
            items={kinds.map((type) => ({
              value: type,
              label: `${label(type)} · ${plural(count(type), "card")}`,
            }))}
            className="w-full"
          />
        </div>
        <Choice
          label="Language"
          selectedLabel={languageLabel}
          value={locale}
          onChange={(next) => route.go({ locale: next })}
          items={model.locales.map((code) => ({
            value: code,
            label: `${language(code)}${code === model.reference ? " · reference" : ""}`,
          }))}
          className="min-w-0 flex-1 @min-[36rem]/gallery:ml-auto @min-[36rem]/gallery:w-40 @min-[36rem]/gallery:flex-none"
        />
        <Button
          variant="outline"
          size="icon"
          className="@min-[36rem]/gallery:hidden"
          aria-label="View options"
          title="View options"
          aria-expanded={optionsOpen}
          aria-controls={optionsId}
          onClick={() => setOptionsOpen(!optionsOpen)}
        >
          <Settings2 />
        </Button>
      </div>
      <div
        id={optionsId}
        className={`${optionsOpen ? "flex" : "hidden"} flex-wrap items-center gap-1.5 pt-3 @min-[36rem]/gallery:flex @min-[36rem]/gallery:flex-none @min-[36rem]/gallery:flex-nowrap @min-[36rem]/gallery:pt-0`}
      >
        <Tabs
          value={route.source}
          onValueChange={(source) => {
            if (source) route.go({ source });
          }}
        >
          <TabsList activateOnFocus={false} aria-label="Preview source">
            <TabsTrigger
              value="live"
              className="px-2.5"
              title="Drawn now from the project's files, unsaved words included"
            >
              Rendered
            </TabsTrigger>
            <TabsTrigger
              value="exported"
              className="px-2.5"
              title="The PNG files the last export wrote"
            >
              Exported
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <ViewToggle
          pressed={route.store}
          onPressedChange={(store) =>
            route.go({ store: store || null }, { replace: true })
          }
          label="Store preview"
          hint="See the cards on a store page"
        >
          <Store />
          <span className="@max-[84rem]/gallery:sr-only">Store</span>
        </ViewToggle>
        {!route.store && (
          <>
            <ViewToggle
              pressed={route.joined}
              onPressedChange={(joined) =>
                route.go({ joined }, { replace: true })
              }
              label="Joined"
              hint="Show the cards edge to edge, as the store carousel does"
            >
              <GalleryHorizontal />
              <span className="@max-[84rem]/gallery:sr-only">Joined</span>
            </ViewToggle>
            <div className="ml-auto flex items-center gap-2 pl-2 text-muted-foreground @min-[36rem]/gallery:ml-1">
              <Label htmlFor="preview-height" className="sr-only">
                Preview size
              </Label>
              <ZoomOut className="size-3.5 @max-[48rem]/gallery:hidden" aria-hidden />
              <Slider
                id="preview-height"
                aria-label="Preview size"
                aria-valuetext={`${height} pixels tall`}
                value={[height]}
                min={240}
                max={760}
                step={20}
                className="w-20 data-horizontal:w-20"
                onValueChange={(next) => {
                  const value = Array.isArray(next) ? next[0] : next;
                  if (value != null) onHeight(value);
                }}
              />
              <ZoomIn className="size-3.5 @max-[48rem]/gallery:hidden" aria-hidden />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ViewToggle({
  label,
  hint,
  children,
  ...props
}: ComponentProps<typeof Toggle> & { label: string; hint: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle
            aria-label={label}
            className="h-8 gap-1.5 px-2.5 text-muted-foreground aria-pressed:text-foreground"
            {...props}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
