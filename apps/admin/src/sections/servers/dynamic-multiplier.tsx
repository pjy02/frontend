"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { ArrayInput } from "@workspace/ui/composed/dynamic-Inputs";
import {
  getSystemGetNodeMultiplier as getNodeMultiplier,
  postSystemSetNodeMultiplier as setNodeMultiplier,
} from "@workspace/ui/services/admin/admin";
import { Clock, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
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
import { NetworkViewBar } from "@/sections/network/network-workbench-tabs";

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
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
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

export function DynamicMultiplierPanel({
  serverCount,
}: {
  serverCount: number;
}) {
  const { t } = useTranslation("servers");
  const formId = useId();
  const form = useForm<{ periods: API.TimePeriod[] }>({
    defaultValues: { periods: [] },
  });
  const safety = useFormSafety({
    form,
    open: true,
    onOpenChange: () => {
      // The inline editor stays mounted after a successful save.
    },
    review: true,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "periods",
  });
  const timeSlots = form.watch("periods");
  const columns = [
    {
      name: "start_time",
      label: t("server_config.fields.start_time", "Start time"),
    },
    { name: "end_time", label: t("server_config.fields.end_time", "End time") },
    {
      name: "multiplier",
      label: t("server_config.fields.multiplier", "Multiplier"),
    },
  ] as const;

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

  async function savePeriods(values: { periods: API.TimePeriod[] }) {
    if (!readReady(readQuery)) return;
    await setNodeMultiplier({ periods: values.periods });
    form.reset(values);
    toast.success(t("server_config.saveSuccess", "Saved successfully"));
    await refetchPeriods();
  }

  return (
    <>
      <NetworkViewBar
        actions={
          <>
            <button
              className="v2-btn-outline"
              disabled={!safety.dirty || safety.busy}
              onClick={() => form.reset({ periods: periodsResp || [] })}
              type="button"
            >
              {t("server_config.fields.reset", "Reset")}
            </button>
            <button
              className="v2-cta"
              disabled={!(readReady(readQuery) && safety.dirty) || safety.busy}
              form={formId}
              type="submit"
            >
              {safety.submitting
                ? t("components:actions.processing", "Saving...")
                : t("actions.save", "Save")}
            </button>
          </>
        }
        serverCount={serverCount}
      />
      <div className="v2-toolbar">
        <h2 className="font-medium text-sm">
          {t("server_config.dynamic_multiplier", "Dynamic multiplier")}
        </h2>
        <button
          className="v2-btn-outline"
          disabled={!readReady(readQuery) || safety.busy}
          onClick={() =>
            append({ start_time: "", end_time: "", multiplier: 1 })
          }
          type="button"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {t("workbench.addPeriod", "Add period")}
        </button>
      </div>
      <div className="network-workspace__body v2-scroll">
        <ReadBoundary query={readQuery}>
          <section className="border-b px-3 py-4 sm:px-4">
            <MultiplierTimeline24h periods={timeSlots} />
          </section>
          <Form {...form}>
            <form
              id={formId}
              noValidate
              onSubmit={safety.handleSubmit(savePeriods)}
            >
              {safety.summary}
              {fields.length ? (
                <div className="divide-y divide-border">
                  {fields.map((period, index) => (
                    <fieldset
                      className="network-period-row"
                      disabled={safety.busy}
                      key={period.id}
                    >
                      <legend className="sr-only">
                        {t("workbench.periodNumber", "Period {{number}}", {
                          number: index + 1,
                        })}
                      </legend>
                      {columns.map(({ name, label }) => (
                        <FormField
                          control={form.control}
                          key={name}
                          name={`periods.${index}.${name}`}
                          render={({ field }) => (
                            <FormItem className="min-w-0">
                              <FormLabel>{label}</FormLabel>
                              <FormControl>
                                <Input
                                  {...field}
                                  className="max-md:min-h-11"
                                  inputMode={
                                    name === "multiplier"
                                      ? "decimal"
                                      : undefined
                                  }
                                  onChange={(event) =>
                                    field.onChange(
                                      name === "multiplier"
                                        ? event.currentTarget.valueAsNumber
                                        : event.currentTarget.value
                                    )
                                  }
                                  step={name === "multiplier" ? "any" : 1}
                                  type={
                                    name === "multiplier" ? "number" : "time"
                                  }
                                  value={
                                    typeof field.value === "number" &&
                                    !Number.isFinite(field.value)
                                      ? ""
                                      : field.value
                                  }
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                          rules={{
                            validate: (value) =>
                              (name === "multiplier"
                                ? Number.isFinite(value)
                                : Boolean(value)) ||
                              t(
                                "workbench.periodRequired",
                                "Enter a valid value"
                              ),
                          }}
                        />
                      ))}
                      <Button
                        aria-label={t(
                          "workbench.removePeriod",
                          "Remove period {{number}}",
                          { number: index + 1 }
                        )}
                        className="min-h-11 min-w-11 self-start text-destructive max-md:mt-[1.125rem] max-md:justify-self-end md:mt-4 md:min-h-9 md:min-w-9"
                        onClick={() => remove(index)}
                        size="icon"
                        type="button"
                        variant="ghost"
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </fieldset>
                  ))}
                </div>
              ) : (
                <p className="p-8 text-center text-muted-foreground text-sm">
                  {t(
                    "workbench.noPeriods",
                    "No scheduled periods. The multiplier is 1× all day."
                  )}
                </p>
              )}
            </form>
          </Form>
        </ReadBoundary>
      </div>
      {safety.dialogs}
    </>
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
