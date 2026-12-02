"use client";

import { Link, useSearch } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import {
  ProTable,
  type ProTableActions,
} from "@workspace/ui/composed/pro-table/pro-table";
import {
  postServerCreate as createServer,
  postServerOpenApiDelete as deleteServer,
  getServerList as filterServerList,
  getServerNodeConfig,
  postServerNodeConfigUpdate as updateServerNodeConfig,
} from "@workspace/ui/services/admin/admin";
import {
  Copy,
  MoreVertical,
  Network,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AdminActionMenu,
  AdminActionMenuDangerItem,
  AdminActionMenuItem,
} from "@/components/admin-action-menu";
import { PageHeader } from "@/components/page-header";
import { requireReadData } from "@/components/read-boundary";
import { StatusChip } from "@/components/status-chip";
import { useNode } from "@/stores/node";
import { readServerInventory, refreshServerInventory } from "@/stores/server";
import {
  inventorySearchTerm,
  matchesInventorySearch,
} from "@/utils/inventory-search";
import DynamicMultiplier from "./dynamic-multiplier";
import OnlineUsersCell from "./online-users-cell";
import ServerConfig from "./server-config";
import ServerInstall from "./server-install";
import ServerNodeConfig from "./server-node-config";
import { saveServerOrder } from "./sort-servers";

