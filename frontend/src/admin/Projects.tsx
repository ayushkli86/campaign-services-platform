import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { Link, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, downloadAttachment, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation, useApiQuery } from "../lib/query";
import { bytes, dateText, label, money, REQUEST_STATUSES } from "../lib/format";
import type { Attachment, Message, Project, StaffUser } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, Field, isOverdue, OverdueBadge, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import { animatedIcons } from "../components/animated-icons";

export default function AdminProjects() {
  const reduceMotion = useReducedMotion();
  const [serviceType, setServiceType] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const projects = useApiQuery<Project[]>(
    ["admin", "projects", serviceType, status, search], "/admin/projects",
    { service_type: serviceType, status, ...(search ? { q: search } : {}) }, true, true,
  );
  return (
    <>
      <PageHeader eyebrow="Operations center" title="Projects" description="All service requests visible to your role." />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
        <input className="cs-input w-full sm:max-w-64" aria-label="Search projects" placeholder="Reference, title or client"
               value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="cs-input w-full sm:max-w-52" aria-label="Filter by service" value={serviceType} onChange={(event) => setServiceType(event.target.value)}>
          <option value="">All services</option>
          {["bulk_sms", "video_editing", "social_media", "advertising", "photo_editing", "graphic_design", "custom"].map((type) => (
            <option key={type} value={type}>{label(type)}</option>
          ))}
        </select>
        <select className="cs-input w-full sm:max-w-52" aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {REQUEST_STATUSES.map((value) => <option key={value} value={value}>{label(value)}</option>)}
        </select>
      </div>
      <div className="cs-panel">
        <QueryPanel query={projects} empty={<EmptyState title="No projects found" description="No requests match the current filters." />}>
          {(rows) => (
            <>
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              mobileTitleKey="title"
              mobileTitle={(row) => {
                const ServiceIcon = row.service_type === "video_editing" ? animatedIcons.workflow
                  : row.service_type === "social_media" ? animatedIcons.messages
                  : row.service_type === "advertising" || row.service_type === "bulk_sms" ? animatedIcons.megaphone
                  : row.service_type === "photo_editing" ? animatedIcons.image
                  : row.service_type === "graphic_design" ? animatedIcons.briefcase
                  : animatedIcons.folder;
                return (
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <ServiceIcon size={17} isAnimated={!reduceMotion} />
                    </span>
                    <span className="min-w-0 break-words font-semibold text-ink">{row.title}</span>
                  </div>
                );
              }}
              columns={[
                { key: "id", header: "Reference", cell: (row) => <Link className="font-semibold text-brand-600" to={`/admin/projects/${row.id}`}>{row.public_id}</Link> },
                {
                  key: "title",
                  header: "Title",
                  cell: (row) => {
                    const ServiceIcon = row.service_type === "video_editing" ? animatedIcons.workflow
                      : row.service_type === "social_media" ? animatedIcons.messages
                      : row.service_type === "advertising" || row.service_type === "bulk_sms" ? animatedIcons.megaphone
                      : row.service_type === "photo_editing" ? animatedIcons.image
                      : row.service_type === "graphic_design" ? animatedIcons.briefcase
                      : animatedIcons.folder;
                    return (
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                          <ServiceIcon size={17} isAnimated={!reduceMotion} />
                        </span>
                        <span className="font-medium">{row.title}</span>
                      </span>
                    );
                  },
                },
                { key: "service", header: "Service", hideBelow: "sm", cell: (row) => label(row.service_type) },
                { key: "queue", header: "Queue", hideBelow: "md", cell: (row) => row.queue_key || "—" },
                { key: "client", header: "Client ID", hideBelow: "md", cell: (row) => `#${row.client_id ?? "—"}` },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                { key: "deadline", header: "Deadline", hideBelow: "lg", cell: (row) => (
                  <span className={isOverdue(row.deadline) && !["finished", "cancelled", "rejected"].includes(row.status) ? "cs-overdue" : "text-muted"}>
                    <span className="block">{dateText(row.deadline)}</span>
                    {!["finished", "cancelled", "rejected"].includes(row.status) && <OverdueBadge dueAt={row.deadline} />}
                  </span>
                ) },
                { key: "created", header: "Created", hideBelow: "lg", cell: (row) => dateText(row.created_at) },
              ]}
            />
            </>
          )}
        </QueryPanel>
      </div>
    </>
  );
}

const quoteSchema = z.object({ amount: z.coerce.number().int().min(0), currency: z.string().min(3).max(10).default("NPR") });
const noteSchema = z.object({ body: z.string().min(1, "Enter a note").max(5000) });
const messageSchema = z.object({ body: z.string().min(1, "Enter a message").max(10000), is_internal: z.boolean().default(false) });

