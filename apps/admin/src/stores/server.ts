import { getServerList as filterServerList } from "@workspace/ui/services/admin/admin";
import { useEffect } from "react";
import { create } from "zustand";
import {
  canonicalListenerType,
  getListenerChoices,
  type ListenerChoice,
} from "@/utils/listeners";
import { createInventoryCache } from "./inventory-cache";
import { fetchAllPaginated } from "./pagination";

interface ServerState {
  // Data
  servers: API.Server[];
  listenerIdSupported: boolean;

  // Loading states
  loading: boolean;
  loaded: boolean;
  loadFailed: boolean;

  // Actions
  fetchServers: () => Promise<void>;

  // Getters
  getServerById: (serverId: number) => API.Server | undefined;
  getServerName: (serverId?: number) => string;
  getServerAddress: (serverId?: number) => string;
  getServerEnabledProtocols: (serverId: number) => API.Protocol[];
  getProtocolPort: (
    serverId?: number,
    protocol?: string,
    listenerId?: string
  ) => string;
  getAvailableProtocols: (
    serverId?: number,
    bound?: string
  ) => ListenerChoice[];
}

let detectedListenerIdSupported = false;

export const readServerInventory = createInventoryCache<API.Server>(
  async (signal) => {
    detectedListenerIdSupported = false;
    return fetchAllPaginated(async (params, options) => {
      const response = await filterServerList(params, options);
      if (response.data?.data?.listener_id_supported === true) {
        detectedListenerIdSupported = true;
      }
      return response;
    }, signal);
  },
  {
    loading: () =>
      useServerStore.setState({ loading: true, loadFailed: false }),
    success: (servers) =>
      useServerStore.setState({
        servers,
        listenerIdSupported:
          detectedListenerIdSupported ||
          servers.some((row) => (row.listener_revision || 0) > 0),
        loaded: true,
        loading: false,
      }),
    failure: () =>
      useServerStore.setState({
        loaded: true,
        loading: false,
        loadFailed: true,
      }),
  }
);

export async function refreshServerInventory() {
  await readServerInventory({ refresh: true }).catch(() => {
    // The cache has already exposed the failure through the store.
  });
}

export const useServerStore = create<ServerState>((_set, get) => ({
  // Initial state
  servers: [],
  listenerIdSupported: false,
  loading: false,
  loaded: false,
  loadFailed: false,

  // Actions
  fetchServers: async () => {
    await readServerInventory().catch(() => {
      // The store retains the last successful inventory.
    });
  },

  // Getters
  getServerById: (serverId: number) =>
    get().servers.find((s) => s.id === serverId),

  getServerName: (serverId?: number) => {
    if (!serverId) return "—";
    const server = get().servers.find((s) => s.id === serverId);
    return server?.name ?? `#${serverId}`;
  },

  getServerAddress: (serverId?: number) => {
    if (!serverId) return "—";
    const server = get().servers.find((s) => s.id === serverId);
    return server?.address ?? "—";
  },

  getServerEnabledProtocols: (serverId: number) => {
    const server = get().servers.find((s) => s.id === serverId);
    return server?.protocols?.filter((p) => p.enable) || [];
  },

  getProtocolPort: (
    serverId?: number,
    protocol?: string,
    listenerId?: string
  ) => {
    if (!(serverId && protocol)) return "—";
    const matches = (get().getServerById(serverId)?.protocols || []).filter(
      (p) =>
        canonicalListenerType(p.type) === canonicalListenerType(protocol) &&
        (!listenerId || p.listener_id === listenerId)
    );
    return matches.length === 1 && matches[0]?.port
      ? String(matches[0].port)
      : "—";
  },

  getAvailableProtocols: (serverId?: number, bound?: string) =>
    getListenerChoices(
      get().getServerById(serverId || 0)?.protocols || [],
      bound
    ),
}));

export const useServer = () => {
  const store = useServerStore();

  // Auto-fetch servers
  useEffect(() => {
    if (!(store.loaded || store.loading)) {
      store.fetchServers();
    }
  }, [store.loaded, store.loading, store.fetchServers]);

  return {
    servers: store.servers,
    listenerIdSupported: store.listenerIdSupported,
    loading: store.loading,
    loaded: store.loaded,
    loadFailed: store.loadFailed,
    fetchServers: store.fetchServers,
    getServerById: store.getServerById,
    getServerName: store.getServerName,
    getServerAddress: store.getServerAddress,
    getServerEnabledProtocols: store.getServerEnabledProtocols,
    getProtocolPort: store.getProtocolPort,
    getAvailableProtocols: store.getAvailableProtocols,
  };
};

export default useServerStore;
