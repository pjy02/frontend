import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import {
  ProTable,
  type ProTableActions,
} from "@workspace/ui/composed/pro-table/pro-table";
import {
  postPayment as createPaymentMethod,
  deletePayment as deletePaymentMethod,
  getPaymentList as getPaymentMethodList,
  putPayment as updatePaymentMethod,
} from "@workspace/ui/services/admin/admin";
import { Copy, MoreVertical, Trash2 } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AdminActionMenu,
  AdminActionMenuDangerItem,
  AdminActionMenuItem,
} from "@/components/admin-action-menu";
import { AsyncSwitch, synchronizeTable } from "@/components/async-switch";
import { EnabledStatusChip, MoneyValue } from "@/components/commerce-display";
import { MobileListSummary } from "@/components/mobile-list-summary";
import { PageHeader } from "@/components/page-header";
import PaymentForm from "./payment-form";

export default function PaymentTable() {
  const { t } = useTranslation("payment");
  const [loading, setLoading] = useState(false);
  const ref = useRef<ProTableActions>(null);

  return (
    <div className="space-y-5">
      <PageHeader title={t("paymentManagement", "Payment Management")} />
      <ProTable<API.PaymentConfig, { search: string }>
        action={ref}
        actions={{
          visibleCount: 2,
          render: (row) => [
            <PaymentForm<API.UpdatePaymentMethodRequest>
              initialValues={row}
              isEdit
              key="edit"
              loading={loading}
              onSubmit={async (values) => {
                setLoading(true);
                try {
                  await updatePaymentMethod({
                    ...row,
                    ...values,
                  });
                  toast.success(t("updateSuccess", "Updated successfully"));
                  ref.current?.refresh({ reason: "edit", rowIds: [row.id] });
                  setLoading(false);
                  return true;
                } catch {
                  setLoading(false);
                  return false;
                }
              }}
              title={t("editPayment", "Edit Payment Method")}
              trigger={<Button>{t("edit", "Edit")}</Button>}
            />,
            <PaymentRowActions
              key="more"
              onChanged={(options) => ref.current?.refresh(options)}
              payment={row}
            />,
          ],
          batchRender(rows) {
            return [
              <ConfirmButton
                cancelText={t("cancel", "Cancel")}
                confirmText={t("confirm", "Confirm")}
                description={t(
                  "deleteWarning",
                  "Are you sure you want to delete this payment method? This action cannot be undone."
                )}
                key="delete"
                onConfirm={async () => {
                  const results = await Promise.allSettled(
                    rows.map((row) => deletePaymentMethod({ id: row.id }))
                  );
                  const deletedIds = rows
                    .filter(
                      (_, index) => results[index]?.status === "fulfilled"
                    )
                    .map((row) => row.id);
                  if (deletedIds.length > 0) {
                    ref.current?.refresh({
                      reason: "delete",
                      rowIds: deletedIds,
                    });
                  }
                  if (results.some((result) => result.status === "rejected")) {
                    return false;
                  }
                  toast.success(t("deleteSuccess", "Deleted successfully"));
                }}
                title={t("confirmDelete", "Confirm Delete")}
                trigger={
                  <Button variant="destructive">
                    {t("batchDelete", "Batch Delete")}
                  </Button>
                }
              />,
            ];
          },
        }}
        columns={[
          {
            accessorKey: "enable",
            header: t("enable", "Enable"),
            cell: ({ row }) => (
              <AsyncSwitch
                checked={Boolean(row.getValue("enable"))}
                field="enable"
                id={row.original.id}
                label={t("enable", "Enable")}
                onSync={() => synchronizeTable(ref, row.original.id)}
                onWrite={(checked) =>
                  updatePaymentMethod({
                    ...row.original,
                    enable: checked,
                  })
                }
                resource="payment"
                status={(value) => (
                  <EnabledStatusChip
                    disabledLabel={t("disabled", "Disabled")}
                    enabled={value}
                    enabledLabel={t("enabled", "Enabled")}
                  />
                )}
              />
            ),
          },
          {
            accessorKey: "icon",
            header: t("icon", "Icon"),
            cell: ({ row }) => {
              const icon = row.getValue("icon") as string;
              return (
                <Avatar className="h-8 w-8">
                  {icon ? (
                    <AvatarImage alt={row.getValue("name")} src={icon} />
                  ) : null}
                  <AvatarFallback>
                    {(row.getValue("name") as string)?.charAt(0) || "?"}
                  </AvatarFallback>
                </Avatar>
              );
            },
          },
          {
            accessorKey: "name",
            header: t("name", "Name"),
          },
          {
            accessorKey: "platform",
            header: t("platform", "Platform"),
            cell: ({ row }) => <Badge>{t(row.original.platform)}</Badge>,
          },
          {
            accessorKey: "notify_url",
            header: t("notify_url", "Notify URL"),
          },
          {
            accessorKey: "fee",
            header: t("handlingFee", "Handling Fee"),
            cell: ({ row }) => {
              const feeMode = row.original.fee_mode;
              if (feeMode === 1) {
                return <Badge>{row.original.fee_percent}%</Badge>;
              }
              if (feeMode === 2) {
                return (
                  <Badge>
                    <MoneyValue value={row.original.fee_amount} />
                  </Badge>
                );
              }
              return "--";
            },
          },
        ]}
        header={{
          toolbar: (
            <PaymentForm<API.CreatePaymentMethodRequest>
              loading={loading}
              onSubmit={async (values) => {
                setLoading(true);
                try {
                  await createPaymentMethod({
                    ...values,
                    enable: false,
                  });
                  toast.success(t("createSuccess", "Created successfully"));
                  ref.current?.refresh({ reason: "create" });
                  setLoading(false);
                  return true;
                } catch {
                  setLoading(false);
                  return false;
                }
              }}
              title={t("createPayment", "Add Payment Method")}
              trigger={<Button>{t("create", "Add Payment Method")}</Button>}
            />
          ),
        }}
        mobile={{
          getAriaLabel: (row) => String(row.name || row.platform || row.id),
          render: (row) => {
            const notifyUrl =
              (row as API.PaymentMethodDetail).notify_url || row.domain;
            let fee: ReactNode = "—";
            if (row.fee_mode === 1) {
              fee = <span className="font-semibold">{row.fee_percent}%</span>;
            } else if (row.fee_mode === 2) {
              fee = <MoneyValue emphasis="strong" value={row.fee_amount} />;
            }

            return (
              <MobileListSummary
                details={[
                  {
                    label: t("notify_url", "Notify URL"),
                    value: (
                      <span className="font-mono text-xs [overflow-wrap:anywhere]">
                        {notifyUrl || "—"}
                      </span>
                    ),
                    wide: true,
                  },
                ]}
                fields={[
                  {
                    label: t("platform", "Platform"),
                    value: <Badge variant="outline">{t(row.platform)}</Badge>,
                  },
                  {
                    label: t("handlingFee", "Handling Fee"),
                    value: fee,
                  },
                ]}
                leading={
                  <Avatar className="size-10">
                    {row.icon ? (
                      <AvatarImage alt={row.name} src={row.icon} />
                    ) : null}
                    <AvatarFallback>
                      {row.name?.charAt(0) || "?"}
                    </AvatarFallback>
                  </Avatar>
                }
                subtitle={`ID ${row.id}`}
                title={row.name || "—"}
                trailing={
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">
                      {t("enable", "Enable")}
                    </span>
                    <AsyncSwitch
                      checked={Boolean(row.enable)}
                      compact
                      field="enable"
                      id={row.id}
                      label={t("enable", "Enable")}
                      onSync={() => synchronizeTable(ref, row.id)}
                      onWrite={(checked) =>
                        updatePaymentMethod({ ...row, enable: checked })
                      }
                      resource="payment"
                    />
                  </div>
                }
              />
            );
          },
        }}
        params={[
          {
            key: "search",
            placeholder: t("searchPlaceholder", "Enter search terms"),
          },
        ]}
        request={async (pagination, filter, { signal }) => {
          const { data } = await getPaymentMethodList(
            {
              ...pagination,
              ...filter,
            },
            { signal }
          );
          return {
            list: data?.data?.list || [],
            total: data?.data?.total || 0,
          };
        }}
        tablet="grid"
      />
    </div>
  );
}

