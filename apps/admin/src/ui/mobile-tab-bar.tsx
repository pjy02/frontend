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
 * Matches the 4-tab mobile shell from PPanel Admin V2 Prototype.
 */
export function MobileTabBar() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { t } = useTranslation("menu");

  const tabs: MobileTabItem[] = [
    {
      key: "overview",
      to: "/dashboard",
      label: t("Mobile Overview", "Overview"),
      icon: LayoutGrid,
      match: (path) => path === "/dashboard" || path === "/dashboard/",
    },
    {
      key: "network",
      to: "/dashboard/servers",
      label: t("Mobile Network", "Network"),
      icon: Server,
      match: (path) =>
        path.startsWith("/dashboard/servers") ||
        path.startsWith("/dashboard/nodes") ||
        path.startsWith("/dashboard/subscribe"),
    },
    {
      key: "tickets",
      to: "/dashboard/ticket",
      label: t("Mobile Tickets", "Tickets"),
      icon: MessageSquareMore,
      match: (path) => path.startsWith("/dashboard/ticket"),
    },
    {
      key: "users",
      to: "/dashboard/user",
      label: t("Mobile Users", "Users"),
      icon: Users,
      match: (path) => path.startsWith("/dashboard/user"),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="admin-mobile-tabbar fixed inset-x-0 bottom-0 z-40 grid h-[52px] grid-cols-4 border-border border-t bg-[var(--admin-glass)] backdrop-blur-md md:hidden"
    >
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        const Icon = tab.icon;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "v2-press relative flex flex-col items-center justify-center gap-0.5 font-medium text-[10.5px] transition-colors",
              active
                ? "font-semibold text-[var(--admin-brand-fg)]"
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
            <Icon className="size-[16px]" strokeWidth={active ? 1.9 : 1.5} />
            <span className="max-w-[72px] truncate leading-tight">
              {tab.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
