"use client";

import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { ConfirmButton } from "@workspace/ui/composed/confirm-button";
import { cn } from "@workspace/ui/lib/utils";
import {
  getTicketDetail,
  getTicketList,
  getUserDetail,
  getUserSubscribe,
  postTicketFollow,
  putTicket as updateTicketStatus,
} from "@workspace/ui/services/admin/admin";
import { formatBytes } from "@workspace/ui/utils/formatting";
import {
  ArrowLeft,
  ExternalLink,
  ImagePlus,
  Inbox,
  RefreshCw,
  Search,
  SendHorizontal,
  Sparkles,
  User,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DateTimeValue, TicketStatusChip } from "@/components/commerce-display";
import { Display } from "@/components/display";
import { useAdminMotion } from "@/components/motion-provider";
import { PageHeader } from "@/components/page-header";
import { StatusChip } from "@/components/status-chip";
import {
  MAX_TICKET_CONTENT_LENGTH,
  ticketReplySchema,
} from "@/utils/admin-form-contracts";
import { useTicketFollow } from "./use-ticket-follow";

type InboxFilter = "all" | "open" | "closed";

function sortTicketsForTriage(tickets: API.Ticket[]): API.Ticket[] {
  const statusPriority = (status: number) => {
    if (status === 1) return 0;
    if (status === 2) return 1;
    return 2;
  };
  const toTime = (value: unknown) => {
    const ts = new Date(value as string | number).getTime();
    return Number.isFinite(ts) ? ts : 0;
  };
  return [...tickets].sort((a, b) => {
    const pa = statusPriority(a.status);
    const pb = statusPriority(b.status);
    if (pa !== pb) return pa - pb;
    return toTime(b.updated_at) - toTime(a.updated_at);
  });
}

