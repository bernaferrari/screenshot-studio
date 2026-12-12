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
import { Reorder } from "./inspector/reorder";
import { cardsFor, type ProjectSession, type ProjectModel } from "@/lib/project";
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
  model, session, close,
  route,
  kind,
  locale,
  label,
  height,
  automatic,
  onHeight,
}: {
  model: ProjectModel;
  session: ProjectSession;
  close(): void;
  route: Route;
  kind: string;
  locale: string;
  /** A gallery's name. */
  label(kind: string): string;
  height: number;
  automatic: boolean;
  onHeight(height: number | null): void;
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
    <div className="gallery-toolbar flex flex-col border-b pb-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 py-2 @min-[56rem]/gallery:gap-4">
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
        className={`${optionsOpen ? "flex" : "hidden"} flex-wrap items-center gap-1.5 pt-3 @min-[36rem]/gallery:flex @min-[36rem]/gallery:flex-none @min-[36rem]/gallery:pt-0`}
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
              title="Preview the saved files. Save edits to refresh the artwork."
            >
              Live preview
            </TabsTrigger>
            <TabsTrigger
              value="exported"
              className="px-2.5"
              title="The image files the last export wrote"
            >
              Last export
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-border @min-[40rem]/gallery:block" />
        <ViewToggle
          pressed={route.store}
          onPressedChange={(store) =>
            route.go({ store: store || null }, { replace: true })
          }
          label="Store preview"
          hint="See the cards on a store page"
        >
          <Store />
          <span>Store preview</span>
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
              <span>Edge to edge</span>
            </ViewToggle>
            <Reorder key={JSON.stringify([model.base,kind,model.galleries])} {...{model,session,kind,locale,onClose:close}} />
            <div role="group" aria-label="Preview zoom" className="ml-auto flex items-center gap-1 text-muted-foreground">
              <Label htmlFor="preview-height" className="sr-only">
                Preview size
              </Label>
              <Button
                variant="ghost"
                size="icon"
                disabled={height <= 240}
                aria-label="Decrease preview size"
                onClick={() => onHeight(Math.max(240, height - 20))}
              >
                <ZoomOut />
              </Button>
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
              <Button
                variant="ghost"
                size="icon"
                disabled={height >= 760}
                aria-label="Increase preview size"
                onClick={() => onHeight(Math.min(760, height + 20))}
              >
                <ZoomIn />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="min-w-16 text-xs tabular-nums"
                aria-label="Fit preview to window"
                aria-pressed={automatic}
                title="Fit preview to window"
                onClick={() => onHeight(null)}
              >
                {automatic ? "Auto" : `${height} px`}
              </Button>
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
