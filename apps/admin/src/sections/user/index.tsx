import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import {
  ProTable,
  type ProTableActions,
} from "@workspace/ui/composed/pro-table/pro-table";
import {
  postUser as createUser,
  deleteUser,
  getUserDetail,
  getUserList,
  putUserBasic as updateUserBasicInfo,
} from "@workspace/ui/services/admin/admin";
import {
  CircleDollarSign,
  Gift,
  Layers3,
  LogIn,
  MoreVertical,
  Pencil,
  Plus,
  ReceiptText,
  ScrollText,
  Trash2,
  UserRound,
  WalletCards,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AdminActionMenu,
  AdminActionMenuDangerItem,
  AdminActionMenuItem,
  AdminActionMenuSub,
} from "@/components/admin-action-menu";
import { AsyncSwitch, synchronizeTable } from "@/components/async-switch";
import { Display } from "@/components/display";
import {
  type FormLeaveGuard,
  FormNavigationGuard,
} from "@/components/form-safety";
import { PageHeader } from "@/components/page-header";
import { ReadBoundary, requireReadData } from "@/components/read-boundary";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/settings-workspace";
import { StatusChip } from "@/components/status-chip";
import { useSubscribe } from "@/stores/subscribe";
import { formatDate } from "@/utils/common";
import {
  getTablePagination,
  useTablePaginationSearchParams,
  useTableSearchParams,
} from "@/utils/use-table-search-params";
import { UserDetail } from "./user-detail";
import UserForm from "./user-form";
import { AuthMethodsForm } from "./user-profile/auth-methods-form";
import { BasicInfoForm } from "./user-profile/basic-info-form";
import { NotifySettingsForm } from "./user-profile/notify-settings-form";
import UserSubscription from "./user-subscription";

