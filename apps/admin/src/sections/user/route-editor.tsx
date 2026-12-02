import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import { cn } from "@workspace/ui/lib/utils";
import {
  getOrderList,
  getTicketList,
  getUserDetail,
  getUserSubscribe,
  putUserBasic as updateUserBasicInfo,
  putUserSubscribe as updateUserSubscribe,
} from "@workspace/ui/services/admin/admin";
import { formatBytes } from "@workspace/ui/utils/formatting";
import {
  ArrowLeft,
  CalendarPlus,
  CircleDollarSign,
  Gift,
  LogIn,
  ReceiptText,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { type CSSProperties, useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  DateTimeValue,
  OrderStatusChip,
  TicketStatusChip,
} from "@/components/commerce-display";
import { Display } from "@/components/display";
import {
  type FormLeaveGuard,
  FormNavigationGuard,
} from "@/components/form-safety";
import { ReadBoundary, requireReadData } from "@/components/read-boundary";
import { useSubscribe } from "@/stores/subscribe";
import { buildBasicInfoUpdate } from "@/utils/admin-form-contracts";
import { formatDate } from "@/utils/common";
import { AuthMethodsForm } from "./user-profile/auth-methods-form";
import { BasicInfoForm } from "./user-profile/basic-info-form";
import { NotifySettingsForm } from "./user-profile/notify-settings-form";
import UserSubscription from "./user-subscription";

interface UserRouteEditorProps {
  userId: number;
}

type UserWorkspaceTab =
  | "overview"
  | "basic"
  | "subscriptions"
  | "notify"
  | "auth";

function resolveInitialTab(value?: string): UserWorkspaceTab {
  if (
    value === "subscriptions" ||
    value === "notify" ||
    value === "auth" ||
    value === "basic" ||
    value === "overview"
  ) {
    return value;
  }
  return "overview";
}

export function UserRouteEditor({ userId }: UserRouteEditorProps) {
  const { t } = useTranslation(["user", "order", "ticket"]);
  const { getSubscribeName } = useSubscribe();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as Record<
    string,
    string | undefined
  >;
  const { tab: _tab, ...listSearch } = search;
  const [activeTab, setActiveTab] = useState<UserWorkspaceTab>(() =>
    resolveInitialTab(search.tab)
  );
  const [actionBusy, setActionBusy] = useState(false);

  const leaveGuards = useRef(new Map<string, FormLeaveGuard>());
  const leaving = useRef(false);
  const [hasDirtyForm, setHasDirtyForm] = useState(false);

  const syncDirtyState = useCallback(() => {
    const next = [...leaveGuards.current.values()].some((guard) =>
      guard.isDirty()
    );
    setHasDirtyForm((current) => (current === next ? current : next));
  }, []);

  const registerBasicGuard = useCallback(
    (guard: FormLeaveGuard | null) => {
      if (guard) leaveGuards.current.set("basic", guard);
      else leaveGuards.current.delete("basic");
      syncDirtyState();
    },
    [syncDirtyState]
  );

  const registerNotifyGuard = useCallback(
    (guard: FormLeaveGuard | null) => {
      if (guard) leaveGuards.current.set("notify", guard);
      else leaveGuards.current.delete("notify");
      syncDirtyState();
    },
    [syncDirtyState]
  );

  const registerAuthGuard = useCallback(
    (guard: FormLeaveGuard | null) => {
      if (guard) leaveGuards.current.set("auth", guard);
      else leaveGuards.current.delete("auth");
      syncDirtyState();
    },
    [syncDirtyState]
  );

  const confirmLeave = async () => {
    if (leaving.current) return false;
    leaving.current = true;
    const guards = [...leaveGuards.current.values()];
    const dirtyGuards = guards.filter((guard) => guard.isDirty());
    try {
      if (dirtyGuards.length === 0) return true;
      const [primary, ...rest] = dirtyGuards;
      if (!(await primary!())) {
        for (const guard of guards) guard.cancel();
        return false;
      }
      for (const guard of rest) guard.discard();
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

  const subscribesQuery = useQuery({
    queryKey: ["user360Subscribes", userId],
    queryFn: async () => {
      const { data } = await getUserSubscribe({
        user_id: userId,
        page: 1,
        size: 10,
      });
      return (data.data?.list || []) as API.UserSubscribe[];
    },
  });

  const ordersQuery = useQuery({
    queryKey: ["user360Orders", userId],
    queryFn: async () => {
      const { data } = await getOrderList({
        user_id: userId,
        page: 1,
        size: 8,
      });
      return (data.data?.list || []) as API.Order[];
    },
  });

  const ticketsQuery = useQuery({
    queryKey: ["user360Tickets", userId],
    queryFn: async () => {
      const { data } = await getTicketList({
        user_id: userId,
        page: 1,
        size: 8,
      });
      return (data.data?.list || []) as API.Ticket[];
    },
  });

  const refetchAll = async () => {
    const result = await refetch();
    await Promise.all([
      subscribesQuery.refetch(),
      ordersQuery.refetch(),
      ticketsQuery.refetch(),
    ]);
    if (result.isError) throw result.error;
    return Promise.resolve();
  };

  const primarySubscribe = subscribesQuery.data?.[0] ?? null;
  const recentOrders = ordersQuery.data ?? [];
  const relatedTickets = ticketsQuery.data ?? [];

  const handleResetTraffic = async () => {
    if (!primarySubscribe) return;
    setActionBusy(true);
    try {
      await updateUserSubscribe({
        user_subscribe_id: primarySubscribe.id,
        subscribe_id: primarySubscribe.subscribe_id,
        traffic: primarySubscribe.traffic,
        upload: 0,
        download: 0,
        expired_at: primarySubscribe.expire_time,
      });
      toast.success(
        t("cockpit.resetTrafficSuccess", "Primary subscription traffic reset")
      );
      await subscribesQuery.refetch();
    } finally {
      setActionBusy(false);
    }
  };

  const handleExtend30Days = async () => {
    if (!primarySubscribe) return;
    setActionBusy(true);
    try {
      const now = Date.now();
      const base =
        primarySubscribe.expire_time && primarySubscribe.expire_time > now
          ? primarySubscribe.expire_time
          : now;
      const nextExpire = base + 30 * 24 * 60 * 60 * 1000;
      await updateUserSubscribe({
        user_subscribe_id: primarySubscribe.id,
        subscribe_id: primarySubscribe.subscribe_id,
        traffic: primarySubscribe.traffic,
        upload: primarySubscribe.upload,
        download: primarySubscribe.download,
        expired_at: nextExpire,
      });
      toast.success(
        t("cockpit.extend30dSuccess", "Subscription extended by 30 days")
      );
      await subscribesQuery.refetch();
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleAccountEnable = async () => {
    if (!user) return;
    setActionBusy(true);
    try {
      const nextEnable = !user.enable;
      await updateUserBasicInfo(
        buildBasicInfoUpdate(
          {
            user_id: user.id,
            telegram: user.telegram,
            avatar: user.avatar,
            balance: user.balance,
            commission: user.commission,
            gift_amount: user.gift_amount,
            refer_code: user.refer_code,
            referer_id: user.referer_id,
            referral_percentage: user.referral_percentage,
            only_first_purchase: user.only_first_purchase,
            is_admin: user.is_admin,
            enable: nextEnable,
          },
          {}
        )
      );
      toast.success(t("cockpit.accountUpdated", "Account status updated"));
      await refetch();
    } finally {
      setActionBusy(false);
    }
  };

  const identifier =
    user?.auth_methods?.[0]?.auth_identifier || `User ${userId}`;

  const usedTraffic = primarySubscribe
    ? (primarySubscribe.upload || 0) + (primarySubscribe.download || 0)
    : 0;
  const totalTraffic = primarySubscribe?.traffic || 0;
  const trafficPct =
    totalTraffic > 0 ? Math.min(100, (usedTraffic / totalTraffic) * 100) : 0;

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

  const workspaceTabs: Array<{ key: UserWorkspaceTab; label: string }> = [
    { key: "overview", label: t("cockpit.overviewTab", "360° Overview") },
    { key: "basic", label: t("basicInfoTitle", "Basic Info") },
    { key: "subscriptions", label: t("subscriptionList", "Subscriptions") },
    { key: "notify", label: t("notifySettingsTitle", "Notify Settings") },
    { key: "auth", label: t("authMethodsTitle", "Auth Methods") },
  ];

  return (
    <div className="v2-workspace v2-drill-enter">
      <FormNavigationGuard confirm={confirmLeave} dirty={hasDirtyForm} />

      {/* Prototype Sticky Glass ViewBar */}
      <header className="v2-viewbar">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12px]">
          <button
            className="v2-btn-ghost h-6 px-1.5"
            onClick={handleBack}
            type="button"
          >
            <ArrowLeft className="size-3.5" />
            <span>{t("userList", "Users")}</span>
          </button>
          <span className="text-muted-foreground">/</span>
          <span className="max-w-[200px] truncate font-semibold text-foreground sm:max-w-xs">
            {identifier}
          </span>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            UID #{userId}
          </span>
          {user ? (
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-medium text-[10px]",
                user.enable
                  ? "bg-[var(--admin-green-soft)] text-[var(--admin-success)]"
                  : "bg-[var(--admin-red-soft)] text-[var(--admin-danger)]"
              )}
            >
              {user.enable
                ? t("cockpit.statusEnabled", "Active")
                : t("cockpit.statusDisabled", "Suspended")}
            </span>
          ) : null}
        </div>

        {user ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {primarySubscribe ? (
              <>
                <ConfirmButton
                  cancelText={t("cancel", "Cancel")}
                  confirmText={t("confirm", "Confirm")}
                  description={t(
                    "cockpit.resetTrafficConfirm",
                    "Reset used traffic to 0 for this user's primary subscription?"
                  )}
                  onConfirm={handleResetTraffic}
                  title={t("cockpit.resetTraffic", "Reset Traffic")}
                  trigger={
                    <button
                      className="v2-btn-outline"
                      disabled={actionBusy}
                      type="button"
                    >
                      <RotateCcw className="size-3" />
                      <span>{t("cockpit.resetTraffic", "Reset Traffic")}</span>
                    </button>
                  }
                />
                <ConfirmButton
                  cancelText={t("cancel", "Cancel")}
                  confirmText={t("confirm", "Confirm")}
                  description={t(
                    "cockpit.extend30dConfirm",
                    "Extend this user's primary subscription expiry by 30 days?"
                  )}
                  onConfirm={handleExtend30Days}
                  title={t("cockpit.extend30d", "Extend 30d")}
                  trigger={
                    <button
                      className="v2-btn-outline"
                      disabled={actionBusy}
                      type="button"
                    >
                      <CalendarPlus className="size-3" />
                      <span>{t("cockpit.extend30d", "Extend 30d")}</span>
                    </button>
                  }
                />
              </>
            ) : null}
            <ConfirmButton
              cancelText={t("cancel", "Cancel")}
              confirmText={t("confirm", "Confirm")}
              description={
                user.enable
                  ? t(
                      "cockpit.suspendConfirm",
                      "Suspend this user account? They will not be able to sign in."
                    )
                  : t(
                      "cockpit.restoreConfirm",
                      "Restore and re-enable this user account?"
                    )
              }
              onConfirm={handleToggleAccountEnable}
              title={
                user.enable
                  ? t("cockpit.suspendAccount", "Suspend")
                  : t("cockpit.restoreAccount", "Restore")
              }
              trigger={
                <button
                  className={cn(
                    "v2-btn-outline",
                    user.enable && "text-destructive"
                  )}
                  disabled={actionBusy}
                  type="button"
                >
                  {user.enable ? (
                    <>
                      <ShieldAlert className="size-3" />
                      <span>{t("cockpit.suspendAccount", "Suspend")}</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-3 text-emerald-500" />
                      <span>{t("cockpit.restoreAccount", "Restore")}</span>
                    </>
                  )}
                </button>
              }
            />
          </div>
        ) : null}
      </header>

      <ReadBoundary query={profileQuery}>
        {user ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Top 4-Column Flush Executive Summary Strip */}
            <div className="grid shrink-0 grid-cols-2 border-border border-b bg-card lg:grid-cols-4">
              <div className="px-4 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  {t("cockpit.currentSubscription", "Current Subscription")}
                </div>
                <div className="mt-1 truncate font-semibold text-[14px] text-foreground">
                  {primarySubscribe?.subscribe?.name ||
                    t("cockpit.noActiveSubscription", "No subscription")}
                </div>
              </div>

              <div className="border-border border-l px-4 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  {t("cockpit.trafficUsage", "Used / Total Traffic")}
                </div>
                <div className="mt-1 font-mono font-semibold text-[14px] text-foreground tabular-nums">
                  {primarySubscribe ? (
                    <>
                      {formatBytes(usedTraffic)} /{" "}
                      {totalTraffic > 0
                        ? formatBytes(totalTraffic)
                        : t("unlimited", "Unlimited")}
                    </>
                  ) : (
                    "—"
                  )}
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-[var(--admin-brand)] transition-all duration-500"
                    style={{ width: `${trafficPct}%` }}
                  />
                </div>
              </div>

              <div className="border-border border-t px-4 py-2.5 lg:border-t-0 lg:border-l">
                <div className="text-[11px] text-muted-foreground">
                  {t("cockpit.expireTime", "Expiration")}
                </div>
                <div className="mt-1 font-mono font-semibold text-[14px] text-foreground tabular-nums">
                  {primarySubscribe
                    ? primarySubscribe.expire_time
                      ? formatDate(primarySubscribe.expire_time, false)
                      : t("cockpit.permanent", "Permanent")
                    : "—"}
                </div>
              </div>

              <div className="border-border border-t border-l px-4 py-2.5 lg:border-t-0">
                <div className="text-[11px] text-muted-foreground">
                  {t("cockpit.walletAndCommission", "Wallet & Commission")}
                </div>
                <div className="mt-1 flex items-baseline gap-2 font-mono font-semibold text-[14px] text-foreground tabular-nums">
                  <Display type="currency" value={user.balance} />
                  <span className="font-normal text-[11px] text-muted-foreground">
                    · <Display type="currency" value={user.commission} />
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-Tab Strip */}
            <div className="v2-toolbar bg-[var(--admin-surface-subtle)]">
              <div className="flex flex-wrap items-center gap-1" role="tablist">
                {workspaceTabs.map((tab) => (
                  <button
                    aria-selected={activeTab === tab.key}
                    className={cn(
                      "v2-subtab",
                      activeTab === tab.key && "is-active"
                    )}
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    role="tab"
                    type="button"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="hidden items-center gap-2 text-[11px] text-muted-foreground md:flex">
                <span>
                  {t("inviteCode", "Invite Code")}:{" "}
                  <strong className="font-mono text-foreground">
                    {user.refer_code || "—"}
                  </strong>
                </span>
                <span>·</span>
                <span className="font-mono tabular-nums">
                  {user.created_at ? formatDate(user.created_at, false) : "—"}
                </span>
              </div>
            </div>

            {/* Tab 1: Prototype 2-Column Flush Overview (Orders Left + Tickets & Logs Right) */}
            <div
              className={cn(
                "grid min-h-0 flex-1 grid-cols-1 divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0",
                activeTab !== "overview" && "hidden"
              )}
            >
              {/* Left: Recent Orders */}
              <section className="flex min-h-0 flex-col bg-card">
                <div className="flex h-8 shrink-0 items-center justify-between border-border border-b bg-[var(--admin-surface-subtle)] px-4">
                  <span className="font-semibold text-[11.5px] text-foreground">
                    {t("cockpit.recentOrders", "Recent Orders")}
                  </span>
                  <Link
                    className="font-medium text-[11px] text-[var(--admin-brand-fg)] hover:underline"
                    search={{ user_id: String(userId) }}
                    to="/dashboard/order"
                  >
                    {t("cockpit.viewAllOrders", "View all orders →")}
                  </Link>
                </div>
                <div className="v2-scroll flex-1 divide-y divide-border text-[12px]">
                  {recentOrders.length === 0 ? (
                    <div className="flex items-center justify-center py-12 text-muted-foreground text-xs">
                      {t("cockpit.noOrders", "No orders yet")}
                    </div>
                  ) : (
                    recentOrders.map((order, index) => (
                      <div
                        className="v2-row-enter flex items-center justify-between gap-3 px-4 py-2.5"
                        key={order.id}
                        style={
                          {
                            "--v2-row-index": Math.min(index, 10),
                          } as CSSProperties
                        }
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground">
                            {getSubscribeName(order.subscribe_id) ||
                              order.order_no}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[10.5px] text-muted-foreground">
                            <DateTimeValue value={order.created_at} /> ·{" "}
                            {order.order_no}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono font-semibold text-foreground tabular-nums">
                            <Display type="currency" value={order.amount} />
                          </div>
                          <div className="mt-0.5 flex justify-end">
                            <OrderStatusChip
                              label={t(`order:status.${order.status}`)}
                              status={order.status}
                            />
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Right: Related Tickets & Quick Audit Log Links */}
              <section className="flex min-h-0 flex-col bg-card">
                <div className="flex h-8 shrink-0 items-center justify-between border-border border-b bg-[var(--admin-surface-subtle)] px-4">
                  <span className="font-semibold text-[11.5px] text-foreground">
                    {t(
                      "cockpit.relatedTickets",
                      "Related Tickets & Audit Logs"
                    )}
                  </span>
                  <Link
                    className="font-medium text-[11px] text-[var(--admin-brand-fg)] hover:underline"
                    to="/dashboard/ticket"
                  >
                    {t("cockpit.openInInbox", "Open in inbox →")}
                  </Link>
                </div>
                <div className="v2-scroll flex-1 divide-y divide-border text-[12px]">
                  {relatedTickets.length === 0 ? (
                    <div className="px-4 py-6 text-center text-muted-foreground text-xs">
                      {t("cockpit.noTickets", "No related tickets")}
                    </div>
                  ) : (
                    relatedTickets.map((item, index) => (
                      <Link
                        className="v2-row-enter flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--admin-surface-hover)]"
                        key={item.id}
                        style={
                          {
                            "--v2-row-index": Math.min(index, 10),
                          } as CSSProperties
                        }
                        to="/dashboard/ticket"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground">
                            {item.title || `#${item.id}`}
                          </div>
                          <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                            #{item.id} ·{" "}
                            <DateTimeValue value={item.updated_at} />
                          </div>
                        </div>
                        <TicketStatusChip
                          label={t(`ticket:status.${item.status}`)}
                          status={item.status}
                        />
                      </Link>
                    ))
                  )}

                  {/* Audit & Ledger Quick Links */}
                  <div className="bg-[var(--admin-surface-subtle)]/60 p-3.5">
                    <div className="mb-2 font-medium text-[10.5px] text-muted-foreground uppercase tracking-[0.04em]">
                      {t("logsAndRecords", "Logs and records")}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {logLinks.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <Link
                            className="v2-btn-outline h-7 justify-start px-2.5 text-[11.5px]"
                            key={item.to}
                            search={{ user_id: String(userId) }}
                            to={item.to}
                          >
                            <ItemIcon className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Preserved Full Editors (keep mounted to preserve FormNavigationGuard dirty state) */}
            <div
              className={cn(
                "v2-scroll flex-1 p-4 sm:p-5",
                activeTab !== "basic" && "hidden"
              )}
            >
              <div className="mx-auto max-w-3xl">
                <BasicInfoForm
                  onLeaveGuardChange={registerBasicGuard}
                  open
                  refetch={refetchAll}
                  user={user}
                />
              </div>
            </div>

            <div
              className={cn(
                "v2-scroll flex-1 p-4 sm:p-5",
                activeTab !== "subscriptions" && "hidden"
              )}
            >
              <UserSubscription userId={userId} />
            </div>

            <div
              className={cn(
                "v2-scroll flex-1 p-4 sm:p-5",
                activeTab !== "notify" && "hidden"
              )}
            >
              <div className="mx-auto max-w-3xl">
                <NotifySettingsForm
                  onLeaveGuardChange={registerNotifyGuard}
                  open
                  refetch={refetchAll}
                  user={user}
                />
              </div>
            </div>

            <div
              className={cn(
                "v2-scroll flex-1 p-4 sm:p-5",
                activeTab !== "auth" && "hidden"
              )}
            >
              <div className="mx-auto max-w-3xl">
                <AuthMethodsForm
                  onLeaveGuardChange={registerAuthGuard}
                  open
                  refetch={refetchAll}
                  user={user}
                />
              </div>
            </div>
          </div>
        ) : null}
      </ReadBoundary>
    </div>
  );
}
