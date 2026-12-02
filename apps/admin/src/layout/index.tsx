import { Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@workspace/ui/components/sidebar";
import { TablePreferencesProvider } from "@workspace/ui/composed/pro-table/view-preferences";
import { getCookie } from "@workspace/ui/lib/cookies";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminPageTransition } from "@/components/page-transition";
import { AdminRouteContent } from "@/components/route-content";
import { useGlobalStore } from "@/stores/global";
import { MobileTabBar } from "@/ui/mobile-tab-bar";
import { AdminSearch } from "./admin-search";
import { findNavByUrl, useNavs } from "./navs";
import { SidebarLeft } from "./sidebar-left";

export default function DashboardLayout() {
  const { t } = useTranslation("components");
  const { common } = useGlobalStore();
  const navs = useNavs();
  // Navigation intent may precede lazy code. Key motion/preferences by the
  // actually rendered match, not by an URL whose content is still preparing.
  const pathname = useRouterState({
    select: (state) =>
      state.matches.at(-1)?.pathname ?? state.location.pathname,
  });
  const router = useRouter();
  const historyReturn = useRef(false);
  useEffect(
    () =>
      router.history.subscribe(({ action }) => {
        historyReturn.current = ["BACK", "FORWARD", "GO"].includes(action.type);
      }),
    [router]
  );
  const accountId = useGlobalStore((state) => state.user?.id);
  const mainRef = useRef<HTMLElement>(null);
  const routeWorkspaceRoot = [
    "/dashboard/servers",
    "/dashboard/product",
    "/dashboard/user",
  ].find((root) => pathname === root || pathname.startsWith(`${root}/`));
  const pageTransitionKey = routeWorkspaceRoot ?? pathname;
  const previousPage = useRef(pageTransitionKey);
  const [open, setOpen] = useState(() => {
    const sidebarState = getCookie("sidebar_state");
    return sidebarState === undefined ? true : sidebarState === "true";
  });

  const activeNavTitle =
    findNavByUrl(navs, pathname).at(-1)?.title ||
    common.site.site_name ||
    "PPanel";

  const handleContentReady = () => {
    if (previousPage.current === pageTransitionKey) {
      return;
    }
    previousPage.current = pageTransitionKey;
    // History restoration and a route-owned workspace keep their own focus/scroll.
    if (
      historyReturn.current ||
      document.querySelector('[role="dialog"][data-state="open"]')
    )
      return;
    mainRef.current?.focus({
      preventScroll: true,
    });
  };

  return (
    <TablePreferencesProvider
      value={{
        accountKey: accountId === undefined ? null : String(accountId),
        pageKey: pathname,
        variant: "linear",
      }}
    >
      <SidebarProvider
        className="admin-shell"
        onOpenChange={setOpen}
        open={open}
        style={
          {
            "--sidebar-width": "14rem",
            "--sidebar-width-icon": "3.25rem",
          } as CSSProperties
        }
      >
        <button
          className="admin-skip-link"
          onClick={() => mainRef.current?.focus({ preventScroll: true })}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") {
              return;
            }
            event.preventDefault();
            mainRef.current?.focus({ preventScroll: true });
          }}
          type="button"
        >
          {t("accessibility.skipToContent", "Skip to main content")}
        </button>
        <SidebarLeft />
        <SidebarInset className="admin-main relative flex-grow overflow-x-clip">
          <div className="admin-mobile-bar flex h-11 items-center justify-between gap-2 border-border border-b bg-card px-3 md:hidden">
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger
                aria-label={t("accessibility.toggleSidebar", "Toggle sidebar")}
                className="size-7 rounded-[5px] text-muted-foreground hover:text-foreground"
              />
              <span className="truncate font-medium text-[13px] text-foreground">
                {activeNavTitle}
              </span>
            </div>
            <AdminSearch enableShortcut={false} variant="icon" />
          </div>
          <main
            className="admin-content flex-grow pb-16 outline-none md:pb-0"
            id="admin-main-content"
            ref={mainRef}
            tabIndex={-1}
          >
            <AdminPageTransition
              onReady={handleContentReady}
              skip={historyReturn.current}
              transitionKey={pageTransitionKey}
              waitForContent
            >
              <AdminRouteContent>
                <Outlet />
              </AdminRouteContent>
            </AdminPageTransition>
          </main>
          <MobileTabBar />
        </SidebarInset>
      </SidebarProvider>
    </TablePreferencesProvider>
  );
}
