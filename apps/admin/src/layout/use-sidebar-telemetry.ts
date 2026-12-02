import { QueryClientContext } from "@tanstack/react-query";
import {
  getConsoleServer,
  getConsoleTicket,
} from "@workspace/ui/services/admin/admin";
import { useContext, useEffect, useState } from "react";

export interface SidebarTelemetry {
  onlineServers: number;
  offlineServers: number;
  totalServers: number;
  onlineUsers: number;
  todayTraffic: number;
  pendingTickets: number;
  ready: boolean;
}

const EMPTY_TELEMETRY: SidebarTelemetry = {
  onlineServers: 0,
  offlineServers: 0,
  totalServers: 0,
  onlineUsers: 0,
  todayTraffic: 0,
  pendingTickets: 0,
  ready: false,
};

const WATCHED_KEYS = new Set(["queryServerTotalData", "queryTicketWaitReply"]);

/**
 * Safely subscribes to the shared Dashboard telemetry queries from TanStack Query.
 * Shares cache keys with `statistics.tsx` (`queryServerTotalData` & `queryTicketWaitReply`)
 * and degrades gracefully when rendered outside a QueryClientProvider (e.g. unit tests).
 */
export function useSidebarTelemetry(): SidebarTelemetry {
  const queryClient = useContext(QueryClientContext);
  const [telemetry, setTelemetry] = useState<SidebarTelemetry>(EMPTY_TELEMETRY);

  useEffect(() => {
    if (!queryClient) return;
    let active = true;
    let scheduled = false;

    const readFromCache = () => {
      scheduled = false;
      if (!active) return;

      const serverData = queryClient.getQueryData<API.ServerTotalDataResponse>([
        "queryServerTotalData",
      ]);
      const ticketCount = queryClient.getQueryData<number | undefined>([
        "queryTicketWaitReply",
      ]);

      if (!serverData && ticketCount === undefined) return;
      const online = serverData?.online_servers ?? 0;
      const offline = serverData?.offline_servers ?? 0;
      const total = online + offline;
      const onlineUsers = serverData?.online_users ?? 0;
      const todayTraffic =
        (serverData?.today_upload ?? 0) + (serverData?.today_download ?? 0);
      const pending = typeof ticketCount === "number" ? ticketCount : 0;
      const ready = Boolean(serverData) || ticketCount !== undefined;

      setTelemetry((current) => {
        if (
          current.onlineServers === online &&
          current.offlineServers === offline &&
          current.totalServers === total &&
          current.onlineUsers === onlineUsers &&
          current.todayTraffic === todayTraffic &&
          current.pendingTickets === pending &&
          current.ready === ready
        ) {
          return current;
        }
        return {
          onlineServers: online,
          offlineServers: offline,
          totalServers: total,
          onlineUsers,
          todayTraffic,
          pendingTickets: pending,
          ready,
        };
      });
    };

    const scheduleRead = () => {
      if (!active || scheduled) return;
      scheduled = true;
      queueMicrotask(readFromCache);
    };

    readFromCache();

    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated") return;
      const key = event.query?.queryKey?.[0];
      if (typeof key === "string" && WATCHED_KEYS.has(key)) {
        scheduleRead();
      }
    });

    // Hydrate once if Dashboard hasn't populated the cache yet
    if (!queryClient.getQueryData(["queryServerTotalData"])) {
      queryClient
        .fetchQuery({
          queryKey: ["queryServerTotalData"],
          queryFn: async () => {
            const { data } = await getConsoleServer({
              skipErrorHandler: true,
            });
            return data.data;
          },
          staleTime: 60_000,
        })
        .catch(() => {
          /* sidebar badge is best-effort */
        });
    }

    if (queryClient.getQueryData(["queryTicketWaitReply"]) === undefined) {
      queryClient
        .fetchQuery({
          queryKey: ["queryTicketWaitReply"],
          queryFn: async () => {
            const { data } = await getConsoleTicket({
              skipErrorHandler: true,
            });
            return data.data?.count;
          },
          staleTime: 60_000,
        })
        .catch(() => {
          /* sidebar badge is best-effort */
        });
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, [queryClient]);

  return telemetry;
}