function PctBar({ value, label }: { value: number; label: string }) {
  const percentage = Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : null;
  const barColor =
    percentage === null
      ? "bg-transparent"
      : percentage >= 85
        ? "bg-destructive"
        : percentage >= 65
          ? "bg-amber-500"
          : "bg-[var(--admin-brand)]";
  return (
    <div className="flex min-w-24 items-center gap-2">
      <div
        aria-label={label}
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={percentage ?? undefined}
        className="h-1 w-11 shrink-0 overflow-hidden rounded-full bg-border/80"
        role="progressbar"
      >
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${percentage ?? 0}%` }}
        />
      </div>
      <span className="w-10 text-right font-mono text-muted-foreground text-xs tabular-nums leading-none">
        {percentage === null ? "—" : `${percentage.toFixed(1)}%`}
      </span>
    </div>
  );
}

function RegionIpCell({
  country,
  city,
  ip,
  notAvailableText,
}: {
  country?: string;
  city?: string;
  ip?: string;
  notAvailableText: string;
}) {
  const region =
    [country, city].filter(Boolean).join(" / ") || notAvailableText;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="text-[13px] text-foreground">{region}</span>
      <span className="font-mono text-muted-foreground text-xs tabular-nums">
        {ip || notAvailableText}
      </span>
    </div>
  );
}

function ServerStatusChip({ status }: { status?: string }) {
  const { t } = useTranslation("servers");
  if (status === "online") {
    return (
      <StatusChip pulse tone="success">
        {t("online", "Online")}
      </StatusChip>
    );
  }
  return (
    <StatusChip>
      {status === "offline"
        ? t("offline", "Offline")
        : t("statusUnknown", "Unknown")}
    </StatusChip>
  );
}

interface ServersProps {
  actionRef?: RefObject<ProTableActions | null>;
}

export default function Servers({ actionRef }: ServersProps) {
  const { t } = useTranslation("servers");
  const routeSearch = useSearch({ strict: false });
  const {
    fetchNodes,
    isServerReferencedByNodes,
    loadFailed,
    nodeReferencesReady,
  } = useNode();

  const internalActionRef = useRef<ProTableActions>(null);
  const ref = actionRef ?? internalActionRef;
  const canDeleteServer = (id: number) =>
    nodeReferencesReady() && !isServerReferencedByNodes(id);

  return (
    <div className="space-y-0">
      <PageHeader
        actions={
          <>
            <DynamicMultiplier />
            <ServerConfig />
            <Button asChild size="sm">
              <Link
                resetScroll={false}
                search={routeSearch}
                to="/dashboard/servers/new"
              >
                {t("create", "Create")}
              </Link>
            </Button>
          </>
        }
        description={t(
          "pageDescription",
          "Manage server capacity, connectivity, protocols, and node runtime configuration."
        )}
        eyebrow={t("infrastructure", "Infrastructure")}
        title={t("pageTitle", "Servers")}
      />
      {loadFailed && (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-muted-foreground text-sm">
            {t(
              "nodeReferencesUnavailable",
              "Could not verify node references. Destructive actions are unavailable until the list is refreshed."
            )}
          </p>
          <Button onClick={fetchNodes} size="sm" variant="outline">
            {t("components:read.retry", "Retry")}
          </Button>
        </div>
      )}
      <ProTable<API.Server, { search: string }>
        action={ref}
        actions={{
          visibleCount: 2,
          render: (row) => [
            <Button
              asChild
              className="h-7 px-2 text-muted-foreground text-xs hover:text-foreground"
              key="edit"
              size="sm"
              variant="ghost"
            >
              <Link
                params={{ serverId: String(row.id) }}
                resetScroll={false}
                search={routeSearch}
                to="/dashboard/servers/$serverId"
              >
                {t("edit", "Edit")}
              </Link>
            </Button>,
            <ServerRowActions
              canDelete={() => canDeleteServer(row.id)}
              key="more"
              onChanged={(options) => {
                refreshServerInventory();
                ref.current?.refresh(options);
              }}
              server={row}
            />,
          ],
          batchRender(rows) {
            const canDeleteSelection = () =>
              rows.every((row) => canDeleteServer(row.id));
            return [
              <ConfirmButton
                cancelText={t("cancel", "Cancel")}
                confirmText={t("confirm", "Confirm")}
                description={t(
                  "confirmDeleteDesc",
                  "This action cannot be undone."
                )}
                key="delete"
                onConfirm={async () => {
                  if (!canDeleteSelection()) return false;
                  const results = await Promise.allSettled(
                    rows.map((r) => deleteServer({ id: r.id }))
                  );
                  refreshServerInventory();
                  ref.current?.refresh({
                    reason: "delete",
                    rowIds: rows.map((row) => row.id),
                  });
                  if (results.some((result) => result.status === "rejected")) {
                    return false;
                  }
                  toast.success(t("deleted", "Deleted"));
                }}
                title={t("confirmDeleteTitle", "Delete this server?")}
                trigger={
                  <Button
                    disabled={!canDeleteSelection()}
                    variant="destructive"
                  >
                    {t("delete", "Delete")}
                  </Button>
                }
              />,
            ];
          },
        }}
        columns={[
          {
            accessorKey: "id",
            header: t("id", "ID"),
            cell: ({ row }) => (
              <span className="font-mono text-muted-foreground text-xs tabular-nums">
                #{String(row.getValue("id"))}
              </span>
            ),
          },
          { accessorKey: "name", header: t("name", "Name") },
          {
            id: "region_ip",
            header: t("address", "Address"),
            cell: ({ row }) => (
              <RegionIpCell
                city={row.original.city as unknown as string}
                country={row.original.country as unknown as string}
                ip={row.original.address as unknown as string}
                notAvailableText={t("notAvailable", "Not Available")}
              />
            ),
          },
          {
            accessorKey: "protocols",
            header: t("protocols", "Protocols"),
            cell: ({ row }) => {
              const list = row.original.protocols.filter(
                (p) => p.enable
              ) as API.Protocol[];
              if (!list.length) return "—";
              return (
                <div className="flex flex-wrap gap-1">
                  {list.map((p, idx) => {
                    const ratio = Number(p.ratio ?? 1) || 1;
                    return (
                      <span
                        className="inline-flex items-center gap-1 rounded-[4px] border border-border/80 bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] tabular-nums"
                        key={idx}
                      >
                        <span className="font-medium text-foreground capitalize">
                          {p.type}
                        </span>
                        <span className="text-muted-foreground">:{p.port}</span>
                        {ratio !== 1 && (
                          <span className="text-[10px] text-muted-foreground">
                            {ratio.toFixed(2)}x
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              );
            },
          },

          {
            id: "status",
            header: t("status", "Status"),
            cell: ({ row }) => (
              <ServerStatusChip status={row.original.status?.status} />
            ),
          },
          {
            id: "cpu",
            header: t("cpu", "CPU"),
            cell: ({ row }) => (
              <PctBar
                label={t("cpu", "CPU")}
                value={(row.original.status?.cpu as unknown as number) ?? 0}
              />
            ),
          },
          {
            id: "mem",
            header: t("memory", "Memory"),
            cell: ({ row }) => (
              <PctBar
                label={t("memory", "Memory")}
                value={(row.original.status?.mem as unknown as number) ?? 0}
              />
            ),
          },
          {
            id: "disk",
            header: t("disk", "Disk"),
            cell: ({ row }) => (
              <PctBar
                label={t("disk", "Disk")}
                value={(row.original.status?.disk as unknown as number) ?? 0}
              />
            ),
          },

          {
            id: "online_users",
            header: t("onlineUsers", "Online Users"),
            cell: ({ row }) => (
              <OnlineUsersCell
                status={row.original.status as API.ServerStatus}
              />
            ),
          },
        ]}
        header={{
          title: t("inventoryTitle", "Server inventory"),
        }}
        mobile={{
          getAriaLabel: (row) => String(row.name || row.id),
          render: (row) => {
            const protocols = (row.protocols || []).filter(
              (protocol) => protocol.enable
            );
            const onlineUsers = Array.isArray(row.status?.online)
              ? row.status.online.length
              : Number(row.status?.online || 0);

            return (
              <div className="admin-tablet-server-summary space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge className="shrink-0">{row.id}</Badge>
                      <h2 className="truncate font-semibold text-base">
                        {row.name || t("notAvailable", "Not Available")}
                      </h2>
                    </div>
                    <p className="mt-1 text-muted-foreground text-sm">
                      {[row.country, row.city].filter(Boolean).join(" · ") ||
                        t("notAvailable", "Not Available")}
                    </p>
                  </div>
                  <ServerStatusChip status={row.status?.status} />
                </div>

                <div className="rounded-lg bg-muted/45 px-3 py-2 font-mono text-sm [overflow-wrap:anywhere]">
                  {row.address || t("notAvailable", "Not Available")}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {protocols.length ? (
                    protocols.map((protocol, index) => (
                      <Badge
                        key={`${protocol.type}-${protocol.port}-${index}`}
                        variant="outline"
                      >
                        {protocol.type} · {protocol.port} ·{" "}
                        {Number(protocol.ratio || 1).toFixed(2)}x
                      </Badge>
                    ))
                  ) : (
                    <span className="text-muted-foreground text-sm">—</span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 border-y py-3">
                  <div className="min-w-0 space-y-1.5">
                    <span className="text-muted-foreground text-xs">
                      {t("cpu", "CPU")}
                    </span>
                    <PctBar
                      label={t("cpu", "CPU")}
                      value={Number(row.status?.cpu || 0)}
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <span className="text-muted-foreground text-xs">
                      {t("memory", "Memory")}
                    </span>
                    <PctBar
                      label={t("memory", "Memory")}
                      value={Number(row.status?.mem || 0)}
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <span className="text-muted-foreground text-xs">
                      {t("disk", "Disk")}
                    </span>
                    <PctBar
                      label={t("disk", "Disk")}
                      value={Number(row.status?.disk || 0)}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {t("onlineUsers", "Online Users")}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {onlineUsers}
                  </span>
                </div>
              </div>
            );
          },
        }}
        onSort={async (source, target, items) => {
          const result = await saveServerOrder(source, target, items);
          if (result.changed) {
            refreshServerInventory();
            toast.success(t("sorted_success", "Sorted successfully"));
          }
          return result.items;
        }}
        params={[{ key: "search" }]}
        request={async (pagination, filter, { refresh, signal }) => {
          const term = inventorySearchTerm(filter?.search);
          if (term) {
            const servers = await readServerInventory({ refresh, signal });
            const matches = servers.filter((server) =>
              matchesInventorySearch(server, term)
            );
            const start = (pagination.page - 1) * pagination.size;
            return {
              list: matches.slice(start, start + pagination.size),
              total: matches.length,
            };
          }
          const { data } = await filterServerList(
            {
              page: pagination.page,
              size: pagination.size,
            },
            { signal }
          );
          const list = (data?.data?.list || []) as API.Server[];
          const total = (data?.data?.total ?? list.length) as number;
          return { list, total };
        }}
      />
    </div>
  );
}

function ServerRowActions({
  canDelete,
  onChanged,
  server,
}: {
  canDelete: () => boolean;
  onChanged: (options: Parameters<ProTableActions["refresh"]>[0]) => void;
  server: API.Server;
}) {
  const { t } = useTranslation("servers");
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
        protocols: (others.protocols as API.Protocol[]) || [],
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
      onChanged({
        reason: "create",
        rowIds: newServerId ? [newServerId] : undefined,
      });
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
            className="size-8 rounded-full"
            ref={moreTriggerRef}
            size="icon"
            title={t("moreActions", "More actions")}
            variant="ghost"
          >
            <MoreVertical />
          </Button>
        }
      >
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
          onChanged({ reason: "delete", rowIds: [server.id] });
        }}
        restoreFocusRef={moreTriggerRef}
        title={t("confirmDeleteTitle", "Delete this server?")}
        trigger={<Button className="hidden" ref={deleteRef} />}
      />
    </>
  );
}
