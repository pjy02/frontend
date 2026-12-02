import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { LayoutGrid, MessageSquareMore, Server, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

interface MobileTabItem {
  key: string;
  to: string;
  label: string;
  icon: typeof LayoutGrid;
  match: (pathname: string) => boolean;
}

/**
 * Sticky bottom navigation bar shown exclusively on mobile viewports (< md).
 * Gives thumb-friendly access to the 4 core operational hubs without opening the drawer.
 */
export function MobileTabBar() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { t } = useTranslation("menu");

  const tabs: MobileTabItem[] = [
    {
      key: "overview",
      to: "/dashboard",
      label: t("Dashboard", "Dashboard"),
      icon: LayoutGrid,
      match: (path) => path === "/dashboard" || path === "/dashboard/",
    },
    {
      key: "network",
      to: "/dashboard/servers",
      label: t("Server Management", "Servers"),
      icon: Server,
      match: (path) =>
        path.startsWith("/dashboard/servers") ||
        path.startsWith("/dashboard/nodes") ||
        path.startsWith("/dashboard/subscribe"),
    },
    {
      key: "tickets",
      to: "/dashboard/ticket",
      label: t("Ticket Management", "Tickets"),
      icon: MessageSquareMore,
      match: (path) => path.startsWith("/dashboard/ticket"),
    },
    {
      key: "users",
      to: "/dashboard/user",
      label: t("User Management", "Users"),
      icon: Users,
      match: (path) => path.startsWith("/dashboard/user"),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="admin-mobile-tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-border border-t bg-card/95 backdrop-blur-md md:hidden"
    >
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        const Icon = tab.icon;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center justify-center gap-0.5 py-2 font-medium text-[10.5px] transition-colors",
              active
                ? "text-[var(--admin-brand-fg)]"
                : "text-muted-foreground hover:text-foreground"
            )}
            key={tab.key}
            to={tab.to}
          >
            {active ? (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2px] w-7 rounded-full bg-[var(--admin-brand)]"
              />
            ) : null}
            <Icon className="size-[17px]" strokeWidth={active ? 1.9 : 1.5} />
            <span className="max-w-[72px] truncate leading-tight">
              {tab.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
