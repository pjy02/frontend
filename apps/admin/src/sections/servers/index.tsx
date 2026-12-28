"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import type { ProTableActions } from "@workspace/ui/composed/pro-table/pro-table";
import { cn } from "@workspace/ui/lib/utils";
import {
  postServerCreate as createServer,
  postServerOpenApiDelete as deleteServer,
  getServerNodeConfig,
  postServerNodeConfigUpdate as updateServerNodeConfig,
} from "@workspace/ui/services/admin/admin";
import {
  Copy,
  Eye,
  MoreVertical,
  Network,
  RefreshCw,
  Search,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AdminActionMenu,
  AdminActionMenuDangerItem,
  AdminActionMenuItem,
} from "@/components/admin-action-menu";
import { requireReadData } from "@/components/read-boundary";
import {
  NetworkViewBar,
  NetworkWorkspace,
} from "@/sections/network/network-workbench-tabs";
import { useNode } from "@/stores/node";
import {
  readServerInventory,
  refreshServerInventory,
  useServer,
} from "@/stores/server";
import {
  inventorySearchTerm,
  matchesInventorySearch,
} from "@/utils/inventory-search";
import { DynamicMultiplierPanel } from "./dynamic-multiplier";
import { copyListener } from "./form-schema/listeners";
import OnlineUsersCell from "./online-users-cell";
import ServerConfig from "./server-config";
import { ServerInspector } from "./server-inspector";
import ServerInstall from "./server-install";
import ServerNodeConfig from "./server-node-config";

interface ServersProps {
  actionRef?: RefObject<ProTableActions | null>;
}

type ServerStatusFilter = "all" | "online" | "warn" | "offline";

function getServerHealth(server: API.Server): "online" | "warn" | "offline" {
  const isOnline = server.status?.status === "online";
  if (!isOnline) return "offline";
  const cpu = Number(server.status?.cpu ?? 0);
  const mem = Number(server.status?.mem ?? 0);
  if (cpu >= 85 || mem >= 90) return "warn";
  return "online";
}

function getOnlineUserCount(server: API.Server): number {
  if (Array.isArray(server.status?.online)) return server.status.online.length;
  return Number(server.status?.online ?? 0);
}

