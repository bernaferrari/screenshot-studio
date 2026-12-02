import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "next-themes";
import {
  ChevronRight,
  ChevronsUpDown,
  Image,
  Languages,
  LayoutDashboard,
  ListChecks,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings2,
  Sun,
  X,
} from "lucide-react";
import logo from "../../logo.svg";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Kbd, ProjectAvatar } from "./common";
import { modifierKey, plural } from "@/lib/format";
import {
  editorURL,
  projectURL,
  sectionOf,
  type Route,
  type View,
} from "@/lib/route";
import type { WorkspaceData } from "@/lib/types";
import { cn } from "@/lib/utils";

const views: [View, string, typeof Image][] = [
  ["gallery", "Gallery", Image],
  ["languages", "Languages", Languages],
  ["review", "Review", ListChecks],
];

export function StudioSidebar({
  workspace,
  route,
  onAdd,
  onSearch,
}: {
  workspace: WorkspaceData;
  route: Route;
  onAdd(): void;
  onSearch(): void;
}) {
  const { setOpenMobile, isMobile, state } = useSidebar(),
    { theme, setTheme } = useTheme(),
    [expanded, setExpanded] = useState(
      () => new Set(route.id ? [route.id] : []),
    );
  useEffect(() => {
    if (route.id) setExpanded((old) => new Set([...old, route.id!]));
  }, [route.id]);
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };
  return (
    <Sidebar collapsible="icon" className="sidebar">
      <SidebarHeader className="relative gap-3 p-3 pb-1">
        {isMobile && (
          <Button
            aria-label="Close project sidebar"
            variant="ghost"
            size="icon"
            className="absolute top-3 right-3 z-10"
            onClick={() => setOpenMobile(false)}
          >
            <X />
          </Button>
        )}
        <SidebarMenu className="gap-3">
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/studio/" onClick={close} />}
              size="lg"
              tooltip="Screenshot Studio"
            >
              <img src={logo} alt="" className="size-8 shrink-0" />
              <span className="flex min-w-0 flex-col whitespace-nowrap text-left">
                <span className="text-sm font-semibold">
                  Screenshot Studio
                </span>
                <span className="text-xs text-muted-foreground">
                  Real screens, store art
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={onSearch}
              tooltip="Search projects"
              className="h-9 border border-sidebar-border bg-background text-muted-foreground shadow-[0_1px_2px_rgb(0_0_0/0.04)] hover:bg-background hover:text-foreground active:bg-background group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:shadow-none dark:bg-input/30 dark:hover:bg-input/50"
            >
              <Search />
              <span>Search…</span>
              <Kbd className="ml-auto bg-background group-data-[collapsible=icon]:hidden">
                {modifierKey}K
              </Kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                render={<Link to="/studio/" onClick={close} />}
                isActive={!route.id && !route.editor}
                tooltip="All projects"
              >
                <LayoutDashboard />
                <span>All projects</span>
              </SidebarMenuButton>
              <SidebarMenuBadge>{workspace.projects.length}</SidebarMenuBadge>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Projects</SidebarGroupLabel>
          <SidebarGroupAction
            title="Add project"
            aria-label="Add project"
            onClick={onAdd}
          >
            <Plus />
          </SidebarGroupAction>
          <SidebarMenu aria-label="Screenshot projects">
            {workspace.projects.map((project) => (
              <Collapsible
                key={project.id}
                open={expanded.has(project.id)}
                onOpenChange={(open) =>
                  setExpanded((old) => {
                    const next = new Set(old);
                    if (open) next.add(project.id);
                    else next.delete(project.id);
                    return next;
                  })
                }
                render={
                  <SidebarMenuItem
                    className={cn(
                      "workspace-project",
                      route.id === project.id && "current",
                    )}
                  />
                }
              >
                  <SidebarMenuButton
                    render={
                      <Link
                        to={projectURL(project)}
                        onClick={close}
                        className="workspace-project-link"
                      />
                    }
                    tooltip={project.name}
                    className="pr-8"
                    isActive={
                      route.id === project.id
                    }
                  >
                    <ProjectAvatar
                      project={{
                        name: project.name,
                        icon:
                          project.kind === "studio" ? project.icon : undefined,
                      }}
                      className="size-6"
                    />
                    <span className="project-link-name">{project.name}</span>
                  </SidebarMenuButton>
                  {project.kind === "studio" && (isMobile || route.id !== project.id || !route.editor) && (
                    <>
                      <CollapsibleTrigger
                        render={
                          <SidebarMenuAction
                            aria-label={`Expand ${project.name}`}
                            className="data-panel-open:rotate-90"
                          />
                        }
                      >
                        <ChevronRight />
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          {views.map(([value, label, Icon]) => (
                            <SidebarMenuSubItem key={value}>
                              <SidebarMenuSubButton
                                render={
                                  <Link
                                    to={editorURL(project, value)}
                                    onClick={close}
                                  />
                                }
                                isActive={
                                  route.id === project.id &&
                                  route.editor &&
                                  sectionOf(route.view) === value
                                }
                              >
                                <Icon />
                                <span>{label}</span>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </>
                  )}
              </Collapsible>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <DropdownMenuTrigger
                      render={<SidebarMenuButton size="lg" />}
                    />
                  }
                >
                  <span className="flex size-8 items-center justify-center rounded-lg border bg-background text-muted-foreground shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
                    <Settings2 className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col whitespace-nowrap text-left">
                    <span className="text-sm">Local workspace</span>
                    <span className="text-xs text-muted-foreground">
                      {plural(workspace.projects.length, "connected project")}
                    </span>
                  </span>
                  <ChevronsUpDown className="ml-auto text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  align="center"
                  hidden={state !== "collapsed" || isMobile}
                >
                  Appearance
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent
                side={isMobile ? "top" : "right"}
                align="end"
                className="min-w-48"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Appearance</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                  <DropdownMenuRadioItem value="light">
                    <Sun />
                    Light
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="dark">
                    <Moon />
                    Dark
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="system">
                    <Monitor />
                    System
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
