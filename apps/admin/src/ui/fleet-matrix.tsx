import { cn } from "@workspace/ui/lib/utils";
import { Server } from "lucide-react";
import type React from "react";
import { useCallback, useMemo, useRef, useState } from "react";

export type FleetNodeStatus = "online" | "warn" | "offline";

export interface FleetMatrixNode {
  id: number | string;
  name: string;
  region: string;
  address?: string;
  online: number;
  cpu: number;
  mem: number;
  disk: number;
  status: FleetNodeStatus;
}

export type FleetMatrixViewMode = "region" | "heatmap" | "anomaly";

export interface FleetMatrixProps {
  nodes: FleetMatrixNode[];
  loading?: boolean;
  onSelectNode?: (node: FleetMatrixNode) => void;
  title?: string;
  subtitle?: string;
  labels?: {
    regionMode?: string;
    heatmapMode?: string;
    anomalyMode?: string;
    allRegions?: string;
    onlineLabel?: string;
    warnLabel?: string;
    offlineLabel?: string;
    noAnomalies?: string;
    empty?: string;
    cpuLabel?: string;
    memLabel?: string;
    onlineUsersLabel?: string;
    inspectHint?: string;
  };
  className?: string;
}

interface TooltipState {
  node: FleetMatrixNode;
  x: number;
  y: number;
}

const DEFAULT_LABELS = {
  regionMode: "By Region",
  heatmapMode: "Heatmap",
  anomalyMode: "Anomalies",
  allRegions: "All",
  onlineLabel: "Online",
  warnLabel: "High Load",
  offlineLabel: "Offline",
  noAnomalies: "All fleet nodes are operating normally",
  empty: "No server telemetry available yet",
  cpuLabel: "CPU",
  memLabel: "MEM",
  onlineUsersLabel: "Online",
  inspectHint: "Click to inspect",
};

function getRegionSeverity(nodes: FleetMatrixNode[]) {
  let hasOffline = false;
  let hasWarn = false;
  let onlineCount = 0;
  for (const node of nodes) {
    if (node.status === "offline") hasOffline = true;
    else {
      onlineCount += 1;
      if (node.status === "warn") hasWarn = true;
    }
  }
  const rank = hasOffline ? 0 : hasWarn ? 1 : 2;
  return { rank, onlineCount, totalCount: nodes.length, hasOffline, hasWarn };
}

function sortNodesForRegion(nodes: FleetMatrixNode[]) {
  const rankMap: Record<FleetNodeStatus, number> = {
    offline: 0,
    warn: 1,
    online: 2,
  };
  return [...nodes].sort((a, b) => {
    const diff = rankMap[a.status] - rankMap[b.status];
    if (diff !== 0) return diff;
    return b.cpu - a.cpu;
  });
}

function getStatusBarClass(status: FleetNodeStatus) {
  if (status === "offline") {
    return "admin-offline-pulse bg-red-500 hover:bg-red-600 dark:bg-red-400";
  }
  if (status === "warn") {
    return "bg-amber-500 hover:bg-amber-600 dark:bg-amber-400";
  }
  return "bg-emerald-500/90 hover:bg-emerald-500 dark:bg-emerald-500/85";
}

function getBalancedColumnCount(count: number) {
  if (count <= 1) return 1;
  if (count <= 7) return count;
  const rows = Math.ceil(count / 6);
  return Math.ceil(count / rows);
}

/**
 * Prototype-faithful Zero-Ragged Equal-Column Fleet Matrix:
 * - Edge-to-edge subtle sub-surface (no nested rounded boxes)
 * - Balanced equal-width region columns separated by 1px hairline dividers
 * - Sleek 14px Statuspage flex-1 bars so regions with 1 or 20 nodes align 100% flush
 * - Heatmap & Anomaly focus modes + clamped glass hover telemetry tooltip
 */
