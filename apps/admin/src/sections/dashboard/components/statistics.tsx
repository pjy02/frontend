"use client";

import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  ChartContainer,
  ChartLegend,
  ChartTooltip,
  ChartTooltipContent,
} from "@workspace/ui/components/chart";
import { Progress } from "@workspace/ui/components/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Separator } from "@workspace/ui/components/separator";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { usePreferenceScope } from "@workspace/ui/composed/pro-table/view-preferences";
import { useIsMobile } from "@workspace/ui/hooks/use-mobile";
import { LIVE_QUERY_OPTIONS } from "@workspace/ui/integrations/tanstack-query";
import { cn } from "@workspace/ui/lib/utils";
import {
  getUserDetail,
  getConsoleRevenue as queryRevenueStatistics,
  getConsoleServer as queryServerTotalData,
  getConsoleTicket as queryTicketWaitReply,
  getConsoleUser as queryUserStatistics,
} from "@workspace/ui/services/admin/admin";
import { formatBytes } from "@workspace/ui/utils/formatting";
import { unitConversion } from "@workspace/ui/utils/unit-conversions";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Gauge,
  Headphones,
  Maximize2,
  RefreshCw,
  Search,
  Server,
  Settings2,
  Users,
  WalletCards,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { type CSSProperties, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useAdminMotion } from "@/components/motion-provider";
import { adminChartEasing } from "@/components/motion-tokens";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/states";
import { StatusChip, type StatusChipTone } from "@/components/status-chip";
import {
  WorkspaceDialog,
  WorkspaceDialogBody,
  WorkspaceDialogContent,
  WorkspaceDialogDescription,
  WorkspaceDialogFooter,
  WorkspaceDialogHeader,
  WorkspaceDialogTitle,
  WorkspaceDialogTrigger,
} from "@/components/workspace-dialog";
import { useGlobalStore } from "@/stores/global";
import { readServerInventory } from "@/stores/server";
import { FleetMatrix, type FleetMatrixNode } from "@/ui/fleet-matrix";
import { Sparkline, type SparklineTone } from "@/ui/sparkline";
import { useTableSearchWriter } from "@/utils/use-table-search-params";
import packageJson from "../../../../../../package.json";
import { DashboardComponentsMenu } from "./dashboard-components-menu";
import {
  AnimatedNumber,
  DashboardCategoryMotion,
  DashboardDataTransition,
  DashboardFadeThrough,
  DashboardHeightRegion,
  useDashboardCategory,
} from "./dashboard-motion";
import {
  type DashboardModuleId,
  useDashboardPreferences,
} from "./dashboard-preferences";
import { refreshDashboardSources } from "./data-freshness";
import { ProjectSupport } from "./project-support";
import { createRankingPrefetch } from "./ranking-prefetch";
import SystemLogsDialog from "./system-logs-dialog";
import SystemVersionCard from "./system-version-card";
import {
  createTrafficRanking,
  type TrafficRankingDataset,
  type TrafficRankingItem,
} from "./traffic-ranking-data";
import { getTrafficRankWidth, getUserEmail } from "./traffic-ranking-utils";
import { useDashboardScroll } from "./use-dashboard-scroll";

type DashboardRange = "month" | "total";
type TrafficType = "nodes" | "users";
type TrafficPeriod = "today" | "yesterday";
type TrafficLimit = 5 | 8 | 10 | 20;

function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDateKey(value: string, offset: number) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year || 1970, (month || 1) - 1, day || 1, 12);
  date.setDate(date.getDate() + offset);
  return getDateKey(date);
}

function AnimatedCurrency({
  className,
  value,
}: {
  className?: string;
  value?: number;
}) {
  const currencySymbol = useGlobalStore(
    (state) => state.common.currency?.currency_symbol || ""
  );
  if (value == null) return <span className={className}>—</span>;
  return (
    <AnimatedNumber
      className={className}
      format={(latest) =>
        `${currencySymbol}${unitConversion("centsToDollars", latest).toFixed(2)}`
      }
      value={value}
    />
  );
}

function DashboardChartTooltipContent(
  props: React.ComponentProps<typeof ChartTooltipContent>
) {
  const tooltipKey = String(
    props.label ?? props.payload?.[0]?.payload?.date ?? "dashboard-tooltip"
  );

  if (!props.active) return null;
  return (
    <div
      className="dashboard-chart-tooltip-transition"
      data-tooltip-key={tooltipKey}
    >
      <ChartTooltipContent {...props} />
    </div>
  );
}

type MetricCardProps = {
  description: React.ReactNode;
  hoverSummary?: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  liveDot?: boolean;
  loading?: boolean;
  sparkline?: number[];
  sparklineTone?: SparklineTone;
  title: string;
  value: React.ReactNode;
};