export default function Ticket() {
  const { t } = useTranslation(["ticket", "user"]);
  const { reducedMotion } = useAdminMotion();
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<InboxFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [message, setMessage] = useState("");
  const [replyError, setReplyError] = useState<string>();
  const [sendingReply, setSendingReply] = useState(false);

  const listQuery = useQuery({
    queryKey: ["getTicketList", statusFilter, searchTerm],
    queryFn: async () => {
      const { data } = await getTicketList({
        page: 1,
        size: 50,
        search: searchTerm.trim() || undefined,
      });
      const list = sortTicketsForTriage(
        (data.data?.list || []) as API.Ticket[]
      );
      if (statusFilter === "open") {
        return list.filter((item) => item.status === 1 || item.status === 2);
      }
      if (statusFilter === "closed") {
        return list.filter((item) => item.status === 3 || item.status === 4);
      }
      return list;
    },
  });

  const tickets = listQuery.data ?? [];

  const { data: ticket, refetch: refetchTicket } = useQuery({
    enabled: Boolean(ticketId),
    queryKey: ["getTicketDetail", ticketId],
    queryFn: async () => {
      const { data } = await getTicketDetail({
        id: Number(ticketId),
      });
      return data.data;
    },
    refetchInterval: 5000,
  });

  const activeUserId = ticket?.user_id ?? 0;

  const { data: customer } = useQuery({
    enabled: Boolean(activeUserId),
    queryKey: ["ticketCustomerDetail", activeUserId],
    queryFn: async () => {
      const { data } = await getUserDetail({ id: activeUserId });
      return data.data;
    },
  });

  const { data: customerSubscribes } = useQuery({
    enabled: Boolean(activeUserId),
    queryKey: ["ticketCustomerSubscribe", activeUserId],
    queryFn: async () => {
      const { data } = await getUserSubscribe({
        user_id: activeUserId,
        page: 1,
        size: 10,
      });
      return (data.data?.list || []) as API.UserSubscribe[];
    },
  });

  const sendReply = async (
    content: string,
    type: 1 | 2,
    replyTicketId: number
  ) => {
    const payload = {
      ticket_id: replyTicketId,
      from: "System",
      type,
      content,
    };
    const result = ticketReplySchema(
      t("inputPlaceholder", "Enter a message of at most 65535 characters.")
    ).safeParse(payload);
    if (!result.success) {
      setReplyError(result.error.issues[0]?.message);
      return false;
    }

    setReplyError(undefined);
    setSendingReply(true);
    try {
      await postTicketFollow({
        ...payload,
        content: type === 1 ? result.data.content : content,
      });
      if (type === 1) {
        setMessage("");
      }
      await Promise.all([refetchTicket(), listQuery.refetch()]);
      return true;
    } catch {
      setReplyError(
        t("replyFailed", "Reply could not be sent. Please try again.")
      );
      return false;
    } finally {
      setSendingReply(false);
    }
  };

  useEffect(() => {
    setMessage("");
    setReplyError(undefined);
    setSendingReply(false);
  }, [ticketId]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const { hasNewMessages, jumpToLatest, onScrollCapture } = useTicketFollow(
    ticketId,
    ticket?.follow?.length ?? 0,
    reducedMotion
  );

  useEffect(() => {
    const viewport = scrollRef.current?.querySelector<HTMLElement>(
      "[data-slot='scroll-area-viewport']"
    );
    if (!viewport) return;
    if (hasNewMessages) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [hasNewMessages, ticket?.follow?.length]);

  const quickReplies = useMemo(
    () => [
      {
        label: t("quickReply.updated", "Subscription synced"),
        text: t(
          "quickReply.updatedText",
          "Your subscription nodes have been refreshed. Please update your client subscription and reconnect."
        ),
      },
      {
        label: t("quickReply.logs", "Request diagnostic logs"),
        text: t(
          "quickReply.logsText",
          "Could you share your client version, selected node, and a screenshot of the connection error?"
        ),
      },
      {
        label: t("quickReply.resolved", "Issue resolved"),
        text: t(
          "quickReply.resolvedText",
          "This issue has been resolved on our end. Let us know if you need any further assistance."
        ),
      },
    ],
    [t]
  );

  const customerEmail =
    customer?.auth_methods?.find((m) => m.auth_type === "email")
      ?.auth_identifier ||
    customer?.auth_methods?.[0]?.auth_identifier ||
    (activeUserId ? `User #${activeUserId}` : "—");

  const openTicketCount = useMemo(
    () =>
      tickets.filter((item) => item.status === 1 || item.status === 2).length,
    [tickets]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        actions={
          <Button
            disabled={listQuery.isFetching}
            onClick={() => listQuery.refetch()}
            size="sm"
            variant="outline"
          >
            <RefreshCw
              className={cn("size-3.5", listQuery.isFetching && "animate-spin")}
            />
            <span>{t("refresh", "Refresh")}</span>
          </Button>
        }
        description={t(
          "pageDescription",
          "Triage customer requests in a unified inbox with live account context."
        )}
        eyebrow={t("supportInbox", "Support Inbox")}
        title={t("ticketManagement", "Ticket Management")}
      />

      {/* 3-Column Support Inbox Shell */}
      <div className="grid min-h-[calc(100dvh-13.5rem)] overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)] lg:h-[calc(100dvh-13.5rem)] lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_276px]">
        {/* Column 1: Inbox Ticket Queue (hidden on mobile when a ticket is open) */}
        <aside
          className={cn(
            "flex min-h-0 flex-col border-border lg:border-r",
            ticketId ? "hidden lg:flex" : "flex"
          )}
        >
          <div className="space-y-2.5 border-border border-b p-3">
            <div className="relative">
              <Search className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2.5 size-3.5 text-muted-foreground" />
              <Input
                aria-label={t("searchTickets", "Search tickets")}
                className="h-8 pl-8 text-[12.5px]"
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("searchPlaceholder", "Search subject or ID...")}
                value={searchTerm}
              />
            </div>

            <div className="flex items-center gap-1 rounded-[5px] border border-border bg-muted/40 p-0.5 text-[11px]">
              {(
                [
                  { key: "all", label: t("filter.all", "All") },
                  {
                    key: "open",
                    label: `${t("filter.open", "Open")} (${openTicketCount})`,
                  },
                  { key: "closed", label: t("filter.closed", "Closed") },
                ] as const
              ).map((tab) => (
                <button
                  className={cn(
                    "flex-1 rounded-[4px] px-2 py-1 font-medium transition-colors",
                    statusFilter === tab.key
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  key={tab.key}
                  onClick={() => setStatusFilter(tab.key)}
                  type="button"
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            {listQuery.isLoading ? (
              <div className="space-y-2 p-3">
                {["t1", "t2", "t3", "t4"].map((k) => (
                  <div
                    className="h-16 animate-pulse rounded-md border border-border bg-muted/35"
                    key={k}
                  />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-muted-foreground text-xs">
                <Inbox className="size-7 opacity-40" strokeWidth={1.4} />
                <span>{t("emptyInbox", "No matching tickets found")}</span>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {tickets.map((row) => {
                  const active = ticketId === row.id;
                  const canReply = row.status !== 4;
                  return (
                    <button
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-[var(--admin-brand)]",
                        active &&
                          "bg-[var(--admin-brand-soft)] shadow-[inset_2px_0_0_var(--admin-brand,#5e6ad2)]"
                      )}
                      key={row.id}
                      onClick={() => setTicketId(row.id)}
                      type="button"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-1 font-medium text-[12.5px] text-foreground">
                          {row.title || `#${row.id}`}
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                          #{row.id}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <TicketStatusChip
                            label={t(`status.${row.status}`)}
                            status={row.status}
                          />
                          <span className="truncate font-mono text-[10.5px] text-muted-foreground">
                            UID {row.user_id}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10.5px] text-muted-foreground">
                          {canReply ? (
                            <span className="font-medium text-[var(--admin-brand-fg)]">
                              {t("reply", "Reply")}
                            </span>
                          ) : (
                            <DateTimeValue value={row.updated_at} />
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </aside>

        {/* Column 2: Conversation Thread + Quick Replies + Reply Composer */}
        <section
          className={cn(
            "flex min-h-0 flex-col bg-background/40",
            ticketId ? "flex" : "hidden lg:flex"
          )}
        >
          {ticketId ? (
            <>
              {/* Thread Header */}
              <header className="flex flex-wrap items-center justify-between gap-2 border-border border-b bg-card px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Button
                    aria-label={t("backToInbox", "Back to list")}
                    className="size-7 lg:hidden"
                    onClick={() => setTicketId(null)}
                    size="icon"
                    variant="ghost"
                  >
                    <ArrowLeft className="size-4" />
                  </Button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-muted-foreground text-xs tabular-nums">
                        #{ticket?.id ?? ticketId}
                      </span>
                      <h2 className="truncate font-semibold text-foreground text-sm">
                        {ticket?.title || t("loading", "Loading...")}
                      </h2>
                      {ticket ? (
                        <TicketStatusChip
                          label={t(`status.${ticket.status}`)}
                          status={ticket.status}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {ticket?.user_id ? (
                    <Button
                      asChild
                      className="h-7 gap-1 px-2 text-xs xl:hidden"
                      size="sm"
                      variant="outline"
                    >
                      <Link
                        params={{ userId: String(ticket.user_id) }}
                        to="/dashboard/user/$userId"
                      >
                        <User className="size-3" />
                        <span>{t("user:user360", "User 360°")}</span>
                      </Link>
                    </Button>
                  ) : null}
                  {ticket && ticket.status !== 4 ? (
                    <ConfirmButton
                      cancelText={t("cancel", "Cancel")}
                      confirmText={t("confirm", "Confirm")}
                      description={t(
                        "closeWarning",
                        "Once closed, the ticket cannot be operated on. Please proceed with caution."
                      )}
                      onConfirm={async () => {
                        await updateTicketStatus({
                          id: ticket.id,
                          status: 4,
                        });
                        toast.success(t("closeSuccess", "Closed successfully"));
                        await Promise.all([
                          refetchTicket(),
                          listQuery.refetch(),
                        ]);
                      }}
                      title={t(
                        "confirmClose",
                        "Are you sure you want to close?"
                      )}
                      trigger={
                        <Button
                          className="h-7 gap-1 px-2.5 text-xs"
                          size="sm"
                          variant="outline"
                        >
                          <XCircle className="size-3.5 text-destructive" />
                          <span>{t("close", "Close")}</span>
                        </Button>
                      }
                    />
                  ) : null}
                </div>
              </header>

              {hasNewMessages ? (
                <div className="flex justify-center border-border/60 border-b bg-muted/30 py-1.5">
                  <Button
                    className="h-7 text-xs"
                    onClick={jumpToLatest}
                    size="sm"
                    variant="secondary"
                  >
                    {t("newMessages", "New messages · jump to latest")}
                  </Button>
                </div>
              ) : null}

              {/* Message Stream */}
              <ScrollArea
                className="min-h-0 flex-1 overflow-hidden"
                onScrollCapture={onScrollCapture}
                ref={scrollRef}
              >
                <div className="flex flex-col gap-3.5 p-4">
                  {ticket?.description ? (
                    <div className="flex flex-col items-start gap-1">
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {customerEmail}
                        </span>
                        <span>·</span>
                        <DateTimeValue value={ticket.created_at} />
                      </div>
                      <div className="max-w-[85%] rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground leading-relaxed shadow-2xs">
                        {ticket.description}
                      </div>
                    </div>
                  ) : null}

                  {ticket?.follow?.map((item) => {
                    const isStaff = item.from === "System";
                    return (
                      <div
                        className={cn(
                          "flex flex-col gap-1",
                          isStaff ? "items-end" : "items-start"
                        )}
                        key={item.id}
                      >
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {isStaff
                              ? t("staffLabel", "Support")
                              : customerEmail}
                          </span>
                          <span>·</span>
                          <DateTimeValue value={item.created_at} />
                        </div>
                        <div
                          className={cn(
                            "max-w-[85%] rounded-lg px-3 py-2 text-[13px] leading-relaxed",
                            isStaff
                              ? "bg-primary text-primary-foreground shadow-2xs"
                              : "border border-border bg-card text-foreground shadow-2xs"
                          )}
                        >
                          {item.type === 1 && item.content}
                          {item.type === 2 && (
                            <img
                              alt="attachment"
                              className="!size-auto max-h-[280px] rounded object-cover"
                              height={280}
                              src={item.content!}
                              width={280}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>

              {/* Quick Replies + Composer */}
              {ticket?.status !== 4 ? (
                <footer className="shrink-0 space-y-2.5 border-border border-t bg-card px-4 py-3">
                  {/* Quick Reply Templates */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Sparkles className="size-3" />
                    </span>
                    {quickReplies.map((tpl) => (
                      <button
                        className="rounded-[5px] border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-[var(--admin-brand)] hover:text-foreground"
                        key={tpl.label}
                        onClick={() => {
                          setMessage(tpl.text);
                          setReplyError(undefined);
                        }}
                        type="button"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>

                  {replyError ? (
                    <p
                      className="text-destructive text-sm"
                      id="ticket-reply-error"
                      role="alert"
                    >
                      {replyError}
                    </p>
                  ) : null}

                  <form
                    className="flex w-full flex-row items-center gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      await sendReply(message, 1, Number(ticketId));
                    }}
                  >
                    <Button
                      className="size-9 shrink-0 p-0"
                      disabled={sendingReply}
                      type="button"
                      variant="outline"
                    >
                      <Label
                        aria-label={t("uploadImage", "Upload image")}
                        className="flex size-full cursor-pointer items-center justify-center"
                        htmlFor="picture"
                      >
                        <ImagePlus className="size-4" />
                      </Label>
                      <Input
                        accept="image/*"
                        className="hidden"
                        disabled={sendingReply}
                        id="picture"
                        onChange={(event) => {
                          const replyTicketId = Number(ticketId);
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file?.type.startsWith("image/")) {
                            const reader = new FileReader();
                            reader.readAsDataURL(file);
                            reader.onload = (e) => {
                              const img = new Image();
                              img.src = e.target?.result as string;
                              img.onload = () => {
                                const canvas = document.createElement("canvas");
                                const ctx = canvas.getContext("2d");

                                const maxWidth = 300;
                                const maxHeight = 300;
                                let width = img.width;
                                let height = img.height;

                                if (width > height) {
                                  if (width > maxWidth) {
                                    height = Math.round(
                                      (maxWidth / width) * height
                                    );
                                    width = maxWidth;
                                  }
                                } else if (height > maxHeight) {
                                  width = Math.round(
                                    (maxHeight / height) * width
                                  );
                                  height = maxHeight;
                                }

                                canvas.width = width;
                                canvas.height = height;
                                ctx?.drawImage(img, 0, 0, width, height);

                                canvas.toBlob(
                                  (blob) => {
                                    const blobReader = new FileReader();
                                    if (!blob) {
                                      setReplyError(
                                        t(
                                          "replyFailed",
                                          "Reply could not be sent. Please try again."
                                        )
                                      );
                                      return;
                                    }
                                    blobReader.readAsDataURL(blob);
                                    blobReader.onloadend = async () => {
                                      await sendReply(
                                        blobReader.result as string,
                                        2,
                                        replyTicketId
                                      );
                                    };
                                  },
                                  "image/webp",
                                  0.8
                                );
                              };
                            };
                          }
                        }}
                        type="file"
                      />
                    </Button>
                    <Input
                      aria-describedby={
                        replyError ? "ticket-reply-error" : undefined
                      }
                      aria-invalid={!!replyError}
                      className="h-9"
                      disabled={sendingReply}
                      maxLength={MAX_TICKET_CONTENT_LENGTH}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        setReplyError(undefined);
                      }}
                      placeholder={t(
                        "inputPlaceholder",
                        "Please enter your question, we will reply as soon as possible."
                      )}
                      value={message}
                    />
                    <Button
                      aria-label={t("sendReply", "Send reply")}
                      className="h-9 shrink-0 gap-1.5 px-3"
                      disabled={!message.trim()}
                      loading={sendingReply}
                      loadingLabel={t("sending", "Sending...")}
                      type="submit"
                    >
                      <SendHorizontal className="size-3.5" />
                      <span className="hidden sm:inline">
                        {t("sendReply", "Send reply")}
                      </span>
                    </Button>
                  </form>
                </footer>
              ) : null}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-8 text-center">
              <div className="grid size-11 place-items-center rounded-full border border-border bg-muted/40 text-muted-foreground">
                <Inbox className="size-5" strokeWidth={1.5} />
              </div>
              <div className="space-y-1">
                <h2 className="font-medium text-foreground text-sm">
                  {t("selectTicketTitle", "Select a conversation")}
                </h2>
                <p className="max-w-xs text-muted-foreground text-xs">
                  {t(
                    "selectTicketHint",
                    "Choose any ticket from the queue to inspect user context and respond."
                  )}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Column 3: Customer Context Panel (Desktop xl+) */}
        <aside className="hidden min-h-0 flex-col border-border border-l bg-muted/15 xl:flex">
          <div className="border-border border-b px-3.5 py-3">
            <h3 className="font-semibold text-[12.5px] text-foreground">
              {t("customerContext", "Customer Context")}
            </h3>
          </div>
          {ticket ? (
            <ScrollArea className="min-h-0 flex-1">
              <div className="space-y-4 p-3.5 text-[12px]">
                {/* Profile Card */}
                <div className="space-y-2.5 rounded-md border border-border bg-card p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">
                        {customerEmail}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        UID #{ticket.user_id}
                      </div>
                    </div>
                    {customer ? (
                      <StatusChip
                        tone={customer.enable ? "success" : "neutral"}
                      >
                        {customer.enable
                          ? t("user:enabled", "Enabled")
                          : t("user:disabled", "Disabled")}
                      </StatusChip>
                    ) : null}
                  </div>

                  {customer ? (
                    <dl className="grid grid-cols-2 gap-2 border-border/70 border-t pt-2.5 font-mono text-[11.5px] tabular-nums">
                      <div>
                        <dt className="text-[10px] text-muted-foreground">
                          {t("user:balance", "Balance")}
                        </dt>
                        <dd className="font-medium text-foreground">
                          <Display type="currency" value={customer.balance} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-muted-foreground">
                          {t("user:commission", "Commission")}
                        </dt>
                        <dd className="font-medium text-foreground">
                          <Display
                            type="currency"
                            value={customer.commission}
                          />
                        </dd>
                      </div>
                    </dl>
                  ) : null}

                  <Button
                    asChild
                    className="h-7 w-full justify-between text-xs"
                    size="sm"
                    variant="outline"
                  >
                    <Link
                      params={{ userId: String(ticket.user_id) }}
                      to="/dashboard/user/$userId"
                    >
                      <span>{t("openUser360", "Open User 360°")}</span>
                      <ExternalLink className="size-3" />
                    </Link>
                  </Button>
                </div>

                {/* Active Subscriptions */}
                <div className="space-y-2">
                  <div className="font-medium text-[11px] text-muted-foreground uppercase tracking-wider">
                    {t("user:subscriptionList", "Subscriptions")} (
                    {customerSubscribes?.length ?? 0})
                  </div>
                  {customerSubscribes?.length ? (
                    <div className="space-y-2">
                      {customerSubscribes.slice(0, 3).map((sub) => {
                        const used = (sub.upload || 0) + (sub.download || 0);
                        const total = sub.traffic || 0;
                        const pct =
                          total > 0 ? Math.min(100, (used / total) * 100) : 0;
                        return (
                          <div
                            className="space-y-1.5 rounded-md border border-border bg-card p-2.5"
                            key={sub.id}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-medium text-foreground">
                                {sub.subscribe?.name || `#${sub.id}`}
                              </span>
                              <span className="font-mono text-[10.5px] text-muted-foreground">
                                #{sub.id}
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-[var(--admin-brand,#5e6ad2)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between font-mono text-[10.5px] text-muted-foreground tabular-nums">
                              <span>{formatBytes(used)}</span>
                              <span>
                                {total > 0
                                  ? formatBytes(total)
                                  : t("user:unlimited", "Unlimited")}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-md border border-border/70 border-dashed p-3 text-center text-[11.5px] text-muted-foreground">
                      {t("noSubscriptions", "No active subscriptions")}
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          ) : (
            <div className="flex flex-1 items-center justify-center p-4 text-center text-muted-foreground text-xs">
              {t(
                "selectTicketContextHint",
                "Customer account & active subscriptions appear here."
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
