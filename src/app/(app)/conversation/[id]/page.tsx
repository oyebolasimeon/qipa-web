"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SkeletonChat } from "@/components/skeleton";
import { Button, PageHeader } from "@/components/ui";
import { API_URL, apiRequest, uploadForm } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { channelLabel } from "@/lib/i18n";
import { ocupaiPropertyName } from "@/lib/property-name";
import type { Conversation } from "@/lib/types";

type PendingAction = {
  id?: string;
  _id?: string;
  conversationId?: string;
  actionKind?: string;
  draftContent?: string;
  sourceMessageId?: string;
  status?: "APPROVAL_REQUIRED" | "EXECUTION_FAILED";
};

function shouldShowDraftAfterMessage(
  message: { id: string; direction: string },
  index: number,
  messages: Array<{ id: string; direction: string }>,
  draft?: PendingAction,
) {
  if (!draft) return false;
  const sourceId = draft.sourceMessageId?.trim();
  if (sourceId) return message.id === sourceId;
  let lastInbound = -1;
  for (let i = 0; i < messages.length; i += 1) {
    if (messages[i]?.direction === "INBOUND") lastInbound = i;
  }
  if (lastInbound >= 0) return index === lastInbound;
  return index === messages.length - 1;
}

function guestLanguageForDraft(
  messages: Array<{ id: string; direction?: string; translation?: { sourceLanguage?: string } }>,
  draft?: PendingAction,
) {
  const sourceId = draft?.sourceMessageId?.trim();
  const source =
    (sourceId ? messages.find((item) => item.id === sourceId) : undefined) ??
    [...messages].reverse().find((item) => item.direction === "INBOUND");
  const language = source?.translation?.sourceLanguage?.trim();
  if (!language || language.toLowerCase() === "english") return null;
  return language;
}

function quoteText(
  messages: Array<{ id: string; content?: string; translation?: { text?: string } }>,
  messageId?: string,
) {
  if (!messageId) return "";
  const row = messages.find((item) => item.id === messageId);
  if (!row) return "";
  const translated = row.translation?.text?.trim();
  const content = row.content?.trim();
  const text = translated || (content && content !== "[Attachment]" ? content : "");
  return text.replace(/\s+/g, " ").trim().slice(0, 140);
}

function ReplyQuote({ author, text }: { author: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="mb-2 flex overflow-hidden rounded-lg bg-[var(--surface-elevated)]">
      <div className="w-1 shrink-0 bg-[var(--primary)]" />
      <div className="min-w-0 flex-1 px-2 py-1.5">
        <div className="truncate text-[12px] font-bold text-[var(--primary)]">Replying to {author}</div>
        <div className="line-clamp-2 text-[13px] text-[var(--text-secondary)]">{text}</div>
      </div>
    </div>
  );
}

function messageCopyText(content?: string | null, translation?: string | null) {
  const body = content?.trim() && content.trim() !== "[Attachment]" ? content.trim() : "";
  return body || translation?.trim() || "";
}

function cloudinaryPreviewUrl(url: string) {
  if (!/cloudinary\.com/i.test(url) || !url.includes("/image/upload/")) return url;
  if (url.includes("/image/upload/f_jpg")) return url;
  return url.replace("/image/upload/", "/image/upload/f_jpg,q_auto:good/");
}

