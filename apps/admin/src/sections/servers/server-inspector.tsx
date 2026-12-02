import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { getSystemNodeConfig } from "@workspace/ui/services/admin/admin";
import { Check, Copy, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RadialGauge } from "@/ui/radial-gauge";
import { Sparkline } from "@/ui/sparkline";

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

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  const cpu = Number(server?.status?.cpu ?? 0);
  const mem = Number(server?.status?.mem ?? 0);
  const disk = Number(server?.status?.disk ?? 0);
  const onlineUsers = Array.isArray(server?.status?.online)
    ? server.status.online.length
    : Number(server?.status?.online ?? 0);
  const isOnline = server?.status?.status === "online";
  const isHighLoad = isOnline && (cpu >= 85 || mem >= 90);
  const enabledProtocols = (server?.protocols || []).filter((p) => p.enable);

  const loadPulsePoints = useMemo(() => {
    if (!isOnline) return [0, 0, 0, 0, 0, 0];
    const base = Math.max(8, cpu);
    return [
      Math.max(4, base * 0.68),
      Math.max(4, base * 0.82),
      Math.max(4, base * 0.75),
      Math.max(4, base * 0.94),
      Math.max(4, base * 0.86),
      base,
    ];
  }, [cpu, isOnline]);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://panel";
  const secretKey = nodeConfig?.node_secret || "<NODE_SECRET>";
  const installCmd = server
    ? `wget -N https://raw.githubusercontent.com/perfect-panel/ppanel-node/master/scripts/install.sh && bash install.sh --api-host ${origin} --server-id ${server.id} --secret-key ${secretKey}`
    : "";

  const handleCopyInstall = async () => {
    if (!installCmd) return;
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopied(true);
      toast.success(t("copySuccess", "Copied successfully"));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("copyFailed", "Copy failed"));
    }
  };

  const regionText = server
    ? [server.country, server.city].filter(Boolean).join(" / ") || "—"
    : "—";

  const statusMeta = isHighLoad
    ? {
        label: t("highLoad", "High Load"),
        softBg: "bg-[var(--admin-amber-soft)]",
        text: "text-[var(--admin-warning)]",
        dot: "bg-[var(--admin-status-warning-fg)]",
      }
    : isOnline
      ? {
          label: t("online", "Online"),
          softBg: "bg-[var(--admin-green-soft)]",
          text: "text-[var(--admin-success)]",
          dot: "bg-[var(--admin-status-success-fg)]",
        }
      : {
          label: t("offline", "Offline"),
          softBg: "bg-[var(--admin-red-soft)]",
          text: "text-[var(--admin-danger)]",
          dot: "v2-offline-pulse bg-[var(--admin-status-danger-fg)]",
        };

  const bodyContent = server ? (
    <>
      {/* Header */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-border border-b px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
            #{server.id}
          </span>
          <span className="truncate font-semibold text-[12.5px] text-foreground">
            {server.name}
          </span>
        </div>
        <button
          aria-label={t("close", "Close")}
          className="v2-btn-ghost size-6 justify-center p-0"
          onClick={() => onOpenChange(false)}
          type="button"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Scrollable Telemetry Body */}
      <div className="v2-scroll flex-1 space-y-3 p-3.5">
        {/* Status & Online Users */}
        <div className="flex items-center justify-between text-[11.5px]">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-medium text-[11px]",
              statusMeta.softBg,
              statusMeta.text
            )}
          >
            <span className={cn("size-1.5 rounded-full", statusMeta.dot)} />
            <span>{statusMeta.label}</span>
          </span>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {t("online", "Online")}{" "}
            <strong className="font-semibold text-foreground">
              {onlineUsers}
            </strong>
          </span>
        </div>

        {/* 3-Column Animated Radial Gauges */}
        <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-[var(--admin-surface-subtle)] p-2">
          <RadialGauge
            label={t("cpu", "CPU")}
            size={46}
            strokeWidth={3.5}
            tone={cpu >= 85 ? "danger" : cpu >= 65 ? "warning" : "brand"}
            value={cpu}
          />
          <RadialGauge
            label={t("memory", "Memory")}
            size={46}
            strokeWidth={3.5}
            tone={mem >= 90 ? "danger" : mem >= 75 ? "warning" : "brand"}
            value={mem}
          />
          <RadialGauge
            label={t("disk", "Disk")}
            size={46}
            strokeWidth={3.5}
            tone={disk >= 90 ? "danger" : disk >= 80 ? "warning" : "success"}
            value={disk}
          />
        </div>

        {/* Load Pulse Sparkline */}
        <div className="rounded-lg border border-border bg-[var(--admin-surface-subtle)] p-2.5">
          <div className="mb-1 flex items-center justify-between text-[10.5px]">
            <span className="text-muted-foreground">
              {t("inspector.loadPulse", "Resource Load Pulse")}
            </span>
            <span className="font-medium font-mono text-foreground tabular-nums">
              CPU {cpu.toFixed(1)}% · MEM {mem.toFixed(1)}%
            </span>
          </div>
          <Sparkline
            height={28}
            points={loadPulsePoints}
            tone={isHighLoad ? "warning" : isOnline ? "brand" : "danger"}
            width={244}
          />
        </div>

        {/* Hairline Properties */}
        <dl className="divide-y divide-border border-border border-t text-[11px]">
          <div className="flex items-center justify-between gap-2 py-1.5">
            <dt className="shrink-0 text-muted-foreground">
              {t("address", "Address")}
            </dt>
            <dd className="truncate font-mono text-foreground">
              {server.address || "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-1.5">
            <dt className="shrink-0 text-muted-foreground">
              {t("region", "Region")}
            </dt>
            <dd className="truncate text-foreground">{regionText}</dd>
          </div>
          <div className="flex items-start justify-between gap-2 py-1.5">
            <dt className="shrink-0 text-muted-foreground">
              {t("protocols", "Protocols")}
            </dt>
            <dd className="truncate text-right font-mono text-[10.5px] text-foreground">
              {enabledProtocols.length
                ? enabledProtocols
                    .map((p) => `${p.type} :${p.port}`)
                    .join(" · ")
                : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-1.5">
            <dt className="shrink-0 text-muted-foreground">
              {t("lastReported", "Last Reported")}
            </dt>
            <dd className="truncate font-mono text-[10.5px] text-muted-foreground tabular-nums">
              {server.last_reported_at
                ? new Date(server.last_reported_at).toLocaleTimeString()
                : "—"}
            </dd>
          </div>
        </dl>

        {/* Terminal Deploy Command Block */}
        <div className="rounded-md bg-[var(--admin-term-bg)] px-2.5 py-2 font-mono text-[10px] text-[var(--admin-term-fg)]">
          <div className="truncate" title={installCmd}>
            {installCmd}
          </div>
        </div>

        {/* 2-Col Prototype Action Buttons */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            className="v2-btn-outline h-7 justify-center text-[11.5px]"
            onClick={handleCopyInstall}
            type="button"
          >
            {copied ? (
              <>
                <Check className="size-3 text-emerald-500" />
                <span>{t("copied", "Copied")}</span>
              </>
            ) : (
              <>
                <Copy className="size-3" />
                <span>{t("inspector.copyDeploy", "Copy Deploy Cmd")}</span>
              </>
            )}
          </button>
          <Link
            className="v2-cta h-7 justify-center text-[11.5px]"
            params={{ serverId: String(server.id) }}
            to="/dashboard/servers/$serverId"
          >
            {t("inspector.fullEdit", "Full Edit →")}
          </Link>
        </div>
      </div>
    </>
  ) : null;

  return (
    <>
      {/* Desktop: Non-blocking Inline Spring Slide-Over Aside (Zero Dim Backdrop) */}
      <aside
        aria-hidden={!(open && server)}
        aria-label={t("inspector.title", "Server Inspector")}
        className={cn(
          "v2-inspector hidden lg:flex",
          !(open && server) && "is-closed"
        )}
      >
        {bodyContent}
      </aside>

      {/* Mobile: Responsive Bottom Sheet */}
      {open && server ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label={t("close", "Close")}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => onOpenChange(false)}
            type="button"
          />
          <div className="v2-view-enter fixed inset-x-0 bottom-0 z-50 flex max-h-[82svh] flex-col overflow-hidden rounded-t-2xl border-border border-t bg-popover shadow-2xl">
            <div className="mx-auto mt-2 mb-0.5 h-1 w-8 rounded-full bg-[var(--admin-border-strong)]" />
            {bodyContent}
          </div>
        </div>
      ) : null}
    </>
  );
}
