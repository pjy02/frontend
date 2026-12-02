import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { getSystemNodeConfig } from "@workspace/ui/services/admin/admin";
import { Check, Copy, ExternalLink, Terminal } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { StatusChip } from "@/components/status-chip";
import { InspectorDrawer } from "@/ui/inspector-drawer";
import { RadialGauge } from "@/ui/radial-gauge";

export interface ServerInspectorProps {
  server: API.Server | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ServerInspector({
  server,
  open,
  onOpenChange,
}: ServerInspectorProps) {
  const { t } = useTranslation("servers");
  const [copied, setCopied] = useState(false);

  const { data: nodeConfig } = useQuery({
    queryKey: ["getSystemNodeConfig"],
    queryFn: async () => {
      const { data } = await getSystemNodeConfig();
      return data.data;
    },
    enabled: open && Boolean(server),
  });

  if (!server) {
    return (
      <InspectorDrawer
        onOpenChange={onOpenChange}
        open={open}
        title={t("inspector.title", "Server Inspector")}
      >
        <div className="py-12 text-center text-muted-foreground text-sm">
          {t("notAvailable", "Not Available")}
        </div>
      </InspectorDrawer>
    );
  }

  const cpu = Number(server.status?.cpu ?? 0);
  const mem = Number(server.status?.mem ?? 0);
  const disk = Number(server.status?.disk ?? 0);
  const onlineUsers = Array.isArray(server.status?.online)
    ? server.status.online.length
    : Number(server.status?.online ?? 0);
  const isOnline = server.status?.status === "online";
  const enabledProtocols = (server.protocols || []).filter((p) => p.enable);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://panel";
  const secretKey = nodeConfig?.node_secret || "<NODE_SECRET>";
  const installCmd = `wget -N https://raw.githubusercontent.com/perfect-panel/ppanel-node/master/scripts/install.sh && bash install.sh --api-host ${origin} --server-id ${server.id} --secret-key ${secretKey}`;

  const handleCopyInstall = async () => {
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopied(true);
      toast.success(t("copySuccess", "Copied successfully"));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("copyFailed", "Copy failed"));
    }
  };

  return (
    <InspectorDrawer
      footer={
        <>
          <Button
            onClick={() => onOpenChange(false)}
            size="sm"
            variant="outline"
          >
            {t("close", "Close")}
          </Button>
          <Button asChild size="sm">
            <Link
              params={{ serverId: String(server.id) }}
              to="/dashboard/servers/$serverId"
            >
              <span>{t("edit", "Edit")}</span>
              <ExternalLink className="ml-1 size-3.5" />
            </Link>
          </Button>
        </>
      }
      headerBadge={
        isOnline ? (
          <StatusChip pulse tone="success">
            {t("online", "Online")}
          </StatusChip>
        ) : (
          <StatusChip tone="danger">{t("offline", "Offline")}</StatusChip>
        )
      }
      onOpenChange={onOpenChange}
      open={open}
      subtitle={`${server.country || ""}${server.country && server.city ? " / " : ""}${server.city || ""} · ${server.address || "—"}`}
      title={
        <span className="flex items-center gap-2">
          <span className="font-mono text-muted-foreground text-xs">
            #{server.id}
          </span>
          <span>{server.name}</span>
        </span>
      }
    >
      <div className="space-y-5">
        {/* Radial Resource Telemetry */}
        <section aria-label={t("inspector.telemetry", "Resource telemetry")}>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
              {t("inspector.telemetry", "Live Telemetry")}
            </h3>
            <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
              {t("onlineUsers", "Online Users")}:{" "}
              <strong className="font-semibold text-foreground">
                {onlineUsers}
              </strong>
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/25 p-3">
            <RadialGauge
              label={t("cpu", "CPU")}
              tone={cpu >= 85 ? "danger" : cpu >= 65 ? "warning" : "brand"}
              value={cpu}
            />
            <RadialGauge
              label={t("memory", "Memory")}
              tone={mem >= 90 ? "danger" : mem >= 75 ? "warning" : "brand"}
              value={mem}
            />
            <RadialGauge
              label={t("disk", "Disk")}
              tone={disk >= 90 ? "danger" : disk >= 80 ? "warning" : "success"}
              value={disk}
            />
          </div>
        </section>

        {/* Hairline Server Properties */}
        <section>
          <h3 className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wider">
            {t("inspector.properties", "Server Details")}
          </h3>
          <dl className="divide-y divide-border rounded-lg border border-border text-[12.5px]">
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">
                {t("address", "Address")}
              </dt>
              <dd className="truncate font-mono text-foreground">
                {server.address || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">{t("region", "Region")}</dt>
              <dd className="truncate font-medium text-foreground">
                {[server.country, server.city].filter(Boolean).join(" / ") ||
                  "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">
                {t("lastReported", "Last Reported")}
              </dt>
              <dd className="font-mono text-foreground tabular-nums">
                {server.last_reported_at
                  ? new Date(server.last_reported_at).toLocaleString()
                  : "—"}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3 px-3 py-2">
              <dt className="shrink-0 pt-0.5 text-muted-foreground">
                {t("protocols", "Protocols")}
              </dt>
              <dd className="flex flex-wrap justify-end gap-1">
                {enabledProtocols.length ? (
                  enabledProtocols.map((p, idx) => (
                    <Badge
                      className="font-mono font-normal text-[10.5px]"
                      key={`${p.type}-${p.port}-${idx}`}
                      variant="secondary"
                    >
                      {p.type}:{p.port}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* Terminal One-Click Install Command */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 font-medium text-muted-foreground text-xs uppercase tracking-wider">
              <Terminal className="size-3.5" />
              <span>{t("install", "Deploy Command")}</span>
            </h3>
            <Button
              className="h-6 gap-1 px-2 text-[11px]"
              onClick={handleCopyInstall}
              size="sm"
              variant="outline"
            >
              {copied ? (
                <>
                  <Check className="size-3 text-emerald-500" />
                  <span>{t("copied", "Copied")}</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>{t("copy", "Copy")}</span>
                </>
              )}
            </Button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11.5px] text-zinc-100 leading-relaxed">
            <code className="break-all">{installCmd}</code>
          </div>
        </section>
      </div>
    </InspectorDrawer>
  );
}
