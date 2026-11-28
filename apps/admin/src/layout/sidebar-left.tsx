import { Link, useLocation } from "@tanstack/react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@workspace/ui/components/sidebar";
import { LanguageSwitch } from "@workspace/ui/composed/language-switch";
import { useTheme } from "@workspace/ui/integrations/theme";
import { cn } from "@workspace/ui/lib/utils";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Laptop,
  LogOut,
  Moon,
  Sun,
} from "lucide-react";
import React, { type CSSProperties, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminThemeSwitch } from "@/components/theme-switch";
import { useAdminThemeTransition } from "@/components/theme-transition-provider";
import { useGlobalStore } from "@/stores/global";
import { Logout } from "@/utils/common";
import packageJson from "../../../../package.json";
import { AdminSearch } from "./admin-search";
import { type NavItem, useNavs } from "./navs";
import {
  getDefaultSettingsTab,
  isSettingsPath,
  useSettingsNavGroups,
} from "./settings-nav";
import TimezoneSwitch from "./timezone-switch";

function hasChildren(item: NavItem): item is NavItem & { items: NavItem[] } {
  return Boolean(item.items?.length);
}

function getNavGroupKey(nav: NavItem) {
  return (
    nav.items
      ?.map((item) => item.url)
      .filter(Boolean)
      .join("|") ||
    nav.url ||
    nav.title
  );
}

function toSidebarNavs(navs: NavItem[]): NavItem[] {
  return navs.map((nav) => {
    if (
      nav.items?.length &&
      nav.items.every((item) => item.url?.startsWith("/dashboard/log/"))
    ) {
      return {
        title: nav.title,
        url: "/dashboard/log/admin",
        icon: nav.icon,
      };
    }
    return nav;
  });
}

