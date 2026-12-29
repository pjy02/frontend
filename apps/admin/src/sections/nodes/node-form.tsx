"use client";

import { zodResolver } from "@hookform/resolvers/zod";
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
import TagInput from "@workspace/ui/composed/tag-input";
import type { TFunction } from "i18next";
import { useEffect, useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";
import { useFormSafety } from "@/components/form-safety";
import {
  WorkspaceDialog,
  WorkspaceDialogBody,
  WorkspaceDialogContent,
  WorkspaceDialogDescription,
  WorkspaceDialogFooter,
  WorkspaceDialogHeader,
  WorkspaceDialogTitle,
  WorkspaceDialogTrigger,
} from "@/components/workspace-dialog";
import { useNode } from "@/stores/node";
import { refreshServerInventory, useServer } from "@/stores/server";
import { canonicalListenerType } from "@/utils/listeners";
import { nodeAddressKind } from "@/utils/node-address";
import type { ProtocolType } from "../servers/form-schema/types";
import { NodeOptionPicker } from "./node-option-picker";

export type ProtocolName = ProtocolType | "hysteria" | "http" | "socks";

const buildSchema = (t: TFunction) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t("errors.nameRequired", "Please enter a name")),
    server_id: z
      .number({ message: t("errors.serverRequired", "Please select a server") })
      .int()
      .gt(0, t("errors.serverRequired", "Please select a server"))
      .optional()
      .refine(
        (value) => value !== undefined,
        t("errors.serverRequired", "Please select a server")
      ),
    listener_id: z.string().optional(),
    protocol: z
      .string()
      .min(1, t("errors.protocolRequired", "Please select a protocol")),
    address: z
      .string()
      .trim()
      .min(1, t("errors.serverAddrRequired", "Please enter an entry address"))
      .refine(
        (value) => !value || Boolean(nodeAddressKind(value)),
        t(
          "invalid_entry_address",
          "Enter an IPv4 address, IPv6 address or hostname. Use the separate Port field for the port."
        )
      ),
    port: z
      .number({
        message: t("errors.portRange", "Port must be between 1 and 65535"),
      })
      .int()
      .min(1, t("errors.portRange", "Port must be between 1 and 65535"))
      .max(65_535, t("errors.portRange", "Port must be between 1 and 65535")),
    tags: z.array(z.string()),
  });

export type NodeFormValues = z.infer<ReturnType<typeof buildSchema>>;

function normalizeValues(v?: Partial<NodeFormValues>): Partial<NodeFormValues> {
  if (!v) return {};
  return { ...v, tags: Array.isArray(v.tags) ? v.tags : [] };
}

