"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@workspace/ui/components/badge";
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
import { Input } from "@workspace/ui/components/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import { GoTemplateEditor } from "@workspace/ui/composed/editor/index";
import { EnhancedInput } from "@workspace/ui/composed/enhanced-input";
import { Icon } from "@workspace/ui/composed/icon";
import {
  ProTable,
  type ProTableActions,
} from "@workspace/ui/composed/pro-table/index";
import { UploadImage } from "@workspace/ui/composed/upload-image";
import {
  postApplication as createSubscribeApplication,
  deleteApplicationSubscribeApplication as deleteSubscribeApplication,
  getApplicationSubscribeApplicationList as getSubscribeApplicationList,
  putApplicationSubscribeApplication as updateSubscribeApplication,
} from "@workspace/ui/services/admin/admin";
import { type ReactNode, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";
import { AsyncSwitch } from "@/components/async-switch";
import { useFormSafety } from "@/components/form-safety";
import {
  WorkspaceDialog,
  WorkspaceDialogBody,
  WorkspaceDialogContent,
  WorkspaceDialogFooter,
  WorkspaceDialogHeader,
  WorkspaceDialogTitle,
} from "@/components/workspace-dialog";
import {
  NetworkViewBar,
  NetworkWorkspace,
} from "@/sections/network/network-workbench-tabs";
import { subscribeSchema } from "./schema";
import { TemplatePreview } from "./template-preview";

const createClientFormSchema = (t: any) =>
  z.object({
    name: z
      .string()
      .min(1, t("form.validation.nameRequired", "Client name is required")),
    description: z.string().optional(),
    icon: z.string().optional(),
    user_agent: z
      .string()
      .min(
        1,
        `User-Agent ${t("form.validation.userAgentRequiredSuffix", "is required")}`
      ),
    scheme: z.string().optional(),
    template: z.string(),
    output_format: z.string(),
    download_link: z.object({
      windows: z.string().optional(),
      mac: z.string().optional(),
      linux: z.string().optional(),
      ios: z.string().optional(),
      android: z.string().optional(),
      harmony: z.string().optional(),
    }),
  });

type ClientFormData = z.infer<ReturnType<typeof createClientFormSchema>>;

const outputFormats = [
  ["base64", "Base64"],
  ["yaml", "YAML"],
  ["json", "JSON"],
  ["conf", "CONF"],
  ["plain", "Plain Text"],
] as const;

export function ProtocolForm({ configuration }: { configuration: ReactNode }) {
  const { t } = useTranslation("subscribe");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingClient, setEditingClient] =
    useState<API.SubscribeApplication | null>(null);
  const tableRef = useRef<ProTableActions>(null);

  const clientFormSchema = createClientFormSchema(t);

  const form = useForm<ClientFormData>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: "",
      description: "",
      icon: "",
      user_agent: "",
      scheme: "",
      template: "",
      output_format: "",
      download_link: {
        windows: "",
        mac: "",
        linux: "",
        ios: "",
        android: "",
        harmony: "",
      },
    },
  });
  const safety = useFormSafety({
    form,
    open,
    onOpenChange: setOpen,
    review: true,
  });

  const request = async (
    pagination: { page: number; size: number },
    _filter: Record<string, unknown>,
    { signal }: { signal: AbortSignal }
  ) => {
    const { data } = await getSubscribeApplicationList(
      {
        page: pagination.page,
        size: pagination.size,
      },
      { signal }
    );

    return {
      list: data.data?.list || [],
      total: data.data?.total || 0,
    };
  };

  function renderDefault(client: API.SubscribeApplication, compact = false) {
    return (
      <AsyncSwitch
        checked={client.is_default}
        compact={compact}
        field="is_default"
        id={client.id}
        label={t("table.columns.default", "Default")}
        onSync={async () => {
          await tableRef.current?.refresh({
            reason: "edit",
            rowIds: [client.id],
          });
        }}
        onWrite={(checked) =>
          updateSubscribeApplication({ ...client, is_default: checked })
        }
        resource="subscribe-application"
      />
    );
  }

  function renderName(client: API.SubscribeApplication) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        {client.icon && (
          <img
            alt=""
            className="size-6 shrink-0 rounded object-contain"
            height={24}
            src={client.icon}
            width={24}
          />
        )}
        <span className="wrap-anywhere font-medium">{client.name}</span>
      </div>
    );
  }

  function renderFormat(client: API.SubscribeApplication) {
    return (
      <Badge className="text-xs" variant="secondary">
        {t(`outputFormats.${client.output_format}`, client.output_format) ||
          client.output_format}
      </Badge>
    );
  }

  function renderPlatforms(client: API.SubscribeApplication) {
    return Object.entries(client.download_link || {})
      .filter(([, url]) => Boolean(url))
      .map(([platform]) => (
        <Badge className="text-xs" key={platform} variant="outline">
          {t(`platforms.${platform}`, platform)}
        </Badge>
      ));
  }

  const columns: ColumnDef<API.SubscribeApplication, any>[] = [
    {
      accessorKey: "is_default",
      header: t("table.columns.default", "Default"),
      cell: ({ row }) => renderDefault(row.original),
    },
    {
      accessorKey: "name",
      header: t("table.columns.name", "Client Name"),
      cell: ({ row }) => renderName(row.original),
    },
    {
      accessorKey: "user_agent",
      header: "User-Agent",
      cell: ({ row }) => (
        <div className="max-w-[150px] truncate font-mono text-muted-foreground text-sm">
          {row.original.user_agent}
        </div>
      ),
    },
    {
      accessorKey: "output_format",
      header: t("table.columns.outputFormat", "Output Format"),
      cell: ({ row }) => renderFormat(row.original),
    },
    {
      accessorKey: "download_link",
      header: t("table.columns.supportedPlatforms", "Supported Platforms"),
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {renderPlatforms(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "description",
      header: t("table.columns.description", "Description"),
      cell: ({ row }) => (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger>
              <div className="max-w-[200px] truncate text-muted-foreground text-sm">
                {row.original.description}
              </div>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              <p>{row.original.description}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ),
    },
  ];

  const handleAdd = () => {
    setEditingClient(null);
    form.reset({
      name: "",
      description: "",
      icon: "",
      user_agent: "",
      scheme: "",
      template: "",
      output_format: "",
      download_link: {
        windows: "",
        mac: "",
        linux: "",
        ios: "",
        android: "",
        harmony: "",
      },
    });
    setOpen(true);
  };

  const handleEdit = (client: API.SubscribeApplication) => {
    setEditingClient(client);
    form.reset({
      ...client,
      download_link: client.download_link || {
        windows: "",
        mac: "",
        linux: "",
        ios: "",
        android: "",
        harmony: "",
      },
    });
    setOpen(true);
  };

  const handleDelete = async (client: API.SubscribeApplication) => {
    setLoading(true);
    try {
      await deleteSubscribeApplication({ id: client.id });
      tableRef.current?.refresh({ reason: "delete", rowIds: [client.id] });
      toast.success(t("actions.deleteSuccess", "Deleted successfully"));
    } catch (error) {
      console.error("Failed to delete client:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const handleBatchDelete = async (clients: API.SubscribeApplication[]) => {
    setLoading(true);
    try {
      await Promise.all(
        clients.map((client) => deleteSubscribeApplication({ id: client.id }))
      );
      tableRef.current?.refresh({
        reason: "delete",
        rowIds: clients.map((client) => client.id),
      });
      toast.success(
        t(
          "actions.batchDeleteSuccess",
          "Successfully deleted {count} clients",
          { count: clients.length }
        )
      );
    } catch (error) {
      console.error("Failed to batch delete clients:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (data: ClientFormData) => {
    setLoading(true);
    try {
      if (editingClient) {
        await updateSubscribeApplication({
          ...data,
          is_default: editingClient.is_default,
          id: editingClient.id,
        });
        toast.success(t("actions.updateSuccess", "Updated successfully"));
      } else {
        await createSubscribeApplication({
          ...data,
          is_default: false,
        });
        toast.success(t("actions.createSuccess", "Created successfully"));
      }
      await safety.completeSave();
      tableRef.current?.refresh({
        reason: editingClient ? "edit" : "create",
        rowIds: editingClient ? [editingClient.id] : undefined,
      });
    } catch (error) {
      console.error("Failed to save client:", error);
      toast.error(t("actions.saveFailed", "Save failed"));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  return (
    <NetworkWorkspace>
      <NetworkViewBar
        actions={
          <>
            {configuration}
            <button className="v2-cta" onClick={handleAdd} type="button">
              {t("form.addTitle", "Add Client")}
            </button>
          </>
        }
      />
      <div className="network-workspace__body v2-scroll">
        <ProTable<API.SubscribeApplication, Record<string, unknown>>
          action={tableRef}
          actions={{
            visibleCount: 2,
            render: (row: API.SubscribeApplication) => [
              <Button
                key="edit"
                onClick={() =>
                  handleEdit(row as unknown as API.SubscribeApplication)
                }
              >
                {t("actions.edit", "Edit")}
              </Button>,
              <TemplatePreview
                applicationId={row.id}
                key="preview"
                output_format={row.output_format}
              />,
              <ConfirmButton
                cancelText={t("actions.cancel", "Cancel")}
                confirmText={t("actions.confirm", "Confirm")}
                description={t(
                  "actions.deleteWarning",
                  "This operation cannot be undone. Are you sure you want to delete this client?"
                )}
                key="delete"
                onConfirm={() =>
                  handleDelete(row as unknown as API.SubscribeApplication)
                }
                title={t("actions.confirmDelete", "Confirm Delete")}
                trigger={
                  <Button disabled={loading} variant="destructive">
                    {t("actions.delete", "Delete")}
                  </Button>
                }
              />,
            ],
            batchRender: (rows: API.SubscribeApplication[]) => [
              <ConfirmButton
                cancelText={t("actions.cancel", "Cancel")}
                confirmText={t("actions.confirm", "Confirm")}
                description={t(
                  "actions.batchDeleteWarning",
                  "Are you sure you want to delete the selected {count} clients?",
                  {
                    count: rows.length,
                  }
                )}
                key="batchDelete"
                onConfirm={() =>
                  handleBatchDelete(
                    rows as unknown as API.SubscribeApplication[]
                  )
                }
                title={t("actions.confirmDelete", "Confirm Delete")}
                trigger={
                  <Button variant="destructive">
                    {t("actions.batchDelete", "Batch Delete")}
                  </Button>
                }
              />,
            ],
          }}
          columns={columns}
          header={{
            showTitle: true,
            title: <h2>{t("protocol.title", "Client Management")}</h2>,
            toolbar: (
              <a
                className="v2-btn-outline"
                href="https://github.com/perfect-panel/subscription-template"
                rel="noreferrer noopener"
                target="_blank"
              >
                <Icon className="h-4 w-4" icon="mdi:github" />
                <span>{t("protocol.templateRepo", "Template repository")}</span>
                <Icon
                  className="h-4 w-4 text-muted-foreground"
                  icon="mdi:open-in-new"
                />
              </a>
            ),
          }}
          mobile={{
            getAriaLabel: (client) => client.name,
            render: (client) => (
              <div className="grid min-w-0 gap-2">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0">{renderName(client)}</h2>
                  <div className="flex shrink-0 items-center gap-2 text-muted-foreground text-xs">
                    {t("table.columns.default", "Default")}
                    {renderDefault(client, true)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {renderFormat(client)}
                  {renderPlatforms(client)}
                </div>
                {client.user_agent && (
                  <p className="wrap-anywhere font-mono text-muted-foreground text-xs">
                    {client.user_agent}
                  </p>
                )}
                {client.description && (
                  <p className="wrap-anywhere text-muted-foreground text-sm">
                    {client.description}
                  </p>
                )}
              </div>
            ),
          }}
          request={request}
          variant="linear"
        />
      </div>

      <WorkspaceDialog onOpenChange={safety.requestOpenChange} open={open}>
        <WorkspaceDialogContent size="xl">
          <WorkspaceDialogHeader>
            <WorkspaceDialogTitle>
              {editingClient
                ? t("form.editTitle", "Edit Client")
                : t("form.addTitle", "Add Client")}
            </WorkspaceDialogTitle>
          </WorkspaceDialogHeader>
          <WorkspaceDialogBody>
            <Form {...form}>
              <form className="space-y-6 py-4">
                {safety.summary}
                <Tabs className="w-full" defaultValue="basic">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="basic">
                      {t("form.tabs.basic", "Basic Info")}
                    </TabsTrigger>
                    <TabsTrigger value="template">
                      {t("form.tabs.template", "Templates")}
                    </TabsTrigger>
                    <TabsTrigger value="download">
                      {t("form.tabs.download", "Downloads")}
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent className="space-y-4" value="basic">
                    <FormField
                      control={form.control}
                      name="icon"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("form.fields.icon", "Icon")}</FormLabel>
                          <FormControl>
                            <EnhancedInput
                              onValueChange={(value) => {
                                form.setValue(field.name, value as string);
                              }}
                              placeholder="https://example.com/icon.png"
                              suffix={
                                <UploadImage
                                  className="h-9 rounded-none border-none bg-muted px-2"
                                  onChange={(value) => {
                                    form.setValue(field.name, value as string);
                                  }}
                                />
                              }
                              type="text"
                              value={field.value}
                            />
                          </FormControl>
                          <FormDescription>
                            {t(
                              "form.descriptions.icon",
                              "Icon URL or base64 encoding"
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("form.fields.name", "Name")}</FormLabel>
                          <FormControl>
                            <Input placeholder="Clash for Windows" {...field} />
                          </FormControl>
                          <FormDescription>
                            {t("form.descriptions.name", "Client display name")}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="user_agent"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t("form.fields.userAgent", "User agent")}
                          </FormLabel>
                          <FormControl>
                            <Input placeholder="Clash" {...field} />
                          </FormControl>
                          <FormDescription>
                            {t(
                              "form.descriptions.userAgentPrefix",
                              "Client identifier for distinguishing different clients"
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t("form.fields.description", "Description")}
                          </FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder={t(
                                "form.descriptions.description",
                                "Detailed client description"
                              )}
                              {...field}
                            />
                          </FormControl>
                          <FormDescription>
                            {t(
                              "form.descriptions.description",
                              "Detailed client description"
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TabsContent>

                  <TabsContent className="space-y-4" value="template">
                    <FormField
                      control={form.control}
                      name="output_format"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t("form.fields.outputFormat", "Output Format")}
                          </FormLabel>
                          <FormControl>
                            <select
                              {...field}
                              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11 max-md:text-base"
                            >
                              <option value="">
                                {t("components:table.choose", "Choose...")}
                              </option>
                              {field.value &&
                                !outputFormats.some(
                                  ([format]) => format === field.value
                                ) && (
                                  <option value={field.value}>
                                    {field.value}
                                  </option>
                                )}
                              {outputFormats.map(([format, label]) => (
                                <option key={format} value={format}>
                                  {t(`outputFormats.${format}`, label)}
                                </option>
                              ))}
                            </select>
                          </FormControl>
                          <FormDescription>
                            {t(
                              "form.descriptions.outputFormat",
                              "Subscription configuration file format"
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="scheme"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-2">
                            {t("form.fields.scheme", "URL Scheme")}
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                >
                                  <Icon
                                    className="h-4 w-4 text-muted-foreground"
                                    icon="mdi:help-circle-outline"
                                  />
                                </TooltipTrigger>
                                <TooltipContent
                                  className="max-w-md bg-secondary text-secondary-foreground"
                                  side="right"
                                >
                                  <div className="space-y-2 text-sm">
                                    <div className="font-medium">
                                      {t(
                                        "form.descriptions.scheme.title",
                                        "URL Scheme template"
                                      )}
                                    </div>

                                    <div>
                                      <div className="font-medium">
                                        {t(
                                          "form.descriptions.scheme.variables",
                                          "Supports variables:"
                                        )}
                                      </div>
                                      <ul className="ml-2 list-disc space-y-1 text-xs">
                                        <li>
                                          <code className="rounded px-1">
                                            {"${url}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.scheme.urlVariable",
                                            "subscription URL"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            {"${name}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.scheme.nameVariable",
                                            "site name"
                                          )}
                                        </li>
                                      </ul>
                                    </div>

                                    <div>
                                      <div className="font-medium">
                                        {t(
                                          "form.descriptions.scheme.functions",
                                          "Supports functions:"
                                        )}
                                      </div>
                                      <ul className="ml-2 list-disc space-y-1 text-xs">
                                        <li>
                                          <code className="rounded px-1">
                                            {"${encodeURIComponent(...)}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.scheme.urlEncoding",
                                            "URL encoding"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            {"${window.btoa(...)}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.scheme.base64Encoding",
                                            "Base64 encoding"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            {"${JSON.stringify(...)}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.scheme.jsonStringify",
                                            "JSON object to string"
                                          )}
                                        </li>
                                      </ul>
                                    </div>
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="clash://install-config?url=${url}&name=${name}"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="template"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-2">
                            {t(
                              "form.fields.template",
                              "Subscription File Template"
                            )}
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                >
                                  <Icon
                                    className="h-4 w-4 text-muted-foreground"
                                    icon="mdi:help-circle-outline"
                                  />
                                </TooltipTrigger>
                                <TooltipContent
                                  className="max-w-md bg-secondary text-secondary-foreground"
                                  side="right"
                                >
                                  <div className="space-y-2 text-sm">
                                    <div className="font-medium">
                                      {t(
                                        "form.descriptions.template.title",
                                        "Go Template Syntax"
                                      )}
                                    </div>

                                    <div>
                                      <div className="font-medium">
                                        {t(
                                          "form.descriptions.template.variables",
                                          "Available variables:"
                                        )}
                                      </div>
                                      <ul className="ml-2 list-disc space-y-1 text-xs">
                                        <li>
                                          <code className="rounded px-1">
                                            .SiteName
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.siteName",
                                            "site name"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            .SubscribeName
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.subscribeName",
                                            "subscription name"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            .Proxies
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.nodes",
                                            "proxy nodes list"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            .UserInfo
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.userInfo",
                                            "user info (traffic, expiry, etc.)"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            {"{{ .UserInfo.NowhereKey }}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.nowhereKey",
                                            "NW3 shared key; other protocols continue to use .UserInfo.Password"
                                          )}
                                        </li>
                                      </ul>
                                    </div>

                                    <div>
                                      <div className="font-medium">
                                        {t(
                                          "form.descriptions.template.functions",
                                          "Template functions:"
                                        )}
                                      </div>
                                      <ul className="ml-2 list-disc space-y-1 text-xs">
                                        <li>
                                          <code className="rounded px-1">
                                            {"{{range .Proxies}}...{{end}}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.range",
                                            "iterate arrays"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            {"{{if .condition}}...{{end}}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.if",
                                            "conditional statements"
                                          )}
                                        </li>
                                        <li>
                                          <code className="rounded px-1">
                                            {"{{sprig_func}}"}
                                          </code>{" "}
                                          -{" "}
                                          {t(
                                            "form.descriptions.template.sprig",
                                            "Sprig function library (string processing, dates, etc.)"
                                          )}
                                        </li>
                                      </ul>
                                    </div>
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </FormLabel>
                          <FormControl>
                            <GoTemplateEditor
                              enableSprig
                              onChange={(value: string | undefined) =>
                                field.onChange(value || "")
                              }
                              schema={subscribeSchema}
                              showLineNumbers
                              value={field.value || ""}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TabsContent>

                  <TabsContent className="space-y-4" value="download">
                    <div className="space-y-4">
                      <div className="grid gap-3">
                        {[
                          "windows",
                          "mac",
                          "linux",
                          "ios",
                          "android",
                          "harmony",
                        ].map((key) => (
                          <FormField
                            control={form.control}
                            key={key}
                            name={
                              `download_link.${key}` as `download_link.${keyof ClientFormData["download_link"]}`
                            }
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>
                                  {t(`platforms.${key}`, key)}
                                </FormLabel>
                                <FormControl>
                                  <Input {...field} />
                                </FormControl>
                                <FormDescription>
                                  {t(`platforms.${key}`, key)}{" "}
                                  {t(
                                    "form.descriptions.downloadLink",
                                    "platform download URL"
                                  )}
                                </FormDescription>
                              </FormItem>
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </form>
            </Form>
          </WorkspaceDialogBody>
          <WorkspaceDialogFooter className="flex-row justify-end gap-2">
            <Button
              onClick={() => safety.requestOpenChange(false)}
              variant="outline"
            >
              {t("actions.cancel", "Cancel")}
            </Button>
            <Button
              disabled={loading}
              loading={loading || safety.submitting}
              loadingLabel={t("components:actions.processing")}
              onClick={safety.handleSubmit(onSubmit)}
            >
              {editingClient
                ? t("actions.update", "Update")
                : t("actions.add", "Add")}
            </Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialogContent>
        {safety.dialogs}
      </WorkspaceDialog>
    </NetworkWorkspace>
  );
}