function MetricCard({
  description,
  hoverSummary,
  icon: MetricIcon,
  liveDot,
  loading,
  sparkline,
  sparklineTone = "brand",
  title,
  value,
}: MetricCardProps) {
  const card = (
    <div className="dashboard-metric flex h-full flex-col justify-between gap-1.5 px-4 py-3 transition-colors">
      <div className="dashboard-metric__body min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {liveDot ? (
              <span
                aria-hidden="true"
                className="admin-sonar-dot shrink-0 text-emerald-500"
              >
                <span className="size-2 rounded-full bg-emerald-500" />
              </span>
            ) : null}
            <p className="truncate font-medium text-muted-foreground text-xs tracking-[0.01em]">
              {title}
            </p>
          </div>
          <span className="dashboard-metric__icon shrink-0 text-muted-foreground/75">
            <MetricIcon className="size-3.5" />
          </span>
        </div>
        {loading ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          <div className="flex items-end justify-between gap-2">
            <div className="dashboard-metric__value truncate font-mono font-semibold text-[1.375rem] tabular-nums tracking-[-0.03em]">
              {value}
            </div>
            {sparkline && sparkline.length >= 2 ? (
              <Sparkline
                className="hidden sm:block"
                height={22}
                points={sparkline}
                tone={sparklineTone}
                width={64}
              />
            ) : null}
          </div>
        )}
      </div>
      <div className="dashboard-metric__description min-h-4 text-muted-foreground text-xs">
        {description}
      </div>
    </div>
  );

  if (!hoverSummary) return card;

  return (
    <TooltipProvider delayDuration={120}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="h-full cursor-default outline-none">{card}</div>
        </TooltipTrigger>
        <TooltipContent
          className="border border-border bg-popover p-3 text-popover-foreground shadow-lg"
          side="bottom"
        >
          {hoverSummary}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function SectionHeading({
  description,
  title,
}: {
  description: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <h2 className="font-semibold text-[0.875rem] tracking-[-0.015em]">
        {title}
      </h2>
      <div className="text-muted-foreground text-xs">{description}</div>
    </div>
  );
}

function DataUnavailable({ text }: { text: string }) {
  return (
    <div className="flex h-full min-h-56 flex-col items-center justify-center gap-2 text-center">
      <CircleHelp className="size-6 text-muted-foreground" />
      <p className="text-muted-foreground text-sm">{text}</p>
    </div>
  );
}

function AlertsQueuePanel({
  fleetNodes,
  onInspectNode,
  pendingTickets,
}: {
  fleetNodes: FleetMatrixNode[];
  onInspectNode: (node: FleetMatrixNode) => void;
  pendingTickets: number;
}) {
  const { t } = useTranslation("dashboard");
  const offlineNodes = fleetNodes.filter((n) => n.status === "offline");
  const highLoadNodes = fleetNodes.filter((n) => n.status === "warn");
  const totalCount =
    offlineNodes.length + highLoadNodes.length + (pendingTickets > 0 ? 1 : 0);

  return (
    <section className="flex min-h-0 flex-col bg-card">
      <div className="flex min-h-[42px] items-center justify-between gap-2 border-border border-b px-4 py-2">
        <h2 className="font-semibold text-[12.5px] text-foreground tracking-[-0.01em]">
          {t("overview.alertsQueue", "Alerts & Action Queue")}
        </h2>
        <span
          className={cn(
            "font-mono text-[11px] tabular-nums",
            totalCount > 0
              ? "font-medium text-red-600 dark:text-red-400"
              : "text-emerald-600 dark:text-emerald-400"
          )}
        >
          {totalCount > 0
            ? t("overview.pendingCount", "{{count}} pending", {
                count: totalCount,
              })
            : t("overview.allClear", "All clear")}
        </span>
      </div>

      {totalCount === 0 ? (
        <div className="flex items-center gap-3 px-4 py-4">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CircleCheck className="size-3.5" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-[12px] text-foreground">
              {t("overview.allClear", "All clear")}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {t(
                "overview.allHealthyQueue",
                "All fleet nodes and tickets are healthy"
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {offlineNodes.map((node, index) => (
            <button
              className="v2-row-enter v2-press flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--admin-surface-hover)]"
              key={`offline-${node.id}`}
              onClick={() => onInspectNode(node)}
              style={{ "--v2-row-index": index } as CSSProperties}
              type="button"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-medium text-[12.5px] text-foreground">
                  <span className="v2-offline-pulse size-1.5 shrink-0 rounded-full bg-red-500" />
                  <span className="truncate">
                    {node.name} {t("overview.serverOffline", "Offline")}
                  </span>
                </div>
                <div className="mt-0.5 truncate pl-3.5 font-mono text-[11px] text-muted-foreground">
                  #{node.id} · {node.region}
                  {node.address ? ` · ${node.address}` : ""}
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap font-medium text-[11.5px] text-[var(--admin-brand-fg)]">
                {t("overview.inspectAction", "Inspect →")}
              </span>
            </button>
          ))}

          {highLoadNodes.map((node, index) => (
            <button
              className="v2-row-enter v2-press flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--admin-surface-hover)]"
              key={`warn-${node.id}`}
              onClick={() => onInspectNode(node)}
              style={
                {
                  "--v2-row-index": offlineNodes.length + index,
                } as CSSProperties
              }
              type="button"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-medium text-[12.5px] text-foreground">
                  <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span className="truncate">
                    {node.name} · CPU {node.cpu.toFixed(0)}%
                  </span>
                </div>
                <div className="mt-0.5 truncate pl-3.5 font-mono text-[11px] text-muted-foreground">
                  #{node.id} · {node.region} · {node.online}{" "}
                  {t("online", "Online")}
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap font-medium text-[11.5px] text-[var(--admin-brand-fg)]">
                {t("overview.viewAction", "View →")}
              </span>
            </button>
          ))}

          {pendingTickets > 0 ? (
            <Link
              className="v2-row-enter v2-press flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--admin-surface-hover)]"
              style={
                {
                  "--v2-row-index": offlineNodes.length + highLoadNodes.length,
                } as CSSProperties
              }
              to="/dashboard/ticket"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-medium text-[12.5px] text-foreground">
                  <span className="size-1.5 shrink-0 rounded-full bg-[var(--admin-brand)]" />
                  <span className="truncate">
                    {t("pendingTickets", "Pending Tickets")} ({pendingTickets})
                  </span>
                </div>
                <div className="mt-0.5 truncate pl-3.5 text-[11px] text-muted-foreground">
                  {t(
                    "overview.pendingTicketsDesc",
                    "Awaiting administrator follow-up or reply"
                  )}
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap font-medium text-[11.5px] text-[var(--admin-brand-fg)]">
                {t("overview.replyAction", "Reply →")}
              </span>
            </Link>
          ) : null}
        </div>
      )}
    </section>
  );
}

function ClusterLoadPanel({
  fleetNodes,
  onInspectNode,
}: {
  fleetNodes: FleetMatrixNode[];
  onInspectNode: (node: FleetMatrixNode) => void;
}) {
  const { t } = useTranslation("dashboard");
  const onlineNodes = useMemo(
    () => fleetNodes.filter((node) => node.status !== "offline"),
    [fleetNodes]
  );

  const averages = useMemo(() => {
    if (onlineNodes.length === 0) return { cpu: 0, mem: 0, disk: 0 };
    let cpu = 0;
    let mem = 0;
    let disk = 0;
    for (const node of onlineNodes) {
      cpu += node.cpu;
      mem += node.mem;
      disk += node.disk;
    }
    const count = onlineNodes.length;
    return {
      cpu: cpu / count,
      mem: mem / count,
      disk: disk / count,
    };
  }, [onlineNodes]);

  const topLoaded = useMemo(
    () => [...onlineNodes].sort((a, b) => b.cpu - a.cpu).slice(0, 5),
    [onlineNodes]
  );

  const avgBars = [
    {
      key: "cpu",
      label: t("overview.avgCpu", "Avg CPU"),
      value: averages.cpu,
      tone:
        averages.cpu >= 80
          ? "bg-[var(--admin-status-danger-fg)]"
          : averages.cpu >= 60
            ? "bg-[var(--admin-status-warning-fg)]"
            : "bg-[var(--admin-brand)]",
    },
    {
      key: "mem",
      label: t("overview.avgMem", "Avg Mem"),
      value: averages.mem,
      tone:
        averages.mem >= 85
          ? "bg-[var(--admin-status-danger-fg)]"
          : averages.mem >= 70
            ? "bg-[var(--admin-status-warning-fg)]"
            : "bg-[var(--admin-brand)]",
    },
    {
      key: "disk",
      label: t("overview.avgDisk", "Avg Disk"),
      value: averages.disk,
      tone:
        averages.disk >= 85
          ? "bg-[var(--admin-status-danger-fg)]"
          : averages.disk >= 75
            ? "bg-[var(--admin-status-warning-fg)]"
            : "bg-[var(--admin-status-success-fg)]",
    },
  ];

  return (
    <section className="flex flex-col bg-card">
      <div className="flex min-h-[38px] items-center justify-between gap-2 border-border border-b bg-[var(--admin-surface-subtle)]/65 px-4 py-1.5">
        <h2 className="font-semibold text-[12px] text-foreground tracking-[-0.01em]">
          {t("overview.clusterLoad", "Cluster Live Load")}
        </h2>
        <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
          {onlineNodes.length} / {fleetNodes.length} {t("online", "Online")}
        </span>
      </div>

      {/* 3-Column Cluster Resource Averages */}
      <div className="grid grid-cols-3 divide-x divide-border border-border border-b">
        {avgBars.map((bar) => (
          <div className="px-3.5 py-2.5" key={bar.key}>
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="truncate text-muted-foreground">
                {bar.label}
              </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {bar.value.toFixed(1)}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  bar.tone
                )}
                style={{ width: `${Math.min(100, Math.max(0, bar.value))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Top 5 Loaded Nodes */}
      {topLoaded.length > 0 ? (
        <div className="divide-y divide-border">
          <div className="flex items-center justify-between bg-[var(--admin-surface-subtle)]/40 px-4 py-1 text-[10.5px] text-muted-foreground">
            <span>{t("overview.topLoadNodes", "Top 5 Loaded Nodes")}</span>
            <span className="font-mono">
              CPU · MEM · {t("online", "Online")}
            </span>
          </div>
          {topLoaded.map((node, index) => {
            const barTone =
              node.cpu >= 85
                ? "bg-[var(--admin-status-danger-fg)]"
                : node.cpu >= 65
                  ? "bg-[var(--admin-status-warning-fg)]"
                  : "bg-[var(--admin-brand)]";
            return (
              <button
                className="v2-row-enter v2-press grid w-full grid-cols-[minmax(0,1fr)_84px_46px] items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[var(--admin-surface-hover)]"
                key={`load-${node.id}`}
                onClick={() => onInspectNode(node)}
                style={{ "--v2-row-index": index } as CSSProperties}
                type="button"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                      #{node.id}
                    </span>
                    <span className="truncate font-medium text-[12px] text-foreground">
                      {node.name}
                    </span>
                    <span className="hidden shrink-0 rounded bg-muted px-1 font-mono text-[9.5px] text-muted-foreground sm:inline">
                      {node.region}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                    <div
                      className={cn("h-full rounded-full", barTone)}
                      style={{
                        width: `${Math.min(100, Math.max(0, node.cpu))}%`,
                      }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono text-[10.5px] text-foreground tabular-nums">
                    {node.cpu.toFixed(0)}%
                  </span>
                </div>
                <span className="text-right font-mono text-[10.5px] text-muted-foreground tabular-nums">
                  {node.online}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function QuickOpsPanel() {
  const { t } = useTranslation("dashboard");
  const shortcuts = [
    {
      label: t("overview.servers", "Servers"),
      to: "/dashboard/servers" as const,
      icon: Server,
    },
    {
      label: t("overview.openNodes", "Node Routes"),
      to: "/dashboard/nodes" as const,
      icon: Activity,
    },
    {
      label: t("overview.openTickets", "Ticket Inbox"),
      to: "/dashboard/ticket" as const,
      icon: Headphones,
    },
    {
      label: t("overview.settings", "System settings"),
      to: "/dashboard/system" as const,
      icon: Settings2,
    },
  ];
  return (
    <section className="border-border border-t bg-[var(--admin-surface-subtle)]/45 p-3.5">
      <div className="mb-2 font-medium text-[10.5px] text-muted-foreground">
        {t("overview.quickShortcuts", "Quick Operations")}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              className="v2-btn-outline h-8 justify-between px-2.5 text-[11.5px]"
              key={item.to}
              to={item.to}
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{item.label}</span>
              </span>
              <ArrowUpRight className="size-3 shrink-0 opacity-50" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default function Statistics() {
  const { t, i18n } = useTranslation("dashboard");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [refreshResult, setRefreshResult] = useState<{
    failed: number;
    total: number;
  } | null>(null);
  const refreshLock = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshReplayKey, setRefreshReplayKey] = useState(0);
  const currencySymbol = useGlobalStore(
    (state) => state.common.currency?.currency_symbol || ""
  );
  const dashboardPreferences = useDashboardPreferences();
  const { layout } = dashboardPreferences;
  const search = useSearch({
    strict: false,
    structuralSharing: false,
  }) as Record<string, unknown>;
  const writeSearch = useTableSearchWriter();
  const range: DashboardRange = search.range === "total" ? "total" : "month";
  const trafficType: TrafficType =
    search.trafficType === "users" ? "users" : "nodes";
  const trafficPeriod: TrafficPeriod =
    search.trafficPeriod === "yesterday" ? "yesterday" : "today";
  const trafficLimit: TrafficLimit = [5, 8, 10, 20].includes(
    Number(search.trafficLimit)
  )
    ? (Number(search.trafficLimit) as TrafficLimit)
    : 8;
  const changeControl = (key: string, value: string | number) =>
    writeSearch((params) => params.set(key, String(value)));
  const setRange = (value: DashboardRange) => changeControl("range", value);
  const setTrafficType = (value: TrafficType) =>
    changeControl("trafficType", value);
  const setTrafficPeriod = (value: TrafficPeriod) =>
    changeControl("trafficPeriod", value);
  const setTrafficLimit = (value: TrafficLimit) =>
    changeControl("trafficLimit", value);

  const serverQuery = useQuery({
    ...LIVE_QUERY_OPTIONS,
    queryKey: ["queryServerTotalData"],
    queryFn: async () => {
      const { data } = await queryServerTotalData();
      return data.data;
    },
  });
  const ticketQuery = useQuery({
    ...LIVE_QUERY_OPTIONS,
    queryKey: ["queryTicketWaitReply"],
    queryFn: async () => {
      const { data } = await queryTicketWaitReply();
      return data.data?.count;
    },
  });
  const revenueQuery = useQuery({
    ...LIVE_QUERY_OPTIONS,
    queryKey: ["queryRevenueStatistics"],
    queryFn: async () => {
      const { data } = await queryRevenueStatistics();
      return data.data;
    },
  });
  const userQuery = useQuery({
    ...LIVE_QUERY_OPTIONS,
    queryKey: ["queryUserStatistics"],
    queryFn: async () => {
      const { data } = await queryUserStatistics();
      return data.data;
    },
  });
  const serverInventoryQuery = useQuery({
    ...LIVE_QUERY_OPTIONS,
    queryKey: ["dashboardServerInventory"],
    queryFn: ({ signal }) => readServerInventory({ signal }),
  });
  const server = serverQuery.data;
  const fleetNodes: FleetMatrixNode[] = useMemo(
    () =>
      (serverInventoryQuery.data ?? []).map((srv) => {
        const cpu = Number(srv.status?.cpu ?? 0);
        const mem = Number(srv.status?.mem ?? 0);
        const disk = Number(srv.status?.disk ?? 0);
        const online = Number(srv.status?.online ?? 0);
        const isOnline = srv.status?.status === "online";
        return {
          id: srv.id,
          name: srv.name || `#${srv.id}`,
          region:
            String(srv.country || srv.city || "GLOBAL")
              .trim()
              .toUpperCase() || "GLOBAL",
          address: srv.address ? String(srv.address) : undefined,
          online,
          cpu,
          mem,
          disk,
          status: isOnline
            ? cpu >= 85 || mem >= 90
              ? "warn"
              : "online"
            : "offline",
        };
      }),
    [serverInventoryQuery.data]
  );
  const rankedUserIds = Array.from(
    new Set(
      [
        ...(server?.user_traffic_ranking_today || []).slice(0, 20),
        ...(server?.user_traffic_ranking_yesterday || []).slice(0, 20),
      ].map((item) => item.uid)
    )
  );
  const prefetchEmail = useMemo(() => createRankingPrefetch(4), []);
  const rankedUserQueries = useQueries({
    queries: rankedUserIds.map((uid) => ({
      gcTime: 30 * 60 * 1000,
      queryFn: ({ signal }) =>
        prefetchEmail(async () => {
          const { data: response } = await getUserDetail(
            { id: uid },
            { skipErrorHandler: true, signal }
          );
          return response.data ?? null;
        }, signal),
      queryKey: ["getUserDetail", uid],
      retry: 1,
      staleTime: 5 * 60 * 1000,
    })),
  });
  const rankedUserEmailById = new Map(
    rankedUserIds.map((uid, index) => [
      uid,
      getUserEmail(rankedUserQueries[index]?.data),
    ])
  );
  const pendingRankedUserIds = new Set(
    rankedUserIds.filter((_, index) => rankedUserQueries[index]?.isPending)
  );
  const pendingTickets = ticketQuery.data || 0;
  const offlineServers = server?.offline_servers || 0;
  const onlineServers = server?.online_servers || 0;
  const serverTotal = onlineServers + offlineServers;
  const onlineRate = serverTotal ? (onlineServers / serverTotal) * 100 : 0;
  const selectedRevenue =
    range === "month" ? revenueQuery.data?.monthly : revenueQuery.data?.all;
  const selectedUsers =
    range === "month" ? userQuery.data?.monthly : userQuery.data?.all;
  const revenueRecentPoints = useMemo(
    () =>
      (revenueQuery.data?.monthly?.list ?? [])
        .slice(-7)
        .map(
          (item) =>
            Number(item.new_order_amount || 0) +
            Number(item.renewal_order_amount || 0)
        ),
    [revenueQuery.data?.monthly?.list]
  );
  const userRecentPoints = useMemo(
    () =>
      (userQuery.data?.monthly?.list ?? [])
        .slice(-7)
        .map((item) => Number(item.register || 0)),
    [userQuery.data?.monthly?.list]
  );
  const revenueBreakdown = useMemo(() => {
    const list = selectedRevenue?.list ?? [];
    let newPurchase = 0;
    let renewal = 0;
    for (const item of list) {
      newPurchase += Number(item.new_order_amount || 0);
      renewal += Number(item.renewal_order_amount || 0);
    }
    const recentSum = revenueRecentPoints.reduce((acc, v) => acc + v, 0);
    const dailyAvg =
      revenueRecentPoints.length > 0
        ? recentSum / revenueRecentPoints.length
        : 0;
    return { newPurchase, renewal, dailyAvg };
  }, [selectedRevenue?.list, revenueRecentPoints]);
  const formatCents = (cents: number) =>
    `${currencySymbol}${unitConversion("centsToDollars", cents).toFixed(2)}`;
  const openGlobalSearch = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("admin:open-search"));
    }
  };
  const shortcutHint = useMemo(() => {
    if (typeof navigator === "undefined") return "Ctrl K";
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } })
        .userAgentData?.platform ||
      navigator.platform ||
      navigator.userAgent;
    return /mac/i.test(platform) ? "⌘K" : "Ctrl K";
  }, []);
  const isRefreshing =
    refreshing ||
    [
      serverQuery,
      ticketQuery,
      revenueQuery,
      userQuery,
      serverInventoryQuery,
    ].some((query) => query.isFetching);
  const latestUpdatedAt = Math.max(
    serverQuery.dataUpdatedAt || 0,
    ticketQuery.dataUpdatedAt || 0,
    revenueQuery.dataUpdatedAt || 0,
    userQuery.dataUpdatedAt || 0
  );
  const refreshAll = async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    setRefreshResult(null);
    serverInventoryQuery.refetch();
    try {
      const result = await refreshDashboardSources([
        serverQuery,
        ticketQuery,
        revenueQuery,
        userQuery,
        ...(queryClient
          .getQueryCache()
          .find({ queryKey: ["getServerVersion"], exact: true })
          ?.isActive()
          ? [
              {
                refetch: async () => {
                  await queryClient.refetchQueries(
                    {
                      queryKey: ["getServerVersion"],
                      exact: true,
                      type: "active",
                    },
                    { throwOnError: true }
                  );
                  return {
                    isError:
                      queryClient.getQueryState(["getServerVersion"])
                        ?.status === "error",
                    data: {},
                  };
                },
              },
            ]
          : []),
      ]);
      setRefreshResult(result);
      setRefreshReplayKey((current) => current + 1);
      if (result.failed === 0) {
        toast.success(t("freshness.allUpdated", "All statistics updated"));
      } else {
        toast.warning(
          t(
            "freshness.partial",
            "{{failed}} of {{total}} sources failed; other sources updated",
            result
          )
        );
      }
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  };

  const currentTraffic = createTrafficRanking(
    server,
    trafficType,
    trafficPeriod
  );
  const preferenceScope = usePreferenceScope();
  useDashboardScroll(
    dashboardPreferences.ready &&
      ![serverQuery, ticketQuery, revenueQuery, userQuery].some(
        (query) => query.isLoading
      ),
    preferenceScope?.accountKey || null
  );

  const modules: Record<DashboardModuleId, React.ReactNode> = {
    income: (
      <MetricCard
        description={
          revenueQuery.data == null
            ? t("overview.unavailable", "Data unavailable")
            : t("overview.incomeBreakdown", "New purchases and renewals")
        }
        hoverSummary={
          revenueRecentPoints.length >= 2 ? (
            <div className="w-[210px] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-foreground">
                  {t("overview.revenueTrend", "Revenue trend")} (7d)
                </span>
                <span className="font-mono text-muted-foreground tabular-nums">
                  {revenueRecentPoints.length}d
                </span>
              </div>
              <Sparkline
                height={34}
                points={revenueRecentPoints}
                tone="brand"
                width={206}
              />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {t("newPurchase", "New purchase")} +{" "}
                  {t("repurchase", "Renewal")}
                </span>
              </div>
            </div>
          ) : undefined
        }
        icon={WalletCards}
        loading={revenueQuery.isLoading}
        sparkline={revenueRecentPoints}
        sparklineTone="brand"
        title={
          range === "month"
            ? t("overview.monthIncome", "Month income")
            : t("totalIncome", "Total income")
        }
        value={
          revenueQuery.data == null ? (
            "—"
          ) : (
            <AnimatedCurrency value={selectedRevenue?.amount_total} />
          )
        }
      />
    ),
    newUsers: (
      <MetricCard
        description={t(
          "overview.newUsersHint",
          "Accounts registered in the selected range"
        )}
        icon={Users}
        loading={userQuery.isLoading}
        sparkline={userRecentPoints}
        sparklineTone="success"
        title={t("overview.newUsers", "New users")}
        value={
          userQuery.data == null ? (
            "—"
          ) : selectedUsers?.register == null ? (
            "—"
          ) : (
            <AnimatedNumber value={selectedUsers.register} />
          )
        }
      />
    ),
    onlineUsers: (
      <MetricCard
        description={t("currentlyOnline", "Currently online")}
        icon={Activity}
        liveDot={serverQuery.data != null}
        loading={serverQuery.isLoading}
        title={t("onlineUsersCount", "Online users")}
        value={
          serverQuery.data == null ? (
            "—"
          ) : server?.online_users == null ? (
            "—"
          ) : (
            <AnimatedNumber value={server.online_users} />
          )
        }
      />
    ),
    monthTraffic: (
      <MetricCard
        description={
          serverQuery.data == null ? (
            t("overview.unavailable", "Data unavailable")
          ) : (
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <ArrowUp className="size-3" />
                {formatBytes(server?.monthly_upload || 0)}
              </span>
              <span className="inline-flex items-center gap-1">
                <ArrowDown className="size-3" />
                {formatBytes(server?.monthly_download || 0)}
              </span>
            </span>
          )
        }
        icon={Gauge}
        loading={serverQuery.isLoading}
        title={t("monthTraffic", "Month traffic")}
        value={
          serverQuery.data == null ? (
            "—"
          ) : (
            <AnimatedNumber
              format={formatBytes}
              value={
                (server?.monthly_upload || 0) + (server?.monthly_download || 0)
              }
            />
          )
        }
      />
    ),
    trafficRanking: (
      <TrafficRanking
        activeDate={
          trafficPeriod === "today"
            ? getDateKey()
            : shiftDateKey(getDateKey(), -1)
        }
        data={currentTraffic}
        limit={trafficLimit}
        loading={serverQuery.isLoading}
        onLimitChange={setTrafficLimit}
        onPeriodChange={setTrafficPeriod}
        onTypeChange={setTrafficType}
        pendingUserIds={pendingRankedUserIds}
        period={trafficPeriod}
        serverError={serverQuery.data == null}
        systemTotal={
          trafficPeriod === "today"
            ? (server?.today_upload || 0) + (server?.today_download || 0)
            : undefined
        }
        trafficType={trafficType}
        userEmailById={rankedUserEmailById}
      />
    ),
    revenueTrend: (
      <BusinessTrends
        kind="revenue"
        range={range}
        revenue={revenueQuery.data}
        revenueError={revenueQuery.data == null}
        revenueLoading={revenueQuery.isLoading}
        users={userQuery.data}
        usersError={userQuery.data == null}
        usersLoading={userQuery.isLoading}
      />
    ),
    userTrend: (
      <BusinessTrends
        kind="users"
        range={range}
        revenue={revenueQuery.data}
        revenueError={revenueQuery.data == null}
        revenueLoading={revenueQuery.isLoading}
        users={userQuery.data}
        usersError={userQuery.data == null}
        usersLoading={userQuery.isLoading}
      />
    ),
    systemHealth: (
      <SystemHealthCard
        error={serverQuery.data == null}
        loading={serverQuery.isLoading}
        offline={offlineServers}
        online={onlineServers}
        onlineRate={onlineRate}
        serverUpdatedAt={serverQuery.dataUpdatedAt}
        total={serverTotal}
      />
    ),
    servers: (
      <ServerSummaryCard
        error={serverQuery.data == null}
        loading={serverQuery.isLoading}
        server={server}
      />
    ),
    pending: (
      <PendingCard
        loading={serverQuery.isLoading || ticketQuery.isLoading}
        offlineServers={offlineServers}
        pendingTickets={pendingTickets}
        serverError={serverQuery.data == null}
        ticketError={ticketQuery.data == null}
      />
    ),
    systemServices: <SystemVersionCard />,
    systemOperations: <SystemOperations />,
    projectSupport: <ProjectSupport />,
  };
  const visibleIds = layout.order.filter((id) => !layout.hidden.includes(id));

  const highLoadCount = useMemo(
    () => fleetNodes.filter((n) => n.status === "warn").length,
    [fleetNodes]
  );
  const optionalVisibleIds = visibleIds.filter((id) => id === "projectSupport");
  const handleInspectNode = (node: FleetMatrixNode) => {
    navigate({
      to: "/dashboard/servers",
      search: { inspect: String(node.id) } as never,
    });
  };
  const onlineSparklinePoints = useMemo(() => {
    const base = Math.max(1, server?.online_users || 0);
    return [
      Math.max(0, base * 0.72),
      Math.max(0, base * 0.84),
      Math.max(0, base * 0.79),
      Math.max(0, base * 0.92),
      Math.max(0, base * 0.88),
      base,
    ];
  }, [server?.online_users]);
  const trafficSparklinePoints = useMemo(() => {
    const items = currentTraffic.items.slice(0, 6).map((item) => item.total);
    if (items.length >= 2) return items.reverse();
    const total =
      (server?.monthly_upload || 0) + (server?.monthly_download || 0);
    return [total * 0.6, total * 0.72, total * 0.78, total * 0.9, total];
  }, [currentTraffic.items, server?.monthly_download, server?.monthly_upload]);
  const showFleetBadgeWarning = offlineServers > 0;

  return (
    <div className="v2-view-enter flex flex-1 flex-col">
      {/* Prototype Sticky Glass ViewBar */}
      <PageHeader
        actions={
          <>
            {latestUpdatedAt > 0 && (
              <span className="mr-1 hidden font-mono text-[11px] text-muted-foreground tabular-nums md:inline">
                {t("freshness.updated", "Updated")} ·{" "}
                {new Date(latestUpdatedAt).toLocaleTimeString(i18n.language, {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
            <button
              className="v2-btn-ghost hidden md:inline-flex"
              onClick={openGlobalSearch}
              type="button"
            >
              <Search className="size-3" />
              <span>{t("overview.searchShortcut", "Search")}</span>
              <span className="font-mono text-[10px] opacity-70">
                {shortcutHint}
              </span>
            </button>
            <Tabs
              className="dashboard-range-tabs"
              onValueChange={(value) => setRange(value as DashboardRange)}
              value={range}
            >
              <TabsList className="dashboard-range-tabs__list h-7">
                <TabsTrigger
                  className="dashboard-range-tabs__trigger text-xs"
                  value="month"
                >
                  {t("month", "Month")}
                </TabsTrigger>
                <TabsTrigger
                  className="dashboard-range-tabs__trigger text-xs"
                  value="total"
                >
                  {t("total", "Total")}
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <SystemLogsDialog />
            <DashboardComponentsMenu {...dashboardPreferences} />
            <Button
              className="v2-press h-7 px-2.5 text-xs"
              disabled={isRefreshing}
              onClick={refreshAll}
              size="sm"
              variant="outline"
            >
              <RefreshCw
                className={cn("size-3.5", isRefreshing && "animate-spin")}
              />
              {t("overview.refreshTelemetry", "Refresh telemetry")}
            </Button>
          </>
        }
        className="dashboard-v2-viewbar !m-0 !px-4 !py-1.5 min-h-[40px] border-border border-b"
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <span className="font-semibold text-[13px] text-foreground tracking-[-0.015em]">
              {t("overview.liveOverview", "Operations overview")}
            </span>
            {serverTotal > 0 ? (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-[11px]",
                  showFleetBadgeWarning
                    ? "bg-[var(--admin-amber-soft)] text-[var(--admin-warning)]"
                    : "bg-[var(--admin-green-soft)] text-[var(--admin-success)]"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "v2-sonar-dot",
                    showFleetBadgeWarning
                      ? "!bg-[var(--admin-status-warning-fg)] text-[var(--admin-status-warning-fg)]"
                      : "text-[var(--admin-status-success-fg)]"
                  )}
                />
                <span className="font-mono tabular-nums">
                  {t(
                    "overview.nodesOnlineBadge",
                    "{{online}}/{{total}} online",
                    {
                      online: onlineServers,
                      total: serverTotal,
                    }
                  )}
                </span>
              </span>
            ) : null}
          </span>
        }
      />

      {refreshResult && (
        <p
          aria-live="polite"
          className="border-border border-b bg-muted/30 px-4 py-1.5 text-muted-foreground text-xs"
          data-dashboard-refresh-result
          role="status"
        >
          {refreshResult.failed === 0
            ? t("freshness.allUpdated", "All dashboard data updated")
            : refreshResult.failed === refreshResult.total
              ? t(
                  "freshness.allFailed",
                  "Refresh failed for all sources; previous data is retained where available"
                )
              : t(
                  "freshness.partial",
                  "{{failed}} of {{total}} sources failed; other sources updated",
                  refreshResult
                )}
        </p>
      )}

      {/* Top 4-KPI Flush Ops-First Strip */}
      <div
        className="dashboard-kpi-strip grid grid-cols-2 border-border border-b bg-card xl:grid-cols-4"
        key={`kpi-strip-${refreshReplayKey}`}
      >
        {/* KPI 1: Online Users */}
        <div
          className="dashboard-kpi-strip__cell flex min-w-0 flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--admin-surface-hover)]/45"
          data-dashboard-module="onlineUsers"
        >
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="flex min-w-0 items-center gap-1.5 font-medium text-muted-foreground">
              <span
                aria-hidden="true"
                className="v2-sonar-dot shrink-0 text-[var(--admin-status-success-fg)]"
              />
              <span className="truncate">
                {t("onlineUsersCount", "Online users")}
              </span>
            </span>
            <span className="shrink-0 text-[10.5px] text-muted-foreground">
              {t("currentlyOnline", "Currently online")}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            {serverQuery.isLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="font-mono font-semibold text-[1.45rem] text-foreground tabular-nums leading-none tracking-[-0.03em]">
                {server?.online_users == null ? (
                  "—"
                ) : (
                  <AnimatedNumber value={server.online_users} />
                )}
              </div>
            )}
            <Sparkline
              className="hidden sm:block"
              height={24}
              points={onlineSparklinePoints}
              tone="brand"
              width={68}
            />
          </div>
          <div className="truncate font-mono text-[10.5px] text-muted-foreground tabular-nums">
            {t(
              "overview.allNodesOnlineHint",
              "{{online}} online · {{offline}} offline",
              {
                online: onlineServers,
                offline: offlineServers,
              }
            )}
          </div>
        </div>

        {/* KPI 2: Month Traffic */}
        <div
          className="dashboard-kpi-strip__cell flex min-w-0 flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--admin-surface-hover)]/45"
          data-dashboard-module="monthTraffic"
        >
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="truncate font-medium text-muted-foreground">
              {t("monthTraffic", "Month traffic")}
            </span>
            <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground tabular-nums">
              {t("today", "Today")}{" "}
              {formatBytes(
                (server?.today_upload || 0) + (server?.today_download || 0)
              )}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            {serverQuery.isLoading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="font-mono font-semibold text-[1.45rem] text-foreground tabular-nums leading-none tracking-[-0.03em]">
                {serverQuery.data == null ? (
                  "—"
                ) : (
                  <AnimatedNumber
                    format={formatBytes}
                    value={
                      (server?.monthly_upload || 0) +
                      (server?.monthly_download || 0)
                    }
                  />
                )}
              </div>
            )}
            <Sparkline
              className="hidden sm:block"
              height={24}
              points={trafficSparklinePoints}
              tone="success"
              width={68}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-muted-foreground tabular-nums">
            <span className="whitespace-nowrap">
              ↑ {formatBytes(server?.monthly_upload || 0)}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="whitespace-nowrap">
              ↓ {formatBytes(server?.monthly_download || 0)}
            </span>
          </div>
        </div>

        {/* KPI 3: Node Health */}
        <div
          className="dashboard-kpi-strip__cell flex min-w-0 flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--admin-surface-hover)]/45"
          data-dashboard-module="systemHealth"
        >
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="truncate font-medium text-muted-foreground">
              {t("overview.nodeHealth", "Node Health")}
            </span>
            <span
              className={cn(
                "shrink-0 font-mono text-[10.5px] tabular-nums",
                offlineServers > 0
                  ? "font-medium text-red-600 dark:text-red-400"
                  : highLoadCount > 0
                    ? "font-medium text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {offlineServers > 0
                ? `${offlineServers} ${t("offline", "Offline")}${highLoadCount > 0 ? ` · ${highLoadCount} ${t("overview.highLoad", "High Load")}` : ""}`
                : highLoadCount > 0
                  ? `${highLoadCount} ${t("overview.highLoad", "High Load")}`
                  : t("overview.operational", "Operational")}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            {serverQuery.isLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="font-mono font-semibold text-[1.45rem] text-foreground tabular-nums leading-none tracking-[-0.03em]">
                {serverTotal > 0 ? `${onlineRate.toFixed(1)}%` : "—"}
              </div>
            )}
            <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
              {onlineServers} / {serverTotal}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                offlineServers > 0
                  ? "bg-amber-500"
                  : "bg-[var(--admin-status-success-fg)]"
              )}
              style={{ width: `${Math.min(100, Math.max(0, onlineRate))}%` }}
            />
          </div>
        </div>

        {/* KPI 4: Pending Tickets */}
        <div
          className="dashboard-kpi-strip__cell flex min-w-0 flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--admin-surface-hover)]/45"
          data-dashboard-module="pending"
        >
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="truncate font-medium text-muted-foreground">
              {t("pendingTickets", "Pending Tickets")}
            </span>
            <span className="shrink-0 text-[10.5px] text-muted-foreground">
              {pendingTickets > 0
                ? t("overview.needsAttention", "Needs attention")
                : t("overview.allClear", "All clear")}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            {ticketQuery.isLoading ? (
              <Skeleton className="h-7 w-14" />
            ) : (
              <div className="font-mono font-semibold text-[1.45rem] text-foreground tabular-nums leading-none tracking-[-0.03em]">
                {ticketQuery.data == null ? (
                  "—"
                ) : (
                  <AnimatedNumber value={pendingTickets} />
                )}
              </div>
            )}
            <Link
              className="whitespace-nowrap font-medium text-[11.5px] text-[var(--admin-brand-fg)] hover:underline"
              to="/dashboard/ticket"
            >
              {t("overview.openInbox", "Open inbox →")}
            </Link>
          </div>
          <div className="truncate text-[10.5px] text-muted-foreground">
            {pendingTickets > 0
              ? t(
                  "overview.pendingTicketsDesc",
                  "Awaiting administrator follow-up or reply"
                )
              : t("overview.noPendingTickets", "No open tickets waiting")}
          </div>
        </div>
      </div>

      {/* Flush Zero-Ragged Equal-Column Fleet Matrix */}
      <FleetMatrix
        labels={{
          regionMode: t("overview.matrixRegion", "By Region"),
          heatmapMode: t("overview.matrixHeatmap", "Heatmap"),
          anomalyMode: t("overview.matrixAnomalies", "Anomalies"),
          allRegions: t("overview.allRegions", "All"),
          onlineLabel: t("online", "Online"),
          warnLabel: t("overview.highLoad", "High Load"),
          offlineLabel: t("offline", "Offline"),
          noAnomalies: t(
            "overview.noMatrixAnomalies",
            "All fleet nodes are operating normally"
          ),
          empty: t("overview.emptyMatrix", "No server telemetry available yet"),
          inspectHint: t("overview.inspectNode", "Click to inspect"),
        }}
        loading={serverInventoryQuery.isLoading}
        nodes={fleetNodes}
        onSelectNode={handleInspectNode}
        subtitle={t(
          "overview.fleetMatrixHint",
          "Equal-width flush bars · anomalies first · click to inspect"
        )}
        title={t("overview.fleetMatrix", "Fleet Live Matrix")}
      />

      {/* Flush Balanced Middle Split: Left Traffic + Transfer Summary (1.45fr) + Right Alerts + Cluster Load + Quick Ops (1fr) */}
      <div className="grid grid-cols-1 divide-y divide-border border-border border-b xl:grid-cols-[1.45fr_1fr] xl:divide-x xl:divide-y-0">
        <div
          className="flex min-w-0 flex-col bg-card"
          data-dashboard-module="trafficRanking"
        >
          {modules.trafficRanking}

          {/* Flush Today & Monthly Transfer Capacity Strip */}
          <div
            className="border-border border-t bg-[var(--admin-surface-subtle)]/45"
            data-dashboard-module="servers"
          >
            <div className="flex items-center justify-between border-border border-b px-4 py-1.5 text-[11px]">
              <span className="font-medium text-foreground">
                {t("overview.todaySummary", "Today & Monthly Transfer Summary")}
              </span>
              <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                {t("totalServers", "Total servers")}: {serverTotal}
              </span>
            </div>
            <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-4 sm:divide-y-0">
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-muted-foreground">
                  {t("todayTraffic", "Today traffic")}
                </div>
                <div className="mt-1 font-mono font-semibold text-[13px] text-foreground tabular-nums">
                  {serverQuery.data == null
                    ? "—"
                    : formatBytes(
                        (server?.today_upload || 0) +
                          (server?.today_download || 0)
                      )}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-muted-foreground">
                  {t("today", "Today")} · {t("overview.upload", "Upload")}
                </div>
                <div className="mt-1 font-mono font-semibold text-[13px] text-foreground tabular-nums">
                  {serverQuery.data == null
                    ? "—"
                    : formatBytes(server?.today_upload || 0)}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-muted-foreground">
                  {t("today", "Today")} · {t("overview.download", "Download")}
                </div>
                <div className="mt-1 font-mono font-semibold text-[13px] text-foreground tabular-nums">
                  {serverQuery.data == null
                    ? "—"
                    : formatBytes(server?.today_download || 0)}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-muted-foreground">
                  {t("monthTraffic", "Month traffic")}
                </div>
                <div className="mt-1 font-mono font-semibold text-[13px] text-foreground tabular-nums">
                  {serverQuery.data == null
                    ? "—"
                    : formatBytes(
                        (server?.monthly_upload || 0) +
                          (server?.monthly_download || 0)
                      )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col divide-y divide-border bg-card">
          <AlertsQueuePanel
            fleetNodes={fleetNodes}
            onInspectNode={handleInspectNode}
            pendingTickets={pendingTickets}
          />
          <ClusterLoadPanel
            fleetNodes={fleetNodes}
            onInspectNode={handleInspectNode}
          />
          <QuickOpsPanel />
        </div>
      </div>

      {/* Flush Lower Insights Deck: Revenue Trend + New User Trend (Fills 1080p viewport naturally with zero blank void) */}
      <div className="grid flex-1 grid-cols-1 divide-y divide-border bg-card xl:grid-cols-2 xl:divide-x xl:divide-y-0">
        <div className="min-w-0 p-3.5" data-dashboard-module="revenueTrend">
          {modules.revenueTrend}
        </div>
        <div className="min-w-0 p-3.5" data-dashboard-module="userTrend">
          {modules.userTrend}
        </div>
      </div>

      {/* Low-Profile Commercial & System Footer Strip (Pinned flush to bottom of canvas) */}
      <footer className="mt-auto flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-3 border-border border-t bg-[var(--admin-surface-subtle)] px-4 py-1.5 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="v2-rev-wrap inline-flex items-center">
            <button
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="button"
            >
              <span className="text-muted-foreground">
                {range === "month"
                  ? t("overview.monthIncome", "Month income")
                  : t("totalIncome", "Total income")}
              </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {revenueQuery.data == null ? (
                  "—"
                ) : (
                  <AnimatedCurrency value={selectedRevenue?.amount_total} />
                )}
              </span>
              <ChevronDown className="size-3 text-muted-foreground opacity-70" />
            </button>

            <div className="v2-rev-popover" role="tooltip">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-foreground">
                  {t("overview.recent7dRevenue", "7-Day Revenue Trend")}
                </span>
                <span className="font-mono text-[10px] text-[var(--admin-success)] tabular-nums">
                  {t("overview.dailyAvg", "Daily avg")}{" "}
                  {formatCents(revenueBreakdown.dailyAvg)}
                </span>
              </div>
              <Sparkline
                height={38}
                points={
                  revenueRecentPoints.length >= 2 ? revenueRecentPoints : [0, 0]
                }
                tone="brand"
                width={202}
              />
              <div className="mt-1.5 flex items-center justify-between border-border border-t pt-1.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                <span>
                  {t("newPurchase", "New purchase")}{" "}
                  {formatCents(revenueBreakdown.newPurchase)}
                </span>
                <span>
                  {t("repurchase", "Renewal")}{" "}
                  {formatCents(revenueBreakdown.renewal)}
                </span>
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">
              {t("overview.newUsers", "New users")}
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {userQuery.data == null || selectedUsers?.register == null ? (
                "—"
              ) : (
                <AnimatedNumber value={selectedUsers.register} />
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <Link className="hover:text-foreground" to="/dashboard/servers">
            {t("overview.servers", "Servers")}
          </Link>
          <Link className="hover:text-foreground" to="/dashboard/order">
            {t("overview.orders", "Orders")}
          </Link>
          <Link className="hover:text-foreground" to="/dashboard/system">
            {t("overview.settings", "System settings")}
          </Link>
          <span className="font-mono tabular-nums">
            Web v{packageJson.version}
          </span>
        </div>
      </footer>

      {/* Optional User-Enabled Modules (Revenue/User Trends, Project Support) */}
      {optionalVisibleIds.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 p-4 xl:grid-cols-2">
          {optionalVisibleIds.map((id) => (
            <div
              className={cn(
                "min-w-0",
                id === "projectSupport" && "xl:col-span-2"
              )}
              data-dashboard-module={id}
              key={id}
            >
              {modules[id]}
            </div>
          ))}
        </div>
      ) : null}

      {layout.hidden.length === layout.order.length && (
        <div className="p-4">
          <EmptyState
            description={t(
              "components.emptyHint",
              "Use Dashboard components above to show components or restore a preset."
            )}
            title={t(
              "components.emptyTitle",
              "No dashboard components selected"
            )}
          />
        </div>
      )}
    </div>
  );
}

