import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import {
  postServerCreate as createServer,
  postServerUpdate as updateServer,
} from "@workspace/ui/services/admin/admin";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { ErrorState, LoadingState, NotFoundState } from "@/components/states";
import { refreshNodeInventory } from "@/stores/node";
import { refreshServerInventory, useServer } from "@/stores/server";
import ServerForm from "./server-form";

interface ServerRouteEditorProps {
  serverId?: number;
}

export function ServerRouteEditor({ serverId }: ServerRouteEditorProps) {
  const { t } = useTranslation("servers");
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const {
    fetchServers,
    getServerById,
    listenerIdSupported,
    loaded,
    loading,
    loadFailed,
  } = useServer();
  const [saving, setSaving] = useState(false);
  const server = serverId === undefined ? undefined : getServerById(serverId);

  const close = () =>
    navigate({
      replace: true,
      resetScroll: false,
      search,
      to: "/dashboard/servers",
    });

  const backTitle = t("pageTitle", "Servers");
  const fallbackTitle =
    serverId !== undefined
      ? t("drawerEditTitle", "Edit Server")
      : t("drawerCreateTitle", "Create Server");

  if (serverId !== undefined && !server && (loading || !loaded)) {
    return (
      <div className="admin-workspace-page">
        <PageHeader
          back={{
            label: backTitle,
            search: search as Record<string, unknown>,
            to: "/dashboard/servers",
          }}
          title={fallbackTitle}
        />
        <LoadingState
          className="mx-auto w-full max-w-5xl py-8"
          label={t("loadingServer", "Loading server")}
          rows={8}
        />
      </div>
    );
  }

  if (serverId !== undefined && loadFailed && !server) {
    return (
      <div className="admin-workspace-page">
        <PageHeader
          back={{
            label: backTitle,
            search: search as Record<string, unknown>,
            to: "/dashboard/servers",
          }}
          title={fallbackTitle}
        />
        <ErrorState
          description={t(
            "serverReadFailedDescription",
            "Retry to load the server details."
          )}
          onRetry={fetchServers}
          retryLabel={t("components:read.retry", "Retry")}
          title={t("serverReadFailed", "Could not load the server")}
        />
      </div>
    );
  }

  if (serverId !== undefined && !server) {
    return (
      <div className="admin-workspace-page">
        <PageHeader
          back={{
            label: backTitle,
            search: search as Record<string, unknown>,
            to: "/dashboard/servers",
          }}
          title={fallbackTitle}
        />
        <NotFoundState
          action={
            <Button asChild variant="outline">
              <Link resetScroll={false} search={search} to="/dashboard/servers">
                {t("backToServers", "Back to servers")}
              </Link>
            </Button>
          }
          description={t(
            "serverNotFoundDescription",
            "The server may have been removed or is no longer available."
          )}
          title={t("serverNotFound", "Server not found")}
        />
      </div>
    );
  }

  const isEditing = Boolean(server);

  return (
    <div className="v2-drill-enter flex min-w-0 flex-1 flex-col">
      <ServerForm
        backLabel={backTitle}
        initialValues={server}
        listenerIdSupported={
          listenerIdSupported || Boolean(server?.listener_revision)
        }
        loading={saving}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) return close();
        }}
        onSubmit={async (values) => {
          if (server && (loadFailed || loading)) return false;
          setSaving(true);
          try {
            if (server) {
              await updateServer({
                id: server.id,
                ...(values as unknown as Omit<API.UpdateServerRequest, "id">),
              });
              toast.success(t("updated", "Updated"));
            } else {
              await createServer(values as unknown as API.CreateServerRequest);
              toast.success(t("created", "Created"));
            }
            await Promise.all([
              refreshServerInventory(),
              refreshNodeInventory(),
            ]);
            return true;
          } catch (error) {
            if (
              (error as { response?: { status?: number } })?.response
                ?.status === 409
            ) {
              await Promise.all([
                refreshServerInventory(),
                refreshNodeInventory(),
              ]);
            }
            return false;
          } finally {
            setSaving(false);
          }
        }}
        open
        presentation="page"
        readWarning={
          isEditing && loadFailed ? (
            <ErrorState
              description={t(
                "serverReadStale",
                "You are viewing the last loaded server settings. Refresh before saving."
              )}
              onRetry={fetchServers}
              retryLabel={t("components:read.retry", "Retry")}
              title={t("serverReadFailed", "Could not load the server")}
            />
          ) : undefined
        }
        saveDisabled={isEditing && (loadFailed || loading)}
        title={
          isEditing
            ? t("drawerEditTitle", "Edit Server")
            : t("drawerCreateTitle", "Create Server")
        }
      />
    </div>
  );
}