export default function User() {
  const { t } = useTranslation("user");
  const [loading, setLoading] = useState(false);
  const ref = useRef<ProTableActions>(null);
  const sp = useSearch({ strict: false }) as Record<string, string | undefined>;

  const { subscribes } = useSubscribe();
  const syncFilters = useTableSearchParams([
    "search",
    "user_id",
    "subscribe_id",
    "user_subscribe_id",
    "user_subscribe_token",
  ]);
  const syncPagination = useTablePaginationSearchParams();
  const initialPagination = getTablePagination(sp);

  const initialFilters = {
    search: sp.search || undefined,
    user_id: sp.user_id || undefined,
    subscribe_id: sp.subscribe_id || undefined,
    user_subscribe_id: sp.user_subscribe_id || undefined,
    user_subscribe_token: sp.user_subscribe_token || undefined,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        actions={
          <UserForm<API.CreateUserRequest>
            loading={loading}
            onSubmit={async (values) => {
              setLoading(true);
              try {
                await createUser(values);
                toast.success(t("createSuccess", "Created successfully"));
                ref.current?.refresh({ reason: "create" });
                return true;
              } catch {
                return false;
              } finally {
                setLoading(false);
              }
            }}
            title={t("createUser", "Create User")}
            trigger={
              <>
                <Plus />
                {t("create", "Create")}
              </>
            }
          />
        }
        description={t(
          "userListDescription",
          "Manage user access, balances, authentication methods and subscriptions."
        )}
        eyebrow={t("userManagement", "User management")}
        title={t("userList", "Users")}
      />
      <ProTable<API.User, API.getUserListParams>
        action={ref}
        actions={{
          visibleCount: 3,
          render: (row) => [
            <ProfileSheet
              key="profile"
              onUpdated={() =>
                ref.current?.refresh({ reason: "edit", rowIds: [row.id] })
              }
              userId={row.id}
            />,
            <SubscriptionSheet key="subscription" userId={row.id} />,
            <UserMoreActions
              key="more"
              onDeleted={() =>
                ref.current?.refresh({ reason: "delete", rowIds: [row.id] })
              }
              userId={row.id}
            />,
          ],
        }}
        columns={[
          {
            accessorKey: "enable",
            header: t("enable", "Enable"),
            cell: ({ row }) => (
              <AsyncSwitch
                checked={Boolean(row.original.enable)}
                disabled={Boolean(row.original.deleted_at)}
                field="enable"
                id={row.original.id}
                label={t("enable", "Enable")}
                onSync={() => synchronizeTable(ref, row.original.id)}
                onWrite={(checked) => updateUserEnabled(row.original, checked)}
                resource="user"
              />
            ),
          },
          {
            accessorKey: "id",
            header: "ID",
            cell: ({ row }) => (
              <span className="font-mono text-muted-foreground text-xs tabular-nums">
                #{String(row.getValue("id"))}
              </span>
            ),
          },
          {
            accessorKey: "deleted_at",
            header: t("isDeleted", "Deleted"),
            cell: ({ row }) => {
              const deletedAt = row.getValue("deleted_at") as
                | number
                | undefined;
              return deletedAt ? (
                <StatusChip tone="danger">{t("deleted", "Deleted")}</StatusChip>
              ) : (
                <StatusChip tone="success">{t("normal", "Normal")}</StatusChip>
              );
            },
          },
          {
            accessorKey: "auth_methods",
            header: t("userName", "Username"),
            cell: ({ row }) => {
              const method = row.original.auth_methods?.[0];
              const identifier =
                method?.auth_identifier || `User ${row.original.id}`;
              return (
                <div className="flex min-w-52 items-center gap-2.5">
                  <div className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-[11px] text-primary">
                    {identifier.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div
                      className="max-w-52 truncate font-medium"
                      title={identifier}
                    >
                      {identifier}
                    </div>
                    <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
                      <span className="uppercase">
                        {method?.auth_type || "account"}
                      </span>
                      {method?.verified ? (
                        <StatusChip
                          className="min-h-4 px-1.5 text-xs"
                          dot={false}
                          tone="success"
                        >
                          {t("verified", "Verified")}
                        </StatusChip>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            },
          },
          {
            accessorKey: "balance",
            header: t("balance", "Balance"),
            cell: ({ row }) => (
              <Display type="currency" value={row.getValue("balance")} />
            ),
          },
          {
            accessorKey: "gift_amount",
            header: t("giftAmount", "Gift Amount"),
            cell: ({ row }) => (
              <Display type="currency" value={row.getValue("gift_amount")} />
            ),
          },
          {
            accessorKey: "commission",
            header: t("commission", "Commission"),
            cell: ({ row }) => (
              <Display type="currency" value={row.getValue("commission")} />
            ),
          },
          {
            accessorKey: "refer_code",
            header: t("inviteCode", "Invite Code"),
            cell: ({ row }) => row.getValue("refer_code") || "--",
          },
          {
            accessorKey: "referer_id",
            header: t("referer", "Referer"),
            cell: ({ row }) => <UserDetail id={row.original.referer_id} />,
          },
          {
            accessorKey: "created_at",
            header: t("createdAt", "Created At"),
            cell: ({ row }) => formatDate(row.getValue("created_at")),
          },
        ]}
        header={{}}
        initialFilters={initialFilters}
        initialPagination={initialPagination}
        mobile={{
          getAriaLabel: (row) =>
            row.auth_methods?.[0]?.auth_identifier || `User ${row.id}`,
          render: (row) => (
            <UserMobileCard
              onUpdated={() => synchronizeTable(ref, row.id)}
              user={row}
            />
          ),
        }}
        mobileFilterMode="drawer"
        onFiltersChange={syncFilters}
        onPaginationChange={syncPagination}
        params={[
          {
            key: "search",
            placeholder: t("searchUsers", "Search email or account"),
          },
          {
            key: "subscribe_id",
            placeholder: t("subscription", "Subscription"),
            options: subscribes?.map((item) => ({
              label: item.name!,
              value: String(item.id!),
            })),
          },
          {
            key: "user_id",
            placeholder: t("userId", "User ID"),
          },
          {
            key: "user_subscribe_id",
            placeholder: t("subscriptionId", "Subscription ID"),
          },
          {
            key: "user_subscribe_token",
            placeholder: t(
              "subscriptionTokenOrUrl",
              "Subscription URL / Token / UUID"
            ),
          },
        ]}
        request={async (pagination, filter, { signal }) => {
          const { data } = await getUserList(
            {
              ...pagination,
              ...filter,
              user_subscribe_token: extractSubscribeTokenOrUuid(
                filter.user_subscribe_token
              ),
            },
            { signal }
          );
          return {
            list: data.data?.list || [],
            total: data.data?.total || 0,
          };
        }}
      />
    </div>
  );
}

async function updateUserEnabled(user: API.User, checked: boolean) {
  await updateUserBasicInfo({
    user_id: user.id,
    enable: checked,
  });
}

function UserMobileCard({
  user,
  onUpdated,
}: {
  user: API.User;
  onUpdated: () => Promise<unknown>;
}) {
  const { t } = useTranslation("user");
  const method = user.auth_methods?.[0];
  const identifier = method?.auth_identifier || `User ${user.id}`;
  const isDeleted = Boolean(user.deleted_at);

  return (
    <div className="admin-tablet-user-summary space-y-4">
      <div className="flex min-w-0 items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary text-xs">
          {identifier.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="break-all font-semibold text-sm leading-5">
            {identifier}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground text-xs tabular-nums">
              ID {user.id}
            </span>
            {method?.auth_type ? (
              <StatusChip className="min-h-5 px-2 text-xs" dot={false}>
                {method.auth_type.toUpperCase()}
              </StatusChip>
            ) : null}
            {method?.verified ? (
              <StatusChip
                className="min-h-5 px-2 text-xs"
                dot={false}
                tone="success"
              >
                {t("verified", "Verified")}
              </StatusChip>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <StatusChip tone={isDeleted ? "danger" : "success"}>
            {isDeleted ? t("deleted", "Deleted") : t("normal", "Normal")}
          </StatusChip>
          <AsyncSwitch
            checked={Boolean(user.enable)}
            compact
            disabled={isDeleted}
            field="enable"
            id={user.id}
            label={t("enable", "Enable")}
            onSync={onUpdated}
            onWrite={(checked) => updateUserEnabled(user, checked)}
            resource="user"
          />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 border-y py-3">
        <MobileValue label={t("balance", "Balance")}>
          <Display type="currency" value={user.balance} />
        </MobileValue>
        <MobileValue label={t("giftAmount", "Gift Amount")}>
          <Display type="currency" value={user.gift_amount} />
        </MobileValue>
        <MobileValue label={t("commission", "Commission")}>
          <Display type="currency" value={user.commission} />
        </MobileValue>
      </dl>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <MobileValue label={t("inviteCode", "Invite Code")}>
          <span className="break-all">{user.refer_code || "—"}</span>
        </MobileValue>
        <MobileValue label={t("createdAt", "Created At")}>
          <span className="text-xs">{formatDate(user.created_at)}</span>
        </MobileValue>
      </dl>
    </div>
  );
}

function MobileValue({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="mb-1 text-muted-foreground text-xs leading-4">{label}</dt>
      <dd className="min-w-0 font-medium text-sm tabular-nums">{children}</dd>
    </div>
  );
}

function extractSubscribeTokenOrUuid(value: unknown) {
  if (typeof value !== "string") {
    return;
  }
  const input = value.trim();
  if (!input) {
    return;
  }
  const queryIndex = input.indexOf("?");
  const search =
    queryIndex !== -1
      ? input.slice(queryIndex + 1).split("#", 1)[0]
      : input.startsWith("token=") || input.startsWith("uuid=")
        ? input
        : "";
  if (search) {
    const params = new URLSearchParams(search);
    const tokenOrUuid = params.get("token") ?? params.get("uuid");
    if (tokenOrUuid !== null) {
      const trimmedTokenOrUuid = tokenOrUuid.trim();
      return trimmedTokenOrUuid || undefined;
    }
  }
  return input;
}

function UserMoreActions({
  userId,
  onDeleted,
}: {
  userId: number;
  onDeleted: () => void;
}) {
  const { t } = useTranslation("user");
  const deleteRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const logLinks = [
    {
      icon: <LogIn />,
      to: "/dashboard/log/login",
      label: t("loginLogs", "Login Logs"),
    },
    {
      icon: <WalletCards />,
      to: "/dashboard/log/balance",
      label: t("balanceLogs", "Balance Logs"),
    },
    {
      icon: <CircleDollarSign />,
      to: "/dashboard/log/commission",
      label: t("commissionLogs", "Commission Logs"),
    },
    {
      icon: <Gift />,
      to: "/dashboard/log/gift",
      label: t("giftLogs", "Gift Logs"),
    },
  ] as const;

  return (
    <>
      <AdminActionMenu
        backLabel={t("back", "Back")}
        description={t(
          "userActionsDescription",
          "Open orders, activity logs, or account actions for this user."
        )}
        title={t("userActions", "User actions")}
        trigger={
          <Button
            aria-label={t("moreActions", "More actions")}
            className="size-8 rounded-full"
            ref={moreTriggerRef}
            size="icon"
            title={t("moreActions", "More actions")}
            variant="ghost"
          >
            <MoreVertical />
          </Button>
        }
      >
        <AdminActionMenuItem asChild icon={<ReceiptText />}>
          <Link search={{ user_id: String(userId) }} to="/dashboard/order">
            {t("orderList", "Order List")}
          </Link>
        </AdminActionMenuItem>
        <AdminActionMenuSub
          icon={<ScrollText />}
          id="user-logs"
          label={t("logsAndRecords", "Logs and records")}
        >
          {logLinks.map((item) => (
            <AdminActionMenuItem asChild icon={item.icon} key={item.to}>
              <Link search={{ user_id: String(userId) }} to={item.to}>
                {item.label}
              </Link>
            </AdminActionMenuItem>
          ))}
        </AdminActionMenuSub>
        <AdminActionMenuDangerItem
          icon={<Trash2 />}
          onAction={() => deleteRef.current?.click()}
        >
          {t("deleteUser", "Delete user")}
        </AdminActionMenuDangerItem>
      </AdminActionMenu>
      <ConfirmButton
        cancelText={t("cancel", "Cancel")}
        confirmText={t("confirm", "Confirm")}
        description={t("deleteDescription", "This action cannot be undone.")}
        onConfirm={async () => {
          await deleteUser({ id: userId });
          toast.success(t("deleteSuccess", "Deleted successfully"));
          onDeleted();
        }}
        restoreFocusRef={moreTriggerRef}
        title={t("confirmDelete", "Confirm Delete")}
        trigger={<Button className="hidden" ref={deleteRef} />}
      />
    </>
  );
}

function ProfileSheet({
  userId,
  onUpdated,
}: {
  userId: number;
  onUpdated?: () => void;
}) {
  const { t } = useTranslation("user");
  const [open, setOpen] = useState(false);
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
  const requestOpenChange = async (next: boolean) => {
    if (!(next || (await confirmLeave()))) return;
    setOpen(next);
  };
  const profileQuery = useQuery({
    enabled: open,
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
    onUpdated?.();
    return Promise.resolve();
  };
  return (
    <Sheet onOpenChange={requestOpenChange} open={open}>
      <FormNavigationGuard confirm={confirmLeave} dirty={open} />
      <SheetTrigger asChild>
        <Button
          aria-label={t("edit", "Edit")}
          className="size-8 rounded-full"
          size="icon"
          title={t("edit", "Edit")}
          variant="ghost"
        >
          <Pencil />
        </Button>
      </SheetTrigger>
      <SheetContent
        className="admin-user-sheet w-[760px] max-w-full gap-0 md:max-w-[760px]"
        size="md"
      >
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>{t("userProfile", "User Profile")}</SheetTitle>
          <SheetDescription>
            {t(
              "userProfileDescription",
              "Review identity, permissions and account settings."
            )}
          </SheetDescription>
        </SheetHeader>
        <ReadBoundary query={profileQuery}>
          {user && (
            <>
              <div className="flex items-center gap-3 border-b bg-muted/25 px-6 py-4">
                <div className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary">
                  <UserRound className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {user.auth_methods?.[0]?.auth_identifier ||
                      `User ${userId}`}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    ID {userId}
                  </div>
                </div>
                <StatusChip tone={user.enable ? "success" : "neutral"}>
                  {user.enable
                    ? t("enabled", "Enabled")
                    : t("disabled", "Disabled")}
                </StatusChip>
              </div>
              <Tabs
                className="flex min-h-0 flex-1 flex-col"
                defaultValue="basic"
                preserveContent
              >
                <TabsList className="mx-6 mt-4 grid w-[calc(100%-3rem)] grid-cols-3">
                  <TabsTrigger value="basic">
                    {t("basicInfoTitle", "Basic Info")}
                  </TabsTrigger>
                  <TabsTrigger value="notify">
                    {t("notifySettingsTitle", "Notify Settings")}
                  </TabsTrigger>
                  <TabsTrigger value="auth">
                    {t("authMethodsTitle", "Auth Methods")}
                  </TabsTrigger>
                </TabsList>
                <ScrollArea className="min-h-0 flex-1">
                  <div className="p-6 pt-4">
                    <TabsContent
                      className="mt-0 data-[state=inactive]:hidden"
                      value="basic"
                    >
                      <BasicInfoForm
                        onLeaveGuardChange={(guard) => {
                          if (guard) leaveGuards.current.set("basic", guard);
                          else leaveGuards.current.delete("basic");
                        }}
                        open={open}
                        refetch={refetchAll}
                        user={user}
                      />
                    </TabsContent>
                    <TabsContent className="mt-0" value="notify">
                      <NotifySettingsForm
                        onLeaveGuardChange={(guard) => {
                          if (guard) leaveGuards.current.set("notify", guard);
                          else leaveGuards.current.delete("notify");
                        }}
                        open={open}
                        refetch={refetchAll}
                        user={user}
                      />
                    </TabsContent>
                    <TabsContent className="mt-0" value="auth">
                      <AuthMethodsForm
                        onLeaveGuardChange={(guard) => {
                          if (guard) leaveGuards.current.set("auth", guard);
                          else leaveGuards.current.delete("auth");
                        }}
                        open={open}
                        refetch={refetchAll}
                        user={user}
                      />
                    </TabsContent>
                  </div>
                </ScrollArea>
              </Tabs>
            </>
          )}
        </ReadBoundary>
      </SheetContent>
    </Sheet>
  );
}

function SubscriptionSheet({ userId }: { userId: number }) {
  const { t } = useTranslation("user");
  const [open, setOpen] = useState(false);
  return (
    <Sheet onOpenChange={setOpen} open={open}>
      <SheetTrigger asChild>
        <Button
          aria-label={t("subscription", "Subscription")}
          className="size-8 rounded-full"
          size="icon"
          title={t("subscription", "Subscription")}
          variant="ghost"
        >
          <Layers3 />
        </Button>
      </SheetTrigger>
      <SheetContent
        className="w-[1100px] max-w-full gap-0 md:max-w-[1100px]"
        size="xl"
      >
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>{t("subscriptionList", "Subscriptions")}</SheetTitle>
          <SheetDescription>
            {t(
              "subscriptionSheetDescription",
              "User {{id}} plans, usage and device access.",
              { id: userId }
            )}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <UserSubscription userId={userId} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