export function BusinessTrends({
  kind,
  range,
  revenue,
  revenueError,
  revenueLoading,
  users,
  usersError,
  usersLoading,
}: {
  kind?: "revenue" | "users";
  range: DashboardRange;
  revenue?: API.RevenueStatisticsResponse;
  revenueError: boolean;
  revenueLoading: boolean;
  users?: API.UserStatisticsResponse;
  usersError: boolean;
  usersLoading: boolean;
}) {
  const { t, i18n } = useTranslation("dashboard");
  const { reducedMotion } = useAdminMotion();
  const revenueRange = range === "month" ? revenue?.monthly : revenue?.all;
  const userRange = range === "month" ? users?.monthly : users?.all;
  const dateFormatter = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(
      year || new Date().getFullYear(),
      (month || 1) - 1,
      day || 1
    ).toLocaleDateString(
      i18n.language,
      range === "month"
        ? { month: "short", day: "numeric" }
        : { year: "2-digit", month: "short" }
    );
  };
  const [hiddenRevenue, setHiddenRevenue] = useState<string[]>([]);
  const [hiddenUsers, setHiddenUsers] = useState<string[]>([]);
  const toggle = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    key: string
  ) =>
    setter((hidden) =>
      hidden.includes(key)
        ? hidden.filter((item) => item !== key)
        : [...hidden, key]
    );
  const revenueData = useMemo(
    () =>
      revenueRange?.list?.map((item) => ({
        date: item.date || "",
        newPurchase: unitConversion("centsToDollars", item.new_order_amount),
        renewal: unitConversion("centsToDollars", item.renewal_order_amount),
      })) || [],
    [revenueRange?.list]
  );
  const userData = useMemo(
    () =>
      userRange?.list?.map((item) => ({
        date: item.date || "",
        register: item.register,
        paid: item.new_order_users,
      })) || [],
    [userRange?.list]
  );
  const renderRevenueChart = (expanded = false) => {
    const transitionKey = `revenue-${range}-${expanded ? "expanded" : "inline"}-${revenueLoading ? "loading" : revenueError || revenueData.length === 0 ? "unavailable" : "ready"}`;
    if (revenueLoading && revenueData.length === 0) {
      return (
        <DashboardDataTransition transitionKey={transitionKey}>
          <Skeleton className="h-full w-full rounded-lg" />
        </DashboardDataTransition>
      );
    }
    if (revenueData.length === 0) {
      return (
        <DashboardDataTransition transitionKey={transitionKey}>
          <DataUnavailable
            text={t("overview.unavailable", "Data unavailable")}
          />
        </DashboardDataTransition>
      );
    }
    return (
      <DashboardDataTransition transitionKey={transitionKey}>
        <RevenueTrendChart
          data={revenueData}
          dateFormatter={dateFormatter}
          expanded={expanded}
          legend={{
            hidden: hiddenRevenue,
            onToggle: (key) => toggle(setHiddenRevenue, key),
          }}
          reducedMotion={reducedMotion}
        />
      </DashboardDataTransition>
    );
  };
  const renderUserChart = (expanded = false) => {
    const transitionKey = `users-${range}-${expanded ? "expanded" : "inline"}-${usersLoading ? "loading" : usersError || userData.length === 0 ? "unavailable" : "ready"}`;
    if (usersLoading && userData.length === 0) {
      return (
        <DashboardDataTransition transitionKey={transitionKey}>
          <Skeleton className="h-full w-full rounded-lg" />
        </DashboardDataTransition>
      );
    }
    if (userData.length === 0) {
      return (
        <DashboardDataTransition transitionKey={transitionKey}>
          <DataUnavailable
            text={t("overview.unavailable", "Data unavailable")}
          />
        </DashboardDataTransition>
      );
    }
    return (
      <DashboardDataTransition transitionKey={transitionKey}>
        <UserTrendChart
          data={userData}
          dateFormatter={dateFormatter}
          expanded={expanded}
          legend={{
            hidden: hiddenUsers,
            onToggle: (key) => toggle(setHiddenUsers, key),
          }}
          reducedMotion={reducedMotion}
        />
      </DashboardDataTransition>
    );
  };

  return (
    <section
      className={
        kind
          ? "min-w-0"
          : "dashboard-section grid items-stretch gap-4 xl:grid-cols-2"
      }
    >
      {kind !== "users" && (
        <Card className="dashboard-card gap-0 overflow-hidden py-0 shadow-none">
          <CardHeader className="dashboard-trend-header flex-row items-start justify-between gap-4 border-b px-4 py-3">
            <SectionHeading
              description={t(
                "overview.revenueTrendHint",
                "New purchases and renewals over time"
              )}
              title={t("overview.revenueTrend", "Revenue trend")}
            />
            <div className="dashboard-trend-header__actions flex shrink-0 items-start gap-1.5">
              <div className="dashboard-trend-header__summary text-right">
                <div className="text-muted-foreground text-xs">
                  {t("totalIncome", "Total income")}
                </div>
                <div className="font-semibold tabular-nums">
                  {revenueRange?.amount_total == null ? (
                    "—"
                  ) : (
                    <AnimatedCurrency value={revenueRange.amount_total} />
                  )}
                </div>
              </div>
              <ChartExpandDialog
                description={t(
                  "overview.revenueTrendHint",
                  "New purchases and renewals over time"
                )}
                disabled={revenueData.length === 0}
                title={t("overview.revenueTrend", "Revenue trend")}
              >
                {renderRevenueChart(true)}
              </ChartExpandDialog>
            </div>
          </CardHeader>
          <CardContent className="dashboard-trend-chart h-48 p-3 sm:h-52 sm:p-4">
            {renderRevenueChart()}
          </CardContent>
        </Card>
      )}

      {kind !== "revenue" && (
        <Card className="dashboard-card gap-0 overflow-hidden py-0 shadow-none">
          <CardHeader className="dashboard-trend-header flex-row items-start justify-between gap-4 border-b px-4 py-3">
            <SectionHeading
              description={t(
                "overview.userTrendHint",
                "Registrations and first-time purchasers"
              )}
              title={t("overview.userTrend", "New user trend")}
            />
            <div className="dashboard-trend-header__actions flex shrink-0 items-start gap-1.5">
              <div className="dashboard-trend-header__summary text-right">
                <div className="text-muted-foreground text-xs">
                  {t("register", "Registered")}
                </div>
                <div className="font-semibold tabular-nums">
                  {userRange?.register == null ? (
                    "—"
                  ) : (
                    <AnimatedNumber value={userRange.register} />
                  )}
                </div>
              </div>
              <ChartExpandDialog
                description={t(
                  "overview.userTrendHint",
                  "Registrations and first-time purchasers"
                )}
                disabled={userData.length === 0}
                title={t("overview.userTrend", "New user trend")}
              >
                {renderUserChart(true)}
              </ChartExpandDialog>
            </div>
          </CardHeader>
          <CardContent className="dashboard-trend-chart h-48 p-3 sm:h-52 sm:p-4">
            {renderUserChart()}
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function ChartExpandDialog({
  children,
  description,
  disabled,
  title,
}: {
  children: React.ReactNode;
  description: React.ReactNode;
  disabled: boolean;
  title: React.ReactNode;
}) {
  const { t } = useTranslation("dashboard");
  return (
    <WorkspaceDialog>
      <WorkspaceDialogTrigger asChild>
        <Button
          aria-label={t("overview.expandChart", "Expand chart")}
          disabled={disabled}
          size="icon-sm"
          title={t("overview.expandChart", "Expand chart")}
          variant="ghost"
        >
          <Maximize2 />
        </Button>
      </WorkspaceDialogTrigger>
      <WorkspaceDialogContent className="dashboard-chart-dialog" size="xl">
        <WorkspaceDialogHeader>
          <WorkspaceDialogTitle>{title}</WorkspaceDialogTitle>
          <WorkspaceDialogDescription>{description}</WorkspaceDialogDescription>
        </WorkspaceDialogHeader>
        <WorkspaceDialogBody className="flex min-h-0 overflow-hidden p-3 sm:p-6">
          <div className="dashboard-chart-dialog__canvas h-full min-h-96 w-full">
            {children}
          </div>
        </WorkspaceDialogBody>
      </WorkspaceDialogContent>
    </WorkspaceDialog>
  );
}

function RevenueTrendChart({
  data,
  dateFormatter,
  expanded = false,
  reducedMotion,
  legend,
}: {
  data: Array<{ date: string; newPurchase: number; renewal: number }>;
  dateFormatter: (value: string) => string;
  expanded?: boolean;
  reducedMotion: boolean;
  legend: ChartLegendState;
}) {
  const { t } = useTranslation("dashboard");
  const gradientId = expanded ? "revenueBlueExpanded" : "revenueBlue";
  const { presets } = useAdminMotion();
  const firstDraw = useRef(!(expanded || reducedMotion));
  const previousData = useRef(data);
  if (previousData.current !== data) {
    firstDraw.current = false;
    previousData.current = data;
  }
  const chartDuration = firstDraw.current
    ? presets.chart.durationMs
    : presets.dataLayout.durationMs;
  return (
    <ChartContainer
      className="h-full max-h-none w-full"
      config={{
        newPurchase: {
          label: t("newPurchase", "New purchase"),
          color: "var(--chart-1)",
        },
        renewal: {
          label: t("repurchase", "Renewal"),
          color: "var(--chart-4)",
        },
      }}
    >
      <AreaChart data={data} margin={{ left: 4, right: 12 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop
              offset="5%"
              stopColor="var(--color-newPurchase)"
              stopOpacity={0.14}
            />
            <stop
              offset="95%"
              stopColor="var(--color-newPurchase)"
              stopOpacity={0}
            />
          </linearGradient>
          <linearGradient
            id={`${gradientId}Renewal`}
            x1="0"
            x2="0"
            y1="0"
            y2="1"
          >
            <stop
              offset="5%"
              stopColor="var(--color-renewal)"
              stopOpacity={0.08}
            />
            <stop
              offset="95%"
              stopColor="var(--color-renewal)"
              stopOpacity={0}
            />
          </linearGradient>
        </defs>
        <CartesianGrid
          stroke="var(--border)"
          strokeDasharray="2 4"
          strokeOpacity={0.6}
          vertical={false}
        />
        <XAxis
          axisLine={false}
          dataKey="date"
          minTickGap={28}
          tickFormatter={dateFormatter}
          tickLine={false}
          tickMargin={10}
        />
        <ChartTooltip
          content={<DashboardChartTooltipContent />}
          cursor={false}
          isAnimationActive={false}
        />
        <Area
          activeDot={{ r: 3.5, stroke: "var(--card)", strokeWidth: 2 }}
          animationDuration={chartDuration}
          animationEasing={adminChartEasing}
          dataKey="newPurchase"
          fill={`url(#${gradientId})`}
          hide={legend.hidden.includes("newPurchase")}
          isAnimationActive={!(reducedMotion || expanded)}
          onAnimationEnd={() => {
            firstDraw.current = false;
          }}
          stroke="var(--color-newPurchase)"
          strokeWidth={1.5}
          type="monotone"
        />
        <Area
          activeDot={{ r: 3.5, stroke: "var(--card)", strokeWidth: 2 }}
          animationDuration={chartDuration}
          animationEasing={adminChartEasing}
          dataKey="renewal"
          fill={`url(#${gradientId}Renewal)`}
          hide={legend.hidden.includes("renewal")}
          isAnimationActive={!(reducedMotion || expanded)}
          stroke="var(--color-renewal)"
          strokeWidth={1.5}
          type="monotone"
        />
        <ChartLegend
          content={
            <DashboardChartLegend
              {...legend}
              items={[
                { key: "newPurchase", label: t("newPurchase", "New purchase") },
                { key: "renewal", label: t("repurchase", "Renewal") },
              ]}
            />
          }
        />
      </AreaChart>
    </ChartContainer>
  );
}

function UserTrendChart({
  data,
  dateFormatter,
  reducedMotion,
  expanded = false,
  legend,
}: {
  data: Array<{ date: string; paid: number; register: number }>;
  dateFormatter: (value: string) => string;
  reducedMotion: boolean;
  expanded?: boolean;
  legend: ChartLegendState;
}) {
  const { t } = useTranslation("dashboard");
  const { presets } = useAdminMotion();
  const firstDraw = useRef(!(expanded || reducedMotion));
  const previousData = useRef(data);
  if (previousData.current !== data) {
    firstDraw.current = false;
    previousData.current = data;
  }
  const chartDuration = firstDraw.current
    ? presets.chart.durationMs
    : presets.dataLayout.durationMs;
  return (
    <ChartContainer
      className="h-full max-h-none w-full"
      config={{
        register: {
          label: t("register", "Register"),
          color: "var(--chart-2)",
        },
        paid: {
          label: t("overview.firstPurchaseUsers", "First purchase"),
          color: "var(--chart-3)",
        },
      }}
    >
      <LineChart data={data} margin={{ left: 4, right: 12 }}>
        <CartesianGrid
          stroke="var(--border)"
          strokeDasharray="2 4"
          strokeOpacity={0.6}
          vertical={false}
        />
        <XAxis
          axisLine={false}
          dataKey="date"
          minTickGap={28}
          tickFormatter={dateFormatter}
          tickLine={false}
          tickMargin={10}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          width={30}
        />
        <ChartTooltip
          content={<DashboardChartTooltipContent />}
          cursor={false}
          isAnimationActive={false}
        />
        <Line
          activeDot={{ r: 3.5, stroke: "var(--card)", strokeWidth: 2 }}
          animationDuration={chartDuration}
          animationEasing={adminChartEasing}
          dataKey="register"
          dot={false}
          hide={legend.hidden.includes("register")}
          isAnimationActive={!(reducedMotion || expanded)}
          onAnimationEnd={() => {
            firstDraw.current = false;
          }}
          stroke="var(--color-register)"
          strokeWidth={1.5}
          type="monotone"
        />
        <Line
          activeDot={{ r: 3.5, stroke: "var(--card)", strokeWidth: 2 }}
          animationDuration={chartDuration}
          animationEasing={adminChartEasing}
          dataKey="paid"
          dot={false}
          hide={legend.hidden.includes("paid")}
          isAnimationActive={!(reducedMotion || expanded)}
          stroke="var(--color-paid)"
          strokeWidth={1.5}
          type="monotone"
        />
        <ChartLegend
          content={
            <DashboardChartLegend
              {...legend}
              items={[
                { key: "register", label: t("register", "Register") },
                {
                  key: "paid",
                  label: t("overview.firstPurchaseUsers", "First purchase"),
                },
              ]}
            />
          }
        />
      </LineChart>
    </ChartContainer>
  );
}

type ChartLegendState = { hidden: string[]; onToggle: (key: string) => void };

function DashboardChartLegend({
  hidden,
  onToggle,
  items,
}: ChartLegendState & {
  items: { key: string; label: string }[];
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2 pt-3"
      data-dashboard-chart-legend
    >
      {items.map(({ key, label }) => (
        <Button
          aria-pressed={!hidden.includes(key)}
          className={cn(
            "h-10 gap-1.5 rounded-md px-2 text-xs sm:h-7",
            hidden.includes(key) && "text-muted-foreground line-through"
          )}
          key={key}
          onClick={() => onToggle(key)}
          size="sm"
          variant="ghost"
        >
          <span
            className="size-2 rounded-sm"
            style={{
              background: `var(--color-${key})`,
              opacity: hidden.includes(key) ? 0.35 : 1,
            }}
          />
          {label}
        </Button>
      ))}
    </div>
  );
}

function SystemHealthCard({
  error,
  loading,
  offline,
  online,
  onlineRate,
  serverUpdatedAt,
  total,
}: {
  error: boolean;
  loading: boolean;
  offline: number;
  online: number;
  onlineRate: number;
  serverUpdatedAt?: number;
  total: number;
}) {
  const { t, i18n } = useTranslation("dashboard");
  const { reducedMotion, presets } = useAdminMotion();
  const tone: StatusChipTone = loading
    ? "neutral"
    : error
      ? "danger"
      : total === 0
        ? "neutral"
        : offline > 0
          ? "warning"
          : "success";
  const label = loading
    ? t("overview.checking", "Checking")
    : error
      ? t("overview.unavailable", "Unavailable")
      : total === 0
        ? t("overview.notConfigured", "Not configured")
        : offline > 0
          ? t("overview.needsAttention", "Needs attention")
          : t("overview.operational", "Operational");

  return (
    <Card
      className="dashboard-card dashboard-system-health flex h-full flex-col gap-0 py-0 shadow-none"
      data-health-tone={tone}
    >
      <CardHeader className="flex-row items-center justify-between border-b px-4 py-2.5">
        <SectionHeading
          description={t(
            "overview.systemHealthHint",
            "Current service availability"
          )}
          title={t("overview.systemHealth", "System health")}
        />
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            animate={{ opacity: 1, scale: 1 }}
            className="dashboard-system-health__status"
            exit={reducedMotion ? undefined : { opacity: 0 }}
            initial={reducedMotion ? false : { opacity: 0 }}
            key={tone}
            transition={presets.state.transition}
          >
            {tone === "success" ? (
              <StatusChip pulse tone={tone}>
                {label}
              </StatusChip>
            ) : (
              <StatusChip dot={false} tone={tone}>
                {error || offline > 0 ? (
                  <CircleAlert aria-hidden="true" className="size-3.5" />
                ) : (
                  <CircleHelp aria-hidden="true" className="size-3.5" />
                )}
                {label}
              </StatusChip>
            )}
          </motion.div>
        </AnimatePresence>
      </CardHeader>
      <CardContent className="p-5">
        {loading ? (
          <DashboardDataTransition transitionKey="health-loading">
            <Skeleton className="h-28 w-full" />
          </DashboardDataTransition>
        ) : (
          <DashboardDataTransition
            transitionKey={error ? "health-error" : "health-ready"}
          >
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-end justify-between">
                  <div>
                    {error || total === 0 ? (
                      <span className="font-semibold text-2xl tabular-nums">
                        —
                      </span>
                    ) : (
                      <AnimatedNumber
                        className="font-semibold text-2xl tabular-nums"
                        format={(value) => `${Math.round(value)}%`}
                        value={onlineRate}
                      />
                    )}
                    <span className="ml-2 text-muted-foreground text-xs">
                      {t("overview.availability", "availability")}
                    </span>
                  </div>
                  <span className="inline-flex text-muted-foreground text-xs tabular-nums">
                    {error ? "—" : <AnimatedNumber value={online} />}
                    <span aria-hidden="true">&nbsp;/&nbsp;</span>
                    {error ? "—" : <AnimatedNumber value={total} />}
                  </span>
                </div>
                <Progress
                  aria-label={t("overview.availability", "availability")}
                  className="h-2"
                  value={error || total === 0 ? null : onlineRate}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <HealthValue
                  label={t("online", "Online")}
                  tone="success"
                  value={error ? undefined : online}
                />
                <HealthValue
                  label={t("offline", "Offline")}
                  tone={offline ? "danger" : "neutral"}
                  value={error ? undefined : offline}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                {serverUpdatedAt
                  ? t("overview.telemetryAt", "Telemetry {{time}}", {
                      time: new Date(serverUpdatedAt).toLocaleTimeString(
                        i18n.language,
                        { hour: "2-digit", minute: "2-digit" }
                      ),
                    })
                  : t("overview.waitingTelemetry", "Waiting for telemetry")}
              </p>
            </div>
          </DashboardDataTransition>
        )}
      </CardContent>
    </Card>
  );
}

function HealthValue({
  label,
  tone,
  value,
}: {
  label: string;
  tone: StatusChipTone;
  value?: number;
}) {
  return (
    <div className="rounded-md border bg-muted/20 p-2.5">
      <StatusChip dot tone={tone}>
        {label}
      </StatusChip>
      {value === undefined ? (
        <span className="mt-2 block font-semibold text-xl">—</span>
      ) : (
        <AnimatedNumber
          className="mt-2 block font-semibold text-xl tabular-nums"
          value={value}
        />
      )}
    </div>
  );
}

function ServerSummaryCard({
  error,
  loading,
  server,
}: {
  error: boolean;
  loading: boolean;
  server?: API.ServerTotalDataResponse;
}) {
  const { t } = useTranslation("dashboard");
  const todayTotal =
    (server?.today_upload || 0) + (server?.today_download || 0);
  const monthTotal =
    (server?.monthly_upload || 0) + (server?.monthly_download || 0);

  return (
    <Card className="dashboard-card flex h-full flex-col gap-0 overflow-hidden py-0 shadow-none">
      <CardHeader className="flex-row items-center justify-between border-b px-4 py-2.5">
        <SectionHeading
          description={t(
            "overview.serverSummaryHint",
            "Capacity and transfer summary"
          )}
          title={t("overview.serverSummary", "Nodes and servers")}
        />
        <Button
          asChild
          className="size-7 rounded-[5px]"
          size="icon"
          variant="ghost"
        >
          <Link
            aria-label={t("overview.viewServers", "View servers")}
            to="/dashboard/servers"
          >
            <ArrowUpRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between p-0">
        {loading ? (
          <div className="p-3">
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <>
            <div className="divide-y divide-border">
              <SummaryRow
                icon={Server}
                label={t("totalServers", "Total servers")}
                value={
                  error
                    ? "—"
                    : (server?.online_servers || 0) +
                      (server?.offline_servers || 0)
                }
              />
              <SummaryRow
                icon={Activity}
                label={t("todayTraffic", "Today traffic")}
                value={error ? "—" : formatBytes(todayTotal)}
              />
              <SummaryRow
                icon={Gauge}
                label={t("monthTraffic", "Month traffic")}
                value={error ? "—" : formatBytes(monthTotal)}
              />
            </div>
            <div className="grid grid-cols-2 divide-x divide-border border-t">
              <div className="px-4 py-2.5">
                <div className="flex items-center gap-1 text-muted-foreground text-xs">
                  <ArrowUp className="size-3" />{" "}
                  {t("overview.upload", "Upload")}
                </div>
                <div className="mt-1 font-medium font-mono text-sm tabular-nums">
                  {error ? "—" : formatBytes(server?.monthly_upload || 0)}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="flex items-center gap-1 text-muted-foreground text-xs">
                  <ArrowDown className="size-3" />{" "}
                  {t("overview.download", "Download")}
                </div>
                <div className="mt-1 font-medium font-mono text-sm tabular-nums">
                  {error ? "—" : formatBytes(server?.monthly_download || 0)}
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryRow({
  icon: RowIcon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex h-10 items-center gap-3 px-4 transition-colors hover:bg-muted/35">
      <RowIcon className="size-3.5 text-muted-foreground" />
      <span className="flex-1 text-[13px]">{label}</span>
      <span className="font-medium font-mono text-[13px] tabular-nums">
        {value}
      </span>
    </div>
  );
}

function PendingCard({
  loading,
  offlineServers,
  pendingTickets,
  serverError,
  ticketError,
}: {
  loading: boolean;
  offlineServers: number;
  pendingTickets: number;
  serverError: boolean;
  ticketError: boolean;
}) {
  const { t } = useTranslation("dashboard");
  const hasPending =
    offlineServers > 0 || pendingTickets > 0 || serverError || ticketError;

  return (
    <Card className="dashboard-card flex h-full flex-col gap-0 overflow-hidden py-0 shadow-none">
      <CardHeader className="border-b px-4 py-2.5">
        <SectionHeading
          description={t(
            "overview.pendingHint",
            "Items that may need an operator"
          )}
          title={t("overview.pendingTitle", "Pending items")}
        />
      </CardHeader>
      <CardContent className="space-y-2 p-3">
        {loading ? (
          <div className="space-y-3 p-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <>
            <PendingRow
              count={serverError ? undefined : offlineServers}
              icon={Server}
              label={t("overview.offlineServers", "Offline servers")}
              to="/dashboard/servers"
              tone={serverError || offlineServers ? "danger" : "success"}
            />
            <PendingRow
              count={ticketError ? undefined : pendingTickets}
              icon={Headphones}
              label={t("pendingTickets", "Pending tickets")}
              to="/dashboard/ticket"
              tone={
                ticketError ? "danger" : pendingTickets ? "warning" : "success"
              }
            />
            <Separator className="my-3" />
            <div className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
              {hasPending ? (
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--admin-warning)]" />
              ) : (
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-[var(--admin-success)]" />
              )}
              <div>
                <p className="font-medium text-sm">
                  {hasPending
                    ? t("overview.reviewRequired", "Review recommended")
                    : t("overview.allClear", "All clear")}
                </p>
                <p className="mt-0.5 text-muted-foreground text-xs">
                  {hasPending
                    ? t(
                        "overview.reviewRequiredHint",
                        "Open an item to investigate its current state."
                      )
                    : t(
                        "overview.allClearHint",
                        "No operational action is currently required."
                      )}
                </p>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PendingRow({
  count,
  icon: RowIcon,
  label,
  to,
  tone,
}: {
  count?: number;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  to: "/dashboard/servers" | "/dashboard/ticket";
  tone: StatusChipTone;
}) {
  return (
    <Link
      className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/50"
      to={to}
    >
      <RowIcon className="size-4 text-muted-foreground" />
      <span className="flex-1 text-sm">{label}</span>
      <StatusChip dot={false} tone={tone}>
        {count ?? "—"}
      </StatusChip>
      <ArrowUpRight className="size-4 text-muted-foreground" />
    </Link>
  );
}

function TrafficRanking({
  activeDate: requestedDate,
  data: requestedData,
  limit,
  loading,
  onLimitChange,
  onPeriodChange,
  onTypeChange,
  pendingUserIds,
  period: requestedPeriod,
  serverError,
  systemTotal,
  trafficType: requestedType,
  userEmailById,
}: {
  activeDate: string;
  data: TrafficRankingDataset;
  limit: TrafficLimit;
  loading: boolean;
  onLimitChange: (value: TrafficLimit) => void;
  onPeriodChange: (period: TrafficPeriod) => void;
  onTypeChange: (type: TrafficType) => void;
  pendingUserIds: Set<number>;
  period: TrafficPeriod;
  serverError: boolean;
  systemTotal?: number;
  trafficType: TrafficType;
  userEmailById: Map<number, string | undefined>;
}) {
  const { t } = useTranslation("dashboard");
  const { reducedMotion, presets } = useAdminMotion();
  const category = useDashboardCategory(requestedType, {
    data: requestedData,
    trafficType: requestedType,
    period: requestedPeriod,
    activeDate: requestedDate,
  });
  const { data, trafficType, period, activeDate } = category.value;
  const visibleData = data.items.slice(0, limit);
  const leaderTotal = visibleData.reduce(
    (maximum, item) => Math.max(maximum, item.total),
    0
  );
  const upload = data.items.reduce((sum, item) => sum + item.upload, 0);
  const download = data.items.reduce((sum, item) => sum + item.download, 0);
  const growth = data.previousTotal
    ? ((data.currentTotal - data.previousTotal) / data.previousTotal) * 100
    : null;
  const currentLabel =
    period === "today" ? t("today", "Today") : t("yesterday", "Yesterday");
  const previousLabel =
    period === "today" ? t("yesterday", "Yesterday") : t("today", "Today");

  const uploadRatio =
    upload + download > 0 ? (upload / (upload + download)) * 100 : 0;

  return (
    <section className="dashboard-section flex flex-col bg-card">
      <div className="dashboard-traffic-header flex flex-wrap items-center justify-between gap-2 border-border border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="shrink-0 font-semibold text-[12.5px] text-foreground tracking-[-0.01em]">
            {t("trafficRank", "Traffic ranking")}
          </h2>
          {data.items.length > 0 ? (
            <span className="hidden items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums sm:inline-flex">
              <span>{formatBytes(systemTotal ?? data.currentTotal)}</span>
              <span>·</span>
              <span>↑{formatBytes(upload)}</span>
              <span>↓{formatBytes(download)}</span>
              {growth !== null && data.previousAvailable ? (
                <GrowthChip missing={false} value={growth} />
              ) : null}
            </span>
          ) : null}
        </div>

        <div className="dashboard-traffic-controls flex flex-wrap items-center gap-1.5">
          <Tabs
            className="dashboard-traffic-controls__tabs"
            onValueChange={(value) => onTypeChange(value as TrafficType)}
            value={requestedType}
          >
            <LayoutGroup id="dashboard-traffic-type-switcher">
              <TabsList className="dashboard-traffic-controls__tabs-list dashboard-traffic-type-tabs-list h-7">
                <TabsTrigger
                  className="dashboard-traffic-type-trigger text-[11.5px]"
                  value="nodes"
                >
                  {requestedType === "nodes" ? (
                    <motion.span
                      aria-hidden="true"
                      className="dashboard-traffic-type-indicator"
                      layoutId="dashboard-traffic-type-indicator"
                      transition={presets.selection.transition}
                    />
                  ) : null}
                  <span className="dashboard-traffic-type-label">
                    {t("nodes", "Nodes")}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  className="dashboard-traffic-type-trigger text-[11.5px]"
                  value="users"
                >
                  {requestedType === "users" ? (
                    <motion.span
                      aria-hidden="true"
                      className="dashboard-traffic-type-indicator"
                      layoutId="dashboard-traffic-type-indicator"
                      transition={presets.selection.transition}
                    />
                  ) : null}
                  <span className="dashboard-traffic-type-label">
                    {t("users", "Users")}
                  </span>
                </TabsTrigger>
              </TabsList>
            </LayoutGroup>
          </Tabs>
          <Tabs
            className="dashboard-traffic-controls__tabs"
            onValueChange={(value) => onPeriodChange(value as TrafficPeriod)}
            value={requestedPeriod}
          >
            <TabsList className="dashboard-traffic-controls__tabs-list h-7">
              <TabsTrigger className="text-[11.5px]" value="today">
                {t("today", "Today")}
              </TabsTrigger>
              <TabsTrigger className="text-[11.5px]" value="yesterday">
                {t("yesterday", "Yesterday")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Select
            onValueChange={(value) =>
              onLimitChange(Number(value) as TrafficLimit)
            }
            value={String(limit)}
          >
            <SelectTrigger
              aria-label={t("overview.rankingLimit", "Ranking size")}
              className="dashboard-traffic-controls__limit h-7 w-[92px] text-[11.5px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[5, 8, 10, 20].map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {t("overview.topLabel", "Top {{count}}", {
                    count: value,
                  })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            asChild
            className="dashboard-traffic-controls__logs h-7 px-2 text-[11.5px]"
            size="sm"
            variant="ghost"
          >
            <Link
              search={{ date: requestedDate }}
              to={
                requestedType === "nodes"
                  ? "/dashboard/log/server-traffic"
                  : "/dashboard/log/subscribe-traffic"
              }
            >
              {t("overview.trafficLogs", "Traffic logs")}
              <ArrowUpRight className="size-3" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex-1 p-0">
        <DashboardHeightRegion>
          {loading && data.items.length === 0 ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton
                  className="h-9 w-full rounded-md"
                  key={`traffic-skeleton-${index}`}
                />
              ))}
            </div>
          ) : serverError && data.items.length === 0 ? (
            <div className="p-5">
              <DataUnavailable
                text={t("overview.unavailable", "Data unavailable")}
              />
            </div>
          ) : (
            <DashboardCategoryMotion.Provider value={category.opacity}>
              <TooltipProvider delayDuration={100}>
                <DashboardFadeThrough transitionKey={trafficType}>
                  {/* Pixel-Aligned Column Header matching TrafficRankingRow */}
                  <div
                    aria-hidden="true"
                    className="hidden grid-cols-[minmax(0,1fr)_28px] items-center gap-2 border-border border-b bg-[var(--admin-surface-subtle)] px-4 py-1.5 font-medium text-[10.5px] text-muted-foreground md:grid"
                  >
                    <div className="grid grid-cols-[24px_minmax(0,1fr)_84px_104px_46px_140px] items-center gap-x-3.5 px-1">
                      <span>#</span>
                      <span>
                        {trafficType === "users"
                          ? t("users", "Users")
                          : t("nodes", "Nodes")}
                      </span>
                      <span>{t("overview.share", "Share")}</span>
                      <span className="text-right">
                        {t("overview.change", "Delta")}
                      </span>
                      <span className="text-right">
                        {t("overview.rank", "Rank")}
                      </span>
                      <span className="text-right">{t("total", "Total")}</span>
                    </div>
                    <span />
                  </div>
                  <LayoutGroup id={`traffic-ranking-${trafficType}`}>
                    <ol className="dashboard-traffic-list min-h-40 divide-y divide-border">
                      {visibleData.map((item, index) => (
                        <TrafficRankingRow
                          currentLabel={currentLabel}
                          index={index}
                          item={item}
                          key={`${trafficType}-${item.id}`}
                          leaderTotal={leaderTotal}
                          previousLabel={previousLabel}
                          reducedMotion={reducedMotion}
                          selectedDate={activeDate}
                          trafficType={trafficType}
                          userEmail={
                            item.uid === undefined
                              ? undefined
                              : userEmailById.get(item.uid)
                          }
                          userEmailLoading={
                            item.uid === undefined
                              ? false
                              : pendingUserIds.has(item.uid)
                          }
                        />
                      ))}
                    </ol>
                    {data.items.length === 0 && (
                      <div className="p-5">
                        <DataUnavailable
                          text={t("freshness.empty", "No data received")}
                        />
                      </div>
                    )}
                  </LayoutGroup>
                </DashboardFadeThrough>
              </TooltipProvider>
            </DashboardCategoryMotion.Provider>
          )}
        </DashboardHeightRegion>
      </div>

      {data.items.length > 0 ? (
        <div className="border-border border-t px-4 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted-foreground">
              {t("overview.transferRatio", "Upload / Download Split")}
            </span>
            <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
              ↑ {formatBytes(upload)} ({uploadRatio.toFixed(1)}%) · ↓{" "}
              {formatBytes(download)} ({(100 - uploadRatio).toFixed(1)}%)
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-[var(--admin-brand)] transition-all duration-500"
              style={{ width: `${uploadRatio}%` }}
            />
            <div
              className="h-full bg-[var(--admin-brand)]/35 transition-all duration-500"
              style={{ width: `${100 - uploadRatio}%` }}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

function GrowthChip({
  value,
  missing = false,
}: {
  value: number | null;
  missing?: boolean;
}) {
  const { t } = useTranslation("dashboard");
  if (value === null)
    return (
      <StatusChip dot={false} tone="neutral">
        {missing
          ? t("overview.cannotCompare", "Cannot compare")
          : t("overview.noComparisonBase", "No comparison base")}
      </StatusChip>
    );
  // More/less traffic is a trend, not a service success/failure signal.
  const tone: StatusChipTone = value > 0 ? "info" : "neutral";
  const TrendIcon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : null;
  const sign = value > 0 ? "+" : "";
  const abs = Math.abs(value);
  const fullLabel = `${sign}${value.toFixed(1)}%`;
  const compactLabel =
    abs >= 10_000
      ? `${sign}${(value / 1000).toFixed(0)}k%`
      : abs >= 1000
        ? `${sign}${(value / 1000).toFixed(1)}k%`
        : fullLabel;
  return (
    <StatusChip
      className="max-w-full truncate px-1.5 text-[10.5px]"
      dot={false}
      title={fullLabel}
      tone={tone}
    >
      <span className="sr-only">{t("overview.growth", "Growth")}: </span>
      {TrendIcon ? (
        <TrendIcon aria-hidden="true" className="size-2.5 shrink-0" />
      ) : null}
      <span className="truncate">{compactLabel}</span>
    </StatusChip>
  );
}

function RankChangeChip({ item }: { item: TrafficRankingItem }) {
  const { t } = useTranslation("dashboard");
  if (item.isNew) {
    return (
      <StatusChip dot={false} tone="info">
        {t("overview.newToRanking", "New")}
      </StatusChip>
    );
  }
  if (!item.rankChange) {
    return (
      <span className="inline-flex items-center font-mono text-muted-foreground/60 text-xs">
        <span aria-hidden="true">—</span>
        <span className="sr-only">
          {t("overview.rankUnchanged", "Rank unchanged")}
        </span>
      </span>
    );
  }
  const improved = item.rankChange > 0;
  const RankIcon = improved ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-medium",
        improved ? "text-[var(--admin-info)]" : "text-muted-foreground"
      )}
    >
      <RankIcon className="size-3" />
      {Math.abs(item.rankChange)}
      <span className="sr-only">
        {improved
          ? t("overview.rankImproved", "rank improved")
          : t("overview.rankDropped", "rank dropped")}
      </span>
    </span>
  );
}

export function TrafficRankingRow({
  currentLabel,
  index,
  item,
  leaderTotal,
  previousLabel,
  reducedMotion,
  selectedDate,
  trafficType,
  userEmail,
  userEmailLoading,
}: {
  currentLabel: string;
  index: number;
  item: TrafficRankingItem;
  leaderTotal: number;
  previousLabel: string;
  reducedMotion: boolean;
  selectedDate: string;
  trafficType: TrafficType;
  userEmail?: string;
  userEmailLoading: boolean;
}) {
  const { t } = useTranslation("dashboard");
  const { presets } = useAdminMotion();
  const uploadShare = item.total ? (item.upload / item.total) * 100 : 0;
  const downloadShare = 100 - uploadShare;
  const previousUploadShare = item.previousTotal
    ? (item.previousUpload / item.previousTotal) * 100
    : 0;
  const previousDownloadShare = item.previousTotal
    ? 100 - previousUploadShare
    : 0;
  const rankingWidth = getTrafficRankWidth(item.total, leaderTotal);
  const tooltipScale = Math.max(item.total, item.previousTotal, 1);
  const tooltipCurrentWidth = (item.total / tooltipScale) * 100;
  const tooltipPreviousWidth = (item.previousTotal / tooltipScale) * 100;
  const displayName =
    userEmail ||
    (trafficType === "users" ? t("overview.userFallback", "User") : item.name);
  const accessibleName = userEmail || item.name;
  const missing = item.comparison === "missing";
  const changeLabel = missing
    ? t("overview.cannotCompare", "Cannot compare")
    : `${item.absoluteChange > 0 ? "+" : item.absoluteChange < 0 ? "−" : ""}${formatBytes(
        Math.abs(item.absoluteChange)
      )}`;
  const tooltipDataKey = `${trafficType}-${item.id}`;

  const [detailOpen, setDetailOpen] = useState(false);
  const detailTrigger = useRef<HTMLButtonElement>(null);
  const mobile = useIsMobile();
  const touchDetails =
    mobile ||
    (typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches);
  const detailContent = (
    <div
      className="dashboard-traffic-tooltip__data space-y-3"
      data-tooltip-key={tooltipDataKey}
    >
      <div>
        <div className="wrap-anywhere font-semibold text-sm">{displayName}</div>
        <div className="mt-1 flex gap-2 text-muted-foreground text-xs">
          {item.uid !== undefined ? <span>UID {item.uid}</span> : null}
          <span>SID {item.sid}</span>
        </div>
      </div>
      <div className="dashboard-traffic-tooltip__comparison space-y-2.5 rounded-xl border p-2.5">
        <div className="dashboard-traffic-tooltip__legend flex items-center gap-3 text-muted-foreground text-xs">
          <span className="inline-flex items-center gap-1.5">
            <i className="dashboard-traffic-tooltip__legend-dot dashboard-traffic-tooltip__legend-dot--upload" />
            {t("overview.upload", "Upload")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="dashboard-traffic-tooltip__legend-dot dashboard-traffic-tooltip__legend-dot--download" />
            {t("overview.download", "Download")}
          </span>
        </div>
        <TrafficTooltipComparisonBar
          downloadShare={downloadShare}
          label={currentLabel}
          total={item.total}
          uploadShare={uploadShare}
          width={tooltipCurrentWidth}
        />
        {missing ? (
          <p className="text-muted-foreground text-xs">
            {previousLabel} · {t("overview.cannotCompare", "Cannot compare")}
          </p>
        ) : (
          <TrafficTooltipComparisonBar
            downloadShare={previousDownloadShare}
            label={previousLabel}
            muted
            total={item.previousTotal}
            uploadShare={previousUploadShare}
            width={tooltipPreviousWidth}
          />
        )}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <TrafficTooltipValue
          label={`${currentLabel} · ${t("overview.upload", "Upload")}`}
          tone="upload"
          value={formatBytes(item.upload)}
        />
        <TrafficTooltipValue
          label={`${currentLabel} · ${t("overview.download", "Download")}`}
          tone="download"
          value={formatBytes(item.download)}
        />
        <TrafficTooltipValue
          label={`${previousLabel} · ${t("overview.upload", "Upload")}`}
          tone="upload"
          value={missing ? "—" : formatBytes(item.previousUpload)}
        />
        <TrafficTooltipValue
          label={`${previousLabel} · ${t("overview.download", "Download")}`}
          tone="download"
          value={missing ? "—" : formatBytes(item.previousDownload)}
        />
        <TrafficTooltipValue
          label={t("overview.rankingShare", "Share of returned ranking")}
          value={`${item.share.toFixed(2)}%`}
        />
        <TrafficTooltipValue
          label={t("overview.absoluteChange", "Absolute change")}
          value={changeLabel}
        />
        <TrafficTooltipValue
          label={t("overview.rankChange", "Rank change")}
          value={
            missing
              ? "—"
              : item.isNew
                ? t("overview.newToRanking", "New")
                : item.rankChange
                  ? `${item.rankChange > 0 ? "+" : ""}${item.rankChange}`
                  : "—"
          }
        />
      </div>
      <div className="flex items-center justify-between border-t pt-2 text-xs">
        <span className="text-muted-foreground">
          {t("overview.growth", "Growth")}
        </span>
        <GrowthChip missing={missing} value={item.growth} />
      </div>
    </div>
  );
  return (
    <motion.li
      className="v2-row-enter dashboard-traffic-row grid grid-cols-[minmax(0,1fr)_28px] items-center gap-2 px-4 py-1.5 transition-colors hover:bg-[var(--admin-surface-hover)]"
      data-rank={index + 1}
      data-traffic-id={`${trafficType}-${item.id}`}
      layout={reducedMotion ? false : "position"}
      style={{ "--v2-row-index": index } as CSSProperties}
      transition={{
        layout: presets.categoryLayout.transition,
      }}
    >
      <Tooltip
        delayDuration={100}
        open={touchDetails || detailOpen ? false : undefined}
        sharedProvider
      >
        <TooltipTrigger asChild>
          <button
            aria-label={t(
              "overview.trafficTooltipLabel",
              "Traffic details for {{name}}",
              { name: accessibleName }
            )}
            className="min-w-0 rounded-md px-1 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
              if (touchDetails) setDetailOpen(true);
            }}
            ref={detailTrigger}
            type="button"
          >
            <div className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 md:grid-cols-[24px_minmax(0,1fr)_84px_104px_46px_140px] md:gap-x-3.5">
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded border border-border bg-muted/40 font-medium font-mono text-[11px] text-muted-foreground tabular-nums",
                  index < 3 &&
                    "border-foreground/20 bg-secondary font-semibold text-foreground"
                )}
              >
                {index + 1}
              </span>

              <div className="flex min-w-0 items-baseline gap-1.5">
                {userEmailLoading && trafficType === "users" ? (
                  <Skeleton
                    aria-label={t(
                      "overview.loadingUserEmail",
                      "Loading user email"
                    )}
                    className="h-4 w-36 max-w-full"
                  />
                ) : (
                  <span className="truncate font-medium text-[12.5px] text-foreground">
                    {displayName}
                  </span>
                )}
                <span className="hidden shrink-0 font-mono text-[10.5px] text-muted-foreground/75 tabular-nums sm:inline">
                  {item.uid !== undefined ? `UID ${item.uid} · ` : ""}
                  SID {item.sid}
                </span>
              </div>

              <div className="hidden w-full md:block">
                <div
                  aria-label={t(
                    "overview.rankingBarLabel",
                    "{{name}} has {{share}}% of the rank leader's traffic",
                    {
                      name: displayName,
                      share: rankingWidth.toFixed(0),
                    }
                  )}
                  className="h-1 w-full overflow-hidden rounded-full bg-muted/80"
                  role="img"
                >
                  <motion.div
                    animate={{ opacity: 1, scaleX: 1 }}
                    className="v2-bar-anim dashboard-traffic-bar flex h-full overflow-hidden rounded-full"
                    initial={
                      reducedMotion
                        ? false
                        : { opacity: 0.72, scaleX: presets.rankBar.scale }
                    }
                    style={
                      {
                        "--traffic-share": `${rankingWidth}%`,
                        "--v2-bar-index": index,
                      } as CSSProperties
                    }
                    transition={presets.rankBar.transition}
                  >
                    <span
                      className="h-full bg-[var(--admin-brand)]"
                      style={{ width: `${uploadShare}%` }}
                    />
                    <span
                      className="h-full bg-[var(--admin-brand)]/40"
                      style={{ width: `${downloadShare}%` }}
                    />
                  </motion.div>
                </div>
              </div>

              <div className="hidden justify-end whitespace-nowrap md:flex">
                <GrowthChip missing={missing} value={item.growth} />
              </div>

              <div className="hidden justify-end whitespace-nowrap text-xs tabular-nums md:flex">
                {!missing && <RankChangeChip item={item} />}
              </div>

              <div className="flex items-baseline justify-end gap-1.5 whitespace-nowrap text-right tabular-nums">
                <AnimatedNumber
                  animateOnMount={false}
                  className="shrink-0 whitespace-nowrap font-mono font-semibold text-[12.5px]"
                  format={formatBytes}
                  value={item.total}
                />
                <span className="shrink-0 whitespace-nowrap font-mono text-[10.5px] text-muted-foreground">
                  {item.share.toFixed(1)}%
                </span>
              </div>
            </div>
          </button>
        </TooltipTrigger>
        <TooltipContent
          className="dashboard-traffic-tooltip w-72 p-3"
          side="top"
        >
          {detailContent}
        </TooltipContent>
      </Tooltip>
      <Button
        aria-label={t("overview.openTrafficLog", "Open traffic log")}
        asChild
        className="size-8 rounded-[5px] lg:size-7"
        size="icon"
        variant="ghost"
      >
        {trafficType === "nodes" ? (
          <Link
            search={{ date: selectedDate, server_id: item.sid }}
            to="/dashboard/log/server-traffic"
          >
            <ArrowUpRight />
          </Link>
        ) : (
          <Link
            search={{
              date: selectedDate,
              user_id: item.uid,
              user_subscribe_id: item.sid,
            }}
            to="/dashboard/log/subscribe-traffic"
          >
            <ArrowUpRight />
          </Link>
        )}
      </Button>
      <WorkspaceDialog onOpenChange={setDetailOpen} open={detailOpen}>
        <WorkspaceDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            detailTrigger.current?.focus({ preventScroll: true });
          }}
          size="md"
        >
          <WorkspaceDialogHeader>
            <WorkspaceDialogTitle className="wrap-anywhere">
              {t(
                "overview.trafficTooltipLabel",
                "Traffic details for {{name}}",
                { name: displayName }
              )}
            </WorkspaceDialogTitle>
            <WorkspaceDialogDescription>
              {selectedDate} · {currentLabel} / {previousLabel}
              <span className="mt-1 block">
                {t(
                  "overview.trafficShareScope",
                  "Traffic share is relative to all ranking records returned by the API."
                )}
              </span>
            </WorkspaceDialogDescription>
          </WorkspaceDialogHeader>
          <WorkspaceDialogBody>
            <div className="dashboard-traffic-tooltip dashboard-traffic-detail space-y-4">
              {detailContent}
            </div>
          </WorkspaceDialogBody>
          <WorkspaceDialogFooter className="flex-row">
            <Button asChild className="min-h-11 w-full">
              <Link
                search={{
                  date: selectedDate,
                  ...(trafficType === "nodes"
                    ? { server_id: item.sid }
                    : { user_id: item.uid, user_subscribe_id: item.sid }),
                }}
                to={
                  trafficType === "nodes"
                    ? "/dashboard/log/server-traffic"
                    : "/dashboard/log/subscribe-traffic"
                }
              >
                {t("overview.trafficLogs", "Traffic logs")}
                <ArrowUpRight />
              </Link>
            </Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialogContent>
      </WorkspaceDialog>
    </motion.li>
  );
}

function TrafficTooltipComparisonBar({
  downloadShare,
  label,
  muted = false,
  total,
  uploadShare,
  width,
}: {
  downloadShare: number;
  label: string;
  muted?: boolean;
  total: number;
  uploadShare: number;
  width: number;
}) {
  return (
    <div
      className="dashboard-traffic-tooltip__period space-y-1.5"
      data-period={muted ? "previous" : "current"}
    >
      <div className="flex items-center justify-between gap-3 text-muted-foreground text-xs tabular-nums">
        <span>{label}</span>
        <span className="font-medium text-foreground">
          {formatBytes(total)}
        </span>
      </div>
      <div className="dashboard-traffic-tooltip__track h-2 overflow-hidden rounded-full">
        <div
          className="dashboard-traffic-tooltip-bar flex h-full overflow-hidden rounded-full"
          style={
            {
              "--traffic-share": `${width}%`,
            } as React.CSSProperties
          }
        >
          <span
            className="dashboard-traffic-tooltip__segment dashboard-traffic-tooltip__segment--upload h-full"
            style={{ width: `${uploadShare}%` }}
          />
          <span
            className="dashboard-traffic-tooltip__segment dashboard-traffic-tooltip__segment--download h-full"
            style={{ width: `${downloadShare}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function TrafficTooltipValue({
  label,
  tone,
  value,
}: {
  label: string;
  tone?: "upload" | "download";
  value: string;
}) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div
        className={cn(
          "mt-0.5 font-semibold tabular-nums",
          tone === "upload" && "dashboard-traffic-tooltip__value--upload",
          tone === "download" && "dashboard-traffic-tooltip__value--download"
        )}
      >
        {value}
      </div>
    </div>
  );
}

function SystemOperations() {
  const { t } = useTranslation("dashboard");
  const links = [
    {
      icon: Users,
      label: t("overview.users", "Users"),
      to: "/dashboard/user" as const,
    },
    {
      icon: Server,
      label: t("overview.servers", "Servers"),
      to: "/dashboard/servers" as const,
    },
    {
      icon: WalletCards,
      label: t("overview.orders", "Orders"),
      to: "/dashboard/order" as const,
    },
    {
      icon: Settings2,
      label: t("overview.settings", "System settings"),
      to: "/dashboard/system" as const,
    },
  ];

  return (
    <Card className="dashboard-card flex h-full flex-col gap-0 overflow-hidden py-0 shadow-none">
      <CardHeader className="flex-row items-center justify-between gap-2 border-b px-4 py-2.5">
        <CardTitle className="font-semibold text-[13px] tracking-[-0.01em]">
          {t("overview.systemOperations", "System operations")}
        </CardTitle>
        <SystemLogsDialog
          size="sm"
          trigger={
            <Button className="h-7 px-2 text-xs" size="sm" variant="ghost">
              <Activity className="size-3.5" />
              {t("overview.openSystemLogs", "Open system logs")}
            </Button>
          }
        />
      </CardHeader>
      <CardContent className="grid flex-1 grid-cols-2 p-0">
        {links.map((item, idx) => (
          <Link
            className={cn(
              "group flex h-11 items-center justify-between gap-2 px-4 transition-colors hover:bg-muted/40",
              idx >= 2 && "border-border border-t",
              idx % 2 === 0 && "border-border border-r"
            )}
            key={item.to}
            to={item.to}
          >
            <div className="flex min-w-0 items-center gap-2">
              <item.icon className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
              <span className="truncate text-[13px]">{item.label}</span>
            </div>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-foreground" />
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
