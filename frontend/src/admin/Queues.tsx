import { useState } from "react";
import { Link } from "react-router-dom";
import { useReducedMotion } from "motion/react";
import { animatedIcons } from "../components/animated-icons";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, REQUEST_STATUSES } from "../lib/format";
import type { Project, StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

export const queueLinks = [
  { to: "/admin/video-queue", label: "Video editing", type: "video_editing" },
  { to: "/admin/social-media-queue", label: "Social media", type: "social_media" },
  { to: "/admin/advertising-queue", label: "Advertising", type: "social_media" },
  { to: "/admin/photo-editing-queue", label: "Photo editing", type: "photo_editing" },
  { to: "/admin/graphic-design-queue", label: "Graphic design", type: "graphic_design" },
  { to: "/admin/custom-services", label: "Custom services", type: "custom" },
];

export function AllQueues() {
  const reduceMotion = useReducedMotion();
  const iconForQueue = (type: string) => {
    if (type === "video_editing") return animatedIcons.workflow;
    if (type === "social_media") return animatedIcons.messages;
    if (type === "advertising") return animatedIcons.megaphone;
    if (type === "photo_editing") return animatedIcons.image;
    if (type === "graphic_design") return animatedIcons.briefcase;
    return animatedIcons.folder;
  };

  return (
    <>
      <PageHeader eyebrow="Work" title="Service queues" description="Filtered views of the central request system. Use these when you need to focus on one service type. Bulk SMS has its own approval workflow." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {queueLinks.map((item) => {
          const Icon = iconForQueue(item.type);
          return (
            <Link key={item.to} to={item.to} className="cs-card-link">
              <span className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <Icon size={20} isAnimated={!reduceMotion} />
              </span>
              <h2 className="font-display text-lg font-bold">{item.label}</h2>
              <p className="mt-2 text-sm text-muted">Open the live queue →</p>
            </Link>
          );
        })}
        <Link to="/admin/sms-queue" className="cs-card-link">
          <span className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <animatedIcons.megaphone size={20} isAnimated={!reduceMotion} />
          </span>
          <h2 className="font-display text-lg font-bold">Bulk SMS</h2>
          <p className="mt-2 text-sm text-muted">Validation, approval and explicitly confirmed sending →</p>
        </Link>
      </div>
    </>
  );
}

const noteSchema = z.object({ body: z.string().min(1, "Enter a note").max(5000) });
type NoteValues = z.infer<typeof noteSchema>;

export function QueuePage({ serviceType, title }: { serviceType: string; title: string }) {
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [search, setSearch] = useState("");
  const rows = useApiQuery<Project[]>(
    ["admin", "queue", serviceType, search], `/admin/queues/${serviceType}`,
    { q: search }, true, true,
  );
  const staff = useApiQuery<StaffUser[]>(["admin", "staff"], "/admin/staff", undefined, canManage);
  const [completionTarget, setCompletionTarget] = useState<number | null>(null);
  const [noteTarget, setNoteTarget] = useState<number | null>(null);
  const noteForm = useForm<z.input<typeof noteSchema>, unknown, z.output<typeof noteSchema>>({ resolver: zodResolver(noteSchema), defaultValues: { body: "" } });
  const isExternalQueue = serviceType === "social_media" || serviceType === "advertising";

  const statusMutation = useApiMutation<{ id: number; status: string }, { id: number; status: string }>(
    ({ id, status }) => api.post(`/admin/requests/${id}/status`, { status }),
    {
      invalidate: [["admin", "queue", serviceType], ["admin", "projects"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Status updated."); setCompletionTarget(null); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const assignMutation = useApiMutation<{ assigned_to: number }, { id: number; staff_id: number }>(
    ({ id, staff_id }) => api.post(`/admin/requests/${id}/assign`, { staff_id }),
    {
      invalidate: [["admin", "queue", serviceType], ["admin", "projects"]],
      onSuccess: () => toast.push("Assignment updated."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const noteMutation = useApiMutation<{ internal_notes: string }, { id: number; body: string }>(
    ({ id, body }) => api.post(`/admin/requests/${id}/notes`, { body }),
    {
      invalidate: [["admin", "projects"]],
      onSuccess: () => { toast.push("Internal note added."); setNoteTarget(null); noteForm.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader eyebrow="Operations center" title={title} description="One canonical queue view, loaded from the central request system. Staff see only requests assigned to them." />
      <div className="cs-panel mb-5 flex flex-wrap items-end gap-4 p-5 sm:p-6">
        <label className="grid w-full min-w-0 gap-1 text-sm sm:w-auto" htmlFor="queue-search">
          <span className="text-muted">Search this queue</span>
          <input
            id="queue-search"
            className="cs-input w-full min-w-0 sm:min-w-72"
            placeholder="Reference, title, client or service"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>
      {isExternalQueue && (
        <div className="cs-panel mb-5 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>No publishing or ad launch is performed from this screen.</strong> The API has no social publishing or advertising launch endpoint. Changing status to completed is an explicit status change only.
        </div>
      )}
      <div className="cs-panel">
        <QueryPanel query={rows} empty={<EmptyState title="This queue is empty" description="There are no requests of this service type." />}>
          {(data) => (
            <>
            <DataTable
              rows={data}
              rowKey={(row) => row.id}
              mobileTitleKey="title"
              mobileTitle={(row) => (
                <div className="min-w-0">
                  <p className="break-words font-semibold text-ink">{row.title}</p>
                  <p className="mt-1 text-xs font-normal text-muted">{row.client || "Client"}</p>
                </div>
              )}
              columns={[
                { key: "id", header: "Reference", cell: (row) => <Link className="font-semibold text-brand-600" to={`/admin/projects/${row.id}`}>{row.public_id}</Link> },
                { key: "title", header: "Title", cell: (row) => <><span className="font-semibold">{row.title}</span><br /><span className="text-xs text-muted">{row.client || "Client"}</span></> },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                { key: "assigned", header: "Assigned", hideBelow: "md", cell: (row) => (row.assigned_to ? `#${row.assigned_to}` : "Unassigned") },
                { key: "created", header: "Created", hideBelow: "lg", cell: (row) => dateText(row.created_at) },
                {
                  key: "actions",
                  header: "Actions",
                  cell: (row) => (
                    <div className="grid w-full min-w-0 gap-2 sm:min-w-52">
                      <select
                        className="cs-input"
                        aria-label={`Status for ${row.public_id}`}
                        value={row.status}
                        onChange={(event) => {
                          const next = event.target.value;
                          if (next === "finished") setCompletionTarget(row.id);
                          else statusMutation.mutate({ id: row.id, status: next });
                        }}
                      >
                        {REQUEST_STATUSES.filter((status) => status !== "finished" || canManage).map((status) => (
                          <option key={status} value={status}>{label(status)}</option>
                        ))}
                        {!canManage && row.status === "finished" && <option value="finished">Finished</option>}
                      </select>
                      {canManage && (
                        <select
                          className="cs-input"
                          aria-label={`Assignee for ${row.public_id}`}
                          value={row.assigned_to || ""}
                          onChange={(event) => assignMutation.mutate({ id: row.id, staff_id: Number(event.target.value) })}
                        >
                          <option value="">Assign…</option>
                          {staff.data?.map((member) => (
                            <option key={member.id} value={member.id}>{member.name}</option>
                          ))}
                        </select>
                      )}
                      <button className="cs-btn-ghost w-full justify-start" type="button" onClick={() => setNoteTarget(row.id)}>Add internal note</button>
                    </div>
                  ),
                },
              ]}
            />
            </>
          )}
        </QueryPanel>
      </div>

      {noteTarget !== null && (
        <form
          className="cs-panel mt-5 max-w-2xl space-y-3 p-5"
          onSubmit={noteForm.handleSubmit((values) => noteMutation.mutate({ id: noteTarget, body: values.body }))}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold">Internal note · request #{noteTarget}</h2>
            <button className="text-sm text-muted" type="button" onClick={() => setNoteTarget(null)}>Close</button>
          </div>
          <Field label="Note" error={noteForm.formState.errors.body?.message} hint="Internal notes are visible to staff only.">
            <textarea className="cs-input min-h-24" {...noteForm.register("body")} />
          </Field>
          <button className="cs-btn-primary" type="submit" disabled={noteMutation.isPending}>Add note</button>
        </form>
      )}

      <ConfirmDialog
        open={completionTarget !== null}
        title="Mark this project as completed?"
        description={isExternalQueue
          ? "This changes the request status only. It does not publish social content or launch an advertisement. No external action will be performed."
          : "This changes the request status to completed. Confirm that the work has been delivered and reviewed."}
        confirmLabel="Mark completed"
        requireText="COMPLETE"
        tone="danger"
        busy={statusMutation.isPending}
        onClose={() => setCompletionTarget(null)}
        onConfirm={() => {
          if (completionTarget !== null) statusMutation.mutate({ id: completionTarget, status: "finished" });
        }}
      />
    </>
  );
}