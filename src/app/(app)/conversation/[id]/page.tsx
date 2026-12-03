"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SkeletonChat } from "@/components/skeleton";
import { Button, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { channelLabel } from "@/lib/i18n";
import { ocupaiPropertyName } from "@/lib/property-name";
import type { Conversation } from "@/lib/types";

function messageCopyText(content?: string | null, translation?: string | null) {
  const body = content?.trim() && content.trim() !== "[Attachment]" ? content.trim() : "";
  return body || translation?.trim() || "";
}

function CopyMessage({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="bubble-copy"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1200);
        });
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [reply, setReply] = useState("");
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [showOriginalById, setShowOriginalById] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const { data, isPending } = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => apiRequest<Conversation>(`/api/conversations/${id}`, { token: session?.token }),
    enabled: !!session?.token && !!id,
    refetchInterval: 8_000,
  });

  const send = useMutation({
    mutationFn: (input: { content: string; tempId: string }) =>
      apiRequest<Conversation>(`/api/conversations/${id}/messages`, {
        method: "POST",
        token: session?.token,
        body: { content: input.content, senderType: "STAFF" },
      }),
    onMutate: async (input) => {
      setReply("");
      queryClient.setQueryData<Conversation>(["conversation", id], (current) =>
        current
          ? {
              ...current,
              lastMessageAt: new Date().toISOString(),
              lastMessagePreview: input.content,
              messages: [
                ...(current.messages ?? []),
                {
                  id: input.tempId,
                  direction: "OUTBOUND",
                  senderType: "STAFF",
                  senderName: "Staff",
                  content: input.content,
                  sentAt: new Date().toISOString(),
                  deliveryState: "PENDING",
                },
              ],
            }
          : current,
      );
      return { tempId: input.tempId, content: input.content };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["conversation", id], updated);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error: Error, _input, context) => {
      queryClient.setQueryData<Conversation>(["conversation", id], (current) => {
        if (!current?.messages?.length) return current;
        return {
          ...current,
          messages: current.messages.map((message) =>
            message.id === context?.tempId ? { ...message, deliveryState: "FAILED" } : message,
          ),
        };
      });
      if (context?.content) setReply(context.content);
      window.alert(error.message || "Could not send this reply to the guest. Try again.");
    },
  });

  const editMessage = useMutation({
    mutationFn: (input: { messageId: string; content: string }) =>
      apiRequest<Conversation>(`/api/conversations/${id}/messages/${input.messageId}`, {
        method: "PATCH",
        token: session?.token,
        body: { content: input.content },
      }),
    onSuccess: (updated) => {
      setEditingMessageId(null);
      setReply("");
      queryClient.setQueryData(["conversation", id], updated);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error: Error) => window.alert(error.message || "Could not edit message"),
  });

  const deleteMessage = useMutation({
    mutationFn: (messageId: string) =>
      apiRequest<Conversation>(`/api/conversations/${id}/messages/${messageId}`, {
        method: "DELETE",
        token: session?.token,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["conversation", id], updated);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error: Error) => window.alert(error.message || "Could not delete message"),
  });

  useEffect(() => {
    if (!data) return;
    queryClient.setQueriesData<{ data: Conversation[] }>({ queryKey: ["conversations"] }, (current) =>
      current
        ? {
            ...current,
            data: current.data.map((conversation) =>
              conversation.id === id
                ? { ...conversation, unreadCount: 0, hasUnread: false, staffLastReadAt: new Date().toISOString() }
                : conversation,
            ),
          }
        : current,
    );
  }, [data, id, queryClient]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [data?.messages?.length]);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-3xl flex-col">
      <PageHeader
        title={data?.guest?.fullName ?? "Conversation"}
        subtitle={[ocupaiPropertyName(data?.property), data?.channel ? channelLabel(data.channel) : ""].filter(Boolean).join(" · ")}
        action={
          <Button
            variant="ghost"
            onClick={() => {
              void apiRequest(`/api/conversations/${id}/unread`, {
                method: "POST",
                token: session?.token,
              })
                .then(() => {
                  void queryClient.invalidateQueries({ queryKey: ["conversations"] });
                  window.history.back();
                })
                .catch((error: Error) => window.alert(error.message || "Could not mark unread"));
            }}
          >
            Mark as unread
          </Button>
        }
      />
      <div className="chat-thread flex-1">
        {isPending && !data ? <SkeletonChat /> : null}
        {(data?.messages ?? []).map((message) => {
          const outbound = message.direction === "OUTBOUND" || message.senderType === "STAFF" || message.senderType === "AI";
          const fromAi = message.senderType === "AI";
          const translation = message.translation?.text?.trim() ? message.translation : undefined;
          const showOriginal = Boolean(translation && showOriginalById[message.id]);
          const bodyText =
            translation && !showOriginal
              ? translation.text
              : message.content && message.content !== "[Attachment]"
                ? message.content
                : "";
          const copyValue = messageCopyText(bodyText, translation?.text);
          return (
            <div key={message.id} className={`bubble ${outbound ? "bubble-out" : "bubble-in"}`}>
              <div className="bubble-meta">
                <span>
                  {message.senderName ?? message.senderType} · {formatWhen(message.sentAt)}
                  {outbound ? (
                    <span className="ml-2 opacity-80" title={message.deliveryState ?? "SENT"}>
                      {message.deliveryState === "FAILED"
                        ? "!"
                        : message.deliveryState === "DELIVERED"
                          ? "✓✓"
                          : "✓"}
                    </span>
                  ) : null}
                </span>
                {outbound ? (
                  <details className="relative">
                    <summary className="cursor-pointer list-none px-1 text-[var(--text-muted)]">⋯</summary>
                    <div className="absolute right-0 z-10 mt-1 min-w-[120px] rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg">
                      {copyValue ? (
                        <button
                          type="button"
                          className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-[var(--surface-elevated)]"
                          onClick={() => void navigator.clipboard.writeText(copyValue)}
                        >
                          Copy
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-[var(--surface-elevated)]"
                        onClick={() => {
                          setEditingMessageId(message.id);
                          setReply(bodyText);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded px-3 py-1.5 text-left text-sm text-[var(--danger)] hover:bg-[var(--surface-elevated)]"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Delete this message from Ocupai? The guest may still see it on the booking site.",
                            )
                          ) {
                            deleteMessage.mutate(message.id);
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </details>
                ) : copyValue ? (
                  <CopyMessage text={copyValue} />
                ) : null}
              </div>
              {fromAi ? (
                <div className="mb-1 text-[11px] font-semibold text-[var(--primary)]">🤖 Sent by AI</div>
              ) : null}
              {bodyText}
              {translation ? (
                <div className="mt-2 text-[12px] text-[var(--text-secondary)]">
                  Translated from {translation.sourceLanguage}
                  {" · "}
                  <button
                    type="button"
                    className="font-semibold text-[var(--primary)]"
                    onClick={() =>
                      setShowOriginalById((current) => ({
                        ...current,
                        [message.id]: !showOriginal,
                      }))
                    }
                  >
                    {showOriginal ? "Show translation" : "Show original"}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <div className="composer">
        {editingMessageId ? (
          <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Editing message</span>
            <button
              type="button"
              className="font-semibold text-[var(--primary)]"
              onClick={() => {
                setEditingMessageId(null);
                setReply("");
              }}
            >
              Cancel
            </button>
          </div>
        ) : null}
        <input
          className="field"
          value={reply}
          placeholder={editingMessageId ? "Edit message…" : "Write a reply…"}
          onChange={(event) => setReply(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && reply.trim()) {
              event.preventDefault();
              if (editingMessageId) {
                editMessage.mutate({ messageId: editingMessageId, content: reply.trim() });
              } else {
                send.mutate({ content: reply.trim(), tempId: `local-${Date.now()}` });
              }
            }
          }}
        />
        <Button
          size="sm"
          loading={send.isPending || editMessage.isPending}
          onClick={() => {
            if (!reply.trim()) return;
            if (editingMessageId) {
              editMessage.mutate({ messageId: editingMessageId, content: reply.trim() });
              return;
            }
            send.mutate({ content: reply.trim(), tempId: `local-${Date.now()}` });
          }}
        >
          {editingMessageId ? "Save" : "Send"}
        </Button>
      </div>
    </div>
  );
}
