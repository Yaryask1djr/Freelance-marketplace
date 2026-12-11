"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { Download, Paperclip, Send } from "lucide-react";
import { formatUtcDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/FormControls";

interface ConversationSummary {
  id: string;
  title: string | null;
  unreadCount: number;
  project: { id: string; title: string } | null;
  contract: { id: string; title: string } | null;
  members: Array<{ user: { id: string; name: string | null } }>;
  messages: Array<{ id: string; body: string; createdAt: string }>;
}

interface MessageItem {
  id: string;
  body: string;
  attachmentKey?: string | null;
  attachmentUrl?: string | null;
  createdAt: string;
  sender: { id: string; name: string | null };
}

export function MessagesClient({
  currentUserId,
  initialConversations,
  initialSelectedId,
  initialRecipientId,
}: {
  currentUserId: string;
  initialConversations: ConversationSummary[];
  initialSelectedId: string | null;
  initialRecipientId: string | null;
}) {
  const [conversations, setConversations] =
    useState<ConversationSummary[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? initialConversations[0]?.id ?? null
  );
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadedConvId, setLoadedConvId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  const loadingMsgs = Boolean(selectedId && loadedConvId !== selectedId);

  useEffect(() => {
    if (initialRecipientId && initialRecipientId !== currentUserId) {
      fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId: initialRecipientId }),
      })
        .then((r) => r.json())
        .then((json) => {
          if (json.ok && json.data?.id) {
            setSelectedId(json.data.id);
            fetch("/api/conversations")
              .then((r) => r.json())
              .then((list) => {
                if (list.ok) setConversations(list.data);
              });
          }
        })
        .catch(() => {});
    }
  }, [initialRecipientId, currentUserId]);

  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
    if (!socketUrl) return;

    const socket = io(socketUrl, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnectionAttempts: 2,
    });

    socket.on("connect", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => setSocketConnected(false));
    socket.on("message:new", (msg: MessageItem & { conversationId?: string }) => {
      setMessages((prev) =>
        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
      );
    });

    socketRef.current = socket;
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    fetch(`/api/conversations/${selectedId}/messages`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json.ok) {
          setMessages(json.data.messages ?? []);
          setConversations((prev) =>
            prev.map((c) => (c.id === selectedId ? { ...c, unreadCount: 0 } : c))
          );
        }
        setLoadedConvId(selectedId);
      })
      .catch(() => {
        if (!cancelled) setLoadedConvId(selectedId);
      });

    if (socketRef.current && socketConnected) {
      socketRef.current.emit("conversation:join", selectedId);
    }

    return () => {
      cancelled = true;
    };
  }, [selectedId, socketConnected]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || (!body.trim() && !attachmentFile)) return;
    setSending(true);
    setSendError(null);
    try {
      let attachmentKey: string | undefined;
      if (attachmentFile) {
        const fd = new FormData();
        fd.append("file", attachmentFile);
        fd.append("scope", "message");
        const upRes = await fetch("/api/uploads", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upJson.ok) {
          setSendError(upJson.error?.message || "Attachment upload failed.");
          setSending(false);
          return;
        }
        attachmentKey = upJson.data.fileKey;
      }

      // Persist via HTTP endpoint first (authoritative DB write + Redis/Socket broadcast)
      const res = await fetch(`/api/conversations/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: body.trim() || "Attached file",
          ...(attachmentKey ? { attachmentKey } : {}),
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setMessages((prev) =>
          prev.some((m) => m.id === json.data.id) ? prev : [...prev, json.data]
        );
        setBody("");
        setAttachmentFile(null);
      } else {
        setSendError(json.error?.message || "Failed to send message.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Card className="h-fit space-y-2 p-3">
        <div className="flex items-center justify-between px-2 py-1">
          <h2 className="text-sm font-bold text-[#172554]">Conversations</h2>
          <Badge tone={socketConnected ? "success" : "neutral"}>
            {socketConnected ? "Live" : "Standard"}
          </Badge>
        </div>

        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-xs text-slate-500">
            No conversations yet. Conversations open automatically on new contracts
            or when messaging a freelancer.
          </p>
        ) : (
          <div className="space-y-1">
            {conversations.map((conv) => {
              const otherNames = conv.members
                .filter((m) => m.user.id !== currentUserId)
                .map((m) => m.user.name || "User")
                .join(", ");
              const active = conv.id === selectedId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedId(conv.id)}
                  className={`w-full rounded-lg p-2.5 text-left transition-colors ${
                    active
                      ? "bg-[#172554] text-white"
                      : "hover:bg-slate-100 text-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">
                      {conv.title || otherNames || "Conversation"}
                    </span>
                    {conv.unreadCount > 0 ? (
                      <Badge tone="blue">{conv.unreadCount}</Badge>
                    ) : null}
                  </div>
                  <p
                    className={`truncate text-xs ${
                      active ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    {otherNames}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="flex min-h-[460px] flex-col justify-between">
        {!selectedId ? (
          <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
            Select a conversation to view messages.
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {loadingMsgs ? (
                <p className="text-sm text-slate-500">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No messages yet. Say hello to start collaborating.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.sender.id === currentUserId;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        mine ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[80%] rounded-xl px-3.5 py-2.5 text-sm ${
                          mine
                            ? "bg-[#2563EB] text-white"
                            : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.body}</p>
                        {m.attachmentUrl ? (
                          <a
                            href={m.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${
                              mine
                                ? "border-white/30 bg-white/15 text-white hover:bg-white/25"
                                : "border-blue-200 bg-white text-[#2563EB] hover:bg-blue-50"
                            }`}
                          >
                            <Paperclip className="h-3 w-3" />
                            <span>Attachment</span>
                            <Download className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                      <span className="mt-1 text-[11px] text-slate-400">
                        {m.sender.name} • {formatUtcDateTime(m.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {sendError ? (
              <p className="mt-2 text-xs text-[#DC2626]">{sendError}</p>
            ) : null}
            <form
              onSubmit={handleSend}
              className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3"
            >
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Paperclip className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate">
                  {attachmentFile ? attachmentFile.name : "Attach"}
                </span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <Input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a message..."
                aria-label="Message text"
                className="flex-1"
              />
              <Button
                type="submit"
                disabled={sending || (!body.trim() && !attachmentFile)}
              >
                <Send className="h-4 w-4" />
                Send
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
