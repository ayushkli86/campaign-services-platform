import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, REQUEST_STATUSES } from "../lib/format";
import type { StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import { animatedIcons } from "../components/animated-icons";

type WorkflowRow = {
  id: number;
  public_id: string;
  title: string;
  service_type: string;
  queue_key: string;
  queue: string;
  status: string;
  priority: string;
  client: string | null;
  assigned_to: number | null;
  assignee: string | null;
  quote_amount: number | null;
  quote_currency: string;
  created_at: string;
  updated_at: string;
};

const SERVICE_TYPES = [
  ["video_editing", "Video editing"],
  ["social_media", "Social media"],
  ["advertising", "Advertising"],
  ["photo_editing", "Photo editing"],
  ["graphic_design", "Graphic design"],
  ["custom", "Custom services"],
  ["bulk_sms", "Bulk SMS"],
] as const;

const QUEUES = [
  ["video", "Video Editing Queue"],
  ["social_media", "Social Media Queue"],
  ["design", "Design Queue"],
  ["photo", "Photo Editing Queue"],
  ["custom", "Custom Services Queue"],
  ["sms", "SMS Queue"],
] as const;

export default function Workflows() {
  const reduceMotion = useReducedMotion();
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [status, setStatus] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [queueKey, setQueueKey] = useState("");
  const [search, setSearch] = useState("");
  const [completionTarget, setCompletionTarget] = useState<WorkflowRow | null>(null);

  const rows = useApiQuery<WorkflowRow[]>(
    ["admin", "workflows", status, serviceType, queueKey, search],
    "/admin/workflows",
    { ...(status ? { status } : {}), ...(serviceType ? { service_type: serviceType } : {}),
      ...(queueKey ? { queue_key: queueKey } : {}), ...(search ? { q: search } : {}) },
  );
  const staff = useApiQuery<StaffUser[]>(["admin", "staff"], "/admin/staff", undefined, canManage);

  const statusMutation = useApiMutation<{ id: number; status: string }, { id: number; status: string }>(
    ({ id, status: next }) => api.post(`/admin/requests/${id}/status`, { status: next }),
    {
      invalidate: [["admin", "workflows"], ["admin", "queues"], ["admin", "projects"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Workflow stage updated."); setCompletionTarget(null); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const assignMutation = useApiMutation<{ assigned_to: number }, { id: number; staff_id: number }>(
    ({ id, staff_id }) => api.post(`/admin/requests/${id}/assign`, { staff_id }),
    {
      invalidate: [["admin", "workflows"], ["admin", "queues"], ["admin", "projects"]],
      onSuccess: () => toast.push("Assignment updated."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Workflows"
        description="Every client request in one view, already routed to its service queue by service type. Stage changes never send SMS or publish external content."
      />
      <div className="cs-panel mb-5 flex flex-wrap items-end gap-4 p-5 sm:p-6">
        <label className="grid gap-1 text-sm" htmlFor="workflow-status">
          <span className="text-muted">Stage</span>
          <select id="workflow-status" className="cs-input min-w-52" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All stages</option>
            {REQUEST_STATUSES.map((item) => <option key={item} value={item}>{label(item)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm" htmlFor="workflow-service">
          <span className="text-muted">Service</span>
          <select id="workflow-service" className="cs-input min-w-52" value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
            <option value="">All services</option>
            {SERVICE_TYPES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm" htmlFor="workflow-queue">
          <span className="text-muted">Queue</span>
          <select id="workflow-queue" className="cs-input min-w-52" value={queueKey} onChange={(e) => setQueueKey(e.target.value)}>
            <option value="">All queues</option>
            {QUEUES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm" htmlFor="workflow-search">
          <span className="text-muted">Search</span>
          <input id="workflow-search" className="cs-input min-w-64" placeholder="Reference, title or client"
                 value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>
      <div className="cs-panel">
        <QueryPanel query={rows} empty={<EmptyState title="No matching requests" description="Client submissions routed to their queues will appear here." />}>
          {(data) => (
            <DataTable
              rows={data}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: "reference",
                  header: "Reference",
                  cell: (row) => (
                    <Link className="font-semibold text-brand-600" to={`/admin/projects/${row.id}`}>{row.public_id}</Link>
                  ),
                },
                {
                  key: "title",
                  header: "Request",
                  cell: (row) => {
                    const ServiceIcon = row.service_type === "video_editing" ? animatedIcons.workflow
                      : row.service_type === "social_media" ? animatedIcons.messages
                      : row.service_type === "advertising" || row.service_type === "bulk_sms" ? animatedIcons.megaphone
                      : row.service_type === "photo_editing" ? animatedIcons.image
                      : row.service_type === "graphic_design" ? animatedIcons.briefcase
                      : animatedIcons.folder;
                    return (
                      <div className="flex min-w-40 items-start gap-2.5">
                        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                          <ServiceIcon size={17} isAnimated={!reduceMotion} />
                        </span>
                        <span><span className="font-semibold">{row.title}</span><br /><span className="text-xs text-muted">{row.client || "Client"}</span></span>
                      </div>
                    );
                  },
                },
                { key: "queue", header: "Routed queue", cell: (row) => row.queue },
                { key: "status", header: "Stage", cell: (row) => <StatusBadge value={row.status} /> },
                {
                  key: "assignee",
                  header: "Assignee",
                  cell: (row) => (canManage ? (
                    <select
                      className="cs-input min-w-36"
                      aria-label={`Assignee for ${row.public_id}`}
                      value={row.assigned_to || ""}
                      onChange={(event) => assignMutation.mutate({ id: row.id, staff_id: Number(event.target.value) })}
                    >
                      <option value="">Unassigned</option>
                      {staff.data?.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                    </select>
                  ) : (row.assignee || "Unassigned")),
                },
                {
                  key: "quote",
                  header: "Quote",
                  cell: (row) => row.quote_amount === null ? "—" : `${row.quote_currency} ${row.quote_amount}`,
                },
                { key: "created", header: "Submitted", cell: (row) => dateText(row.created_at) },
                {
                  key: "stage",
                  header: "Move to",
                  cell: (row) => (
                    <select
                      className="cs-input min-w-44"
                      aria-label={`Stage for ${row.public_id}`}
                      value={row.status}
                      onChange={(event) => {
                        const next = event.target.value;
                        if (next === "finished") setCompletionTarget(row);
                        else statusMutation.mutate({ id: row.id, status: next });
                      }}
                    >
                      {REQUEST_STATUSES.filter((item) => item !== "finished" || canManage).map((item) => (
                        <option key={item} value={item}>{label(item)}</option>
                      ))}
                      {!canManage && row.status === "finished" && <option value="finished">Finished</option>}
                    </select>
                  ),
                },
              ]}
            />
          )}
        </QueryPanel>
      </div>

      <ConfirmDialog
        open={completionTarget !== null}
        title="Mark this request as completed?"
        description="This only changes the workflow stage. It does not send SMS, publish social content or launch an ad."
        confirmLabel="Mark completed"
        requireText="COMPLETE"
        tone="danger"
        busy={statusMutation.isPending}
        onClose={() => setCompletionTarget(null)}
        onConfirm={() => {
          if (completionTarget) statusMutation.mutate({ id: completionTarget.id, status: "finished" });
        }}
      />
    </>
  );
}
