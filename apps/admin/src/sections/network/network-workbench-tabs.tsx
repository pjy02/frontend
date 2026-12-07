import { Link, useLocation, useSearch } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import type React from "react";
import { useTranslation } from "react-i18next";
import { useNode } from "@/stores/node";
import { useServer } from "@/stores/server";
import "./network-workspace.css";

export type NetworkWorkbenchTab =
  | "servers"
  | "nodes"
  | "subscribe"
  | "multiplier";

export function NetworkWorkbenchTabs({
  className,
  serverCount,
  nodeCount,
}: {
  className?: string;
  serverCount?: number;
  nodeCount?: number;
}) {
  const { t } = useTranslation(["servers", "nodes", "subscribe", "menu"]);
  const pathname = useLocation({ select: (location) => location.pathname });
  const search = useSearch({
    strict: false,
    structuralSharing: false,
  }) as Record<string, unknown>;
  const { servers: storeServersList } = useServer();
  const { nodes: storeNodesList } = useNode();
  const storeServers = storeServersList.length;
  const storeNodes = storeNodesList.length;

  const resolvedServers = serverCount ?? storeServers;
  const resolvedNodes = nodeCount ?? storeNodes;
  const isMultiplier =
    pathname.startsWith("/dashboard/servers") && search?.tab === "multiplier";

  const tabs: Array<{
    key: NetworkWorkbenchTab;
    to: string;
    search?: Record<string, unknown>;
    label: string;
    count?: number;
    active: boolean;
  }> = [
    {
      key: "servers",
      to: "/dashboard/servers",
      search: undefined,
      label: t("servers:workbench.tabServers", "Servers"),
      count: resolvedServers > 0 ? resolvedServers : undefined,
      active: pathname.startsWith("/dashboard/servers") && !isMultiplier,
    },
    {
      key: "nodes",
      to: "/dashboard/nodes",
      search: undefined,
      label: t("servers:workbench.tabNodes", "Node Routes"),
      count: resolvedNodes > 0 ? resolvedNodes : undefined,
      active: pathname.startsWith("/dashboard/nodes"),
    },
    {
      key: "subscribe",
      to: "/dashboard/subscribe",
      search: undefined,
      label: t("servers:workbench.tabSubscribe", "Subscriptions"),
      active: pathname.startsWith("/dashboard/subscribe"),
    },
    {
      key: "multiplier",
      to: "/dashboard/servers",
      search: { tab: "multiplier" },
      label: t("servers:workbench.tabMultiplier", "Multiplier"),
      active: isMultiplier,
    },
  ];

  return (
    <nav
      aria-label="Network workspace switcher"
      className={cn("inline-flex flex-wrap items-center gap-1", className)}
    >
      {tabs.map((tab) => (
        <Link
          aria-current={tab.active ? "page" : undefined}
          className={cn("v2-subtab", tab.active && "is-active")}
          key={tab.key}
          search={tab.search as never}
          to={tab.to}
        >
          <span>{tab.label}</span>
          {tab.count !== undefined ? (
            <span className="font-mono text-[10.5px] tabular-nums opacity-65">
              {tab.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

export function NetworkViewBar({
  actions,
  serverCount,
  nodeCount,
  className,
}: {
  actions?: React.ReactNode;
  serverCount?: number;
  nodeCount?: number;
  className?: string;
}) {
  const { t } = useTranslation("servers");

  return (
    <header className={cn("v2-viewbar", className)}>
      <div className="network-viewbar__navigation flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="network-viewbar__label mr-1.5 font-semibold text-[12.5px] text-foreground tracking-[-0.015em]">
          {t("workbench.network", "Network")}
        </span>
        <NetworkWorkbenchTabs nodeCount={nodeCount} serverCount={serverCount} />
      </div>
      {actions ? (
        <div className="network-viewbar__actions flex shrink-0 flex-wrap items-center gap-1.5">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

export function NetworkWorkspace({
  children,
  className,
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("network-workspace v2-workspace v2-view-enter", className)}
    >
      {children}
    </div>
  );
}
