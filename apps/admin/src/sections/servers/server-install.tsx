"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { getSystemNodeConfig as getNodeConfig } from "@workspace/ui/services/admin/admin";
import {
  type ChangeEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ReadBoundary,
  readReady,
  requireReadData,
} from "@/components/read-boundary";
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
import {
  resetApiHostOverride,
  resolveDefaultApiHost,
  resolveEffectiveApiHost,
  saveApiHostOverride,
} from "./api-host";

type Props = {
  server: API.Server;
  trigger?: ReactNode;
};

function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

export default function ServerInstall({ server, trigger }: Props) {
  const { t } = useTranslation("servers");
  const { common } = useGlobalStore();
  const [open, setOpen] = useState(false);
  const [domain, setDomain] = useState("");
  const defaultHost = useMemo(
    () => resolveDefaultApiHost({ customData: common.site.custom_data }),
    [common.site.custom_data]
  );

  const readQuery = useQuery({
    queryKey: ["getNodeConfig"],
    queryFn: async () => {
      const { data } = await getNodeConfig();
      return requireReadData(data.data);
    },
    enabled: open,
  });
  const { data: cfgResp } = readQuery;

  useEffect(() => {
    if (open) {
      setDomain(
        resolveEffectiveApiHost({ customData: common.site.custom_data })
      );
    }
  }, [open, common.site.custom_data]);

  const installCommand = useMemo(() => {
    const secret = cfgResp?.node_secret ?? "";
    const effectiveDomain = domain.trim() || defaultHost;
    return `wget -N https://raw.githubusercontent.com/perfect-panel/ppanel-node/master/scripts/install.sh && bash install.sh --api-host ${shellQuote(effectiveDomain)} --server-id ${Number(server.id)} --secret-key ${shellQuote(secret)}`;
  }, [domain, defaultHost, server.id, cfgResp?.node_secret]);

  async function handleCopy() {
    if (!(readReady(readQuery) && cfgResp?.node_secret)) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(installCommand);
      } else {
        // fallback for environments without clipboard API
        const el = document.createElement("textarea");
        el.value = installCommand;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      toast.success(t("copied", "Copied"));
      setOpen(false);
    } catch {
      toast.error(t("copyFailed", "Copy failed"));
    }
  }

  const onDomainChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setDomain(e.target.value);
    saveApiHostOverride(e.target.value);
  }, []);

  const handleResetDomain = useCallback(() => {
    resetApiHostOverride();
    setDomain(defaultHost);
  }, [defaultHost]);

  const hasCustomOverride =
    domain.trim().replace(/\/+$/, "") !== defaultHost && Boolean(defaultHost);
  return (
    <WorkspaceDialog onOpenChange={setOpen} open={open}>
      <WorkspaceDialogTrigger asChild>
        {trigger ?? (
          <Button variant="secondary">{t("connect", "Connect")}</Button>
        )}
      </WorkspaceDialogTrigger>

      <WorkspaceDialogContent size="sm">
        <WorkspaceDialogHeader>
          <WorkspaceDialogTitle className="truncate">
            {t("oneClickInstall", "One-click Install")}
          </WorkspaceDialogTitle>
          <WorkspaceDialogDescription className="truncate font-mono text-xs">
            #{server.id} · {server.name}
            {server.address ? ` · ${server.address}` : ""}
          </WorkspaceDialogDescription>
        </WorkspaceDialogHeader>

        <WorkspaceDialogBody className="space-y-4">
          <ReadBoundary query={readQuery}>
            <div className="space-y-4">
              {!cfgResp?.node_secret && (
                <p
                  className="rounded-md border border-amber-500/30 bg-[var(--admin-amber-soft)] px-3 py-2 text-[12px] text-[var(--admin-warning)]"
                  role="status"
                >
                  {t(
                    "installConfigurationMissing",
                    "Set the global node secret in Node configuration before copying an installation command."
                  )}
                </p>
              )}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs">{t("apiHost", "API Host")}</Label>
                  {hasCustomOverride ? (
                    <button
                      className="text-[11px] text-[var(--admin-brand-fg)] hover:underline"
                      onClick={handleResetDomain}
                      type="button"
                    >
                      {t("apiHostReset", "Reset default")}
                    </button>
                  ) : null}
                </div>
                <Input
                  className="h-8 font-mono text-xs"
                  onChange={onDomainChange}
                  placeholder={
                    defaultHost ||
                    t("apiHostPlaceholder", "http(s)://example.com")
                  }
                  value={domain}
                />
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {t(
                    "apiHostPersistHint",
                    'Set VITE_API_BASE_URL / VITE_NODE_API_HOST or {"api_host": "..."} in Site Configuration → Custom Data to persist across rebuilds.'
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {t("installCommand", "Install command")}
                </Label>
                <textarea
                  aria-label={t("installCommand", "Install command")}
                  className="min-h-28 w-full resize-none break-all rounded-lg border border-border bg-[var(--admin-term-bg)] p-3 font-mono text-[11.5px] text-[var(--admin-term-fg)] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
                  readOnly
                  value={installCommand}
                />
              </div>
            </div>
          </ReadBoundary>
        </WorkspaceDialogBody>

        <WorkspaceDialogFooter className="flex-row justify-end gap-2">
          <Button onClick={() => setOpen(false)} variant="outline">
            {t("close", "Close")}
          </Button>
          <Button
            disabled={!(readReady(readQuery) && cfgResp?.node_secret)}
            onClick={handleCopy}
          >
            {t("copyAndClose", "Copy and Close")}
          </Button>
        </WorkspaceDialogFooter>
      </WorkspaceDialogContent>
    </WorkspaceDialog>
  );
}
