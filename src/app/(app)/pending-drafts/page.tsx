"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { SkeletonList } from "@/components/skeleton";
import { Button, EmptyState, Field, Glass, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { canOperate } from "@/lib/roles";

type PendingAction = {
  id?: string;
  _id?: string;
  title?: string;
  summary?: string;
  draft?: string;
  draftContent?: string;
  intent?: string;
  actionKind?: string;
  conversationId?: string;
  status?: string;
};

function reviewPath(id: string, action: "approve" | "reject" | "retry") {
  return `/api/autopilot/actions/${encodeURIComponent(id)}/${action}`;
}

function draftText(row: PendingAction) {
  return row.draftContent ?? row.draft ?? row.summary ?? "";
}

export default function PendingDraftsPage() {
  const { session } = useAuth();
  const operate = canOperate(session?.membership.role);
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const query = useQuery({
    queryKey: ["pending-drafts", session?.organization.id],
    queryFn: () =>
      apiRequest<{ data: PendingAction[] }>("/api/autopilot/pending", { token: session?.token }),
    enabled: !!session?.token,
  });
  const rows = query.data?.data ?? [];

  const act = useMutation({
    mutationFn: ({
      id,
      action,
      body,
    }: {
      id: string;
      action: "approve" | "reject" | "retry";
      body?: unknown;
    }) => apiRequest(reviewPath(id, action), { method: "POST", token: session?.token, body: body ?? {} }),
    onSuccess: () => {
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ["pending-drafts"] });
      queryClient.invalidateQueries({ queryKey: ["autopilot-settings"] });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  return (
    <div>
      <PageHeader
        title="Pending AI drafts"
        subtitle="Approve, edit, or decline before Ocupai sends to the guest"
      />
      {query.isPending ? <SkeletonList rows={5} /> : null}
      {rows.length === 0 && !query.isPending ? (
        <EmptyState title="Nothing waiting on you." />
      ) : null}
      <div className="space-y-3">
        {rows.map((row, index) => {
          const id = row.id ?? row._id ?? String(index);
          const draft = draftText(row);
          return (
            <Glass key={id}>
              <div className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
                {(row.actionKind ?? row.intent ?? "draft").replace(/_/g, " ")}
              </div>
              <div className="font-semibold">{row.title ?? "Proposed guest reply"}</div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">
                {draft || "No draft text"}
              </p>
              {row.conversationId ? (
                <Link
                  href={`/conversation/${row.conversationId}`}
                  className="mt-2 inline-block text-sm font-semibold text-[var(--mist)]"
                >
                  Open conversation
                </Link>
              ) : null}
              {editingId === id ? (
                <>
                  <Field label="Edited reply" value={editText} onChange={setEditText} />
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      disabled={act.isPending || !editText.trim()}
                      onClick={() =>
                        act.mutate({
                          id,
                          action: "approve",
                          body: { editedContent: editText.trim() },
                        })
                      }
                    >
                      Approve & send
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </div>
                </>
              ) : operate ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ id, action: "approve" })}
                  >
                    Approve & send
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={act.isPending}
                    onClick={() => {
                      setEditingId(id);
                      setEditText(draft);
                    }}
                  >
                    Edit
                  </Button>
                  {row.status === "EXECUTION_FAILED" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={act.isPending}
                      onClick={() => act.mutate({ id, action: "retry" })}
                    >
                      Retry
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ id, action: "reject" })}
                  >
                    Decline
                  </Button>
                </div>
              ) : null}
            </Glass>
          );
        })}
      </div>
    </div>
  );
}
