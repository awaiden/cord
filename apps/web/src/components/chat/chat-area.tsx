import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  FileText,
  Hash,
  Megaphone,
  Menu,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Reply,
  Send,
  SmilePlus,
  Terminal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DEFAULT_EVERYONE_PERMISSIONS, hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { useMobileNav } from "@/components/discord/mobile-nav-context";
import { BotBadge, UserAvatar } from "@/components/discord/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type AttachmentDto,
  type BotCommandDto,
  type MessageDto,
} from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { useGateway } from "@/lib/gateway-client";
import { cn } from "@/lib/utils";
import { MessageMarkdown } from "./markdown";

const QUICK_EMOJIS = ["👍", "🔥", "❤️", "😂", "🚀", "👀"];

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ChatArea({
  channelId,
  channelName,
  channelType,
  topic,
  guildId,
  permissions,
  commands = [],
  memberListOpen,
  onToggleMemberList,
  onOpenEvents,
  headerExtra,
}: {
  channelId: string;
  channelName: string;
  channelType: "text" | "announcement" | "dm" | "group_dm";
  topic?: string | null;
  guildId?: string | null;
  permissions?: string;
  commands?: BotCommandDto[];
  memberListOpen?: boolean;
  onToggleMemberList?: () => void;
  onOpenEvents?: () => void;
  headerExtra?: React.ReactNode;
}) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { getTypingUsers, sendTyping } = useGateway();
  const { openNav } = useMobileNav();

  const myId = session?.user?.id ?? "";
  const effectivePerms = permissions ?? DEFAULT_EVERYONE_PERMISSIONS.toString();
  const canSend = hasPermission(effectivePerms, PermissionFlags.SEND_MESSAGES);
  const canAttach = hasPermission(effectivePerms, PermissionFlags.ATTACH_FILES);
  const canManageMessages = hasPermission(effectivePerms, PermissionFlags.MANAGE_MESSAGES);
  const canAddReactions = hasPermission(effectivePerms, PermissionFlags.ADD_REACTIONS);

  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<MessageDto | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageDto | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentDto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [reactPickerFor, setReactPickerFor] = useState<string | null>(null);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [olderMessages, setOlderMessages] = useState<MessageDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [selectedCommand, setSelectedCommand] = useState<BotCommandDto | null>(null);
  const [commandArgs, setCommandArgs] = useState<Record<string, string>>({});
  const [selectedBotGroupId, setSelectedBotGroupId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const messagesQuery = useQuery({
    queryKey: ["messages", channelId],
    queryFn: () =>
      apiFetch<{ messages: MessageDto[]; hasMore: boolean; nextCursor: string | null }>(
        `/api/channels/${channelId}/messages?limit=50`,
      ),
  });

  const pinsQuery = useQuery({
    queryKey: ["pins", channelId],
    queryFn: () => apiFetch<{ messages: MessageDto[] }>(`/api/channels/${channelId}/pins`),
    enabled: pinsOpen,
  });

  // Reset local pagination state when switching channels
  useEffect(() => {
    setOlderMessages([]);
    setNextCursor(null);
    setReplyTo(null);
    setEditingMsg(null);
    setPendingAttachments([]);
    setSelectedCommand(null);
    setCommandArgs({});
    setSelectedBotGroupId(null);
    setPinsOpen(false);
    setActiveMessageId(null);
  }, [channelId]);

  useEffect(() => {
    if (messagesQuery.data && olderMessages.length === 0) {
      setNextCursor(messagesQuery.data.nextCursor);
    }
  }, [messagesQuery.data, olderMessages.length]);

  const combinedMessages = useMemo(() => {
    const latest = messagesQuery.data?.messages ?? [];
    if (olderMessages.length === 0) return latest;
    const seen = new Set(latest.map((m) => m.id));
    return [...olderMessages.filter((m) => !seen.has(m.id)), ...latest];
  }, [olderMessages, messagesQuery.data?.messages]);

  // Mark read and scroll to bottom on latest message updates
  const latestMsgId = combinedMessages[combinedMessages.length - 1]?.id;
  useEffect(() => {
    if (!channelId || !latestMsgId) return;
    void apiFetch(`/api/channels/${channelId}/read`, {
      method: "POST",
      body: JSON.stringify({ lastReadMessageId: latestMsgId }),
    }).catch(() => {});
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [channelId, latestMsgId]);

  async function loadOlder() {
    if (!nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await apiFetch<{
        messages: MessageDto[];
        hasMore: boolean;
        nextCursor: string | null;
      }>(`/api/channels/${channelId}/messages?before=${encodeURIComponent(nextCursor)}&limit=50`);
      setOlderMessages((prev) => [...res.messages, ...prev]);
      setNextCursor(res.nextCursor);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setLoadingOlder(false);
    }
  }

  const sendMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: MessageDto }>(`/api/channels/${channelId}/messages`, {
        method: "POST",
        body: JSON.stringify({
          content: draft,
          replyToId: replyTo?.id ?? null,
          attachmentIds: pendingAttachments.map((a) => a.id),
        }),
      }),
    onSuccess: () => {
      setDraft("");
      setReplyTo(null);
      setPendingAttachments([]);
      void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
      void queryClient.invalidateQueries({ queryKey: ["dms"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const invokeCommandMutation = useMutation({
    mutationFn: (payload: { commandId: string; args: Record<string, string> }) =>
      apiFetch(`/api/channels/${channelId}/commands`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setDraft("");
      setSelectedCommand(null);
      setCommandArgs({});
      void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
    },
    onError: (err) => toast.error(err.message),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      apiFetch(`/api/channels/${channelId}/messages/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => {
      setEditingMsg(null);
      setEditDraft("");
      void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/channels/${channelId}/messages/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
      void queryClient.invalidateQueries({ queryKey: ["pins", channelId] });
    },
    onError: (err) => toast.error(err.message),
  });

  const pinMutation = useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      apiFetch(`/api/channels/${channelId}/messages/${id}/pin`, {
        method: pinned ? "DELETE" : "PUT",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
      void queryClient.invalidateQueries({ queryKey: ["pins", channelId] });
    },
    onError: (err) => toast.error(err.message),
  });

  const reactionMutation = useMutation({
    mutationFn: ({
      messageId,
      emoji,
      hasReacted,
    }: {
      messageId: string;
      emoji: string;
      hasReacted: boolean;
    }) =>
      apiFetch(
        `/api/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`,
        { method: hasReacted ? "DELETE" : "PUT" },
      ),
    onSuccess: () => {
      setReactPickerFor(null);
      void queryClient.invalidateQueries({ queryKey: ["messages", channelId] });
    },
    onError: (err) => toast.error(err.message),
  });

  async function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await apiFetch<{ attachment: AttachmentDto }>("/api/uploads", {
          method: "POST",
          body: fd,
        });
        setPendingAttachments((prev) => [...prev, res.attachment]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const slashQuery = draft.startsWith("/") ? draft.slice(1).split(/\s+/)[0]?.toLowerCase() ?? "" : null;
  const matchingCommands = useMemo(() => {
    if (slashQuery === null || !guildId || commands.length === 0) return [];
    return commands.filter((c) => c.name.startsWith(slashQuery));
  }, [slashQuery, guildId, commands]);

  const commandGroups = useMemo(() => {
    const groups = new Map<string, { botId: string; botName: string; commands: BotCommandDto[] }>();
    for (const cmd of matchingCommands) {
      const botId = cmd.bot?.id ?? cmd.botApplicationId;
      const botName = cmd.bot?.name ?? "Bot";
      const existing = groups.get(botId);
      if (existing) {
        existing.commands.push(cmd);
      } else {
        groups.set(botId, { botId, botName, commands: [cmd] });
      }
    }
    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        commands: [...group.commands].sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.botName.localeCompare(b.botName));
  }, [matchingCommands]);

  const activeBotGroup = useMemo(
    () => commandGroups.find((g) => g.botId === selectedBotGroupId) ?? commandGroups[0] ?? null,
    [commandGroups, selectedBotGroupId],
  );

  function handleComposerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedCommand) {
      invokeCommandMutation.mutate({ commandId: selectedCommand.id, args: commandArgs });
      return;
    }

    if (draft.startsWith("/") && guildId && commands.length > 0) {
      const parts = draft.slice(1).trim().split(/\s+/);
      const cmdName = parts[0]?.toLowerCase();
      const matched = commands.find((c) => c.name === cmdName);
      if (matched) {
        if (matched.optionsSchema.length === 0) {
          invokeCommandMutation.mutate({ commandId: matched.id, args: {} });
          return;
        }
        // Parse inline options or open option form
        const rest = draft.slice(1 + (cmdName?.length ?? 0)).trim();
        const firstOpt = matched.optionsSchema[0];
        if (rest && firstOpt) {
          invokeCommandMutation.mutate({
            commandId: matched.id,
            args: { [firstOpt.name]: rest },
          });
          return;
        }
        setSelectedCommand(matched);
        setCommandArgs({});
        return;
      }
    }

    if (!draft.trim() && pendingAttachments.length === 0) return;
    sendMutation.mutate();
  }

  const typingUsers = getTypingUsers(channelId);
  const HeaderIcon = channelType === "announcement" ? Megaphone : Hash;

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-background">
      {/* Channel Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-2.5 sm:gap-4 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={openNav}
            className="size-9 shrink-0 md:hidden"
            aria-label="Open navigation"
            title="Open navigation"
          >
            <Menu className="size-5" />
          </Button>
          <HeaderIcon className="size-5 shrink-0 text-muted-foreground" />
          <h1 className="truncate text-sm font-semibold">{channelName}</h1>
          {topic && (
            <>
              <span className="hidden h-4 w-px bg-border sm:inline-block" />
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{topic}</p>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {headerExtra}
          {onOpenEvents && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-9 md:size-7"
              onClick={onOpenEvents}
              title="Scheduled Events"
            >
              <CalendarDays className="size-4" />
            </Button>
          )}
          <Button
            variant={pinsOpen ? "secondary" : "ghost"}
            size="icon-sm"
            className="size-9 md:size-7"
            onClick={() => setPinsOpen((v) => !v)}
            title="Pinned Messages"
          >
            <Pin className="size-4" />
          </Button>
          {onToggleMemberList && (
            <Button
              variant={memberListOpen ? "secondary" : "ghost"}
              size="icon-sm"
              className="size-9 md:size-7"
              onClick={onToggleMemberList}
              title="Toggle Member List"
            >
              <Users className="size-4" />
            </Button>
          )}
        </div>
      </header>

      {/* Pinned Messages Popover */}
      {pinsOpen && (
        <div className="border-b border-border bg-card/80 px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase">
            <span>Pinned Messages</span>
            <button type="button" onClick={() => setPinsOpen(false)}>
              <X className="size-3.5" />
            </button>
          </div>
          {pinsQuery.isLoading ? (
            <p className="text-xs text-muted-foreground">Loading pins...</p>
          ) : (pinsQuery.data?.messages.length ?? 0) === 0 ? (
            <p className="text-xs text-muted-foreground">No pinned messages in this channel.</p>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {(pinsQuery.data?.messages ?? []).map((pm) => (
                <div
                  key={pm.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-border bg-background p-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold">{pm.author.name}</span>{" "}
                    <span className="text-muted-foreground">{formatTime(pm.createdAt)}</span>
                    <div className="mt-1">
                      <MessageMarkdown content={pm.content} />
                    </div>
                  </div>
                  {canManageMessages && (
                    <button
                      type="button"
                      onClick={() => pinMutation.mutate({ id: pm.id, pinned: true })}
                      className="text-muted-foreground hover:text-destructive"
                      title="Unpin"
                    >
                      <PinOff className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
        {nextCursor && (
          <div className="mb-4 flex justify-center">
            <Button variant="outline" size="xs" onClick={() => void loadOlder()} disabled={loadingOlder}>
              {loadingOlder ? "Loading..." : "Load older messages"}
            </Button>
          </div>
        )}

        {messagesQuery.isLoading && (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading messages...</div>
        )}

        {!messagesQuery.isLoading && combinedMessages.length === 0 && (
          <div className="py-12 text-center">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted">
              <HeaderIcon className="size-6 text-muted-foreground" />
            </div>
            <h2 className="text-base font-semibold">Welcome to #{channelName}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {guildId
                ? "Start the conversation or type / to use bot slash commands."
                : "This is the start of your direct message history."}
            </p>
          </div>
        )}

        {combinedMessages.map((msg, idx) => {
          const prev = combinedMessages[idx - 1];
          const isGrouped =
            prev &&
            prev.authorId === msg.authorId &&
            msg.type === "default" &&
            prev.type === "default" &&
            !msg.replyTo &&
            new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;

          const canDelete = msg.authorId === myId || canManageMessages;
          const canEdit = msg.authorId === myId && msg.type === "default";

          if (msg.type === "system") {
            return (
              <div
                key={msg.id}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted-foreground"
              >
                <span className="font-semibold text-emerald-500">→ {msg.author.name}</span>
                <span>{msg.content}</span>
                <span className="ml-auto text-[10px] opacity-70">{formatTime(msg.createdAt)}</span>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              onClick={() => setActiveMessageId((cur) => (cur === msg.id ? null : msg.id))}
              className={cn(
                "group relative rounded-md px-2 py-1 hover:bg-muted/45",
                activeMessageId === msg.id && "bg-muted/45",
                !isGrouped && "mt-3 pt-1.5",
              )}
            >
              {msg.replyTo && (
                <div className="mb-1 ml-10 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Reply className="size-3 rotate-180" />
                  <span className="font-medium text-foreground/80">
                    @{msg.replyTo.author.username ?? msg.replyTo.author.name}
                  </span>
                  <span className="truncate opacity-80">{msg.replyTo.content}</span>
                </div>
              )}

              <div className="flex items-start gap-3">
                {isGrouped ? (
                  <span className="w-8 shrink-0 pt-0.5 text-center text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100">
                    {formatTime(msg.createdAt)}
                  </span>
                ) : (
                  <UserAvatar
                    name={msg.author.name}
                    image={msg.author.image}
                    isBot={msg.author.isBot}
                    size="md"
                    className="mt-0.5"
                  />
                )}

                <div className="min-w-0 flex-1">
                  {!isGrouped && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-foreground">
                        {msg.author.name}
                      </span>
                      {msg.author.isBot && <BotBadge />}
                      {msg.type === "slash_command" && (
                        <span className="inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          <Terminal className="size-2.5" /> Slash Command
                        </span>
                      )}
                      <span className="text-[11px] text-muted-foreground">
                        {formatTime(msg.createdAt)}
                      </span>
                      {msg.pinned && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-500">
                          <Pin className="size-2.5" /> Pinned
                        </span>
                      )}
                    </div>
                  )}

                  {editingMsg?.id === msg.id ? (
                    <form
                      className="mt-1 flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editDraft.trim()) return;
                        editMutation.mutate({ id: msg.id, content: editDraft.trim() });
                      }}
                    >
                      <Input
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="h-8 text-sm"
                        autoFocus
                      />
                      <Button type="submit" size="xs">
                        <Check className="size-3.5" /> Save
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => setEditingMsg(null)}
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <div>
                      <MessageMarkdown content={msg.content} />
                      {msg.editedAt && (
                        <span className="text-[10px] text-muted-foreground">(edited)</span>
                      )}
                    </div>
                  )}

                  {/* Attachments */}
                  {msg.attachments.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {msg.attachments.map((att) =>
                        att.contentType.startsWith("image/") ? (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="overflow-hidden rounded-lg border border-border bg-card"
                          >
                            <img
                              src={att.url}
                              alt={att.filename}
                              className="max-h-60 max-w-full object-contain sm:max-w-xs"
                            />
                          </a>
                        ) : (
                          <a
                            key={att.id}
                            href={att.url}
                            download={att.filename}
                            className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs hover:bg-muted"
                          >
                            <FileText className="size-4 text-primary" />
                            <span>{att.filename}</span>
                            <span className="text-muted-foreground">
                              ({Math.max(1, Math.round(att.size / 1024))} KB)
                            </span>
                          </a>
                        ),
                      )}
                    </div>
                  )}

                  {/* Reactions */}
                  {msg.reactions.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {msg.reactions.map((rx) => (
                        <button
                          key={rx.emoji}
                          type="button"
                          onClick={() =>
                            canAddReactions &&
                            reactionMutation.mutate({
                              messageId: msg.id,
                              emoji: rx.emoji,
                              hasReacted: rx.me,
                            })
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition",
                            rx.me
                              ? "border-primary/60 bg-primary/15 text-foreground"
                              : "border-border bg-card text-muted-foreground hover:border-foreground/30",
                          )}
                        >
                          <span>{rx.emoji}</span>
                          <span className="font-mono text-[11px]">{rx.count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Hover / Tap Action Toolbar */}
              <div
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  "absolute -top-3 right-2 z-20 items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 shadow-md",
                  activeMessageId === msg.id ? "flex" : "hidden md:group-hover:flex",
                )}
              >
                {canAddReactions && (
                  <button
                    type="button"
                    onClick={() =>
                      setReactPickerFor((cur) => (cur === msg.id ? null : msg.id))
                    }
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Add Reaction"
                  >
                    <SmilePlus className="size-3.5" />
                  </button>
                )}
                {canSend && (
                  <button
                    type="button"
                    onClick={() => setReplyTo(msg)}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Reply"
                  >
                    <Reply className="size-3.5" />
                  </button>
                )}
                {canManageMessages && (
                  <button
                    type="button"
                    onClick={() => pinMutation.mutate({ id: msg.id, pinned: msg.pinned })}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title={msg.pinned ? "Unpin" : "Pin"}
                  >
                    {msg.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMsg(msg);
                      setEditDraft(msg.content);
                    }}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Edit"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(msg.id)}
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                    title="Delete"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>

              {reactPickerFor === msg.id && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-5 right-2 z-30 flex max-w-[calc(100vw-2rem)] flex-wrap gap-1 rounded-lg border border-border bg-popover p-1.5 shadow-xl"
                >
                  {QUICK_EMOJIS.map((emoji) => {
                    const existing = msg.reactions.find((r) => r.emoji === emoji);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() =>
                          reactionMutation.mutate({
                            messageId: msg.id,
                            emoji,
                            hasReacted: existing?.me ?? false,
                          })
                        }
                        className="rounded p-1 text-base hover:bg-accent"
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Composer Area */}
      <div className="shrink-0 border-t border-border bg-background px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
        {/* Typing Indicator */}
        <div className="mb-1 h-4 text-[11px] text-muted-foreground">
          {typingUsers.length > 0 && (
            <span>
              <strong className="font-medium text-foreground">
                {typingUsers.map((u) => u.name).join(", ")}
              </strong>{" "}
              {typingUsers.length === 1 ? "is" : "are"} typing...
            </span>
          )}
        </div>

        {/* Slash Command Autocomplete */}
        {activeBotGroup && !selectedCommand && (
          <div className="mb-2 flex max-h-56 flex-col overflow-hidden rounded-lg border border-border bg-popover shadow-lg sm:flex-row">
            {/* Bot Selector Rail */}
            <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-1.5 sm:w-44 sm:flex-col sm:overflow-y-auto sm:border-r sm:border-b-0">
              {commandGroups.map((group) => {
                const isActive = group.botId === activeBotGroup.botId;
                return (
                  <button
                    key={group.botId}
                    type="button"
                    onClick={() => setSelectedBotGroupId(group.botId)}
                    className={`flex shrink-0 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                      isActive
                        ? "bg-accent font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="flex size-4 shrink-0 items-center justify-center rounded bg-primary/15 text-[10px] font-semibold text-primary">
                        {group.botName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="truncate">{group.botName}</span>
                    </span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {group.commands.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Bot Commands */}
            <div className="min-w-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
              <div className="px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                {activeBotGroup.botName} — Slash Commands
              </div>
              {activeBotGroup.commands.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => {
                    if (cmd.optionsSchema.length === 0) {
                      invokeCommandMutation.mutate({ commandId: cmd.id, args: {} });
                    } else {
                      setSelectedCommand(cmd);
                      setCommandArgs({});
                    }
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-primary">/{cmd.name}</span>
                    <span className="ml-2 text-muted-foreground">{cmd.description}</span>
                  </div>
                  {cmd.optionsSchema.length > 0 && (
                    <div className="flex shrink-0 items-center gap-1">
                      {cmd.optionsSchema.map((opt) => (
                        <span
                          key={opt.name}
                          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {opt.name}
                          {opt.required ? "*" : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Selected Slash Command Option Inputs */}
        {selectedCommand && (
          <div className="mb-2 rounded-lg border border-primary/40 bg-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Terminal className="size-3.5 text-primary" />
                <span>/{selectedCommand.name}</span>
                <span className="font-normal text-muted-foreground">
                  — {selectedCommand.description}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCommand(null);
                  setCommandArgs({});
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {selectedCommand.optionsSchema.map((opt) => (
                <div key={opt.name} className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    {opt.name} {opt.required && <span className="text-destructive">*</span>}
                  </label>
                  <Input
                    value={commandArgs[opt.name] ?? ""}
                    onChange={(e) =>
                      setCommandArgs((prev) => ({ ...prev, [opt.name]: e.target.value }))
                    }
                    placeholder={opt.description}
                    className="h-8 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reply Bar */}
        {replyTo && (
          <div className="mb-2 flex items-center justify-between rounded-md border border-border bg-card px-3 py-1.5 text-xs">
            <span className="truncate">
              Replying to <strong>{replyTo.author.name}</strong>: {replyTo.content}
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="ml-2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Pending Attachments */}
        {pendingAttachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs"
              >
                <FileText className="size-3.5 text-primary" />
                <span className="max-w-40 truncate">{att.filename}</span>
                <button
                  type="button"
                  onClick={() =>
                    setPendingAttachments((prev) => prev.filter((a) => a.id !== att.id))
                  }
                  className="text-muted-foreground hover:text-destructive"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {canSend ? (
          <form onSubmit={handleComposerSubmit} className="flex items-center gap-2">
            {canAttach && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e.target.files)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 shrink-0 md:size-8"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload Attachment"
                >
                  <Paperclip className="size-4" />
                </Button>
              </>
            )}

            <Input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (e.target.value.trim()) sendTyping(channelId);
              }}
              placeholder={
                selectedCommand
                  ? `Press Enter or Send to run /${selectedCommand.name}`
                  : guildId
                    ? `Message #${channelName} (or type / for bot commands)`
                    : `Message ${channelName}`
              }
              className="h-10 flex-1 text-base md:h-9 md:text-sm"
            />

            <Button
              type="submit"
              size="icon"
              className="size-10 shrink-0 md:size-8"
              disabled={
                sendMutation.isPending ||
                invokeCommandMutation.isPending ||
                (!selectedCommand && !draft.trim() && pendingAttachments.length === 0)
              }
              title="Send"
            >
              <Send className="size-4" />
            </Button>
          </form>
        ) : (
          <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-center text-xs text-muted-foreground">
            You do not have permission to send messages in this channel.
          </div>
        )}
      </div>
    </div>
  );
}