export function SidebarLeft({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const { common, user } = useGlobalStore();
  const { t } = useTranslation(["components", "auth"]);
  const { site } = common;
  const rawNavs = useNavs();
  const navs = useMemo(() => toSidebarNavs(rawNavs), [rawNavs]);
  const settingsGroups = useSettingsNavGroups();
  const groupIdPrefix = React.useId();
  const pathname = useLocation({ select: (location) => location.pathname });
  const settingsMode = isSettingsPath(pathname);
  const lastAppPathRef = React.useRef("/dashboard");
  const [activeSettingsTab, setActiveSettingsTab] = useState<string>(() => {
    if (typeof window === "undefined") return getDefaultSettingsTab(pathname);
    return (
      new URLSearchParams(window.location.search).get("tab") ||
      getDefaultSettingsTab(pathname)
    );
  });
  const { state, isMobile, setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const applyTheme = useAdminThemeTransition();
  const identifier = user?.auth_methods?.[0]?.auth_identifier || "Admin";
  const [openCollapsedGroup, setOpenCollapsedGroup] = useState<string | null>(
    null
  );
  const navigationClosing = React.useRef(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      navs
        .filter(hasChildren)
        .map((nav) => [
          getNavGroupKey(nav),
          nav.items.some(
            (item) =>
              item.url &&
              (pathname === item.url || pathname.startsWith(`${item.url}/`))
          ) ||
            (nav.defaultOpen ?? true),
        ])
    )
  );
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState({ up: false, down: false });
  const [activeIndicator, setActiveIndicator] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    visible: false,
    animated: false,
    layout: "",
  });
  const indicatorLayout = `${isMobile ? "mobile" : state}`;

  const updateScrollEdges = React.useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    setScrollEdges({
      up: element.scrollTop > 4,
      down: element.scrollTop + element.clientHeight < element.scrollHeight - 4,
    });
  }, []);

  const updateActiveIndicator = React.useCallback(
    (animate = true) => {
      const container = scrollRef.current;
      if (!container) return;
      let active = container.querySelector<HTMLElement>(
        '[data-sidebar="menu-button"][data-active="true"]'
      );
      const closedGroup = active?.closest<HTMLElement>(
        '.admin-sidebar-group-motion[data-open="false"]'
      );
      if (closedGroup?.previousElementSibling instanceof HTMLElement) {
        active = closedGroup.previousElementSibling;
      }
      if (!active) {
        setActiveIndicator((current) => ({ ...current, visible: false }));
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      setActiveIndicator((current) => ({
        x: activeRect.left - containerRect.left + container.scrollLeft,
        y: activeRect.top - containerRect.top + container.scrollTop,
        width: activeRect.width,
        height: activeRect.height,
        visible: true,
        animated:
          animate && current.visible && current.layout === indicatorLayout,
        layout: indicatorLayout,
      }));
    },
    [indicatorLayout]
  );

  const normalize = (path: string) =>
    path.endsWith("/") && path !== "/" ? path.replace(/\/+$/, "") : path;

  const isActiveUrl = (url: string) => {
    const currentPath = normalize(pathname);
    const target = normalize(url);
    if (target === "/dashboard") return currentPath === target;
    if (
      target === "/dashboard/log/admin" &&
      currentPath.startsWith("/dashboard/log")
    ) {
      return true;
    }
    return currentPath === target || currentPath.startsWith(`${target}/`);
  };

  const isGroupActive = (nav: NavItem) =>
    hasChildren(nav)
      ? nav.items.some((item) => item.url && isActiveUrl(item.url))
      : Boolean(nav.url && isActiveUrl(nav.url));

  const handleNavigate = () => {
    navigationClosing.current = openCollapsedGroup !== null;
    setOpenCollapsedGroup(null);
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const switchTheme = (next: "light" | "dark" | "system") => {
    if (applyTheme) {
      applyTheme(next, null);
    } else {
      setTheme(next);
    }
  };

  React.useEffect(() => setOpenCollapsedGroup(null), [state, isMobile]);

  React.useEffect(() => {
    if (!settingsMode && pathname.startsWith("/dashboard")) {
      lastAppPathRef.current = pathname;
    }
  }, [pathname, settingsMode]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const syncTab = () => {
      const param = new URLSearchParams(window.location.search).get("tab");
      setActiveSettingsTab(param || getDefaultSettingsTab(pathname));
    };
    const handleTabChange = (event: Event) => {
      const custom = event as CustomEvent<{ tab?: string; url?: string }>;
      if (
        custom.detail?.tab &&
        (!custom.detail.url || custom.detail.url === window.location.pathname)
      ) {
        setActiveSettingsTab(custom.detail.tab);
      }
    };
    syncTab();
    window.addEventListener("popstate", syncTab);
    window.addEventListener("admin:settings-tab", handleTabChange);
    window.addEventListener("admin:settings-active", handleTabChange);
    return () => {
      window.removeEventListener("popstate", syncTab);
      window.removeEventListener("admin:settings-tab", handleTabChange);
      window.removeEventListener("admin:settings-active", handleTabChange);
    };
  }, [pathname]);

  React.useEffect(() => {
    setOpenGroups((current) => {
      const next = { ...current };
      for (const nav of navs) {
        if (!hasChildren(nav)) continue;
        const groupKey = getNavGroupKey(nav);
        if (isGroupActive(nav)) {
          next[groupKey] = true;
        } else if (next[groupKey] === undefined) {
          next[groupKey] = nav.defaultOpen ?? true;
        }
      }
      return next;
    });
  }, [pathname, navs]);

  React.useLayoutEffect(() => {
    // Measure before first paint: no selection flight from the zero rectangle.
    updateScrollEdges();
    updateActiveIndicator();
    const frame = requestAnimationFrame(() => {
      updateScrollEdges();
      updateActiveIndicator();
    });
    return () => cancelAnimationFrame(frame);
  }, [
    openGroups,
    pathname,
    state,
    settingsMode,
    activeSettingsTab,
    updateActiveIndicator,
    updateScrollEdges,
  ]);

  React.useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      updateScrollEdges();
      updateActiveIndicator(false);
    });
    observer.observe(element);
    const menu = element.querySelector('[data-slot="sidebar-menu"]');
    if (menu) observer.observe(menu);
    return () => {
      observer.disconnect();
    };
  }, [updateActiveIndicator, updateScrollEdges]);

  const renderCollapsedItem = (nav: NavItem) => {
    const NavIcon = nav.icon;

    if (!hasChildren(nav) && nav.url) {
      return (
        <SidebarMenuButton
          asChild
          className="mx-auto size-7 justify-center rounded-[5px]"
          isActive={isActiveUrl(nav.url)}
          tooltip={nav.title}
        >
          <Link onClick={handleNavigate} to={nav.url}>
            {NavIcon ? <NavIcon className="size-3.5" /> : null}
            <span className="sr-only">{nav.title}</span>
          </Link>
        </SidebarMenuButton>
      );
    }

    const groupKey = getNavGroupKey(nav);

    return (
      <DropdownMenu
        modal={false}
        onOpenChange={(open) => setOpenCollapsedGroup(open ? groupKey : null)}
        open={openCollapsedGroup === groupKey}
      >
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton
            aria-label={nav.title}
            className="mx-auto size-7 justify-center rounded-[5px]"
            isActive={isGroupActive(nav)}
          >
            {NavIcon ? <NavIcon className="size-3.5" /> : null}
            <span className="sr-only">{nav.title}</span>
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          aria-label={nav.title}
          className="z-[60] w-56 overflow-hidden p-0"
          collisionPadding={8}
          onCloseAutoFocus={(event) => {
            if (!navigationClosing.current) return;
            event.preventDefault();
            navigationClosing.current = false;
          }}
          side="right"
          sideOffset={10}
        >
          <div className="flex items-center gap-2 border-b px-3 py-2">
            {NavIcon ? (
              <NavIcon className="size-3.5 text-muted-foreground" />
            ) : null}
            <span className="truncate font-medium text-xs">{nav.title}</span>
          </div>
          <div className="p-1">
            {nav.items?.map((item) => {
              const ItemIcon = item.icon;
              return (
                <DropdownMenuItem asChild key={item.url || item.title}>
                  <Link
                    className={cn(
                      "flex h-7 items-center gap-2 rounded-[5px] px-2 text-[13px] transition-colors",
                      item.url && isActiveUrl(item.url)
                        ? "bg-accent font-medium text-accent-foreground"
                        : "text-foreground hover:bg-muted"
                    )}
                    onClick={handleNavigate}
                    to={item.url || "/dashboard"}
                  >
                    {ItemIcon ? (
                      <ItemIcon className="size-3.5 text-muted-foreground" />
                    ) : null}
                    <span className="truncate">{item.title}</span>
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const isCollapsedDesktop = !isMobile && state === "collapsed";

  const workspaceMenu = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={site.site_name || "PPanel"}
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-[5px] text-left font-medium text-[13px] text-sidebar-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isCollapsedDesktop
              ? "mx-auto size-7 justify-center px-0"
              : "min-w-0 flex-1 px-1.5"
          )}
          type="button"
        >
          <div className="flex size-[18px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-card ring-1 ring-border">
            <img
              alt=""
              className="size-3.5 object-contain"
              height={14}
              src={site.site_logo || "/favicon.svg"}
              width={14}
            />
          </div>
          {!isCollapsedDesktop && (
            <>
              <span className="min-w-0 flex-1 truncate tracking-[-0.01em]">
                {site.site_name || "PPanel"}
              </span>
              <ChevronDown className="size-3 shrink-0 text-sidebar-foreground/55" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56" sideOffset={6}>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-0.5">
            <span className="truncate font-medium text-foreground text-xs">
              {site.site_name || "PPanel"}
            </span>
            {user ? (
              <span className="truncate text-[11px] text-muted-foreground">
                {identifier}
              </span>
            ) : null}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="py-1 font-normal text-[11px] text-muted-foreground">
          {t("theme.toggle", "Toggle theme")}
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => switchTheme("light")}>
          <Sun className="size-3.5 text-muted-foreground" />
          <span className="flex-1">{t("theme.light", "Light")}</span>
          {theme === "light" && <Check className="size-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => switchTheme("dark")}>
          <Moon className="size-3.5 text-muted-foreground" />
          <span className="flex-1">{t("theme.dark", "Dark")}</span>
          {theme === "dark" && <Check className="size-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => switchTheme("system")}>
          <Laptop className="size-3.5 text-muted-foreground" />
          <span className="flex-1">{t("theme.system", "System")}</span>
          {theme === "system" && <Check className="size-3.5" />}
        </DropdownMenuItem>
        {user ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={Logout}>
              <LogOut className="size-3.5" />
              <span>{t("auth:logout", "Logout")}</span>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const backToAppControl = (
    <Link
      aria-label={t("common.backToApp", "Back to app")}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-[5px] text-left font-medium text-[13px] text-sidebar-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isCollapsedDesktop
          ? "mx-auto size-7 justify-center px-0"
          : "min-w-0 flex-1 px-1.5"
      )}
      onClick={handleNavigate}
      title={t("common.backToApp", "Back to app")}
      to={lastAppPathRef.current as "/dashboard"}
    >
      <ArrowLeft className="size-3.5 shrink-0 text-sidebar-foreground/75" />
      {!isCollapsedDesktop && (
        <span className="truncate">{t("common.backToApp", "Back to app")}</span>
      )}
    </Link>
  );

  return (
    <Sidebar className="admin-sidebar" collapsible="icon" {...props}>
      <SidebarHeader className="px-2.5 pt-2.5 pb-1.5">
        {isCollapsedDesktop ? (
          <div className="flex flex-col items-center gap-1">
            {settingsMode ? backToAppControl : workspaceMenu}
            <AdminSearch enableShortcut variant="icon" />
            <SidebarTrigger
              aria-label={t("accessibility.toggleSidebar", "Toggle sidebar")}
              className="size-[26px] rounded-[5px] text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1">
            {settingsMode ? backToAppControl : workspaceMenu}
            <div className="flex shrink-0 items-center gap-0.5">
              <AdminSearch enableShortcut variant="icon" />
              <SidebarTrigger
                aria-label={t("accessibility.toggleSidebar", "Toggle sidebar")}
                className="size-[26px] rounded-[5px] text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              />
            </div>
          </div>
        )}
      </SidebarHeader>

      <SidebarContent
        className="admin-sidebar-scroll px-2 py-1.5"
        data-can-scroll-down={scrollEdges.down}
        data-can-scroll-up={scrollEdges.up}
        onScroll={updateScrollEdges}
        onTransitionEnd={(event) => {
          if (event.propertyName === "grid-template-rows")
            updateActiveIndicator();
        }}
        ref={scrollRef}
      >
        <div
          aria-hidden="true"
          className="admin-sidebar-active-indicator"
          data-animated={activeIndicator.animated}
          style={
            {
              "--admin-sidebar-indicator-height": `${activeIndicator.height}px`,
              "--admin-sidebar-indicator-opacity": activeIndicator.visible
                ? 1
                : 0,
              "--admin-sidebar-indicator-width": `${activeIndicator.width}px`,
              "--admin-sidebar-indicator-x": `${activeIndicator.x}px`,
              "--admin-sidebar-indicator-y": `${activeIndicator.y}px`,
            } as CSSProperties
          }
        />
        <SidebarMenu className="gap-0.5">
          {settingsMode
            ? settingsGroups.map((group) => (
                <SidebarGroup className="mt-2 first:mt-0 p-0" key={group.id}>
                  {!isCollapsedDesktop && (
                    <div className="flex h-6 items-center px-2 font-medium text-[11px] text-sidebar-foreground/50 uppercase tracking-[0.04em]">
                      <span className="truncate">{group.title}</span>
                    </div>
                  )}
                  <div className="mt-0.5 flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const ItemIcon = item.icon;
                      const currentNormalized = normalize(pathname);
                      const isSameRoute = currentNormalized === item.url;
                      const isItemActive =
                        isSameRoute && activeSettingsTab === item.id;
                      return (
                        <SidebarMenuItem key={`${item.url}:${item.id}`}>
                          <SidebarMenuButton
                            asChild
                            className={cn(
                              "relative h-7 rounded-[5px] font-normal text-[13px]",
                              isCollapsedDesktop
                                ? "mx-auto size-7 justify-center px-0"
                                : "px-2"
                            )}
                            isActive={isItemActive}
                            tooltip={item.title}
                          >
                            <Link
                              onClick={(event) => {
                                if (isSameRoute) {
                                  event.preventDefault();
                                  window.dispatchEvent(
                                    new CustomEvent("admin:settings-tab", {
                                      detail: { url: item.url, tab: item.id },
                                    })
                                  );
                                }
                                handleNavigate();
                              }}
                              search={{ tab: item.id }}
                              to={item.url}
                            >
                              <ItemIcon className="size-3.5 shrink-0 opacity-75" />
                              {isCollapsedDesktop ? (
                                <span className="sr-only">{item.title}</span>
                              ) : (
                                <span className="truncate">{item.title}</span>
                              )}
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </div>
                </SidebarGroup>
              ))
            : isCollapsedDesktop
              ? navs.map((nav) => (
                  <SidebarMenuItem className="py-0.5" key={getNavGroupKey(nav)}>
                    {renderCollapsedItem(nav)}
                  </SidebarMenuItem>
                ))
              : navs.map((nav) => {
                  const NavIcon = nav.icon;
                  const groupKey = getNavGroupKey(nav);

                  if (!hasChildren(nav)) {
                    return (
                      <SidebarMenuItem className="mb-0.5" key={groupKey}>
                        <SidebarMenuButton
                          asChild={Boolean(nav.url)}
                          className="relative h-7 rounded-[5px] px-2 font-normal text-[13px]"
                          isActive={isGroupActive(nav)}
                          tooltip={nav.title}
                        >
                          {nav.url ? (
                            <Link onClick={handleNavigate} to={nav.url}>
                              {NavIcon ? (
                                <NavIcon className="size-3.5 opacity-75" />
                              ) : null}
                              <span>{nav.title}</span>
                            </Link>
                          ) : (
                            <>
                              {NavIcon ? (
                                <NavIcon className="size-3.5 opacity-75" />
                              ) : null}
                              <span>{nav.title}</span>
                            </>
                          )}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }

                  const isOpen = openGroups[groupKey] ?? false;
                  const groupId = `${groupIdPrefix}-${navs.indexOf(nav)}`;
                  return (
                    <SidebarGroup className="mt-2 p-0" key={groupKey}>
                      <button
                        aria-controls={groupId}
                        aria-expanded={isOpen}
                        className={cn(
                          "flex h-6 w-full items-center gap-1 rounded-[5px] px-2 text-left font-medium text-[11.5px] text-sidebar-foreground/55 transition-colors hover:text-sidebar-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isGroupActive(nav) && "text-sidebar-foreground/80"
                        )}
                        onClick={() =>
                          setOpenGroups((current) => ({
                            ...current,
                            [groupKey]: !isOpen,
                          }))
                        }
                        type="button"
                      >
                        <span className="min-w-0 truncate">{nav.title}</span>
                        <ChevronDown
                          className={cn(
                            "admin-sidebar-chevron size-3 shrink-0 opacity-65",
                            !isOpen && "-rotate-90"
                          )}
                        />
                      </button>
                      <div
                        className="admin-sidebar-group-motion"
                        data-open={isOpen}
                        id={groupId}
                      >
                        <div className="admin-sidebar-group-motion__inner">
                          <SidebarGroupContent
                            aria-hidden={!isOpen}
                            inert={!isOpen}
                          >
                            <div className="mt-0.5 flex flex-col gap-0.5">
                              {nav.items.map((item) => {
                                const ItemIcon = item.icon;
                                return (
                                  <SidebarMenuItem key={item.url || item.title}>
                                    <SidebarMenuButton
                                      asChild
                                      className="relative h-7 rounded-[5px] px-2 font-normal text-[13px]"
                                      isActive={Boolean(
                                        item.url && isActiveUrl(item.url)
                                      )}
                                    >
                                      <Link
                                        onClick={handleNavigate}
                                        to={item.url || "/dashboard"}
                                      >
                                        {ItemIcon ? (
                                          <ItemIcon className="size-3.5 opacity-75" />
                                        ) : null}
                                        <span>{item.title}</span>
                                      </Link>
                                    </SidebarMenuButton>
                                  </SidebarMenuItem>
                                );
                              })}
                            </div>
                          </SidebarGroupContent>
                        </div>
                      </div>
                    </SidebarGroup>
                  );
                })}
        </SidebarMenu>
      </SidebarContent>

      <SidebarFooter className="border-sidebar-border/60 border-t px-2 py-1.5">
        <div
          className={cn(
            "admin-sidebar-footer-tools flex items-center gap-0.5",
            isCollapsedDesktop ? "flex-col justify-center" : "justify-between"
          )}
        >
          <div
            className={cn(
              "flex items-center gap-0.5",
              isCollapsedDesktop && "flex-col"
            )}
          >
            <LanguageSwitch />
            <TimezoneSwitch />
            <AdminThemeSwitch />
          </div>
          {!isCollapsedDesktop && (
            <span className="truncate pr-1 font-mono text-[11px] text-sidebar-foreground/45 tabular-nums">
              v{packageJson.version}
            </span>
          )}
        </div>
      </SidebarFooter>
      <SidebarRail
        aria-label={t("accessibility.toggleSidebar", "Toggle sidebar")}
        title={t("accessibility.toggleSidebar", "Toggle sidebar")}
      />
    </Sidebar>
  );
}
