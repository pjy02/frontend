import {
  CircleDollarSign,
  Code2,
  FileText,
  Globe,
  KeyRound,
  Laptop,
  type LucideIcon,
  Mail,
  Phone,
  Send,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

export interface SettingsSidebarItem {
  id: string;
  title: string;
  url: "/dashboard/system" | "/dashboard/auth-control";
  icon: LucideIcon;
}

export interface SettingsSidebarGroup {
  id: string;
  title: string;
  items: SettingsSidebarItem[];
}

export function isSettingsPath(pathname: string) {
  return (
    pathname === "/dashboard/system" ||
    pathname.startsWith("/dashboard/system/") ||
    pathname === "/dashboard/auth-control" ||
    pathname.startsWith("/dashboard/auth-control/")
  );
}

export function getDefaultSettingsTab(pathname: string) {
  return pathname.startsWith("/dashboard/auth-control") ? "email" : "site";
}

function normalizePath(path: string) {
  return path.endsWith("/") && path !== "/" ? path.replace(/\/+$/, "") : path;
}

export function getCurrentSettingsPathname(): string {
  if (typeof window === "undefined") return "";
  const hash = window.location.hash;
  if (hash.startsWith("#/")) {
    const raw = hash.slice(1).split("?")[0] || "/";
    return normalizePath(raw);
  }
  return normalizePath(window.location.pathname);
}

export function readSettingsUrlTab(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (hash.startsWith("#/")) {
    const queryIndex = hash.indexOf("?");
    if (queryIndex >= 0) {
      const fromHash = new URLSearchParams(hash.slice(queryIndex + 1)).get(
        "tab"
      );
      if (fromHash) return fromHash;
    }
  }
  return new URLSearchParams(window.location.search).get("tab");
}

export function writeSettingsUrlTab(id: string): void {
  if (typeof window === "undefined") return;
  const hash = window.location.hash;
  if (hash.startsWith("#/")) {
    const [hashPath, hashSearch = ""] = hash.slice(1).split("?");
    const params = new URLSearchParams(hashSearch);
    if (params.get("tab") === id) return;
    params.set("tab", id);
    const nextHash = `#${hashPath}?${params.toString()}`;
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}${nextHash}`
    );
    return;
  }
  const url = new URL(window.location.href);
  if (url.searchParams.get("tab") === id) return;
  url.searchParams.set("tab", id);
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`
  );
}

export function useSettingsNavGroups(): SettingsSidebarGroup[] {
  const { t } = useTranslation(["system", "auth-control"]);

  return useMemo(
    () => [
      {
        id: "basic-settings",
        title: t("system:basicSettings", "Basic Settings"),
        items: [
          {
            id: "site",
            title: t("system:site.title", "Site Configuration"),
            url: "/dashboard/system",
            icon: Globe,
          },
          {
            id: "currency",
            title: t("system:currency.title", "Currency Configuration"),
            url: "/dashboard/system",
            icon: CircleDollarSign,
          },
          {
            id: "tos",
            title: t("system:tos.title", "Terms of Service"),
            url: "/dashboard/system",
            icon: FileText,
          },
          {
            id: "privacy",
            title: t("system:privacyPolicy.title", "Privacy Policy"),
            url: "/dashboard/system",
            icon: Shield,
          },
        ],
      },
      {
        id: "user-security",
        title: t("system:userSecuritySettings", "User & Security"),
        items: [
          {
            id: "register",
            title: t("system:register.title", "Registration Settings"),
            url: "/dashboard/system",
            icon: UserPlus,
          },
          {
            id: "invite",
            title: t("system:invite.title", "Invitation Settings"),
            url: "/dashboard/system",
            icon: Users,
          },
          {
            id: "verify",
            title: t("system:verify.title", "Security Verification"),
            url: "/dashboard/system",
            icon: ShieldCheck,
          },
          {
            id: "verify-code",
            title: t("system:verifyCode.title", "Verification Code Settings"),
            url: "/dashboard/system",
            icon: KeyRound,
          },
        ],
      },
      {
        id: "log-settings",
        title: t("system:logSettings", "Log Settings"),
        items: [
          {
            id: "log-cleanup",
            title: t("system:logCleanup.title", "Log Cleanup Settings"),
            url: "/dashboard/system",
            icon: Trash2,
          },
        ],
      },
      {
        id: "communication-methods",
        title: t("auth-control:communicationMethods", "Communication Methods"),
        items: [
          {
            id: "email",
            title: t("auth-control:email.title", "Email Settings"),
            url: "/dashboard/auth-control",
            icon: Mail,
          },
          {
            id: "phone",
            title: t("auth-control:phone.title", "SMS Settings"),
            url: "/dashboard/auth-control",
            icon: Phone,
          },
        ],
      },
      {
        id: "social-auth",
        title: t(
          "auth-control:socialAuthMethods",
          "Social Authentication Methods"
        ),
        items: [
          {
            id: "apple",
            title: t("auth-control:apple.title", "Apple Sign-In"),
            url: "/dashboard/auth-control",
            icon: Smartphone,
          },
          {
            id: "google",
            title: t("auth-control:google.title", "Google Sign-In"),
            url: "/dashboard/auth-control",
            icon: Globe,
          },
          {
            id: "facebook",
            title: t("auth-control:facebook.title", "Facebook Sign-In"),
            url: "/dashboard/auth-control",
            icon: Users,
          },
          {
            id: "github",
            title: t("auth-control:github.title", "GitHub Sign-In"),
            url: "/dashboard/auth-control",
            icon: Code2,
          },
          {
            id: "telegram",
            title: t("auth-control:telegram.title", "Telegram Sign-In"),
            url: "/dashboard/auth-control",
            icon: Send,
          },
        ],
      },
      {
        id: "device-auth",
        title: t(
          "auth-control:deviceAuthMethods",
          "Device Authentication Methods"
        ),
        items: [
          {
            id: "device",
            title: t("auth-control:device.title", "Device Sign-In"),
            url: "/dashboard/auth-control",
            icon: Laptop,
          },
        ],
      },
    ],
    [t]
  );
}