function ChatPhoto({
  url,
  conversationId,
  token,
  onOpen,
}: {
  url: string;
  conversationId: string;
  token?: string;
  onOpen: (src: string) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    async function load() {
      if (/channex\.io/i.test(url)) {
        const response = await fetch(
          `${API_URL}/api/conversations/${conversationId}/media?url=${encodeURIComponent(url)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : undefined },
        );
        if (!response.ok) return;
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setSrc(objectUrl);
        return;
      }
      const preview = cloudinaryPreviewUrl(url);
      if (!cancelled) setSrc(preview.startsWith("/") ? `${API_URL}${preview}` : preview);
    }
    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, conversationId, token]);

  if (!src) return <div className="chat-photo chat-photo-loading" />;
  return (
    <button type="button" className="chat-photo-button" onClick={() => onOpen(src)} aria-label="View photo">
      <img src={src} alt="" className="chat-photo" />
    </button>
  );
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
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [viewerSrc, setViewerSrc] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftEditText, setDraftEditText] = useState("");
  const [draftOverrideText, setDraftOverrideText] = useState<string | null>(null);
  const [draftShownLanguage, setDraftShownLanguage] = useState<string | null>(null);
  const [showOriginalById, setShowOriginalById] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const { data, isPending } = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => apiRequest<Conversation>(`/api/conversations/${id}`, { token: session?.token }),
    enabled: !!session?.token && !!id,
    refetchInterval: 8_000,
  });
  const pendingDraftsQuery = useQuery({
    queryKey: ["pending-drafts", "conversation", id],
    queryFn: () =>
      apiRequest<{ data: PendingAction[] }>(
        `/api/autopilot/pending?conversationId=${encodeURIComponent(id)}`,
        { token: session?.token },
      ),
    enabled: !!session?.token && !!id,
    refetchInterval: 8_000,
  });
  const pendingReplyDraft = (pendingDraftsQuery.data?.data ?? []).find(
    (item) =>
      item.conversationId === id &&
      item.actionKind === "SEND_GUEST_MESSAGE" &&
      (item.status === undefined || item.status === "APPROVAL_REQUIRED"),
  );
  const pendingDraftId = pendingReplyDraft?.id ?? pendingReplyDraft?._id ?? null;
  const englishDraftText = pendingReplyDraft?.draftContent?.trim() ?? "";
  const displayedDraftText = draftOverrideText?.trim() || englishDraftText;
  const guestDraftLanguage = guestLanguageForDraft(data?.messages ?? [], pendingReplyDraft);

  useEffect(() => {
    setDraftOverrideText(null);
    setDraftShownLanguage(null);
  }, [pendingDraftId]);

  const send = useMutation({
    mutationFn: async (input: { content: string; photo: File | null; tempId: string }) => {
      const uploaded = input.photo
        ? await uploadForm<{ url: string }>("/api/uploads/image", (() => {
            const form = new FormData();
            form.append("file", input.photo);
            return form;
          })(), session?.token)
        : null;
      return apiRequest<Conversation>(`/api/conversations/${id}/messages`, {
        method: "POST",
        token: session?.token,
        body: {
          content: input.content,
          senderType: "STAFF",
          attachments: uploaded?.url ? [{ url: uploaded.url }] : undefined,
        },
      });
    },
    onMutate: async (input) => {
      setReply("");
      setPhoto(null);
      queryClient.setQueryData<Conversation>(["conversation", id], (current) =>
        current
          ? {
              ...current,
              lastMessageAt: new Date().toISOString(),
              lastMessagePreview: input.content || "Photo",
              messages: [
                ...(current.messages ?? []),
                {
                  id: input.tempId,
                  direction: "OUTBOUND",
                  senderType: "STAFF",
                  senderName: "Staff",
                  content: input.content,
                  attachments: input.photo && photoPreview ? [{ url: photoPreview }] : undefined,
                  sentAt: new Date().toISOString(),
                  deliveryState: "PENDING",
                },
              ],
            }
          : current,
      );
      return { tempId: input.tempId, content: input.content, photo: input.photo };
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
      if (context?.photo) setPhoto(context.photo);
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

  const approveDraft = useMutation({
    mutationFn: (input: { draftId: string; editedContent?: string }) =>
      apiRequest(`/api/autopilot/actions/${encodeURIComponent(input.draftId)}/approve`, {
        method: "POST",
        token: session?.token,
        body: input.editedContent ? { editedContent: input.editedContent } : {},
      }),
    onSuccess: (_result, variables) => {
      queryClient.setQueriesData<{ data: PendingAction[] }>(
        { queryKey: ["pending-drafts"] },
        (current) =>
          current
            ? { ...current, data: current.data.filter((item) => (item.id ?? item._id) !== variables.draftId) }
            : current,
      );
      setEditingDraftId(null);
      setDraftEditText("");
      setDraftOverrideText(null);
      setDraftShownLanguage(null);
      void queryClient.invalidateQueries({ queryKey: ["conversation", id] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["autopilot-settings"] });
    },
    onError: (error: Error) => window.alert(error.message || "Could not approve draft"),
  });

  const translateDraft = useMutation({
    mutationFn: (input: { content: string; targetLanguage: string }) =>
      apiRequest<{ text: string; targetLanguage: string }>(
        `/api/conversations/${encodeURIComponent(id)}/translate-reply`,
        {
          method: "POST",
          token: session?.token,
          body: input,
        },
      ),
    onSuccess: (result) => {
      setDraftOverrideText(result.text);
      setDraftShownLanguage(result.targetLanguage);
      if (editingDraftId) setDraftEditText(result.text);
    },
    onError: (error: Error) => window.alert(error.message || "Could not translate draft"),
  });

  const rejectDraft = useMutation({
    mutationFn: (draftId: string) =>
      apiRequest(`/api/autopilot/actions/${encodeURIComponent(draftId)}/reject`, {
        method: "POST",
        token: session?.token,
        body: {},
      }),
    onMutate: async (draftId) => {
      await queryClient.cancelQueries({ queryKey: ["pending-drafts"] });
      const previous = queryClient.getQueriesData<{ data: PendingAction[] }>({
        queryKey: ["pending-drafts"],
      });
      queryClient.setQueriesData<{ data: PendingAction[] }>(
        { queryKey: ["pending-drafts"] },
        (current) =>
          current
            ? { ...current, data: current.data.filter((item) => (item.id ?? item._id) !== draftId) }
            : current,
      );
      setEditingDraftId(null);
      setDraftEditText("");
      setDraftOverrideText(null);
      setDraftShownLanguage(null);
      return { previous };
    },
    onError: (error: Error, _draftId, context) => {
      for (const [key, data] of context?.previous ?? []) {
        queryClient.setQueryData(key, data);
      }
      window.alert(error.message || "Could not reject draft");
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["conversation", id] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["pending-drafts"] });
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

  useEffect(() => {
    if (!photo) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (!viewerSrc) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewerSrc(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerSrc]);

  return (
    <div className="conversation-page">
      <div className="conversation-head">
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
      </div>
      <div className="chat-thread flex-1">
        {isPending && !data ? <SkeletonChat /> : null}
        {(data?.messages ?? []).map((message, index) => {
          const threadMessages = data?.messages ?? [];
          const guestName = data?.guest?.fullName ?? "Guest";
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
            <div key={message.id}>
            <div className={`bubble ${outbound ? "bubble-out" : "bubble-in"}`}>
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
              {message.replyToMessageId ? (
                <ReplyQuote
                  author={
                    threadMessages.find((row) => row.id === message.replyToMessageId)?.senderType === "GUEST"
                      ? guestName
                      : threadMessages.find((row) => row.id === message.replyToMessageId)?.senderName || guestName
                  }
                  text={quoteText(threadMessages, message.replyToMessageId)}
                />
              ) : null}
              {fromAi ? (
                <div className="mb-1 text-[11px] font-semibold text-[var(--primary)]">🤖 Sent by AI</div>
              ) : null}
              {message.attachments?.map((item) => (
                <ChatPhoto
                  key={item.url}
                  url={item.url}
                  conversationId={id}
                  token={session?.token}
                  onOpen={setViewerSrc}
                />
              ))}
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
            {shouldShowDraftAfterMessage(message, index, threadMessages, pendingReplyDraft) ? (
              <div className="bubble bubble-out mb-3 rounded-xl border border-[rgba(79,124,255,0.35)] bg-[rgba(79,124,255,0.10)]">
                <ReplyQuote
                  author={guestName}
                  text={
                    quoteText(threadMessages, pendingReplyDraft?.sourceMessageId) ||
                    bodyText ||
                    message.content ||
                    ""
                  }
                />
                <div className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--primary)]">
                  Ocupai suggests
                </div>
                <p className="whitespace-pre-wrap text-sm text-[var(--text)]">
                  {displayedDraftText || "No draft text"}
                </p>
                {guestDraftLanguage ? (
                  <button
                    type="button"
                    className="mt-2 text-xs font-semibold text-[var(--primary)]"
                    disabled={translateDraft.isPending || !englishDraftText}
                    onClick={() => {
                      if (draftShownLanguage) {
                        setDraftOverrideText(null);
                        setDraftShownLanguage(null);
                        if (editingDraftId) setDraftEditText(englishDraftText);
                        return;
                      }
                      translateDraft.mutate({
                        content: englishDraftText,
                        targetLanguage: guestDraftLanguage,
                      });
                    }}
                  >
                    {translateDraft.isPending
                      ? "Translating…"
                      : draftShownLanguage
                        ? "Show English"
                        : `Translate to ${guestDraftLanguage}`}
                  </button>
                ) : null}
                {editingDraftId === pendingDraftId ? (
                  <div className="mt-2">
                    <textarea
                      className="field min-h-[90px] w-full"
                      value={draftEditText}
                      onChange={(event) => setDraftEditText(event.target.value)}
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <Button
                        size="sm"
                        loading={approveDraft.isPending}
                        onClick={() => {
                          if (!pendingDraftId) return;
                          approveDraft.mutate({
                            draftId: pendingDraftId,
                            editedContent: draftEditText.trim() || undefined,
                          });
                        }}
                      >
                        Approve & send
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingDraftId(null);
                          setDraftEditText("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      loading={approveDraft.isPending}
                      onClick={() => {
                        if (!pendingDraftId) return;
                        const edited =
                          draftOverrideText && draftOverrideText.trim() !== englishDraftText
                            ? draftOverrideText.trim()
                            : undefined;
                        approveDraft.mutate({
                          draftId: pendingDraftId,
                          editedContent: edited,
                        });
                      }}
                    >
                      Send this
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!pendingDraftId) return;
                        setEditingDraftId(pendingDraftId);
                        setDraftEditText(displayedDraftText);
                      }}
                    >
                      Edit first
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={rejectDraft.isPending}
                      onClick={() => {
                        if (!pendingDraftId) return;
                        rejectDraft.mutate(pendingDraftId);
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {photoPreview && !editingMessageId ? (
        <div className="chat-photo-draft">
          <img src={photoPreview} alt="" />
          <button type="button" onClick={() => setPhoto(null)}>
            Remove
          </button>
        </div>
      ) : null}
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
        {!editingMessageId ? (
          <>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setPhoto(file);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              className="chat-attach"
              aria-label="Add photo"
              onClick={() => photoInputRef.current?.click()}
            >
              Photo
            </button>
          </>
        ) : null}
        <input
          className="field"
          value={reply}
          placeholder={editingMessageId ? "Edit message…" : "Write a reply…"}
          onChange={(event) => setReply(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && (reply.trim() || photo)) {
              event.preventDefault();
              if (editingMessageId) {
                if (!reply.trim()) return;
                editMessage.mutate({ messageId: editingMessageId, content: reply.trim() });
              } else {
                send.mutate({ content: reply.trim(), photo, tempId: `local-${Date.now()}` });
              }
            }
          }}
        />
        <Button
          size="sm"
          loading={send.isPending || editMessage.isPending}
          onClick={() => {
            if (editingMessageId) {
              if (!reply.trim()) return;
              editMessage.mutate({ messageId: editingMessageId, content: reply.trim() });
              return;
            }
            if (!reply.trim() && !photo) return;
            send.mutate({ content: reply.trim(), photo, tempId: `local-${Date.now()}` });
          }}
        >
          {editingMessageId ? "Save" : "Send"}
        </Button>
      </div>
      {viewerSrc ? (
        <div className="chat-viewer" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setViewerSrc(null)}>
          <button type="button" className="chat-viewer-close" onClick={() => setViewerSrc(null)} aria-label="Close photo">
            Close
          </button>
          <img src={viewerSrc} alt="" onClick={(event) => event.stopPropagation()} />
        </div>
      ) : null}
    </div>
  );
}
