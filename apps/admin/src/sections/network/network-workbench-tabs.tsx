import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { FileCode2, GitFork, Server } from "lucide-react";
import { useTranslation } from "react-i18next";

export type NetworkWorkbenchTab = "servers" | "nodes" | "subscribe";

export function NetworkWorkbenchTabs({ className }: { className?: string }) {
  const { t } = useTranslation(["servers", "nodes", "subscribe", "menu"]);
  const pathname = useLocation({ select: (location) => location.pathname });

  const tabs: Array<{
    key: NetworkWorkbenchTab;
    to: string;
    label: string;
    icon: typeof Server;
    active: boolean;
  }> = [
    {
      key: "servers",
      to: "/dashboard/servers",
      label: t("menu:Server Management", "Servers"),
      icon: Server,
      active: pathname.startsWith("/dashboard/servers"),
    },
    {
      key: "nodes",
      to: "/dashboard/nodes",
      label: t("menu:Node Management", "Nodes"),
      icon: GitFork,
      active: pathname.startsWith("/dashboard/nodes"),
    },
    {
      key: "subscribe",
      to: "/dashboard/subscribe",
      label: t("menu:Subscription Config", "Subscribe"),
      icon: FileCode2,
      active: pathname.startsWith("/dashboard/subscribe"),
    },
  ];

  return (
    <nav
      aria-label="Network workspace switcher"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-[6px] border border-border bg-muted/40 p-0.5",
        className
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Link
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 font-medium text-[12px] transition-colors",
              tab.active
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            key={tab.key}
            to={tab.to}
          >
            <Icon className="size-3.5 opacity-80" strokeWidth={1.6} />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
