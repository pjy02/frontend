"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { ArrayInput } from "@workspace/ui/composed/dynamic-Inputs";
import {
  getSystemGetNodeMultiplier as getNodeMultiplier,
  postSystemSetNodeMultiplier as setNodeMultiplier,
} from "@workspace/ui/services/admin/admin";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useFormSafety } from "@/components/form-safety";
import {
  ReadBoundary,
  readReady,
  requireReadData,
} from "@/components/read-boundary";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/settings-workspace";

function parseTimeMinutes(value?: string): number | null {
  if (!value) return null;
  const parts = String(value).split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1] ?? 0);
  if (!(Number.isFinite(h) && Number.isFinite(m))) return null;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

function getHourMultiplier(hour: number, periods: API.TimePeriod[]): number {
  const minute = hour * 60 + 30;
  for (const period of periods || []) {
    const start = parseTimeMinutes(period.start_time);
    const end = parseTimeMinutes(period.end_time);
    const mult = Number(period.multiplier ?? 1);
    if (start === null || end === null || !Number.isFinite(mult)) continue;
    if (start <= end) {
      if (minute >= start && minute < end) return mult;
    } else if (minute >= start || minute < end) {
      return mult;
    }
  }
  return 1;
}

function MultiplierTimeline24h({ periods }: { periods: API.TimePeriod[] }) {
  const { t } = useTranslation("servers");
  const hours = Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    multiplier: getHourMultiplier(h, periods),
  }));

  return (
    <div className="rounded-lg border border-border bg-muted/25 p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-[11.5px]">
        <span className="font-medium text-foreground">
          {t("timeline24h", "24-Hour Dynamic Multiplier Timeline")}
        </span>
        <div className="flex items-center gap-2.5 text-[10.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-xs bg-emerald-500" />
            {"< 1x"}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-xs bg-muted-foreground/30" />
            {"1x"}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-xs bg-[var(--admin-brand,#5e6ad2)]" />
            {"> 1x"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px]">
        {hours.map(({ hour, multiplier }) => {
          const isPeak = multiplier > 1;
          const isDiscount = multiplier < 1;
          return (
            <div
              className={
                isPeak
                  ? "h-6 rounded-[2px] bg-[var(--admin-brand,#5e6ad2)] transition-colors"
                  : isDiscount
                    ? "h-6 rounded-[2px] bg-emerald-500/85 transition-colors"
                    : "h-6 rounded-[2px] bg-border transition-colors"
              }
              key={hour}
              title={`${String(hour).padStart(2, "0")}:00–${String(hour + 1).padStart(2, "0")}:00 · ${multiplier}x`}
            />
          );
        })}
      </div>

      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>24:00</span>
      </div>
    </div>
  );
}

/**
 * Prototype-faithful Inline 24-Hour Dynamic Multiplier Workbench Panel
 * Used by the 4th sub-tab ("动态倍率") inside the 4-in-1 Network Workbench.
 */
export function DynamicMultiplierPanel() {
  const { t } = useTranslation("servers");
  const [saving, setSaving] = useState(false);
  const form = useForm<{ periods: API.TimePeriod[] }>({
    defaultValues: { periods: [] },
  });
  const timeSlots = form.watch("periods");
  const setTimeSlots = (periods: API.TimePeriod[]) =>
    form.setValue("periods", periods, { shouldDirty: true });

  const readQuery = useQuery({
    queryKey: ["getNodeMultiplier"],
    queryFn: async () => {
      const { data } = await getNodeMultiplier();
      return (requireReadData(data.data)?.periods ?? []) as API.TimePeriod[];
    },
  });
  const { data: periodsResp, refetch: refetchPeriods } = readQuery;

  useEffect(() => {
    if (periodsResp && !form.formState.isDirty) {
      form.reset({ periods: periodsResp });
    }
  }, [periodsResp, form]);

  async function savePeriods() {
    if (!readReady(readQuery)) return;
    setSaving(true);
    try {
      await setNodeMultiplier({ periods: timeSlots });
      toast.success(t("server_config.saveSuccess", "Saved successfully"));
      form.reset({ periods: timeSlots });
      refetchPeriods();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="v2-view-enter flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-[13.5px] text-foreground tracking-[-0.015em]">
              {t("timeline24h", "24-Hour Dynamic Multiplier Timeline")}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {t(
                "workbench.multiplierSubtitle",
                "Automatically scale traffic accounting multipliers across peak and off-peak hours"
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="v2-btn-outline"
              disabled={!readReady(readQuery) || saving}
              onClick={() => form.reset({ periods: periodsResp || [] })}
              type="button"
            >
              {t("server_config.fields.reset", "Reset")}
            </button>
            <button
              className="v2-cta"
              disabled={!readReady(readQuery) || saving}
              onClick={savePeriods}
              type="button"
            >
              {saving
                ? t("components:actions.processing", "Saving...")
                : t("actions.save", "Save")}
            </button>
          </div>
        </div>

        <ReadBoundary configuration query={readQuery}>
          <div className="space-y-4">
            <MultiplierTimeline24h periods={timeSlots || []} />
            <div className="rounded-lg border border-border bg-card p-4">
              <ArrayInput<API.TimePeriod>
                fields={[
                  {
                    name: "start_time",
                    prefix: t("server_config.fields.start_time", "Start time"),
                    type: "time",
                    step: "1",
                  },
                  {
                    name: "end_time",
                    prefix: t("server_config.fields.end_time", "End time"),
                    type: "time",
                    step: "1",
                  },
                  {
                    name: "multiplier",
                    prefix: t("server_config.fields.multiplier", "Multiplier"),
                    type: "number",
                    placeholder: "1.0",
                  },
                ]}
                onChange={setTimeSlots}
                resetOnEmpty
                value={timeSlots}
              />
            </div>
          </div>
        </ReadBoundary>
      </div>
    </div>
  );
}

export default function DynamicMultiplier() {
  const { t } = useTranslation("servers");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useForm<{ periods: API.TimePeriod[] }>({
    defaultValues: { periods: [] },
  });
  const safety = useFormSafety({
    form,
    open,
    onOpenChange: setOpen,
    review: true,
  });
  const timeSlots = form.watch("periods");
  const setTimeSlots = (periods: API.TimePeriod[]) =>
    form.setValue("periods", periods, { shouldDirty: true });

  const readQuery = useQuery({
    queryKey: ["getNodeMultiplier"],
    queryFn: async () => {
      const { data } = await getNodeMultiplier();
      return (requireReadData(data.data)?.periods ?? []) as API.TimePeriod[];
    },
    enabled: open,
  });
  const { data: periodsResp, refetch: refetchPeriods } = readQuery;

  useEffect(() => {
    if (periodsResp && !safety.dirty && !safety.busy) {
      form.reset({ periods: periodsResp });
    }
  }, [periodsResp]);

  async function savePeriods() {
    if (!readReady(readQuery)) return;
    setSaving(true);
    try {
      await setNodeMultiplier({ periods: timeSlots });
      toast.success(t("server_config.saveSuccess", "Saved successfully"));
      await safety.completeSave();
      refetchPeriods();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet onOpenChange={safety.requestOpenChange} open={open}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline">
          <Clock className="size-3.5" />
          {t("server_config.dynamic_multiplier", "Dynamic multiplier")}
        </Button>
      </SheetTrigger>

      <SheetContent className="w-[600px] max-w-full md:max-w-3xl" size="md">
        <SheetHeader>
          <SheetTitle>
            {t("server_config.dynamic_multiplier", "Dynamic multiplier")}
          </SheetTitle>
          <SheetDescription>
            {t(
              "server_config.dynamic_multiplier_desc",
              "Define time slots and multipliers to adjust traffic accounting."
            )}
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1 px-6">
          {safety.summary}
          <ReadBoundary configuration query={readQuery}>
            <fieldset className="min-w-0 space-y-4 pt-4" disabled={safety.busy}>
              <MultiplierTimeline24h periods={timeSlots || []} />
              <ArrayInput<API.TimePeriod>
                fields={[
                  {
                    name: "start_time",
                    prefix: t("server_config.fields.start_time", "Start time"),
                    type: "time",
                    step: "1",
                  },
                  {
                    name: "end_time",
                    prefix: t("server_config.fields.end_time", "End time"),
                    type: "time",
                    step: "1",
                  },
                  {
                    name: "multiplier",
                    prefix: t("server_config.fields.multiplier", "Multiplier"),
                    type: "number",
                    placeholder: "0",
                  },
                ]}
                onChange={setTimeSlots}
                resetOnEmpty
                value={timeSlots}
              />
            </fieldset>
          </ReadBoundary>
        </ScrollArea>

        <SheetFooter className="flex-row justify-between pt-3">
          <Button
            disabled={!readReady(readQuery) || safety.busy}
            onClick={() => form.reset({ periods: periodsResp || [] })}
            variant="outline"
          >
            {t("server_config.fields.reset", "Reset")}
          </Button>
          <div className="flex gap-2">
            <Button
              disabled={safety.busy}
              onClick={() => safety.requestOpenChange(false)}
              variant="outline"
            >
              {t("actions.cancel", "Cancel")}
            </Button>
            <Button
              disabled={!readReady(readQuery) || safety.busy}
              loading={saving || safety.submitting}
              loadingLabel={t("components:actions.processing")}
              onClick={safety.handleSubmit(savePeriods)}
            >
              {t("actions.save", "Save")}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
      {safety.dialogs}
    </Sheet>
  );
}