function PaymentRowActions({
  onChanged,
  payment,
}: {
  onChanged: (options: Parameters<ProTableActions["refresh"]>[0]) => void;
  payment: API.PaymentConfig;
}) {
  const { t } = useTranslation("payment");
  const deleteRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const [copying, setCopying] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdminActionMenu
        description={t(
          "actionsDescription",
          "Copy this payment method as disabled or delete it."
        )}
        onOpenChange={setOpen}
        open={open}
        title={t("moreActions", "More actions")}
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
        <AdminActionMenuItem
          closeOnSelect={false}
          icon={<Copy />}
          loading={copying}
          loadingLabel={t("copying", "Copying payment method")}
          onAction={async () => {
            setCopying(true);
            try {
              const { id: _id, ...params } = payment;
              await createPaymentMethod({ ...params, enable: false });
              toast.success(t("copySuccess", "Copied successfully"));
              setOpen(false);
              onChanged({ reason: "create" });
            } catch {
              toast.error(t("copyFailed", "Unable to copy payment method"));
            } finally {
              setCopying(false);
            }
          }}
        >
          {t("copy", "Copy")}
        </AdminActionMenuItem>
        <AdminActionMenuDangerItem
          icon={<Trash2 />}
          onAction={() => deleteRef.current?.click()}
        >
          {t("delete", "Delete")}
        </AdminActionMenuDangerItem>
      </AdminActionMenu>
      <ConfirmButton
        cancelText={t("cancel", "Cancel")}
        confirmText={t("confirm", "Confirm")}
        description={t(
          "deleteWarning",
          "Are you sure you want to delete this payment method? This action cannot be undone."
        )}
        onConfirm={async () => {
          await deletePaymentMethod({ id: payment.id });
          toast.success(t("deleteSuccess", "Deleted successfully"));
          onChanged({ reason: "delete", rowIds: [payment.id] });
        }}
        restoreFocusRef={moreTriggerRef}
        title={t("confirmDelete", "Confirm Delete")}
        trigger={<Button className="hidden" ref={deleteRef} />}
      />
    </>
  );
}