export function AdminProjectDetail() {
  const { id: idParam = "" } = useParams();
  const id = Number(idParam);
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "super_admin" || user?.role === "manager";
  const [completionOpen, setCompletionOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<Attachment | null>(null);
  const [upload, setUpload] = useState<File | null>(null);
  const [uploadInputKey, setUploadInputKey] = useState(0);
  const [kind, setKind] = useState<"draft" | "deliverable">("draft");

  const project = useApiQuery<Project>(["admin", "projects", id], `/admin/projects/${id}`, undefined, Number.isFinite(id), true);
  const files = useApiQuery<Attachment[]>(["admin", "files", id], "/admin/files", { request_id: id }, Number.isFinite(id));
  const messages = useApiQuery<Message[]>(["admin", "messages", id], "/admin/messages", { request_id: id }, Number.isFinite(id));
  const staff = useApiQuery<StaffUser[]>(["admin", "staff"], "/admin/staff", undefined, canManage);

  const quoteForm = useForm<z.input<typeof quoteSchema>, unknown, z.output<typeof quoteSchema>>({ resolver: zodResolver(quoteSchema), defaultValues: { amount: 0, currency: "NPR" } });
  const noteForm = useForm<z.input<typeof noteSchema>, unknown, z.output<typeof noteSchema>>({ resolver: zodResolver(noteSchema), defaultValues: { body: "" } });
  const messageForm = useForm<z.input<typeof messageSchema>, unknown, z.output<typeof messageSchema>>({ resolver: zodResolver(messageSchema), defaultValues: { body: "", is_internal: false } });

  const statusMutation = useApiMutation<{ id: number; status: string }, { id: number; status: string }>(
    ({ id: requestId, status }) => api.post(`/admin/requests/${requestId}/status`, { status }),
    {
      invalidate: [["admin", "projects", id], ["admin", "projects"], ["admin", "queue"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Status updated."); setCompletionOpen(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const assignMutation = useApiMutation<{ assigned_to: number }, number>(
    (staffId) => api.post(`/admin/requests/${id}/assign`, { staff_id: staffId }),
    {
      invalidate: [["admin", "projects", id], ["admin", "projects"]],
      onSuccess: () => toast.push("Assignment updated."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const planMutation = useApiMutation<{ priority: string; deadline: string | null }, { priority: string; deadline?: string | null }>(
    ({ priority, deadline }) => api.post(`/admin/requests/${id}/plan`, { priority, deadline }),
    {
      invalidate: [["admin", "projects", id], ["admin", "projects"]],
      onSuccess: () => toast.push("Priority and deadline updated."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const quoteMutation = useApiMutation<{ quote_amount: number }, z.infer<typeof quoteSchema>>(
    (values) => api.post(`/admin/requests/${id}/quote`, values),
    {
      invalidate: [["admin", "projects", id], ["admin", "quotations"]],
      onSuccess: () => { toast.push("Quote recorded and sent for client approval."); quoteForm.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const noteMutation = useApiMutation<{ internal_notes: string }, z.infer<typeof noteSchema>>(
    (values) => api.post(`/admin/requests/${id}/notes`, { body: values.body }),
    {
      invalidate: [["admin", "projects", id]],
      onSuccess: () => { toast.push("Internal note added."); noteForm.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const messageMutation = useApiMutation<Message, z.infer<typeof messageSchema>>(
    (values) => api.post("/admin/messages", { request_id: id, body: values.body, is_internal: values.is_internal }),
    {
      invalidate: [["admin", "messages", id]],
      onSuccess: () => { toast.push(messageForm.getValues("is_internal") ? "Internal note recorded." : "Message sent to the client."); messageForm.reset({ body: "", is_internal: false }); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const uploadMutation = useApiMutation<Attachment, void>(
    () => {
      if (!upload) return Promise.reject(new Error("Choose a file first"));
      const data = new FormData();
      data.append("upload", upload);
      return api.post("/admin/files", data, { request_id: id, kind });
    },
    {
      invalidate: [["admin", "files", id], ["client", "deliverables"]],
      onSuccess: () => {
        toast.push(kind === "deliverable"
          ? "Deliverable uploaded. Approve it in the file list to share it with the client."
          : "Draft uploaded. Only your team can see it until it is approved as a deliverable.");
        setUpload(null);
        setUploadInputKey((key) => key + 1);
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const approveMutation = useApiMutation<Attachment, number>(
    (fileId) => api.post(`/admin/files/${fileId}/approve`),
    {
      invalidate: [["admin", "files", id], ["client", "deliverables"], ["admin", "projects"]],
      onSuccess: () => { toast.push("Deliverable approved and shared with the client."); setApproveTarget(null); },
      onError: (error) => { toast.push(errorMessage(error), "error"); setApproveTarget(null); },
    },
  );
  const downloadMutation = useApiMutation<void, number>((fileId) => downloadAttachment(fileId), {
    onError: (error) => toast.push(errorMessage(error), "error"),
  });

  if (!Number.isFinite(id)) return <EmptyState title="Invalid project" description="This project reference is not valid." />;

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title={project.data?.title || `Project #${id}`}
        description={project.data?.public_id ? `Reference ${project.data.public_id}` : undefined}
        actions={<Link className="cs-btn-secondary" to="/admin/projects">Back to projects</Link>}
      />
      <QueryPanel query={project}>
        {(data) => (
          <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
            <div className="grid gap-5">
              <section className="cs-panel p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge value={data.status} />
                  <span className="text-xs text-muted">{label(data.service_type)}</span>
                  {data.quote_amount != null && <span className="text-xs text-muted">Quote: {money(data.quote_amount, data.currency || "NPR")}</span>}
                </div>
                {data.description && <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted">{data.description}</p>}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <select
                    className="cs-input max-w-56"
                    aria-label="Project status"
                    value={data.status}
                    onChange={(event) => {
                      const next = event.target.value;
                      if (next === "finished") setCompletionOpen(true);
                      else statusMutation.mutate({ id, status: next });
                    }}
                  >
                    {REQUEST_STATUSES.map((status) => <option key={status} value={status}>{label(status)}</option>)}
                  </select>
                  {canManage && staff.data && (
                    <select
                      className="cs-input max-w-56"
                      aria-label="Assigned staff"
                      value={data.assigned_to || ""}
                      onChange={(event) => assignMutation.mutate(Number(event.target.value))}
                    >
                      <option value="">Unassigned</option>
                      {staff.data.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                    </select>
                  )}
                  {canManage && (
                    <>
                      <select
                        className="cs-input max-w-40"
                        aria-label="Priority"
                        value={data.priority || "normal"}
                        onChange={(event) => planMutation.mutate({ priority: event.target.value, deadline: data.deadline || undefined })}
                      >
                        {["low", "normal", "high", "urgent"].map((value) => (
                          <option key={value} value={value}>{label(value)} priority</option>
                        ))}
                      </select>
                      <input
                        className="cs-input max-w-44"
                        type="date"
                        aria-label="Deadline"
                        value={data.deadline || ""}
                        onChange={(event) => planMutation.mutate({ priority: data.priority || "normal", deadline: event.target.value || null })}
                      />
                    </>
                  )}
                </div>
                {data.request_data && Object.keys(data.request_data).length > 0 && (
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm font-semibold text-brand-600">Submitted details</summary>
                    <pre className="mt-2 overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(data.request_data, null, 2)}</pre>
                  </details>
                )}
              </section>

              {data.internal_notes && (
                <section className="cs-panel border-amber-200 bg-amber-50/50 p-6">
                  <h2 className="font-display font-bold">Internal notes</h2>
                  <p className="mt-1 text-xs text-muted">Staff only. These notes are never sent to the client.</p>
                  <pre className="mt-3 whitespace-pre-wrap text-sm">{data.internal_notes}</pre>
                </section>
              )}

              <section className="cs-panel">
                <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Files</h2></div>
                <div className="space-y-4 p-5">
                  {canManage && (
                    <div className="flex flex-wrap items-end gap-3">
                      <Field label="Upload">
                        <input key={uploadInputKey} className="cs-input" type="file" onChange={(event) => setUpload(event.target.files?.[0] || null)} />
                      </Field>
                      <Field label="Kind">
                        <select className="cs-input" value={kind} onChange={(event) => setKind(event.target.value as "draft" | "deliverable")}>
                          <option value="draft">Draft</option>
                          <option value="deliverable">Deliverable</option>
                        </select>
                      </Field>
                      <button className="cs-btn-secondary" type="button" disabled={!upload || uploadMutation.isPending} onClick={() => uploadMutation.mutate()}>Upload</button>
                    </div>
                  )}
                  <QueryPanel query={files} empty={<EmptyState title="No files yet" description="Source, draft and deliverable files will appear here." />}>
                    {(rows) => (
                      <DataTable
                        rows={rows}
                        rowKey={(row) => row.id}
                        columns={[
                          { key: "name", header: "File", cell: (row) => row.original_name },
                          { key: "kind", header: "Kind", cell: (row) => label(row.kind) },
                          { key: "version", header: "Version", cell: (row) => `v${row.version}` },
                          { key: "size", header: "Size", cell: (row) => bytes(row.size) },
                          { key: "download", header: "Download", cell: (row) => <button className="cs-btn-ghost" type="button" onClick={() => downloadMutation.mutate(row.id)}>Open</button> },
                          {
                            key: "approve",
                            header: "Approval",
                            cell: (row) => canManage && row.kind === "deliverable" && !row.is_final ? (
                              <button className="cs-btn-ghost" type="button" onClick={() => setApproveTarget(row)}>Approve</button>
                            ) : row.is_final ? "Approved" : "—",
                          },
                        ]}
                      />
                    )}
                  </QueryPanel>
                </div>
              </section>

              <section className="cs-panel">
                <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Messages</h2></div>
                <div className="space-y-4 p-5">
                  <QueryPanel query={messages} empty={<EmptyState title="No messages yet" description="Project messages and internal notes will appear here." />}>
                    {(rows) => (
                      <div className="grid gap-3">
                        {rows.map((row) => (
                          <article key={row.id} className={`rounded border p-3 ${row.is_internal ? "border-amber-200 bg-amber-50" : "border-line"}`}>
                            <p className="text-xs text-muted">{row.sender?.name || "Unknown"} · {dateText(row.created_at)}</p>
                            {row.is_internal && <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Internal note — not visible to client</p>}
                            <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
                          </article>
                        ))}
                      </div>
                    )}
                  </QueryPanel>
                  <form className="space-y-3" onSubmit={messageForm.handleSubmit((values) => messageMutation.mutate(values))}>
                    <textarea className="cs-input min-h-24" placeholder="Write a message" {...messageForm.register("body")} />
                    {messageForm.formState.errors.body && <p className="text-xs text-danger">{messageForm.formState.errors.body.message}</p>}
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" {...messageForm.register("is_internal")} /> Internal note (staff only)
                    </label>
                    <button className="cs-btn-primary" type="submit" disabled={messageMutation.isPending}>Send</button>
                  </form>
                </div>
              </section>
            </div>

            <div className="grid h-fit gap-5">
              {canManage && (
                <form className="cs-panel space-y-3 p-5" onSubmit={quoteForm.handleSubmit((values) => quoteMutation.mutate(values))}>
                  <h2 className="font-display font-bold">Record a quote</h2>
                  <Field label="Amount" error={quoteForm.formState.errors.amount?.message}>
                    <input className="cs-input" type="number" min={0} {...quoteForm.register("amount", { valueAsNumber: true })} />
                  </Field>
                  <Field label="Currency" error={quoteForm.formState.errors.currency?.message}>
                    <input className="cs-input" {...quoteForm.register("currency")} />
                  </Field>
                  <button className="cs-btn-secondary" type="submit" disabled={quoteMutation.isPending}>Record quote</button>
                </form>
              )}
              <form className="cs-panel space-y-3 p-5" onSubmit={noteForm.handleSubmit((values) => noteMutation.mutate(values))}>
                <h2 className="font-display font-bold">Add internal note</h2>
                <textarea className="cs-input min-h-24" {...noteForm.register("body")} />
                {noteForm.formState.errors.body && <p className="text-xs text-danger">{noteForm.formState.errors.body.message}</p>}
                <button className="cs-btn-secondary" type="submit" disabled={noteMutation.isPending}>Add note</button>
              </form>
              <Link to="/admin/quotations" className="cs-btn-secondary justify-center">Open quotations</Link>
            </div>
          </div>
        )}
      </QueryPanel>

      <ConfirmDialog
        open={completionOpen}
        title="Finish this project?"
        description="This marks the request as finished in the database. It does not send a message, publish social content or launch an advertisement."
        confirmLabel="Mark finished"
        requireText="FINISH"
        tone="danger"
        busy={statusMutation.isPending}
        onClose={() => setCompletionOpen(false)}
        onConfirm={() => statusMutation.mutate({ id, status: "finished" })}
      />
      <ConfirmDialog
        open={approveTarget !== null}
        title="Approve this deliverable?"
        description={`${approveTarget?.original_name || "This file"} will be marked final and shared with the client for review.`}
        confirmLabel="Approve deliverable"
        busy={approveMutation.isPending}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => { if (approveTarget) approveMutation.mutate(approveTarget.id); }}
      />
    </>
  );
}