export default function Servers({ actionRef }: ServersProps) {
  const { t } = useTranslation("servers");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const routeSearch = useSearch({
    strict: false,
    structuralSharing: false,
  }) as Record<string, unknown>;
  const { fetchNodes, isServerReferencedByNodes, nodeReferencesReady } =
    useNode();

  const isMultiplierTab = routeSearch?.tab === "multiplier";
  const [statusFilter, setStatusFilter] = useState<ServerStatusFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [selectedServerId, setSelectedServerId] = useState<number | null>(
    () => {
      const inspectParam = Number(routeSearch?.inspect);
      return Number.isFinite(inspectParam) && inspectParam > 0
        ? inspectParam
        : null;
    }
  );
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() =>
    Boolean(routeSearch?.inspect)
  );
  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [batchDeleting, setBatchDeleting] = useState(false);

  const inventoryQuery = useQuery({
    queryKey: ["serverWorkbenchInventory"],
    queryFn: ({ signal }) => readServerInventory({ refresh: true, signal }),
    staleTime: 15_000,
    refetchInterval: inspectorOpen ? 15_000 : false,
  });

  const servers = inventoryQuery.data ?? [];

  useEffect(() => {
    fetchNodes().catch(() => {
      /* node references handled via nodeReferencesReady */
    });
  }, [fetchNodes]);

  // Sync URL ?inspect=<id> into inline inspector state
  const inspectIdParam = routeSearch?.inspect
    ? Number(routeSearch.inspect)
    : null;
  useEffect(() => {
    if (inspectIdParam && Number.isFinite(inspectIdParam)) {
      setSelectedServerId(inspectIdParam);
      setInspectorOpen(true);
    }
  }, [inspectIdParam]);

  const reloadServers = async () => {
    refreshServerInventory();
    await queryClient.invalidateQueries({
      queryKey: ["serverWorkbenchInventory"],
    });
  };

  useImperativeHandle(
    actionRef,
    () => ({
      refresh: async () => {
        await reloadServers();
      },
      reset: async () => {
        setStatusFilter("all");
        setSearchText("");
        setCheckedIds([]);
        await reloadServers();
      },
    }),
    []
  );

  const counts = useMemo(() => {
    let online = 0;
    let warn = 0;
    let offline = 0;
    for (const s of servers) {
      const h = getServerHealth(s);
      if (h === "online") online += 1;
      else if (h === "warn") warn += 1;
      else offline += 1;
    }
    return { total: servers.length, online, warn, offline };
  }, [servers]);

  const filteredServers = useMemo(() => {
    const term = inventorySearchTerm(searchText);
    return servers.filter((server) => {
      if (statusFilter !== "all" && getServerHealth(server) !== statusFilter) {
        return false;
      }
      if (term && !matchesInventorySearch(server, term)) {
        return false;
      }
      return true;
    });
  }, [servers, statusFilter, searchText]);

  const inspectedServer = useMemo(() => {
    if (!selectedServerId) return null;
    return servers.find((s) => s.id === selectedServerId) ?? null;
  }, [servers, selectedServerId]);

  const openInspector = (server: API.Server) => {
    setSelectedServerId(server.id);
    setInspectorOpen(true);
    navigate({
      resetScroll: false,
      search: { ...routeSearch, inspect: String(server.id) } as never,
      to: "/dashboard/servers",
    });
  };

  const handleInspectorOpenChange = (open: boolean) => {
    setInspectorOpen(open);
    if (!open && routeSearch?.inspect !== undefined) {
      const nextSearch = { ...routeSearch };
      nextSearch.inspect = undefined;
      navigate({
        resetScroll: false,
        search: nextSearch as never,
        to: "/dashboard/servers",
      });
    }
  };

  const toggleChecked = (id: number) => {
    setCheckedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };

  const allVisibleChecked =
    filteredServers.length > 0 &&
    filteredServers.every((s) => checkedIds.includes(s.id));

  const toggleAllVisible = () => {
    if (allVisibleChecked) {
      setCheckedIds([]);
    } else {
      setCheckedIds(filteredServers.map((s) => s.id));
    }
  };

  const canDeleteServer = (id: number) =>
    nodeReferencesReady() && !isServerReferencedByNodes(id);

  const handleBatchDelete = async () => {
    if (checkedIds.length === 0) return;
    setBatchDeleting(true);
    let deleted = 0;
    let skipped = 0;
    try {
      for (const id of checkedIds) {
        if (!canDeleteServer(id)) {
          skipped += 1;
          continue;
        }
        await deleteServer({ id } as API.DeleteServerRequest);
        deleted += 1;
      }
      if (deleted > 0) {
        toast.success(t("deleted", "Deleted"));
        setCheckedIds([]);
        if (selectedServerId && checkedIds.includes(selectedServerId)) {
          setInspectorOpen(false);
          setSelectedServerId(null);
        }
        await reloadServers();
      }
      if (skipped > 0) {
        toast.warning(
          t(
            "workbench.batchDeleteBlocked",
            "Skipped servers currently referenced by active nodes"
          )
        );
      }
    } finally {
      setBatchDeleting(false);
    }
  };

  const hasFilter = statusFilter !== "all" || Boolean(searchText.trim());

  return (
    <NetworkWorkspace>
      {isMultiplierTab ? (
        <DynamicMultiplierPanel serverCount={counts.total} />
      ) : (
        <>
          {/* Prototype 4-in-1 Network ViewBar */}
          <NetworkViewBar
            actions={
              <>
                <ServerConfig />
                <Link
                  className="v2-cta"
                  resetScroll={false}
                  search={routeSearch}
                  to="/dashboard/servers/new"
                >
                  {t("workbench.newServer", "+ New Server")}
                </Link>
              </>
            }
            serverCount={counts.total}
          />

          {/* Single-Row Prototype Filter & Search Toolbar */}
          <div className="v2-toolbar">
            <div
              aria-label={t("statusFilter", "Filter by status")}
              className="flex flex-wrap items-center gap-1.5"
              role="group"
            >
              <button
                aria-pressed={statusFilter === "all"}
                className={cn(
                  "v2-pill-filter",
                  statusFilter === "all" && "is-active"
                )}
                onClick={() => setStatusFilter("all")}
                type="button"
              >
                <span>{t("all", "All")}</span>
                <span className="font-mono tabular-nums opacity-70">
                  {counts.total}
                </span>
              </button>
              <button
                aria-pressed={statusFilter === "online"}
                className={cn(
                  "v2-pill-filter",
                  statusFilter === "online" && "is-active"
                )}
                onClick={() => setStatusFilter("online")}
                type="button"
              >
                <span className="size-1.5 rounded-full bg-[var(--admin-status-success-fg)]" />
                <span>{t("online", "Online")}</span>
                <span className="font-mono tabular-nums opacity-70">
                  {counts.online}
                </span>
              </button>
              <button
                aria-pressed={statusFilter === "warn"}
                className={cn(
                  "v2-pill-filter",
                  statusFilter === "warn" && "is-active"
                )}
                onClick={() => setStatusFilter("warn")}
                type="button"
              >
                <span className="size-1.5 rounded-full bg-[var(--admin-status-warning-fg)]" />
                <span>{t("highLoad", "High Load")}</span>
                <span className="font-mono tabular-nums opacity-70">
                  {counts.warn}
                </span>
              </button>
              <button
                aria-pressed={statusFilter === "offline"}
                className={cn(
                  "v2-pill-filter",
                  statusFilter === "offline" && "is-active"
                )}
                onClick={() => setStatusFilter("offline")}
                type="button"
              >
                <span className="size-1.5 rounded-full bg-[var(--admin-status-danger-fg)]" />
                <span>{t("offline", "Offline")}</span>
                <span className="font-mono tabular-nums opacity-70">
                  {counts.offline}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {hasFilter ? (
                <button
                  className="v2-press rounded bg-[var(--admin-brand-soft)] px-2 py-0.5 font-medium text-[11px] text-[var(--admin-brand-fg)] transition-opacity hover:opacity-85"
                  onClick={() => {
                    setStatusFilter("all");
                    setSearchText("");
                  }}
                  type="button"
                >
                  {t("workbench.clearFilter", "Clear filter ✕")}
                </button>
              ) : null}
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
                <input
                  aria-label={t(
                    "workbench.searchPlaceholder",
                    "Search node, region, or IP..."
                  )}
                  className="h-[26px] w-44 rounded-[5px] border border-border bg-[var(--admin-surface-subtle)] pr-2 pl-6.5 text-[11.5px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-[var(--admin-brand)] sm:w-52"
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder={t(
                    "workbench.searchPlaceholder",
                    "Search node, region, or IP..."
                  )}
                  type="search"
                  value={searchText}
                />
              </div>
              <button
                aria-label={t("actions.refresh", "Refresh")}
                className="v2-btn-ghost size-[26px] justify-center p-0"
                disabled={inventoryQuery.isFetching}
                onClick={reloadServers}
                title={t("actions.refresh", "Refresh")}
                type="button"
              >
                <RefreshCw
                  className={cn(
                    "size-3.5",
                    inventoryQuery.isFetching && "animate-spin"
                  )}
                />
              </button>
            </div>
          </div>

          {/* Main Split Workspace: Left Dense List + Right Non-Blocking Spring Inspector */}
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* Fixed-Column Prototype Table Header */}
              <div className="hidden h-7 shrink-0 grid-cols-[24px_48px_minmax(160px,1.5fr)_minmax(110px,1fr)_82px_94px_54px_32px] items-center gap-2 border-border border-b bg-[var(--admin-surface-subtle)] px-3.5 font-medium text-[10.5px] text-muted-foreground md:grid">
                <input
                  aria-label="Select all servers"
                  checked={allVisibleChecked}
                  className="size-3.5 cursor-pointer accent-[var(--admin-action)]"
                  onChange={toggleAllVisible}
                  type="checkbox"
                />
                <span>ID</span>
                <span>{t("workbench.colNodeIp", "Node / IP")}</span>
                <span>{t("workbench.colProtocol", "Protocol")}</span>
                <span>{t("workbench.colStatus", "Status")}</span>
                <span>{t("cpu", "CPU")}</span>
                <span className="text-right">
                  {t("workbench.colOnline", "Online")}
                </span>
                <span />
              </div>

              {/* Scrollable High-Density Server Rows */}
              <div className="v2-scroll flex-1">
                {inventoryQuery.isLoading && servers.length === 0 ? (
                  <div className="divide-y divide-border">
                    {["r1", "r2", "r3", "r4", "r5", "r6"].map((key) => (
                      <div
                        className="flex h-[46px] items-center gap-3 px-3.5"
                        key={key}
                      >
                        <div className="size-3.5 animate-pulse rounded bg-muted" />
                        <div className="h-3.5 w-10 animate-pulse rounded bg-muted" />
                        <div className="h-3.5 flex-1 animate-pulse rounded bg-muted" />
                        <div className="h-3.5 w-20 animate-pulse rounded bg-muted" />
                      </div>
                    ))}
                  </div>
                ) : filteredServers.length === 0 ? (
                  <div className="flex h-full min-h-60 flex-col items-center justify-center gap-2 p-8 text-center">
                    <div className="font-medium text-[13px] text-foreground">
                      {t("workbench.emptyTitle", "No matching servers found")}
                    </div>
                    <div className="text-[11.5px] text-muted-foreground">
                      {t(
                        "workbench.emptyHint",
                        "Try adjusting your search keywords or clearing filters"
                      )}
                    </div>
                    {hasFilter ? (
                      <button
                        className="v2-btn-outline mt-1"
                        onClick={() => {
                          setStatusFilter("all");
                          setSearchText("");
                        }}
                        type="button"
                      >
                        {t("workbench.resetFilter", "Reset filters")}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {filteredServers.map((server, index) => {
                      const health = getServerHealth(server);
                      const cpu = Number(server.status?.cpu ?? 0);
                      const enabledProtocols = (server.protocols || []).filter(
                        (p) => p.enable
                      );
                      const primaryProto = enabledProtocols[0];
                      const selected =
                        inspectorOpen && selectedServerId === server.id;
                      const checked = checkedIds.includes(server.id);
                      const barTone =
                        cpu >= 85
                          ? "bg-[var(--admin-status-danger-fg)]"
                          : cpu >= 65
                            ? "bg-[var(--admin-status-warning-fg)]"
                            : "bg-[var(--admin-brand)]";
                      const statusDot =
                        health === "offline"
                          ? "v2-offline-pulse bg-[var(--admin-status-danger-fg)]"
                          : health === "warn"
                            ? "bg-[var(--admin-status-warning-fg)]"
                            : "bg-[var(--admin-status-success-fg)]";
                      const statusLabel =
                        health === "offline"
                          ? t("offline", "Offline")
                          : health === "warn"
                            ? t("highLoad", "High Load")
                            : t("online", "Online");

                      return (
                        <div
                          className={cn(
                            "v2-row-enter group cursor-pointer border-l-2 border-l-transparent transition-colors hover:bg-[var(--admin-surface-hover)]",
                            selected &&
                              "border-l-[var(--admin-brand)] bg-[var(--admin-brand-soft)]/55 hover:bg-[var(--admin-brand-soft)]/70"
                          )}
                          key={server.id}
                          onClick={() => openInspector(server)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              openInspector(server);
                            }
                          }}
                          role="button"
                          style={
                            {
                              "--v2-row-index": Math.min(index, 14),
                            } as CSSProperties
                          }
                          tabIndex={0}
                        >
                          {/* Desktop Dense Fixed-Column Row */}
                          <div className="hidden h-[46px] grid-cols-[24px_48px_minmax(160px,1.5fr)_minmax(110px,1fr)_82px_94px_54px_32px] items-center gap-2 px-3.5 text-[12px] md:grid">
                            <input
                              aria-label={`Select ${server.name}`}
                              checked={checked}
                              className="size-3.5 cursor-pointer accent-[var(--admin-action)]"
                              onChange={() => toggleChecked(server.id)}
                              onClick={(event) => event.stopPropagation()}
                              type="checkbox"
                            />
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              #{server.id}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium text-[12.5px] text-foreground">
                                {server.name}
                              </div>
                              <div className="truncate font-mono text-[10.5px] text-muted-foreground">
                                {[server.country, server.city]
                                  .filter(Boolean)
                                  .join("/")}
                                {server.address ? ` · ${server.address}` : ""}
                              </div>
                            </div>
                            <div className="flex min-w-0 items-center gap-1 font-mono text-[10.5px] text-muted-foreground">
                              {primaryProto ? (
                                <>
                                  <span className="truncate">
                                    {primaryProto.type} :{primaryProto.port}
                                  </span>
                                  {enabledProtocols.length > 1 ? (
                                    <span className="shrink-0 rounded bg-muted px-1 text-[9.5px] text-muted-foreground">
                                      +{enabledProtocols.length - 1}
                                    </span>
                                  ) : null}
                                </>
                              ) : (
                                <span>—</span>
                              )}
                            </div>
                            <div className="inline-flex items-center gap-1.5 text-[11.5px]">
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  statusDot
                                )}
                              />
                              <span className="truncate">{statusLabel}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <div className="h-1 w-9 shrink-0 overflow-hidden rounded-full bg-border">
                                <div
                                  className={cn(
                                    "h-full rounded-full transition-all",
                                    barTone
                                  )}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, cpu))}%`,
                                  }}
                                />
                              </div>
                              <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                                {cpu.toFixed(0)}%
                              </span>
                            </div>
                            <div
                              className="flex justify-end font-medium font-mono text-[11.5px] tabular-nums"
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              <OnlineUsersCell
                                protocols={server.protocols || []}
                                status={server.status}
                              />
                            </div>
                            <div
                              className="flex justify-end"
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              <ServerRowActions
                                canDelete={() => canDeleteServer(server.id)}
                                onChanged={() => {
                                  reloadServers();
                                }}
                                onInspect={() => openInspector(server)}
                                server={server}
                              />
                            </div>
                          </div>

                          {/* Mobile Compact Card Row */}
                          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 md:hidden">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    "size-1.5 shrink-0 rounded-full",
                                    statusDot
                                  )}
                                />
                                <span className="font-mono text-[10.5px] text-muted-foreground">
                                  #{server.id}
                                </span>
                                <span className="truncate font-medium text-[12.5px] text-foreground">
                                  {server.name}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate pl-3 font-mono text-[10.5px] text-muted-foreground">
                                {server.address || "—"} · CPU {cpu.toFixed(0)}%
                                · {getOnlineUserCount(server)}{" "}
                                {t("online", "Online")}
                              </div>
                            </div>
                            <div
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              <ServerRowActions
                                canDelete={() => canDeleteServer(server.id)}
                                onChanged={() => {
                                  reloadServers();
                                }}
                                onInspect={() => openInspector(server)}
                                server={server}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Floating Frosted Glass Batch Action Bar */}
            <div
              className={cn("v2-batch-bar", checkedIds.length > 0 && "is-open")}
              role="region"
            >
              <span className="font-medium text-foreground">
                {t("workbench.selectedCount", "{{count}} selected", {
                  count: checkedIds.length,
                })}
              </span>
              <ConfirmButton
                cancelText={t("cancel", "Cancel")}
                confirmText={t("confirm", "Confirm")}
                description={t(
                  "confirmDeleteDesc",
                  "This action cannot be undone."
                )}
                onConfirm={handleBatchDelete}
                title={t("confirmDeleteTitle", "Delete selected servers?")}
                trigger={
                  <button
                    className="v2-btn-outline h-6 text-[11px] text-destructive"
                    disabled={batchDeleting}
                    type="button"
                  >
                    <Trash2 className="size-3" />
                    <span>{t("workbench.batchDelete", "Batch delete")}</span>
                  </button>
                }
              />
              <button
                className="v2-btn-ghost h-6 text-[11px]"
                onClick={() => setCheckedIds([])}
                type="button"
              >
                {t("cancel", "Cancel")}
              </button>
            </div>

            {/* Non-Blocking Inline Spring Slide-Over Inspector */}
            <ServerInspector
              onOpenChange={handleInspectorOpenChange}
              open={inspectorOpen && Boolean(inspectedServer)}
              server={inspectedServer}
            />
          </div>
        </>
      )}
    </NetworkWorkspace>
  );
}

function ServerRowActions({
  canDelete,
  onChanged,
  onInspect,
  server,
}: {
  canDelete: () => boolean;
  onChanged: () => void;
  onInspect?: () => void;
  server: API.Server;
}) {
  const { t } = useTranslation("servers");
  const { listenerIdSupported } = useServer();
  const installRef = useRef<HTMLButtonElement>(null);
  const nodeConfigRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const [copying, setCopying] = useState(false);
  const [open, setOpen] = useState(false);

  const copyServer = async () => {
    setCopying(true);
    try {
      const {
        id: _id,
        created_at: _createdAt,
        updated_at: _updatedAt,
        last_reported_at: _lastReportedAt,
        status: _status,
        ...others
      } = server as Record<string, unknown>;
      const body: API.CreateServerRequest = {
        name: others.name as string,
        country: others.country as string,
        city: others.city as string,
        address: others.address as string,
        ...((listenerIdSupported || server.listener_revision) && {
          listener_mode: !!server.listener_mode,
        }),
        protocols: (server.protocols || []).map((protocol) => ({
          ...copyListener(protocol),
          listener_id: "",
          certificate_slot: "",
        })),
      };
      const configResp = await getServerNodeConfig(
        { server_id: server.id },
        { skipErrorHandler: true }
      );
      const { override } = requireReadData(configResp.data.data);
      const createResp = await createServer(body, { skipErrorHandler: true });
      const id = (createResp.data as { data?: { id?: number } }).data?.id;
      const newServerId =
        Number.isSafeInteger(id) && Number(id) > 0 ? id : undefined;

      let overrideCopied = !override;
      if (newServerId && override) {
        try {
          await updateServerNodeConfig(
            { ...override, server_id: newServerId },
            { skipErrorHandler: true }
          );
          overrideCopied = true;
        } catch {
          // The new server already exists even if its overrides could not be saved.
        }
      }

      if (overrideCopied) {
        toast.success(t("copied", "Copied"));
      } else {
        toast.warning(
          t(
            "copyConfigIncomplete",
            "Server created. Node configuration was not copied."
          )
        );
      }
      setOpen(false);
      onChanged();
    } catch {
      toast.error(t("copyFailed", "Copy failed"));
    } finally {
      setCopying(false);
    }
  };

  return (
    <>
      <AdminActionMenu
        description={t(
          "actionsDescription",
          "Connect, configure, copy, or remove this server."
        )}
        onOpenChange={setOpen}
        open={open}
        title={t("moreActions", "More actions")}
        trigger={
          <Button
            aria-label={t("moreActions", "More actions")}
            className="size-7 rounded-[5px] text-muted-foreground hover:text-foreground"
            ref={moreTriggerRef}
            size="icon"
            title={t("moreActions", "More actions")}
            variant="ghost"
          >
            <MoreVertical className="size-3.5" />
          </Button>
        }
      >
        {onInspect ? (
          <AdminActionMenuItem icon={<Eye />} onAction={onInspect}>
            {t("inspect", "Inspect")}
          </AdminActionMenuItem>
        ) : null}
        <AdminActionMenuItem
          icon={<TerminalSquare />}
          onAction={() => installRef.current?.click()}
        >
          {t("connect", "Connect")}
        </AdminActionMenuItem>
        <AdminActionMenuItem
          icon={<Network />}
          onAction={() => nodeConfigRef.current?.click()}
        >
          {t("server_node_config.trigger", "Node Config")}
        </AdminActionMenuItem>
        <AdminActionMenuItem
          closeOnSelect={false}
          icon={<Copy />}
          loading={copying}
          loadingLabel={t("copying", "Copying server")}
          onAction={copyServer}
        >
          {t("copy", "Copy")}
        </AdminActionMenuItem>
        <AdminActionMenuDangerItem
          disabled={!canDelete()}
          icon={<Trash2 />}
          onAction={() => deleteRef.current?.click()}
        >
          {t("delete", "Delete")}
        </AdminActionMenuDangerItem>
      </AdminActionMenu>

      <ServerInstall
        server={server}
        trigger={<Button className="hidden" ref={installRef} />}
      />
      <ServerNodeConfig
        server={server}
        trigger={<Button className="hidden" ref={nodeConfigRef} />}
      />
      <ConfirmButton
        cancelText={t("cancel", "Cancel")}
        confirmText={t("confirm", "Confirm")}
        description={t("confirmDeleteDesc", "This action cannot be undone.")}
        onConfirm={async () => {
          if (!canDelete()) return false;
          await deleteServer({ id: server.id } as API.DeleteServerRequest);
          toast.success(t("deleted", "Deleted"));
          onChanged();
        }}
        restoreFocusRef={moreTriggerRef}
        title={t("confirmDeleteTitle", "Delete this server?")}
        trigger={<Button className="hidden" ref={deleteRef} />}
      />
    </>
  );
}
