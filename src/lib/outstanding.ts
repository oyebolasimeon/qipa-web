import type { Conversation, ExecutiveBriefing, Task } from "./types";

function dayKey(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function isOpenDueTask(task: Task) {
  if (!["ASSIGNED", "ACCEPTED", "IN_PROGRESS"].includes(task.status)) return false;
  if (task.priority === "URGENT" || task.priority === "HIGH") return true;
  if (!task.deadline) return false;
  const due = new Date(task.deadline).getTime();
  if (Number.isNaN(due)) return false;
  if (due < Date.now()) return true;
  return dayKey(task.deadline) === dayKey(new Date().toISOString());
}

export function hasOutstandingActions({
  briefing,
  conversations,
  tasks,
}: {
  briefing?: ExecutiveBriefing | null;
  conversations?: Conversation[];
  tasks?: Task[];
}) {
  if ((briefing?.summary.decisionsWaiting ?? 0) > 0) return true;
  if (briefing?.needsAttention?.some((item) => item.severity === "warning" || item.severity === "critical")) {
    return true;
  }
  if (conversations?.some((row) => row.needsHumanReply === true)) return true;
  if (tasks?.some(isOpenDueTask)) return true;
  return false;
}
