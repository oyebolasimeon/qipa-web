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
          const copyValue = messageCopyText(message.content, message.translation?.text);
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
                {copyValue ? <CopyMessage text={copyValue} /> : null}
              </div>
              {message.content}
              {message.translation?.text ? (
                <div className="mt-2 border-t border-[var(--border)] pt-2 text-sm">
                  <div className="text-[11px] opacity-70">Translated from {message.translation.sourceLanguage}</div>
                  {message.translation.text}
                </div>
              ) : null}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <div className="composer">
        <input
          className="field"
          value={reply}
          placeholder="Write a reply…"
          onChange={(event) => setReply(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && reply.trim()) {
              event.preventDefault();
              send.mutate({ content: reply.trim(), tempId: `local-${Date.now()}` });
            }
          }}
        />
        <Button
          size="sm"
          loading={send.isPending}
          onClick={() =>
            reply.trim() && send.mutate({ content: reply.trim(), tempId: `local-${Date.now()}` })
          }
        >
          Send
        </Button>
      </div>
    </div>
  );
}