export function FleetMatrix({
  nodes,
  loading = false,
  onSelectNode,
  title = "Fleet Live Matrix",
  subtitle,
  labels: customLabels,
  className,
}: FleetMatrixProps) {
  const labels = { ...DEFAULT_LABELS, ...customLabels };
  const [mode, setMode] = useState<FleetMatrixViewMode>("region");
  const [mobileRegion, setMobileRegion] = useState<string>("__all__");
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const summary = useMemo(() => {
    let online = 0;
    let warn = 0;
    let offline = 0;
    for (const node of nodes) {
      if (node.status === "offline") offline += 1;
      else if (node.status === "warn") warn += 1;
      else online += 1;
    }
    return {
      online,
      warn,
      offline,
      anomalyCount: warn + offline,
      total: nodes.length,
    };
  }, [nodes]);

  const regionGroups = useMemo(() => {
    const map = new Map<string, FleetMatrixNode[]>();
    for (const node of nodes) {
      const region = node.region.trim() || "OTHER";
      const list = map.get(region) ?? [];
      list.push(node);
      map.set(region, list);
    }

    return Array.from(map.entries())
      .map(([region, items]) => {
        const sorted = sortNodesForRegion(items);
        const severity = getRegionSeverity(sorted);
        return { region, nodes: sorted, ...severity };
      })
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
        return a.region.localeCompare(b.region);
      });
  }, [nodes]);

  const anomalyNodes = useMemo(
    () => sortNodesForRegion(nodes.filter((n) => n.status !== "online")),
    [nodes]
  );

  const heatmapNodes = useMemo(() => sortNodesForRegion(nodes), [nodes]);

  const handleNodeHover = useCallback(
    (node: FleetMatrixNode, target: HTMLElement) => {
      const container = containerRef.current;
      if (!container) return;
      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const rawX = tRect.left - cRect.left + tRect.width / 2;
      const rawY = tRect.top - cRect.top;
      const clampedX = Math.max(114, Math.min(cRect.width - 114, rawX));
      const clampedY = Math.max(12, rawY);
      setTooltip({ node, x: clampedX, y: clampedY });
    },
    []
  );

  const clearTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  const visibleRegions = useMemo(() => {
    if (mobileRegion === "__all__") return regionGroups;
    return regionGroups.filter((g) => g.region === mobileRegion);
  }, [regionGroups, mobileRegion]);

  const desktopCols = getBalancedColumnCount(visibleRegions.length);

  return (
    <section
      className={cn(
        "relative border-border border-b bg-[var(--admin-surface-subtle)]",
        className
      )}
      ref={containerRef}
    >
      {/* Compact Flush Header Bar */}
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-2 border-border border-b px-4 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="shrink-0 font-semibold text-[12px] text-foreground tracking-[-0.01em]">
            {title}
          </h2>
          {subtitle ? (
            <span className="hidden truncate text-[11px] text-muted-foreground md:inline">
              {subtitle}
            </span>
          ) : null}
        </div>

        {/* Prototype-style Pill Mode Switcher */}
        <div
          aria-label="Matrix view mode"
          className="flex shrink-0 items-center gap-1"
          role="tablist"
        >
          <button
            aria-selected={mode === "region"}
            className={cn(
              "inline-flex h-[24px] items-center gap-1 rounded-[5px] border px-2 font-medium text-[11px] transition-colors",
              mode === "region"
                ? "border-border bg-card text-foreground shadow-2xs"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            )}
            onClick={() => setMode("region")}
            role="tab"
            type="button"
          >
            <span>{labels.regionMode}</span>
          </button>
          <button
            aria-selected={mode === "heatmap"}
            className={cn(
              "inline-flex h-[24px] items-center gap-1 rounded-[5px] border px-2 font-medium text-[11px] transition-colors",
              mode === "heatmap"
                ? "border-border bg-card text-foreground shadow-2xs"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            )}
            onClick={() => setMode("heatmap")}
            role="tab"
            type="button"
          >
            <span>{labels.heatmapMode}</span>
            <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
              {summary.total}
            </span>
          </button>
          <button
            aria-selected={mode === "anomaly"}
            className={cn(
              "inline-flex h-[24px] items-center gap-1 rounded-[5px] border px-2 font-medium text-[11px] transition-colors",
              mode === "anomaly"
                ? "border-border bg-card text-foreground shadow-2xs"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            )}
            onClick={() => setMode("anomaly")}
            role="tab"
            type="button"
          >
            <span>{labels.anomalyMode}</span>
            <span
              className={cn(
                "font-mono font-semibold text-[10.5px] tabular-nums",
                summary.anomalyCount > 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-muted-foreground"
              )}
            >
              {summary.anomalyCount}
            </span>
          </button>
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && nodes.length === 0 ? (
        <div className="grid grid-cols-2 divide-x divide-border lg:grid-cols-5">
          {["s1", "s2", "s3", "s4", "s5"].map((key) => (
            <div className="px-3.5 py-2.5" key={key}>
              <div className="mb-2 h-3 w-16 animate-pulse rounded bg-muted" />
              <div className="h-[14px] w-full animate-pulse rounded-[2px] bg-muted" />
            </div>
          ))}
        </div>
      ) : nodes.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-5 text-[12px] text-muted-foreground">
          <Server className="size-3.5 opacity-60" strokeWidth={1.5} />
          <span>{labels.empty}</span>
        </div>
      ) : null}

      {/* Mode 1: Equal-Width Flush Region Columns (Zero Ragged Rows) */}
      {nodes.length > 0 && mode === "region" ? (
        <div>
          {/* Mobile tappable region chips */}
          {regionGroups.length > 1 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto border-border border-b px-3 py-2 sm:hidden">
              <button
                className={cn(
                  "shrink-0 rounded-[5px] border px-2 py-0.5 font-medium text-[11px] transition-colors",
                  mobileRegion === "__all__"
                    ? "border-[var(--admin-brand)] bg-[var(--admin-brand-soft)] text-[var(--admin-brand-fg)]"
                    : "border-border bg-card text-muted-foreground"
                )}
                onClick={() => setMobileRegion("__all__")}
                type="button"
              >
                {labels.allRegions} ({summary.total})
              </button>
              {regionGroups.map((group) => (
                <button
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors",
                    mobileRegion === group.region
                      ? "border-[var(--admin-brand)] bg-[var(--admin-brand-soft)] text-[var(--admin-brand-fg)]"
                      : "border-border bg-card text-muted-foreground"
                  )}
                  key={group.region}
                  onClick={() =>
                    setMobileRegion((prev) =>
                      prev === group.region ? "__all__" : group.region
                    )
                  }
                  type="button"
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      group.hasOffline
                        ? "bg-red-500"
                        : group.hasWarn
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    )}
                  />
                  <span>{group.region}</span>
                  <span>
                    {group.onlineCount}/{group.totalCount}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <div
            className="fleet-equal-matrix grid grid-cols-2 sm:grid-cols-3 lg:[grid-template-columns:repeat(var(--fleet-cols),minmax(0,1fr))]"
            style={
              {
                "--fleet-cols": desktopCols,
              } as React.CSSProperties
            }
          >
            {visibleRegions.map((group, idx) => (
              <div
                className={cn(
                  "px-3.5 py-2.5 transition-colors hover:bg-[var(--admin-surface-hover)]",
                  idx > 0 && "border-border border-l",
                  idx >= desktopCols && "border-border border-t"
                )}
                key={group.region}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        group.hasOffline
                          ? "bg-red-500"
                          : group.hasWarn
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      )}
                    />
                    <span className="truncate font-semibold text-foreground">
                      {group.region}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-[10.5px] tabular-nums",
                      group.hasOffline
                        ? "font-semibold text-red-600 dark:text-red-400"
                        : group.hasWarn
                          ? "font-semibold text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground"
                    )}
                  >
                    {group.onlineCount}/{group.totalCount}
                  </span>
                </div>

                {/* Statuspage equal-width 14px sleek flex bars */}
                <div
                  className="flex h-[14px] w-full items-stretch gap-[2px]"
                  onMouseLeave={clearTooltip}
                >
                  {group.nodes.map((node) => (
                    <button
                      aria-label={`${node.name} (${node.region}) - ${node.status}`}
                      className={cn(
                        "min-w-[3px] flex-1 cursor-pointer rounded-[2px] transition-[transform,filter] duration-150 hover:z-10 hover:scale-y-125 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[var(--admin-brand)]",
                        getStatusBarClass(node.status)
                      )}
                      key={node.id}
                      onBlur={clearTooltip}
                      onClick={() => onSelectNode?.(node)}
                      onFocus={(e) => handleNodeHover(node, e.currentTarget)}
                      onMouseEnter={(e) =>
                        handleNodeHover(node, e.currentTarget)
                      }
                      type="button"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Mode 2: Full-Bleed Compact 14px Heatmap */}
      {nodes.length > 0 && mode === "heatmap" ? (
        <div
          className="grid gap-[3px] px-4 py-2.5"
          onMouseLeave={clearTooltip}
          style={{
            gridTemplateColumns: "repeat(auto-fill, minmax(22px, 1fr))",
          }}
        >
          {heatmapNodes.map((node) => (
            <button
              aria-label={`${node.name} (${node.region}) - ${node.status}`}
              className={cn(
                "h-[14px] cursor-pointer rounded-[2.5px] transition-[transform,filter] duration-150 hover:z-10 hover:scale-125 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[var(--admin-brand)]",
                getStatusBarClass(node.status)
              )}
              key={node.id}
              onBlur={clearTooltip}
              onClick={() => onSelectNode?.(node)}
              onFocus={(e) => handleNodeHover(node, e.currentTarget)}
              onMouseEnter={(e) => handleNodeHover(node, e.currentTarget)}
              type="button"
            />
          ))}
        </div>
      ) : null}

      {/* Mode 3: Anomaly Focus */}
      {nodes.length > 0 && mode === "anomaly" ? (
        anomalyNodes.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-4 py-4 font-medium text-[12px] text-emerald-700 dark:text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span>{labels.noAnomalies}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            {anomalyNodes.map((node, index) => (
              <button
                className={cn(
                  "flex items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[var(--admin-surface-hover)]",
                  index > 0 && "sm:border-border sm:border-l"
                )}
                key={node.id}
                onClick={() => onSelectNode?.(node)}
                type="button"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      node.status === "offline"
                        ? "admin-offline-pulse bg-red-500"
                        : "bg-amber-500"
                    )}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[12px] text-foreground">
                      {node.name}
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-muted-foreground">
                      #{node.id} · {node.region}
                      {node.address ? ` · ${node.address}` : ""}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-[10.5px] tabular-nums">
                  <div
                    className={
                      node.status === "offline"
                        ? "font-semibold text-red-600 dark:text-red-400"
                        : "font-semibold text-amber-600 dark:text-amber-400"
                    }
                  >
                    {node.status === "offline"
                      ? labels.offlineLabel
                      : labels.warnLabel}
                  </div>
                  <div className="text-muted-foreground">
                    {labels.cpuLabel} {node.cpu.toFixed(0)}%
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : null}

      {/* Floating Frosted Glass Telemetry Tooltip */}
      {tooltip ? (
        <div
          className="-translate-x-1/2 -translate-y-full pointer-events-none absolute z-30 w-[216px] rounded-md border border-border bg-popover/95 px-2.5 py-2 text-popover-foreground shadow-lg backdrop-blur-md"
          style={{
            left: tooltip.x,
            top: Math.max(8, tooltip.y - 8),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-[11.5px]">
              {tooltip.node.name}
            </span>
            <span
              className={cn(
                "shrink-0 rounded px-1 py-0.5 font-medium font-mono text-[10px]",
                tooltip.node.status === "offline"
                  ? "bg-red-500/12 text-red-600 dark:text-red-400"
                  : tooltip.node.status === "warn"
                    ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              )}
            >
              {tooltip.node.status === "offline"
                ? labels.offlineLabel
                : tooltip.node.status === "warn"
                  ? labels.warnLabel
                  : labels.onlineLabel}
            </span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
            #{tooltip.node.id} · {tooltip.node.region}
            {tooltip.node.address ? ` · ${tooltip.node.address}` : ""}
          </div>
          <div className="mt-1.5 grid grid-cols-3 gap-1 border-border/70 border-t pt-1.5 font-mono text-[10.5px] tabular-nums">
            <div>
              <div className="text-[9.5px] text-muted-foreground">
                {labels.cpuLabel}
              </div>
              <div className="font-medium text-foreground">
                {tooltip.node.cpu.toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-muted-foreground">
                {labels.memLabel}
              </div>
              <div className="font-medium text-foreground">
                {tooltip.node.mem.toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-muted-foreground">
                {labels.onlineUsersLabel}
              </div>
              <div className="font-medium text-foreground">
                {tooltip.node.online}
              </div>
            </div>
          </div>
          <div className="mt-1 font-medium text-[10px] text-[var(--admin-brand-fg)]">
            {labels.inspectHint} →
          </div>
        </div>
      ) : null}
    </section>
  );
}
