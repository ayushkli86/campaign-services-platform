import { useState } from "react";
import { api, downloadAttachment, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation, useApiQuery } from "../lib/query";
import { bytes, dateText, label } from "../lib/format";
import type { Attachment } from "../lib/types";
import { AttachmentPreview } from "../components/AttachmentPreview";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

export default function AdminDeliverables() {
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [kind, setKind] = useState<"" | "draft" | "deliverable">("deliverable");
  const [approveTarget, setApproveTarget] = useState<Attachment | null>(null);
  const files = useApiQuery<Attachment[]>(["admin", "files"], "/admin/files");
  const approve = useApiMutation<Attachment, number>(
    (id) => api.post(`/admin/files/${id}/approve`),
    {
      invalidate: [["admin", "files"], ["client", "deliverables"]],
      onSuccess: () => { toast.push("Deliverable approved and shared with the client."); setApproveTarget(null); },
      onError: (error) => { toast.push(errorMessage(error), "error"); setApproveTarget(null); },
    },
  );
  const download = useApiMutation<void, number>((id) => downloadAttachment(id), {
    onError: (error) => toast.push(errorMessage(error), "error"),
  });

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Deliverables" description="Drafts and deliverables across projects. Approval makes a file visible to the client." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="text-sm text-muted" htmlFor="kind-filter">File kind</label>
        <select id="kind-filter" className="cs-input max-w-48" value={kind} onChange={(event) => setKind(event.target.value as "" | "draft" | "deliverable")}>
          <option value="">All files</option>
          <option value="draft">Drafts</option>
          <option value="deliverable">Deliverables</option>
        </select>
      </div>
      <div className="cs-panel">
        <QueryPanel query={files} empty={<EmptyState title="No files yet" description="Uploaded files will appear here." />}>
          {(rows) => {
            const visible = rows.filter((row) => !kind || row.kind === kind);
            if (visible.length === 0) return <EmptyState title="No matching files" description="There are no files of this kind." />;
            return (
              <DataTable
                rows={visible}
                rowKey={(row) => row.id}
                mobileTitleKey="name"
                mobileTitle={(row) => <div className="min-w-0"><p className="break-words font-semibold text-ink">{row.original_name}</p><p className="mt-1 text-xs font-normal text-muted">{label(row.kind)} · v{row.version}</p></div>}
                columns={[
                  { key: "preview", header: "Preview", cell: (row) => <AttachmentPreview attachment={row} /> },
                  { key: "name", header: "File", cell: (row) => <span className="font-medium">{row.original_name}</span> },
                  { key: "request", header: "Request", hideBelow: "md", cell: (row) => `#${row.request_id}` },
                  { key: "kind", header: "Kind", cell: (row) => label(row.kind) },
                  { key: "version", header: "Version", cell: (row) => `v${row.version}` },
                  { key: "size", header: "Size", cell: (row) => bytes(row.size) },
                  { key: "date", header: "Uploaded", cell: (row) => dateText(row.created_at) },
                  { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.is_final ? "approved" : "draft"} /> },
                  { key: "download", header: "Download", cell: (row) => <button className="cs-btn-ghost w-full sm:w-auto" type="button" onClick={() => download.mutate(row.id)}>Open</button> },
                  {
                    key: "approve",
                    header: "Action",
                    cell: (row) => canManage && row.kind === "deliverable" && !row.is_final ? (
                      <button className="cs-btn-ghost w-full sm:w-auto" type="button" onClick={() => setApproveTarget(row)}>Approve</button>
                    ) : "—",
                  },
                ]}
              />
            );
          }}
        </QueryPanel>
      </div>
      <ConfirmDialog
        open={approveTarget !== null}
        title="Approve this deliverable?"
        description={`${approveTarget?.original_name || "This file"} will be marked final and shared with the client.`}
        confirmLabel="Approve deliverable"
        busy={approve.isPending}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => { if (approveTarget) approve.mutate(approveTarget.id); }}
      />
    </>
  );
}
