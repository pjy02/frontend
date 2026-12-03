import { useEffect, useState } from "react";

export const API_HOST_STORAGE_KEY = "API_HOST";
export const API_HOST_CHANGE_EVENT = "admin:api-host-changed";

export function normalizeApiHost(value?: string | null): string {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "");
}

export function extractSiteCustomApiHost(customData?: unknown): string {
  if (!customData) return "";
  let parsed: unknown = customData;
  if (typeof customData === "string") {
    const trimmed = customData.trim();
    if (!trimmed) return "";
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return "";
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return "";
  }
  const record = parsed as Record<string, unknown>;
  const candidate =
    record.node_api_host ?? record.api_host ?? record.apiHost ?? "";
  return typeof candidate === "string" ? normalizeApiHost(candidate) : "";
}

export function resolveDefaultApiHost(options?: {
  customData?: unknown;
  env?: Record<string, string | undefined>;
  origin?: string;
}): string {
  const env =
    options?.env ??
    (import.meta.env as Record<string, string | undefined> | undefined) ??
    {};

  const fromNodeEnv = normalizeApiHost(env.VITE_NODE_API_HOST);
  if (fromNodeEnv) return fromNodeEnv;

  const fromApiBaseEnv = normalizeApiHost(env.VITE_API_BASE_URL);
  if (fromApiBaseEnv) return fromApiBaseEnv;

  const fromSiteCustomData = extractSiteCustomApiHost(options?.customData);
  if (fromSiteCustomData) return fromSiteCustomData;

  const origin =
    options?.origin ??
    (typeof window !== "undefined" ? window.location.origin : "https://panel");
  return normalizeApiHost(origin);
}

export function readApiHostOverride(): string {
  if (typeof window === "undefined") return "";
  try {
    return normalizeApiHost(window.localStorage.getItem(API_HOST_STORAGE_KEY));
  } catch {
    return "";
  }
}

export function resolveEffectiveApiHost(options?: {
  customData?: unknown;
  env?: Record<string, string | undefined>;
  origin?: string;
}): string {
  const override = readApiHostOverride();
  if (override) return override;
  return resolveDefaultApiHost(options);
}

export function saveApiHostOverride(value: string): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizeApiHost(value);
    if (normalized) {
      window.localStorage.setItem(API_HOST_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(API_HOST_STORAGE_KEY);
    }
  } catch {
    /* ignore storage quota / private mode errors */
  }
  window.dispatchEvent(new CustomEvent(API_HOST_CHANGE_EVENT));
}

export function resetApiHostOverride(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(API_HOST_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
  window.dispatchEvent(new CustomEvent(API_HOST_CHANGE_EVENT));
}

export function useInstallApiHost(customData?: unknown): string {
  const [host, setHost] = useState(() =>
    resolveEffectiveApiHost({ customData })
  );

  useEffect(() => {
    const sync = () => setHost(resolveEffectiveApiHost({ customData }));
    sync();
    window.addEventListener(API_HOST_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(API_HOST_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [customData]);

  return host;
}
