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
    <ol className="relative grid gap-4" aria-label="Status history">
      <span aria-hidden className="absolute bottom-2 left-[7px] top-2 w-px bg-line" />
      {entries.map((entry) => (
        <li key={entry.id} className="relative pl-7">
          <span
            aria-hidden
            className="absolute left-0 top-1.5 h-[15px] w-[15px] rounded-full border-2 border-white bg-brand-600 ring-1 ring-brand-100"
          />
          <div className="flex flex-wrap items-center gap-2">
            {entry.previous_label && (
              <span className="text-xs text-muted">{entry.previous_label}</span>
            )}
            {entry.previous_label && <span aria-hidden className="text-xs text-slate-300">→</span>}
            <StatusBadge value={entry.status || ""} />
          </div>
          <p className="mt-1 text-xs text-muted">
            {dateText(entry.changed_at)}
            {entry.changed_by ? ` · ${entry.changed_by}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
