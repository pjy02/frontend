import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { getSystemNodeConfig } from "@workspace/ui/services/admin/admin";
import { Check, Copy, Terminal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useGlobalStore } from "@/stores/global";
import { RadialGauge } from "@/ui/radial-gauge";
import { Sparkline } from "@/ui/sparkline";
import { useInstallApiHost } from "./api-host";

export interface ServerInspectorProps {
  server: API.Server | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Real per-server CPU sample ring buffer accumulated across live telemetry refreshes
const MAX_TELEMETRY_SAMPLES = 12;
const serverCpuSamples = new Map<number, number[]>();

function recordServerSample(serverId: number, cpu: number): number[] {
  const prev = serverCpuSamples.get(serverId) ?? [];
  const rounded = Number(cpu.toFixed(1));
  if (prev.length === 0 || prev.at(-1) !== rounded) {
    const next = [...prev, rounded].slice(-MAX_TELEMETRY_SAMPLES);
    serverCpuSamples.set(serverId, next);
    return next;
  }
  return prev;
}

export function ServerInspector({
  server,
  open,
  onOpenChange,
}: ServerInspectorProps) {
  const { t } = useTranslation("servers");
  const { common } = useGlobalStore();
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const apiHost = useInstallApiHost(common.site.custom_data);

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

  const liveSamples = server ? recordServerSample(server.id, cpu) : [];

  const secretKey = nodeConfig?.node_secret || "<NODE_SECRET>";
  const installCmd = server
    ? `wget -N https://raw.githubusercontent.com/perfect-panel/ppanel-node/master/scripts/install.sh && bash install.sh --api-host '${apiHost.replaceAll("'", "'\\''")}' --server-id ${server.id} --secret-key '${secretKey.replaceAll("'", "'\\''")}'`
    : "";

  const handleCopyInstall = async () => {
    if (!installCmd) return;
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopiedCmd(true);
      toast.success(t("copySuccess", "Copied successfully"));
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      toast.error(t("copyFailed", "Copy failed"));
    }
  };

