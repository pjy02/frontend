import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Combobox } from "@workspace/ui/composed/combobox";
import { DatePicker } from "@workspace/ui/composed/date-picker";
import { EnhancedInput } from "@workspace/ui/composed/enhanced-input";
import { unitConversion } from "@workspace/ui/utils/unit-conversions";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useFormSafety } from "@/components/form-safety";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/settings-workspace";
import { SubscriptionPlansStatus } from "@/components/subscription-plans-status";
import { useSubscribe } from "@/stores/subscribe";

interface Props {
  trigger: ReactNode;
  title: string;
  initialData?: API.UserSubscribe;
  onSubmit: (values: SubscriptionFormValues) => Promise<void>;
}

const formSchema = (requiredPlan: string) =>
  z.object({
    subscribe_id: z
      .number(requiredPlan)
      .int(requiredPlan)
      .positive(requiredPlan),
    traffic: z.number().optional(),
    speed_limit: z.number().optional(),
    device_limit: z.number().optional(),
    expired_at: z.number().optional(),
    upload: z.number().optional(),
    download: z.number().optional(),
    id: z.number().optional(),
  });

type SubscriptionFormValues = z.infer<ReturnType<typeof formSchema>>;

export function SubscriptionForm({
  trigger,
  title,
  initialData,
  onSubmit,
}: Props) {
  const { t } = useTranslation("user");
  const [open, setOpen] = useState(false);
  const defaultValues: SubscriptionFormValues = {
    subscribe_id: initialData?.subscribe_id ?? 0,
    traffic: initialData?.traffic ?? 0,
    upload: initialData?.upload ?? 0,
    download: initialData?.download ?? 0,
    expired_at: initialData?.expire_time ?? 0,
    id: initialData?.id,
  };

  const form = useForm<SubscriptionFormValues>({
    resolver: zodResolver(
      formSchema(
        t("subscriptionRequired", "Please select a subscription plan.")
      )
    ),
    defaultValues,
  });
  const safety = useFormSafety({ form, open, onOpenChange: setOpen });

  const handleSubmit = async (values: SubscriptionFormValues) => {
    await onSubmit(values);
    await safety.completeSave();
  };

  const { subscribes } = useSubscribe();
  const planOptions = subscribes.map(({ id, name }) => ({
    value: id,
    label: name,
  }));
  if (
    initialData?.subscribe?.name &&
    !planOptions.some((option) => option.value === initialData.subscribe_id)
  ) {
    planOptions.unshift({
      value: initialData.subscribe_id,
      label: initialData.subscribe.name,
    });
  }

  return (
    <Sheet onOpenChange={safety.requestOpenChange} open={open}>
      <SheetTrigger asChild>
        <Button
          aria-label={title}
          className={initialData ? "size-8 rounded-full" : undefined}
          onClick={() => {
            form.reset(initialData ? undefined : defaultValues);
            setOpen(true);
          }}
          size={initialData ? "icon" : "default"}
          title={initialData ? title : undefined}
          variant={initialData ? "ghost" : "default"}
        >
          {trigger}
        </Button>
      </SheetTrigger>
      <SheetContent
        className="w-[560px] max-w-full gap-0 md:max-w-[560px]"
        size="md"
      >
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            {t(
              "subscriptionFormDescription",
              "Configure plan limits, current usage and expiration."
            )}
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-6 py-5">
            <Form {...form}>
              <form
                className="space-y-5"
                onSubmit={safety.handleSubmit(handleSubmit)}
              >
                {safety.summary}
                <FormField
                  control={form.control}
                  name="subscribe_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("subscription", "Subscription")}</FormLabel>
                      <FormControl>
                        <Combobox<number, false>
                          clearable={false}
                          onBlur={field.onBlur}
                          onChange={field.onChange}
                          options={planOptions}
                          placeholder={t(
                            "selectSubscription",
                            "Select subscription"
                          )}
                          ref={field.ref}
                          value={field.value}
                        />
                      </FormControl>
                      <FormMessage />
                      <SubscriptionPlansStatus />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="traffic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("trafficLimit", "Traffic Limit")}
                      </FormLabel>
                      <FormControl>
                        <EnhancedInput
                          placeholder={t("unlimited", "Unlimited")}
                          type="number"
                          {...field}
                          formatInput={(value) =>
                            unitConversion("bytesToGb", value)
                          }
                          formatOutput={(value) =>
                            unitConversion("gbToBytes", value)
                          }
                          onValueChange={(value) => {
                            form.setValue(field.name, value as number);
                          }}
                          suffix="GB"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="upload"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("uploadTraffic", "Upload Traffic")}
                      </FormLabel>
                      <FormControl>
                        <EnhancedInput
                          placeholder="0"
                          type="number"
                          {...field}
                          formatInput={(value) =>
                            unitConversion("bytesToGb", value)
                          }
                          formatOutput={(value) =>
                            unitConversion("gbToBytes", value)
                          }
                          onValueChange={(value) => {
                            form.setValue(field.name, value as number);
                          }}
                          suffix="GB"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="download"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("downloadTraffic", "Download Traffic")}
                      </FormLabel>
                      <FormControl>
                        <EnhancedInput
                          placeholder="0"
                          type="number"
                          {...field}
                          formatInput={(value) =>
                            unitConversion("bytesToGb", value)
                          }
                          formatOutput={(value) =>
                            unitConversion("gbToBytes", value)
                          }
                          onValueChange={(value) => {
                            form.setValue(field.name, value as number);
                          }}
                          suffix="GB"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="expired_at"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("expiredAt", "Expired At")}</FormLabel>
                      <FormControl>
                        <DatePicker
                          onChange={(value: number | null | undefined) => {
                            field.onChange(value || 0);
                          }}
                          placeholder={t("permanent", "Permanent")}
                          value={
                            field.value && field.value > 0
                              ? field.value
                              : undefined
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </form>
            </Form>
          </div>
        </ScrollArea>
        <SheetFooter className="flex-row justify-end gap-2 border-t bg-background px-6 py-4">
          <Button
            disabled={safety.busy}
            onClick={() => safety.requestOpenChange(false)}
            variant="outline"
          >
            {t("cancel", "Cancel")}
          </Button>
          <Button
            disabled={safety.busy}
            loading={safety.submitting}
            loadingLabel={t("components:actions.processing")}
            onClick={safety.handleSubmit(handleSubmit)}
          >
            {t("confirm", "Confirm")}
          </Button>
        </SheetFooter>
      </SheetContent>
      {safety.dialogs}
    </Sheet>
  );
}
