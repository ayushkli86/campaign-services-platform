import { useApiQuery } from "../lib/query";
import { dateText } from "../lib/format";
import type { AuditLog } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader } from "../components/ui";

export default function AuditLogs() {
  const logs = useApiQuery<AuditLog[]>(["admin", "audit-logs"], "/admin/audit-logs");
  return (
    <>
      <PageHeader eyebrow="Operations center" title="Audit logs" description="Recent administrative actions recorded by the API." />
      <div className="cs-panel">
        <QueryPanel query={logs} empty={<EmptyState title="No audit logs" description="Administrative actions will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "ID", cell: (row) => `#${row.id}` },
                { key: "action", header: "Action", cell: (row) => <span className="font-medium">{row.action}</span> },
                { key: "entity", header: "Entity", hideBelow: "md", cell: (row) => `${row.entity_type} #${row.entity_id}` },
                { key: "actor", header: "Actor ID", hideBelow: "md", cell: (row) => `#${row.actor_id}` },
                { key: "previous", header: "Previous", hideBelow: "lg", cell: (row) => row.previous_value || "—" },
                { key: "new", header: "New", hideBelow: "lg", cell: (row) => row.new_value || "—" },
                { key: "result", header: "Result", cell: (row) => row.result },
                { key: "date", header: "Date", hideBelow: "md", cell: (row) => dateText(row.created_at) },
              ]}
            />
          )}
        </QueryPanel>
      </div>
    </>
  );
}