  const handleCopyAddress = async () => {
    if (!server?.address) return;
    try {
      await navigator.clipboard.writeText(server.address);
      setCopiedAddr(true);
      toast.success(t("copySuccess", "Copied successfully"));
      setTimeout(() => setCopiedAddr(false), 1500);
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
          dot: "v2-sonar-dot",
        }
      : {
          label: t("offline", "Offline"),
          softBg: "bg-[var(--admin-red-soft)]",
          text: "text-[var(--admin-danger)]",
          dot: "v2-offline-pulse bg-[var(--admin-status-danger-fg)]",
        };

  const resourceBars = [
    {
      key: "cpu",
      label: t("cpu", "CPU"),
      value: cpu,
      color:
        cpu >= 85
          ? "bg-[var(--admin-status-danger-fg)]"
          : cpu >= 65
            ? "bg-[var(--admin-status-warning-fg)]"
            : "bg-[var(--admin-brand)]",
    },
    {
      key: "mem",
      label: t("memory", "Memory"),
      value: mem,
      color:
        mem >= 90
          ? "bg-[var(--admin-status-danger-fg)]"
          : mem >= 75
            ? "bg-[var(--admin-status-warning-fg)]"
            : "bg-[var(--admin-brand)]",
    },
    {
      key: "disk",
      label: t("disk", "Disk"),
      value: disk,
      color:
        disk >= 90
          ? "bg-[var(--admin-status-danger-fg)]"
          : disk >= 80
            ? "bg-[var(--admin-status-warning-fg)]"
            : "bg-[var(--admin-status-success-fg)]",
    },
  ];

  const bodyContent = server ? (
    <>
      {/* Sticky Header */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-border border-b px-3.5">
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
          className="v2-btn-ghost size-6 shrink-0 justify-center p-0"
          onClick={() => onOpenChange(false)}
          type="button"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Scrollable Rich Body */}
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
            size={48}
            strokeWidth={3.5}
            tone={cpu >= 85 ? "danger" : cpu >= 65 ? "warning" : "brand"}
            value={cpu}
          />
          <RadialGauge
            label={t("memory", "Memory")}
            size={48}
            strokeWidth={3.5}
            tone={mem >= 90 ? "danger" : mem >= 75 ? "warning" : "brand"}
            value={mem}
          />
          <RadialGauge
            label={t("disk", "Disk")}
            size={48}
            strokeWidth={3.5}
            tone={disk >= 90 ? "danger" : disk >= 80 ? "warning" : "success"}
            value={disk}
          />
        </div>

        {/* Real Per-Server Resource Breakdown & Live Sampled Trend */}
        <div className="space-y-2 rounded-lg border border-border bg-[var(--admin-surface-subtle)] p-2.5">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-medium text-foreground">
              {t("inspector.resourceBreakdown", "Resource Breakdown")}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {liveSamples.length >= 2
                ? `${t("inspector.loadPulse", "Live Load Samples")} (${liveSamples.length})`
                : t("inspector.samplingHint", "Live polling")}
            </span>
          </div>
          <div className="space-y-1.5">
            {resourceBars.map((bar) => (
              <div
                className="grid grid-cols-[36px_minmax(0,1fr)_40px] items-center gap-2 text-[10.5px]"
                key={bar.key}
              >
                <span className="text-muted-foreground">{bar.label}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-border">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      bar.color
                    )}
                    style={{
                      width: `${Math.min(100, Math.max(0, bar.value))}%`,
                    }}
                  />
                </div>
                <span className="text-right font-mono text-foreground tabular-nums">
                  {bar.value.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
          {liveSamples.length >= 2 ? (
            <div className="border-border/80 border-t pt-2">
              <Sparkline
                height={24}
                points={liveSamples}
                tone={isHighLoad ? "warning" : isOnline ? "brand" : "danger"}
                width={260}
              />
            </div>
          ) : null}
        </div>

        {/* Enabled Protocols Pills (Zero Clipping) */}
        <div className="space-y-1.5 rounded-lg border border-border bg-[var(--admin-surface-subtle)] p-2.5">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-medium text-foreground">
              {t("inspector.enabledProtocols", "Enabled Protocols")}
            </span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {enabledProtocols.length}
            </span>
          </div>
          {enabledProtocols.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {enabledProtocols.map((p, idx) => (
                <span
                  className="inline-flex items-center gap-1 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10.5px] text-foreground"
                  key={p.listener_id || `${p.type}-${p.port}-${idx}`}
                  title={
                    p.listener_id
                      ? [
                          p.type,
                          p.transport,
                          p.path || p.service_name,
                          p.listener_id,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : undefined
                  }
                >
                  <span>{p.type}</span>
                  {p.listener_id && p.transport ? (
                    <span className="text-[9.5px] text-muted-foreground uppercase">
                      {p.transport}
                    </span>
                  ) : null}
                  <span className="text-muted-foreground">:{p.port}</span>
                  {p.ratio !== undefined && p.ratio !== 1 ? (
                    <span className="text-[9.5px] text-[var(--admin-brand-fg)]">
                      {p.ratio}x
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-muted-foreground">—</div>
          )}
        </div>

        {/* Hairline Properties */}
        <dl className="divide-y divide-border rounded-lg border border-border bg-card px-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="shrink-0 text-muted-foreground">
              {t("address", "Address")}
            </dt>
            <dd className="flex min-w-0 items-center gap-1">
              <span
                className="truncate font-mono text-foreground"
                title={server.address || ""}
              >
                {server.address || "—"}
              </span>
              {server.address ? (
                <button
                  aria-label={t("inspector.copyAddress", "Copy address")}
                  className="v2-btn-ghost size-5 shrink-0 justify-center p-0"
                  onClick={handleCopyAddress}
                  title={t("inspector.copyAddress", "Copy address")}
                  type="button"
                >
                  {copiedAddr ? (
                    <Check className="size-3 text-emerald-500" />
                  ) : (
                    <Copy className="size-3" />
                  )}
                </button>
              ) : null}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="shrink-0 text-muted-foreground">
              {t("region", "Region")}
            </dt>
            <dd className="truncate text-foreground">{regionText}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="shrink-0 text-muted-foreground">
              {t("lastReported", "Last Reported")}
            </dt>
            <dd className="truncate font-mono text-[10.5px] text-muted-foreground tabular-nums">
              {server.last_reported_at
                ? new Date(server.last_reported_at).toLocaleString()
                : "—"}
            </dd>
          </div>
        </dl>

        {/* Multi-line Terminal Deploy Command Block (Zero Truncation) */}
        <div className="overflow-hidden rounded-lg border border-border">
          <div className="flex items-center justify-between border-border border-b bg-[var(--admin-surface-subtle)] px-2.5 py-1.5 text-[10.5px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Terminal className="size-3 text-muted-foreground" />
              <span>{t("inspector.deployCommand", "Deploy Command")}</span>
            </span>
            <button
              className="v2-btn-ghost h-5 px-1.5 text-[10.5px]"
              onClick={handleCopyInstall}
              type="button"
            >
              {copiedCmd ? (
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
            </button>
          </div>
          <div className="max-h-24 overflow-y-auto bg-[var(--admin-term-bg)] p-2.5 font-mono text-[10px] text-[var(--admin-term-fg)] leading-relaxed">
            <code className="break-all">{installCmd}</code>
          </div>
        </div>
      </div>

      {/* Pinned Sticky Footer Action Bar (Zero Bottom Dead Space) */}
      <div className="mt-auto grid shrink-0 grid-cols-2 gap-2 border-border border-t bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          className="v2-btn-outline h-8 justify-center text-[11.5px]"
          onClick={handleCopyInstall}
          type="button"
        >
          {copiedCmd ? (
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
          className="v2-cta h-8 justify-center text-[11.5px]"
          params={{ serverId: String(server.id) }}
          to="/dashboard/servers/$serverId"
        >
          {t("inspector.fullEdit", "Full Edit →")}
        </Link>
      </div>
    </>
  ) : null;

  return (
    <>
      {/* Desktop: Non-blocking Inline Spring Slide-Over Aside (Zero Dim Backdrop) */}
      <aside
        aria-hidden={!(open && server)}
        aria-label={t("inspector.title", "Node Details")}
        className={cn(
          "v2-inspector hidden lg:flex",
          !(open && server) && "is-closed"
        )}
      >
        {bodyContent}
      </aside>

      {/* Mobile: Portaled Responsive Bottom Sheet (escapes ancestor stacking contexts above MobileTabBar) */}
      {open && server && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-50 lg:hidden">
              <button
                aria-label={t("close", "Close")}
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
                onClick={() => onOpenChange(false)}
                type="button"
              />
              <div className="v2-view-enter fixed inset-x-0 bottom-0 z-50 flex max-h-[85svh] flex-col overflow-hidden rounded-t-2xl border-border border-t bg-popover shadow-2xl">
                <div className="mx-auto mt-2 mb-0.5 h-1 w-8 rounded-full bg-[var(--admin-border-strong)]" />
                {bodyContent}
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
