"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  getToolVersion as getServerVersion,
  postToolRestart as restartSystem,
} from "@workspace/ui/services/admin/admin";
import { Globe, Loader2, Power, RefreshCw, Server } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import packageJson from "../../../../../../package.json";
import { DataFreshness, freshnessState } from "./data-freshness";

export default function SystemVersionCard() {
  const { t } = useTranslation("tool");
  const [openRestart, setOpenRestart] = useState(false);
  const [isRestarting, setIsRestarting] = useState(false);
  const {
    data: serverVersion,
    isError: isVersionError,
    isLoading: isVersionLoading,
    isFetching: isVersionFetching,
    refetch: refetchVersion,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["getServerVersion"],
    queryFn: async () => {
      const { data } = await getServerVersion({ skipErrorHandler: true });
      return data.data?.version ?? null;
    },
    retry: false,
  });

  const versionQuery = {
    data: serverVersion,
    dataUpdatedAt,
    isError: isVersionError,
    isFetching: isVersionFetching,
  };
  const showFreshnessIssue = freshnessState(versionQuery) !== "ready";

  return (
    <Card className="dashboard-card h-full gap-0 overflow-hidden py-0 shadow-none">
      <CardHeader className="border-b px-4 py-2.5">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[13px] tracking-[-0.01em]">
            {t("systemServices", "System Services")}
          </span>
          <div className="flex items-center">
            <AlertDialog onOpenChange={setOpenRestart} open={openRestart}>
              <AlertDialogTrigger asChild>
                <Button
                  className="h-7 px-2 text-destructive text-xs hover:text-destructive"
                  size="sm"
                  variant="ghost"
                >
                  <Power className="size-3.5" />
                  {t("systemReboot", "System Reboot")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t("confirmSystemReboot", "Confirm System Reboot")}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {t(
                      "rebootDescription",
                      "Are you sure you want to reboot the system? This action cannot be undone."
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("cancel", "Cancel")}</AlertDialogCancel>
                  <Button
                    disabled={isRestarting}
                    onClick={async () => {
                      setIsRestarting(true);
                      try {
                        await restartSystem();
                        await new Promise((resolve) =>
                          setTimeout(resolve, 5000)
                        );
                        setOpenRestart(false);
                      } catch {
                        // The request layer reports the failure.
                      } finally {
                        setIsRestarting(false);
                      }
                    }}
                  >
                    {isRestarting && <Loader2 className="mr-2 animate-spin" />}
                    {isRestarting
                      ? t("rebooting", "Rebooting...")
                      : t("confirmReboot", "Confirm Reboot")}
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col divide-y divide-border p-0">
        <div className="flex h-11 items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Globe className="size-3.5 shrink-0" />
            <span className="text-[13px]">
              {t("webVersion", "Web Version")}
            </span>
          </div>
          <span className="font-medium font-mono text-[13px] tabular-nums">
            V{packageJson.version}
          </span>
        </div>

        <div className="flex h-11 items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Server className="size-3.5 shrink-0" />
            <span className="text-[13px]">
              {t("serverVersion", "Server Version")}
            </span>
          </div>
          <div className="flex min-w-0 items-center justify-end">
            {isVersionLoading ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
                <Loader2 className="size-3.5 animate-spin" />
                {t("versionLoading", "Loading...")}
              </span>
            ) : isVersionError && serverVersion === undefined ? (
              <Button
                className="h-7 px-2 text-destructive text-xs hover:text-destructive"
                disabled={isVersionFetching}
                onClick={async () => {
                  await refetchVersion();
                }}
                size="sm"
                variant="ghost"
              >
                <RefreshCw
                  className={
                    isVersionFetching ? "size-3.5 animate-spin" : "size-3.5"
                  }
                />
                {t("versionRetry", "Retry")}
              </Button>
            ) : (
              <span
                className="max-w-[260px] truncate font-medium font-mono text-[13px] tabular-nums"
                title={serverVersion ? `V${serverVersion}` : undefined}
              >
                {serverVersion ? `V${serverVersion}` : "—"}
              </span>
            )}
          </div>
        </div>

        {showFreshnessIssue && (
          <div className="px-4 py-2">
            <DataFreshness onlyOnIssue query={versionQuery} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