export default function NodeForm(props: {
  trigger: string;
  triggerClassName?: string;
  title: string;
  loading?: boolean;
  initialValues?: Partial<NodeFormValues>;
  onSubmit: (values: NodeFormValues) => Promise<boolean> | boolean;
}) {
  const { trigger, triggerClassName, title, loading, initialValues, onSubmit } =
    props;
  const { t } = useTranslation("nodes");
  const Scheme = useMemo(() => buildSchema(t), [t]);
  const [open, setOpen] = useState(false);
  const formId = useId();

  const [autoFilledFields, setAutoFilledFields] = useState<Set<string>>(
    new Set()
  );

  const addAutoFilledField = (fieldName: string) => {
    setAutoFilledFields((prev) => new Set(prev).add(fieldName));
  };

  const removeAutoFilledField = (fieldName: string) => {
    setAutoFilledFields((prev) => {
      const newSet = new Set(prev);
      newSet.delete(fieldName);
      return newSet;
    });
  };

  const form = useForm<NodeFormValues, any, NodeFormValues>({
    resolver: zodResolver(Scheme),
    defaultValues: {
      name: "",
      server_id: undefined,
      protocol: "",
      address: "",
      port: 0,
      tags: [],
      ...normalizeValues(initialValues),
    },
  });
  const safety = useFormSafety({
    form,
    open,
    onOpenChange: setOpen,
    review: true,
  });

  const serverId = form.watch("server_id");

  const {
    servers,
    fetchServers,
    getAvailableProtocols,
    loading: loadingServers,
    loadFailed,
  } = useServer();
  const { tags } = useNode();

  const existingTags: string[] = tags || [];

  const listenerId = form.watch("listener_id");
  const availableProtocols = getAvailableProtocols(serverId, listenerId);

  useEffect(() => {
    if (initialValues && !safety.dirty && !safety.busy) {
      form.reset({
        name: "",
        server_id: undefined,
        protocol: "",
        address: "",
        port: 0,
        tags: [],
        ...normalizeValues(initialValues),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialValues]);

  function handleServerChange(nextId?: number | null) {
    const id = nextId ?? undefined;
    form.setValue("server_id", id);
    form.setValue("listener_id", undefined);
    form.setValue("protocol", "");

    if (!id) {
      setAutoFilledFields(new Set());
      return;
    }

    const selectedServer = servers.find((s) => s.id === id);
    if (!selectedServer) return;
    form.clearErrors("server_id");

    const currentValues = form.getValues();
    const fieldsToFill: string[] = [];

    if (!currentValues.name || autoFilledFields.has("name")) {
      form.setValue("name", selectedServer.name as string, {
        shouldDirty: false,
      });
      fieldsToFill.push("name");
    }

    if (!currentValues.address || autoFilledFields.has("address")) {
      form.setValue("address", selectedServer.address as string, {
        shouldDirty: false,
      });
      fieldsToFill.push("address");
    }

    const protocols = getAvailableProtocols(id);
    const requireSelection =
      selectedServer.listener_mode && protocols.length > 1;
    const firstProtocol = requireSelection ? undefined : protocols[0];
    if (!firstProtocol && autoFilledFields.has("port"))
      form.setValue("port", 0);

    if (
      firstProtocol &&
      (!currentValues.protocol || autoFilledFields.has("protocol"))
    ) {
      form.setValue("listener_id", firstProtocol.listener_id);
      form.setValue("protocol", firstProtocol.protocol, { shouldDirty: false });
      form.clearErrors("protocol");
      fieldsToFill.push("protocol");

      if (
        !currentValues.port ||
        currentValues.port === 0 ||
        autoFilledFields.has("port")
      ) {
        const port = firstProtocol.port || 0;
        form.setValue("port", port, { shouldDirty: false });
        fieldsToFill.push("port");
      }
    }

    setAutoFilledFields(new Set(fieldsToFill));
  }

  function handleProtocolChange(nextProto?: string | null) {
    const selected = availableProtocols.find(
      (p) => (p.listener_id || p.protocol) === nextProto
    );
    form.setValue("listener_id", selected?.listener_id);
    const protocol = (selected?.protocol || "") as ProtocolName | "";
    form.setValue("protocol", protocol);

    if (!(protocol && serverId)) {
      removeAutoFilledField("protocol");
      return;
    }
    form.clearErrors("protocol");

    const currentValues = form.getValues();
    const isPortAutoFilled = autoFilledFields.has("port");

    removeAutoFilledField("protocol");

    if (!currentValues.port || currentValues.port === 0 || isPortAutoFilled) {
      const protocolData = selected;

      if (protocolData) {
        const port = protocolData.port || 0;
        form.setValue("port", port, { shouldDirty: false });
        addAutoFilledField("port");
      }
    }
  }

  async function handleSubmit(values: NodeFormValues) {
    const selectedServer = servers.find((s) => s.id === values.server_id);
    if (values.listener_id || selectedServer?.listener_mode) {
      const bound =
        initialValues?.server_id === values.server_id
          ? initialValues?.listener_id
          : undefined;
      const choices = getAvailableProtocols(values.server_id, bound);
      if (
        !(
          values.listener_id &&
          choices.some(
            (p) =>
              p.listener_id === values.listener_id &&
              canonicalListenerType(p.protocol) ===
                canonicalListenerType(values.protocol)
          )
        )
      ) {
        form.setError("protocol", {
          message: t(
            "listener_changed",
            "Select a listener from the current server configuration."
          ),
        });
        return;
      }
    }
    const result = await onSubmit(values);
    if (result) {
      form.reset(form.getValues());
      setOpen(false);
      setAutoFilledFields(new Set());
    }
  }

  return (
    <WorkspaceDialog
      onOpenChange={(next) => {
        if (next) fetchServers();
        return safety.requestOpenChange(next);
      }}
      open={open}
    >
      <WorkspaceDialogTrigger asChild>
        <Button
          className={triggerClassName ?? "min-h-11 sm:min-h-9"}
          onClick={() => {
            form.reset({
              name: "",
              server_id: undefined,
              protocol: "",
              address: "",
              port: 0,
              tags: [],
              ...normalizeValues(initialValues),
            });
            setAutoFilledFields(new Set());
          }}
        >
          {trigger}
        </Button>
      </WorkspaceDialogTrigger>

      <WorkspaceDialogContent size="md">
        <WorkspaceDialogHeader>
          <WorkspaceDialogTitle>{title}</WorkspaceDialogTitle>
          <WorkspaceDialogDescription className="sr-only">
            {t(
              "editor_description",
              "Choose a server and protocol, then set the node's public address and port."
            )}
          </WorkspaceDialogDescription>
        </WorkspaceDialogHeader>
        <WorkspaceDialogBody>
          <Form {...form}>
            <form
              className="grid gap-5"
              id={formId}
              noValidate
              onSubmit={safety.handleSubmit(handleSubmit, (errors) => {
                const key = Object.keys(errors)[0] as keyof typeof errors;
                if (key) toast.error(String(errors[key]?.message));
                return false;
              })}
            >
              {safety.summary}
              <fieldset className="grid min-w-0 gap-4 rounded-xl border p-3 sm:grid-cols-2 sm:p-4">
                <legend className="px-1 font-medium text-sm">
                  {t("editor_connection", "Server and protocol")}
                </legend>
                <FormField
                  control={form.control}
                  name="server_id"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{t("server", "Server")}</FormLabel>
                      <NodeOptionPicker
                        disabled={loadingServers && servers.length === 0}
                        emptyLabel={t(
                          "server_no_matches",
                          "No matching servers."
                        )}
                        onBlur={field.onBlur}
                        onSelect={handleServerChange}
                        options={servers.map((s) => ({
                          value: s.id,
                          label: s.name,
                          detail: s.address,
                        }))}
                        placeholder={
                          loadingServers && servers.length === 0
                            ? t("components:read.loading", "Loading data")
                            : t("select_server", "Select server…")
                        }
                        registerTrigger={field.ref}
                        searchLabel={t(
                          "search_servers",
                          "Search servers by name or address"
                        )}
                        value={field.value}
                      />
                      <FormDescription className="flex flex-wrap items-center gap-2">
                        {loadFailed &&
                          t("components:read.failed", "Unable to load data")}
                        <Button
                          className="min-h-11 px-0 sm:min-h-8"
                          disabled={loadingServers}
                          onClick={refreshServerInventory}
                          size="sm"
                          type="button"
                          variant="link"
                        >
                          {loadFailed
                            ? t("components:read.retry", "Retry")
                            : t("refreshServers", "Refresh servers")}
                        </Button>
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="protocol"
                  render={({ field }) => (
                    <FormItem className="min-w-0 self-start">
                      <FormLabel>{t("protocol", "Protocol")}</FormLabel>
                      <NodeOptionPicker
                        disabled={availableProtocols.length === 0}
                        key={serverId}
                        onBlur={field.onBlur}
                        onSelect={handleProtocolChange}
                        options={availableProtocols.map((p) => ({
                          value: p.listener_id || p.protocol,
                          label: p.label,
                        }))}
                        placeholder={
                          serverId && availableProtocols.length === 0
                            ? t("no_enabled_protocols", "No enabled protocols")
                            : t("select_protocol", "Select protocol…")
                        }
                        registerTrigger={field.ref}
                        value={listenerId || field.value}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </fieldset>
              <fieldset className="grid min-w-0 gap-4 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_8rem] sm:p-4">
                <legend className="px-1 font-medium text-sm">
                  {t("editor_endpoint", "Node endpoint")}
                </legend>
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="min-w-0 sm:col-span-2">
                      <FormLabel>{t("name", "Name")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          className="max-sm:h-11"
                          onChange={(event) => {
                            field.onChange(event);
                            removeAutoFilledField("name");
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>{t("address", "Address")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          autoCapitalize="none"
                          className="max-sm:h-11"
                          onChange={(event) => {
                            field.onChange(event);
                            removeAutoFilledField("address");
                          }}
                          spellCheck={false}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="port"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("port", "Port")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          autoComplete="off"
                          className="max-sm:h-11"
                          inputMode="numeric"
                          max={65_535}
                          min={1}
                          onChange={(event) => {
                            field.onChange(Number(event.currentTarget.value));
                            removeAutoFilledField("port");
                          }}
                          placeholder="1-65535"
                          type="number"
                          value={field.value || ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </fieldset>
              <FormField
                control={form.control}
                name="tags"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>{t("tags", "Tags")}</FormLabel>
                    <FormControl>
                      <TagInput
                        onChange={(v) => form.setValue(field.name, v)}
                        options={existingTags}
                        placeholder={t(
                          "tags_placeholder",
                          "Use Enter or comma (,) to add multiple tags"
                        )}
                        value={field.value || []}
                      />
                    </FormControl>
                    <FormDescription>
                      {t(
                        "tags_description",
                        "Permission grouping tag (incl. plan binding and delivery policies)."
                      )}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </form>
          </Form>
        </WorkspaceDialogBody>

        <WorkspaceDialogFooter className="flex-row justify-end gap-2">
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={loading}
            onClick={() => safety.requestOpenChange(false)}
            type="button"
            variant="outline"
          >
            {t("cancel", "Cancel")}
          </Button>
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={loading}
            form={formId}
            type="submit"
          >
            {t("confirm", "Confirm")}
          </Button>
        </WorkspaceDialogFooter>
      </WorkspaceDialogContent>
      {safety.dialogs}
    </WorkspaceDialog>
  );
}
