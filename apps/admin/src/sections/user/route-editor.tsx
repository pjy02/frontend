import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { getUserDetail } from "@workspace/ui/services/admin/admin";
import {
  CircleDollarSign,
  Gift,
  LogIn,
  ReceiptText,
  WalletCards,
} from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Display } from "@/components/display";
import {
  type FormLeaveGuard,
  FormNavigationGuard,
} from "@/components/form-safety";
import { PageHeader } from "@/components/page-header";
import { ReadBoundary, requireReadData } from "@/components/read-boundary";
import { StatusChip } from "@/components/status-chip";
import { formatDate } from "@/utils/common";
import { AuthMethodsForm } from "./user-profile/auth-methods-form";
import { BasicInfoForm } from "./user-profile/basic-info-form";
import { NotifySettingsForm } from "./user-profile/notify-settings-form";
import UserSubscription from "./user-subscription";

interface UserRouteEditorProps {
  userId: number;
}

type UserWorkspaceTab = "basic" | "subscriptions" | "notify" | "auth";

function resolveInitialTab(value?: string): UserWorkspaceTab {
  if (
    value === "subscriptions" ||
    value === "notify" ||
    value === "auth" ||
    value === "basic"
  ) {
    return value;
  }
  return "basic";
}

export function UserRouteEditor({ userId }: UserRouteEditorProps) {
  const { t } = useTranslation("user");
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as Record<
    string,
    string | undefined
  >;
  const { tab: _tab, ...listSearch } = search;
  const initialTab = resolveInitialTab(search.tab);

  const leaveGuards = useRef(new Map<string, FormLeaveGuard>());
  const leaving = useRef(false);

  const confirmLeave = async () => {
    if (leaving.current) return false;
    leaving.current = true;
    const guards = [...leaveGuards.current.values()];
    try {
      for (const guard of guards) {
        if (!(await guard())) {
          for (const previous of guards) previous.cancel();
          return false;
        }
      }
      return true;
    } finally {
      leaving.current = false;
    }
  };

  const handleBack = async () => {
    if (!(await confirmLeave())) return;
    navigate({
      replace: true,
      resetScroll: false,
      search: listSearch,
      to: "/dashboard/user",
    });
  };

  const profileQuery = useQuery({
    queryKey: ["user", userId],
    queryFn: async () => {
      const { data } = await getUserDetail({ id: userId });
      return requireReadData(data.data);
    },
  });
  const { data: user, refetch } = profileQuery;

  const refetchAll = async () => {
    const result = await refetch();
    if (result.isError) throw result.error;
    return Promise.resolve();
  };

  const identifier =
    user?.auth_methods?.[0]?.auth_identifier || `User ${userId}`;

  const logLinks = [
    {
      icon: ReceiptText,
      label: t("orderList", "Order List"),
      to: "/dashboard/order" as const,
    },
    {
      icon: LogIn,
      label: t("loginLogs", "Login Logs"),
      to: "/dashboard/log/login" as const,
    },
    {
      icon: WalletCards,
      label: t("balanceLogs", "Balance Logs"),
      to: "/dashboard/log/balance" as const,
    },
    {
      icon: CircleDollarSign,
      label: t("commissionLogs", "Commission Logs"),
      to: "/dashboard/log/commission" as const,
    },
    {
      icon: Gift,
      label: t("giftLogs", "Gift Logs"),
      to: "/dashboard/log/gift" as const,
    },
  ];

  return (
    <div className="admin-workspace-page admin-user-workspace">
      <FormNavigationGuard confirm={confirmLeave} dirty />
      <PageHeader
        actions={
          user ? (
            <>
              <StatusChip tone={user.enable ? "success" : "neutral"}>
                {user.enable
                  ? t("enabled", "Enabled")
                  : t("disabled", "Disabled")}
              </StatusChip>
              <Button asChild size="sm" variant="outline">
                <Link
                  search={{ user_id: String(userId) }}
                  to="/dashboard/order"
                >
                  {t("orderList", "Order List")}
                </Link>
              </Button>
            </>
          ) : undefined
        }
        back={{
          label: t("userList", "Users"),
          onClick: handleBack,
        }}
        title={identifier}
      />

      <div className="admin-workspace-page__body">
        <ReadBoundary query={profileQuery}>
          {user ? (
            <div className="space-y-4">
              {/* Customer 360° Executive Strip */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-card px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t("accountStatus", "Account Status")}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-foreground text-sm tabular-nums">
                      #{user.id}
                    </span>
                    <StatusChip tone={user.enable ? "success" : "neutral"}>
                      {user.enable
                        ? t("enabled", "Enabled")
                        : t("disabled", "Disabled")}
                    </StatusChip>
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-card px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t("balance", "Balance")}
                  </div>
                  <div className="mt-1 font-mono font-semibold text-foreground text-sm tabular-nums">
                    <Display type="currency" value={user.balance} />
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-card px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t("commission", "Commission")}
                  </div>
                  <div className="mt-1 font-mono font-semibold text-foreground text-sm tabular-nums">
                    <Display type="currency" value={user.commission} />
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-card px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t("inviteCode", "Invite Code")}
                  </div>
                  <div className="mt-1 truncate font-mono font-semibold text-foreground text-sm">
                    {user.refer_code || "—"}
                  </div>
                </div>
              </div>

              <div className="admin-user-workspace__grid">
                <div className="admin-user-workspace__main min-w-0">
                  <Tabs
                    className="flex min-w-0 flex-col gap-4"
                    defaultValue={initialTab}
                    preserveContent
                  >
                    <TabsList className="w-full justify-start sm:w-fit">
                      <TabsTrigger value="basic">
                        {t("basicInfoTitle", "Basic Info")}
                      </TabsTrigger>
                      <TabsTrigger value="subscriptions">
                        {t("subscriptionList", "Subscriptions")}
                      </TabsTrigger>
                      <TabsTrigger value="notify">
                        {t("notifySettingsTitle", "Notify Settings")}
                      </TabsTrigger>
                      <TabsTrigger value="auth">
                        {t("authMethodsTitle", "Auth Methods")}
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent
                      className="mt-0 data-[state=inactive]:hidden"
                      value="basic"
                    >
                      <BasicInfoForm
                        onLeaveGuardChange={(guard) => {
                          if (guard) leaveGuards.current.set("basic", guard);
                          else leaveGuards.current.delete("basic");
                        }}
                        open
                        refetch={refetchAll}
                        user={user}
                      />
                    </TabsContent>

                    <TabsContent
                      className="mt-0 data-[state=inactive]:hidden"
                      value="subscriptions"
                    >
                      <UserSubscription userId={userId} />
                    </TabsContent>

                    <TabsContent
                      className="mt-0 data-[state=inactive]:hidden"
                      value="notify"
                    >
                      <NotifySettingsForm
                        onLeaveGuardChange={(guard) => {
                          if (guard) leaveGuards.current.set("notify", guard);
                          else leaveGuards.current.delete("notify");
                        }}
                        open
                        refetch={refetchAll}
                        user={user}
                      />
                    </TabsContent>

                    <TabsContent
                      className="mt-0 data-[state=inactive]:hidden"
                      value="auth"
                    >
                      <AuthMethodsForm
                        onLeaveGuardChange={(guard) => {
                          if (guard) leaveGuards.current.set("auth", guard);
                          else leaveGuards.current.delete("auth");
                        }}
                        open
                        refetch={refetchAll}
                        user={user}
                      />
                    </TabsContent>
                  </Tabs>
                </div>

                <aside className="admin-user-workspace__rail">
                  <div className="admin-user-workspace__rail-section">
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 font-semibold text-primary text-xs">
                        {identifier.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[13px] text-foreground">
                          {identifier}
                        </div>
                        <div className="font-mono text-muted-foreground text-xs tabular-nums">
                          #{user.id}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="admin-user-workspace__rail-section">
                    <dl className="grid gap-2.5 text-[13px]">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground text-xs">
                          {t("balance", "Balance")}
                        </dt>
                        <dd className="font-medium tabular-nums">
                          <Display type="currency" value={user.balance} />
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground text-xs">
                          {t("giftAmount", "Gift Amount")}
                        </dt>
                        <dd className="tabular-nums">
                          <Display type="currency" value={user.gift_amount} />
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground text-xs">
                          {t("commission", "Commission")}
                        </dt>
                        <dd className="tabular-nums">
                          <Display type="currency" value={user.commission} />
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground text-xs">
                          {t("inviteCode", "Invite Code")}
                        </dt>
                        <dd className="truncate font-mono text-xs">
                          {user.refer_code || "—"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground text-xs">
                          {t("createdAt", "Created At")}
                        </dt>
                        <dd className="text-muted-foreground text-xs tabular-nums">
                          {user.created_at ? formatDate(user.created_at) : "—"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="admin-user-workspace__rail-section">
                    <div className="mb-1.5 font-medium text-[11px] text-muted-foreground uppercase tracking-[0.04em]">
                      {t("logsAndRecords", "Logs and records")}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {logLinks.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <Link
                            className="flex h-7 items-center gap-2 rounded-[5px] px-2 text-[13px] text-muted-foreground transition-colors hover:bg-[var(--admin-surface-hover)] hover:text-foreground"
                            key={item.to}
                            search={{ user_id: String(userId) }}
                            to={item.to}
                          >
                            <ItemIcon className="size-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          ) : null}
        </ReadBoundary>
      </div>
    </div>
  );
}
