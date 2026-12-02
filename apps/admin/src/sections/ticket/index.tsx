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
  putUserSubscribe as updateUserSubscribe,
} from "@workspace/ui/services/admin/admin";
import { formatBytes } from "@workspace/ui/utils/formatting";
import {
  ArrowLeft,
  Check,
  Copy,
  ImagePlus,
  Inbox,
  RefreshCw,
  RotateCcw,
  Search,
  SendHorizontal,
  User,
} from "lucide-react";
import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DateTimeValue, TicketStatusChip } from "@/components/commerce-display";
import { Display } from "@/components/display";
import { useAdminMotion } from "@/components/motion-provider";
import { StatusChip } from "@/components/status-chip";
import { useGlobalStore } from "@/stores/global";
import {
  MAX_TICKET_CONTENT_LENGTH,
  ticketReplySchema,
} from "@/utils/admin-form-contracts";
import { formatDate } from "@/utils/common";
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
  const { getUserSubscribe: getUserSubscribeUrls } = useGlobalStore();
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<InboxFilter>("open");
  const [searchTerm, setSearchTerm] = useState("");
  const [message, setMessage] = useState("");
  const [replyError, setReplyError] = useState<string>();
  const [sendingReply, setSendingReply] = useState(false);
  const [resettingTraffic, setResettingTraffic] = useState(false);
  const [copiedSub, setCopiedSub] = useState(false);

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

  // Auto-select first open ticket on desktop when queue loads
  useEffect(() => {
    if (
      ticketId === null &&
      tickets.length > 0 &&
      typeof window !== "undefined" &&
      window.innerWidth >= 1024
    ) {
      setTicketId(tickets[0]?.id ?? null);
    }
  }, [ticketId, tickets]);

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

  const { data: customerSubscribes, refetch: refetchSubscribes } = useQuery({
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

  const primarySubscribe = customerSubscribes?.[0] ?? null;

  const handleResetPrimaryTraffic = async () => {
    if (!primarySubscribe) return;
    setResettingTraffic(true);
    try {
      await updateUserSubscribe({
        user_subscribe_id: primarySubscribe.id,
        subscribe_id: primarySubscribe.subscribe_id,
        traffic: primarySubscribe.traffic,
        upload: 0,
        download: 0,
        expired_at: primarySubscribe.expire_time,
      });
      toast.success(
        t("resetTrafficSuccess", "User subscription traffic has been reset")
      );
      await refetchSubscribes();
    } finally {
      setResettingTraffic(false);
    }
  };

  const handleCopyPrimarySubscribe = async () => {
    if (!primarySubscribe) return;
    try {
      const url =
        getUserSubscribeUrls(
          primarySubscribe.short,
          primarySubscribe.token
        )[0] || "";
      if (!url) throw new Error("Empty subscription URL");
      await navigator.clipboard.writeText(url);
      setCopiedSub(true);
      toast.success(t("copySubscribeSuccess", "Subscription link copied"));
      setTimeout(() => setCopiedSub(false), 1800);
    } catch {
      toast.error(t("copySubscribeFailed", "Could not copy subscription link"));
    }
  };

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

  return (
    <div className="v2-workspace v2-view-enter h-[calc(100svh-3.5rem)] overflow-hidden md:h-[calc(100svh-1rem)]">
      {/* Prototype Sticky Glass ViewBar */}
      <header className="v2-viewbar">
        <div className="flex min-w-0 items-center gap-2 text-[12px]">
          <span className="font-semibold text-[12.5px] text-foreground">
            {t("supportInbox", "Support Inbox")}
          </span>
          <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
            {t("inboxHint", "Select left · Reply center · Reset traffic right")}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              { key: "open", label: t("filter.open", "Open") },
              { key: "all", label: t("filter.all", "All") },
              { key: "closed", label: t("filter.closed", "Closed") },
            ] as const
          ).map((tab) => (
            <button
              aria-pressed={statusFilter === tab.key}
              className={cn(
                "v2-pill-filter",
                statusFilter === tab.key && "is-active"
              )}
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
          <button
            aria-label={t("refresh", "Refresh")}
            className="v2-btn-ghost size-6 justify-center p-0"
            disabled={listQuery.isFetching}
            onClick={() => listQuery.refetch()}
            title={t("refresh", "Refresh")}
            type="button"
          >
            <RefreshCw
              className={cn("size-3.5", listQuery.isFetching && "animate-spin")}
            />
          </button>
        </div>
      </header>

      {/* Edge-to-Edge 3-Column Support Inbox Grid */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[248px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)_256px]">
        {/* Column 1: Ticket Queue */}
        <aside
          className={cn(
            "flex min-h-0 flex-col border-border bg-card lg:border-r",
            ticketId ? "hidden lg:flex" : "flex"
          )}
        >
          <div className="border-border border-b p-2.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
              <input
                aria-label={t("searchTickets", "Search tickets")}
                className="h-7 w-full rounded-[5px] border border-border bg-[var(--admin-surface-subtle)] pr-2 pl-6.5 text-[11.5px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-[var(--admin-brand)]"
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("searchPlaceholder", "Search subject or ID...")}
                type="search"
                value={searchTerm}
              />
            </div>
          </div>

          <div className="v2-scroll flex-1">
            {listQuery.isLoading ? (
              <div className="space-y-2 p-2.5">
                {["t1", "t2", "t3", "t4"].map((k) => (
                  <div
                    className="h-14 animate-pulse rounded border border-border bg-muted/35"
                    key={k}
                  />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-muted-foreground text-xs">
                <Inbox className="size-6 opacity-40" strokeWidth={1.4} />
                <span>{t("emptyInbox", "No matching tickets found")}</span>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {tickets.map((row, index) => {
                  const active = ticketId === row.id;
                  const isPending = row.status === 1 || row.status === 2;
                  return (
                    <button
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "v2-row-enter flex w-full flex-col gap-1 border-l-2 border-l-transparent px-3 py-2.5 text-left transition-colors hover:bg-[var(--admin-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--admin-brand)]",
                        active &&
                          "border-l-[var(--admin-brand)] bg-[var(--admin-surface-subtle)]"
                      )}
                      key={row.id}
                      onClick={() => setTicketId(row.id)}
                      style={
                        {
                          "--v2-row-index": Math.min(index, 12),
                        } as CSSProperties
                      }
                      type="button"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate font-medium text-[12px] text-foreground">
                          {row.title || `#${row.id}`}
                        </span>
                        {isPending ? (
                          <span className="size-1.5 shrink-0 rounded-full bg-[var(--admin-brand)]" />
                        ) : null}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                        <span className="truncate font-mono">
                          #{row.id} · UID {row.user_id}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] opacity-80">
                          <DateTimeValue value={row.updated_at} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Column 2: Conversation Stream & Composer */}
        <section
          className={cn(
            "flex min-h-0 flex-col border-border bg-card xl:border-r",
            ticketId ? "flex" : "hidden lg:flex"
          )}
        >
          {ticketId ? (
            <>
              <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-border border-b px-3.5">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    aria-label={t("backToInbox", "Back to list")}
                    className="v2-btn-ghost size-6 justify-center p-0 lg:hidden"
                    onClick={() => setTicketId(null)}
                    type="button"
                  >
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    #{ticket?.id ?? ticketId}
                  </span>
                  <h2 className="truncate font-semibold text-[12.5px] text-foreground">
                    {ticket?.title || t("loading", "Loading...")}
                  </h2>
                  {ticket ? (
                    <TicketStatusChip
                      label={t(`status.${ticket.status}`)}
                      status={ticket.status}
                    />
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {ticket?.user_id ? (
                    <Link
                      className="v2-btn-outline h-6 px-2 text-[11px] xl:hidden"
                      params={{ userId: String(ticket.user_id) }}
                      to="/dashboard/user/$userId"
                    >
                      <User className="size-3" />
                      <span>{t("user:user360", "User 360°")}</span>
                    </Link>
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
                        <button
                          className="v2-btn-outline h-6 text-[11px]"
                          type="button"
                        >
                          {t("markResolved", "Mark resolved")}
                        </button>
                      }
                    />
                  ) : null}
                </div>
              </header>

              {hasNewMessages ? (
                <div className="flex justify-center border-border/60 border-b bg-muted/30 py-1.5">
                  <button
                    className="v2-pill-filter is-active"
                    onClick={jumpToLatest}
                    type="button"
                  >
                    {t("newMessages", "New messages · jump to latest")}
                  </button>
                </div>
              ) : null}

              {/* Message Bubbles */}
              <ScrollArea
                className="min-h-0 flex-1 overflow-hidden"
                onScrollCapture={onScrollCapture}
                ref={scrollRef}
              >
                <div className="flex flex-col gap-3 p-4">
                  {ticket?.description ? (
                    <div className="v2-msg-bubble flex flex-col items-start gap-1">
                      <div className="max-w-[82%] rounded-lg border border-border bg-[var(--admin-surface-subtle)] px-3 py-2 text-[12px] text-foreground leading-relaxed">
                        {ticket.description}
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {customerEmail} ·{" "}
                        <DateTimeValue value={ticket.created_at} />
                      </span>
                    </div>
                  ) : null}

                  {ticket?.follow?.map((item) => {
                    const isStaff = item.from === "System";
                    return (
                      <div
                        className={cn(
                          "v2-msg-bubble flex flex-col gap-1",
                          isStaff ? "items-end" : "items-start"
                        )}
                        key={item.id}
                      >
                        <div
                          className={cn(
                            "max-w-[82%] rounded-lg px-3 py-2 text-[12px] leading-relaxed",
                            isStaff
                              ? "bg-[var(--admin-action)] text-[var(--admin-on-action)]"
                              : "border border-border bg-[var(--admin-surface-subtle)] text-foreground"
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
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {isStaff ? t("staffLabel", "Support") : customerEmail}{" "}
                          · <DateTimeValue value={item.created_at} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>

              {/* Quick Replies + Flush Composer */}
              {ticket?.status !== 4 ? (
                <footer className="shrink-0 space-y-2 border-border border-t bg-[var(--admin-surface-subtle)] p-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {quickReplies.map((tpl) => (
                      <button
                        className="v2-pill-filter text-[10.5px]"
                        key={tpl.label}
                        onClick={() => {
                          setMessage(tpl.text);
                          setReplyError(undefined);
                        }}
                        type="button"
                      >
                        ⚡ {tpl.label}
                      </button>
                    ))}
                  </div>

                  {replyError ? (
                    <p
                      className="text-destructive text-xs"
                      id="ticket-reply-error"
                      role="alert"
                    >
                      {replyError}
                    </p>
                  ) : null}

                  <form
                    className="flex w-full flex-row items-center gap-1.5"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      await sendReply(message, 1, Number(ticketId));
                    }}
                  >
                    <Button
                      className="size-7 shrink-0 rounded-[5px] p-0"
                      disabled={sendingReply}
                      type="button"
                      variant="outline"
                    >
                      <Label
                        aria-label={t("uploadImage", "Upload image")}
                        className="flex size-full cursor-pointer items-center justify-center"
                        htmlFor="picture"
                      >
                        <ImagePlus className="size-3.5" />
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
                    <input
                      aria-describedby={
                        replyError ? "ticket-reply-error" : undefined
                      }
                      aria-invalid={!!replyError}
                      className="h-7 flex-1 rounded-[5px] border border-[var(--admin-border-strong)] bg-card px-2.5 text-[12px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-[var(--admin-brand)]"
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
                    <button
                      aria-label={t("sendReply", "Send reply")}
                      className="v2-cta h-7 shrink-0 px-3"
                      disabled={!message.trim() || sendingReply}
                      type="submit"
                    >
                      <SendHorizontal className="size-3" />
                      <span>
                        {sendingReply
                          ? t("sending", "Sending...")
                          : t("sendReply", "Send")}
                      </span>
                    </button>
                  </form>
                </footer>
              ) : null}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
              <div className="grid size-10 place-items-center rounded-full border border-border bg-[var(--admin-surface-subtle)] text-muted-foreground">
                <Inbox className="size-4.5" strokeWidth={1.5} />
              </div>
              <h2 className="font-medium text-[13px] text-foreground">
                {t("selectTicketTitle", "Select a conversation")}
              </h2>
              <p className="max-w-xs text-[11.5px] text-muted-foreground">
                {t(
                  "selectTicketHint",
                  "Choose any ticket from the queue to inspect user context and respond."
                )}
              </p>
            </div>
          )}
        </section>

        {/* Column 3: Right Customer Profile & One-Click Actions */}
        <aside className="hidden min-h-0 flex-col bg-[var(--admin-surface-subtle)] xl:flex">
          <div className="flex h-10 shrink-0 items-center justify-between border-border border-b px-3.5">
            <span className="font-semibold text-[11.5px] text-foreground">
              {t("userProfile", "Customer Profile")}
            </span>
            {ticket?.user_id ? (
              <Link
                className="font-medium text-[11px] text-[var(--admin-brand-fg)] hover:underline"
                params={{ userId: String(ticket.user_id) }}
                to="/dashboard/user/$userId"
              >
                {t("openUser360", "360° Profile →")}
              </Link>
            ) : null}
          </div>

          {ticket ? (
            <div className="v2-scroll flex-1 space-y-3 p-3.5 text-[11.5px]">
              {/* Customer Identity */}
              <div className="space-y-1 border-border border-b pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[12px] text-foreground">
                      {customerEmail}
                    </div>
                    <div className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                      UID #{ticket.user_id}
                    </div>
                  </div>
                  {customer ? (
                    <StatusChip tone={customer.enable ? "success" : "neutral"}>
                      {customer.enable
                        ? t("user:enabled", "Enabled")
                        : t("user:disabled", "Disabled")}
                    </StatusChip>
                  ) : null}
                </div>
                {customer ? (
                  <div className="flex items-center justify-between pt-1.5 font-mono text-[11px] tabular-nums">
                    <span className="text-muted-foreground">
                      {t("user:balance", "Balance")}
                    </span>
                    <span className="font-medium text-foreground">
                      <Display type="currency" value={customer.balance} />
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Primary Subscription Snapshot */}
              {primarySubscribe ? (
                (() => {
                  const used =
                    (primarySubscribe.upload || 0) +
                    (primarySubscribe.download || 0);
                  const total = primarySubscribe.traffic || 0;
                  const pct =
                    total > 0 ? Math.min(100, (used / total) * 100) : 0;
                  return (
                    <>
                      <div className="space-y-2 border-border border-b pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">
                            {t("planLabel", "Plan")}
                          </span>
                          <span className="truncate font-medium text-foreground">
                            {primarySubscribe.subscribe?.name ||
                              `#${primarySubscribe.id}`}
                          </span>
                        </div>
                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-muted-foreground">
                              {t("trafficLabel", "Traffic")}
                            </span>
                            <span className="font-mono text-[11px] text-foreground tabular-nums">
                              {formatBytes(used)} /{" "}
                              {total > 0
                                ? formatBytes(total)
                                : t("user:unlimited", "Unlimited")}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-border">
                            <div
                              className="h-full rounded-full bg-[var(--admin-brand)] transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">
                            {t("expireLabel", "Expires")}
                          </span>
                          <span className="font-mono text-[11px] text-foreground tabular-nums">
                            {primarySubscribe.expire_time
                              ? formatDate(primarySubscribe.expire_time, false)
                              : t("permanent", "Permanent")}
                          </span>
                        </div>
                      </div>

                      {/* Real One-Click Quick Operations */}
                      <div className="space-y-1.5">
                        <ConfirmButton
                          cancelText={t("cancel", "Cancel")}
                          confirmText={t("confirm", "Confirm")}
                          description={t(
                            "resetTrafficConfirm",
                            "Reset used traffic to 0 for this user's active subscription?"
                          )}
                          onConfirm={handleResetPrimaryTraffic}
                          title={t("resetTraffic", "Reset User Traffic")}
                          trigger={
                            <button
                              className="v2-btn-outline h-7 w-full justify-center text-[11.5px]"
                              disabled={resettingTraffic}
                              type="button"
                            >
                              <RotateCcw className="size-3" />
                              <span>
                                {t("resetTraffic", "Reset User Traffic")}
                              </span>
                            </button>
                          }
                        />
                        <button
                          className="v2-btn-ghost h-7 w-full justify-center border border-border text-[11.5px]"
                          onClick={handleCopyPrimarySubscribe}
                          type="button"
                        >
                          {copiedSub ? (
                            <>
                              <Check className="size-3 text-emerald-500" />
                              <span>
                                {t(
                                  "copySubscribeSuccess",
                                  "Subscription link copied"
                                )}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              <span>
                                {t(
                                  "copySubscribeLink",
                                  "Copy Subscription Link"
                                )}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="rounded-md border border-border/70 border-dashed p-3 text-center text-[11px] text-muted-foreground">
                  {t("noSubscriptions", "No active subscriptions")}
                </div>
              )}
            </div>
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
