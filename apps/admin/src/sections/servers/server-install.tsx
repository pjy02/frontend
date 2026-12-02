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

type Props = {
  server: API.Server;
  trigger?: ReactNode;
};

function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

export default function ServerInstall({ server, trigger }: Props) {
  const { t } = useTranslation("servers");
  const [open, setOpen] = useState(false);
  const [domain, setDomain] = useState("");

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
      const host = localStorage.getItem("API_HOST") ?? window.location.origin;
      setDomain(host);
    }
  }, [open]);

  const installCommand = useMemo(() => {
    const secret = cfgResp?.node_secret ?? "";
    return `wget -N https://raw.githubusercontent.com/perfect-panel/ppanel-node/master/scripts/install.sh && bash install.sh --api-host ${shellQuote(domain)} --server-id ${Number(server.id)} --secret-key ${shellQuote(secret)}`;
  }, [domain, server.id, cfgResp?.node_secret]);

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
    localStorage.setItem("API_HOST", e.target.value);
  }, []);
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
                <Label className="text-xs">{t("apiHost", "API Host")}</Label>
                <Input
                  className="h-8 font-mono text-xs"
                  onChange={onDomainChange}
                  placeholder={t("apiHostPlaceholder", "http(s)://example.com")}
                  value={domain}
                />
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
