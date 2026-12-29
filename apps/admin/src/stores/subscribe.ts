import { getSubscribeList } from "@workspace/ui/services/admin/admin";
import { useEffect } from "react";
import { create } from "zustand";
import { fetchAllPaginated } from "./pagination";

interface SubscribeState {
  // Data
  subscribes: API.SubscribeItem[];

  // Loading states
  loading: boolean;
  loaded: boolean;
  loadFailed: boolean;

  // Actions
  fetchSubscribes: () => Promise<void>;

  // Getters
  getSubscribeName: (subscribeId?: number) => string;
  getSubscribeById: (subscribeId: number) => API.SubscribeItem | undefined;
}

export const useSubscribeStore = create<SubscribeState>((set, get) => ({
  // Initial state
  subscribes: [],
  loading: false,
  loaded: false,
  loadFailed: false,

  // Actions
  fetchSubscribes: async () => {
    if (get().loading) return;

    set({ loading: true });
    try {
      const subscribes = await fetchAllPaginated(getSubscribeList);
      set({
        subscribes,
        loaded: true,
        loadFailed: false,
      });
    } catch {
      set({ loadFailed: true });
    } finally {
      set({ loading: false });
    }
  },

  // Getters
  getSubscribeName: (subscribeId?: number) => {
    if (!subscribeId) return "--";
    const subscribe = get().subscribes.find((s) => s.id === subscribeId);
    return subscribe?.name ?? `Subscribe ${subscribeId}`;
  },

  getSubscribeById: (subscribeId: number) =>
    get().subscribes.find((s) => s.id === subscribeId),
}));

export const useSubscribe = () => {
  const { loaded, loadFailed, loading, fetchSubscribes, ...data } =
    useSubscribeStore();

  // Auto-fetch subscribes
  useEffect(() => {
    if (!(loaded || loading || loadFailed)) {
      fetchSubscribes();
    }
  }, [loaded, loading, loadFailed, fetchSubscribes]);

  return {
    ...data,
    loading,
    loaded,
    loadFailed,
    fetchSubscribes,
  };
};

export default useSubscribeStore;
