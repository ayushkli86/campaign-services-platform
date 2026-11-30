import { dateText } from "../lib/format";
import type { StatusHistoryEntry } from "../lib/types";
import { EmptyState, StatusBadge } from "./ui";

/** Client-facing view of the shared status audit trail. */
export function StatusTimeline({ entries }: { entries: StatusHistoryEntry[] }) {
  if (entries.length === 0) {
    return (
      <EmptyState
        title="No status changes yet"
        description="Status updates from the operations team will appear here."
      />
    );
  }

  return (
    <ol className="grid gap-3" aria-label="Status history">
      {entries.map((entry) => (
        <li key={entry.id} className="rounded border border-line p-3">
          <div className="flex flex-wrap items-center gap-2">
            {entry.previous_label && <span className="text-xs text-muted">{entry.previous_label} →</span>}
            <StatusBadge value={entry.status || ""} />
          </div>
          <p className="mt-1 text-xs text-muted">
            {dateText(entry.changed_at)}{entry.changed_by ? ` · ${entry.changed_by}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
