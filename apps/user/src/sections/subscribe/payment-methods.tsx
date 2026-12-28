"use client";

import { useQuery } from "@tanstack/react-query";
import { Label } from "@workspace/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { cn } from "@workspace/ui/lib/utils";
import { getV1PublicPortalPaymentMethod as getAvailablePaymentMethods } from "@workspace/ui/services/user/user";
import type React from "react";
import { memo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useGlobalStore } from "@/stores/global";

interface PaymentMethodsProps {
  value: number;
  onChange: (value: number) => void;
  onAvailableMethodsChange?: (count: number) => void;
  balance?: boolean;
  free?: boolean;
  due?: number;
}

export function useAvailablePaymentMethods(balance: boolean, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["getAvailablePaymentMethods", { balance }],
    queryFn: async ({ signal }) => {
      const { data } = await getAvailablePaymentMethods({ signal });
      const list = data.data?.list || [];
      return balance ? list : list.filter((item) => item.id !== -1);
    },
  });
}

export function isBalanceInsufficient(
  due: number | undefined,
  balance: number
) {
  return due !== undefined && due > 0 && balance < due;
}

const PaymentMethods: React.FC<PaymentMethodsProps> = ({
  value,
  onChange,
  balance = true,
  free = false,
  due,
  onAvailableMethodsChange,
}) => {
  const { t } = useTranslation("subscribe");
  const { user } = useGlobalStore();

  const { data } = useAvailablePaymentMethods(balance);

  const settlesWithBalance = free && !!data?.some((m) => m.id === -1);
  const balanceShort = !free && isBalanceInsufficient(due, user?.balance ?? 0);
  const online = data?.find((m) => m.id !== -1)?.id;

  useEffect(() => {
    if (settlesWithBalance) {
      if (value !== -1) onChange(-1);
      return;
    }
    if (balanceShort && value === -1 && online !== undefined) {
      onChange(online);
      return;
    }
    if (!data || data.length === 0) return;
    if (!data.some((method) => method.id === value)) {
      onChange(online ?? data[0]!.id);
    }
  }, [data, onChange, value, online, balanceShort, settlesWithBalance]);

  useEffect(() => {
    onAvailableMethodsChange?.(data?.length ?? 0);
  }, [data, onAvailableMethodsChange]);

  if (settlesWithBalance) return null;

  return (
    <>
      <div className="font-semibold">
        {t("paymentMethod", "Payment Method")}
      </div>
      <RadioGroup
        className="grid grid-cols-2 gap-2 md:grid-cols-5"
        onValueChange={(val) => {
          onChange(Number(val));
        }}
        value={String(value)}
      >
        {data?.map((item) => {
          const short = balanceShort && item.id === -1;
          return (
            <div className="relative" key={item.id}>
              <RadioGroupItem
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                disabled={short}
                id={String(item.id)}
                value={String(item.id)}
              />
              <Label
                className={cn(
                  "flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover py-2 text-popover-foreground hover:bg-accent hover:text-accent-foreground",
                  String(value) === String(item.id)
                    ? "border-primary bg-primary/10 text-foreground"
                    : "",
                  short ? "opacity-50 hover:bg-popover" : ""
                )}
                htmlFor={String(item.id)}
              >
                <div className="flex size-12 items-center justify-center">
                  <img
                    alt={item.name}
                    height={48}
                    src={item.icon || "./assets/payment/balance.svg"}
                    width={48}
                  />
                </div>
                <span className="w-full overflow-hidden text-ellipsis whitespace-nowrap text-center">
                  {item.name}
                </span>
                {short && (
                  <span className="text-muted-foreground text-xs">
                    {t("balanceInsufficient", "Insufficient balance")}
                  </span>
                )}
              </Label>
            </div>
          );
        })}
      </RadioGroup>
    </>
  );
};

export default memo(PaymentMethods);
