import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Switch } from "@workspace/ui/components/switch";
import { Textarea } from "@workspace/ui/components/textarea";
import { JSONEditor } from "@workspace/ui/composed/editor/json";
import { EnhancedInput } from "@workspace/ui/composed/enhanced-input";
import { Icon } from "@workspace/ui/composed/icon";
import { UploadImage } from "@workspace/ui/composed/upload-image";
import {
  getSystemSiteConfig as getSiteConfig,
  putSystemSiteConfig as updateSiteConfig,
} from "@workspace/ui/services/admin/admin";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";
import { useFormSafety } from "@/components/form-safety";
import {
  ReadBoundary,
  readReady,
  requireReadData,
} from "@/components/read-boundary";
import { SettingsSection } from "@/components/settings-section";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/settings-workspace";

const siteSchema = z.object({
  site_logo: z.string().optional(),
  site_name: z.string().min(1),
  site_desc: z.string().optional(),
  keywords: z.string().optional(),
  custom_html: z.string().optional(),
  host: z.string().optional(),
  payment_return_any_origin: z.boolean().optional(),
  custom_data: z.any().optional(),
});

type SiteFormData = z.infer<typeof siteSchema>;

export default function SiteConfig() {
  const { t } = useTranslation("system");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const readQuery = useQuery({
    queryKey: ["getSiteConfig"],
    queryFn: async () => {
      const { data } = await getSiteConfig();
      return requireReadData(data.data);
    },
    enabled: open,
  });

  const { data, refetch } = readQuery;
  const form = useForm<SiteFormData>({
    resolver: zodResolver(siteSchema),
    defaultValues: {
      site_logo: "",
      site_name: "",
      site_desc: "",
      keywords: "",
      custom_html: "",
      host: "",
      custom_data: {},
    },
  });
  const safety = useFormSafety({ form, open, onOpenChange: setOpen });

  useEffect(() => {
    if (data && !safety.dirty && !safety.busy) {
      form.reset(data);
    }
  }, [data, form]);

  async function onSubmit(values: SiteFormData) {
    if (!readReady(readQuery)) return;
    setLoading(true);
    try {
      await updateSiteConfig(values as API.SiteConfig);
      toast.success(t("common.saveSuccess", "Save Successful"));
      refetch();
      form.reset(form.getValues());
      setOpen(false);
    } catch (_error) {
      toast.error(t("common.saveFailed", "Save Failed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Sheet onOpenChange={safety.requestOpenChange} open={open}>
      <SheetTrigger asChild>
        <button
          className="flex w-full items-center justify-between text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
          type="button"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
              <Icon className="h-5 w-5 text-primary" icon="mdi:web" />
            </div>
            <div className="flex-1">
              <p className="font-medium">
                {t("site.title", "Site Configuration")}
              </p>
              <p className="text-muted-foreground text-sm">
                {t(
                  "site.description",
                  "Configure basic site information, logo, domain and other settings"
                )}
              </p>
            </div>
          </div>
          <Icon className="size-6" icon="mdi:chevron-right" />
        </button>
      </SheetTrigger>
      <SheetContent size="xl">
        <SheetHeader>
          <SheetTitle>{t("site.title", "Site Configuration")}</SheetTitle>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1 px-6">
          <ReadBoundary configuration query={readQuery}>
            <Form {...form}>
              <form
                className="space-y-5 pt-4"
                id="site-form"
                onSubmit={safety.handleSubmit(onSubmit)}
              >
                {safety.summary}
                <SettingsSection
                  description={t(
                    "site.identityDescription",
                    "Brand identity and metadata shown across the user-facing site."
                  )}
                  title={t("site.identity", "Site identity")}
                >
                  <FormField
                    control={form.control}
                    name="site_logo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("site.logo", "Site Logo")}</FormLabel>
                        <FormControl>
                          <EnhancedInput
                            onValueChange={field.onChange}
                            placeholder={t(
                              "site.logoPlaceholder",
                              "Enter the URL of the logo, without ending with '/'"
                            )}
                            suffix={
                              <UploadImage
                                className="h-9 rounded-none border-none bg-muted px-2"
                                onChange={(value) => {
                                  field.onChange(value);
                                }}
                              />
                            }
                            value={field.value}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.logoDescription",
                            "Used for displaying the logo in designated locations"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="site_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("site.siteName", "Site Name")}</FormLabel>
                        <FormControl>
                          <EnhancedInput
                            onValueChange={field.onChange}
                            placeholder={t(
                              "site.siteNamePlaceholder",
                              "Enter site name"
                            )}
                            value={field.value}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.siteNameDescription",
                            "Used for displaying the site name in designated locations"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="site_desc"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {t("site.siteDesc", "Site Description")}
                        </FormLabel>
                        <FormControl>
                          <EnhancedInput
                            onValueChange={field.onChange}
                            placeholder={t(
                              "site.siteDescPlaceholder",
                              "Enter site description"
                            )}
                            value={field.value}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.siteDescDescription",
                            "Used for displaying the site description in designated locations"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="keywords"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("site.keywords", "Keywords")}</FormLabel>
                        <FormControl>
                          <EnhancedInput
                            onValueChange={field.onChange}
                            placeholder={t(
                              "site.keywordsPlaceholder",
                              "keyword1, keyword2, keyword3"
                            )}
                            value={field.value}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.keywordsDescription",
                            "Used for SEO purposes"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </SettingsSection>

                <SettingsSection
                  description={t(
                    "site.runtimeDescription",
                    "Domains and optional markup used when rendering the site."
                  )}
                  title={t("site.runtime", "Runtime configuration")}
                >
                  <FormField
                    control={form.control}
                    name="custom_html"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {t("site.customHtml", "Custom HTML")}
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            className="h-32"
                            placeholder={t(
                              "site.customHtmlDescription",
                              "Custom HTML code to be injected into the bottom of the site's body tag"
                            )}
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.customHtmlDescription",
                            "Custom HTML code to be injected into the bottom of the site's body tag"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="host"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {t("site.siteDomain", "Site Domain")}
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            className="h-32"
                            placeholder={`${t("site.siteDomainPlaceholder", "Please enter the domain address. For multiple domains, please enter one per line.")}\nexample.com\nwww.example.com`}
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.siteDomainDescription",
                            "Domain address of the current website, e.g., used in emails"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {typeof data?.payment_return_any_origin === "boolean" && (
                    <FormField
                      control={form.control}
                      name="payment_return_any_origin"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t(
                              "site.paymentReturnAnyOrigin",
                              "Allow Any Payment Return Origin"
                            )}
                          </FormLabel>
                          <FormControl>
                            <Switch
                              checked={field.value ?? false}
                              onCheckedChange={field.onChange}
                            />
                          </FormControl>
                          <FormDescription>
                            {t(
                              "site.paymentReturnAnyOriginDescription",
                              "By default, the return URL of EPay and GMPay payments must use a site domain. When enabled, any http(s) origin is accepted; other safety checks on the return URL still apply. Enable only if users open the site through domains not listed here."
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </SettingsSection>

                <SettingsSection
                  columns={1}
                  description={t(
                    "site.customDataDescription",
                    "Custom data for website customization"
                  )}
                  title={t("site.customData", "Custom Data")}
                >
                  <FormField
                    control={form.control}
                    name="custom_data"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {t("site.customData", "Custom Data")}
                        </FormLabel>
                        <FormControl>
                          <JSONEditor
                            onBlur={(value) => field.onChange(value)}
                            schema={{
                              type: "object",
                              additionalProperties: true,
                              properties: {
                                website: { type: "string", title: "Website" },
                                contacts: {
                                  type: "object",
                                  title: "Contacts",
                                  additionalProperties: true,
                                  properties: {
                                    email: { type: "string", title: "Email" },
                                    telephone: {
                                      type: "string",
                                      title: "Telephone",
                                    },
                                    address: {
                                      type: "string",
                                      title: "Address",
                                    },
                                  },
                                },
                                community: {
                                  type: "object",
                                  title: "Community",
                                  additionalProperties: true,
                                  properties: {
                                    telegram: {
                                      type: "string",
                                      title: "Telegram",
                                    },
                                    twitter: {
                                      type: "string",
                                      title: "Twitter",
                                    },
                                    discord: {
                                      type: "string",
                                      title: "Discord",
                                    },
                                    instagram: {
                                      type: "string",
                                      title: "Instagram",
                                    },
                                    linkedin: {
                                      type: "string",
                                      title: "Linkedin",
                                    },
                                    facebook: {
                                      type: "string",
                                      title: "Facebook",
                                    },
                                    github: { type: "string", title: "Github" },
                                  },
                                },
                              },
                            }}
                            value={field.value}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            "site.customDataDescription",
                            "Custom data for website customization"
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </SettingsSection>
              </form>
            </Form>
          </ReadBoundary>
        </ScrollArea>
        <SheetFooter className="flex-row justify-end gap-2 pt-3">
          <Button
            disabled={loading}
            onClick={() => safety.requestOpenChange(false)}
            variant="outline"
          >
            {t("common.cancel", "Cancel")}
          </Button>
          <Button
            disabled={loading || !readReady(readQuery)}
            form="site-form"
            loading={loading || safety.submitting}
            loadingLabel={t("components:actions.processing")}
            type="submit"
          >
            {t("common.save", "Save Settings")}
          </Button>
        </SheetFooter>
      </SheetContent>
      {safety.dialogs}
    </Sheet>
  );
}
